import React from 'react';
import { UI_TEXT, type AppLang } from '../utils/i18n';

interface LogoProps {
  size?: number;
  showWordmark?: boolean;
  lang?: AppLang;
}

export const Logo: React.FC<LogoProps> = ({ size = 38, showWordmark = true, lang = 'en' }) => {
  const t = UI_TEXT[lang];
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 512 512"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-[0_4px_14px_rgba(34,211,238,0.28)]"
        aria-label="PulseWire Logo"
      >
        <defs>
          <linearGradient id="pwBg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0B1221" />
            <stop offset="55%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#091E2C" />
          </linearGradient>
          <linearGradient id="pwPulse" x1="88" y1="320" x2="424" y2="156" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="50%" stopColor="#22D3EE" />
            <stop offset="100%" stopColor="#10B981" />
          </linearGradient>
        </defs>
        <rect x="16" y="16" width="480" height="480" rx="112" fill="url(#pwBg)" stroke="#1E293B" strokeWidth="10" />
        <circle cx="256" cy="256" r="154" stroke="#38BDF8" strokeOpacity="0.28" strokeWidth="7" />
        <ellipse cx="256" cy="256" rx="76" ry="154" stroke="#38BDF8" strokeOpacity="0.18" strokeWidth="5" />
        <line x1="102" y1="256" x2="410" y2="256" stroke="#38BDF8" strokeOpacity="0.18" strokeWidth="5" />
        <path
          d="M84 282H154L194 214L236 338L286 172L330 264L394 188"
          stroke="url(#pwPulse)"
          strokeWidth="26"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M348 184H402V238"
          stroke="#10B981"
          strokeWidth="26"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="404" cy="116" r="24" fill="#F43F5E" />
        <circle cx="404" cy="116" r="38" stroke="#F43F5E" strokeOpacity="0.38" strokeWidth="7" />
      </svg>

      {showWordmark && (
        <div className="flex flex-col leading-none">
          <div className="flex items-center gap-1.5">
            <span className="font-display text-xl font-bold tracking-tight text-white dark:text-white light:text-slate-900">
              Pulse<span className="text-cyan-400">Wire</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-rose-400 border border-rose-500/25">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" />
              {t.live}
            </span>
          </div>
          <span className="text-[11px] font-medium text-slate-400 tracking-wide mt-0.5">
            {t.tagline}
          </span>
        </div>
      )}
    </div>
  );
};
