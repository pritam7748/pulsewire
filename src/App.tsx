import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  CloudSun,
  Cpu,
  Download,
  Film,
  Flame,
  Globe,
  Languages,
  MapPin,
  Newspaper,
  RefreshCw,
  Search,
  Smartphone,
  Sparkles,
  Sun,
  Moon,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import type { MarketDirection, NewsCategory, NewsFeedResponse, NewsItem, WeatherReport } from '../shared/types';
import { fetchNewsFeed, fetchWeatherReport, type UserLocation } from './services/api';
import { Logo } from './components/Logo';
import { WeatherWidget } from './components/WeatherWidget';
import { MarketPulsePanel } from './components/MarketPulsePanel';
import { NewsCard } from './components/NewsCard';
import { ArticleReaderModal } from './components/ArticleReaderModal';
import { NotificationCenter, triggerSystemNotification, type AlertLogItem } from './components/NotificationCenter';
import { UI_TEXT, type AppLang } from './utils/i18n';
import {
  translateNewsListProgressive,
  translateToBengali,
  type TranslatedNewsFields,
} from './utils/translator';
import {
  checkAppNotificationPermission,
  getPhoneLocation,
  isCapacitorNative,
  requestAppNotificationPermission,
} from './utils/nativeBridge';

const CATEGORY_ICONS: Record<NewsCategory, React.ReactNode> = {
  all: <Newspaper size={14} />,
  breaking: <Flame size={14} />,
  markets: <TrendingUp size={14} />,
  local: <MapPin size={14} />,
  sports: <Trophy size={14} />,
  movies: <Film size={14} />,
  tech: <Cpu size={14} />,
  world: <Globe size={14} />,
};

const CATEGORY_ORDER: NewsCategory[] = [
  'all',
  'breaking',
  'markets',
  'local',
  'sports',
  'movies',
  'tech',
  'world',
];

