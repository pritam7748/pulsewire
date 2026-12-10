export type NewsCategory =
  | 'all'
  | 'breaking'
  | 'markets'
  | 'local'
  | 'sports'
  | 'movies'
  | 'tech'
  | 'world';

export type MarketDirection = 'UP' | 'DOWN' | 'VOLATILE' | 'NEUTRAL';

export interface MarketImpact {
  hasMarketImpact: boolean;
  direction: MarketDirection;
  confidence: number; // 0 to 100
  magnitude: 'HIGH' | 'MEDIUM' | 'LOW';
  summary: string;
  affectedAssets: string[]; // e.g. ['NIFTY 50', 'S&P 500', 'Crude Oil', 'IT Sector']
  bullishSignals: string[];
  bearishSignals: string[];
}

export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  fullContent?: string;
  url: string;
  source: string;
  sourceRegion: string;
  category: Exclude<NewsCategory, 'all'>;
  publishedAt: string;
  imageUrl?: string;
  isBreaking: boolean;
  importanceScore: number; // 0 to 100
  marketImpact: MarketImpact;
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
  windDirection: number;
  precipitationMm: number;
  cloudCover: number;
  pressureHpa: number;
  uvIndex: number;
  weatherCode: number;
  condition: string;
  isDay: boolean;
  observedAt: string;
}

export interface WeatherForecastDay {
  date: string;
  tempMaxC: number;
  tempMinC: number;
  precipitationProb: number;
  weatherCode: number;
  condition: string;
  uvMax: number;
}

export interface WeatherAdvisory {
  level: 'NORMAL' | 'ADVISORY' | 'WATCH' | 'WARNING';
  title: string;
  detail: string;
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
  airQuality: {
    usAqi: number | null;
    pm25: number | null;
    category: string;
  };
  daily: WeatherForecastDay[];
  advisories: WeatherAdvisory[];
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

export interface NewsFeedResponse {
  items: NewsItem[];
  sourcesChecked: string[];
  totalSources: number;
  lastUpdated: string;
  locationLabel: string;
  marketPulseSummary: {
    overallBias: MarketDirection;
    upCount: number;
    downCount: number;
    volatileCount: number;
    topMoverTitle?: string;
  };
}
