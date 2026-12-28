package com.pulsewire.news;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WeatherBackgroundPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
