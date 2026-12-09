import type {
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

  const feeds = [
    { name: 'BBC World', region: 'Global', category: 'breaking' as const, url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
    { name: 'CNBC Markets', region: 'Markets', category: 'markets' as const, url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html' },
    { name: 'ESPN', region: 'Sports', category: 'sports' as const, url: 'https://www.espn.com/espn/rss/news' },
    { name: 'Variety', region: 'Cinema', category: 'movies' as const, url: 'https://variety.com/feed/' },
    { name: 'TechCrunch', region: 'Tech', category: 'tech' as const, url: 'https://techcrunch.com/feed/' },
    { name: `Local (${region})`, region, category: 'local' as const, url: `https://news.google.com/rss/search?q=${localQuery}&hl=en-IN&gl=IN&ceid=IN:en` },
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
          link?: string;
          pubDate?: string;
          thumbnail?: string;
        }>;
      };
      if (json.status !== 'ok' || !json.items) return;
      sourcesChecked.push(f.name);
      for (const raw of json.items.slice(0, 7)) {
        const title = (raw.title || '').trim();
        const summary = (raw.description || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220);
        if (!title || !raw.link) continue;
        const { marketImpact, importanceScore } = analyzeMarketImpactClient(title, summary, f.category);
        items.push({
          id: `${f.name}-${title.slice(0, 24)}`,
          title,
          summary: summary || `Coverage from ${f.name}`,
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

  const lat = location?.latitude ?? 22.5726;
  const lon = location?.longitude ?? 88.3639;
  const wRes = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max&timezone=auto&forecast_days=5`
  );
  const wData = await wRes.json();
  const cur = wData.current;
  const name = location?.name || 'Kolkata';
  const region = location?.region || 'West Bengal';
  const country = location?.country || 'India';

  return {
    location: {
      name,
      region,
      country,
      latitude: lat,
      longitude: lon,
      timezone: wData.timezone,
      displayLabel: [name, region, country].filter(Boolean).join(', '),
    },
    officialSources: ['WMO / Open-Meteo Official Assimilation', 'IMD / ECMWF / NOAA'],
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
    airQuality: { usAqi: null, pm25: null, category: 'Unavailable' },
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
