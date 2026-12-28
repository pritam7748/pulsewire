import React, { useEffect, useState } from 'react';
import { BatteryCharging, Bell, BellRing, CheckCircle2, ShieldCheck, Sparkles, Timer, X } from 'lucide-react';
import type { StormThreatLevel, WeatherNewsItem } from '../../shared/types';
import { UI_TEXT, type AppLang } from '../utils/i18n';
import {
  getBackgroundMonitorStatus,
  isCapacitorNative,
  requestIgnoreBatteryOptimization,
  scheduleTestBackgroundClosedAlert,
  sendNativeOrWebNotification,
} from '../utils/nativeBridge';

export interface AlertLogItem {
  id: string;
  title: string;
  source: string;
  threatLevel?: StormThreatLevel;
  item?: WeatherNewsItem;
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
    cycloneAndLowPressure: boolean;
    stormsAndRain: boolean;
    localPressureAlerts: boolean;
    guardService: boolean;
  };
  onTogglePref: (key: 'cycloneAndLowPressure' | 'stormsAndRain' | 'localPressureAlerts' | 'guardService') => void;
  onClearAlerts: () => void;
  onOpenAlertItem?: (item: WeatherNewsItem) => void;
  lang?: AppLang;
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
  onOpenAlertItem,
  lang = 'en',
}) => {
  const [batteryOk, setBatteryOk] = useState(true);
  const [closedTestMsg, setClosedTestMsg] = useState(false);

  const isNative = isCapacitorNative();

  useEffect(() => {
    if (!open || !isNative) return;
    getBackgroundMonitorStatus().then((st) => {
      if (st) setBatteryOk(st.ignoringBatteryOptimizations);
    });
  }, [open, isNative]);

  if (!open) return null;
  const t = UI_TEXT[lang].notifications;

  const handleClosedAppTest = async () => {
    const ok = await scheduleTestBackgroundClosedAlert(6);
    if (ok) {
      setClosedTestMsg(true);
      setTimeout(() => setClosedTestMsg(false), 8000);
    } else {
      onSendTestAlert();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-md bg-[#071324] border-l border-slate-800 h-full flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <BellRing size={18} className="text-sky-400" />
            <h2 className="font-display text-base font-bold text-white">{t.title}</h2>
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
          <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">{t.pushLabel}</span>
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
            <p className="text-[11px] text-slate-400 leading-relaxed">{t.pushDesc}</p>
            <div className="flex flex-wrap gap-2">
              {permission !== 'granted' && permission !== 'unsupported' && (
                <button
                  onClick={onRequestPermission}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition cursor-pointer"
                >
                  <Bell size={13} /> {t.enable}
                </button>
              )}
              <button
                onClick={onSendTestAlert}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500/60 hover:text-sky-300 transition cursor-pointer"
              >
                <Sparkles size={13} /> {t.test}
              </button>
              {isNative && (
                <button
                  onClick={handleClosedAppTest}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition cursor-pointer"
                >
                  <Timer size={13} /> {t.testClosed}
                </button>
              )}
            </div>
            {closedTestMsg && (
              <p className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1.5 text-[11px] text-emerald-300">
                {t.testClosedScheduled}
              </p>
            )}
          </div>

          {isNative && (
            <div className="rounded-xl border border-sky-500/25 bg-sky-950/25 p-3.5 space-y-2.5">
              <label className="flex items-start justify-between gap-2 cursor-pointer">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <ShieldCheck size={14} className="text-sky-400" />
                    <span>{t.bgGuardTitle}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{t.bgGuardDesc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.guardService}
                  onChange={() => onTogglePref('guardService')}
                  className="h-4 w-4 mt-0.5 accent-sky-400 rounded cursor-pointer shrink-0"
                />
              </label>

              {!batteryOk ? (
                <button
                  onClick={async () => {
                    const ok = await requestIgnoreBatteryOptimization();
                    setBatteryOk(ok);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                >
                  <BatteryCharging size={14} /> {t.batteryBtn}
                </button>
              ) : (
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-medium">
                  <BatteryCharging size={13} /> {t.batteryOk}
                </div>
              )}
            </div>
          )}

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{t.notifyFor}</p>
            {[
              { key: 'cycloneAndLowPressure' as const, label: t.prefCyclone },
              { key: 'stormsAndRain' as const, label: t.prefStorm },
              { key: 'localPressureAlerts' as const, label: t.prefLocal },
            ].map((opt) => (
              <label key={opt.key} className="flex items-center justify-between py-1 cursor-pointer">
                <span className="text-xs text-slate-200 pr-2">{opt.label}</span>
                <input
                  type="checkbox"
                  checked={prefs[opt.key]}
                  onChange={() => onTogglePref(opt.key)}
                  className="h-4 w-4 accent-sky-400 rounded cursor-pointer"
                />
              </label>
            ))}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {t.recentLog} ({alerts.length})
              </span>
              {alerts.length > 0 && (
                <button onClick={onClearAlerts} className="text-[11px] text-slate-400 hover:text-white cursor-pointer">
                  {t.clearAll}
                </button>
              )}
            </div>

            {alerts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 py-8 text-center text-xs text-slate-500">
                <CheckCircle2 size={20} className="mx-auto mb-2 text-slate-600" />
                {t.empty}
              </div>
            ) : (
              <div className="space-y-2">
                {alerts.map((a) => (
                  <div key={a.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span className="font-semibold text-sky-400">{a.source}</span>
                      <span>{new Date(a.receivedAt).toLocaleTimeString()}</span>
                    </div>
                    <p className="font-medium text-white leading-snug">{a.title}</p>
                    <div className="flex items-center justify-between pt-0.5">
                      {a.threatLevel && a.threatLevel !== 'CALM' ? (
                        <span className="text-[10px] font-bold text-amber-400">
                          {UI_TEXT[lang].threatSignal}: {UI_TEXT[lang].stormPanel.levels[a.threatLevel]}
                        </span>
                      ) : (
                        <span />
                      )}
                      {a.item && onOpenAlertItem && (
                        <button
                          onClick={() => {
                            onOpenAlertItem(a.item!);
                            onClose();
                          }}
                          className="text-[11px] font-semibold text-sky-300 hover:underline cursor-pointer"
                        >
                          {t.open}
                        </button>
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

export function triggerSystemNotification(item: Pick<WeatherNewsItem, 'title' | 'source' | 'url' | 'weatherAnalysis'>) {
  void sendNativeOrWebNotification(item);
}
