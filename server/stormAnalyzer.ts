import type { StormThreatLevel, WeatherAlertAnalysis, WeatherCategory } from '../shared/types.js';

// Strict weather/climate/disaster filter so off-topic news never leaks into the Weather app
const WEATHER_RELEVANCE_RE =
  /(\b(weather|forecast|temperature|rain|rainfall|monsoon|storm|thunderstorm|lightning|cyclone|hurricane|typhoon|depression|low pressure|trough|cyclonic circulation|wind|gust|hail|fog|heatwave|cold wave|flood|landslide|humidity|aqi|air quality|imd|met department|meteorological|alipore|barometer|drought|snow|blizzard)\b|আবহাওয়া|বৃষ্টি|বজ্রবিদ্যুৎ|ঝড়|কালবৈশাখী|ঘূর্ণিঝড়|নিম্নচাপ|সুস্পষ্ট নিম্নচাপ|গভীর নিম্নচাপ|ঘূর্ণাবর্ত|দুর্যোগ|তাপপ্রবাহ|শৈত্যপ্রবাহ|বন্যা|কুয়াশা|আবহাওয়া দপ্তর|হাওয়া অফিস|আলিপুর|বঙ্গোপসাগর)/i;

const CYCLONE_RE =
  /(\b(cyclone|cyclonic storm|hurricane|typhoon|super cyclone|landfall|eye of the storm|gale force)\b|ঘূর্ণিঝড়|প্রবল ঘূর্ণিঝড়|সুপার সাইক্লোন|স্থলভাগে আছড়ে)/i;

const DEPRESSION_RE =
  /(\b(deep depression|depression over|well-marked low|intensify into|tropical storm|squally weather|sea rough|fishermen advised)\b|গভীর নিম্নচাপ|সুস্পষ্ট নিম্নচাপ|অতি গভীর নিম্নচাপ|মৎস্যজীবীদের সতর্কবার্তা|সমুদ্র উত্তাল)/i;

const LOW_PRESSURE_RE =
  /(\b(low pressure|low-pressure|trough|cyclonic circulation|upper air circulation|vortex|pressure drop)\b|নিম্নচাপ|ঘূর্ণাবর্ত|অক্ষরেখা|নিম্নচাপ বলয়)/i;

const SEVERE_STORM_RE =
  /(\b(thunderstorm|kalbaisakhi|nor'wester|hailstorm|heavy rain|very heavy rain|red alert|orange alert|cloudburst|flash flood|lightning|gusty winds)\b|বজ্রবিদ্যুৎ|কালবৈশাখী|শিলাবৃষ্টি|ভারী বৃষ্টি|অতি ভারী বৃষ্টি|লাল সতর্কতা|কমলা সতর্কতা|হলুদ সতর্কতা|ঝোড়ো হাওয়া)/i;

const HEAT_COLD_RE =
  /(\b(heatwave|heat wave|scorching|cold wave|frost|dense fog|mercury drops|minimum temperature|maximum temperature|aqi|smog)\b|তাপপ্রবাহ|গরম|লু|শৈত্যপ্রবাহ|ঠান্ডা|শীত|ঘন কুয়াশা|তাপমাত্রা)/i;

const REGION_MATCHERS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /(\bbay of bengal\b|বঙ্গোপসাগর)/i, label: 'Bay of Bengal' },
  { pattern: /(\bwest bengal\b|\bbengal\b|পশ্চিমবঙ্গ|বাংলা)/i, label: 'West Bengal' },
  { pattern: /(\bkolkata\b|\balipore\b|কলকাতা|আলিপুর)/i, label: 'Kolkata / South Bengal' },
  { pattern: /(\bsundarbans?\b|\bsouth 24 parganas\b|\bdigha\b|\bmedinipur\b|\bcoastal\b|সুন্দরবন|দিঘা|উপকূল|মেদিনীপুর)/i, label: 'Coastal Bengal' },
  { pattern: /(\bnorth bengal\b|\bdarjeeling\b|\bjalpaiguri\b|\bsiliguri\b|উত্তরবঙ্গ|দার্জিলিং|জলপাইগুড়ি|শিলিগুড়ি)/i, label: 'North Bengal' },
  { pattern: /(\bodisha\b|\bbhubaneswar\b|\bpuri\b|ওড়িশা)/i, label: 'Odisha' },
  { pattern: /(\bbangladesh\b|\bdhaka\b|\bchattogram\b|বাংলাদেশ|ঢাকা|চট্টগ্রাম)/i, label: 'Bangladesh' },
  { pattern: /(\barabian sea\b|\bmumbai\b|\bkonkan\b|\bgujarat\b)/i, label: 'Arabian Sea / West Coast' },
  { pattern: /(\bdelhi\b|\bncr\b|\bnorth india\b|\bhimalaya\b)/i, label: 'North India' },
  { pattern: /(\bchennai\b|\btamil nadu\b|\bandhra\b|\bkerala\b)/i, label: 'South India' },
  { pattern: /(\bindia\b|\bimd\b|ভারত)/i, label: 'India (IMD)' },
];

export function isWeatherRelevant(title: string, summary: string): boolean {
  return WEATHER_RELEVANCE_RE.test(`${title} ${summary}`);
}

