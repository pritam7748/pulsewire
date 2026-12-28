package com.pulsewire.news;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import androidx.core.app.NotificationCompat;
import java.util.concurrent.Executors;

public class WeatherGuardService extends Service {
    private static final int GUARD_NOTIF_ID = 4409;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable periodicTask = new Runnable() {
        @Override
        public void run() {
            Executors.newSingleThreadExecutor().execute(() ->
                WeatherBackgroundScheduler.runWeatherAndNewsCheck(getApplicationContext(), false)
            );
            handler.postDelayed(this, WeatherBackgroundScheduler.CHECK_INTERVAL_MS);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        WeatherBackgroundScheduler.ensureNotificationChannels(this);

        Intent openIntent = new Intent(this, MainActivity.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getActivity(this, GUARD_NOTIF_ID, openIntent, flags);

        String city = WeatherBackgroundScheduler.prefs(this).getString(WeatherBackgroundScheduler.KEY_CITY, "Local");
        String lang = WeatherBackgroundScheduler.prefs(this).getString(WeatherBackgroundScheduler.KEY_LANG, "en");
        String title = "bn".equals(lang) ? "PulseWeather ব্যাকগ্রাউন্ড প্রহরী চালু" : "PulseWeather Storm Guard Active";
        String body = "bn".equals(lang)
            ? city + " অঞ্চলের ঝড়, নিম্নচাপ ও আবহাওয়ার খবর নজরে রাখা হচ্ছে।"
            : "Monitoring " + city + " for storms, low pressure & Met Dept alerts.";

        Notification notif = new NotificationCompat.Builder(this, WeatherBackgroundScheduler.CHANNEL_GUARD)
            .setSmallIcon(R.drawable.ic_weather_notify)
            .setContentTitle(title)
            .setContentText(body)
            .setOngoing(true)
            .setSilent(true)
            .setContentIntent(pi)
            .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(GUARD_NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(GUARD_NOTIF_ID, notif);
        }

        handler.postDelayed(periodicTask, WeatherBackgroundScheduler.CHECK_INTERVAL_MS);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(periodicTask);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
