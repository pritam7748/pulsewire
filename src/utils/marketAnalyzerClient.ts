import type { MarketDirection, MarketImpact, NewsCategory } from '../../shared/types';

// Lightweight browser-side fallback analyzer for static GitHub Pages / Capacitor APK mode
const BULL_RE = /\b(rate cut|cuts? rates?|dovish|easing|stimulus|beats? estimates|record profit|strong earnings|rally|surges?|soars?|record high|ceasefire|peace deal|trade deal|gdp growth|cooling inflation|ai breakthrough|acquisition|merger|upgrades?|approval)\b/gi;
const BEAR_RE = /\b(rate hike|raises? rates?|hawkish|recession|stagflation|crash|plunge|sell-?off|slump|tumbles?|war|missile|airstrike|sanctions?|tariff|trade war|inflation surges?|oil spikes?|misses? estimates|layoffs?|bankruptcy|default|cyberattack|downgrades?)\b/gi;

export function analyzeMarketImpactClient(
  title: string,
  summary: string,
  category: Exclude<NewsCategory, 'all'>
): { marketImpact: MarketImpact; importanceScore: number } {
  const text = `${title} ${summary}`;
  const bullMatches = text.match(BULL_RE) ?? [];
  const bearMatches = text.match(BEAR_RE) ?? [];

  const bullScore = bullMatches.length * 22;
  const bearScore = bearMatches.length * 22;

  const assets: string[] = [];
  if (/\b(india|rbi|nifty|sensex|rupee|mumbai)\b/i.test(text)) assets.push('NIFTY 50', 'SENSEX');
  if (/\b(us|fed|wall street|s&p|nasdaq|dow|dollar)\b/i.test(text)) assets.push('S&P 500', 'NASDAQ');
  if (/\b(oil|crude|opec|brent|energy)\b/i.test(text)) assets.push('Brent Crude', 'Energy');
  if (/\b(ai|nvidia|chip|semiconductor|apple|google|microsoft|tech)\b/i.test(text)) assets.push('Tech & AI');
  if (/\b(bank|interest rate|bond|credit)\b/i.test(text)) assets.push('Banking & Financials');

  const hasMarketImpact = bullScore + bearScore >= 16 || (category === 'markets' && assets.length > 0);

  let direction: MarketDirection = 'NEUTRAL';
  if (hasMarketImpact) {
    if (bullScore > 0 && bearScore > 0 && Math.abs(bullScore - bearScore) <= 10) direction = 'VOLATILE';
    else if (bullScore > bearScore) direction = 'UP';
    else if (bearScore > bullScore) direction = 'DOWN';
    else direction = 'VOLATILE';
  }

  const confidence = hasMarketImpact ? Math.min(92, 55 + Math.abs(bullScore - bearScore)) : 35;
  const magnitude = bullScore + bearScore >= 40 ? 'HIGH' : bullScore + bearScore >= 20 ? 'MEDIUM' : 'LOW';

  return {
    marketImpact: {
      hasMarketImpact,
      direction,
      confidence,
      magnitude,
      summary:
        direction === 'UP'
          ? `Bullish catalyst detected (${bullMatches[0] ?? 'positive momentum'}).`
          : direction === 'DOWN'
            ? `Bearish risk detected (${bearMatches[0] ?? 'downside pressure'}).`
            : direction === 'VOLATILE'
              ? 'Mixed macro/sector signals likely to cause intraday volatility.'
              : 'General news coverage with limited direct market impact.',
      affectedAssets: assets.length > 0 ? assets.slice(0, 4) : hasMarketImpact ? ['Global Equities'] : [],
      bullishSignals: [...new Set(bullMatches.map((m) => m.toLowerCase()))].slice(0, 3),
      bearishSignals: [...new Set(bearMatches.map((m) => m.toLowerCase()))].slice(0, 3),
    },
    importanceScore: Math.min(100, 48 + (category === 'breaking' ? 22 : 0) + (hasMarketImpact ? 20 : 0)),
  };
}
