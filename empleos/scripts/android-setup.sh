#!/bin/sh
# Ajustes del proyecto Android que genera Capacitor:
# firma con una llave fija (así cada APK nuevo se instala encima del anterior sin desinstalar),
# versionCode creciente, vibración e íconos.
set -e
cd "$(dirname "$0")/.."
APP=android/app/src/main
MANIFEST=$APP/AndroidManifest.xml
GRADLE=android/app/build.gradle

grep -q 'android.permission.VIBRATE' "$MANIFEST" || \
  sed -i 's#</manifest>#    <uses-permission android:name="android.permission.VIBRATE" />\n</manifest>#' "$MANIFEST"

# El WebView de Android agranda el texto según el tamaño de letra del sistema (MIUI lo sube mucho).
# Fijamos el zoom de texto en 100 % para que la app se vea igual que en el diseño.
MAIN=$(find "$APP/java" -name MainActivity.java | head -1)
PKG=$(sed -n 's/^package \(.*\);/\1/p' "$MAIN")
cat > "$MAIN" <<JAVA
package $PKG;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().getSettings().setTextZoom(100);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().getSettings().setTextZoom(100);
        }
    }
}
JAVA

cat >> "$GRADLE" <<'GRADLE'

// --- Empleos JC: firma fija y versión desde el workflow ---
android {
    signingConfigs {
        release {
            storeFile file(System.getenv("KS_PATH") ?: "../../android-key/empleos.p12")
            storePassword System.getenv("KS_PASS")
            keyAlias "empleos"
            keyPassword System.getenv("KS_PASS")
            storeType "pkcs12"
        }
    }
    defaultConfig {
        versionCode((System.getenv("VERSION_CODE") ?: "1") as Integer)
        versionName(System.getenv("VERSION_NAME") ?: "1.0")
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled false
        }
    }
    lint {
        checkReleaseBuilds false
        abortOnError false
    }
}
GRADLE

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
    <color name="ic_launcher_background">#0A0C0F</color>
</resources>
XML
