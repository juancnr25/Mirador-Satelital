// Detalle de alta resolución con fecha: Esri World Imagery Wayback.
// Cada versión (release) del mosaico tiene metadatos con fecha de captura,
// proveedor y resolución por zona. Aquí se arma la imagen de un área en la
// rejilla UTM de la lámina y se consulta su fecha.
import { getWaybackItems, getWaybackItemsWithLocalChanges, getMetadata } from '@esri/wayback-core';
import proj4 from 'proj4';
import { utmDef } from './clouds.js';

let itemsPromise;
export function waybackItems() {
  if (!itemsPromise) {
    itemsPromise = getWaybackItems().catch((e) => {
      itemsPromise = null;
      throw e;
    });
  }
  return itemsPromise;
}

export async function latestItem() {
  return (await waybackItems())[0];
}

// Versiones en las que la imagen cambió en ese punto (más nueva primero).
export async function localItems(lon, lat, zoom = 16, signal) {
  try {
    const list = await getWaybackItemsWithLocalChanges({ longitude: lon, latitude: lat }, zoom, { signal, onlyUseSizeToFilterDuplicates: true });
    if (list?.length) return list.sort((a, b) => b.releaseDatetime - a.releaseDatetime);
  } catch (e) {
    if (signal?.aborted) throw e;
  }
  return (await waybackItems()).slice(0, 12);
}

export function tileTemplate(item) {
  return item.itemURL.replace('{level}', '{z}').replace('{row}', '{y}').replace('{col}', '{x}');
}

export async function metaAt(lon, lat, zoom, releaseNum, signal) {
  try {
    const m = await getMetadata({ longitude: lon, latitude: lat }, Math.round(zoom), releaseNum, { signal });
    if (!m) return null;
    return { date: m.date ? new Date(m.date) : null, provider: m.provider || m.source || '', resolution: m.resolution ?? null, accuracy: m.accuracy ?? null };
  } catch (e) {
    if (signal?.aborted) throw e;
    return null;
  }
}

// ---------- Mosaico del área ----------
const R_EARTH = 6378137;
const mercX = (lon) => (R_EARTH * lon * Math.PI) / 180;
const mercY = (lat) => R_EARTH * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const ORIGIN = Math.PI * R_EARTH; // 20037508.34

// Resolución en el terreno (m/px) de un nivel de zoom a esa latitud.
export function groundRes(z, lat) {
  return ((2 * ORIGIN) / (256 * 2 ** z)) * Math.cos((lat * Math.PI) / 180);
}

function loadImage(url, signal) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const done = (v) => {
      signal?.removeEventListener('abort', onAbort);
      resolve(v);
    };
    const onAbort = () => {
      img.src = '';
      done(null);
    };
    signal?.addEventListener('abort', onAbort);
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = url;
  });
}

// Elige el zoom: lo más fino que tenga sentido según la resolución real del
// lugar (metadatos) y sin pasar de maxTiles teselas.
export function pickZoom(bboxLL, lat, sourceRes, maxTiles = 196) {
  const [w, s, e, n] = bboxLL;
  for (let z = 19; z >= 10; z--) {
    if (sourceRes && groundRes(z, lat) < sourceRes * 0.6) continue;
    const span = (2 * ORIGIN) / 2 ** z;
    const tx = Math.floor((mercX(e) + ORIGIN) / span) - Math.floor((mercX(w) + ORIGIN) / span) + 1;
    const ty = Math.floor((ORIGIN - mercY(s)) / span) - Math.floor((ORIGIN - mercY(n)) / span) + 1;
    if (tx * ty <= maxTiles) return z;
  }
  return 10;
}

