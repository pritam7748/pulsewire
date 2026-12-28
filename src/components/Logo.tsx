import React from 'react';
import { UI_TEXT, type AppLang } from '../utils/i18n';

interface LogoProps {
  size?: number;
  showWordmark?: boolean;
  lang?: AppLang;
}

export const Logo: React.FC<LogoProps> = ({ size = 40, showWordmark = true, lang = 'en' }) => {
  const t = UI_TEXT[lang];
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 512 512"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-[0_4px_14px_rgba(56,189,248,0.28)]"
        aria-label="PulseWire Weather Logo"
      >
        <defs>
          <linearGradient id="pwSkyBg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#071324" />
            <stop offset="55%" stopColor="#0B2239" />
            <stop offset="100%" stopColor="#062938" />
          </linearGradient>
          <linearGradient id="pwCloud" x1="120" y1="160" x2="390" y2="310" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
          <linearGradient id="pwBolt" x1="220" y1="140" x2="310" y2="390" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
        <rect x="16" y="16" width="480" height="480" rx="112" fill="url(#pwSkyBg)" stroke="#1E3A5F" strokeWidth="10" />
        <circle cx="256" cy="256" r="176" stroke="#38BDF8" strokeOpacity="0.4" strokeWidth="6" strokeDasharray="18 14" />
        <circle cx="256" cy="256" r="126" stroke="#38BDF8" strokeOpacity="0.22" strokeWidth="4" />
        <path
          d="M174 294H342C374 294 398 269 398 238C398 209 376 185 347 182C336 144 301 116 259 116C212 116 173 151 167 197C138 202 116 227 116 257C116 278 142 294 174 294Z"
          fill="url(#pwCloud)"
        />
        <path d="M276 244L232 320H272L244 396L318 302H276L298 244H276Z" fill="url(#pwBolt)" />
        <path d="M168 332C168 332 152 356 152 368C152 377 159 384 168 384C177 384 184 377 184 368C184 356 168 332 168 332Z" fill="#38BDF8" />
        <path d="M350 326C350 326 336 348 336 358C336 366 342 372 350 372C358 372 364 366 364 358C364 348 350 326 350 326Z" fill="#22D3EE" />
        <circle cx="404" cy="116" r="22" fill="#F43F5E" />
        <circle cx="404" cy="116" r="36" stroke="#F43F5E" strokeOpacity="0.38" strokeWidth="7" />
      </svg>

      {showWordmark && (
        <div className="flex flex-col leading-none">
          <div className="flex items-center gap-1.5">
            <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-white">
              Pulse<span className="text-sky-400">Weather</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-rose-400 border border-rose-500/25">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" />
              {t.live}
            </span>
          </div>
          <span className="text-[11px] font-medium text-slate-400 tracking-wide mt-0.5">
            {t.brandSub}
          </span>
        </div>
      )}
    </div>
  );
};