export function analyzeStormAndWeather(
  title: string,
  summary: string,
  defaultCategory: Exclude<WeatherCategory, 'all'>
): {
  category: Exclude<WeatherCategory, 'all'>;
  weatherAnalysis: WeatherAlertAnalysis;
  importanceScore: number;
  isUrgent: boolean;
} {
  const text = `${title} ${summary}`;

  const isCyclone = CYCLONE_RE.test(text);
  const isDepression = DEPRESSION_RE.test(text);
  const isLowPressure = LOW_PRESSURE_RE.test(text) || isDepression;
  const isSevereStorm = SEVERE_STORM_RE.test(text);
  const isHeatCold = HEAT_COLD_RE.test(text);

  let threatLevel: StormThreatLevel = 'CALM';
  let severity: 'EXTREME' | 'HIGH' | 'MODERATE' | 'LOW' = 'LOW';
  let confidence = 62;
  const signals: string[] = [];

  if (isCyclone) {
    threatLevel = 'CYCLONE';
    severity = 'EXTREME';
    confidence = 92;
    signals.push('Cyclone / Tropical Storm bulletin');
  } else if (isDepression) {
    threatLevel = 'DEPRESSION';
    severity = 'HIGH';
    confidence = 86;
    signals.push('Deep depression / intensifying system');
  } else if (isLowPressure) {
    threatLevel = 'LOW_PRESSURE';
    severity = 'HIGH';
    confidence = 82;
    signals.push('Low-pressure / trough / cyclonic circulation');
  } else if (isSevereStorm) {
    threatLevel = 'SEVERE_STORM';
    severity = 'HIGH';
    confidence = 80;
    signals.push('Thunderstorm / heavy rain / squall alert');
  }

  if (/(\bred alert\b|\borange alert\b|লাল সতর্কতা|কমলা সতর্কতা|চরম সতর্কতা)/i.test(text)) {
    signals.push('Official color-coded Met alert');
    if (severity === 'LOW') severity = 'HIGH';
  }
  if (/(\bimd\b|\bmet department\b|\balipore\b|\bnoaa\b|\bgdacs\b|আবহাওয়া দপ্তর|হাওয়া অফিস|আলিপুর)/i.test(text)) {
    signals.push('Official Met Dept / Agency source');
  }
  if (/(\bheavy rain\b|\bdownpour\b|ভারী বৃষ্টি|অতি ভারী বৃষ্টি)/i.test(text)) {
    signals.push('Heavy rainfall risk');
  }
  if (isHeatCold && threatLevel === 'CALM') {
    severity = 'MODERATE';
    signals.push('Temperature / AQI / Fog advisory');
  }

  const regions: string[] = [];
  for (const rm of REGION_MATCHERS) {
    if (rm.pattern.test(text)) {
      regions.push(rm.label);
    }
  }

  let category: Exclude<WeatherCategory, 'all'> = defaultCategory;
  if (isCyclone) category = 'cyclone';
  else if (isLowPressure) category = 'low_pressure';
  else if (isSevereStorm) category = 'rain_storm';
  else if (/(\bimd\b|\bmet department\b|\balipore\b|\bnoaa\b|\bgdacs\b|আবহাওয়া দপ্তর|হাওয়া অফিস)/i.test(text)) {
    category = 'imd_bulletin';
  } else if (isHeatCold) {
    category = 'heat_cold';
  }

  let summaryMsg = 'Routine meteorological update and regional weather conditions.';
  if (threatLevel === 'CYCLONE') {
    summaryMsg = `Active cyclone/storm alert detected${regions[0] ? ` near ${regions[0]}` : ''}. Monitor official IMD/Met bulletins and coastal advisories.`;
  } else if (threatLevel === 'DEPRESSION') {
    summaryMsg = `Intensifying depression or well-marked low-pressure system reported${regions[0] ? ` over ${regions[0]}` : ''}. Potential for squally winds and heavy rain.`;
  } else if (threatLevel === 'LOW_PRESSURE') {
    summaryMsg = `Low-pressure area or cyclonic circulation noted${regions[0] ? ` around ${regions[0]}` : ''}. Watch for cloud buildup and rainfall shifts.`;
  } else if (threatLevel === 'SEVERE_STORM') {
    summaryMsg = `Thunderstorm, gusty wind, or heavy rainfall alert active${regions[0] ? ` for ${regions[0]}` : ''}.`;
  }

  let importanceScore = 50;
  if (threatLevel === 'CYCLONE') importanceScore = 96;
  else if (threatLevel === 'DEPRESSION') importanceScore = 88;
  else if (threatLevel === 'LOW_PRESSURE') importanceScore = 82;
  else if (threatLevel === 'SEVERE_STORM') importanceScore = 76;
  if (regions.some((r) => /Bengal|Kolkata|Bay of Bengal/i.test(r))) importanceScore = Math.min(100, importanceScore + 6);

  const isUrgent = threatLevel !== 'CALM' || /(\balert\b|\bwarning\b|সতর্কতা|সতর্কবার্তা)/i.test(text);

  return {
    category,
    weatherAnalysis: {
      threatLevel,
      isLowPressure,
      isCycloneOrStorm: isCyclone || isSevereStorm || isDepression,
      severity,
      confidence,
      summary: summaryMsg,
      affectedRegions: regions.slice(0, 4),
      signals: signals.slice(0, 4),
    },
    importanceScore,
    isUrgent,
  };
}
