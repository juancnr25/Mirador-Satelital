// Análisis de nubosidad local: lee una ventana pequeña de la capa SCL
// (clasificación de escena de Sentinel-2, 20 m) alrededor del punto,
// usando lecturas por rango HTTP del COG. Solo baja unos cientos de KB.
import { fromUrl } from 'geotiff';
import proj4 from 'proj4';

export function utmDef(epsg) {
  const zone = epsg % 100;
  const south = Math.floor(epsg / 100) === 327;
  return `+proj=utm +zone=${zone}${south ? ' +south' : ''} +datum=WGS84 +units=m +no_defs`;
}

// Clases SCL: 0 sin dato, 1 saturado, 2 sombra topográfica, 3 sombra de nube,
// 4 vegetación, 5 suelo, 6 agua, 7 sin clasificar, 8 nube media, 9 nube alta,
// 10 cirro, 11 nieve.
export async function analyzeTile(tile, lon, lat, radius, signal) {
  const tiff = await fromUrl(tile.scl, { allowFullFile: false }, signal);
  const img = await tiff.getImage();
  const epsg = tile.epsg || img.geoKeys?.ProjectedCSTypeGeoKey;
  if (!epsg) throw new Error('Escena sin proyección');
  const [x, y] = proj4('EPSG:4326', utmDef(epsg), [lon, lat]);
  const ib = img.getBoundingBox();
  if (x < ib[0] || x > ib[2] || y < ib[1] || y > ib[3]) {
    return { outside: true, valid: 0, pctClear: null };
  }
  const bb = [
    Math.max(ib[0], x - radius),
    Math.max(ib[1], y - radius),
    Math.min(ib[2], x + radius),
    Math.min(ib[3], y + radius),
  ];
  const fullSide = Math.max(10, Math.min(200, Math.round((2 * radius) / 20)));
  const width = Math.max(4, Math.round((fullSide * (bb[2] - bb[0])) / (2 * radius)));
  const height = Math.max(4, Math.round((fullSide * (bb[3] - bb[1])) / (2 * radius)));
  const ras = await tiff.readRasters({ bbox: bb, width, height, resampleMethod: 'nearest', signal });
  const data = ras[0];
  let valid = 0, cloud = 0, shadow = 0, cirrus = 0, water = 0;
  for (let i = 0; i < data.length; i++) {
    const v = data[i];
    if (v === 0) continue;
    valid++;
    if (v === 8 || v === 9) cloud++;
    else if (v === 3) shadow++;
    else if (v === 10) cirrus++;
    else if (v === 6) water++;
  }
  const total = data.length;
  if (valid < total * 0.15) return { outside: true, valid, pctClear: null };
  const clear = valid - cloud - shadow - cirrus;
  return {
    outside: false,
    valid,
    coverage: Math.round((valid / total) * 100),
    pctClear: Math.round((clear / valid) * 100),
    pctCloud: Math.round((cloud / valid) * 100),
    pctShadow: Math.round((shadow / valid) * 100),
    pctCirrus: Math.round((cirrus / valid) * 100),
    pctWater: Math.round((water / valid) * 100),
  };
}

// Cola con concurrencia limitada.
export function makeQueue(concurrency) {
  let active = 0;
  const waiting = [];
  const next = () => {
    if (active >= concurrency || !waiting.length) return;
    active++;
    const { fn, resolve, reject } = waiting.shift();
    fn().then(resolve, reject).finally(() => {
      active--;
      next();
    });
  };
  return (fn) =>
    new Promise((resolve, reject) => {
      waiting.push({ fn, resolve, reject });
      next();
    });
}
