export type WeatherCategory =
  | 'all'
  | 'cyclone'
  | 'low_pressure'
  | 'rain_storm'
  | 'imd_bulletin'
  | 'local_weather'
  | 'heat_cold';

export type StormThreatLevel =
  | 'CALM'
  | 'LOW_PRESSURE'
  | 'DEPRESSION'
  | 'CYCLONE'
  | 'SEVERE_STORM';

export interface WeatherAlertAnalysis {
  threatLevel: StormThreatLevel;
  isLowPressure: boolean;
  isCycloneOrStorm: boolean;
  severity: 'EXTREME' | 'HIGH' | 'MODERATE' | 'LOW';
  confidence: number;
  summary: string;
  affectedRegions: string[];
  signals: string[];
}

export interface WeatherNewsItem {
  id: string;
  title: string;
  summary: string;
  fullContent?: string;
  url: string;
  source: string;
  sourceRegion: string;
  category: Exclude<WeatherCategory, 'all'>;
  publishedAt: string;
  imageUrl?: string;
  isUrgent: boolean;
  importanceScore: number;
  weatherAnalysis: WeatherAlertAnalysis;
  localRelevance?: string;
}

export interface ArticleContentResponse {
  title: string;
  paragraphs: string[];
  imageUrl?: string;
  sourceName?: string;
  readingTimeMin: number;
}

export interface WeatherCurrent {
  temperatureC: number;
  feelsLikeC: number;
  humidity: number;
  windSpeedKmh: number;
  windGustsKmh: number;
  windDirection: number;
  precipitationMm: number;
  cloudCover: number;
  pressureHpa: number;
  uvIndex: number;
  cape: number;
  weatherCode: number;
  condition: string;
  isDay: boolean;
  observedAt: string;
}

export interface WeatherHourlyPoint {
  time: string;
  temperatureC: number;
  precipitationProb: number;
  precipitationMm: number;
  pressureHpa: number;
  windSpeedKmh: number;
  windGustsKmh: number;
  cape: number;
  weatherCode: number;
  condition: string;
}

export interface WeatherForecastDay {
  date: string;
  tempMaxC: number;
  tempMinC: number;
  precipitationProb: number;
  precipitationSumMm: number;
  windMaxKmh: number;
  weatherCode: number;
  condition: string;
  uvMax: number;
}

export interface WeatherAdvisory {
  level: 'NORMAL' | 'ADVISORY' | 'WATCH' | 'WARNING';
  title: string;
  detail: string;
}

export interface StormMonitorStatus {
  level: StormThreatLevel;
  pressureTrend: 'FALLING_FAST' | 'FALLING' | 'STEADY' | 'RISING';
  minPressure24h: number;
  maxGust24h: number;
  maxCape24h: number;
  headline: string;
  detail: string;
  bayOfBengalPressureHpa?: number;
}

export interface WeatherReport {
  location: {
    name: string;
    region: string;
    country: string;
    latitude: number;
    longitude: number;
    timezone: string;
    displayLabel: string;
  };
  officialSources: string[];
  current: WeatherCurrent;
  hourly: WeatherHourlyPoint[];
  airQuality: {
    usAqi: number | null;
    pm25: number | null;
    category: string;
  };
  daily: WeatherForecastDay[];
  advisories: WeatherAdvisory[];
  stormMonitor: StormMonitorStatus;
  fetchedAt: string;
}

export interface LocationSearchResult {
  name: string;
  admin1?: string;
  country: string;
  latitude: number;
  longitude: number;
  displayLabel: string;
}

export interface WeatherNewsFeedResponse {
  items: WeatherNewsItem[];
  sourcesChecked: string[];
  totalSources: number;
  lastUpdated: string;
  locationLabel: string;
  stormPulseSummary: {
    overallThreat: StormThreatLevel;
    cycloneCount: number;
    lowPressureCount: number;
    rainStormCount: number;
    topAlertTitle?: string;
  };
}
