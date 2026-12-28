import { registerPlugin } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { WeatherNewsItem } from '../../shared/types';

interface WeatherBackgroundPlugin {
  syncConfig(options: {
    lat: number;
    lon: number;
    city: string;
    region: string;
    country: string;
    lang: string;
    enabled: boolean;
    guardService: boolean;
  }): Promise<{ ok: boolean }>;
  scheduleTestBackgroundAlert(options?: { delaySeconds?: number }): Promise<{ scheduled: boolean; delaySeconds: number }>;
  requestIgnoreBatteryOptimization(): Promise<{ ignoringBatteryOptimizations: boolean }>;
  getStatus(): Promise<{
    enabled: boolean;
    guardService: boolean;
    ignoringBatteryOptimizations: boolean;
    lastCheckMs: number;
    lastResult: string;
  }>;
}

const WeatherBackground = registerPlugin<WeatherBackgroundPlugin>('WeatherBackground');

export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

export async function syncBackgroundWeatherConfig(opts: {
  lat: number;
  lon: number;
  city: string;
  region: string;
  country: string;
  lang: string;
  enabled: boolean;
  guardService: boolean;
}) {
  if (!isCapacitorNative()) return;
  try {
    await WeatherBackground.syncConfig(opts);
  } catch {
    // ignore if plugin unavailable
  }
}

export async function scheduleTestBackgroundClosedAlert(delaySeconds = 6): Promise<boolean> {
  if (!isCapacitorNative()) return false;
  try {
    await WeatherBackground.scheduleTestBackgroundAlert({ delaySeconds });
    return true;
  } catch {
    return false;
  }
}

export async function requestIgnoreBatteryOptimization(): Promise<boolean> {
  if (!isCapacitorNative()) return true;
  try {
    const res = await WeatherBackground.requestIgnoreBatteryOptimization();
    return res.ignoringBatteryOptimizations;
  } catch {
    return false;
  }
}

export async function getBackgroundMonitorStatus() {
  if (!isCapacitorNative()) return null;
  try {
    return await WeatherBackground.getStatus();
  } catch {
    return null;
  }
}

export async function getPhoneLocation(): Promise<{ latitude: number; longitude: number } | null> {
  if (isCapacitorNative()) {
    try {
      const perm = await Geolocation.checkPermissions();
      if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
        const req = await Geolocation.requestPermissions();
        if (req.location !== 'granted' && req.coarseLocation !== 'granted') {
          return null;
        }
      }
      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 10000,
      });
      return {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      };
    } catch {
      return null;
    }
  }

  if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: false, timeout: 9000 }
      );
    });
  }

  return null;
}

export async function checkAppNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (isCapacitorNative()) {
    try {
      const res = await LocalNotifications.checkPermissions();
      return res.display === 'granted' ? 'granted' : res.display === 'denied' ? 'denied' : 'default';
    } catch {
      return 'default';
    }
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    return Notification.permission;
  }
  return 'unsupported';
}

export async function requestAppNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (isCapacitorNative()) {
    try {
      const res = await LocalNotifications.requestPermissions();
      return res.display === 'granted' ? 'granted' : 'denied';
    } catch {
      return 'denied';
    }
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    return await Notification.requestPermission();
  }
  return 'unsupported';
}

export async function sendNativeOrWebNotification(
  item: Pick<WeatherNewsItem, 'title' | 'source' | 'url' | 'weatherAnalysis'>
) {
  const threatTag =
    item.weatherAnalysis.threatLevel !== 'CALM'
      ? ` [${item.weatherAnalysis.threatLevel.replace('_', ' ')}]`
      : '';
  const title = `PulseWeather • ${item.source}${threatTag}`;
  const body = item.title;

  if (isCapacitorNative()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') {
        const req = await LocalNotifications.requestPermissions();
        if (req.display !== 'granted') return;
      }
      await LocalNotifications.schedule({
        notifications: [
          {
            id: Math.floor(Date.now() % 2147483000),
            title,
            body,
            schedule: { at: new Date(Date.now() + 250) },
            extra: { url: item.url },
          },
        ],
      });
    } catch {
      // ignore
    }
    return;
  }

  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.ready
      .then((reg) =>
        reg.showNotification(title, {
          body,
          icon: './icons/icon-192.png',
          badge: './icons/icon-64.png',
          data: { url: item.url },
        })
      )
      .catch(() => {
        new Notification(title, { body, icon: './icons/icon-192.png' });
      });
  } else {
    new Notification(title, { body, icon: './icons/icon-192.png' });
  }
}
