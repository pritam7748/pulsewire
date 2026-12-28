package com.pulsewire.news;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "WeatherBackground")
public class WeatherBackgroundPlugin extends Plugin {

    @PluginMethod
    public void syncConfig(PluginCall call) {
        double lat = call.getDouble("lat", 22.5726);
        double lon = call.getDouble("lon", 88.3639);
        String city = call.getString("city", "Kolkata");
        String region = call.getString("region", "West Bengal");
        String country = call.getString("country", "India");
        String lang = call.getString("lang", "en");
        boolean enabled = call.getBoolean("enabled", true);
        boolean guardService = call.getBoolean("guardService", false);

        WeatherBackgroundScheduler.saveConfig(
            getContext(),
            lat,
            lon,
            city,
            region,
            country,
            lang,
            enabled,
            guardService
        );

        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void scheduleTestBackgroundAlert(PluginCall call) {
        int delaySeconds = call.getInt("delaySeconds", 6);
        WeatherBackgroundScheduler.scheduleTestBackgroundAlert(getContext(), delaySeconds * 1000L);
        JSObject ret = new JSObject();
        ret.put("scheduled", true);
        ret.put("delaySeconds", delaySeconds);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestIgnoreBatteryOptimization(PluginCall call) {
        Context ctx = getContext();
        boolean ignoring = isIgnoringBatteryOptimizations(ctx);
        if (!ignoring && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                intent.setData(Uri.parse("package:" + ctx.getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            } catch (Exception ignored) {}
        }
        JSObject ret = new JSObject();
        ret.put("ignoringBatteryOptimizations", ignoring);
        call.resolve(ret);
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences sp = WeatherBackgroundScheduler.prefs(ctx);
        JSObject ret = new JSObject();
        ret.put("enabled", sp.getBoolean(WeatherBackgroundScheduler.KEY_ENABLED, true));
        ret.put("guardService", sp.getBoolean(WeatherBackgroundScheduler.KEY_GUARD, false));
        ret.put("ignoringBatteryOptimizations", isIgnoringBatteryOptimizations(ctx));
        ret.put("lastCheckMs", sp.getLong(WeatherBackgroundScheduler.KEY_LAST_CHECK, 0L));
        ret.put("lastResult", sp.getString(WeatherBackgroundScheduler.KEY_LAST_RESULT, ""));
        call.resolve(ret);
    }

    private boolean isIgnoringBatteryOptimizations(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        return pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
    }
}
