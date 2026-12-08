#!/usr/bin/env bash
# 📚 토익·다국어 스마트 단어장 — 설치용 APK 빌드
# 워크스페이스에 이미 있는 JDK 17 · Android SDK 35 · build-tools 35 로 빌드한다.
# (Gradle 없이 aapt2 + javac + d8 + apksigner 로 바로 만든다)
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SDK="${ANDROID_SDK_ROOT:-/workspace/toolchain/sdk}"
BT="$SDK/build-tools/35.0.0"
PLATFORM="$SDK/platforms/android-35/android.jar"
JAVA_HOME="${JAVA_HOME:-/workspace/toolchain/jdk-17.0.21.1+2}"
JAVAC="$JAVA_HOME/bin/javac"
KEYSTORE="${VOCAB_KEYSTORE:-/workspace/keys/vocab-release.jks}"
KS_PASS="${VOCAB_KS_PASS:-vocab-2026-twinpako}"
KEY_ALIAS="${VOCAB_KEY_ALIAS:-vocab}"
OUT_APK="${OUT_APK:-/workspace/downloads/Toeic-Vocab-Studio.apk}"

cd "$HERE"
# d8·apksigner 스크립트가 부르는 java 가 이 폴더의 java/ 디렉터리로 잡히지 않도록 PATH 정리
export PATH="$JAVA_HOME/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"

for f in "$BT/aapt2" "$JAVAC" "$PLATFORM"; do
  [ -e "$f" ] || { echo "missing: $f" >&2; exit 1; }
done
[ -f "$KEYSTORE" ] || { echo "missing keystore: $KEYSTORE" >&2; exit 1; }

echo "== 1/6 아이콘·assets 준비"
[ -f res/mipmap-xxhdpi/ic_launcher.png ] || python3 tools/gen_icons.py
python3 tools/make_assets.py

echo "== 2/6 리소스 컴파일"
rm -rf build
mkdir -p build/gen build/classes build/dex
"$BT/aapt2" compile --dir res -o build/res.zip

echo "== 3/6 리소스 링크(assets 포함)"
"$BT/aapt2" link \
  -o build/base.apk \
  -I "$PLATFORM" \
  --manifest AndroidManifest.xml \
  -R build/res.zip \
  -A assets \
  --java build/gen \
  --min-sdk-version 26 \
  --target-sdk-version 35 \
  --version-code 1 \
  --version-name 1.0 \
  --auto-add-overlay

echo "== 4/6 자바 컴파일"
mapfile -t SOURCES < <(find java build/gen -name '*.java')
"$JAVAC" --release 8 -nowarn -classpath "$PLATFORM" -d build/classes "${SOURCES[@]}" 2>&1 | grep -v '^warning: \[options\]' || true
[ -f build/classes/net/twinpako/vocabstudio/MainActivity.class ] || { echo "compile failed" >&2; exit 1; }

mapfile -t CLASSES < <(find build/classes -name '*.class')
"$BT/d8" --lib "$PLATFORM" --min-api 26 --release --output build/dex "${CLASSES[@]}"

echo "== 5/6 APK 묶기·정렬"
cp build/base.apk build/unsigned.apk
python3 - <<'PY'
import zipfile
with zipfile.ZipFile("build/unsigned.apk", "a", zipfile.ZIP_DEFLATED) as z:
    z.write("build/dex/classes.dex", "classes.dex")
print("classes.dex added")
PY
"$BT/zipalign" -f -p 4 build/unsigned.apk build/aligned.apk

echo "== 6/6 서명"
mkdir -p "$(dirname "$OUT_APK")"
"$BT/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-pass "pass:$KS_PASS" \
  --key-pass "pass:$KS_PASS" \
  --ks-key-alias "$KEY_ALIAS" \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --min-sdk-version 26 \
  --out "$OUT_APK" \
  build/aligned.apk

"$BT/apksigner" verify --print-certs "$OUT_APK"
ls -la "$OUT_APK"
echo "done: $OUT_APK"
