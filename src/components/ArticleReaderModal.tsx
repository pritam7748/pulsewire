import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Clock,
  CloudLightning,
  ExternalLink,
  Gauge,
  Languages,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { ArticleContentResponse, WeatherNewsItem } from '../../shared/types';
import { fetchArticleContent } from '../services/api';
import { UI_TEXT, type AppLang } from '../utils/i18n';
import { translateToBengali, type TranslatedNewsFields } from '../utils/translator';

interface ArticleReaderModalProps {
  item: WeatherNewsItem | null;
  onClose: () => void;
  lang: AppLang;
  translated?: TranslatedNewsFields;
}

export const ArticleReaderModal: React.FC<ArticleReaderModalProps> = ({
  item,
  onClose,
  lang,
  translated,
}) => {
  const [readerLang, setReaderLang] = useState<AppLang>(lang);
  const [loading, setLoading] = useState(false);
  const [article, setArticle] = useState<ArticleContentResponse | null>(null);
  const [bnParagraphs, setBnParagraphs] = useState<string[] | null>(null);
  const [bnTitle, setBnTitle] = useState<string | null>(null);
  const [bnAnalysis, setBnAnalysis] = useState<string | null>(null);

  useEffect(() => {
    setReaderLang(lang);
  }, [lang, item?.id]);

  useEffect(() => {
    if (!item) return;
    let cancelled = false;
    setLoading(true);
    setArticle(null);
    setBnParagraphs(null);
    setBnTitle(translated?.title ?? null);
    setBnAnalysis(translated?.analysisSummary ?? null);

    fetchArticleContent(item)
      .then((res) => {
        if (!cancelled) setArticle(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [item, translated]);

  useEffect(() => {
    if (!item || !article || readerLang !== 'bn') return;
    let cancelled = false;

    (async () => {
      if (!bnTitle) {
        const tBn = await translateToBengali(item.title);
        if (!cancelled) setBnTitle(tBn);
      }
      if (!bnAnalysis) {
        const impBn = await translateToBengali(item.weatherAnalysis.summary);
        if (!cancelled) setBnAnalysis(impBn);
      }
      if (!bnParagraphs && article.paragraphs.length > 0) {
        const translatedParas: string[] = [];
        for (const p of article.paragraphs.slice(0, 12)) {
          if (cancelled) return;
          translatedParas.push(await translateToBengali(p));
          if (!cancelled) setBnParagraphs([...translatedParas]);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [item, article, readerLang, bnTitle, bnAnalysis, bnParagraphs]);

  if (!item) return null;

  const t = UI_TEXT[readerLang];
  const displayTitle = readerLang === 'bn' && bnTitle ? bnTitle : item.title;
  const displayAnalysis =
    readerLang === 'bn' && bnAnalysis ? bnAnalysis : item.weatherAnalysis.summary;
  const paragraphs =
    readerLang === 'bn' && bnParagraphs && bnParagraphs.length > 0
      ? bnParagraphs
      : article?.paragraphs ?? [item.summary];

  const heroImage = item.imageUrl || article?.imageUrl;
  const level = item.weatherAnalysis.threatLevel;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4">
      <div className="relative flex h-full w-full max-w-3xl flex-col overflow-hidden bg-[#071324] text-slate-100 shadow-2xl sm:h-[90vh] sm:rounded-2xl sm:border sm:border-slate-800">
        <div className="flex items-center justify-between border-b border-slate-800 bg-[#0B172A]/95 px-4 py-3">
          <button
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-500/50 hover:text-sky-300 transition cursor-pointer"
          >
            <ArrowLeft size={14} />
            {t.reader.backToFeed}
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setReaderLang((l) => (l === 'en' ? 'bn' : 'en'))}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                readerLang === 'bn'
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                  : 'border-sky-500/50 bg-sky-500/15 text-sky-200'
              }`}
            >
              <Languages size={13} />
              {readerLang === 'bn' ? 'English' : 'বাংলা'}
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              aria-label="Close reader"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="rounded-md bg-sky-500/15 border border-sky-500/30 px-2 py-0.5 font-semibold text-sky-300">
              {item.source}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock size={12} />
              {new Date(item.publishedAt).toLocaleString()}
            </span>
            <span className="inline-flex items-center gap-1 text-slate-300">
              <BookOpen size={12} />
              {article?.readingTimeMin ?? 1} {t.reader.minRead}
            </span>
            {item.localRelevance && (
              <span className="inline-flex items-center gap-1 text-violet-300">
                <MapPin size={12} /> {item.localRelevance}
              </span>
            )}
          </div>

          <h1 className="font-display text-xl sm:text-2xl font-bold leading-snug text-white">
            {displayTitle}
          </h1>

          {heroImage && (
            <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 max-h-72">
              <img
                src={heroImage}
                alt={displayTitle}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).parentElement!.style.display = 'none';
                }}
                className="w-full h-full max-h-72 object-cover"
              />
            </div>
          )}

          <div className="rounded-2xl border border-slate-700/80 bg-slate-900/85 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
                {t.card.assessment}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 text-xs font-bold text-sky-200">
                {level === 'CYCLONE' ? (
                  <AlertTriangle size={13} className="text-rose-400" />
                ) : level === 'LOW_PRESSURE' ? (
                  <Gauge size={13} className="text-amber-400" />
                ) : level === 'SEVERE_STORM' || level === 'DEPRESSION' ? (
                  <CloudLightning size={13} className="text-sky-400" />
                ) : (
                  <ShieldCheck size={13} className="text-emerald-400" />
                )}
                {t.stormPanel.levels[level]}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">{displayAnalysis}</p>
            {item.weatherAnalysis.affectedRegions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {item.weatherAnalysis.affectedRegions.map((r) => (
                  <span key={r} className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] text-sky-300">
                    {r}
                  </span>
                ))}
              </div>
            )}
          </div>

          {loading ? (
            <div className="space-y-3 py-4">
              <p className="text-xs text-sky-400 animate-pulse">{t.reader.loadingArticle}</p>
              <div className="h-4 w-full rounded bg-slate-800 animate-pulse" />
              <div className="h-4 w-5/6 rounded bg-slate-800 animate-pulse" />
              <div className="h-4 w-4/5 rounded bg-slate-800 animate-pulse" />
            </div>
          ) : (
            <div className="space-y-4 text-sm sm:text-base leading-relaxed text-slate-200">
              {paragraphs.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>
          )}

          <div className="pt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span>{item.source}</span>
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-medium text-sky-300 hover:border-sky-500/50 transition"
            >
              {t.reader.visitSource} <ExternalLink size={12} />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
