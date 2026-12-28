import type { StormThreatLevel, WeatherAlertAnalysis, WeatherCategory } from '../../shared/types';

const WEATHER_RELEVANCE_RE =
  /(\b(weather|forecast|temperature|rain|rainfall|monsoon|storm|thunderstorm|lightning|cyclone|hurricane|typhoon|depression|low pressure|trough|cyclonic circulation|wind|gust|hail|fog|heatwave|cold wave|flood|humidity|aqi|air quality|imd|met department|meteorological|alipore|barometer|snow)\b|আবহাওয়া|বৃষ্টি|বজ্রবিদ্যুৎ|ঝড়|কালবৈশাখী|ঘূর্ণিঝড়|নিম্নচাপ|সুস্পষ্ট নিম্নচাপ|গভীর নিম্নচাপ|ঘূর্ণাবর্ত|দুর্যোগ|তাপপ্রবাহ|শৈত্যপ্রবাহ|বন্যা|কুয়াশা|আবহাওয়া দপ্তর|হাওয়া অফিস|আলিপুর|বঙ্গোপসাগর)/i;

const CYCLONE_RE = /(\b(cyclone|cyclonic storm|hurricane|typhoon|landfall)\b|ঘূর্ণিঝড়|প্রবল ঘূর্ণিঝড়)/i;
const DEPRESSION_RE = /(\b(deep depression|depression over|well-marked low|squally weather)\b|গভীর নিম্নচাপ|সুস্পষ্ট নিম্নচাপ|মৎস্যজীবীদের সতর্কবার্তা)/i;
const LOW_PRESSURE_RE = /(\b(low pressure|low-pressure|trough|cyclonic circulation)\b|নিম্নচাপ|ঘূর্ণাবর্ত|অক্ষরেখা)/i;
const SEVERE_STORM_RE = /(\b(thunderstorm|kalbaisakhi|nor'wester|hailstorm|heavy rain|red alert|orange alert|lightning|gusty winds)\b|বজ্রবিদ্যুৎ|কালবৈশাখী|শিলাবৃষ্টি|ভারী বৃষ্টি|লাল সতর্কতা|কমলা সতর্কতা|ঝোড়ো হাওয়া)/i;
const HEAT_COLD_RE = /(\b(heatwave|cold wave|dense fog|minimum temperature|maximum temperature|aqi)\b|তাপপ্রবাহ|শৈত্যপ্রবাহ|কুয়াশা|তাপমাত্রা)/i;

export function isWeatherRelevantClient(title: string, summary: string): boolean {
  return WEATHER_RELEVANCE_RE.test(`${title} ${summary}`);
}

export function analyzeStormClient(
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
    signals.push('Low-pressure / cyclonic circulation');
  } else if (isSevereStorm) {
    threatLevel = 'SEVERE_STORM';
    severity = 'HIGH';
    confidence = 80;
    signals.push('Thunderstorm / heavy rain alert');
  }

  const regions: string[] = [];
  if (/(\bbay of bengal\b|বঙ্গোপসাগর)/i.test(text)) regions.push('Bay of Bengal');
  if (/(\bwest bengal\b|পশ্চিমবঙ্গ)/i.test(text)) regions.push('West Bengal');
  if (/(\bkolkata\b|\balipore\b|কলকাতা|আলিপুর)/i.test(text)) regions.push('Kolkata');
  if (/(\bodisha\b|ওড়িশা)/i.test(text)) regions.push('Odisha');
  if (/(\bbangladesh\b|বাংলাদেশ)/i.test(text)) regions.push('Bangladesh');

  let category: Exclude<WeatherCategory, 'all'> = defaultCategory;
  if (isCyclone) category = 'cyclone';
  else if (isLowPressure) category = 'low_pressure';
  else if (isSevereStorm) category = 'rain_storm';
  else if (/(\bimd\b|\bmet department\b|\balipore\b|আবহাওয়া দপ্তর|হাওয়া অফিস)/i.test(text)) category = 'imd_bulletin';
  else if (isHeatCold) category = 'heat_cold';

  const summaryMsg =
    threatLevel === 'CYCLONE'
      ? 'Active cyclone or tropical storm alert. Follow official Met Dept advisories.'
      : threatLevel === 'DEPRESSION'
        ? 'Deep depression / intensifying low-pressure system reported.'
        : threatLevel === 'LOW_PRESSURE'
          ? 'Low-pressure area or cyclonic circulation noted.'
          : threatLevel === 'SEVERE_STORM'
            ? 'Thunderstorm, squall, or heavy rainfall warning.'
            : 'Regional weather & forecast update.';

  const importanceScore =
    threatLevel === 'CYCLONE'
      ? 96
      : threatLevel === 'DEPRESSION'
        ? 88
        : threatLevel === 'LOW_PRESSURE'
          ? 82
          : threatLevel === 'SEVERE_STORM'
            ? 76
            : 54;

  return {
    category,
    weatherAnalysis: {
      threatLevel,
      isLowPressure,
      isCycloneOrStorm: isCyclone || isSevereStorm || isDepression,
      severity,
      confidence,
      summary: summaryMsg,
      affectedRegions: regions,
      signals,
    },
    importanceScore,
    isUrgent: threatLevel !== 'CALM',
  };
}
