import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.pulsewire.news',
  appName: 'PulseWeather',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_weather_notify',
      iconColor: '#38BDF8',
    },
  },
};

export default config;
