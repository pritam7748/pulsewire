import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fetchWeatherNewsFeed } from './weatherNewsSources.js';
import {
  detectLocationByIp,
  fetchOfficialWeather,
  searchLocations,
} from './weatherService.js';
import { analyzeStormAndWeather } from './stormAnalyzer.js';
import type { WeatherNewsItem } from '../shared/types.js';

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json());

// Track SSE clients for real-time news notifications
const sseClients = new Set<express.Response>();
const seenBreakingIds = new Set<string>();
const translationCache = new Map<string, string>();

app.post('/api/translate', async (req, res) => {
  const { text, target } = req.body as { text?: string; target?: string };
  if (!text || typeof text !== 'string') {
    res.status(400).json({ error: 'text is required' });
    return;
  }
  const tl = target === 'bn' ? 'bn' : 'en';
  const clean = text.trim().slice(0, 480);
  const key = `${tl}|${clean}`;
  const cached = translationCache.get(key);
  if (cached) {
    res.json({ translatedText: cached });
    return;
  }

  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=en|${tl}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (r.ok) {
      const json = (await r.json()) as { responseData?: { translatedText?: string } };
      const translated = json.responseData?.translatedText?.trim();
      if (translated && !/MYMEMORY WARNING/i.test(translated)) {
        translationCache.set(key, translated);
        res.json({ translatedText: translated });
        return;
      }
    }
  } catch {
    // fallback below
  }
  res.json({ translatedText: clean });
});

function broadcastNewsAlert(item: WeatherNewsItem) {
  const payload = JSON.stringify({
    type: 'WEATHER_ALERT',
    item,
    timestamp: new Date().toISOString(),
  });
  for (const client of sseClients) {
    client.write(`event: news-alert\ndata: ${payload}\n\n`);
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'PulseWire Weather API', timestamp: new Date().toISOString() });
});

app.get('/api/news', async (req, res) => {
  try {
    const city = typeof req.query.city === 'string' ? req.query.city : undefined;
    const region = typeof req.query.region === 'string' ? req.query.region : undefined;
    const country = typeof req.query.country === 'string' ? req.query.country : undefined;
    const refresh = req.query.refresh === 'true';

    const data = await fetchWeatherNewsFeed({ city, region, country, forceRefresh: refresh });

    if (seenBreakingIds.size === 0) {
      for (const item of data.items.slice(0, 40)) {
        seenBreakingIds.add(item.id);
      }
    }

    res.json(data);
  } catch (err) {
    console.error('Error fetching weather news:', err);
    res.status(500).json({ error: 'Failed to aggregate weather & storm bulletins' });
  }
});

app.get('/api/article', async (req, res) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
    res.status(400).json({ error: 'Valid http/https url is required' });
    return;
  }

  try {
    const parsed = new URL(rawUrl);
    if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0|::1)/i.test(parsed.hostname)) {
      res.status(400).json({ error: 'Disallowed host' });
      return;
    }

    const r = await fetch(rawUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(9000),
    });

    const html = r.ok ? await r.text() : '';
    const ogImgMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);

    const pMatches = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) =>
        m[1]
          .replace(/<[^>]*>/g, ' ')
          .replace(/&nbsp;/gi, ' ')
          .replace(/&amp;/gi, '&')
          .replace(/&quot;/gi, '"')
          .replace(/&#39;/gi, "'")
          .replace(/\s+/g, ' ')
          .trim()
      )
      .filter(
        (p) =>
          p.length >= 45 &&
          !/^(cookie|privacy|subscribe|sign in|advertisement|all rights reserved|follow us)/i.test(p)
      );

    if (pMatches.length >= 2) {
      const wordCount = pMatches.join(' ').split(/\s+/).length;
      res.json({
        title: titleMatch?.[1]?.replace(/\s+/g, ' ').trim() || '',
        paragraphs: pMatches.slice(0, 18),
        imageUrl: ogImgMatch?.[1],
        readingTimeMin: Math.max(1, Math.round(wordCount / 180)),
      });
      return;
    }

    // Fallback to r.jina.ai clean reader extraction for JS-rendered / Google News redirect URLs
    const jinaRes = await fetch(`https://r.jina.ai/${rawUrl}`, { signal: AbortSignal.timeout(9000) });
    if (jinaRes.ok) {
      const md = await jinaRes.text();
      const lines = md
        .split(/\r?\n/)
        .map((l) => l.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/^#+\s*/, '').trim())
        .filter(
          (l) =>
            l.length >= 55 &&
            !/^(Title:|URL Source:|Markdown Content:|Published Time:|Image|http|!\[|Menu|Login|Sign Up|Subscribe|Advertisement)/i.test(l)
        );
      if (lines.length > 0) {
        const wordCount = lines.slice(0, 16).join(' ').split(/\s+/).length;
        res.json({
          title: '',
          paragraphs: lines.slice(0, 16),
          imageUrl: ogImgMatch?.[1],
          readingTimeMin: Math.max(1, Math.round(wordCount / 180)),
        });
        return;
      }
    }

    res.json({ title: '', paragraphs: [], readingTimeMin: 1 });
  } catch (err) {
    console.error('Article reader error:', err);
    res.json({ title: '', paragraphs: [], readingTimeMin: 1 });
  }
});

