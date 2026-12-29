#!/usr/bin/env bash
# Runs inside the Android emulator step of .github/workflows/mobile-e2e.yml: installs the release APK,
# then walks through one part of the smoke test (FLOW) at one font size (FONT, FONT_SCALE; the
# largest is MAX_FONT_SCALE in src/lib/textScale.ts). The workflow's other jobs run the other parts and
# sizes at the same time. The job named "pr" takes the pull request's own screens instead (PR_FLOW).
# Screenshots and logs go to maestro-output/$RUN/.
set -euo pipefail

ROOT=$(pwd)
APK="$ROOT/apps/mobile/android/app/build/outputs/apk/release/app-release.apk"
OUT="$ROOT/maestro-output/$RUN"
mkdir -p "$OUT"

adb install -r "$APK"
adb shell settings put system font_scale "$FONT_SCALE"

# Opens the app and lets it load, then closes it: the first launch after an install (Android compiling
# the app, the JS bundle loading cold) is the slow one, and inside the flow's first wait it now and
# then ran out the clock before the sign-in screen appeared.
activity=$(adb shell cmd package resolve-activity --brief app.nislope | tail -1 | tr -d '\r')
adb shell am start -W -n "$activity" || true
sleep 10
adb shell am force-stop app.nislope

# takeScreenshot writes to the working directory.
cd "$OUT"
run_flow() {
  maestro test -e APP_ID=app.nislope -e FONT="$FONT" \
    --test-output-dir "$OUT/report" --debug-output "$OUT/debug" "$1"
}

if [ "$RUN" = pr ]; then
  # A screen that won't open doesn't fail the smoke test.
  run_flow "$PR_FLOW" || echo "Some of the PR's app screens couldn't be taken; see maestro-output/pr/."
else
  # Lets the Google Wallet listener read notifications, so the flow can turn capture on
  # (Settings · Payments). Best effort: without it the flow comes back from Android's access page.
  adb shell cmd notification allow_listener "app.nislope/app.nislope.walletlistener.WalletNotificationListener" || true
  run_flow "$ROOT/apps/mobile/.maestro/$FLOW"
fi
