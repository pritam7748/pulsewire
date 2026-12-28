package com.pulsewire.news;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;
import java.util.concurrent.Executors;

public class WeatherMonitorReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (!WeatherBackgroundScheduler.ACTION_CHECK_WEATHER.equals(intent.getAction())) return;

        final Context appContext = context.getApplicationContext();
        final boolean isTest = intent.getBooleanExtra(WeatherBackgroundScheduler.EXTRA_IS_TEST, false);

        PowerManager pm = (PowerManager) appContext.getSystemService(Context.POWER_SERVICE);
        final PowerManager.WakeLock wakeLock = pm != null
            ? pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "PulseWeather:MonitorWakeLock")
            : null;
        if (wakeLock != null) {
            wakeLock.setReferenceCounted(false);
            wakeLock.acquire(25_000L);
        }

        if (!isTest && WeatherBackgroundScheduler.prefs(appContext).getBoolean(WeatherBackgroundScheduler.KEY_ENABLED, true)) {
            WeatherBackgroundScheduler.scheduleNextCheck(appContext, WeatherBackgroundScheduler.CHECK_INTERVAL_MS);
        }

        final PendingResult pendingResult = goAsync();
        Executors.newSingleThreadExecutor().execute(() -> {
            try {
                WeatherBackgroundScheduler.runWeatherAndNewsCheck(appContext, isTest);
            } finally {
                if (wakeLock != null && wakeLock.isHeld()) {
                    try {
                        wakeLock.release();
                    } catch (Exception ignored) {}
                }
                pendingResult.finish();
            }
        });
    }
}
