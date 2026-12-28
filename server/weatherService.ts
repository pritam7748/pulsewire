import type {
  LocationSearchResult,
  StormMonitorStatus,
  StormThreatLevel,
  WeatherAdvisory,
  WeatherForecastDay,
  WeatherHourlyPoint,
  WeatherReport,
} from '../shared/types.js';

export const WMO_WEATHER_CODES: Record<number, string> = {
  0: 'Clear Sky',
  1: 'Mainly Clear',
  2: 'Partly Cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing Rime Fog',
  51: 'Light Drizzle',
  53: 'Moderate Drizzle',
  55: 'Dense Drizzle',
  56: 'Light Freezing Drizzle',
  57: 'Dense Freezing Drizzle',
  61: 'Slight Rain',
  63: 'Moderate Rain',
  65: 'Heavy Rain',
  66: 'Light Freezing Rain',
  67: 'Heavy Freezing Rain',
  71: 'Slight Snowfall',
  73: 'Moderate Snowfall',
  75: 'Heavy Snowfall',
  77: 'Snow Grains',
  80: 'Slight Rain Showers',
  81: 'Moderate Rain Showers',
  82: 'Violent Rain Showers',
  85: 'Slight Snow Showers',
  86: 'Heavy Snow Showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with Slight Hail',
  99: 'Thunderstorm with Heavy Hail',
};

function describeAqi(aqi: number | null): string {
  if (aqi === null) return 'Unavailable';
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Moderate';
  if (aqi <= 150) return 'Unhealthy for Sensitive Groups';
  if (aqi <= 200) return 'Unhealthy';
  if (aqi <= 300) return 'Very Unhealthy';
  return 'Hazardous';
}

export function buildStormMonitorStatus(
  currentPressure: number,
  hourly: WeatherHourlyPoint[],
  bayOfBengalPressureHpa?: number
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

  const effectiveMinP =
    typeof bayOfBengalPressureHpa === 'number'
      ? Math.min(minPressure24h, bayOfBengalPressureHpa)
      : minPressure24h;

  let level: StormThreatLevel = 'CALM';
  let headline = 'No Active Low-Pressure or Cyclone Threat';
  let detail = `Atmospheric pressure is steady around ${Math.round(currentPressure)} hPa with no deep depression signatures over your area.`;

  if (effectiveMinP <= 994 || maxGust24h >= 75) {
    level = 'CYCLONE';
    headline = 'Cyclone / Deep Storm Conditions Detected';
    detail = `Very low pressure (${Math.round(effectiveMinP)} hPa) or severe wind gusts (${Math.round(maxGust24h)} km/h) detected. Follow IMD/Met Dept emergency advisories.`;
  } else if (effectiveMinP <= 1000 || (pressureTrend === 'FALLING_FAST' && maxGust24h >= 50)) {
    level = 'DEPRESSION';
    headline = 'Depression / Intensifying Low-Pressure Watch';
    detail = `Pressure dropping toward ${Math.round(effectiveMinP)} hPa with gusts up to ${Math.round(maxGust24h)} km/h. Heavy squally rain possible.`;
  } else if (effectiveMinP <= 1004 || pressureTrend === 'FALLING_FAST') {
    level = 'LOW_PRESSURE';
    headline = 'Low-Pressure System Watch (Nimnochap)';
    detail = `Barometric pressure is ${Math.round(effectiveMinP)} hPa (${pressureTrend.replace('_', ' ').toLowerCase()}). Monitor Met Dept bulletins for rain/cloud buildup.`;
  } else if (maxCape24h >= 1200 || maxGust24h >= 45 || hourly.some((h) => [95, 96, 99, 65, 82].includes(h.weatherCode))) {
    level = 'SEVERE_STORM';
    headline = 'Thunderstorm / Heavy Rain Potential';
    detail = `High convective instability (CAPE ${Math.round(maxCape24h)} J/kg) and gusts up to ${Math.round(maxGust24h)} km/h expected in the next 24h.`;
  }

  return {
    level,
    pressureTrend,
    minPressure24h: Math.round(minPressure24h),
    maxGust24h: Math.round(maxGust24h),
    maxCape24h: Math.round(maxCape24h),
    headline,
    detail,
    bayOfBengalPressureHpa: typeof bayOfBengalPressureHpa === 'number' ? Math.round(bayOfBengalPressureHpa) : undefined,
  };
}

