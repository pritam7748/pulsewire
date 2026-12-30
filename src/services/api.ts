import type {
  ArticleContentResponse,
  LocationSearchResult,
  StormMonitorStatus,
  StormThreatLevel,
  WeatherAlertAnalysis,
  WeatherCategory,
  WeatherForecastDay,
  WeatherHourlyPoint,
  WeatherNewsFeedResponse,
  WeatherNewsItem,
  WeatherReport,
} from '../../shared/types';
import { analyzeStormClient, isWeatherRelevantClient } from '../utils/stormAnalyzerClient';

const API_BASE = import.meta.env.VITE_API_BASE || '';

const WMO_CODES: Record<number, string> = {
  0: 'Clear Sky',
  1: 'Mainly Clear',
  2: 'Partly Cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Rime Fog',
  51: 'Light Drizzle',
  53: 'Moderate Drizzle',
  55: 'Dense Drizzle',
  61: 'Slight Rain',
  63: 'Moderate Rain',
  65: 'Heavy Rain',
  71: 'Slight Snow',
  80: 'Rain Showers',
  81: 'Moderate Showers',
  82: 'Violent Showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm & Hail',
  99: 'Severe Thunderstorm',
};

export interface UserLocation {
  latitude: number;
  longitude: number;
  name: string;
  region: string;
  country: string;
  displayLabel: string;
}

export async function fetchWeatherNewsFeed(
  location?: Partial<UserLocation>,
  forceRefresh = false
): Promise<WeatherNewsFeedResponse> {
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
      return (await res.json()) as WeatherNewsFeedResponse;
    }
  } catch {
    // Fallback for static GitHub Pages / Capacitor Android APK
  }

  return fetchStandaloneWeatherNewsFallback(location);
}