// Descarga las teselas y remuestrea a la rejilla UTM `grid` (bilineal).
export async function renderArea(item, grid, z, { signal, onProgress } = {}) {
  const span = (2 * ORIGIN) / 2 ** z;
  const utm = `EPSG:${grid.epsg}`;
  if (!proj4.defs(utm)) proj4.defs(utm, utmDef(grid.epsg));
  const toMerc = ([x, y]) => {
    const [lon, lat] = proj4(utm, 'EPSG:4326', [x, y]);
    return [mercX(lon), mercY(lat)];
  };
  // Extensión en Mercator de la rejilla
  const corners = [[grid.x0, grid.y0], [grid.x0 + grid.width * grid.res, grid.y0], [grid.x0, grid.y0 - grid.height * grid.res], [grid.x0 + grid.width * grid.res, grid.y0 - grid.height * grid.res]].map(toMerc);
  const mx0 = Math.min(...corners.map((c) => c[0])), mx1 = Math.max(...corners.map((c) => c[0]));
  const my0 = Math.min(...corners.map((c) => c[1])), my1 = Math.max(...corners.map((c) => c[1]));
  const tx0 = Math.floor((mx0 + ORIGIN) / span), tx1 = Math.floor((mx1 + ORIGIN) / span);
  const ty0 = Math.floor((ORIGIN - my1) / span), ty1 = Math.floor((ORIGIN - my0) / span);
  const cols = tx1 - tx0 + 1, rows = ty1 - ty0 + 1;
  const src = document.createElement('canvas');
  src.width = cols * 256;
  src.height = rows * 256;
  const sctx = src.getContext('2d');
  sctx.fillStyle = '#d6dae0';
  sctx.fillRect(0, 0, src.width, src.height);
  const tpl = item.itemURL;
  const jobs = [];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) jobs.push([tx, ty]);
  let done = 0, failed = 0;
  const worker = async () => {
    while (jobs.length) {
      if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
      const [tx, ty] = jobs.shift();
      const url = tpl.replace('{level}', z).replace('{row}', ty).replace('{col}', tx);
      const img = await loadImage(url, signal);
      if (img) sctx.drawImage(img, (tx - tx0) * 256, (ty - ty0) * 256);
      else failed++;
      done++;
      onProgress?.(done, done + jobs.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
  if (failed === done) throw new Error('No se pudieron descargar las teselas de Esri');

  let sdata;
  try {
    sdata = sctx.getImageData(0, 0, src.width, src.height).data;
  } catch {
    throw new Error('El servidor de Esri no permite leer las teselas (CORS)');
  }
  const SW = src.width, SH = src.height;
  const pxPerM = 256 / span;
  const ox = tx0 * span - ORIGIN; // x Mercator del borde izquierdo
  const oy = ORIGIN - ty0 * span; // y Mercator del borde superior

  // Malla gruesa UTM -> píxel fuente, interpolada.
  const W = grid.width, H = grid.height, step = 32;
  const gw = Math.ceil(W / step) + 1, gh = Math.ceil(H / step) + 1;
  const nx = new Float64Array(gw * gh), ny = new Float64Array(gw * gh);
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      const [mx, my] = toMerc([grid.x0 + i * step * grid.res, grid.y0 - j * step * grid.res]);
      nx[j * gw + i] = (mx - ox) * pxPerM;
      ny[j * gw + i] = (oy - my) * pxPerM;
    }
  }
  const out = new Uint8ClampedArray(W * H * 4);
  for (let py = 0; py < H; py++) {
    const fy = (py + 0.5) / step;
    const j = Math.min(gh - 2, Math.floor(fy));
    const ty = fy - j;
    for (let px = 0; px < W; px++) {
      const fx = (px + 0.5) / step;
      const i = Math.min(gw - 2, Math.floor(fx));
      const t = fx - i;
      const a = j * gw + i, b = a + 1, c = a + gw, d = c + 1;
      const sx = (nx[a] * (1 - t) + nx[b] * t) * (1 - ty) + (nx[c] * (1 - t) + nx[d] * t) * ty - 0.5;
      const sy = (ny[a] * (1 - t) + ny[b] * t) * (1 - ty) + (ny[c] * (1 - t) + ny[d] * t) * ty - 0.5;
      const x0 = Math.max(0, Math.min(SW - 2, Math.floor(sx))), y0 = Math.max(0, Math.min(SH - 2, Math.floor(sy)));
      const ax = Math.max(0, Math.min(1, sx - x0)), ay = Math.max(0, Math.min(1, sy - y0));
      const q00 = (y0 * SW + x0) * 4, q10 = q00 + 4, q01 = q00 + SW * 4, q11 = q01 + 4;
      const o = (py * W + px) * 4;
      for (let k = 0; k < 3; k++) {
        out[o + k] = (sdata[q00 + k] * (1 - ax) + sdata[q10 + k] * ax) * (1 - ay) + (sdata[q01 + k] * (1 - ax) + sdata[q11 + k] * ax) * ay;
      }
      out[o + 3] = 255;
    }
  }
  return { rgba: out, failed, tiles: done };
}
