import type {
  ArticleContentResponse,
  LocationSearchResult,
  MarketImpact,
  NewsFeedResponse,
  NewsItem,
  WeatherReport,
} from '../../shared/types';
import { analyzeMarketImpactClient } from '../utils/marketAnalyzerClient';

const API_BASE = import.meta.env.VITE_API_BASE || '';

const WMO_CODES: Record<number, string> = {
  0: 'Clear Sky',
  1: 'Mainly Clear',
  2: 'Partly Cloudy',
  3: 'Overcast',
  45: 'Fog',
  51: 'Light Drizzle',
  53: 'Moderate Drizzle',
  61: 'Slight Rain',
  63: 'Moderate Rain',
  65: 'Heavy Rain',
  71: 'Slight Snow',
  80: 'Rain Showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm & Hail',
};

export interface UserLocation {
  latitude: number;
  longitude: number;
  name: string;
  region: string;
  country: string;
  displayLabel: string;
}

export async function fetchNewsFeed(
  location?: Partial<UserLocation>,
  forceRefresh = false
): Promise<NewsFeedResponse> {
  const params = new URLSearchParams();
  if (location?.name) params.set('city', location.name);
  if (location?.region) params.set('region', location.region);
  if (location?.country) params.set('country', location.country);
  if (forceRefresh) params.set('refresh', 'true');

  try {
    const res = await fetch(`${API_BASE}/api/news?${params.toString()}`, {
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) {
      return (await res.json()) as NewsFeedResponse;
    }
  } catch {
    // Fallback for static APK / GitHub Pages
  }

  return fetchStandaloneNewsFallback(location);
}

async function fetchStandaloneNewsFallback(location?: Partial<UserLocation>): Promise<NewsFeedResponse> {
  const city = location?.name || 'Kolkata';
  const region = location?.region || 'West Bengal';
  const country = location?.country || 'India';
  const localQuery = encodeURIComponent(`${city} ${region} news`);

  const isWestBengal = /west bengal|kolkata|howrah|siliguri|durgapur|asansol/i.test(`${city} ${region}`);

  const feeds = [
    { name: 'BBC World', region: 'Global', category: 'breaking' as const, url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
    { name: 'NYT World', region: 'USA / Global', category: 'world' as const, url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml' },
    { name: 'Al Jazeera', region: 'Global', category: 'world' as const, url: 'https://www.aljazeera.com/xml/rss/all.xml' },
    { name: 'CNBC Markets', region: 'Wall Street', category: 'markets' as const, url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html' },
    { name: 'Economic Times', region: 'India / NIFTY', category: 'markets' as const, url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms' },
    { name: 'ESPN', region: 'Sports', category: 'sports' as const, url: 'https://www.espn.com/espn/rss/news' },
    { name: 'Variety', region: 'Cinema', category: 'movies' as const, url: 'https://variety.com/feed/' },
    { name: 'TechCrunch', region: 'Tech', category: 'tech' as const, url: 'https://techcrunch.com/feed/' },
    { name: `Local (${region || city})`, region: region || city, category: 'local' as const, url: `https://news.google.com/rss/search?q=${localQuery}&hl=en-IN&gl=IN&ceid=IN:en` },
    ...(isWestBengal
      ? [
          { name: 'Anandabazar Patrika', region: 'West Bengal', category: 'local' as const, url: 'https://news.google.com/rss/search?q=anandabazar&hl=bn&gl=IN&ceid=IN:bn' },
          { name: 'R Bangla (Republic)', region: 'West Bengal', category: 'local' as const, url: 'https://news.google.com/rss/search?q=republic+bangla&hl=bn&gl=IN&ceid=IN:bn' },
          { name: 'ABP Ananda', region: 'West Bengal', category: 'local' as const, url: 'https://news.google.com/rss/search?q=abp+ananda&hl=bn&gl=IN&ceid=IN:bn' },
          { name: 'Sangbad Pratidin', region: 'West Bengal', category: 'local' as const, url: 'https://www.sangbadpratidin.in/feed/' },
        ]
      : []),
  ];

  const items: NewsItem[] = [];
  const sourcesChecked: string[] = [];

  await Promise.allSettled(
    feeds.map(async (f) => {
      const r = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(f.url)}`);
      if (!r.ok) return;
      const json = (await r.json()) as {
        status?: string;
        items?: Array<{
          title?: string;
          description?: string;
          content?: string;
          link?: string;
          pubDate?: string;
          thumbnail?: string;
        }>;
      };
      if (json.status !== 'ok' || !json.items) return;
      sourcesChecked.push(f.name);
      for (const raw of json.items.slice(0, 7)) {
        const title = (raw.title || '').trim();
        const fullClean = (raw.content || raw.description || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        const summary = fullClean.slice(0, 220);
        if (!title || !raw.link) continue;
        const { marketImpact, importanceScore } = analyzeMarketImpactClient(title, summary, f.category);
        items.push({
          id: `${f.name}-${title.slice(0, 24)}`,
          title,
          summary: summary || `Coverage from ${f.name}`,
          fullContent: fullClean.length > 200 ? fullClean : undefined,
          url: raw.link,
          source: f.name,
          sourceRegion: f.region,
          category: f.category,
          publishedAt: raw.pubDate ? new Date(raw.pubDate).toISOString() : new Date().toISOString(),
          imageUrl: raw.thumbnail || undefined,
          isBreaking: f.category === 'breaking' && importanceScore >= 65,
          importanceScore,
          marketImpact,
          localRelevance: f.category === 'local' ? `${city}, ${region}` : undefined,
        });
      }
    })
  );

  items.sort((a, b) => b.importanceScore - a.importanceScore);
  const marketItems = items.filter((i) => i.marketImpact.hasMarketImpact);
  const upCount = marketItems.filter((i) => i.marketImpact.direction === 'UP').length;
  const downCount = marketItems.filter((i) => i.marketImpact.direction === 'DOWN').length;
  const volatileCount = marketItems.filter((i) => i.marketImpact.direction === 'VOLATILE').length;

  return {
    items,
    sourcesChecked,
    totalSources: feeds.length,
    lastUpdated: new Date().toISOString(),
    locationLabel: [city, region, country].filter(Boolean).join(', '),
    marketPulseSummary: {
      overallBias: upCount > downCount ? 'UP' : downCount > upCount ? 'DOWN' : 'VOLATILE',
      upCount,
      downCount,
      volatileCount,
      topMoverTitle: marketItems[0]?.title,
    },
  };
}

export async function fetchWeatherReport(location?: Partial<UserLocation>): Promise<WeatherReport> {
  const params = new URLSearchParams();
  if (typeof location?.latitude === 'number' && typeof location?.longitude === 'number') {
    params.set('lat', String(location.latitude));
    params.set('lon', String(location.longitude));
    if (location.name) params.set('name', location.name);
    if (location.region) params.set('region', location.region);
    if (location.country) params.set('country', location.country);
  }

  try {
    const res = await fetch(`${API_BASE}/api/weather?${params.toString()}`, {
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      return (await res.json()) as WeatherReport;
    }
  } catch {
    // Fallback directly to official Open-Meteo API
  }

  let lat = location?.latitude;
  let lon = location?.longitude;
  let name = location?.name || '';
  let region = location?.region || '';
  let country = location?.country || '';

  if (typeof lat !== 'number' || typeof lon !== 'number') {
    try {
      const ipRes = await fetch('https://ipwho.is/', { signal: AbortSignal.timeout(5000) });
      if (ipRes.ok) {
        const ip = (await ipRes.json()) as {
          success?: boolean;
          latitude?: number;
          longitude?: number;
          city?: string;
          region?: string;
          country?: string;
        };
        if (ip.success && typeof ip.latitude === 'number' && typeof ip.longitude === 'number') {
          lat = ip.latitude;
          lon = ip.longitude;
          name = ip.city || ip.region || 'Local Area';
          region = ip.region || '';
          country = ip.country || '';
        }
      }
    } catch {
      // ignore
    }
  }

  if (typeof lat !== 'number' || typeof lon !== 'number') {
    lat = 22.5726;
    lon = 88.3639;
    name = 'Kolkata';
    region = 'West Bengal';
    country = 'India';
  } else if (!name) {
    try {
      const rev = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&accept-language=en`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (rev.ok) {
        const revJson = (await rev.json()) as {
          address?: { city?: string; town?: string; village?: string; state?: string; country?: string };
        };
        name = revJson.address?.city || revJson.address?.town || revJson.address?.village || 'Current Location';
        region = revJson.address?.state || '';
        country = revJson.address?.country || '';
      }
    } catch {
      name = 'Current Location';
    }
  }

  const [wRes, aqiRes] = await Promise.all([
    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max&timezone=auto&forecast_days=5`
    ),
    fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5&timezone=auto`).catch(
      () => null
    ),
  ]);
  const wData = await wRes.json();
  const cur = wData.current;
  let usAqi: number | null = null;
  let pm25: number | null = null;
  if (aqiRes && aqiRes.ok) {
    const aqiJson = (await aqiRes.json()) as { current?: { us_aqi?: number; pm2_5?: number } };
    usAqi = typeof aqiJson.current?.us_aqi === 'number' ? aqiJson.current.us_aqi : null;
    pm25 = typeof aqiJson.current?.pm2_5 === 'number' ? aqiJson.current.pm2_5 : null;
  }

  const aqiCategory =
    usAqi === null
      ? 'Unavailable'
      : usAqi <= 50
        ? 'Good'
        : usAqi <= 100
          ? 'Moderate'
          : usAqi <= 150
            ? 'Unhealthy (Sensitive)'
            : 'Unhealthy';

  return {
    location: {
      name,
      region,
      country,
      latitude: lat,
      longitude: lon,
      timezone: wData.timezone,
      displayLabel: [name, region, country].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i).join(', '),
    },
    officialSources: ['WMO / Open-Meteo Official Assimilation', /india/i.test(country) ? 'IMD / ECMWF / NOAA' : 'ECMWF / NOAA / DWD'],
    current: {
      temperatureC: cur.temperature_2m,
      feelsLikeC: cur.apparent_temperature,
      humidity: cur.relative_humidity_2m,
      windSpeedKmh: cur.wind_speed_10m,
      windDirection: cur.wind_direction_10m,
      precipitationMm: cur.precipitation,
      cloudCover: cur.cloud_cover,
      pressureHpa: cur.pressure_msl,
      uvIndex: wData.daily.uv_index_max?.[0] ?? 0,
      weatherCode: cur.weather_code,
      condition: WMO_CODES[cur.weather_code] ?? 'Variable',
      isDay: cur.is_day === 1,
      observedAt: cur.time,
    },
    airQuality: { usAqi, pm25, category: aqiCategory },
    daily: (wData.daily.time ?? []).map((date: string, i: number) => ({
      date,
      tempMaxC: wData.daily.temperature_2m_max[i],
      tempMinC: wData.daily.temperature_2m_min[i],
      precipitationProb: wData.daily.precipitation_probability_max[i],
      weatherCode: wData.daily.weather_code[i],
      condition: WMO_CODES[wData.daily.weather_code[i]] ?? 'Variable',
      uvMax: wData.daily.uv_index_max[i],
    })),
    advisories: [
      {
        level: 'NORMAL',
        title: 'Official Meteorological Feed Active',
        detail: 'Live local conditions synced from official global weather models.',
      },
    ],
    fetchedAt: new Date().toISOString(),
  };
}

export async function searchLocationsApi(query: string): Promise<LocationSearchResult[]> {
  if (!query.trim()) return [];
  try {
    const res = await fetch(`${API_BASE}/api/locations/search?q=${encodeURIComponent(query)}`);
    if (res.ok) {
      const data = (await res.json()) as { results: LocationSearchResult[] };
      return data.results;
    }
  } catch {
    // Direct fallback
  }
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=8&language=en&format=json`;
  const r = await fetch(url);
  if (!r.ok) return [];
  const d = (await r.json()) as {
    results?: Array<{ name: string; admin1?: string; country?: string; latitude: number; longitude: number }>;
  };
  return (d.results ?? []).map((item) => ({
    name: item.name,
    admin1: item.admin1,
    country: item.country ?? '',
    latitude: item.latitude,
    longitude: item.longitude,
    displayLabel: [item.name, item.admin1, item.country].filter(Boolean).join(', '),
  }));
}

export async function analyzeHeadlineApi(
  title: string,
  summary: string
): Promise<{ marketImpact: MarketImpact; importanceScore: number }> {
  try {
    const res = await fetch(`${API_BASE}/api/analyze-impact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, summary }),
    });
    if (res.ok) {
      return (await res.json()) as { marketImpact: MarketImpact; importanceScore: number };
    }
  } catch {
    // Fallback
  }
  return analyzeMarketImpactClient(title, summary, 'markets');
}