const STORAGE_LOC_KEY = 'pulsewire_user_location_v1';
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
  const [activeCategory, setActiveCategory] = useState<NewsCategory>('all');
  const [marketFilter, setMarketFilter] = useState<'ALL' | 'UP' | 'DOWN'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileView, setMobileView] = useState<'feed' | 'weather' | 'markets'>('feed');

  const [location, setLocation] = useState<UserLocation | undefined>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LOC_KEY);
      return saved ? (JSON.parse(saved) as UserLocation) : undefined;
    } catch {
      return undefined;
    }
  });

  const [newsFeed, setNewsFeed] = useState<NewsFeedResponse | null>(null);
  const [weather, setWeather] = useState<WeatherReport | null>(null);
  const [loadingNews, setLoadingNews] = useState(true);
  const [loadingWeather, setLoadingWeather] = useState(true);
  const [detectingGps, setDetectingGps] = useState(false);

  const [translations, setTranslations] = useState<Record<string, TranslatedNewsFields>>({});
  const [translating, setTranslating] = useState(false);
  const [selectedArticle, setSelectedArticle] = useState<NewsItem | null>(null);

  // Notifications state
  const [notifOpen, setNotifOpen] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [alerts, setAlerts] = useState<AlertLogItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toastAlert, setToastAlert] = useState<AlertLogItem | null>(null);
  const [prefs, setPrefs] = useState({
    breaking: true,
    marketMovers: true,
    weatherWarnings: true,
  });

  const knownNewsIds = useRef<Set<string>>(new Set());
  const t = UI_TEXT[lang];

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    document.documentElement.classList.toggle('light', !darkMode);
  }, [darkMode]);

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

  const loadWeather = useCallback(async (loc?: UserLocation) => {
    setLoadingWeather(true);
    try {
      const report = await fetchWeatherReport(loc);
      setWeather(report);
      if (!loc && report.location) {
        const resolved: UserLocation = {
          latitude: report.location.latitude,
          longitude: report.location.longitude,
          name: report.location.name,
          region: report.location.region,
          country: report.location.country,
          displayLabel: report.location.displayLabel,
        };
        setLocation(resolved);
      }
    } catch (err) {
      console.error('Failed to load weather:', err);
    } finally {
      setLoadingWeather(false);
    }
  }, []);

  const pushIncomingAlert = useCallback(
    async (item: NewsItem) => {
      if (item.isBreaking && !prefs.breaking) return;
      if (item.marketImpact.hasMarketImpact && !item.isBreaking && !prefs.marketMovers) return;

      const titleText = lang === 'bn' ? await translateToBengali(item.title) : item.title;
      const alertItem: AlertLogItem = {
        id: `${item.id}-${Date.now()}`,
        title: titleText,
        source: item.source,
        direction: item.marketImpact.hasMarketImpact ? item.marketImpact.direction : undefined,
        url: item.url,
        receivedAt: new Date().toISOString(),
      };

      setAlerts((prev) => [alertItem, ...prev].slice(0, 25));
      setUnreadCount((c) => c + 1);
      setToastAlert(alertItem);
      triggerSystemNotification({ ...item, title: titleText });
    },
    [lang, prefs.breaking, prefs.marketMovers]
  );

  const loadNews = useCallback(
    async (loc?: UserLocation, force = false) => {
      setLoadingNews(true);
      try {
        const data = await fetchNewsFeed(loc, force);
        setNewsFeed(data);

        if (knownNewsIds.current.size === 0) {
          data.items.forEach((i) => knownNewsIds.current.add(i.id));
        } else {
          const freshHighImpact = data.items.find(
            (i) => !knownNewsIds.current.has(i.id) && (i.isBreaking || i.marketImpact.magnitude === 'HIGH')
          );
          data.items.forEach((i) => knownNewsIds.current.add(i.id));
          if (freshHighImpact) {
            pushIncomingAlert(freshHighImpact);
          }
        }
      } catch (err) {
        console.error('Failed to load news:', err);
      } finally {
        setLoadingNews(false);
      }
    },
    [pushIncomingAlert]
  );

  // Initial load: check phone notification permission & try phone GPS if no location saved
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
          fetchWeatherReport(gpsLoc).then((rep) => {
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
          }).catch(() => {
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

  // Connect to Server-Sent Events stream for real-time breaking alerts
  useEffect(() => {
    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/events');
      es.addEventListener('news-alert', (ev) => {
        try {
          const parsed = JSON.parse((ev as MessageEvent).data) as { item?: NewsItem };
          if (parsed.item) {
            pushIncomingAlert(parsed.item);
            loadNews(location, false);
          }
        } catch {
          // ignore parse error
        }
      });
    } catch {
      // ignore in static/APK mode
    }
    return () => {
      es?.close();
    };
  }, [location, loadNews, pushIncomingAlert]);

  // Periodic background refresh every 90 seconds so new breaking news triggers notifications
  useEffect(() => {
    const timer = setInterval(() => {
      loadNews(location, true);
    }, 90_000);
    return () => clearInterval(timer);
  }, [location, loadNews]);

  // Auto-hide toast after 7s
  useEffect(() => {
    if (!toastAlert) return;
    const timer = setTimeout(() => setToastAlert(null), 7000);
    return () => clearTimeout(timer);
  }, [toastAlert]);

  const filteredItems = useMemo(() => {
    const items = newsFeed?.items ?? [];
    return items.filter((item) => {
      if (activeCategory === 'breaking' && !item.isBreaking && item.importanceScore < 72) return false;
      if (activeCategory === 'markets') {
        if (item.category !== 'markets' && !item.marketImpact.hasMarketImpact) return false;
        if (marketFilter !== 'ALL' && item.marketImpact.direction !== marketFilter) return false;
      } else if (activeCategory !== 'all' && activeCategory !== 'breaking' && item.category !== activeCategory) {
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
          item.marketImpact.affectedAssets.some((a) => a.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [newsFeed, activeCategory, marketFilter, searchQuery, translations]);

  // Translate currently visible / filtered stories into Bengali whenever lang === 'bn'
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
    translateNewsListProgressive(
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
      // ignore storage quota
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
    const sample = newsFeed?.items.find((i) => i.marketImpact.hasMarketImpact) ?? newsFeed?.items[0];
    const testItem: NewsItem = sample ?? {
      id: `test-${Date.now()}`,
      title: 'Central Bank signals steady policy outlook as global tech stocks rally',
      summary: 'Sample breaking news alert from PulseWire.',
      url: 'https://www.bbc.com/news',
      source: 'PulseWire Live',
      sourceRegion: 'Global',
      category: 'markets',
      publishedAt: new Date().toISOString(),
      isBreaking: true,
      importanceScore: 90,
      marketImpact: {
        hasMarketImpact: true,
        direction: 'UP',
        confidence: 84,
        magnitude: 'HIGH',
        summary: 'Bullish policy tone supports equity sentiment.',
        affectedAssets: ['NIFTY 50', 'S&P 500', 'NASDAQ'],
        bullishSignals: ['Supportive central bank stance'],
        bearishSignals: [],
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
      direction: testItem.marketImpact.direction,
      url: testItem.url,
      receivedAt: new Date().toISOString(),
    };
    setAlerts((prev) => [alertLog, ...prev]);
    setToastAlert(alertLog);
    triggerSystemNotification({ ...testItem, title: displayTitle });
  };

  const tickerItems = useMemo(() => {
    return (newsFeed?.items ?? []).filter((i) => i.isBreaking || i.marketImpact.hasMarketImpact).slice(0, 10);
  }, [newsFeed]);

  const defaultSummary = newsFeed?.marketPulseSummary ?? {
    overallBias: 'NEUTRAL' as MarketDirection,
    upCount: 0,
    downCount: 0,
    volatileCount: 0,
  };

  return (
    <div
      className={`min-h-screen transition-colors pb-20 lg:pb-8 ${
        darkMode ? 'bg-[#090D16] text-slate-100' : 'bg-slate-100 text-slate-900'
      }`}
    >
      {/* Live Breaking & Stock Impact Ticker */}
      {tickerItems.length > 0 && (
        <div className="border-b border-slate-800/90 bg-[#060A12] text-xs py-1.5 overflow-hidden">
          <div className="animate-ticker flex items-center gap-8 px-4">
            {[...tickerItems, ...tickerItems].map((item, idx) => {
              const titleText = lang === 'bn' && translations[item.id]?.title ? translations[item.id].title : item.title;
              return (
                <button
                  type="button"
                  key={`${item.id}-${idx}`}
                  onClick={() => setSelectedArticle(item)}
                  className="inline-flex items-center gap-2 whitespace-nowrap text-slate-300 hover:text-cyan-300 transition cursor-pointer"
                >
                  <span className="font-bold text-cyan-400">[{item.source}]</span>
                  <span>{titleText}</span>
                  {item.marketImpact.hasMarketImpact && (
                    <span
                      className={`font-mono-num rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        item.marketImpact.direction === 'UP'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : item.marketImpact.direction === 'DOWN'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {item.marketImpact.direction === 'UP'
                        ? `▲ ${t.marketPanel.up}`
                        : item.marketImpact.direction === 'DOWN'
                          ? `▼ ${t.marketPanel.down}`
                          : `◆ ${t.marketPanel.volatile}`}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Top Sticky Header */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0B1221]/90 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <Logo lang={lang} />

          {/* Search input */}
          <div className="order-3 lg:order-2 w-full lg:w-80 relative">
            <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full rounded-xl border border-slate-700/80 bg-slate-900/90 py-2 pl-9 pr-8 text-xs text-white placeholder-slate-400 focus:border-cyan-500 focus:outline-none"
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

          {/* Right actions */}
          <div className="order-2 lg:order-3 flex items-center gap-2">
            {/* One-Click Bengali / English Toggle Button */}
            <button
              onClick={toggleLanguage}
              title={t.langToggleTitle}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                lang === 'bn'
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-200 shadow-[0_0_14px_rgba(245,158,11,0.22)]'
                  : 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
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
                title="Download Latest Android App (APK)"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-3 py-2 text-xs font-bold text-slate-950 shadow-[0_0_16px_rgba(16,185,129,0.28)] hover:brightness-110 transition"
              >
                <Download size={14} />
                <span className="hidden sm:inline">{t.downloadApp}</span>
                <span className="sm:hidden">{t.apkShort}</span>
              </a>
            )}

            {weather && (
              <button
                onClick={() => setMobileView('weather')}
                className="hidden xl:inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-1.5 text-xs text-slate-200 hover:border-cyan-500/50 transition cursor-pointer"
              >
                <MapPin size={13} className="text-rose-400" />
                <span className="max-w-[120px] truncate">{weather.location.name}</span>
                <span className="font-mono-num font-bold text-cyan-300">{Math.round(weather.current.temperatureC)}°C</span>
              </button>
            )}

            <button
              onClick={() => loadNews(location, true)}
              disabled={loadingNews}
              title={t.refresh}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/80 px-2.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={14} className={loadingNews ? 'animate-spin text-cyan-400' : ''} />
              <span className="hidden md:inline">{t.refresh}</span>
            </button>

            <button
              onClick={() => {
                setNotifOpen(true);
                setUnreadCount(0);
              }}
              className="relative rounded-xl border border-slate-700/80 bg-slate-900/80 p-2 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300 transition cursor-pointer"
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
              className="rounded-xl border border-slate-700/80 bg-slate-900/80 p-2 text-slate-200 hover:border-cyan-500/50 transition cursor-pointer"
              title="Toggle theme"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun size={16} className="text-amber-300" /> : <Moon size={16} className="text-indigo-400" />}
            </button>
          </div>
        </div>

        {/* Category Pills Bar */}
        <div className="mx-auto max-w-7xl px-4 pb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {CATEGORY_ORDER.map((catId) => {
            const active = activeCategory === catId;
            return (
              <button
                key={catId}
                onClick={() => {
                  setActiveCategory(catId);
                  setMobileView('feed');
                }}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-cyan-500 text-slate-950 shadow-[0_0_16px_rgba(34,211,238,0.3)]'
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
        {/* Left/Main News Feed Column */}
        <div className={`lg:col-span-8 space-y-4 ${mobileView !== 'feed' ? 'hidden lg:block' : ''}`}>
          {/* Feed Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="font-display text-lg sm:text-xl font-bold text-white flex items-center gap-2">
                <span>
                  {activeCategory === 'local'
                    ? `${t.localEventsPrefix} — ${weather?.location.region || weather?.location.name || 'Local'}`
                    : t.categories[activeCategory]}
                </span>
                <span className="font-mono-num rounded-full bg-slate-800 px-2 py-0.5 text-xs text-cyan-300">
                  {filteredItems.length}
                </span>
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                {t.scanningPrefix} {newsFeed?.sourcesChecked.length ?? 0} {t.outletsSuffix}{' '}
                {newsFeed ? new Date(newsFeed.lastUpdated).toLocaleTimeString() : '...'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {translating && lang === 'bn' && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 animate-pulse">
                  <Languages size={12} /> {t.translatingNotice}
                </span>
              )}

              {activeCategory === 'markets' && (
                <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/80 p-1">
                  {(['ALL', 'UP', 'DOWN'] as const).map((dir) => (
                    <button
                      key={dir}
                      onClick={() => setMarketFilter(dir)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                        marketFilter === dir
                          ? dir === 'UP'
                            ? 'bg-emerald-500 text-slate-950'
                            : dir === 'DOWN'
                              ? 'bg-rose-500 text-white'
                              : 'bg-cyan-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {dir === 'ALL' ? t.allMovers : dir === 'UP' ? t.stockUpBtn : t.stockDownBtn}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* News Items */}
          {loadingNews && !newsFeed ? (
            <div className="space-y-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-36 rounded-2xl border border-slate-800 bg-slate-900/60 animate-pulse" />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-300">{t.noStories}</p>
              <button
                onClick={() => {
                  setActiveCategory('all');
                  setSearchQuery('');
                  setMarketFilter('ALL');
                }}
                className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer"
              >
                {t.showAllNews}
              </button>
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

        {/* Right Sidebar: Weather + Market Pulse + Sources */}
        <aside className="lg:col-span-4 space-y-5">
          <div className={mobileView === 'weather' || mobileView === 'feed' ? 'block' : 'hidden lg:block'}>
            <WeatherWidget
              weather={weather}
              loading={loadingWeather}
              onSelectLocation={handleSelectLocation}
              onDetectGps={handleDetectGps}
              detectingGps={detectingGps}
              lang={lang}
            />
          </div>

          <div className={mobileView === 'markets' || mobileView === 'feed' ? 'block' : 'hidden lg:block'}>
            <MarketPulsePanel summary={defaultSummary} lang={lang} />
          </div>

          {/* Active Famous Sources List */}
          <section className="rounded-2xl border border-slate-800/80 bg-[#0F172A]/85 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                {t.verifiedNetwork}
              </span>
              <span className="font-mono-num text-[11px] text-emerald-400 font-semibold">
                {newsFeed?.sourcesChecked.length ?? 0}/{newsFeed?.totalSources ?? 16} {t.online}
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
            <section className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-950/40 via-[#0F172A] to-cyan-950/30 p-4 space-y-2.5 shadow-xl">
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
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:brightness-110 transition"
              >
                <Download size={15} />
                {t.downloadLatestApk}
              </a>
            </section>
          )}
        </aside>
      </main>

      {/* Mobile App Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-800 bg-[#0B1221]/95 backdrop-blur-md grid grid-cols-5 py-1.5">
        <button
          onClick={() => {
            setMobileView('feed');
            setActiveCategory('all');
          }}
          className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium ${
            mobileView === 'feed' && activeCategory !== 'local' ? 'text-cyan-400' : 'text-slate-400'
          }`}
        >
          <Newspaper size={18} />
          {t.mobileNav.news}
        </button>
        <button
          onClick={() => setMobileView('markets')}
          className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium ${
            mobileView === 'markets' ? 'text-cyan-400' : 'text-slate-400'
          }`}
        >
          <Activity size={18} />
          {t.mobileNav.stocks}
        </button>
        <button
          onClick={() => setMobileView('weather')}
          className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium ${
            mobileView === 'weather' ? 'text-cyan-400' : 'text-slate-400'
          }`}
        >
          <CloudSun size={18} />
          {t.mobileNav.weather}
        </button>
        <button
          onClick={() => {
            setMobileView('feed');
            setActiveCategory('local');
          }}
          className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium ${
            mobileView === 'feed' && activeCategory === 'local' ? 'text-cyan-400' : 'text-slate-400'
          }`}
        >
          <MapPin size={18} />
          {t.mobileNav.local}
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

      {/* Live Toast Notification Banner */}
      {toastAlert && (
        <div className="fixed bottom-20 lg:bottom-5 right-4 left-4 sm:left-auto sm:w-96 z-50 rounded-2xl border border-cyan-500/40 bg-[#0B1221]/95 p-4 shadow-2xl backdrop-blur-md">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-400">
              <Sparkles size={14} />
              <span>{t.breakingAlert} • {toastAlert.source}</span>
            </div>
            <button onClick={() => setToastAlert(null)} className="text-slate-400 hover:text-white cursor-pointer">
              <X size={14} />
            </button>
          </div>
          <p className="mt-1.5 text-xs font-semibold text-white leading-snug">{toastAlert.title}</p>
          {toastAlert.direction && toastAlert.direction !== 'NEUTRAL' && (
            <p
              className={`mt-1 text-[11px] font-bold ${
                toastAlert.direction === 'UP'
                  ? 'text-emerald-400'
                  : toastAlert.direction === 'DOWN'
                    ? 'text-rose-400'
                    : 'text-amber-400'
              }`}
            >
              {t.marketImpactSignal}: {toastAlert.direction}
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