async function fetchStandaloneWeatherNewsFallback(location?: Partial<UserLocation>): Promise<WeatherNewsFeedResponse> {
  const city = location?.name || 'Kolkata';
  const region = location?.region || 'West Bengal';
  const country = location?.country || 'India';
  const isIndia = /india/i.test(country) || /west bengal|kolkata|delhi|mumbai|odisha/i.test(`${city} ${region}`);
  const isBengal = /west bengal|kolkata|howrah|siliguri|durgapur|asansol|digha/i.test(`${city} ${region}`);
  const localQuery = encodeURIComponent(`(${city} OR ${region}) weather OR rain OR storm OR cyclone`);

  const feeds: Array<{ name: string; region: string; category: Exclude<WeatherCategory, 'all'>; url: string; strict?: boolean }> = [
    { name: `Local Weather (${region || city})`, region: region || city, category: 'local_weather', url: `https://news.google.com/rss/search?q=${localQuery}+when:2d&hl=en-IN&gl=IN&ceid=IN:en`, strict: true },
    { name: 'GDACS Cyclone & Storm Alerts', region: 'UN / Global', category: 'cyclone', url: 'https://www.gdacs.org/xml/rss.xml', strict: false },
    { name: 'NOAA Hurricane Center', region: 'NOAA Official', category: 'cyclone', url: 'https://www.nhc.noaa.gov/index-at.xml', strict: false },
    { name: 'TOI Weather & Climate', region: 'India', category: 'imd_bulletin', url: 'https://timesofindia.indiatimes.com/rssfeeds/2647163.cms', strict: true },
    { name: 'BBC Weather & Climate', region: 'Global', category: 'rain_storm', url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', strict: true },
  ];

  if (isIndia) {
    feeds.push({
      name: 'IMD & Bay of Bengal Watch',
      region: 'India Met Dept',
      category: 'imd_bulletin',
      url: 'https://news.google.com/rss/search?q=IMD+cyclone+OR+%22low+pressure%22+OR+%22Bay+of+Bengal%22+weather+when:2d&hl=en-IN&gl=IN&ceid=IN:en',
      strict: true,
    });
  }

  if (isBengal || isIndia) {
    feeds.push(
      {
        name: 'আবহাওয়া দপ্তর ও নিম্নচাপ (বাংলা)',
        region: 'West Bengal',
        category: 'low_pressure',
        url: 'https://news.google.com/rss/search?q=(%E0%A6%86%E0%A6%AC%E0%A6%B9%E0%A6%BE%E0%A6%93%E0%A6%AF%E0%A6%BC%E0%A6%BE+%E0%A6%A6%E0%A6%AA%E0%A7%8D%E0%A6%A4%E0%A6%B0+OR+%E0%A6%A8%E0%A6%BF%E0%A6%AE%E0%A7%8D%E0%A6%A8%E0%A6%9A%E0%A6%BE%E0%A6%AA+OR+%E0%A6%98%E0%A7%82%E0%A6%B0%E0%A7%8D%E0%A6%A3%E0%A6%BF%E0%A6%9D%E0%A6%A1%E0%A6%BC+OR+%E0%A6%9D%E0%A6%A1%E0%A6%BC+%E0%A6%AC%E0%A7%83%E0%A6%B7%E0%A7%8D%E0%A6%9F%E0%A6%BF)+when:2d&hl=bn&gl=IN&ceid=IN:bn',
        strict: true,
      },
      {
        name: 'Sangbad Pratidin (WB Weather)',
        region: 'West Bengal',
        category: 'local_weather',
        url: 'https://www.sangbadpratidin.in/feed/',
        strict: true,
      }
    );
  }

  const items: WeatherNewsItem[] = [];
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
      for (const raw of json.items.slice(0, 12)) {
        const title = (raw.title || '').trim();
        const fullClean = (raw.content || raw.description || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        if (!title || !raw.link) continue;
        if (f.strict && !isWeatherRelevantClient(title, fullClean)) continue;

        const publishedIso = raw.pubDate ? new Date(raw.pubDate.replace(' ', 'T')).toISOString() : new Date().toISOString();
        const safeIso = Number.isNaN(new Date(publishedIso).getTime()) ? new Date().toISOString() : publishedIso;
        const ageHours = (Date.now() - new Date(safeIso).getTime()) / (1000 * 60 * 60);
        const summary = fullClean.slice(0, 220) || `Weather bulletin from ${f.name}`;
        const { category, weatherAnalysis, importanceScore, isUrgent } = analyzeStormClient(title, fullClean || summary, f.category);
        items.push({
          id: `${f.name}-${title.slice(0, 28)}`,
          title,
          summary,
          fullContent: fullClean.length > 180 ? fullClean : undefined,
          url: raw.link,
          source: f.name,
          sourceRegion: f.region,
          category,
          publishedAt: safeIso,
          imageUrl: raw.thumbnail || undefined,
          isUrgent: isUrgent && ageHours <= 12,
          importanceScore: ageHours <= 6 ? Math.min(100, importanceScore + 10) : importanceScore,
          weatherAnalysis,
          localRelevance: f.category === 'local_weather' ? `${city}, ${region}` : undefined,
        });
      }
    })
  );

  items.sort((a, b) => {
    const tA = new Date(a.publishedAt).getTime();
    const tB = new Date(b.publishedAt).getTime();
    if (Math.abs(tB - tA) > 2 * 60 * 60 * 1000) return tB - tA;
    return b.importanceScore - a.importanceScore;
  });

  const todayItems = items.filter((i) => Date.now() - new Date(i.publishedAt).getTime() <= 24 * 60 * 60 * 1000);
  const pulseBase = todayItems.length > 0 ? todayItems : items;
  const cycloneCount = pulseBase.filter((i) => i.weatherAnalysis.threatLevel === 'CYCLONE').length;
  const lowPressureCount = pulseBase.filter((i) => i.weatherAnalysis.isLowPressure).length;
  const rainStormCount = pulseBase.filter((i) => i.weatherAnalysis.threatLevel === 'SEVERE_STORM').length;

  let overallThreat: StormThreatLevel = 'CALM';
  if (cycloneCount > 0) overallThreat = 'CYCLONE';
  else if (pulseBase.some((i) => i.weatherAnalysis.threatLevel === 'DEPRESSION')) overallThreat = 'DEPRESSION';
  else if (lowPressureCount > 0) overallThreat = 'LOW_PRESSURE';
  else if (rainStormCount > 0) overallThreat = 'SEVERE_STORM';

  return {
    items,
    sourcesChecked,
    totalSources: feeds.length,
    lastUpdated: new Date().toISOString(),
    locationLabel: [city, region, country].filter(Boolean).join(', '),
    stormPulseSummary: {
      overallThreat,
      cycloneCount,
      lowPressureCount,
      rainStormCount,
      topAlertTitle: pulseBase.find((i) => i.weatherAnalysis.threatLevel !== 'CALM')?.title ?? pulseBase[0]?.title,
    },
  };
}

