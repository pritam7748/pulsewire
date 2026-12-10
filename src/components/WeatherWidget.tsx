import React, { useEffect, useState } from 'react';
import {
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSun,
  Compass,
  Droplets,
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
  { latitude: 26.7271, longitude: 88.3953, name: 'Siliguri', region: 'West Bengal', country: 'India', displayLabel: 'Siliguri, West Bengal, India' },
  { latitude: 28.6139, longitude: 77.209, name: 'New Delhi', region: 'Delhi', country: 'India', displayLabel: 'New Delhi, Delhi, India' },
  { latitude: 19.076, longitude: 72.8777, name: 'Mumbai', region: 'Maharashtra', country: 'India', displayLabel: 'Mumbai, Maharashtra, India' },
  { latitude: 51.5074, longitude: -0.1278, name: 'London', region: 'England', country: 'United Kingdom', displayLabel: 'London, United Kingdom' },
  { latitude: 40.7128, longitude: -74.006, name: 'New York', region: 'New York', country: 'United States', displayLabel: 'New York, United States' },
  { latitude: 35.6762, longitude: 139.6503, name: 'Tokyo', region: 'Tokyo', country: 'Japan', displayLabel: 'Tokyo, Japan' },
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
    <section className="rounded-2xl border border-slate-800/80 bg-gradient-to-br from-[#0F172A] via-[#0E1A2E] to-[#0A1322] p-4 shadow-xl">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
            <ShieldCheck size={13} />
            <span>{t.officialTitle}</span>
          </div>
          <button
            onClick={() => setPickerOpen((v) => !v)}
            className="mt-1 flex items-center gap-1.5 text-left text-sm font-semibold text-white hover:text-cyan-300 transition-colors cursor-pointer"
            title="Change location"
          >
            <MapPin size={14} className="text-rose-400 shrink-0" />
            <span className="truncate max-w-[210px]">
              {weather?.location.displayLabel || t.detecting}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={onDetectGps}
            disabled={detectingGps}
            title="Use my live GPS location"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300 transition disabled:opacity-50 cursor-pointer"
          >
            <Navigation size={12} className={detectingGps ? 'animate-spin text-cyan-400' : 'text-cyan-400'} />
            {t.gps}
          </button>
          <button
            onClick={() => setPickerOpen((v) => !v)}
            className="rounded-lg border border-slate-700/80 bg-slate-800/70 px-2 py-1 text-[11px] font-medium text-slate-300 hover:border-cyan-500/50 hover:text-white transition cursor-pointer"
          >
            {pickerOpen ? t.close : t.change}
          </button>
        </div>
      </div>

      {pickerOpen && (
        <div className="mb-3 rounded-xl border border-slate-700/80 bg-slate-900/95 p-3 space-y-2.5">
          <form onSubmit={handleSearch} className="flex gap-1.5">
            <div className="relative flex-1">
              <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-2 text-xs text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="rounded-lg bg-cyan-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition cursor-pointer"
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
                  className="w-full text-left rounded-lg px-2.5 py-1.5 text-xs text-slate-200 hover:bg-cyan-500/15 hover:text-cyan-300 transition flex items-center justify-between cursor-pointer"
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
                  className="rounded-md border border-slate-700/80 bg-slate-800/80 px-2 py-1 text-[11px] text-slate-300 hover:border-cyan-500/60 hover:text-cyan-300 transition cursor-pointer"
                >
                  {loc.name}{loc.region === 'West Bengal' ? ' (WB)' : ''}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {loading && !weather ? (
        <div className="py-6 text-center text-xs text-slate-400 animate-pulse">
          {t.syncing}
        </div>
      ) : weather ? (
        <>
          <div className="flex items-center justify-between py-2">
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-slate-800/70 p-2.5 border border-slate-700/60">
                {renderWeatherIcon(weather.current.weatherCode, 34)}
              </div>
              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono-num text-3xl font-bold text-white">
                    {Math.round(weather.current.temperatureC)}°C
                  </span>
                  <span className="text-xs text-slate-400">
                    {t.feels} {Math.round(weather.current.feelsLikeC)}°
                  </span>
                </div>
                <p className="text-xs font-medium text-cyan-200">
                  {lang === 'bn' && bnMeta.condition ? bnMeta.condition : weather.current.condition}
                </p>
              </div>
            </div>

            <div className="text-right space-y-1 text-[11px] text-slate-300">
              <div className="flex items-center justify-end gap-1">
                <Droplets size={12} className="text-sky-400" />
                <span className="font-mono-num">{weather.current.humidity}%</span>
              </div>
              <div className="flex items-center justify-end gap-1">
                <Wind size={12} className="text-teal-400" />
                <span className="font-mono-num">{Math.round(weather.current.windSpeedKmh)} km/h</span>
              </div>
              <div className="flex items-center justify-end gap-1">
                <Compass size={12} className="text-indigo-400" />
                <span className="font-mono-num">{Math.round(weather.current.pressureHpa)} hPa</span>
              </div>
            </div>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-slate-900/75 border border-slate-800 px-2.5 py-2">
              <span className="text-[10px] uppercase tracking-wider text-slate-400">{t.aqiLabel}</span>
              <div className="mt-0.5 flex items-center justify-between">
                <span className="font-mono-num text-sm font-bold text-white">
                  {weather.airQuality.usAqi !== null ? Math.round(weather.airQuality.usAqi) : 'N/A'}
                </span>
                <span className="text-[11px] font-medium text-emerald-400 truncate max-w-[95px]">
                  {lang === 'bn' && bnMeta.aqiCat ? bnMeta.aqiCat : weather.airQuality.category}
                </span>
              </div>
            </div>
            <div className="rounded-xl bg-slate-900/75 border border-slate-800 px-2.5 py-2">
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

          <div className="mt-2.5 space-y-1.5">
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

          <div className="mt-3 pt-2.5 border-t border-slate-800/80">
            <div className="grid grid-cols-5 gap-1.5 text-center">
              {weather.daily.slice(0, 5).map((day, idx) => {
                const label =
                  idx === 0
                    ? t.today
                    : new Date(day.date).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', { weekday: 'short' });
                return (
                  <div key={day.date} className="rounded-lg bg-slate-900/60 py-1.5 px-1 border border-slate-800/60">
                    <div className="text-[10px] font-medium text-slate-400">{label}</div>
                    <div className="my-1 flex justify-center">{renderWeatherIcon(day.weatherCode, 16)}</div>
                    <div className="font-mono-num text-[11px] font-semibold text-white">{Math.round(day.tempMaxC)}°</div>
                    <div className="font-mono-num text-[10px] text-slate-400">{Math.round(day.tempMinC)}°</div>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="mt-2.5 text-[10px] text-slate-500 flex items-center justify-between">
            <span>{t.sources}: {weather.officialSources.join(' • ')}</span>
          </p>
        </>
      ) : null}
    </section>
  );
};
