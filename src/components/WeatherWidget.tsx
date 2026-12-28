import React, { useEffect, useState } from 'react';
import {
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSun,
  Droplets,
  Gauge,
  MapPin,
  Navigation,
  Search,
  ShieldCheck,
  Sun,
  Thermometer,
  Wind,
  AlertTriangle,
  X,
} from 'lucide-react';
import type { LocationSearchResult, WeatherReport } from '../../shared/types';
import { searchLocationsApi, type UserLocation } from '../services/api';
import { UI_TEXT, type AppLang } from '../utils/i18n';
import { translateToBengali } from '../utils/translator';

interface WeatherWidgetProps {
  weather: WeatherReport | null;
  loading: boolean;
  onSelectLocation: (loc: UserLocation) => void;
  onDetectGps: () => void;
  detectingGps: boolean;
  lang?: AppLang;
}

const PRESET_LOCATIONS: UserLocation[] = [
  { latitude: 22.5726, longitude: 88.3639, name: 'Kolkata', region: 'West Bengal', country: 'India', displayLabel: 'Kolkata, West Bengal, India' },
  { latitude: 21.6266, longitude: 87.5074, name: 'Digha Coast', region: 'West Bengal', country: 'India', displayLabel: 'Digha, West Bengal, India' },
  { latitude: 22.15, longitude: 88.85, name: 'Sundarbans', region: 'West Bengal', country: 'India', displayLabel: 'Sundarbans, West Bengal, India' },
  { latitude: 26.7271, longitude: 88.3953, name: 'Siliguri', region: 'West Bengal', country: 'India', displayLabel: 'Siliguri, West Bengal, India' },
  { latitude: 20.2961, longitude: 85.8245, name: 'Bhubaneswar', region: 'Odisha', country: 'India', displayLabel: 'Bhubaneswar, Odisha, India' },
  { latitude: 28.6139, longitude: 77.209, name: 'New Delhi', region: 'Delhi', country: 'India', displayLabel: 'New Delhi, Delhi, India' },
  { latitude: 19.076, longitude: 72.8777, name: 'Mumbai', region: 'Maharashtra', country: 'India', displayLabel: 'Mumbai, Maharashtra, India' },
  { latitude: 23.8103, longitude: 90.4125, name: 'Dhaka', region: 'Dhaka', country: 'Bangladesh', displayLabel: 'Dhaka, Bangladesh' },
  { latitude: 51.5074, longitude: -0.1278, name: 'London', region: 'England', country: 'United Kingdom', displayLabel: 'London, United Kingdom' },
];

function renderWeatherIcon(code: number, size = 28) {
  if ([95, 96, 99].includes(code)) return <CloudLightning size={size} className="text-amber-400" />;
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) return <CloudRain size={size} className="text-sky-400" />;
  if (code === 0 || code === 1) return <Sun size={size} className="text-amber-300" />;
  if (code === 2) return <CloudSun size={size} className="text-amber-200" />;
  return <Cloud size={size} className="text-slate-300" />;
}

