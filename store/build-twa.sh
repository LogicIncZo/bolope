#!/usr/bin/env bash
# Build the BoloPe Trusted Web Activity (TWA) APK with Bubblewrap.
# Run from the repo root:  bash store/build-twa.sh
# Requires: Node 18+, JDK 17+, Android SDK (platforms + build-tools), keytool.
set -euo pipefail
cd "$(dirname "$0")"

: "${ANDROID_HOME:=/opt/android-sdk}"
export ANDROID_HOME
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"

# 1. Signing key (once; keep android.keystore safe — it signs every future update)
if [ ! -f android.keystore ]; then
  keytool -genkeypair -v -keystore android.keystore -alias bolopay \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass bolopay-change-me -keypass bolopay-change-me \
    -dname "CN=BoloPe, OU=LogicIncZo, O=CashlessConsumer, L=Chennai, C=IN"
fi

# 2. Scaffold + build the TWA project
if [ ! -d android-project ]; then
  npx --yes @bubblewrap/cli init --manifest="$PWD/twa-manifest.json" --directory=android-project
fi
(cd android-project && npx --yes @bubblewrap/cli build)

# 3. Print the SHA-256 fingerprint for Digital Asset Links
keytool -list -v -keystore android.keystore -alias bolopay -storepass bolopay-change-me \
  | awk '/SHA256:/ {print $2; exit}' > fingerprint.txt
echo "SHA-256 fingerprint: $(cat fingerprint.txt)"
echo "Put it in assetlinks.template.json and host the file at:"
echo "  https://bolope.cashlessconsumer.in/.well-known/assetlinks.json"

# 4. Collect the APK
mkdir -p releases
APP_VERSION=$(tr -d '[:space:]' < ../VERSION)
cp android-project/app-release-signed.apk "releases/bolo-pay-${APP_VERSION}.apk"
ls -la releases/
echo "APK: store/releases/bolo-pay-${APP_VERSION}.apk"
echo "Next: publish to an F-Droid repo (see store/README.md) so Droidify can list it."
