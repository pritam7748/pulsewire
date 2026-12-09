import React, { useState } from 'react';
import { Activity, ArrowDownRight, ArrowUpRight, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import type { MarketDirection, MarketImpact } from '../../shared/types';
import { analyzeHeadlineApi } from '../services/api';

interface MarketPulsePanelProps {
  summary: {
    overallBias: MarketDirection;
    upCount: number;
    downCount: number;
    volatileCount: number;
    topMoverTitle?: string;
  };
}

export const MarketPulsePanel: React.FC<MarketPulsePanelProps> = ({ summary }) => {
  const [headline, setHeadline] = useState('');
  const [testing, setTesting] = useState(false);
  const [customResult, setCustomResult] = useState<MarketImpact | null>(null);

  async function handleTestHeadline(e: React.FormEvent) {
    e.preventDefault();
    if (!headline.trim()) return;
    setTesting(true);
    try {
      const res = await analyzeHeadlineApi(headline, '');
      setCustomResult(res.marketImpact);
    } finally {
      setTesting(false);
    }
  }

  const biasConfig = {
    UP: { label: 'BULLISH TILT (UP)', color: 'text-emerald-400', bg: 'bg-emerald-500/15 border-emerald-500/30', Icon: TrendingUp },
    DOWN: { label: 'BEARISH TILT (DOWN)', color: 'text-rose-400', bg: 'bg-rose-500/15 border-rose-500/30', Icon: TrendingDown },
    VOLATILE: { label: 'HIGH VOLATILITY', color: 'text-amber-400', bg: 'bg-amber-500/15 border-amber-500/30', Icon: Activity },
    NEUTRAL: { label: 'NEUTRAL / CALM', color: 'text-slate-300', bg: 'bg-slate-800/80 border-slate-700', Icon: Activity },
  }[summary.overallBias];

  const BiasIcon = biasConfig.Icon;

  return (
    <section className="rounded-2xl border border-slate-800/80 bg-[#0F172A]/90 p-4 shadow-xl space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
            Market Impact Engine
          </span>
          <h2 className="text-sm font-bold text-white mt-0.5">Live News Sentiment</h2>
        </div>
        <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold ${biasConfig.bg} ${biasConfig.color}`}>
          <BiasIcon size={13} />
          {biasConfig.label}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-2.5 text-center">
          <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-emerald-400">
            <ArrowUpRight size={14} /> UP
          </div>
          <div className="font-mono-num text-lg font-bold text-white mt-0.5">{summary.upCount}</div>
          <div className="text-[10px] text-emerald-300/75">Bullish stories</div>
        </div>

        <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-2.5 text-center">
          <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-rose-400">
            <ArrowDownRight size={14} /> DOWN
          </div>
          <div className="font-mono-num text-lg font-bold text-white mt-0.5">{summary.downCount}</div>
          <div className="text-[10px] text-rose-300/75">Bearish stories</div>
        </div>

        <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-2.5 text-center">
          <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-amber-400">
            <Activity size={13} /> MIXED
          </div>
          <div className="font-mono-num text-lg font-bold text-white mt-0.5">{summary.volatileCount}</div>
          <div className="text-[10px] text-amber-300/75">Volatile</div>
        </div>
      </div>

      {/* Interactive Headline Simulator */}
      <div className="pt-2 border-t border-slate-800/80">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 mb-1.5">
          <Sparkles size={12} className="text-cyan-400" />
          <span>Test Any Breaking Headline</span>
        </div>
        <form onSubmit={handleTestHeadline} className="flex gap-1.5">
          <input
            type="text"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="e.g. RBI cuts repo rate by 25 bps..."
            className="flex-1 rounded-lg border border-slate-700/90 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={testing}
            className="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition cursor-pointer shrink-0"
          >
            {testing ? '...' : 'Predict'}
          </button>
        </form>

        {customResult && (
          <div className="mt-2 rounded-xl border border-slate-700/80 bg-slate-900/90 p-2.5 text-xs space-y-1">
            <div className="flex items-center justify-between">
              <span
                className={`font-bold ${
                  customResult.direction === 'UP'
                    ? 'text-emerald-400'
                    : customResult.direction === 'DOWN'
                      ? 'text-rose-400'
                      : 'text-amber-400'
                }`}
              >
                Signal: STOCK {customResult.direction} ({customResult.confidence}% confidence)
              </span>
              <span className="text-[10px] uppercase text-slate-400">{customResult.magnitude}</span>
            </div>
            <p className="text-[11px] text-slate-300">{customResult.summary}</p>
            {customResult.affectedAssets.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {customResult.affectedAssets.map((a) => (
                  <span key={a} className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-cyan-300">
                    {a}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <p className="text-[10px] leading-snug text-slate-500">
        Market signals use automated NLP keyword & macro catalyst scoring for informational guidance only — not financial advice.
      </p>
    </section>
  );
};
