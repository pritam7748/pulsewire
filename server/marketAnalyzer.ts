import type { MarketDirection, MarketImpact, NewsCategory } from '../shared/types.js';

interface SignalRule {
  pattern: RegExp;
  label: string;
  weight: number;
}

const BULLISH_RULES: SignalRule[] = [
  { pattern: /\b(rate cut|cuts? rates?|dovish|easing|stimulus|liquidity boost)\b/i, label: 'Monetary easing / rate cut', weight: 28 },
  { pattern: /\b(beats? estimates|record profit|strong earnings|revenue surge|profit jumps?|quarterly beat)\b/i, label: 'Strong corporate earnings', weight: 24 },
  { pattern: /\b(rally|surges?|soars?|record high|all-time high|bullish|rebound|jumps? \d+%)\b/i, label: 'Positive market momentum', weight: 20 },
  { pattern: /\b(ceasefire|peace deal|trade deal|tariff relief|agreement signed|truce)\b/i, label: 'Geopolitical / trade de-escalation', weight: 25 },
  { pattern: /\b(gdp growth|economic expansion|jobs boom|cooling inflation|inflation eases|cpi cools)\b/i, label: 'Macroeconomic tailwind', weight: 22 },
  { pattern: /\b(ai breakthrough|chip deal|acquisition|merger|ipo oversubscribed|investment pledge|billion-dollar deal)\b/i, label: 'Capital inflow & growth catalyst', weight: 18 },
  { pattern: /\b(upgrades?|buy rating|target raised|approval|fda approves?)\b/i, label: 'Analyst / regulatory approval', weight: 16 },
  { pattern: /\b(rbi|fed|ecb).*(holds? steady|supportive|growth)\b/i, label: 'Supportive central bank stance', weight: 18 },
];

const BEARISH_RULES: SignalRule[] = [
  { pattern: /\b(rate hike|raises? rates?|hawkish|tightening)\b/i, label: 'Monetary tightening / rate hike', weight: 28 },
  { pattern: /\b(recession|stagflation|economic slowdown|contraction|gdp shrinks?)\b/i, label: 'Recession / growth slowdown risk', weight: 28 },
  { pattern: /\b(crash|plunge|sell-?off|slump|tumbles?|drops? \d+%|bearish|wipeout|bloodbath)\b/i, label: 'Sharp downside market pressure', weight: 24 },
  { pattern: /\b(war|missile|airstrike|invasion|escalation|sanctions?|embargo|conflict widens)\b/i, label: 'Geopolitical escalation risk', weight: 26 },
  { pattern: /\b(tariff|trade war|import duty|ban on|export curb|crackdown)\b/i, label: 'Trade barrier / regulatory crackdown', weight: 22 },
  { pattern: /\b(inflation surges?|hot inflation|cpi rises?|price spike|oil spikes?|crude jumps?)\b/i, label: 'Inflation / energy cost shock', weight: 22 },
  { pattern: /\b(misses? estimates|profit warning|layoffs?|bankruptcy|default|insolvency|fraud|scandal|probe)\b/i, label: 'Corporate distress / earnings miss', weight: 24 },
  { pattern: /\b(cyberattack|data breach|outage|supply chain disruption|port strike|shutdown)\b/i, label: 'Operational / supply disruption', weight: 18 },
  { pattern: /\b(downgrades?|cut to sell|warning)\b/i, label: 'Analyst downgrade / risk warning', weight: 15 },
];

const VOLATILITY_RULES: SignalRule[] = [
  { pattern: /\b(emergency meeting|snap election|hung parliament|uncertainty|volatility|mixed signals|surprise)\b/i, label: 'Policy / political uncertainty', weight: 20 },
  { pattern: /\b(fed decision|rbi policy|cpi data|jobs report|earnings week|central bank)\b/i, label: 'Major macro catalyst ahead', weight: 14 },
];

interface AssetMatcher {
  pattern: RegExp;
  assets: string[];
}

const ASSET_MATCHERS: AssetMatcher[] = [
  { pattern: /\b(india|rbi|nifty|sensex|rupee|mumbai|sebi|indian)\b/i, assets: ['NIFTY 50', 'SENSEX', 'USD/INR'] },
  { pattern: /\b(us|fed|wall street|s&p|nasdaq|dow|treasury|dollar|white house)\b/i, assets: ['S&P 500', 'NASDAQ', 'US Treasury Yields'] },
  { pattern: /\b(oil|crude|opec|brent|gas|energy|petroleum|strait of hormuz)\b/i, assets: ['Brent Crude', 'Energy Sector', 'Aviation'] },
  { pattern: /\b(ai|artificial intelligence|nvidia|chip|semiconductor|apple|microsoft|google|meta|tech)\b/i, assets: ['Tech & AI', 'Semiconductors', 'NASDAQ'] },
  { pattern: /\b(bank|credit|lending|interest rate|bond|yield|mortgage|imf)\b/i, assets: ['Banking & Financials', 'Bond Market'] },
  { pattern: /\b(gold|silver|bullion|safe haven)\b/i, assets: ['Gold (XAU)', 'Precious Metals'] },
  { pattern: /\b(crypto|bitcoin|ethereum|sec)\b/i, assets: ['Bitcoin (BTC)', 'Digital Assets'] },
  { pattern: /\b(ev|tesla|auto|electric vehicle|battery)\b/i, assets: ['Auto & EV', 'Clean Energy'] },
  { pattern: /\b(pharma|vaccine|fda|drug|biotech|health)\b/i, assets: ['Pharma & Healthcare'] },
  { pattern: /\b(china|beijing|europe|ecb|uk|boe|japan|boj)\b/i, assets: ['Global Equities', 'FX Markets'] },
];

