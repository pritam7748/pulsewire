package com.pulsewire.news;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class WeatherBackgroundScheduler {
    private static final String TAG = "PulseWeatherBg";

    public static final String PREFS_NAME = "pulsewire_bg_prefs";
    public static final String KEY_ENABLED = "bg_enabled";
    public static final String KEY_GUARD = "bg_guard_service";
    public static final String KEY_LAT = "loc_lat";
    public static final String KEY_LON = "loc_lon";
    public static final String KEY_CITY = "loc_city";
    public static final String KEY_REGION = "loc_region";
    public static final String KEY_COUNTRY = "loc_country";
    public static final String KEY_LANG = "app_lang";
    public static final String KEY_SEEN = "seen_alert_hashes";
    public static final String KEY_LAST_PRESSURE_NOTIFY = "last_pressure_notify_ms";
    public static final String KEY_LAST_CHECK = "last_check_ms";
    public static final String KEY_LAST_RESULT = "last_check_result";

    public static final String CHANNEL_ALERTS = "pulsewire_weather_alerts";
    public static final String CHANNEL_GUARD = "pulsewire_bg_guard";

    public static final String ACTION_CHECK_WEATHER = "com.pulsewire.news.ACTION_CHECK_WEATHER";
    public static final String EXTRA_IS_TEST = "is_test";

    private static final int ALARM_REQUEST_CODE = 4401;
    private static final int TEST_ALARM_REQUEST_CODE = 4402;
    public static final long CHECK_INTERVAL_MS = 15 * 60 * 1000L;
    private static final long MAX_NEWS_AGE_FOR_ALERT_MS = 6 * 60 * 60 * 1000L;

    private static final Pattern WEATHER_RE = Pattern.compile(
        "(\\b(weather|forecast|rain|rainfall|monsoon|storm|thunderstorm|lightning|cyclone|hurricane|typhoon|depression|low pressure|trough|wind|gust|hail|fog|heatwave|cold wave|flood|imd|met department|alipore)\\b|আবহাওয়া|বৃষ্টি|বজ্রবিদ্যুৎ|ঝড়|কালবৈশাখী|ঘূর্ণিঝড়|নিম্নচাপ|সুস্পষ্ট নিম্নচাপ|গভীর নিম্নচাপ|ঘূর্ণাবর্ত|দুর্যোগ|আবহাওয়া দপ্তর|বঙ্গোপসাগর)",
        Pattern.CASE_INSENSITIVE
    );

    private static final Pattern URGENT_RE = Pattern.compile(
        "(\\b(cyclone|deep depression|depression|low pressure|thunderstorm|heavy rain|red alert|orange alert|warning|kalbaisakhi|nor'wester|rain alert)\\b|ঘূর্ণিঝড়|গভীর নিম্নচাপ|নিম্নচাপ|কালবৈশাখী|ভারী বৃষ্টি|লাল সতর্কতা|কমলা সতর্কতা|সতর্কবার্তা|বজ্রবিদ্যুৎ)",
        Pattern.CASE_INSENSITIVE
    );

    private static class RssParsedItem {
        final String title;
        final long publishedMs;

        RssParsedItem(String title, long publishedMs) {
            this.title = title;
            this.publishedMs = publishedMs;
        }
    }

    public static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static void ensureNotificationChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (nm.getNotificationChannel(CHANNEL_ALERTS) == null) {
            Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            AudioAttributes audioAttrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            NotificationChannel alerts = new NotificationChannel(
                CHANNEL_ALERTS,
                "Weather, Storm & Cyclone Alerts",
                NotificationManager.IMPORTANCE_HIGH
            );
            alerts.setDescription("Urgent cyclone, low-pressure (nimnochap), storm, and Met Dept notifications");
            alerts.enableVibration(true);
            alerts.enableLights(true);
            alerts.setSound(soundUri, audioAttrs);
            nm.createNotificationChannel(alerts);
        }

        if (nm.getNotificationChannel(CHANNEL_GUARD) == null) {
            NotificationChannel guard = new NotificationChannel(
                CHANNEL_GUARD,
                "Background Weather Monitor",
                NotificationManager.IMPORTANCE_LOW
            );
            guard.setDescription("Optional persistent weather guard notification");
            guard.setShowBadge(false);
            nm.createNotificationChannel(guard);
        }
    }

    public static void saveConfig(
        Context ctx,
        double lat,
        double lon,
        String city,
        String region,
        String country,
        String lang,
        boolean enabled,
        boolean guardService
    ) {
        prefs(ctx).edit()
            .putFloat(KEY_LAT, (float) lat)
            .putFloat(KEY_LON, (float) lon)
            .putString(KEY_CITY, city != null ? city : "Kolkata")
            .putString(KEY_REGION, region != null ? region : "West Bengal")
            .putString(KEY_COUNTRY, country != null ? country : "India")
            .putString(KEY_LANG, lang != null ? lang : "en")
            .putBoolean(KEY_ENABLED, enabled)
            .putBoolean(KEY_GUARD, false)
            .apply();

        // Always stop any ongoing foreground notification so app does NOT appear "running in background"
        stopGuardService(ctx);

        if (enabled) {
            scheduleNextCheck(ctx, CHECK_INTERVAL_MS);
        } else {
            cancelScheduledChecks(ctx);
        }
    }

    public static void rescheduleFromPrefs(Context ctx) {
        SharedPreferences sp = prefs(ctx);
        stopGuardService(ctx);
        if (!sp.getBoolean(KEY_ENABLED, true)) return;
        scheduleNextCheck(ctx, 30_000L);
    }

    public static void scheduleNextCheck(Context ctx, long delayMs) {
        Context appCtx = ctx.getApplicationContext();
        AlarmManager am = (AlarmManager) appCtx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        Intent intent = new Intent(appCtx, WeatherMonitorReceiver.class);
        intent.setAction(ACTION_CHECK_WEATHER);
        intent.putExtra(EXTRA_IS_TEST, false);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getBroadcast(appCtx, ALARM_REQUEST_CODE, intent, flags);
        long triggerAt = SystemClock.elapsedRealtime() + delayMs;

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
            } else {
                am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
            }
        } catch (Exception e) {
            Log.e(TAG, "Alarm schedule failed: " + e.getMessage());
        }
    }

    public static void scheduleTestBackgroundAlert(Context ctx, long delayMs) {
        Context appCtx = ctx.getApplicationContext();
        ensureNotificationChannels(appCtx);
        AlarmManager am = (AlarmManager) appCtx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        Intent intent = new Intent(appCtx, WeatherMonitorReceiver.class);
        intent.setAction(ACTION_CHECK_WEATHER);
        intent.putExtra(EXTRA_IS_TEST, true);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getBroadcast(appCtx, TEST_ALARM_REQUEST_CODE, intent, flags);
        long triggerAt = SystemClock.elapsedRealtime() + delayMs;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && am.canScheduleExactAlarms()) {
            am.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
        } else {
            am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
        }
    }

    public static void cancelScheduledChecks(Context ctx) {
        Context appCtx = ctx.getApplicationContext();
        AlarmManager am = (AlarmManager) appCtx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent intent = new Intent(appCtx, WeatherMonitorReceiver.class);
        intent.setAction(ACTION_CHECK_WEATHER);
        int flags = PendingIntent.FLAG_NO_CREATE;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getBroadcast(appCtx, ALARM_REQUEST_CODE, intent, flags);
        if (pi != null) am.cancel(pi);
    }

    public static void startGuardService(Context ctx) {
        // Intentionally disabled so Android never shows an ongoing "running in background" banner
        stopGuardService(ctx);
    }

    public static void stopGuardService(Context ctx) {
        Context appCtx = ctx.getApplicationContext();
        try {
            appCtx.stopService(new Intent(appCtx, WeatherGuardService.class));
        } catch (Exception ignored) {}
    }

    public static void runWeatherAndNewsCheck(Context ctx, boolean isTest) {
        Context appCtx = ctx.getApplicationContext();
        ensureNotificationChannels(appCtx);
        SharedPreferences sp = prefs(appCtx);
        double lat = sp.getFloat(KEY_LAT, 22.5726f);
        double lon = sp.getFloat(KEY_LON, 88.3639f);
        String city = sp.getString(KEY_CITY, "Kolkata");
        String region = sp.getString(KEY_REGION, "West Bengal");
        String lang = sp.getString(KEY_LANG, "en");
        boolean isBn = "bn".equals(lang);

        if (isTest) {
            String title = isBn
                ? "PulseWeather লাইভ অ্যালার্ট (অ্যাপ বন্ধ অবস্থায়)"
                : "PulseWeather Silent Background Alert (App Closed)";
            String body = isBn
                ? city + " অঞ্চলের নতুন আবহাওয়া ও নিম্নচাপের আপডেট নজরে রাখা হচ্ছে।"
                : "Silent background weather & storm alerts are active for " + city + ", " + region + ".";
            postNotification(appCtx, 9001, title, body);
            return;
        }

        int alertsSent = 0;
        long nowMs = System.currentTimeMillis();

        try {
            // 1. Check live official pressure / storm conditions from Open-Meteo
            String wUrl = "https://api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lon +
                "&current=temperature_2m,precipitation,weather_code,pressure_msl,wind_gusts_10m";
            String wJsonStr = httpGet(wUrl);
            if (wJsonStr != null) {
                JSONObject root = new JSONObject(wJsonStr);
                JSONObject cur = root.optJSONObject("current");
                if (cur != null) {
                    double pressure = cur.optDouble("pressure_msl", 1013.0);
                    double gusts = cur.optDouble("wind_gusts_10m", 0.0);
                    double precip = cur.optDouble("precipitation", 0.0);
                    int code = cur.optInt("weather_code", 0);

                    String alertTitle = null;
                    String alertBody = null;

                    if (pressure <= 994.0 || gusts >= 75.0) {
                        alertTitle = isBn ? "ঘূর্ণিঝড় / প্রবল ঝড়ের সতর্কতা!" : "Cyclone / Severe Storm Alert!";
                        alertBody = isBn
                            ? city + ": বায়ুচাপ " + Math.round(pressure) + " hPa, দমকা হাওয়া " + Math.round(gusts) + " km/h।"
                            : city + ": Pressure " + Math.round(pressure) + " hPa with wind gusts " + Math.round(gusts) + " km/h.";
                    } else if (pressure <= 1004.0) {
                        alertTitle = isBn ? "নিম্নচাপ সতর্কতা (" + city + ")" : "Low-Pressure Watch (" + city + ")";
                        alertBody = isBn
                            ? "বায়ুচাপ কমে " + Math.round(pressure) + " hPa হয়েছে। আবহাওয়া দপ্তরের খবরে নজর রাখুন।"
                            : "Atmospheric pressure dropped to " + Math.round(pressure) + " hPa. Monitor Met Dept updates.";
                    } else if (code == 95 || code == 96 || code == 99 || code == 65 || code == 82 || precip >= 10.0) {
                        alertTitle = isBn ? "ঝড়-বৃষ্টি ও বজ্রবিদ্যুৎ সতর্কতা (" + city + ")" : "Thunderstorm / Heavy Rain Alert (" + city + ")";
                        alertBody = isBn
                            ? city + " এলাকায় বজ্রবিদ্যুৎসহ ভারী বৃষ্টির সংকেত পাওয়া গেছে।"
                            : "Active thunderstorm or heavy rainfall detected near " + city + ".";
                    }

                    long lastP = sp.getLong(KEY_LAST_PRESSURE_NOTIFY, 0L);
                    if (alertTitle != null && nowMs - lastP > 3 * 60 * 60 * 1000L) {
                        postNotification(appCtx, 7701, alertTitle, alertBody);
                        sp.edit().putLong(KEY_LAST_PRESSURE_NOTIFY, nowMs).apply();
                        alertsSent++;
                    }
                }
            }

            // 2. Check TODAY's fresh Weather & Met Dept RSS feeds (when:1d) — NEVER notify for old news!
            Set<String> seen = loadSeenSet(sp);
            boolean firstSeed = seen.isEmpty();

            List<String> feedUrls = new ArrayList<>();
            feedUrls.add("https://www.gdacs.org/xml/rss.xml");
            feedUrls.add("https://news.google.com/rss/search?q=IMD+cyclone+OR+%22low+pressure%22+OR+%22Bay+of+Bengal%22+weather+when:1d&hl=en-IN&gl=IN&ceid=IN:en");
            feedUrls.add("https://news.google.com/rss/search?q=(%E0%A6%86%E0%A6%AC%E0%A6%B9%E0%A6%BE%E0%A6%93%E0%A6%AF%E0%A6%BC%E0%A6%BE+%E0%A6%A6%E0%A6%AA%E0%A7%8D%E0%A6%A4%E0%A6%B0+OR+%E0%A6%A8%E0%A6%BF%E0%A6%AE%E0%A7%8D%E0%A6%A8%E0%A6%9A%E0%A6%BE%E0%A6%AA+OR+%E0%A6%98%E0%A7%82%E0%A6%B0%E0%A7%8D%E0%A6%A3%E0%A6%BF%E0%A6%9D%E0%A6%A1%E0%A6%BC+OR+%E0%A6%9D%E0%A6%A1%E0%A6%BC+%E0%A6%AC%E0%A7%83%E0%A6%B7%E0%A7%8D%E0%A6%9F%E0%A6%BF)+when:1d&hl=bn&gl=IN&ceid=IN:bn");
            String locQ = URLEncoder.encode("(" + city + " OR " + region + ") weather OR rain OR storm OR cyclone when:1d", "UTF-8");
            feedUrls.add("https://news.google.com/rss/search?q=" + locQ + "&hl=en-IN&gl=IN&ceid=IN:en");

            for (String fUrl : feedUrls) {
                String xml = httpGet(fUrl);
                if (xml == null) continue;
                List<RssParsedItem> items = extractRssItems(xml);
                for (RssParsedItem item : items) {
                    if (!WEATHER_RE.matcher(item.title).find()) continue;
                    String h = sha1Short(item.title.toLowerCase(Locale.ROOT));
                    boolean isFreshToday = item.publishedMs > 0 && (nowMs - item.publishedMs) <= MAX_NEWS_AGE_FOR_ALERT_MS;
                    if (!seen.contains(h)) {
                        seen.add(h);
                        if (!firstSeed && isFreshToday && alertsSent < 2 && URGENT_RE.matcher(item.title).find()) {
                            String header = isBn ? "আজকের নতুন আবহাওয়ার খবর" : "Today's New Weather Alert";
                            postNotification(appCtx, 8000 + Math.abs(h.hashCode() % 900), header, item.title);
                            alertsSent++;
                        }
                    }
                }
            }
            saveSeenSet(sp, seen);
            sp.edit()
                .putLong(KEY_LAST_CHECK, nowMs)
                .putString(KEY_LAST_RESULT, "Checked today feeds; alerts sent: " + alertsSent)
                .apply();
        } catch (Exception e) {
            Log.e(TAG, "Background check error: " + e.getMessage());
            sp.edit()
                .putLong(KEY_LAST_CHECK, nowMs)
                .putString(KEY_LAST_RESULT, "Error: " + e.getMessage())
                .apply();
        }
    }

    private static void postNotification(Context ctx, int id, String title, String body) {
        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent tapPi = PendingIntent.getActivity(ctx, id, openIntent, flags);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_ALERTS)
            .setSmallIcon(R.drawable.ic_weather_notify)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(tapPi);

        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(id, builder.build());
        }
    }

    private static String httpGet(String urlStr) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(7000);
            conn.setReadTimeout(8000);
            conn.setRequestProperty("User-Agent", "Mozilla/5.0 PulseWeatherAndroid/2.1");
            if (conn.getResponseCode() != 200) return null;
            BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line).append('\n');
            }
            reader.close();
            return sb.toString();
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static List<RssParsedItem> extractRssItems(String xml) {
        List<RssParsedItem> list = new ArrayList<>();
        Pattern itemPat = Pattern.compile("<item\\b[^>]*>([\\s\\S]*?)</item>", Pattern.CASE_INSENSITIVE);
        Pattern titlePat = Pattern.compile("<title[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/title>", Pattern.CASE_INSENSITIVE);
        Pattern datePat = Pattern.compile("<pubDate[^>]*>([\\s\\S]*?)<\\/pubDate>", Pattern.CASE_INSENSITIVE);
        Matcher itemM = itemPat.matcher(xml);
        int count = 0;
        while (itemM.find() && count < 12) {
            String block = itemM.group(1);
            Matcher tM = titlePat.matcher(block);
            if (tM.find()) {
                String clean = tM.group(1)
                    .replaceAll("<[^>]*>", " ")
                    .replace("&amp;", "&")
                    .replace("&quot;", "\"")
                    .replace("&#39;", "'")
                    .replaceAll("\\s+", " ")
                    .trim();
                if (clean.length() >= 10) {
                    long pubMs = -1L;
                    Matcher dM = datePat.matcher(block);
                    if (dM.find()) {
                        pubMs = parseRssDate(dM.group(1).trim());
                    }
                    list.add(new RssParsedItem(clean, pubMs));
                    count++;
                }
            }
        }
        return list;
    }

    private static long parseRssDate(String raw) {
        if (raw == null || raw.isEmpty()) return -1L;
        String[] patterns = new String[] {
            "EEE, dd MMM yyyy HH:mm:ss Z",
            "EEE, dd MMM yyyy HH:mm:ss zzz",
            "dd MMM yyyy HH:mm:ss Z",
            "yyyy-MM-dd'T'HH:mm:ss'Z'",
            "yyyy-MM-dd'T'HH:mm:ssXXX"
        };
        for (String pat : patterns) {
            try {
                SimpleDateFormat sdf = new SimpleDateFormat(pat, Locale.US);
                sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
                Date d = sdf.parse(raw);
                if (d != null) return d.getTime();
            } catch (Exception ignored) {}
        }
        return -1L;
    }

    private static Set<String> loadSeenSet(SharedPreferences sp) {
        Set<String> out = new HashSet<>();
        try {
            JSONArray arr = new JSONArray(sp.getString(KEY_SEEN, "[]"));
            for (int i = 0; i < arr.length(); i++) {
                out.add(arr.optString(i));
            }
        } catch (Exception ignored) {}
        return out;
    }

    private static void saveSeenSet(SharedPreferences sp, Set<String> set) {
        JSONArray arr = new JSONArray();
        int count = 0;
        for (String s : set) {
            arr.put(s);
            count++;
            if (count >= 250) break;
        }
        sp.edit().putString(KEY_SEEN, arr.toString()).apply();
    }

    private static String sha1Short(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            byte[] bytes = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (int i = 0; i < 6 && i < bytes.length; i++) {
                hex.append(String.format("%02x", bytes[i]));
            }
            return hex.toString();
        } catch (Exception e) {
            return String.valueOf(input.hashCode());
        }
    }
}
