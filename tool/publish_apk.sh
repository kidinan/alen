#!/usr/bin/env bash
# Build the release APKs and put them on the website, so they download from
#   https://alen-eight.vercel.app/download
# Run from the repo root:   bash tool/publish_apk.sh      then deploy:   cd backend && npx vercel --prod
#
# Builds one APK per phone type instead of one big file (~20 MB instead of ~60 MB, kinder on mobile data):
#   alen.apk            arm64 — almost every Android phone from the last ~7 years
#   alen-older.apk      32-bit ARM — older / very cheap phones that refuse to install alen.apk
# The APKs are not committed to git (backend/.gitignore); `vercel --prod` uploads them from your disk.
set -euo pipefail
cd "$(dirname "$0")/.."
API_URL="${API_URL:-https://alen-eight.vercel.app}"

if [ ! -f mobile/android/app/google-services.json ]; then
  echo "! mobile/android/app/google-services.json is missing: the app will build, but push notifications stay off." >&2
fi

(cd mobile && flutter build apk --release --split-per-abi --dart-define=API_URL="$API_URL")

OUT=mobile/build/app/outputs/flutter-apk
PUB=backend/public
cp "$OUT/app-arm64-v8a-release.apk" "$PUB/alen.apk"
cp "$OUT/app-armeabi-v7a-release.apk" "$PUB/alen-older.apk"

version=$(sed -n 's/^version: *\([^+]*\).*/\1/p' mobile/pubspec.yaml)
mb() { awk -v b="$(stat -c %s "$1")" 'BEGIN { printf "%.0f", b / 1048576 }'; }
sha() { sha256sum "$1" | cut -d" " -f1; }
cat > "$PUB/download.json" <<EOF
{
  "version": "$version",
  "builtAt": "$(date -u +%Y-%m-%d)",
  "main": { "file": "/alen.apk", "sizeMb": $(mb "$PUB/alen.apk"), "sha256": "$(sha "$PUB/alen.apk")" },
  "older": { "file": "/alen-older.apk", "sizeMb": $(mb "$PUB/alen-older.apk"), "sha256": "$(sha "$PUB/alen-older.apk")" }
}
EOF
echo "✓ APKs copied to $PUB (alen.apk $(mb "$PUB/alen.apk") MB, alen-older.apk $(mb "$PUB/alen-older.apk") MB)"
echo "  next:  cd backend && npx vercel --prod     then share  $API_URL/download"
