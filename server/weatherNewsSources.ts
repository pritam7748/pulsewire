import Parser from 'rss-parser';
import crypto from 'node:crypto';
import type { StormThreatLevel, WeatherCategory, WeatherNewsFeedResponse, WeatherNewsItem } from '../shared/types.js';
import { analyzeStormAndWeather, isWeatherRelevant } from './stormAnalyzer.js';

interface WeatherFeedSource {
  name: string;
  region: string;
  category: Exclude<WeatherCategory, 'all'>;
  url: string;
  strictWeatherFilter?: boolean;
}

type CustomItem = {
  mediaContent?: { $?: { url?: string } } | Array<{ $?: { url?: string } }>;
  mediaThumbnail?: { $?: { url?: string } } | Array<{ $?: { url?: string } }>;
  enclosure?: { url?: string };
  contentEncoded?: string;
};

const parser = new Parser<Record<string, unknown>, CustomItem>({
  timeout: 8000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) PulseWireWeather/2.0',
    Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
  },
  customFields: {
    item: [
      ['media:content', 'mediaContent'],
      ['media:thumbnail', 'mediaThumbnail'],
      ['content:encoded', 'contentEncoded'],
    ],
  },
});

function stripHtml(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractImageUrl(item: Parser.Item & CustomItem): string | undefined {
  if (item.enclosure?.url && /\.(jpg|jpeg|png|webp)/i.test(item.enclosure.url)) {
    return item.enclosure.url;
  }
  const mc = Array.isArray(item.mediaContent) ? item.mediaContent[0] : item.mediaContent;
  if (mc?.$?.url) return mc.$.url;

  const mt = Array.isArray(item.mediaThumbnail) ? item.mediaThumbnail[0] : item.mediaThumbnail;
  if (mt?.$?.url) return mt.$.url;

  const html = item.contentEncoded || item.content || '';
  const match = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (match?.[1] && match[1].startsWith('http')) {
    return match[1];
  }
  return undefined;
}

function buildSources(city: string, region: string, country: string): WeatherFeedSource[] {
  const locPart = [city, region].filter((v) => v && !/local area|current location/i.test(v)).join(' OR ') || country || 'India';
  const isIndia = /india/i.test(country) || /west bengal|kolkata|delhi|mumbai|odisha|chennai/i.test(locPart);
  const isBengal = /west bengal|kolkata|howrah|siliguri|durgapur|asansol|digha|sundarbans/i.test(`${city} ${region}`);
  const gl = isIndia ? 'IN' : 'US';
  const ceid = isIndia ? 'IN:en' : 'US:en';

  const sources: WeatherFeedSource[] = [
    {
      name: `Local Weather (${region || city})`,
      region: [city, region, country].filter(Boolean).join(', ') || 'Local',
      category: 'local_weather',
      url: `https://news.google.com/rss/search?q=(${encodeURIComponent(locPart)})+weather+OR+rain+OR+storm+OR+cyclone+when:2d&hl=en-${gl}&gl=${gl}&ceid=${ceid}`,
      strictWeatherFilter: true,
    },
    {
      name: 'GDACS Cyclone & Storm Alerts',
      region: 'UN / Global Official',
      category: 'cyclone',
      url: 'https://www.gdacs.org/xml/rss.xml',
      strictWeatherFilter: false,
    },
    {
      name: 'NOAA Hurricane Center',
      region: 'NOAA Official',
      category: 'cyclone',
      url: 'https://www.nhc.noaa.gov/index-at.xml',
      strictWeatherFilter: false,
    },
    {
      name: 'TOI Weather & Climate',
      region: 'India',
      category: 'imd_bulletin',
      url: 'https://timesofindia.indiatimes.com/rssfeeds/2647163.cms',
      strictWeatherFilter: true,
    },
    {
      name: 'BBC Weather & Climate',
      region: 'UK / Global',
      category: 'rain_storm',
      url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml',
      strictWeatherFilter: true,
    },
  ];

  if (isIndia) {
    sources.push({
      name: 'IMD & Bay of Bengal Watch',
      region: 'India Meteorological Dept',
      category: 'imd_bulletin',
      url: 'https://news.google.com/rss/search?q=IMD+cyclone+OR+%22low+pressure%22+OR+%22Bay+of+Bengal%22+weather+when:2d&hl=en-IN&gl=IN&ceid=IN:en',
      strictWeatherFilter: true,
    });
  }

  if (isBengal || isIndia) {
    sources.push(
      {
        name: 'আবহাওয়া দপ্তর ও নিম্নচাপ (বাংলা)',
        region: 'West Bengal / Bay of Bengal',
        category: 'low_pressure',
        url: 'https://news.google.com/rss/search?q=(%E0%A6%86%E0%A6%AC%E0%A6%B9%E0%A6%BE%E0%A6%93%E0%A6%AF%E0%A6%BC%E0%A6%BE+%E0%A6%A6%E0%A6%AA%E0%A7%8D%E0%A6%A4%E0%A6%B0+OR+%E0%A6%A8%E0%A6%BF%E0%A6%AE%E0%A7%8D%E0%A6%A8%E0%A6%9A%E0%A6%BE%E0%A6%AA+OR+%E0%A6%98%E0%A7%82%E0%A6%B0%E0%A7%8D%E0%A6%A3%E0%A6%BF%E0%A6%9D%E0%A6%A1%E0%A6%BC+OR+%E0%A6%9D%E0%A6%A1%E0%A6%BC+%E0%A6%AC%E0%A7%83%E0%A6%B7%E0%A7%8D%E0%A6%9F%E0%A6%BF)+when:2d&hl=bn&gl=IN&ceid=IN:bn',
        strictWeatherFilter: true,
      },
      {
        name: 'Sangbad Pratidin (WB Weather)',
        region: 'West Bengal',
        category: 'local_weather',
        url: 'https://www.sangbadpratidin.in/feed/',
        strictWeatherFilter: true,
      }
    );
  }

  return sources;
}

const feedCache = new Map<string, { timestamp: number; data: WeatherNewsFeedResponse }>();
const CACHE_TTL_MS = 2 * 60 * 1000;

export async function fetchWeatherNewsFeed(options: {
  city?: string;
  region?: string;
  country?: string;
  forceRefresh?: boolean;
}): Promise<WeatherNewsFeedResponse> {
  const city = options.city?.trim() || 'Kolkata';
  const region = options.region?.trim() || 'West Bengal';
  const country = options.country?.trim() || 'India';
  const cacheKey = `${city}|${region}|${country}`.toLowerCase();

  const cached = feedCache.get(cacheKey);
  if (!options.forceRefresh && cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const allSources = buildSources(city, region, country);

  const results = await Promise.allSettled(
    allSources.map(async (source) => {
      const feed = await parser.parseURL(source.url);
      const items: WeatherNewsItem[] = [];

      for (const raw of (feed.items ?? []).slice(0, 15)) {
        const title = stripHtml(raw.title ?? '');
        if (!title || title.length < 10) continue;

        const rawDesc = raw.contentEncoded || raw.content || raw.contentSnippet || raw.summary || '';
        const fullClean = stripHtml(rawDesc);

        if (source.strictWeatherFilter && !isWeatherRelevant(title, fullClean)) {
          continue;
        }

        let summary = fullClean;
        if (!summary || summary.length < 15) {
          summary = `Meteorological update from ${source.name} (${source.region}). Open to read full details inside the app.`;
        } else if (summary.length > 260) {
          summary = `${summary.slice(0, 257).trim()}...`;
        }

        const url = raw.link || '';
        if (!url) continue;

        const publishedAt = raw.isoDate || raw.pubDate || new Date().toISOString();
        const parsedDate = new Date(publishedAt);
        const safeIso = Number.isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString();

        const { category, weatherAnalysis, importanceScore, isUrgent } = analyzeStormAndWeather(
          title,
          fullClean || summary,
          source.category
        );

        const ageHours = (Date.now() - new Date(safeIso).getTime()) / (1000 * 60 * 60);
        const id = crypto.createHash('sha1').update(`${title.toLowerCase()}|${source.name}`).digest('hex').slice(0, 14);

        items.push({
          id,
          title,
          summary,
          fullContent: fullClean.length > 180 ? fullClean : undefined,
          url,
          source: source.name,
          sourceRegion: source.region,
          category,
          publishedAt: safeIso,
          imageUrl: extractImageUrl(raw),
          isUrgent: isUrgent && ageHours <= 12,
          importanceScore: ageHours <= 6 ? Math.min(100, importanceScore + 10) : importanceScore,
          weatherAnalysis,
          localRelevance: source.category === 'local_weather' ? `${city}${region ? `, ${region}` : ''}` : undefined,
        });
      }

      return { sourceName: source.name, items };
    })
  );

  const seenTitles = new Set<string>();
  const merged: WeatherNewsItem[] = [];
  const sourcesChecked: string[] = [];

  for (const res of results) {
    if (res.status === 'fulfilled') {
      sourcesChecked.push(res.value.sourceName);
      for (const item of res.value.items) {
        const normKey = item.title
          .toLowerCase()
          .replace(/[^a-z0-9\u0980-\u09FF ]/g, '')
          .split(' ')
          .slice(0, 8)
          .join(' ');
        if (!seenTitles.has(normKey)) {
          seenTitles.add(normKey);
          merged.push(item);
        }
      }
    }
  }

  // Sort strictly newest-first (same 2h window breaks ties by importance)
  merged.sort((a, b) => {
    const tA = new Date(a.publishedAt).getTime();
    const tB = new Date(b.publishedAt).getTime();
    if (Math.abs(tB - tA) > 2 * 60 * 60 * 1000) {
      return tB - tA;
    }
    const scoreA = a.importanceScore + (a.isUrgent ? 10 : 0);
    const scoreB = b.importanceScore + (b.isUrgent ? 10 : 0);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return tB - tA;
  });

  const todayItems = merged.filter((i) => Date.now() - new Date(i.publishedAt).getTime() <= 24 * 60 * 60 * 1000);
  const pulseBase = todayItems.length > 0 ? todayItems : merged;
  const cycloneCount = pulseBase.filter((i) => i.weatherAnalysis.threatLevel === 'CYCLONE').length;
  const lowPressureCount = pulseBase.filter(
    (i) => i.weatherAnalysis.isLowPressure || i.weatherAnalysis.threatLevel === 'LOW_PRESSURE' || i.weatherAnalysis.threatLevel === 'DEPRESSION'
  ).length;
  const rainStormCount = pulseBase.filter((i) => i.weatherAnalysis.threatLevel === 'SEVERE_STORM').length;

  let overallThreat: StormThreatLevel = 'CALM';
  if (cycloneCount > 0) overallThreat = 'CYCLONE';
  else if (pulseBase.some((i) => i.weatherAnalysis.threatLevel === 'DEPRESSION')) overallThreat = 'DEPRESSION';
  else if (lowPressureCount > 0) overallThreat = 'LOW_PRESSURE';
  else if (rainStormCount > 0) overallThreat = 'SEVERE_STORM';

  const response: WeatherNewsFeedResponse = {
    items: merged.slice(0, 80),
    sourcesChecked,
    totalSources: allSources.length,
    lastUpdated: new Date().toISOString(),
    locationLabel: [city, region, country].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i).join(', '),
    stormPulseSummary: {
      overallThreat,
      cycloneCount,
      lowPressureCount,
      rainStormCount,
      topAlertTitle: pulseBase.find((i) => i.weatherAnalysis.threatLevel !== 'CALM')?.title ?? pulseBase[0]?.title,
    },
  };

  feedCache.set(cacheKey, { timestamp: Date.now(), data: response });
  return response;
}
