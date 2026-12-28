import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, CloudLightning, Gauge, ShieldCheck, Sparkles, Waves, Wind } from 'lucide-react';
import type { StormMonitorStatus, StormThreatLevel, WeatherAlertAnalysis } from '../../shared/types';
import { analyzeStormHeadlineApi } from '../services/api';
import { UI_TEXT, type AppLang } from '../utils/i18n';
import { translateToBengali } from '../utils/translator';

interface StormWatchPanelProps {
  stormMonitor?: StormMonitorStatus;
  summary: {
    overallThreat: StormThreatLevel;
    cycloneCount: number;
    lowPressureCount: number;
    rainStormCount: number;
  };
  lang?: AppLang;
}

export const StormWatchPanel: React.FC<StormWatchPanelProps> = ({
  stormMonitor,
  summary,
  lang = 'en',
}) => {
  const [headline, setHeadline] = useState('');
  const [checking, setChecking] = useState(false);
  const [customResult, setCustomResult] = useState<WeatherAlertAnalysis | null>(null);
  const [customSummaryBn, setCustomSummaryBn] = useState<string | null>(null);
  const [monitorTextBn, setMonitorTextBn] = useState<{ headline?: string; detail?: string }>({});

  const t = UI_TEXT[lang].stormPanel;

  useEffect(() => {
    if (lang !== 'bn' || !stormMonitor) return;
    let cancelled = false;
    (async () => {
      const [h, d] = await Promise.all([
        translateToBengali(stormMonitor.headline),
        translateToBengali(stormMonitor.detail),
      ]);
      if (!cancelled) setMonitorTextBn({ headline: h, detail: d });
    })();
    return () => {
      cancelled = true;
    };
  }, [lang, stormMonitor]);

  async function handleCheckBulletin(e: React.FormEvent) {
    e.preventDefault();
    if (!headline.trim()) return;
    setChecking(true);
    try {
      const res = await analyzeStormHeadlineApi(headline, '');
      setCustomResult(res.weatherAnalysis);
      if (lang === 'bn') {
        setCustomSummaryBn(await translateToBengali(res.weatherAnalysis.summary));
      } else {
        setCustomSummaryBn(null);
      }
    } finally {
      setChecking(false);
    }
  }

  const effectiveLevel = stormMonitor?.level ?? summary.overallThreat;

  const levelBadge = {
    CYCLONE: { color: 'text-rose-300', bg: 'bg-rose-500/20 border-rose-500/40', Icon: AlertTriangle },
    DEPRESSION: { color: 'text-orange-300', bg: 'bg-orange-500/20 border-orange-500/40', Icon: CloudLightning },
    LOW_PRESSURE: { color: 'text-amber-300', bg: 'bg-amber-500/20 border-amber-500/40', Icon: Gauge },
    SEVERE_STORM: { color: 'text-sky-300', bg: 'bg-sky-500/20 border-sky-500/40', Icon: CloudLightning },
    CALM: { color: 'text-emerald-300', bg: 'bg-emerald-500/15 border-emerald-500/30', Icon: ShieldCheck },
  }[effectiveLevel];

  const BadgeIcon = levelBadge.Icon;

  return (
    <section className="rounded-2xl border border-slate-800/80 bg-[#0B172A]/95 p-4 shadow-xl space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            {t.eyebrow}
          </span>
          <h2 className="text-sm font-bold text-white mt-0.5">{t.title}</h2>
        </div>
        <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold ${levelBadge.bg} ${levelBadge.color}`}>
          <BadgeIcon size={12} />
          {t.levels[effectiveLevel]}
        </span>
      </div>

      {/* Live Local Atmospheric & Low-Pressure Status */}
      {stormMonitor && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/85 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-white">
              {lang === 'bn' && monitorTextBn.headline ? monitorTextBn.headline : stormMonitor.headline}
            </span>
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed">
            {lang === 'bn' && monitorTextBn.detail ? monitorTextBn.detail : stormMonitor.detail}
          </p>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="rounded-lg bg-slate-950/75 border border-slate-800/80 px-2.5 py-1.5">
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <Gauge size={11} className="text-sky-400" /> {t.minPressure}
              </div>
              <div className="font-mono-num text-xs font-bold text-white mt-0.5">
                {stormMonitor.minPressure24h} hPa{' '}
                <span className="text-[10px] font-normal text-cyan-300">
                  ({t.pressureTrend[stormMonitor.pressureTrend]})
                </span>
              </div>
            </div>

            <div className="rounded-lg bg-slate-950/75 border border-slate-800/80 px-2.5 py-1.5">
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <Wind size={11} className="text-teal-400" /> {t.maxGusts}
              </div>
              <div className="font-mono-num text-xs font-bold text-white mt-0.5">
                {stormMonitor.maxGust24h} km/h
              </div>
            </div>

            <div className="rounded-lg bg-slate-950/75 border border-slate-800/80 px-2.5 py-1.5">
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <Activity size={11} className="text-amber-400" /> {t.stormEnergy}
              </div>
              <div className="font-mono-num text-xs font-bold text-white mt-0.5">
                {stormMonitor.maxCape24h} J/kg
              </div>
            </div>

            {typeof stormMonitor.bayOfBengalPressureHpa === 'number' && (
              <div className="rounded-lg bg-slate-950/75 border border-slate-800/80 px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Waves size={11} className="text-indigo-400" /> {t.bobPressure}
                </div>
                <div className="font-mono-num text-xs font-bold text-white mt-0.5">
                  {stormMonitor.bayOfBengalPressureHpa} hPa
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Met Dept Bulletin Counts */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-2 text-center">
          <div className="font-mono-num text-lg font-bold text-white">{summary.cycloneCount}</div>
          <div className="text-[10px] text-rose-300 leading-tight">{t.cycloneBulletins}</div>
        </div>
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-2 text-center">
          <div className="font-mono-num text-lg font-bold text-white">{summary.lowPressureCount}</div>
          <div className="text-[10px] text-amber-300 leading-tight">{t.lowPressureBulletins}</div>
        </div>
        <div className="rounded-xl border border-sky-500/20 bg-sky-500/10 p-2 text-center">
          <div className="font-mono-num text-lg font-bold text-white">{summary.rainStormCount}</div>
          <div className="text-[10px] text-sky-300 leading-tight">{t.rainStormBulletins}</div>
        </div>
      </div>

      {/* Interactive Met Bulletin Checker */}
      <div className="pt-2 border-t border-slate-800/80">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 mb-1.5">
          <Sparkles size={12} className="text-sky-400" />
          <span>{t.testTitle}</span>
        </div>
        <form onSubmit={handleCheckBulletin} className="flex gap-1.5">
          <input
            type="text"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder={t.testPlaceholder}
            className="flex-1 rounded-lg border border-slate-700/90 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={checking}
            className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition cursor-pointer shrink-0"
          >
            {checking ? '...' : t.analyze}
          </button>
        </form>

        {customResult && (
          <div className="mt-2 rounded-xl border border-slate-700/80 bg-slate-900/90 p-2.5 text-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sky-300">
                {t.levels[customResult.threatLevel]} ({customResult.confidence}%)
              </span>
              <span className="text-[10px] uppercase text-slate-400">{customResult.severity}</span>
            </div>
            <p className="text-[11px] text-slate-300">
              {lang === 'bn' && customSummaryBn ? customSummaryBn : customResult.summary}
            </p>
            {customResult.affectedRegions.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {customResult.affectedRegions.map((r) => (
                  <span key={r} className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-cyan-300">
                    {r}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <p className="text-[10px] leading-snug text-slate-500">{t.disclaimer}</p>
    </section>
  );
};