function buildAdvisories(
  tempC: number,
  windKmh: number,
  precipMm: number,
  weatherCode: number,
  uvIndex: number,
  aqi: number | null,
  maxRainProb: number,
  stormMonitor: StormMonitorStatus
): WeatherAdvisory[] {
  const advisories: WeatherAdvisory[] = [];

  if (stormMonitor.level === 'CYCLONE' || stormMonitor.level === 'DEPRESSION') {
    advisories.push({
      level: 'WARNING',
      title: stormMonitor.headline,
      detail: stormMonitor.detail,
    });
  } else if (stormMonitor.level === 'LOW_PRESSURE') {
    advisories.push({
      level: 'WATCH',
      title: stormMonitor.headline,
      detail: stormMonitor.detail,
    });
  }

  if ([95, 96, 99].includes(weatherCode)) {
    advisories.push({
      level: 'WARNING',
      title: 'Thunderstorm & Lightning Alert',
      detail: 'Active thunderstorm cells indicated. Seek indoor shelter and avoid open areas.',
    });
  } else if ([65, 67, 75, 82, 86].includes(weatherCode) || precipMm >= 15) {
    advisories.push({
      level: 'WARNING',
      title: 'Heavy Rainfall Warning',
      detail: 'Significant rainfall detected. Watch for local waterlogging and traffic disruptions.',
    });
  }

  if (tempC >= 40) {
    advisories.push({
      level: 'WARNING',
      title: 'Extreme Heatwave Advisory',
      detail: `Surface temperature at ${tempC.toFixed(1)}°C. Stay hydrated and avoid midday outdoor exposure.`,
    });
  } else if (tempC >= 36) {
    advisories.push({
      level: 'ADVISORY',
      title: 'High Heat Index Notice',
      detail: `Warm conditions (${tempC.toFixed(1)}°C). Carry water if commuting outdoors.`,
    });
  }

  if (windKmh >= 50) {
    advisories.push({
      level: 'WARNING',
      title: 'Strong Wind Warning',
      detail: `Sustained winds around ${Math.round(windKmh)} km/h. Secure loose outdoor items.`,
    });
  }

  if (uvIndex >= 8) {
    advisories.push({
      level: 'ADVISORY',
      title: 'Very High UV Radiation',
      detail: `UV index at ${uvIndex.toFixed(1)}. Sun protection recommended.`,
    });
  }

  if (aqi !== null && aqi > 150) {
    advisories.push({
      level: 'WATCH',
      title: 'Air Quality Alert',
      detail: `US AQI is ${Math.round(aqi)} (${describeAqi(aqi)}). Reduce prolonged outdoor exertion.`,
    });
  }

  if (advisories.length === 0) {
    advisories.push({
      level: 'NORMAL',
      title: maxRainProb >= 60 ? 'Rain Expected Today' : 'No Severe Weather Advisories',
      detail:
        maxRainProb >= 60
          ? `Peak precipitation probability is ${maxRainProb}% today. Carry rain protection.`
          : 'Official meteorological models report stable local atmospheric conditions.',
    });
  }

  return advisories;
}

export async function searchLocations(query: string): Promise<LocationSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=8&language=en&format=json`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Geocoding error: ${res.status}`);
  const data = (await res.json()) as {
    results?: Array<{
      name: string;
      admin1?: string;
      country?: string;
      latitude: number;
      longitude: number;
    }>;
  };

  return (data.results ?? []).map((item) => {
    const parts = [item.name, item.admin1, item.country].filter(Boolean);
    return {
      name: item.name,
      admin1: item.admin1,
      country: item.country ?? '',
      latitude: item.latitude,
      longitude: item.longitude,
      displayLabel: parts.join(', '),
    };
  });
}

export async function reverseGeocode(lat: number, lon: number): Promise<{ name: string; region: string; country: string; displayLabel: string }> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&accept-language=en`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'PulseWireWeatherApp/2.0' },
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        address?: {
          city?: string;
          town?: string;
          village?: string;
          state_district?: string;
          state?: string;
          country?: string;
        };
      };
      const a = data.address ?? {};
      const city = a.city || a.town || a.village || a.state_district || 'Local Area';
      const region = a.state || '';
      const country = a.country || '';
      const displayLabel = [city, region, country].filter(Boolean).join(', ');
      return { name: city, region, country, displayLabel: displayLabel || `${lat.toFixed(2)}, ${lon.toFixed(2)}` };
    }
  } catch {
    // Fallback below
  }
  return {
    name: 'Current Location',
    region: '',
    country: '',
    displayLabel: `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
  };
}

