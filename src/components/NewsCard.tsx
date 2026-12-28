import React, { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudLightning,
  ExternalLink,
  Flame,
  Gauge,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import type { WeatherNewsItem } from '../../shared/types';
import { UI_TEXT, type AppLang } from '../utils/i18n';
import type { TranslatedNewsFields } from '../utils/translator';

interface NewsCardProps {
  item: WeatherNewsItem;
  featured?: boolean;
  lang?: AppLang;
  translated?: TranslatedNewsFields;
  onOpenArticle: (item: WeatherNewsItem) => void;
}

function formatTimeAgo(iso: string, lang: AppLang): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return lang === 'bn' ? `${mins} মি. আগে` : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return lang === 'bn' ? `${hrs} ঘ. আগে` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return lang === 'bn' ? `${days} দিন আগে` : `${days}d ago`;
}

const CATEGORY_STYLES: Record<string, string> = {
  cyclone: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  low_pressure: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  rain_storm: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  imd_bulletin: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  local_weather: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  heat_cold: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
};

export const NewsCard: React.FC<NewsCardProps> = ({
  item,
  featured = false,
  lang = 'en',
  translated,
  onOpenArticle,
}) => {
  const [expanded, setExpanded] = useState(false);
  const { weatherAnalysis } = item;
  const t = UI_TEXT[lang];

  const displayTitle = lang === 'bn' && translated?.title ? translated.title : item.title;
  const displaySummary = lang === 'bn' && translated?.summary ? translated.summary : item.summary;
  const displayAnalysisSummary =
    lang === 'bn' && translated?.analysisSummary ? translated.analysisSummary : weatherAnalysis.summary;

  const categoryLabel =
    t.categories[item.category as keyof typeof t.categories] || item.category;

  const renderThreatBadge = () => {
    const level = weatherAnalysis.threatLevel;
    if (level === 'CYCLONE') {
      return (
        <span className="inline-flex items-center gap-1 rounded-lg border border-rose-500/45 bg-rose-500/20 px-2 py-0.5 text-[11px] font-bold text-rose-300">
          <AlertTriangle size={12} /> {t.card.cyclone}
        </span>
      );
    }
    if (level === 'DEPRESSION') {
      return (
        <span className="inline-flex items-center gap-1 rounded-lg border border-orange-500/45 bg-orange-500/20 px-2 py-0.5 text-[11px] font-bold text-orange-300">
          <CloudLightning size={12} /> {t.card.depression}
        </span>
      );
    }
    if (level === 'LOW_PRESSURE') {
      return (
        <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/45 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">
          <Gauge size={12} /> {t.card.lowPressure}
        </span>
      );
    }
    if (level === 'SEVERE_STORM') {
      return (
        <span className="inline-flex items-center gap-1 rounded-lg border border-sky-500/45 bg-sky-500/15 px-2 py-0.5 text-[11px] font-bold text-sky-300">
          <CloudLightning size={12} /> {t.card.severeStorm}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
        <ShieldCheck size={12} /> {t.card.calm}
      </span>
    );
  };

  return (
    <article
      className={`group rounded-2xl border transition-all duration-200 ${
        featured
          ? 'border-sky-500/35 bg-gradient-to-br from-[#0F213B] via-[#0B172A] to-[#081222] p-5 shadow-2xl'
          : 'border-slate-800/80 bg-[#0B172A]/85 p-4 hover:border-slate-700 hover:bg-[#102038]/90 shadow-lg'
      }`}
    >
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {item.isUrgent && (
              <span className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 font-bold uppercase tracking-wider text-white">
                <Flame size={11} /> {t.card.urgent}
              </span>
            )}
            <span
              className={`rounded-md border px-2 py-0.5 font-semibold uppercase tracking-wide ${
                CATEGORY_STYLES[item.category] || CATEGORY_STYLES.imd_bulletin
              }`}
            >
              {categoryLabel}
            </span>
            <span className="font-semibold text-slate-200">{item.source}</span>
            <span className="text-slate-500">•</span>
            <span className="inline-flex items-center gap-1 text-slate-400">
              <Clock size={11} /> {formatTimeAgo(item.publishedAt, lang)}
            </span>
            {item.localRelevance && (
              <span className="inline-flex items-center gap-1 rounded-md bg-violet-500/15 px-1.5 py-0.5 text-violet-300">
                <MapPin size={10} /> {item.localRelevance}
              </span>
            )}
          </div>

          <h3
            className={`font-display font-bold leading-snug text-white group-hover:text-sky-300 transition-colors ${
              featured ? 'text-xl sm:text-2xl' : 'text-base sm:text-lg'
            }`}
          >
            <button
              type="button"
              onClick={() => onOpenArticle(item)}
              className="text-left hover:underline decoration-sky-500/50 cursor-pointer"
            >
              {displayTitle}
            </button>
          </h3>

          <p className="text-xs sm:text-sm text-slate-300/90 leading-relaxed line-clamp-3">
            {displaySummary}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {renderThreatBadge()}
              {weatherAnalysis.affectedRegions.slice(0, 3).map((reg) => (
                <span
                  key={reg}
                  className="rounded-md border border-slate-700/80 bg-slate-900/80 px-2 py-0.5 text-[10px] font-medium text-slate-300"
                >
                  {reg}
                </span>
              ))}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:border-sky-500/50 transition cursor-pointer"
              >
                {t.card.details}
                {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              </button>
              <button
                type="button"
                onClick={() => onOpenArticle(item)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-sky-500 hover:text-slate-950 transition cursor-pointer"
              >
                {t.card.read} <ExternalLink size={11} />
              </button>
            </div>
          </div>

          {expanded && (
            <div className="mt-2 rounded-xl border border-slate-700/80 bg-slate-950/80 p-3 text-xs space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-sky-300">{t.card.assessment}</span>
                <span className="font-mono-num text-slate-400">
                  {t.card.severity}: <strong className="text-white">{weatherAnalysis.severity}</strong>
                </span>
              </div>
              <p className="text-slate-300 leading-relaxed">{displayAnalysisSummary}</p>
              {weatherAnalysis.signals.length > 0 && (
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {weatherAnalysis.signals.map((sig) => (
                    <span key={sig} className="rounded bg-sky-500/15 px-2 py-0.5 text-sky-300">
                      • {sig}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {item.imageUrl && (
          <button
            type="button"
            onClick={() => onOpenArticle(item)}
            className={`shrink-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-900 cursor-pointer ${
              featured ? 'w-full sm:w-56 h-44 sm:h-auto' : 'w-full sm:w-36 h-36 sm:h-28'
            }`}
          >
            <img
              src={item.imageUrl}
              alt={displayTitle}
              loading="lazy"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).parentElement!.style.display = 'none';
              }}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          </button>
        )}
      </div>
    </article>
  );
};
