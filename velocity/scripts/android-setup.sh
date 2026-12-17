#!/bin/sh
# Ajustes del proyecto Android generado por Capacitor: horizontal, pantalla completa, vibración e íconos.
set -e
cd "$(dirname "$0")/.."
APP=android/app/src/main
MANIFEST=$APP/AndroidManifest.xml

grep -q 'android.permission.VIBRATE' "$MANIFEST" || \
  sed -i 's#</manifest>#    <uses-permission android:name="android.permission.VIBRATE" />\n</manifest>#' "$MANIFEST"
grep -q 'screenOrientation' "$MANIFEST" || \
  sed -i 's#<activity#<activity android:screenOrientation="sensorLandscape"#' "$MANIFEST"

# Pantalla completa sin barra de estado
STYLES=$APP/res/values/styles.xml
grep -q 'windowFullscreen' "$STYLES" || \
  sed -i 's#<style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">#&\n        <item name="android:windowFullscreen">true</item>\n        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>#' "$STYLES"

if command -v magick >/dev/null 2>&1; then IM=magick
elif command -v convert >/dev/null 2>&1; then IM=convert
else sudo apt-get update -qq && sudo apt-get install -y -qq imagemagick && IM=convert
fi
ICON=web/icons/icon-512.png
MASK=web/icons/maskable-512.png
for d in mdpi:48:108 hdpi:72:162 xhdpi:96:216 xxhdpi:144:324 xxxhdpi:192:432; do
  dens=${d%%:*}; rest=${d#*:}; leg=${rest%%:*}; fg=${rest#*:}
  dir=$APP/res/mipmap-$dens
  mkdir -p "$dir"
  $IM "$ICON" -resize ${leg}x${leg} "$dir/ic_launcher.png"
  $IM "$ICON" -resize ${leg}x${leg} "$dir/ic_launcher_round.png"
  $IM "$MASK" -resize ${fg}x${fg} "$dir/ic_launcher_foreground.png"
done
cat > $APP/res/values/ic_launcher_background.xml <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0B0716</color>
</resources>
XML
