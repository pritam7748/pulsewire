import React, { useState } from 'react';
import { Cloud, CloudRain, Compass, Gauge, MapPin, Radar, Wind } from 'lucide-react';
import { UI_TEXT, type AppLang } from '../utils/i18n';

interface WeatherRadarMapProps {
  latitude: number;
  longitude: number;
  locationName: string;
  lang?: AppLang;
}

type RadarOverlay = 'wind' | 'rain' | 'pressure' | 'clouds';

export const WeatherRadarMap: React.FC<WeatherRadarMapProps> = ({
  latitude,
  longitude,
  locationName,
  lang = 'en',
}) => {
  const [overlay, setOverlay] = useState<RadarOverlay>('wind');
  const [focusMode, setFocusMode] = useState<'local' | 'bob'>('local');

  const t = UI_TEXT[lang].radar;

  const targetLat = focusMode === 'bob' ? 16.5 : latitude;
  const targetLon = focusMode === 'bob' ? 88.5 : longitude;
  const zoom = focusMode === 'bob' ? 5 : 7;

  const embedUrl =
    `https://embed.windy.com/embed2.html?lat=${targetLat.toFixed(3)}&lon=${targetLon.toFixed(3)}` +
    `&detailLat=${targetLat.toFixed(3)}&detailLon=${targetLon.toFixed(3)}` +
    `&width=650&height=420&zoom=${zoom}&level=surface&overlay=${overlay}&product=ecmwf` +
    `&menu=&message=true&marker=true&calendar=now&pressure=true&type=map&location=coordinates` +
    `&detail=&metricWind=km%2Fh&metricTemp=%C2%B0C&radarRange=-1`;

  const layerButtons: Array<{ id: RadarOverlay; label: string; icon: React.ReactNode }> = [
    { id: 'wind', label: t.layers.wind, icon: <Wind size={12} /> },
    { id: 'rain', label: t.layers.rain, icon: <CloudRain size={12} /> },
    { id: 'pressure', label: t.layers.pressure, icon: <Gauge size={12} /> },
    { id: 'clouds', label: t.layers.clouds, icon: <Cloud size={12} /> },
  ];

  return (
    <section className="rounded-2xl border border-slate-800/80 bg-[#0B172A]/95 p-4 shadow-xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            <Radar size={13} />
            <span>{t.eyebrow}</span>
          </div>
          <h2 className="font-display text-sm sm:text-base font-bold text-white mt-0.5">{t.title}</h2>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setFocusMode('local')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
              focusMode === 'local'
                ? 'bg-sky-500 text-slate-950'
                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            <MapPin size={11} />
            {locationName || t.localView}
          </button>
          <button
            onClick={() => setFocusMode('bob')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
              focusMode === 'bob'
                ? 'bg-amber-400 text-slate-950'
                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            <Compass size={11} />
            {t.bobView}
          </button>
        </div>
      </div>

      {/* Overlay switches */}
      <div className="flex flex-wrap gap-1.5">
        {layerButtons.map((btn) => (
          <button
            key={btn.id}
            onClick={() => setOverlay(btn.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
              overlay === btn.id
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50'
                : 'border border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
            }`}
          >
            {btn.icon}
            {btn.label}
          </button>
        ))}
      </div>

      {/* Live Windy Map */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950 h-64 sm:h-72">
        <iframe
          title="Live Weather & Cyclone Radar Map"
          src={embedUrl}
          className="h-full w-full border-0"
          loading="lazy"
        />
      </div>
    </section>
  );
};
