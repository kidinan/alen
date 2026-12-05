#!/usr/bin/env python3
"""Patches the files `flutter create` generates so the plugins ALEN uses work.

Run from mobile/:  python3 tool/setup_android.py
Safe to run more than once (every edit checks whether it is already there).
"""
import pathlib
import re
import sys

root = pathlib.Path(__file__).resolve().parent.parent
manifest = root / "android/app/src/main/AndroidManifest.xml"
gradle = root / "android/app/build.gradle.kts"

if not manifest.exists() or not gradle.exists():
    sys.exit("Run `flutter create --org et.alen --project-name alen --platforms android .` first.")

# ── AndroidManifest.xml ──
m = manifest.read_text()

PERMISSIONS = [
    "android.permission.INTERNET",
    "android.permission.ACCESS_FINE_LOCATION",
    "android.permission.ACCESS_COARSE_LOCATION",
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.VIBRATE",
    "android.permission.RECEIVE_BOOT_COMPLETED",
    "android.permission.USE_FULL_SCREEN_INTENT",
    "android.permission.WAKE_LOCK",
    "android.permission.CALL_PHONE",
]
missing = [p for p in PERMISSIONS if p not in m]
if missing:
    lines = "".join(f'    <uses-permission android:name="{p}"/>\n' for p in missing)
    m = re.sub(r"(<manifest[^>]*>\n)", r"\1" + lines, m, count=1)

m = m.replace('android:label="alen"', 'android:label="ALEN"')

# Local dev server is plain http (http://10.0.2.2:3100 / LAN IP). Production is https.
if "usesCleartextTraffic" not in m:
    m = m.replace("<application", '<application\n        android:usesCleartextTraffic="true"', 1)

# Fake call + full-screen Arrive Safe prompts must show over the lock screen.
if "showWhenLocked" not in m:
    m = m.replace(
        'android:name=".MainActivity"',
        'android:name=".MainActivity"\n            android:showWhenLocked="true"\n            android:turnScreenOn="true"',
        1,
    )
m = m.replace('android:launchMode="singleTop"', 'android:launchMode="singleInstance"')

RECEIVERS = """        <receiver android:exported="false" android:name="com.dexterous.flutterlocalnotifications.ScheduledNotificationReceiver" />
        <receiver android:exported="false" android:name="com.dexterous.flutterlocalnotifications.ScheduledNotificationBootReceiver">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED"/>
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED"/>
                <action android:name="android.intent.action.QUICKBOOT_POWERON" />
                <action android:name="com.htc.intent.action.QUICKBOOT_POWERON"/>
            </intent-filter>
        </receiver>
"""
if "ScheduledNotificationReceiver" not in m:
    m = m.replace("    </application>", RECEIVERS + "    </application>", 1)

# url_launcher needs to see tel: / https handlers on Android 11+.
QUERIES = """        <intent>
            <action android:name="android.intent.action.DIAL" />
            <data android:scheme="tel" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="https" />
        </intent>
"""
if 'android:scheme="tel"' not in m:
    if "<queries>" in m:
        m = m.replace("<queries>\n", "<queries>\n" + QUERIES, 1)
    else:
        m = m.replace("</manifest>", "    <queries>\n" + QUERIES + "    </queries>\n</manifest>", 1)

manifest.write_text(m)

# ── app/build.gradle.kts: desugaring (flutter_local_notifications), minSdk 23, app id ──
g = gradle.read_text()
if "isCoreLibraryDesugaringEnabled" not in g:
    g = re.sub(r"(compileOptions\s*\{\n)", r"\1        isCoreLibraryDesugaringEnabled = true\n", g, count=1)
g = re.sub(r"minSdk\s*=\s*flutter\.minSdkVersion", "minSdk = 23", g)
# flutter_local_notifications 23 compiles against SDK 37 (backward compatible).
g = re.sub(r"compileSdk\s*=\s*flutter\.compileSdkVersion", "compileSdk = 37", g)
g = re.sub(r'applicationId\s*=\s*"[^"]*"', 'applicationId = "et.alen.app"', g)
if "desugar_jdk_libs" not in g:
    g = g.rstrip() + '\n\ndependencies {\n    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.4")\n}\n'
gradle.write_text(g)

print("Android project patched: permissions, lock-screen call UI, scheduled-notification receivers, desugaring, minSdk 23, id et.alen.app")
