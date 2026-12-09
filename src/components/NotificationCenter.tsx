import React from 'react';
import { Bell, BellRing, CheckCircle2, ExternalLink, Sparkles, X } from 'lucide-react';
import type { NewsItem } from '../../shared/types';

export interface AlertLogItem {
  id: string;
  title: string;
  source: string;
  direction?: string;
  url?: string;
  receivedAt: string;
}

interface NotificationCenterProps {
  open: boolean;
  onClose: () => void;
  permission: NotificationPermission | 'unsupported';
  onRequestPermission: () => void;
  onSendTestAlert: () => void;
  alerts: AlertLogItem[];
  prefs: {
    breaking: boolean;
    marketMovers: boolean;
    weatherWarnings: boolean;
  };
  onTogglePref: (key: 'breaking' | 'marketMovers' | 'weatherWarnings') => void;
  onClearAlerts: () => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  open,
  onClose,
  permission,
  onRequestPermission,
  onSendTestAlert,
  alerts,
  prefs,
  onTogglePref,
  onClearAlerts,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-md bg-[#0B1221] border-l border-slate-800 h-full flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <BellRing size={18} className="text-cyan-400" />
            <h2 className="font-display text-base font-bold text-white">Real-Time News Alerts</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
            aria-label="Close notifications"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto flex-1">
          {/* Push Permission Card */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Device Push Notifications</span>
              <span
                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                  permission === 'granted'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : permission === 'denied'
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {permission}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Get instant desktop & mobile notifications whenever breaking world news, stock-moving events, or local severe weather alerts arrive.
            </p>
            <div className="flex flex-wrap gap-2">
              {permission !== 'granted' && permission !== 'unsupported' && (
                <button
                  onClick={onRequestPermission}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition cursor-pointer"
                >
                  <Bell size={13} /> Enable Notifications
                </button>
              )}
              <button
                onClick={onSendTestAlert}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/60 hover:text-cyan-300 transition cursor-pointer"
              >
                <Sparkles size={13} /> Send Test Alert
              </button>
            </div>
          </div>

          {/* Alert Filters */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Notify Me For</p>
            {[
              { key: 'breaking' as const, label: 'Global & Local Breaking News' },
              { key: 'marketMovers' as const, label: 'Stock Market Movers (UP / DOWN)' },
              { key: 'weatherWarnings' as const, label: 'Official Local Weather Warnings' },
            ].map((opt) => (
              <label key={opt.key} className="flex items-center justify-between py-1 cursor-pointer">
                <span className="text-xs text-slate-200">{opt.label}</span>
                <input
                  type="checkbox"
                  checked={prefs[opt.key]}
                  onChange={() => onTogglePref(opt.key)}
                  className="h-4 w-4 accent-cyan-400 rounded cursor-pointer"
                />
              </label>
            ))}
          </div>

          {/* Alert History */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Recent Alert Log ({alerts.length})
              </span>
              {alerts.length > 0 && (
                <button onClick={onClearAlerts} className="text-[11px] text-slate-400 hover:text-white cursor-pointer">
                  Clear all
                </button>
              )}
            </div>

            {alerts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 py-8 text-center text-xs text-slate-500">
                <CheckCircle2 size={20} className="mx-auto mb-2 text-slate-600" />
                Live stream connected. New breaking alerts will appear here.
              </div>
            ) : (
              <div className="space-y-2">
                {alerts.map((a) => (
                  <div key={a.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span className="font-semibold text-cyan-400">{a.source}</span>
                      <span>{new Date(a.receivedAt).toLocaleTimeString()}</span>
                    </div>
                    <p className="font-medium text-white leading-snug">{a.title}</p>
                    <div className="flex items-center justify-between pt-0.5">
                      {a.direction && a.direction !== 'NEUTRAL' ? (
                        <span
                          className={`text-[10px] font-bold ${
                            a.direction === 'UP'
                              ? 'text-emerald-400'
                              : a.direction === 'DOWN'
                                ? 'text-rose-400'
                                : 'text-amber-400'
                          }`}
                        >
                          Market Impact: {a.direction}
                        </span>
                      ) : (
                        <span />
                      )}
                      {a.url && (
                        <a
                          href={a.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:underline"
                        >
                          Open <ExternalLink size={10} />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export function triggerSystemNotification(item: Pick<NewsItem, 'title' | 'source' | 'url' | 'marketImpact'>) {
  const impactTag = item.marketImpact.hasMarketImpact ? ` [Stock ${item.marketImpact.direction}]` : '';
  const body = `${item.source}${impactTag}: ${item.title}`;

  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.ready
      .then((reg) =>
        reg.showNotification('PulseWire Breaking Alert', {
          body,
          icon: './icons/icon-192.png',
          badge: './icons/icon-64.png',
          data: { url: item.url },
        })
      )
      .catch(() => {
        new Notification('PulseWire Breaking Alert', { body, icon: './icons/icon-192.png' });
      });
  } else {
    new Notification('PulseWire Breaking Alert', { body, icon: './icons/icon-192.png' });
  }
}
