import Parser from 'rss-parser';
import crypto from 'node:crypto';
import type { NewsCategory, NewsFeedResponse, NewsItem } from '../shared/types.js';
import { analyzeMarketImpact } from './marketAnalyzer.js';

interface FeedSource {
  name: string;
  region: string;
  category: Exclude<NewsCategory, 'all'>;
  url: string;
  isBreakingSource?: boolean;
}

const STATIC_SOURCES: FeedSource[] = [
  // Global Breaking & World
  {
    name: 'BBC World',
    region: 'UK / Global',
    category: 'breaking',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    isBreakingSource: true,
  },
  {
    name: 'NYT World',
    region: 'USA / Global',
    category: 'world',
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml',
    isBreakingSource: true,
  },
  {
    name: 'Al Jazeera',
    region: 'Middle East / Global',
    category: 'world',
    url: 'https://www.aljazeera.com/xml/rss/all.xml',
    isBreakingSource: true,
  },
  {
    name: 'The Guardian',
    region: 'UK / Global',
    category: 'world',
    url: 'https://www.theguardian.com/world/rss',
  },
  // Stock Market & Finance
  {
    name: 'CNBC Markets',
    region: 'USA / Global Markets',
    category: 'markets',
    url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html',
    isBreakingSource: true,
  },
  {
    name: 'MarketWatch',
    region: 'Wall Street',
    category: 'markets',
    url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories',
  },
  {
    name: 'Yahoo Finance',
    region: 'Global Markets',
    category: 'markets',
    url: 'https://finance.yahoo.com/news/rssindex',
  },
  {
    name: 'Economic Times Markets',
    region: 'India / NIFTY & SENSEX',
    category: 'markets',
    url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms',
  },
  // Sports
  {
    name: 'ESPN',
    region: 'Global Sports',
    category: 'sports',
    url: 'https://www.espn.com/espn/rss/news',
  },
  {
    name: 'BBC Sport',
    region: 'UK / Global Sports',
    category: 'sports',
    url: 'https://feeds.bbci.co.uk/sport/rss.xml',
  },
  // Movies & Entertainment
  {
    name: 'Variety',
    region: 'Hollywood / Cinema',
    category: 'movies',
    url: 'https://variety.com/feed/',
  },
  {
    name: 'Hollywood Reporter',
    region: 'Entertainment',
    category: 'movies',
    url: 'https://www.hollywoodreporter.com/feed/',
  },
  // Technology
  {
    name: 'TechCrunch',
    region: 'Silicon Valley / Tech',
    category: 'tech',
    url: 'https://techcrunch.com/feed/',
  },
  {
    name: 'The Verge',
    region: 'Tech & AI',
    category: 'tech',
    url: 'https://www.theverge.com/rss/index.xml',
  },
  // Major National / Regional Events
  {
    name: 'The Hindu National',
    region: 'India',
    category: 'local',
    url: 'https://www.thehindu.com/news/national/feeder/default.rss',
  },
];

type CustomItem = {
  mediaContent?: { $?: { url?: string } } | Array<{ $?: { url?: string } }>;
  mediaThumbnail?: { $?: { url?: string } } | Array<{ $?: { url?: string } }>;
  enclosure?: { url?: string };
  contentEncoded?: string;
};