export const WeatherWidget: React.FC<WeatherWidgetProps> = ({
  weather,
  loading,
  onSelectLocation,
  onDetectGps,
  detectingGps,
  lang = 'en',
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<LocationSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [bnMeta, setBnMeta] = useState<{
    condition?: string;
    aqiCat?: string;
    advisories?: Array<{ title: string; detail: string }>;
  }>({});

  const t = UI_TEXT[lang].weather;

  useEffect(() => {
    if (lang !== 'bn' || !weather) return;
    let cancelled = false;
    (async () => {
      const [condBn, aqiBn, advsBn] = await Promise.all([
        translateToBengali(weather.current.condition),
        translateToBengali(weather.airQuality.category),
        Promise.all(
          weather.advisories.slice(0, 2).map(async (a) => ({
            title: await translateToBengali(a.title),
            detail: await translateToBengali(a.detail),
          }))
        ),
      ]);
      if (!cancelled) {
        setBnMeta({ condition: condBn, aqiCat: aqiBn, advisories: advsBn });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [lang, weather]);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      const list = await searchLocationsApi(query);
      setResults(list);
    } finally {
      setSearching(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-800/80 bg-gradient-to-br from-[#0B1B32] via-[#0B172A] to-[#081222] p-4 sm:p-5 shadow-xl space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            <ShieldCheck size={13} />
            <span>{t.officialTitle}</span>
          </div>
          <button
            onClick={() => setPickerOpen((v) => !v)}
            className="mt-1 flex items-center gap-1.5 text-left text-base font-bold text-white hover:text-sky-300 transition-colors cursor-pointer"
          >
            <MapPin size={15} className="text-rose-400 shrink-0" />
            <span>{weather?.location.displayLabel || t.detecting}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={onDetectGps}
            disabled={detectingGps}
            className="inline-flex items-center gap-1 rounded-xl border border-sky-500/40 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 transition disabled:opacity-50 cursor-pointer"
          >
            <Navigation size={12} className={detectingGps ? 'animate-spin text-sky-300' : 'text-sky-300'} />
            {t.gps}
          </button>
          <button
            onClick={() => setPickerOpen((v) => !v)}
            className="rounded-xl border border-slate-700/80 bg-slate-800/70 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:border-sky-500/50 hover:text-white transition cursor-pointer"
          >
            {pickerOpen ? t.close : t.change}
          </button>
        </div>
      </div>

      {pickerOpen && (
        <div className="rounded-xl border border-slate-700/80 bg-slate-900/95 p-3 space-y-2.5">
          <form onSubmit={handleSearch} className="flex gap-1.5">
            <div className="relative flex-1">
              <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-2 text-xs text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition cursor-pointer"
            >
              {searching ? '...' : t.find}
            </button>
            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:text-white cursor-pointer"
              aria-label="Close location search"
            >
              <X size={14} />
            </button>
          </form>

          {results.length > 0 && (
            <div className="max-h-36 overflow-y-auto space-y-1">
              {results.map((r, i) => (
                <button
                  key={`${r.latitude}-${r.longitude}-${i}`}
                  onClick={() => {
                    onSelectLocation({
                      latitude: r.latitude,
                      longitude: r.longitude,
                      name: r.name,
                      region: r.admin1 || '',
                      country: r.country,
                      displayLabel: r.displayLabel,
                    });
                    setPickerOpen(false);
                    setResults([]);
                    setQuery('');
                  }}
                  className="w-full text-left rounded-lg px-2.5 py-1.5 text-xs text-slate-200 hover:bg-sky-500/15 hover:text-sky-300 transition flex items-center justify-between cursor-pointer"
                >
                  <span>{r.displayLabel}</span>
                </button>
              ))}
            </div>
          )}

          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">{t.quickRegions}</p>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_LOCATIONS.map((loc) => (
                <button
                  key={loc.displayLabel}
                  onClick={() => {
                    onSelectLocation(loc);
                    setPickerOpen(false);
                  }}
                  className="rounded-md border border-slate-700/80 bg-slate-800/80 px-2 py-1 text-[11px] text-slate-300 hover:border-sky-500/60 hover:text-sky-300 transition cursor-pointer"
                >
                  {loc.name}{loc.region === 'West Bengal' ? ' (WB)' : ''}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {loading && !weather ? (
        <div className="py-8 text-center text-xs text-slate-400 animate-pulse">{t.syncing}</div>
      ) : weather ? (
        <>
          {/* Current Weather Hero Metrics */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="rounded-2xl bg-slate-800/75 p-3 border border-slate-700/60">
                {renderWeatherIcon(weather.current.weatherCode, 40)}
              </div>
              <div>
                <div className="flex items-baseline gap-2">
                  <span className="font-mono-num text-4xl font-bold text-white">
                    {Math.round(weather.current.temperatureC)}°C
                  </span>
                  <span className="text-xs text-slate-400">
                    {t.feels} {Math.round(weather.current.feelsLikeC)}°
                  </span>
                </div>
                <p className="text-sm font-semibold text-sky-200 mt-0.5">
                  {lang === 'bn' && bnMeta.condition ? bnMeta.condition : weather.current.condition}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-slate-300">
              <div className="flex items-center gap-1.5">
                <Droplets size={13} className="text-sky-400" />
                <span className="font-mono-num">{weather.current.humidity}%</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Wind size={13} className="text-teal-400" />
                <span className="font-mono-num">{Math.round(weather.current.windSpeedKmh)} km/h</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Gauge size={13} className="text-indigo-400" />
                <span className="font-mono-num">{Math.round(weather.current.pressureHpa)} hPa</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Wind size={13} className="text-amber-400" />
                <span className="font-mono-num">{t.gusts} {Math.round(weather.current.windGustsKmh)} km/h</span>
              </div>
            </div>
          </div>

          {/* AQI & UV */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-slate-900/75 border border-slate-800 px-3 py-2">
              <span className="text-[10px] uppercase tracking-wider text-slate-400">{t.aqiLabel}</span>
              <div className="mt-0.5 flex items-center justify-between">
                <span className="font-mono-num text-sm font-bold text-white">
                  {weather.airQuality.usAqi !== null ? Math.round(weather.airQuality.usAqi) : 'N/A'}
                </span>
                <span className="text-[11px] font-medium text-emerald-400 truncate max-w-[110px]">
                  {lang === 'bn' && bnMeta.aqiCat ? bnMeta.aqiCat : weather.airQuality.category}
                </span>
              </div>
            </div>
            <div className="rounded-xl bg-slate-900/75 border border-slate-800 px-3 py-2">
              <span className="text-[10px] uppercase tracking-wider text-slate-400">{t.uvRainLabel}</span>
              <div className="mt-0.5 flex items-center justify-between">
                <span className="font-mono-num text-sm font-bold text-amber-300 flex items-center gap-1">
                  <Thermometer size={12} /> {weather.current.uvIndex.toFixed(1)}
                </span>
                <span className="text-[11px] text-sky-300 font-mono-num">
                  {weather.daily[0]?.precipitationProb ?? 0}% {t.rainSuffix}
                </span>
              </div>
            </div>
          </div>

          {/* Advisories */}
          <div className="space-y-1.5">
            {weather.advisories.slice(0, 2).map((adv, idx) => {
              const isWarn = adv.level === 'WARNING' || adv.level === 'WATCH';
              const advTitle = lang === 'bn' && bnMeta.advisories?.[idx]?.title ? bnMeta.advisories[idx].title : adv.title;
              const advDetail = lang === 'bn' && bnMeta.advisories?.[idx]?.detail ? bnMeta.advisories[idx].detail : adv.detail;
              return (
                <div
                  key={idx}
                  className={`rounded-xl border px-3 py-2 text-xs ${
                    isWarn
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                      : 'border-emerald-500/25 bg-emerald-500/5 text-emerald-200'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    {isWarn ? <AlertTriangle size={13} className="text-amber-400 shrink-0" /> : <ShieldCheck size={13} className="text-emerald-400 shrink-0" />}
                    <span>{advTitle}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] opacity-85 leading-relaxed">{advDetail}</p>
                </div>
              );
            })}
          </div>

          {/* 24-Hour Hourly Strip */}
          {weather.hourly.length > 0 && (
            <div className="pt-2 border-t border-slate-800/80 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{t.hourlyTitle}</p>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {weather.hourly.slice(0, 24).filter((_, i) => i % 2 === 0).map((hr) => {
                  const hourLabel = new Date(hr.time).toLocaleTimeString(lang === 'bn' ? 'bn-BD' : 'en-US', {
                    hour: 'numeric',
                  });
                  return (
                    <div
                      key={hr.time}
                      className="min-w-[74px] shrink-0 rounded-xl border border-slate-800 bg-slate-900/75 px-2 py-2 text-center space-y-1"
                    >
                      <div className="text-[10px] font-medium text-slate-400">{hourLabel}</div>
                      <div className="flex justify-center">{renderWeatherIcon(hr.weatherCode, 18)}</div>
                      <div className="font-mono-num text-xs font-bold text-white">{Math.round(hr.temperatureC)}°</div>
                      <div className="font-mono-num text-[10px] text-sky-300">{hr.precipitationProb}%</div>
                      <div className="font-mono-num text-[9px] text-slate-400">{Math.round(hr.pressureHpa)}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 7-Day Forecast */}
          <div className="pt-2 border-t border-slate-800/80 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{t.forecastTitle}</p>
            <div className="grid grid-cols-7 gap-1 text-center">
              {weather.daily.slice(0, 7).map((day, idx) => {
                const label = idx === 0 ? t.today : new Date(day.date).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', { weekday: 'short' });
                return (
                  <div key={day.date} className="rounded-lg bg-slate-900/65 py-1.5 px-1 border border-slate-800/60">
                    <div className="text-[10px] font-medium text-slate-400 truncate">{label}</div>
                    <div className="my-1 flex justify-center">{renderWeatherIcon(day.weatherCode, 16)}</div>
                    <div className="font-mono-num text-[11px] font-semibold text-white">{Math.round(day.tempMaxC)}°</div>
                    <div className="font-mono-num text-[10px] text-slate-400">{Math.round(day.tempMinC)}°</div>
                    <div className="font-mono-num text-[9px] text-sky-400 mt-0.5">{day.precipitationProb}%</div>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="text-[10px] text-slate-500">
            {t.sources}: {weather.officialSources.join(' • ')}
          </p>
        </>
      ) : null}
    </section>
  );
};
