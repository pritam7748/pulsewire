import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CloudRain,
  CloudSun,
  Download,
  Gauge,
  Languages,
  MapPin,
  Moon,
  Newspaper,
  Radar,
  RefreshCw,
  Search,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Sun,
  Thermometer,
  X,
} from 'lucide-react';
import type {
  StormThreatLevel,
  WeatherCategory,
  WeatherNewsFeedResponse,
  WeatherNewsItem,
  WeatherReport,
} from '../shared/types';
import { fetchWeatherNewsFeed, fetchWeatherReport, type UserLocation } from './services/api';
import { Logo } from './components/Logo';
import { WeatherWidget } from './components/WeatherWidget';
import { StormWatchPanel } from './components/StormWatchPanel';
import { WeatherRadarMap } from './components/WeatherRadarMap';
import { NewsCard } from './components/NewsCard';
import { ArticleReaderModal } from './components/ArticleReaderModal';
import { NotificationCenter, triggerSystemNotification, type AlertLogItem } from './components/NotificationCenter';
import { UI_TEXT, type AppLang } from './utils/i18n';
import {
  translateToBengali,
  translateWeatherNewsProgressive,
  type TranslatedNewsFields,
} from './utils/translator';
import {
  checkAppNotificationPermission,
  getPhoneLocation,
  isCapacitorNative,
  requestAppNotificationPermission,
  syncBackgroundWeatherConfig,
} from './utils/nativeBridge';

const CATEGORY_ICONS: Record<WeatherCategory, React.ReactNode> = {
  all: <CloudSun size={14} />,
  cyclone: <AlertTriangle size={14} />,
  low_pressure: <Gauge size={14} />,
  rain_storm: <CloudRain size={14} />,
  imd_bulletin: <ShieldAlert size={14} />,
  local_weather: <MapPin size={14} />,
  heat_cold: <Thermometer size={14} />,
};

const CATEGORY_ORDER: WeatherCategory[] = [
  'all',
  'cyclone',
  'low_pressure',
  'rain_storm',
  'imd_bulletin',
  'local_weather',
  'heat_cold',
];

const STORAGE_LOC_KEY = 'pulsewire_weather_loc_v2';
const STORAGE_LANG_KEY = 'pulsewire_lang_v1';
const LATEST_APK_URL = 'https://github.com/pritam7748/pulsewire/releases/latest/download/pulsewire-latest.apk';