function computeStormMonitorClient(
  currentPressure: number,
  hourly: WeatherHourlyPoint[],
  bobPressure?: number
): StormMonitorStatus {
  const pressures = hourly.map((h) => h.pressureHpa).filter((p) => Number.isFinite(p));
  const minPressure24h = pressures.length > 0 ? Math.min(currentPressure, ...pressures) : currentPressure;
  const maxGust24h = hourly.length > 0 ? Math.max(...hourly.map((h) => h.windGustsKmh)) : 0;
  const maxCape24h = hourly.length > 0 ? Math.max(...hourly.map((h) => h.cape)) : 0;

  const firstP = pressures[0] ?? currentPressure;
  const next12P = pressures[Math.min(12, pressures.length - 1)] ?? currentPressure;
  const deltaP = next12P - firstP;

  let pressureTrend: StormMonitorStatus['pressureTrend'] = 'STEADY';
  if (deltaP <= -4) pressureTrend = 'FALLING_FAST';
  else if (deltaP <= -1.5) pressureTrend = 'FALLING';
  else if (deltaP >= 2) pressureTrend = 'RISING';

  const effectiveMinP = typeof bobPressure === 'number' ? Math.min(minPressure24h, bobPressure) : minPressure24h;

  let level: StormThreatLevel = 'CALM';
  let headline = 'No Active Low-Pressure or Cyclone Threat';
  let detail = `Atmospheric pressure is steady around ${Math.round(currentPressure)} hPa with no deep depression signatures over your area.`;

  if (effectiveMinP <= 994 || maxGust24h >= 75) {
    level = 'CYCLONE';
    headline = 'Cyclone / Deep Storm Conditions Detected';
    detail = `Very low pressure (${Math.round(effectiveMinP)} hPa) or severe wind gusts (${Math.round(maxGust24h)} km/h) detected.`;
  } else if (effectiveMinP <= 1000 || (pressureTrend === 'FALLING_FAST' && maxGust24h >= 50)) {
    level = 'DEPRESSION';
    headline = 'Depression / Intensifying Low-Pressure Watch';
    detail = `Pressure dropping toward ${Math.round(effectiveMinP)} hPa with gusts up to ${Math.round(maxGust24h)} km/h.`;
  } else if (effectiveMinP <= 1004 || pressureTrend === 'FALLING_FAST') {
    level = 'LOW_PRESSURE';
    headline = 'Low-Pressure System Watch (Nimnochap)';
    detail = `Barometric pressure at ${Math.round(effectiveMinP)} hPa (${pressureTrend.replace('_', ' ').toLowerCase()}). Watch Met bulletins.`;
  } else if (maxCape24h >= 1200 || maxGust24h >= 45 || hourly.some((h) => [95, 96, 99, 65, 82].includes(h.weatherCode))) {
    level = 'SEVERE_STORM';
    headline = 'Thunderstorm / Heavy Rain Potential';
    detail = `High convective storm energy (CAPE ${Math.round(maxCape24h)} J/kg) and gusts up to ${Math.round(maxGust24h)} km/h.`;
  }

  return {
    level,
    pressureTrend,
    minPressure24h: Math.round(minPressure24h),
    maxGust24h: Math.round(maxGust24h),
    maxCape24h: Math.round(maxCape24h),
    headline,
    detail,
    bayOfBengalPressureHpa: typeof bobPressure === 'number' ? Math.round(bobPressure) : undefined,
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

  const [wRes, aqiRes, bobRes] = await Promise.all([
    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_gusts_10m,wind_direction_10m&hourly=temperature_2m,precipitation_probability,precipitation,pressure_msl,wind_speed_10m,wind_gusts_10m,cape,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max&timezone=auto&forecast_days=7`
    ),
    fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5&timezone=auto`).catch(
      () => null
    ),
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=16.5&longitude=88.5&current=pressure_msl&timezone=UTC`).catch(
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

  let bobPressure: number | undefined;
  if (bobRes && bobRes.ok && (/india|bangladesh/i.test(country) || /bengal|kolkata|odisha/i.test(region))) {
    const bobJson = (await bobRes.json()) as { current?: { pressure_msl?: number } };
    if (typeof bobJson.current?.pressure_msl === 'number') {
      bobPressure = bobJson.current.pressure_msl;
    }
  }

  const nowHourPrefix = String(cur.time).slice(0, 13);
  let startIdx = (wData.hourly?.time ?? []).findIndex((t: string) => t.startsWith(nowHourPrefix));
  if (startIdx < 0) startIdx = 0;

  const hourly: WeatherHourlyPoint[] = (wData.hourly?.time ?? [])
    .slice(startIdx, startIdx + 24)
    .map((time: string, offset: number) => {
      const i = startIdx + offset;
      const code = wData.hourly?.weather_code?.[i] ?? 0;
      return {
        time,
        temperatureC: wData.hourly?.temperature_2m?.[i] ?? cur.temperature_2m,
        precipitationProb: wData.hourly?.precipitation_probability?.[i] ?? 0,
        precipitationMm: wData.hourly?.precipitation?.[i] ?? 0,
        pressureHpa: wData.hourly?.pressure_msl?.[i] ?? cur.pressure_msl,
        windSpeedKmh: wData.hourly?.wind_speed_10m?.[i] ?? cur.wind_speed_10m,
        windGustsKmh: wData.hourly?.wind_gusts_10m?.[i] ?? cur.wind_gusts_10m ?? cur.wind_speed_10m,
        cape: wData.hourly?.cape?.[i] ?? 0,
        weatherCode: code,
        condition: WMO_CODES[code] ?? 'Variable',
      };
    });

  const daily: WeatherForecastDay[] = (wData.daily?.time ?? []).map((date: string, i: number) => ({
    date,
    tempMaxC: wData.daily.temperature_2m_max[i],
    tempMinC: wData.daily.temperature_2m_min[i],
    precipitationProb: wData.daily.precipitation_probability_max[i],
    precipitationSumMm: wData.daily.precipitation_sum?.[i] ?? 0,
    windMaxKmh: wData.daily.wind_speed_10m_max?.[i] ?? 0,
    weatherCode: wData.daily.weather_code[i],
    condition: WMO_CODES[wData.daily.weather_code[i]] ?? 'Variable',
    uvMax: wData.daily.uv_index_max[i],
  }));

  const stormMonitor = computeStormMonitorClient(cur.pressure_msl, hourly, bobPressure);
  const aqiCategory =
    usAqi === null ? 'Unavailable' : usAqi <= 50 ? 'Good' : usAqi <= 100 ? 'Moderate' : usAqi <= 150 ? 'Unhealthy (Sensitive)' : 'Unhealthy';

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
      windGustsKmh: cur.wind_gusts_10m ?? cur.wind_speed_10m,
      windDirection: cur.wind_direction_10m,
      precipitationMm: cur.precipitation,
      cloudCover: cur.cloud_cover,
      pressureHpa: cur.pressure_msl,
      uvIndex: daily[0]?.uvMax ?? 0,
      cape: hourly[0]?.cape ?? 0,
      weatherCode: cur.weather_code,
      condition: WMO_CODES[cur.weather_code] ?? 'Variable',
      isDay: cur.is_day === 1,
      observedAt: cur.time,
    },
    hourly,
    airQuality: { usAqi, pm25, category: aqiCategory },
    daily,
    advisories: [
      {
        level: stormMonitor.level === 'CYCLONE' || stormMonitor.level === 'DEPRESSION' ? 'WARNING' : stormMonitor.level === 'LOW_PRESSURE' ? 'WATCH' : 'NORMAL',
        title: stormMonitor.headline,
        detail: stormMonitor.detail,
      },
    ],
    stormMonitor,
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

export async function analyzeStormHeadlineApi(
  title: string,
  summary: string
): Promise<{ weatherAnalysis: WeatherAlertAnalysis; importanceScore: number }> {
  try {
    const res = await fetch(`${API_BASE}/api/analyze-storm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, summary }),
    });
    if (res.ok) {
      return (await res.json()) as { weatherAnalysis: WeatherAlertAnalysis; importanceScore: number };
    }
  } catch {
    // Fallback
  }
  return analyzeStormClient(title, summary, 'imd_bulletin');
}

export async function fetchArticleContent(item: WeatherNewsItem): Promise<ArticleContentResponse> {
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
    // Fallback
  }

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
    // Fallback
  }

  const baseText = item.fullContent || item.summary;
  const fallbackParagraphs = baseText
    .split(/(?<=[.।!?])\s+/)
    .reduce<string[]>((acc, sentence) => {
      const last = acc[acc.length - 1];
      if (!last || last.length > 260) acc.push(sentence);
      else acc[acc.length - 1] = `${last} ${sentence}`;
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
