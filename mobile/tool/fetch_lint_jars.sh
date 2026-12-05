#!/usr/bin/env bash
# Pre-downloads the two large Android lint jars (~86 MB) into ~/.m2 with a RESUMABLE download,
# for slow or flaky Wi-Fi where Gradle keeps failing and restarting them from zero.
# android/build.gradle.kts reads this group from mavenLocal() first.
set -euo pipefail
BASE=https://dl.google.com/dl/android/maven2/com/android/tools/external/com-intellij
VER=32.3.1
for art in intellij-core kotlin-compiler; do
  dir="$HOME/.m2/repository/com/android/tools/external/com-intellij/$art/$VER"
  mkdir -p "$dir"
  for ext in pom jar; do
    f="$dir/$art-$VER.$ext"
    want=$(curl -fsS --retry 20 --retry-all-errors "$BASE/$art/$VER/$art-$VER.$ext.sha1" | tr -d '[:space:]')
    if [ -f "$f" ] && [ "$(sha1sum "$f" | cut -d' ' -f1)" = "$want" ]; then echo "✓ $art.$ext already done"; continue; fi
    echo "↓ $art-$VER.$ext"
    until curl -f -# -C - --retry 20 --retry-all-errors -o "$f" "$BASE/$art/$VER/$art-$VER.$ext"; do sleep 3; done
    if [ "$(sha1sum "$f" | cut -d' ' -f1)" != "$want" ]; then rm -f "$f"; echo "✗ $art.$ext damaged — run this script again"; exit 1; fi
    echo "✓ $art.$ext OK"
  done
done
echo "✅ Lint jars ready — now run flutter run"