export function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [lang, setLang] = useState<AppLang>(() => {
    try {
      return localStorage.getItem(STORAGE_LANG_KEY) === 'bn' ? 'bn' : 'en';
    } catch {
      return 'en';
    }
  });
  const [activeCategory, setActiveCategory] = useState<WeatherCategory>('all');
  const [showOlder, setShowOlder] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileView, setMobileView] = useState<'weather' | 'radar' | 'storms' | 'news'>('weather');

  const [location, setLocation] = useState<UserLocation | undefined>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LOC_KEY);
      return saved ? (JSON.parse(saved) as UserLocation) : undefined;
    } catch {
      return undefined;
    }
  });

  const [newsFeed, setNewsFeed] = useState<WeatherNewsFeedResponse | null>(null);
  const [weather, setWeather] = useState<WeatherReport | null>(null);
  const [loadingNews, setLoadingNews] = useState(true);
  const [loadingWeather, setLoadingWeather] = useState(true);
  const [detectingGps, setDetectingGps] = useState(false);

  const [translations, setTranslations] = useState<Record<string, TranslatedNewsFields>>({});
  const [translating, setTranslating] = useState(false);
  const [selectedArticle, setSelectedArticle] = useState<WeatherNewsItem | null>(null);

  const [notifOpen, setNotifOpen] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [alerts, setAlerts] = useState<AlertLogItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toastAlert, setToastAlert] = useState<AlertLogItem | null>(null);
  const [prefs, setPrefs] = useState({
    cycloneAndLowPressure: true,
    stormsAndRain: true,
    localPressureAlerts: true,
    guardService: false,
  });

  const knownIds = useRef<Set<string>>(new Set());
  const t = UI_TEXT[lang];

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    document.documentElement.classList.toggle('light', !darkMode);
  }, [darkMode]);

  // Sync location, language & background monitoring preferences to native Android scheduler
  useEffect(() => {
    const loc = location ?? (weather ? {
      latitude: weather.location.latitude,
      longitude: weather.location.longitude,
      name: weather.location.name,
      region: weather.location.region,
      country: weather.location.country,
      displayLabel: weather.location.displayLabel,
    } : undefined);
    if (!loc) return;
    void syncBackgroundWeatherConfig({
      lat: loc.latitude,
      lon: loc.longitude,
      city: loc.name,
      region: loc.region,
      country: loc.country,
      lang,
      enabled: prefs.cycloneAndLowPressure || prefs.stormsAndRain || prefs.localPressureAlerts,
      guardService: prefs.guardService,
    });
  }, [location, weather, lang, prefs]);

  const toggleLanguage = () => {
    setLang((prev) => {
      const next: AppLang = prev === 'en' ? 'bn' : 'en';
      try {
        localStorage.setItem(STORAGE_LANG_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  };

  const pushIncomingAlert = useCallback(
    async (item: WeatherNewsItem) => {
      const lvl = item.weatherAnalysis.threatLevel;
      if ((lvl === 'CYCLONE' || lvl === 'DEPRESSION' || lvl === 'LOW_PRESSURE') && !prefs.cycloneAndLowPressure) return;
      if (lvl === 'SEVERE_STORM' && !prefs.stormsAndRain) return;

      const titleText = lang === 'bn' ? await translateToBengali(item.title) : item.title;
      const alertItem: AlertLogItem = {
        id: `${item.id}-${Date.now()}`,
        title: titleText,
        source: item.source,
        threatLevel: item.weatherAnalysis.threatLevel,
        item,
        receivedAt: new Date().toISOString(),
      };

      setAlerts((prev) => [alertItem, ...prev].slice(0, 25));
      setUnreadCount((c) => c + 1);
      setToastAlert(alertItem);
      triggerSystemNotification({ ...item, title: titleText });
    },
    [lang, prefs.cycloneAndLowPressure, prefs.stormsAndRain]
  );

  const loadWeather = useCallback(
    async (loc?: UserLocation) => {
      setLoadingWeather(true);
      try {
        const report = await fetchWeatherReport(loc);
        setWeather(report);

        // Notify if live atmospheric pressure drops into Low-Pressure / Depression / Cyclone zone
        if (
          prefs.localPressureAlerts &&
          (report.stormMonitor.level === 'CYCLONE' ||
            report.stormMonitor.level === 'DEPRESSION' ||
            report.stormMonitor.level === 'LOW_PRESSURE')
        ) {
          const pressureAlertId = `pressure-${report.stormMonitor.level}-${report.location.name}`;
          if (!knownIds.current.has(pressureAlertId)) {
            knownIds.current.add(pressureAlertId);
            const synthetic: WeatherNewsItem = {
              id: pressureAlertId,
              title: `${report.location.name}: ${report.stormMonitor.headline} (${report.stormMonitor.minPressure24h} hPa)`,
              summary: report.stormMonitor.detail,
              url: 'https://mausam.imd.gov.in/',
              source: 'Official Barometer Watch',
              sourceRegion: report.location.displayLabel,
              category: 'low_pressure',
              publishedAt: new Date().toISOString(),
              isUrgent: true,
              importanceScore: 95,
              weatherAnalysis: {
                threatLevel: report.stormMonitor.level,
                isLowPressure: true,
                isCycloneOrStorm: report.stormMonitor.level !== 'LOW_PRESSURE',
                severity: 'HIGH',
                confidence: 90,
                summary: report.stormMonitor.detail,
                affectedRegions: [report.location.displayLabel],
                signals: ['Atmospheric pressure drop'],
              },
            };
            pushIncomingAlert(synthetic);
          }
        }

        if (!loc && report.location) {
          setLocation({
            latitude: report.location.latitude,
            longitude: report.location.longitude,
            name: report.location.name,
            region: report.location.region,
            country: report.location.country,
            displayLabel: report.location.displayLabel,
          });
        }
      } catch (err) {
        console.error('Failed to load weather:', err);
      } finally {
        setLoadingWeather(false);
      }
    },
    [prefs.localPressureAlerts, pushIncomingAlert]
  );

  const loadNews = useCallback(
    async (loc?: UserLocation, force = false) => {
      setLoadingNews(true);
      try {
        const data = await fetchWeatherNewsFeed(loc, force);
        setNewsFeed(data);

        if (knownIds.current.size === 0) {
          data.items.forEach((i) => knownIds.current.add(i.id));
        } else {
          const freshAlert = data.items.find((i) => {
            const ageMs = Date.now() - new Date(i.publishedAt).getTime();
            return (
              !knownIds.current.has(i.id) &&
              ageMs <= 6 * 60 * 60 * 1000 &&
              (i.isUrgent || i.weatherAnalysis.threatLevel !== 'CALM')
            );
          });
          data.items.forEach((i) => knownIds.current.add(i.id));
          if (freshAlert) {
            pushIncomingAlert(freshAlert);
          }
        }
      } catch (err) {
        console.error('Failed to load weather news:', err);
      } finally {
        setLoadingNews(false);
      }
    },
    [pushIncomingAlert]
  );

  useEffect(() => {
    checkAppNotificationPermission().then((perm) => {
      setPermission(perm);
      if (isCapacitorNative() && perm === 'default') {
        requestAppNotificationPermission().then(setPermission);
      }
    });

    if (!location) {
      getPhoneLocation().then((coords) => {
        if (coords) {
          const gpsLoc: UserLocation = {
            latitude: coords.latitude,
            longitude: coords.longitude,
            name: '',
            region: '',
            country: '',
            displayLabel: 'GPS Location',
          };
          fetchWeatherReport(gpsLoc)
            .then((rep) => {
              const fullLoc: UserLocation = {
                latitude: rep.location.latitude,
                longitude: rep.location.longitude,
                name: rep.location.name,
                region: rep.location.region,
                country: rep.location.country,
                displayLabel: rep.location.displayLabel,
              };
              setWeather(rep);
              setLocation(fullLoc);
              try {
                localStorage.setItem(STORAGE_LOC_KEY, JSON.stringify(fullLoc));
              } catch {
                // ignore
              }
              loadNews(fullLoc, false);
            })
            .catch(() => {
              loadWeather(undefined);
              loadNews(undefined, false);
            });
        } else {
          loadWeather(undefined);
          loadNews(undefined, false);
        }
      });
    } else {
      loadWeather(location);
      loadNews(location, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/events');
      es.addEventListener('news-alert', (ev) => {
        try {
          const parsed = JSON.parse((ev as MessageEvent).data) as { item?: WeatherNewsItem };
          if (parsed.item) {
            pushIncomingAlert(parsed.item);
            loadNews(location, false);
          }
        } catch {
          // ignore
        }
      });
    } catch {
      // ignore in static/APK mode
    }
    return () => {
      es?.close();
    };
  }, [location, loadNews, pushIncomingAlert]);

  // Refresh weather news & pressure every 90 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      loadNews(location, true);
      loadWeather(location);
    }, 90_000);
    return () => clearInterval(timer);
  }, [location, loadNews, loadWeather]);

  useEffect(() => {
    if (!toastAlert) return;
    const timer = setTimeout(() => setToastAlert(null), 7000);
    return () => clearTimeout(timer);
  }, [toastAlert]);

  const filteredItems = useMemo(() => {
    const items = newsFeed?.items ?? [];
    const now = Date.now();
    return items.filter((item) => {
      if (!showOlder) {
        const ageMs = now - new Date(item.publishedAt).getTime();
        if (ageMs > 24 * 60 * 60 * 1000) return false;
      }

      if (activeCategory === 'cyclone') {
        if (item.category !== 'cyclone' && item.weatherAnalysis.threatLevel !== 'CYCLONE' && item.weatherAnalysis.threatLevel !== 'DEPRESSION') {
          return false;
        }
      } else if (activeCategory === 'low_pressure') {
        if (item.category !== 'low_pressure' && !item.weatherAnalysis.isLowPressure) {
          return false;
        }
      } else if (activeCategory !== 'all' && item.category !== activeCategory) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const bnTitle = translations[item.id]?.title?.toLowerCase() ?? '';
        const bnSummary = translations[item.id]?.summary?.toLowerCase() ?? '';
        return (
          item.title.toLowerCase().includes(q) ||
          item.summary.toLowerCase().includes(q) ||
          bnTitle.includes(q) ||
          bnSummary.includes(q) ||
          item.source.toLowerCase().includes(q) ||
          item.weatherAnalysis.affectedRegions.some((r) => r.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [newsFeed, activeCategory, showOlder, searchQuery, translations]);

  useEffect(() => {
    if (lang !== 'bn' || filteredItems.length === 0) {
      setTranslating(false);
      return;
    }

    const untranslated = filteredItems.filter((item) => !translations[item.id]);
    if (untranslated.length === 0) {
      setTranslating(false);
      return;
    }

    let cancelled = false;
    setTranslating(true);
    translateWeatherNewsProgressive(
      untranslated,
      (updates) => {
        if (!cancelled) {
          setTranslations((prev) => ({ ...prev, ...updates }));
        }
      },
      () => cancelled
    ).finally(() => {
      if (!cancelled) setTranslating(false);
    });

    return () => {
      cancelled = true;
    };
  }, [lang, filteredItems, translations]);

  const handleSelectLocation = (loc: UserLocation) => {
    setLocation(loc);
    try {
      localStorage.setItem(STORAGE_LOC_KEY, JSON.stringify(loc));
    } catch {
      // ignore
    }
    loadWeather(loc);
    loadNews(loc, true);
  };

  const handleDetectGps = async () => {
    setDetectingGps(true);
    try {
      const coords = await getPhoneLocation();
      if (!coords) {
        await loadWeather(undefined);
        return;
      }
      const gpsLoc: UserLocation = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        name: '',
        region: '',
        country: '',
        displayLabel: 'GPS Location',
      };
      const rep = await fetchWeatherReport(gpsLoc);
      const fullLoc: UserLocation = {
        latitude: rep.location.latitude,
        longitude: rep.location.longitude,
        name: rep.location.name,
        region: rep.location.region,
        country: rep.location.country,
        displayLabel: rep.location.displayLabel,
      };
      setWeather(rep);
      setLocation(fullLoc);
      try {
        localStorage.setItem(STORAGE_LOC_KEY, JSON.stringify(fullLoc));
      } catch {
        // ignore
      }
      await loadNews(fullLoc, true);
    } finally {
      setDetectingGps(false);
    }
  };

  const handleRequestPermission = async () => {
    const res = await requestAppNotificationPermission();
    setPermission(res);
  };

  const handleSendTestAlert = async () => {
    const sample = newsFeed?.items.find((i) => i.weatherAnalysis.threatLevel !== 'CALM') ?? newsFeed?.items[0];
    const testItem: WeatherNewsItem = sample ?? {
      id: `test-${Date.now()}`,
      title: 'IMD Weather Watch: Low-pressure area over Bay of Bengal may bring heavy rain to coastal Bengal',
      summary: 'Sample meteorological department alert from PulseWire Weather.',
      url: 'https://mausam.imd.gov.in/',
      source: 'IMD Weather Watch',
      sourceRegion: 'Bay of Bengal / West Bengal',
      category: 'low_pressure',
      publishedAt: new Date().toISOString(),
      isUrgent: true,
      importanceScore: 90,
      weatherAnalysis: {
        threatLevel: 'LOW_PRESSURE',
        isLowPressure: true,
        isCycloneOrStorm: false,
        severity: 'HIGH',
        confidence: 88,
        summary: 'Low-pressure system developing over Bay of Bengal.',
        affectedRegions: ['Bay of Bengal', 'Coastal Bengal'],
        signals: ['Low-pressure alert', 'Heavy rainfall risk'],
      },
    };

    const displayTitle =
      lang === 'bn'
        ? translations[testItem.id]?.title || (await translateToBengali(testItem.title))
        : testItem.title;

    const alertLog: AlertLogItem = {
      id: `test-${Date.now()}`,
      title: displayTitle,
      source: testItem.source,
      threatLevel: testItem.weatherAnalysis.threatLevel,
      item: testItem,
      receivedAt: new Date().toISOString(),
    };
    setAlerts((prev) => [alertLog, ...prev]);
    setToastAlert(alertLog);
    triggerSystemNotification({ ...testItem, title: displayTitle });
  };

  const tickerItems = useMemo(() => {
    const now = Date.now();
    return (newsFeed?.items ?? [])
      .filter((i) => now - new Date(i.publishedAt).getTime() <= 24 * 60 * 60 * 1000 && (i.isUrgent || i.weatherAnalysis.threatLevel !== 'CALM'))
      .slice(0, 10);
  }, [newsFeed]);

  const defaultStormSummary = newsFeed?.stormPulseSummary ?? {
    overallThreat: 'CALM' as StormThreatLevel,
    cycloneCount: 0,
    lowPressureCount: 0,
    rainStormCount: 0,
  };

  return (
    <div
      className={`min-h-screen transition-colors pb-20 lg:pb-8 ${
        darkMode ? 'bg-[#071120] text-slate-100' : 'bg-slate-100 text-slate-900'
      }`}
    >
      {/* Live Storm / Low-Pressure Ticker */}
      {tickerItems.length > 0 && (
        <div className="border-b border-slate-800/90 bg-[#050C17] text-xs py-1.5 overflow-hidden">
          <div className="animate-ticker flex items-center gap-8 px-4">
            {[...tickerItems, ...tickerItems].map((item, idx) => {
              const titleText = lang === 'bn' && translations[item.id]?.title ? translations[item.id].title : item.title;
              const lvl = item.weatherAnalysis.threatLevel;
              return (
                <button
                  type="button"
                  key={`${item.id}-${idx}`}
                  onClick={() => setSelectedArticle(item)}
                  className="inline-flex items-center gap-2 whitespace-nowrap text-slate-300 hover:text-sky-300 transition cursor-pointer"
                >
                  <span className="font-bold text-sky-400">[{item.source}]</span>
                  <span>{titleText}</span>
                  {lvl !== 'CALM' && (
                    <span className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-amber-500/20 text-amber-300">
                      {t.stormPanel.levels[lvl]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Top Sticky Header */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0A1628]/90 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <Logo lang={lang} />

          <div className="order-3 lg:order-2 w-full lg:w-80 relative">
            <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full rounded-xl border border-slate-700/80 bg-slate-900/90 py-2 pl-9 pr-8 text-xs text-white placeholder-slate-400 focus:border-sky-500 focus:outline-none"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="order-2 lg:order-3 flex items-center gap-2">
            <button
              onClick={toggleLanguage}
              title={t.langToggleTitle}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                lang === 'bn'
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-200 shadow-[0_0_14px_rgba(245,158,11,0.22)]'
                  : 'border-sky-500/50 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
              }`}
            >
              <Languages size={14} />
              <span>{t.langToggleLabel}</span>
            </button>

            {!isCapacitorNative() && (
              <a
                href={LATEST_APK_URL}
                target="_blank"
                rel="noopener noreferrer"
                title="Download Latest Android Weather APK"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 px-3 py-2 text-xs font-bold text-slate-950 shadow-[0_0_16px_rgba(56,189,248,0.28)] hover:brightness-110 transition"
              >
                <Download size={14} />
                <span className="hidden sm:inline">{t.downloadApp}</span>
                <span className="sm:hidden">{t.apkShort}</span>
              </a>
            )}

            <button
              onClick={() => {
                loadWeather(location);
                loadNews(location, true);
              }}
              disabled={loadingNews || loadingWeather}
              title={t.refresh}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/80 px-2.5 py-2 text-xs font-medium text-slate-200 hover:border-sky-500/50 hover:text-sky-300 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={14} className={loadingNews || loadingWeather ? 'animate-spin text-sky-400' : ''} />
              <span className="hidden md:inline">{t.refresh}</span>
            </button>

            <button
              onClick={() => {
                setNotifOpen(true);
                setUnreadCount(0);
              }}
              className="relative rounded-xl border border-slate-700/80 bg-slate-900/80 p-2 text-slate-200 hover:border-sky-500/50 hover:text-sky-300 transition cursor-pointer"
              aria-label="Notifications"
            >
              <Bell size={16} />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setDarkMode((d) => !d)}
              className="rounded-xl border border-slate-700/80 bg-slate-900/80 p-2 text-slate-200 hover:border-sky-500/50 transition cursor-pointer"
              title="Toggle theme"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun size={16} className="text-amber-300" /> : <Moon size={16} className="text-indigo-400" />}
            </button>
          </div>
        </div>

        {/* Weather Category Pills */}
        <div className="mx-auto max-w-7xl px-4 pb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {CATEGORY_ORDER.map((catId) => {
            const active = activeCategory === catId;
            return (
              <button
                key={catId}
                onClick={() => {
                  setActiveCategory(catId);
                  setMobileView('news');
                }}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-sky-500 text-slate-950 shadow-[0_0_16px_rgba(56,189,248,0.3)]'
                    : 'border border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                {CATEGORY_ICONS[catId]}
                {t.categories[catId]}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content Layout */}
      <main className="mx-auto max-w-7xl px-4 py-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left/Main Column: Local Weather + Met Dept News Bulletins */}
        <div className="lg:col-span-7 space-y-5">
          <div className={mobileView === 'weather' ? 'block' : 'hidden lg:block'}>
            <WeatherWidget
              weather={weather}
              loading={loadingWeather}
              onSelectLocation={handleSelectLocation}
              onDetectGps={handleDetectGps}
              detectingGps={detectingGps}
              lang={lang}
            />
          </div>

          <div className={`space-y-4 ${mobileView === 'news' || mobileView === 'weather' ? 'block' : 'hidden lg:block'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="font-display text-lg sm:text-xl font-bold text-white flex items-center gap-2">
                  <span>
                    {activeCategory === 'local_weather'
                      ? `${t.localEventsPrefix} — ${weather?.location.region || weather?.location.name || 'Local'}`
                      : t.categories[activeCategory]}
                  </span>
                  <span className="font-mono-num rounded-full bg-slate-800 px-2 py-0.5 text-xs text-sky-300">
                    {filteredItems.length}
                  </span>
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  {showOlder ? t.showingOlderHint : t.showingTodayHint} • {newsFeed?.sourcesChecked.length ?? 0} {t.outletsSuffix}{' '}
                  {newsFeed ? new Date(newsFeed.lastUpdated).toLocaleTimeString() : '...'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900/80 p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setShowOlder(false)}
                    className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                      !showOlder ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t.todayLatestOnly}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowOlder(true)}
                    className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                      showOlder ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t.includeOlder}
                  </button>
                </div>

                {translating && lang === 'bn' && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 animate-pulse">
                    <Languages size={12} /> {t.translatingNotice}
                  </span>
                )}
              </div>
            </div>

            {loadingNews && !newsFeed ? (
              <div className="space-y-4">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-36 rounded-2xl border border-slate-800 bg-slate-900/60 animate-pulse" />
                ))}
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-300">
                  {!showOlder ? t.noTodayStories : t.noStories}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {!showOlder && (
                    <button
                      onClick={() => setShowOlder(true)}
                      className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"
                    >
                      {t.loadOlderBtn}
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setActiveCategory('all');
                      setSearchQuery('');
                    }}
                    className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 cursor-pointer"
                  >
                    {t.showAllNews}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredItems.map((item, idx) => (
                  <NewsCard
                    key={item.id}
                    item={item}
                    featured={idx === 0 && activeCategory === 'all' && !searchQuery}
                    lang={lang}
                    translated={translations[item.id]}
                    onOpenArticle={(article) => setSelectedArticle(article)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Sidebar: Storm/Low-Pressure Monitor + Live Cyclone Radar + Sources + APK */}
        <aside className="lg:col-span-5 space-y-5">
          <div className={mobileView === 'storms' ? 'block' : 'hidden lg:block'}>
            <StormWatchPanel
              stormMonitor={weather?.stormMonitor}
              summary={defaultStormSummary}
              lang={lang}
            />
          </div>

          <div className={mobileView === 'radar' ? 'block' : 'hidden lg:block'}>
            <WeatherRadarMap
              latitude={weather?.location.latitude ?? 22.5726}
              longitude={weather?.location.longitude ?? 88.3639}
              locationName={weather?.location.name ?? 'Kolkata'}
              lang={lang}
            />
          </div>

          <section className="rounded-2xl border border-slate-800/80 bg-[#0B172A]/90 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                {t.verifiedNetwork}
              </span>
              <span className="font-mono-num text-[11px] text-emerald-400 font-semibold">
                {newsFeed?.sourcesChecked.length ?? 0}/{newsFeed?.totalSources ?? 8} {t.online}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(newsFeed?.sourcesChecked ?? []).map((src) => (
                <span
                  key={src}
                  className="rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 text-[11px] text-slate-300"
                >
                  {src}
                </span>
              ))}
            </div>
          </section>

          {!isCapacitorNative() && (
            <section className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-950/40 via-[#0B172A] to-sky-950/30 p-4 space-y-2.5 shadow-xl">
              <div className="flex items-center gap-2">
                <div className="rounded-xl bg-emerald-500/15 p-2 text-emerald-400 border border-emerald-500/25">
                  <Smartphone size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">{t.androidAppTitle}</h3>
                  <p className="text-[11px] text-slate-400">{t.androidAppSub}</p>
                </div>
              </div>
              <a
                href={LATEST_APK_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:brightness-110 transition"
              >
                <Download size={15} />
                {t.downloadLatestApk}
              </a>
            </section>
          )}
        </aside>
      </main>

      {/* Mobile App Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-800 bg-[#0A1628]/95 backdrop-blur-md grid grid-cols-5 py-1.5">
        <button
          onClick={() => setMobileView('weather')}
          className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium ${
            mobileView === 'weather' ? 'text-sky-400' : 'text-slate-400'
          }`}
        >
          <CloudSun size={18} />
          {t.mobileNav.weather}
        </button>
        <button
          onClick={() => setMobileView('radar')}
          className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium ${
            mobileView === 'radar' ? 'text-sky-400' : 'text-slate-400'
          }`}
        >
          <Radar size={18} />
          {t.mobileNav.radar}
        </button>
        <button
          onClick={() => setMobileView('storms')}
          className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium ${
            mobileView === 'storms' ? 'text-sky-400' : 'text-slate-400'
          }`}
        >
          <Gauge size={18} />
          {t.mobileNav.storms}
        </button>
        <button
          onClick={() => setMobileView('news')}
          className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium ${
            mobileView === 'news' ? 'text-sky-400' : 'text-slate-400'
          }`}
        >
          <Newspaper size={18} />
          {t.mobileNav.news}
        </button>
        <button
          onClick={() => {
            setNotifOpen(true);
            setUnreadCount(0);
          }}
          className="relative flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium text-slate-400"
        >
          <Bell size={18} />
          {t.mobileNav.alerts}
          {unreadCount > 0 && <span className="absolute top-0.5 right-4 h-2 w-2 rounded-full bg-rose-500" />}
        </button>
      </nav>

      {/* Live Weather Toast Notification */}
      {toastAlert && (
        <div className="fixed bottom-20 lg:bottom-5 right-4 left-4 sm:left-auto sm:w-96 z-50 rounded-2xl border border-sky-500/40 bg-[#0A1628]/95 p-4 shadow-2xl backdrop-blur-md">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-sky-400">
              <Sparkles size={14} />
              <span>{t.breakingAlert} • {toastAlert.source}</span>
            </div>
            <button onClick={() => setToastAlert(null)} className="text-slate-400 hover:text-white cursor-pointer">
              <X size={14} />
            </button>
          </div>
          <p className="mt-1.5 text-xs font-semibold text-white leading-snug">{toastAlert.title}</p>
          {toastAlert.threatLevel && toastAlert.threatLevel !== 'CALM' && (
            <p className="mt-1 text-[11px] font-bold text-amber-300">
              {t.threatSignal}: {t.stormPanel.levels[toastAlert.threatLevel]}
            </p>
          )}
        </div>
      )}

      <NotificationCenter
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        permission={permission}
        onRequestPermission={handleRequestPermission}
        onSendTestAlert={handleSendTestAlert}
        alerts={alerts}
        prefs={prefs}
        onTogglePref={(key) => setPrefs((p) => ({ ...p, [key]: !p[key] }))}
        onClearAlerts={() => setAlerts([])}
        onOpenAlertItem={(item) => setSelectedArticle(item)}
        lang={lang}
      />

      <ArticleReaderModal
        item={selectedArticle}
        onClose={() => setSelectedArticle(null)}
        lang={lang}
        translated={selectedArticle ? translations[selectedArticle.id] : undefined}
      />
    </div>
  );
}

export default App;