export async function detectLocationByIp(): Promise<{
  latitude: number;
  longitude: number;
  name: string;
  region: string;
  country: string;
  displayLabel: string;
}> {
  try {
    const res = await fetch('https://ipwho.is/', { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const data = (await res.json()) as {
        success?: boolean;
        latitude?: number;
        longitude?: number;
        city?: string;
        region?: string;
        country?: string;
      };
      if (data.success && typeof data.latitude === 'number' && typeof data.longitude === 'number') {
        const name = data.city || data.region || 'Local Area';
        const region = data.region || '';
        const country = data.country || '';
        return {
          latitude: data.latitude,
          longitude: data.longitude,
          name,
          region,
          country,
          displayLabel: [name, region, country].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i).join(', '),
        };
      }
    }
  } catch {
    // Fallback to Kolkata, West Bengal
  }

  return {
    latitude: 22.5726,
    longitude: 88.3639,
    name: 'Kolkata',
    region: 'West Bengal',
    country: 'India',
    displayLabel: 'Kolkata, West Bengal, India',
  };
}

export async function fetchOfficialWeather(params: {
  lat: number;
  lon: number;
  name?: string;
  region?: string;
  country?: string;
}): Promise<WeatherReport> {
  const { lat, lon } = params;

  const weatherUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_gusts_10m,wind_direction_10m` +
    `&hourly=temperature_2m,precipitation_probability,precipitation,pressure_msl,wind_speed_10m,wind_gusts_10m,cape,weather_code` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max` +
    `&timezone=auto&forecast_days=7`;

  const aqiUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
    `&current=us_aqi,pm2_5&timezone=auto`;

  // Also monitor central Bay of Bengal pressure for eastern India / West Bengal low-pressure watch
  const bobUrl = `https://api.open-meteo.com/v1/forecast?latitude=16.5&longitude=88.5&current=pressure_msl&timezone=UTC`;

  const [weatherRes, aqiRes, bobRes, geoInfo] = await Promise.all([
    fetch(weatherUrl, { signal: AbortSignal.timeout(8000) }),
    fetch(aqiUrl, { signal: AbortSignal.timeout(8000) }).catch(() => null),
    fetch(bobUrl, { signal: AbortSignal.timeout(6000) }).catch(() => null),
    params.name
      ? Promise.resolve({
          name: params.name,
          region: params.region ?? '',
          country: params.country ?? '',
          displayLabel: [params.name, params.region, params.country]
            .filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i)
            .join(', '),
        })
      : reverseGeocode(lat, lon),
  ]);

  if (!weatherRes.ok) {
    throw new Error(`Official weather service returned ${weatherRes.status}`);
  }

  const weatherData = (await weatherRes.json()) as {
    timezone: string;
    current: {
      time: string;
      temperature_2m: number;
      relative_humidity_2m: number;
      apparent_temperature: number;
      is_day: number;
      precipitation: number;
      weather_code: number;
      cloud_cover: number;
      pressure_msl: number;
      wind_speed_10m: number;
      wind_gusts_10m?: number;
      wind_direction_10m: number;
    };
    hourly?: {
      time: string[];
      temperature_2m: number[];
      precipitation_probability: number[];
      precipitation: number[];
      pressure_msl: number[];
      wind_speed_10m: number[];
      wind_gusts_10m: number[];
      cape: number[];
      weather_code: number[];
    };
    daily: {
      time: string[];
      weather_code: number[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      precipitation_probability_max: number[];
      precipitation_sum?: number[];
      wind_speed_10m_max?: number[];
      uv_index_max: number[];
    };
  };

  let usAqi: number | null = null;
  let pm25: number | null = null;
  if (aqiRes && aqiRes.ok) {
    const aqiJson = (await aqiRes.json()) as { current?: { us_aqi?: number; pm2_5?: number } };
    usAqi = typeof aqiJson.current?.us_aqi === 'number' ? aqiJson.current.us_aqi : null;
    pm25 = typeof aqiJson.current?.pm2_5 === 'number' ? aqiJson.current.pm2_5 : null;
  }

  let bobPressure: number | undefined;
  if (bobRes && bobRes.ok && (/india|bangladesh/i.test(geoInfo.country) || /bengal|kolkata|odisha/i.test(geoInfo.region))) {
    const bobJson = (await bobRes.json()) as { current?: { pressure_msl?: number } };
    if (typeof bobJson.current?.pressure_msl === 'number') {
      bobPressure = bobJson.current.pressure_msl;
    }
  }

  const cur = weatherData.current;
  const hourlyRaw = weatherData.hourly;
  const nowHourPrefix = cur.time.slice(0, 13);
  let startIdx = hourlyRaw?.time?.findIndex((t) => t.startsWith(nowHourPrefix)) ?? 0;
  if (startIdx < 0) startIdx = 0;

  const hourly: WeatherHourlyPoint[] = (hourlyRaw?.time ?? [])
    .slice(startIdx, startIdx + 24)
    .map((time, offset) => {
      const i = startIdx + offset;
      const code = hourlyRaw?.weather_code?.[i] ?? 0;
      return {
        time,
        temperatureC: hourlyRaw?.temperature_2m?.[i] ?? cur.temperature_2m,
        precipitationProb: hourlyRaw?.precipitation_probability?.[i] ?? 0,
        precipitationMm: hourlyRaw?.precipitation?.[i] ?? 0,
        pressureHpa: hourlyRaw?.pressure_msl?.[i] ?? cur.pressure_msl,
        windSpeedKmh: hourlyRaw?.wind_speed_10m?.[i] ?? cur.wind_speed_10m,
        windGustsKmh: hourlyRaw?.wind_gusts_10m?.[i] ?? cur.wind_gusts_10m ?? cur.wind_speed_10m,
        cape: hourlyRaw?.cape?.[i] ?? 0,
        weatherCode: code,
        condition: WMO_WEATHER_CODES[code] ?? 'Variable',
      };
    });

  const daily: WeatherForecastDay[] = (weatherData.daily.time ?? []).map((date, idx) => {
    const code = weatherData.daily.weather_code?.[idx] ?? 0;
    return {
      date,
      tempMaxC: weatherData.daily.temperature_2m_max?.[idx] ?? 0,
      tempMinC: weatherData.daily.temperature_2m_min?.[idx] ?? 0,
      precipitationProb: weatherData.daily.precipitation_probability_max?.[idx] ?? 0,
      precipitationSumMm: weatherData.daily.precipitation_sum?.[idx] ?? 0,
      windMaxKmh: weatherData.daily.wind_speed_10m_max?.[idx] ?? 0,
      weatherCode: code,
      condition: WMO_WEATHER_CODES[code] ?? 'Variable',
      uvMax: weatherData.daily.uv_index_max?.[idx] ?? 0,
    };
  });

  const todayUv = daily[0]?.uvMax ?? 0;
  const maxRainProb = daily[0]?.precipitationProb ?? 0;
  const stormMonitor = buildStormMonitorStatus(cur.pressure_msl, hourly, bobPressure);

  const officialSources = ['WMO / Open-Meteo Official Assimilation'];
  if (/india/i.test(geoInfo.country)) {
    officialSources.push('IMD / ECMWF / NOAA Global NWP');
  } else if (/united states|usa/i.test(geoInfo.country)) {
    officialSources.push('NOAA / NWS GFS & HRRR');
  } else {
    officialSources.push('ECMWF / DWD ICON / NOAA');
  }

  return {
    location: {
      name: geoInfo.name,
      region: geoInfo.region,
      country: geoInfo.country,
      latitude: lat,
      longitude: lon,
      timezone: weatherData.timezone,
      displayLabel: geoInfo.displayLabel,
    },
    officialSources,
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
      uvIndex: todayUv,
      cape: hourly[0]?.cape ?? 0,
      weatherCode: cur.weather_code,
      condition: WMO_WEATHER_CODES[cur.weather_code] ?? 'Variable',
      isDay: cur.is_day === 1,
      observedAt: cur.time,
    },
    hourly,
    airQuality: {
      usAqi,
      pm25,
      category: describeAqi(usAqi),
    },
    daily,
    advisories: buildAdvisories(
      cur.temperature_2m,
      cur.wind_speed_10m,
      cur.precipitation,
      cur.weather_code,
      todayUv,
      usAqi,
      maxRainProb,
      stormMonitor
    ),
    stormMonitor,
    fetchedAt: new Date().toISOString(),
  };
}