const parser = new Parser<Record<string, unknown>, CustomItem>({
  timeout: 7000,
  headers: {
    'User-Agent': 'PulseWireNewsAggregator/1.0 (+https://github.com/pulsewire)',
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

function buildLocalSources(city: string, region: string, country: string): FeedSource[] {
  const sources: FeedSource[] = [];
  const locationParts = [city, region].filter((p) => p && !/local area|current location/i.test(p));
  const queryTerm = locationParts.length > 0 ? locationParts.join(' OR ') : country || 'World';
  const isIndia = /india/i.test(country) || /west bengal|kolkata|delhi|mumbai|bengaluru|chennai/i.test(queryTerm);

  const gl = isIndia ? 'IN' : 'US';
  const ceid = isIndia ? 'IN:en' : 'US:en';

  sources.push({
    name: `Local Wire (${region || city || 'Regional'})`,
    region: [city, region, country].filter(Boolean).join(', ') || 'Local',
    category: 'local',
    url: `https://news.google.com/rss/search?q=${encodeURIComponent(`(${queryTerm}) when:3d`)}&hl=en-${gl}&gl=${gl}&ceid=${ceid}`,
    isBreakingSource: true,
  });

  if (/west bengal|kolkata|howrah|siliguri|durgapur|asansol/i.test(`${city} ${region}`)) {
    sources.push(
      {
        name: 'Anandabazar Patrika',
        region: 'West Bengal, India',
        category: 'local',
        url: 'https://news.google.com/rss/search?q=anandabazar&hl=bn&gl=IN&ceid=IN:bn',
        isBreakingSource: true,
      },
      {
        name: 'R Bangla (Republic)',
        region: 'West Bengal, India',
        category: 'local',
        url: 'https://news.google.com/rss/search?q=republic+bangla&hl=bn&gl=IN&ceid=IN:bn',
        isBreakingSource: true,
      },
      {
        name: 'ABP Ananda',
        region: 'West Bengal, India',
        category: 'local',
        url: 'https://news.google.com/rss/search?q=abp+ananda&hl=bn&gl=IN&ceid=IN:bn',
        isBreakingSource: true,
      },
      {
        name: 'Sangbad Pratidin',
        region: 'West Bengal, India',
        category: 'local',
        url: 'https://www.sangbadpratidin.in/feed/',
        isBreakingSource: true,
      },
      {
        name: 'TOI Kolkata & WB',
        region: 'West Bengal, India',
        category: 'local',
        url: 'https://timesofindia.indiatimes.com/rssfeeds/-2128830821.cms',
        isBreakingSource: true,
      }
    );
  }

  return sources;
}

function inferCategoryOverride(
  defaultCategory: Exclude<NewsCategory, 'all'>,
  title: string,
  summary: string
): Exclude<NewsCategory, 'all'> {
  const text = `${title} ${summary}`;
  if (defaultCategory === 'local') return 'local';
  if (/\b(cricket|ipl|football|fifa|nba|tennis|olympics|f1|formula 1|champions league|match|tournament|goal|wicket)\b/i.test(text)) {
    return 'sports';
  }
  if (/\b(box office|oscar|netflix|cinema|bollywood|tollywood|hollywood|trailer|film|movie|actor|actress|director)\b/i.test(text)) {
    return 'movies';
  }
  if (/\b(stock|sensex|nifty|nasdaq|s&p 500|dow jones|fed|rbi|inflation|gdp|earnings|ipo|share price|crude oil|wall street)\b/i.test(text)) {
    return 'markets';
  }
  return defaultCategory;
}

const feedCache = new Map<string, { timestamp: number; data: NewsFeedResponse }>();
const CACHE_TTL_MS = 2 * 60 * 1000;

export async function fetchAggregatedNews(options: {
  city?: string;
  region?: string;
  country?: string;
  forceRefresh?: boolean;
}): Promise<NewsFeedResponse> {
  const city = options.city?.trim() || 'Kolkata';
  const region = options.region?.trim() || 'West Bengal';
  const country = options.country?.trim() || 'India';
  const cacheKey = `${city}|${region}|${country}`.toLowerCase();

  const cached = feedCache.get(cacheKey);
  if (!options.forceRefresh && cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const localSources = buildLocalSources(city, region, country);
  const allSources = [...localSources, ...STATIC_SOURCES];

  const results = await Promise.allSettled(
    allSources.map(async (source) => {
      const feed = await parser.parseURL(source.url);
      const items: NewsItem[] = [];

      for (const raw of (feed.items ?? []).slice(0, 10)) {
        const title = stripHtml(raw.title ?? '');
        if (!title || title.length < 12) continue;

        const rawDesc = raw.contentEncoded || raw.content || raw.contentSnippet || raw.summary || '';
        const fullClean = stripHtml(rawDesc);
        let summary = fullClean;
        if (!summary || summary.length < 15) {
          summary = `Reported by ${source.name} (${source.region}). Open to read full coverage inside the app.`;
        } else if (summary.length > 260) {
          summary = `${summary.slice(0, 257).trim()}...`;
        }

        const url = raw.link || '';
        if (!url) continue;

        const publishedAt = raw.isoDate || raw.pubDate || new Date().toISOString();
        const parsedDate = new Date(publishedAt);
        const safeIso = Number.isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString();

        const category = inferCategoryOverride(source.category, title, summary);
        const { marketImpact, importanceScore } = analyzeMarketImpact(title, summary, category);

        const ageHours = (Date.now() - new Date(safeIso).getTime()) / (1000 * 60 * 60);
        const isRecent = ageHours <= 6;
        const isBreaking =
          Boolean(source.isBreakingSource && isRecent && importanceScore >= 65) ||
          /\b(breaking|urgent|alert|just in|live updates)\b/i.test(title);

        const id = crypto.createHash('sha1').update(`${title.toLowerCase()}|${source.name}`).digest('hex').slice(0, 14);

        items.push({
          id,
          title,
          summary,
          fullContent: fullClean.length > 200 ? fullClean : undefined,
          url,
          source: source.name,
          sourceRegion: source.region,
          category,
          publishedAt: safeIso,
          imageUrl: extractImageUrl(raw),
          isBreaking,
          importanceScore: isRecent ? Math.min(100, importanceScore + 8) : importanceScore,
          marketImpact,
          localRelevance: source.category === 'local' ? `${city}${region ? `, ${region}` : ''}` : undefined,
        });
      }

      return { sourceName: source.name, items };
    })
  );

  const seenTitles = new Set<string>();
  const merged: NewsItem[] = [];
  const sourcesChecked: string[] = [];

  for (const res of results) {
    if (res.status === 'fulfilled') {
      sourcesChecked.push(res.value.sourceName);
      for (const item of res.value.items) {
        const normKey = item.title
          .toLowerCase()
          .replace(/[^a-z0-9 ]/g, '')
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

  // Sort by breaking + importance + recency
  merged.sort((a, b) => {
    const scoreA = a.importanceScore + (a.isBreaking ? 15 : 0);
    const scoreB = b.importanceScore + (b.isBreaking ? 15 : 0);
    if (Math.abs(scoreB - scoreA) >= 6) return scoreB - scoreA;
    return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
  });

  const marketItems = merged.filter((i) => i.marketImpact.hasMarketImpact);
  const upCount = marketItems.filter((i) => i.marketImpact.direction === 'UP').length;
  const downCount = marketItems.filter((i) => i.marketImpact.direction === 'DOWN').length;
  const volatileCount = marketItems.filter((i) => i.marketImpact.direction === 'VOLATILE').length;

  const overallBias =
    upCount > downCount + 1
      ? 'UP'
      : downCount > upCount + 1
        ? 'DOWN'
        : marketItems.length > 0
          ? 'VOLATILE'
          : 'NEUTRAL';

  const response: NewsFeedResponse = {
    items: merged.slice(0, 90),
    sourcesChecked,
    totalSources: allSources.length,
    lastUpdated: new Date().toISOString(),
    locationLabel: [city, region, country].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i).join(', '),
    marketPulseSummary: {
      overallBias,
      upCount,
      downCount,
      volatileCount,
      topMoverTitle: marketItems[0]?.title,
    },
  };

  feedCache.set(cacheKey, { timestamp: Date.now(), data: response });
  return response;
}
