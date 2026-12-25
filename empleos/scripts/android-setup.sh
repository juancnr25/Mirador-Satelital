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
        registerPlugin(CompartirPlugin.class);
        super.onCreate(savedInstanceState);
        fijarTexto();
    }

    @Override
    public void onResume() {
        super.onResume();
        fijarTexto();
    }

    private void fijarTexto() {
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().getSettings().setTextZoom(100);
        }
    }
}
JAVA

# Recibe el texto o enlace que otra app envía con "Compartir > Empleos JC".
cat > "$(dirname "$MAIN")/CompartirPlugin.java" <<JAVA
package $PKG;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "Compartir")
public class CompartirPlugin extends Plugin {
    private String pendiente = null;

    @Override
    public void load() {
        guardar(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (guardar(intent)) notifyListeners("llego", new JSObject());
    }

    private synchronized boolean guardar(Intent i) {
        if (i == null || !Intent.ACTION_SEND.equals(i.getAction())) return false;
        if ((i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return false;
        CharSequence texto = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
        String asunto = i.getStringExtra(Intent.EXTRA_SUBJECT);
        String t = texto == null ? "" : texto.toString();
        if (asunto != null && !t.contains(asunto)) t = asunto + "\\n" + t;
        if (t.trim().isEmpty()) return false;
        pendiente = t.length() > 8000 ? t.substring(0, 8000) : t;
        return true;
    }

    @PluginMethod
    public synchronized void tomar(PluginCall call) {
        JSObject r = new JSObject();
        r.put("texto", pendiente);
        pendiente = null;
        call.resolve(r);
    }
}
JAVA

if ! grep -q 'android.intent.action.SEND' "$MANIFEST"; then
  test "$(grep -c '</activity>' "$MANIFEST")" = 1 || { echo "Se esperaba una sola actividad en el manifiesto"; exit 1; }
  sed -i 's#</activity>#    <intent-filter>\n                <action android:name="android.intent.action.SEND" />\n                <category android:name="android.intent.category.DEFAULT" />\n                <data android:mimeType="text/plain" />\n            </intent-filter>\n        </activity>#' "$MANIFEST"
fi

# Ícono de las notificaciones: el manómetro en una sola tinta.
mkdir -p "$APP/res/drawable"
cat > "$APP/res/drawable/ic_stat_empleos.xml" <<'XML'
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
    <path android:strokeColor="#FFFFFFFF" android:strokeWidth="2.6" android:strokeLineCap="round" android:pathData="M5.64,18.36A9,9 0,1 1,18.36 18.36"/>
    <path android:strokeColor="#FFFFFFFF" android:strokeWidth="2.4" android:strokeLineCap="round" android:pathData="M12,12L16.6,12.9"/>
</vector>
XML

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
    <color name="ic_launcher_background">#0A0D11</color>
</resources>
XML
