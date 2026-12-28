import fs from 'node:fs';

const manifestPath = 'android/app/src/main/AndroidManifest.xml';
let xml = fs.readFileSync(manifestPath, 'utf8');

const permissions = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.WAKE_LOCK',
  'android.permission.VIBRATE',
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
  'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
];

for (const perm of permissions) {
  if (!xml.includes(perm)) {
    xml = xml.replace('</manifest>', `    <uses-permission android:name="${perm}" />\n</manifest>`);
  }
}

const components = `
        <service
            android:name=".WeatherGuardService"
            android:exported="false"
            android:stopWithTask="false"
            android:foregroundServiceType="dataSync" />
        <receiver
            android:name=".WeatherMonitorReceiver"
            android:exported="false" />
        <receiver
            android:name=".WeatherBootReceiver"
            android:enabled="true"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
                <action android:name="android.intent.action.TIME_SET" />
                <action android:name="android.intent.action.TIMEZONE_CHANGED" />
                <action android:name="android.intent.action.QUICKBOOT_POWERON" />
                <action android:name="com.htc.intent.action.QUICKBOOT_POWERON" />
            </intent-filter>
        </receiver>
`;

if (!xml.includes('WeatherMonitorReceiver')) {
  xml = xml.replace('</application>', `${components}    </application>`);
}

fs.writeFileSync(manifestPath, xml);
console.log('Patched AndroidManifest.xml successfully.');
