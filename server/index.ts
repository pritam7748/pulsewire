import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fetchAggregatedNews } from './newsSources.js';
import {
  detectLocationByIp,
  fetchOfficialWeather,
  searchLocations,
} from './weatherService.js';
import { analyzeMarketImpact } from './marketAnalyzer.js';
import type { NewsItem } from '../shared/types.js';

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

function broadcastNewsAlert(item: NewsItem) {
  const payload = JSON.stringify({
    type: 'NEWS_ALERT',
    item,
    timestamp: new Date().toISOString(),
  });
  for (const client of sseClients) {
    client.write(`event: news-alert\ndata: ${payload}\n\n`);
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'PulseWire API', timestamp: new Date().toISOString() });
});

app.get('/api/news', async (req, res) => {
  try {
    const city = typeof req.query.city === 'string' ? req.query.city : undefined;
    const region = typeof req.query.region === 'string' ? req.query.region : undefined;
    const country = typeof req.query.country === 'string' ? req.query.country : undefined;
    const refresh = req.query.refresh === 'true';

    const data = await fetchAggregatedNews({ city, region, country, forceRefresh: refresh });

    // Seed seen IDs on fetch so only genuinely new items trigger push alerts later
    if (seenBreakingIds.size === 0) {
      for (const item of data.items.slice(0, 40)) {
        seenBreakingIds.add(item.id);
      }
    }

    res.json(data);
  } catch (err) {
    console.error('Error fetching news:', err);
    res.status(500).json({ error: 'Failed to aggregate news feeds' });
  }
});

app.post('/api/analyze-impact', (req, res) => {
  const { title, summary } = req.body as { title?: string; summary?: string };
  if (!title || typeof title !== 'string') {
    res.status(400).json({ error: 'Headline title is required' });
    return;
  }
  const analysis = analyzeMarketImpact(title, summary ?? '', 'markets');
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

// Background watcher checking for new breaking / high-impact news every 90 seconds
setInterval(async () => {
  if (sseClients.size === 0) return;
  try {
    const feed = await fetchAggregatedNews({ forceRefresh: true });
    for (const item of feed.items) {
      if (!seenBreakingIds.has(item.id) && (item.isBreaking || item.marketImpact.magnitude === 'HIGH')) {
        seenBreakingIds.add(item.id);
        broadcastNewsAlert(item);
        break; // Emit top new alert per cycle to avoid flooding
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
