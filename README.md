# PulseWire — Global News, Market Impact & Official Local Weather

PulseWire is an English-language news website, Progressive Web App (PWA), and Android-ready mobile app that aggregates headlines from world-famous news outlets, predicts potential stock market **UP / DOWN / VOLATILE** impacts, delivers **official local weather** for your exact region (e.g., West Bengal, India or anywhere worldwide), and sends real-time breaking notifications.

## Key Features
- **World-Famous News Aggregation**: Live feeds from BBC World, NYT World, Al Jazeera, The Guardian, CNBC Markets, MarketWatch, Yahoo Finance, Economic Times Markets, ESPN, BBC Sport, Variety, Hollywood Reporter, TechCrunch, The Verge, The Hindu, and dynamic local news wires (such as Times of India Kolkata & West Bengal + regional Google News).
- **Stock Market Impact Predictor (`UP ▲` / `DOWN ▼` / `VOLATILE ◆`)**: Automated NLP & macro catalyst engine evaluates headlines for central bank policy, inflation, earnings, tariffs, commodities, and geopolitics, highlighting affected indices & sectors (`NIFTY 50`, `SENSEX`, `S&P 500`, `NASDAQ`, `Brent Crude`, `Tech & AI`, etc.), plus an interactive **Test Any Breaking Headline** simulator.
- **Official Local Weather**: Auto-detects location (GPS or IP fallback) or lets you switch to any city/state worldwide (West Bengal, New Delhi, Mumbai, London, New York, Tokyo, etc.). Powered by WMO / Open-Meteo official NWP assimilation (IMD / ECMWF / NOAA / DWD), including Air Quality (US AQI), UV Index, severe weather advisories, and 5-day forecast.
- **Real-Time Notifications**: Server-Sent Events (`/api/events`) + Service Worker Web Push Notifications + in-app toast & alert history drawer.
- **GitHub Actions Web + Android APK Builds**: Every push to `main`/`master` builds the web bundle and generates a downloadable `app-debug.apk` via Capacitor on GitHub Actions.

## Local Development

```bash
npm install
npm run icons
npm run dev
```

- Frontend Website/PWA: `http://localhost:5173`
- Backend API Server: `http://localhost:3001`

## Production Build

```bash
npm run build
npm run build:server
npm start
```

## GitHub Build (Web + Android APK)
Push this repository to GitHub and open the **Actions** tab to download:
- `pulsewire-web-dist` (deployable static PWA / Capacitor bundle)
- `pulsewire-android-apk` (installable `app-debug.apk` for Android)
