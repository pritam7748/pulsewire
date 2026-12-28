import type { WeatherNewsItem } from '../../shared/types';

const CACHE_KEY = 'pulsewire_weather_bn_v1';

const memCache = new Map<string, string>();
const inFlight = new Map<string, Promise<string>>();

try {
  const raw = localStorage.getItem(CACHE_KEY);
  if (raw) {
    const parsed = JSON.parse(raw) as Record<string, string>;
    for (const [k, v] of Object.entries(parsed)) {
      memCache.set(k, v);
    }
  }
} catch {
  // ignore
}

function persistCache() {
  try {
    const entries = Array.from(memCache.entries()).slice(-400);
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore
  }
}

export async function translateToBengali(text: string): Promise<string> {
  const clean = text.trim();
  if (!clean) return text;
  if (/[\u0980-\u09FF]/.test(clean)) return clean;

  const cached = memCache.get(clean);
  if (cached) return cached;

  const existing = inFlight.get(clean);
  if (existing) return existing;

  const task = (async () => {
    const clipped = clean.slice(0, 480);

    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clipped, target: 'bn' }),
        signal: AbortSignal.timeout(7000),
      });
      if (res.ok) {
        const data = (await res.json()) as { translatedText?: string };
        if (data.translatedText) {
          memCache.set(clean, data.translatedText);
          persistCache();
          return data.translatedText;
        }
      }
    } catch {
      // Fallback
    }

    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clipped)}&langpair=en|bn`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        const json = (await res.json()) as {
          responseData?: { translatedText?: string };
        };
        const translated = json.responseData?.translatedText?.trim();
        if (translated && !/MYMEMORY WARNING/i.test(translated)) {
          memCache.set(clean, translated);
          persistCache();
          return translated;
        }
      }
    } catch {
      // ignore
    }

    return clean;
  })();

  inFlight.set(clean, task);
  try {
    return await task;
  } finally {
    inFlight.delete(clean);
  }
}

export interface TranslatedNewsFields {
  title: string;
  summary: string;
  analysisSummary?: string;
}

export async function translateWeatherNewsProgressive(
  items: WeatherNewsItem[],
  onBatch: (updates: Record<string, TranslatedNewsFields>) => void,
  shouldCancel: () => boolean
) {
  const BATCH_SIZE = 4;
  const targets = items.slice(0, 30);

  for (let i = 0; i < targets.length; i += BATCH_SIZE) {
    if (shouldCancel()) return;
    const chunk = targets.slice(i, i + BATCH_SIZE);
    const updates: Record<string, TranslatedNewsFields> = {};

    await Promise.all(
      chunk.map(async (item) => {
        const [titleBn, summaryBn, analysisBn] = await Promise.all([
          translateToBengali(item.title),
          translateToBengali(item.summary),
          translateToBengali(item.weatherAnalysis.summary),
        ]);
        updates[item.id] = {
          title: titleBn,
          summary: summaryBn,
          analysisSummary: analysisBn,
        };
      })
    );

    if (shouldCancel()) return;
    onBatch(updates);
  }
}
