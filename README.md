# Mirador Satelital

PWA para ver imágenes satelitales recientes de cualquier punto del planeta, más nuevas que las de Google Earth.

- **Óptico Sentinel-2** (10 m, cada 2 a 5 días): busca todas las pasadas del rango y mide el % despejado **en tu punto** leyendo la máscara de nubes (SCL) solo en un círculo de 0,5 a 5 km. Muestra sola la pasada más reciente que supere tu umbral.
- **Radar Sentinel-1** (cada 1 a 3 días): atraviesa las nubes. Útil en la selva cuando el óptico lleva semanas tapado.
- **Comparador A/B** con barra deslizante entre dos fechas.
- **Infrarrojo** para resaltar tala, suelo desnudo y vegetación.
- **Vista diaria NASA** (VIIRS/MODIS, 375 m) para nubes, humo y crecidas regionales.
- **Informe sin nubes (✦):** arma una imagen limpia del área encuadrada juntando, píxel por píxel, las pasadas despejadas más recientes. Máscara SCL ampliada 20 m y control de bruma y sombra por bloques de 160 m (conserva obras nuevas y techos brillantes). Completa huecos con pasadas de hasta 1 año si hace falta.
- **Lámina para informes:** título, empresa, nota, grilla UTM, escala gráfica, norte, lugares guardados, mapa de antigüedad del dato y ficha técnica. Se descarga como PNG, JPG, imagen sola o GeoTIFF georreferenciado (QGIS, Google Earth Pro). En el APK se guarda en Documentos/Mirador.
- **Encuadres guardados** para repetir la misma zona cada mes; historial de los últimos 12 informes.
- **Exportar** la vista del mapa como PNG con fecha, satélite y coordenadas.
- Lugares guardados (Malvinas, Iquitos y Lima precargados), por GPS, por centro del mapa o por coordenadas.
- Offline: interfaz, lugares, última lista de pasadas y miniaturas quedan en caché.

Sin cuentas ni claves. Fuentes: Earth Search (Element 84, AWS), Microsoft Planetary Computer, NASA GIBS, Esri.

## Desplegar

La carpeta `dist/` es la app lista. Súbela tal cual:

- **GitHub Pages:** crea el repo, sube el contenido de `dist/` a la raíz y activa Pages (rama `main`, carpeta `/`).
- **Netlify:** arrastra `dist/` a app.netlify.com/drop. El `netlify.toml` ya pone sin caché `sw.js` e `index.html`.

Para iOS abre la URL en Safari > Compartir > Agregar a inicio. En Android, Chrome ofrece Instalar.

## Compilar desde el código

```sh
npm install
./build.sh        # genera dist/
```

`src/` tiene el código (JavaScript sin framework). OpenLayers, proj4 y geotiff.js se empaquetan dentro de `dist/app.js`, así la app no depende de CDN. Antes de cada despliegue sube la versión de `CACHE` en `public/sw.js`.

## Publicación y APK

- **Pages:** cada push a `main` ejecuta `.github/workflows/pages.yml`, que compila `dist/` y lo publica en GitHub Pages (Settings > Pages > Source: GitHub Actions).
- **APK:** `.github/workflows/apk.yml` empaqueta `dist/` con Capacitor y compila un APK de depuración. Lo descargas desde la pestaña Releases (etiqueta `apk-latest`) o desde los artefactos de la ejecución en Actions.

## Límites

- 10 m por píxel: ves ríos, vías, claros, plataformas y muelles grandes. No ves vehículos ni personas.
- El fondo Esri es un mosaico de fecha desconocida; úsalo solo como referencia.
- El radar no es una foto: vegetación en verde, agua lisa oscura, estructuras y metal brillantes.