app.post('/api/analyze-storm', (req, res) => {
  const { title, summary } = req.body as { title?: string; summary?: string };
  if (!title || typeof title !== 'string') {
    res.status(400).json({ error: 'Bulletin title is required' });
    return;
  }
  const analysis = analyzeStormAndWeather(title, summary ?? '', 'imd_bulletin');
  res.json(analysis);
});

app.get('/api/weather', async (req, res) => {
  try {
    const latParam = req.query.lat ? Number(req.query.lat) : undefined;
    const lonParam = req.query.lon ? Number(req.query.lon) : undefined;
    const name = typeof req.query.name === 'string' ? req.query.name : undefined;
    const region = typeof req.query.region === 'string' ? req.query.region : undefined;
    const country = typeof req.query.country === 'string' ? req.query.country : undefined;

    if (typeof latParam === 'number' && !Number.isNaN(latParam) && typeof lonParam === 'number' && !Number.isNaN(lonParam)) {
      const report = await fetchOfficialWeather({ lat: latParam, lon: lonParam, name, region, country });
      res.json(report);
      return;
    }

    const detected = await detectLocationByIp();
    const report = await fetchOfficialWeather({
      lat: detected.latitude,
      lon: detected.longitude,
      name: detected.name,
      region: detected.region,
      country: detected.country,
    });
    res.json(report);
  } catch (err) {
    console.error('Weather API error:', err);
    res.status(500).json({ error: 'Failed to fetch official weather data' });
  }
});

app.get('/api/locations/search', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const results = await searchLocations(q);
    res.json({ results });
  } catch (err) {
    console.error('Location search error:', err);
    res.status(500).json({ error: 'Location search failed' });
  }
});

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, time: new Date().toISOString() })}\n\n`);
  sseClients.add(res);

  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
});

// Background watcher checking for new storm / low-pressure / weather alerts every 90 seconds
setInterval(async () => {
  if (sseClients.size === 0) return;
  try {
    const feed = await fetchWeatherNewsFeed({ forceRefresh: true });
    for (const item of feed.items) {
      const ageMs = Date.now() - new Date(item.publishedAt).getTime();
      if (
        !seenBreakingIds.has(item.id) &&
        ageMs <= 6 * 60 * 60 * 1000 &&
        (item.isUrgent || item.weatherAnalysis.threatLevel !== 'CALM')
      ) {
        seenBreakingIds.add(item.id);
        broadcastNewsAlert(item);
        break;
      }
    }
  } catch (err) {
    console.error('Background watcher error:', err);
  }
}, 90_000);

// Serve built frontend in production
const distPath = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`PulseWire server running on http://localhost:${PORT}`);
});