export function analyzeMarketImpact(
  title: string,
  summary: string,
  category: Exclude<NewsCategory, 'all'>
): { marketImpact: MarketImpact; importanceScore: number } {
  const text = `${title} ${summary}`;

  const bullishSignals: string[] = [];
  const bearishSignals: string[] = [];
  let bullScore = 0;
  let bearScore = 0;
  let volScore = 0;

  for (const rule of BULLISH_RULES) {
    if (rule.pattern.test(text)) {
      bullScore += rule.weight;
      bullishSignals.push(rule.label);
    }
  }

  for (const rule of BEARISH_RULES) {
    if (rule.pattern.test(text)) {
      bearScore += rule.weight;
      bearishSignals.push(rule.label);
    }
  }

  for (const rule of VOLATILITY_RULES) {
    if (rule.pattern.test(text)) {
      volScore += rule.weight;
    }
  }

  const assetSet = new Set<string>();
  for (const matcher of ASSET_MATCHERS) {
    if (matcher.pattern.test(text)) {
      for (const a of matcher.assets) assetSet.add(a);
    }
  }

  const totalSignal = bullScore + bearScore + volScore;
  const isMarketCategory = category === 'markets' || category === 'breaking' || category === 'world' || category === 'tech';
  const hasMarketImpact =
    totalSignal >= 16 || (category === 'markets' && (totalSignal > 0 || assetSet.size > 0));

  let direction: MarketDirection = 'NEUTRAL';
  let confidence = 35;

  if (hasMarketImpact) {
    if (bullScore > 0 && bearScore > 0 && Math.abs(bullScore - bearScore) <= 10) {
      direction = 'VOLATILE';
      confidence = Math.min(88, 52 + Math.round((bullScore + bearScore + volScore) / 3));
    } else if (bullScore > bearScore && bullScore >= 16) {
      direction = 'UP';
      confidence = Math.min(94, 54 + Math.round((bullScore - bearScore) * 0.9));
    } else if (bearScore > bullScore && bearScore >= 16) {
      direction = 'DOWN';
      confidence = Math.min(94, 54 + Math.round((bearScore - bullScore) * 0.9));
    } else if (volScore >= 14 || (isMarketCategory && assetSet.size > 0)) {
      direction = 'VOLATILE';
      confidence = Math.min(78, 48 + Math.round(volScore * 0.8));
    }
  }

  if (hasMarketImpact && assetSet.size === 0) {
    assetSet.add('Global Equities');
    assetSet.add('Market Sentiment');
  }

  const magnitude: 'HIGH' | 'MEDIUM' | 'LOW' =
    totalSignal >= 42 ? 'HIGH' : totalSignal >= 22 ? 'MEDIUM' : 'LOW';

  let impactSummary = 'No direct equity or macro catalyst detected; informational coverage.';
  if (direction === 'UP') {
    impactSummary = `Likely upward pressure (${bullishSignals[0] ?? 'positive catalyst'}). Watch ${Array.from(assetSet).slice(0, 3).join(', ')}.`;
  } else if (direction === 'DOWN') {
    impactSummary = `Likely downward pressure (${bearishSignals[0] ?? 'risk-off catalyst'}). Watch ${Array.from(assetSet).slice(0, 3).join(', ')}.`;
  } else if (direction === 'VOLATILE') {
    impactSummary = `Two-way volatility expected as conflicting macro/sector forces play out across ${Array.from(assetSet).slice(0, 3).join(', ')}.`;
  }

  let importanceScore = 45;
  if (category === 'breaking') importanceScore += 25;
  if (category === 'markets') importanceScore += 18;
  if (category === 'local') importanceScore += 14;
  if (hasMarketImpact) importanceScore += Math.min(25, Math.round(totalSignal * 0.55));
  if (/\b(breaking|urgent|alert|major|historic|record|emergency)\b/i.test(text)) importanceScore += 12;
  importanceScore = Math.max(10, Math.min(100, importanceScore));

  return {
    marketImpact: {
      hasMarketImpact,
      direction,
      confidence,
      magnitude,
      summary: impactSummary,
      affectedAssets: Array.from(assetSet).slice(0, 5),
      bullishSignals: bullishSignals.slice(0, 3),
      bearishSignals: bearishSignals.slice(0, 3),
    },
    importanceScore,
  };
}