export async function fetchArticleContent(item: NewsItem): Promise<ArticleContentResponse> {
  // 1. Try backend extractor when Node server is running
  try {
    const res = await fetch(`${API_BASE}/api/article?url=${encodeURIComponent(item.url)}`, {
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      const data = (await res.json()) as ArticleContentResponse;
      if (data.paragraphs && data.paragraphs.length >= 2) {
        return data;
      }
    }
  } catch {
    // Fallback to client-side reader extraction
  }

  // 2. Try r.jina.ai clean reader extraction (CORS enabled) for GitHub Pages / Android APK
  try {
    const r = await fetch(`https://r.jina.ai/${item.url}`, { signal: AbortSignal.timeout(10000) });
    if (r.ok) {
      const md = await r.text();
      const lines = md
        .split(/\r?\n/)
        .map((l) => l.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/^#+\s*/, '').trim())
        .filter(
          (l) =>
            l.length >= 55 &&
            !/^(Title:|URL Source:|Markdown Content:|Published Time:|Image|http|!\[|Menu|Login|Sign Up|Subscribe|Advertisement|Cookie|Privacy)/i.test(l)
        );
      if (lines.length >= 2) {
        const words = lines.slice(0, 16).join(' ').split(/\s+/).length;
        return {
          title: item.title,
          paragraphs: lines.slice(0, 16),
          imageUrl: item.imageUrl,
          sourceName: item.source,
          readingTimeMin: Math.max(1, Math.round(words / 180)),
        };
      }
    }
  } catch {
    // Fallback to preserved RSS fullContent
  }

  const baseText = item.fullContent || item.summary;
  const fallbackParagraphs = baseText
    .split(/(?<=[.।!?])\s+/)
    .reduce<string[]>((acc, sentence) => {
      const last = acc[acc.length - 1];
      if (!last || last.length > 260) {
        acc.push(sentence);
      } else {
        acc[acc.length - 1] = `${last} ${sentence}`;
      }
      return acc;
    }, [])
    .filter(Boolean);

  return {
    title: item.title,
    paragraphs: fallbackParagraphs.length > 0 ? fallbackParagraphs : [item.summary],
    imageUrl: item.imageUrl,
    sourceName: item.source,
    readingTimeMin: 1,
  };
}
