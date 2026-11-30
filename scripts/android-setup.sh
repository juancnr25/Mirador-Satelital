#!/bin/sh
# Ajustes del proyecto Android generado por Capacitor: permisos, ícono y colores.
set -e
APP=android/app/src/main
MANIFEST=$APP/AndroidManifest.xml

# Permisos de ubicación (botón GPS) y red
for p in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION; do
  grep -q "android.permission.$p" "$MANIFEST" || \
    sed -i "s#</manifest>#    <uses-permission android:name=\"android.permission.$p\" />\n</manifest>#" "$MANIFEST"
done

# Guardar láminas en Documentos/Mirador también en Android 10 (almacenamiento heredado)
grep -q 'WRITE_EXTERNAL_STORAGE' "$MANIFEST" || \
  sed -i 's#</manifest>#    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />\n</manifest>#' "$MANIFEST"
grep -q 'requestLegacyExternalStorage' "$MANIFEST" || \
  sed -i 's#<application#<application android:requestLegacyExternalStorage="true"#' "$MANIFEST"

# Íconos: heredados de public/icons (ImageMagick 7 usa "magick"; el 6 usa "convert")
if command -v magick >/dev/null 2>&1; then IM=magick
elif command -v convert >/dev/null 2>&1; then IM=convert
else sudo apt-get update -qq && sudo apt-get install -y -qq imagemagick && IM=convert
fi
ICON=public/icons/icon-512.png
MASK=public/icons/maskable-512.png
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
    <color name="ic_launcher_background">#0A0C0F</color>
</resources>
XML
