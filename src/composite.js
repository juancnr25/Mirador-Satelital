// Compuesto multitemporal sin nubes a partir de Sentinel-2 L2A.
//
// Para cada píxel del área guarda las M observaciones despejadas más recientes
// (máscara SCL dilatada 20 m), recorriendo las pasadas de la más nueva a la más
// vieja. Al final descarta las que quedaron con bruma o sombra comparando las
// fechas entre sí (test temporal) y arma el color con las K más recientes.
// Lee por rango HTTP solo la ventana del área: no descarga escenas completas.
import { fromUrl } from 'geotiff';
import proj4 from 'proj4';
import { utmDef } from './clouds.js';

// SCL: 0 sin dato, 1 saturado, 3 sombra de nube, 8 nube media, 9 nube alta, 10 cirro, 11 nieve.
const SCL_BAD = new Uint8Array(16);
[1, 3, 8, 9, 10, 11].forEach((c) => (SCL_BAD[c] = 1));

export const MODES = {
  recent: { K: 1, M: 2, label: 'pasada despejada más reciente' },
  balanced: { K: 3, M: 4, label: 'promedio de las 3 pasadas despejadas más recientes' },
  clean: { K: 7, M: 7, label: 'mediana de hasta 7 pasadas despejadas' },
};

export function utmEpsgFor(lon, lat) {
  const zone = Math.min(60, Math.max(1, Math.floor((lon + 180) / 6) + 1));
  return (lat < 0 ? 32700 : 32600) + zone;
}

function defOf(epsg) {
  const code = `EPSG:${epsg}`;
  if (!proj4.defs(code)) proj4.defs(code, utmDef(epsg));
  return code;
}

const RES_STEPS = [10, 20, 40, 60, 80, 100, 120, 160, 200, 300, 400];

// Rejilla de salida en UTM a partir de un rectángulo geográfico [O, S, E, N].
export function planGrid(bboxLL, maxPx = 1500000, steps = RES_STEPS) {
  const [w, s, e, n] = bboxLL;
  const epsg = utmEpsgFor((w + e) / 2, (s + n) / 2);
  const code = defOf(epsg);
  const pts = [];
  for (let i = 0; i <= 4; i++) {
    for (let j = 0; j <= 4; j++) pts.push(proj4('EPSG:4326', code, [w + ((e - w) * i) / 4, s + ((n - s) * j) / 4]));
  }
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
  const area = (maxx - minx) * (maxy - miny);
  let res = steps.find((r) => area / (r * r) <= maxPx) || steps[steps.length - 1];
  const x0 = Math.floor(minx / res) * res;
  const y0 = Math.ceil(maxy / res) * res;
  const width = Math.max(8, Math.ceil((maxx - x0) / res));
  const height = Math.max(8, Math.ceil((y0 - miny) / res));
  return { epsg, res, x0, y0, width, height, bboxLL };
}

export function gridToLonLat(grid, px, py) {
  return proj4(defOf(grid.epsg), 'EPSG:4326', [grid.x0 + px * grid.res, grid.y0 - py * grid.res]);
}

// Coordenadas en el CRS de una escena de los centros de píxel de la rejilla,
// transformando una malla gruesa e interpolando (la proyección es casi afín en pocos km).
export function makeMapper(grid, epsg) {
  const { width: W, height: H, res, x0, y0 } = grid;
  if (epsg === grid.epsg) {
    return { same: true, at: (px, py) => [x0 + (px + 0.5) * res, y0 - (py + 0.5) * res] };
  }
  const from = defOf(grid.epsg);
  const to = defOf(epsg);
  const step = 32;
  const gw = Math.ceil(W / step) + 1;
  const gh = Math.ceil(H / step) + 1;
  const nx = new Float64Array(gw * gh);
  const ny = new Float64Array(gw * gh);
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      const [x, y] = proj4(from, to, [x0 + i * step * res, y0 - j * step * res]);
      nx[j * gw + i] = x;
      ny[j * gw + i] = y;
    }
  }
  return {
    same: false,
    at(px, py) {
      const fx = (px + 0.5) / step, fy = (py + 0.5) / step;
      const i = Math.min(gw - 2, Math.floor(fx)), j = Math.min(gh - 2, Math.floor(fy));
      const tx = fx - i, ty = fy - j;
      const a = j * gw + i, b = a + 1, c = a + gw, d = c + 1;
      return [
        (nx[a] * (1 - tx) + nx[b] * tx) * (1 - ty) + (nx[c] * (1 - tx) + nx[d] * tx) * ty,
        (ny[a] * (1 - tx) + ny[b] * tx) * (1 - ty) + (ny[c] * (1 - tx) + ny[d] * tx) * ty,
      ];
    },
  };
}

// Acumulador de observaciones despejadas por píxel (memoria acotada).
export class Accumulator {
  constructor(grid, modeKey, nb = 3) {
    this.nb = nb;
    const mode = MODES[modeKey] || MODES.balanced;
    this.grid = grid;
    this.K = mode.K;
    this.M = mode.M;
    this.modeKey = modeKey;
    const n = grid.width * grid.height;
    this.n = n;
    this.obs = new Uint16Array(n * this.M * nb);
    this.date = new Uint16Array(n * this.M);
    this.cnt = new Uint8Array(n);
    this.last = new Int32Array(n).fill(-1);
    this.dates = []; // índice de pasada -> fecha ISO
    this.used = new Set();
    this.seen = new Uint8Array(n); // el píxel tuvo dato (nublado o no) en alguna pasada
  }

  full() {
    let c = 0;
    for (let i = 0; i < this.n; i++) if (this.cnt[i] >= this.M) c++;
    return c / this.n;
  }

  coverage() {
    let c = 0;
    for (let i = 0; i < this.n; i++) if (this.cnt[i] > 0) c++;
    return c / this.n;
  }

  // Máscara de píxeles útiles de esta escena: despejados, con hueco libre y sin
  // observación de la misma pasada. scl: {data, w, h, x0, y1, res} en CRS de la escena.
  usefulMask(pass, mapper, scl, onlyEmpty = false) {
    const { width: W, height: H } = this.grid;
    // Dilata nube/sombra un píxel SCL (20 m): los bordes de nube escapan a la clasificación.
    const { data, w, h } = scl;
    const bad = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!SCL_BAD[data[y * w + x]]) continue;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx >= 0 && xx < w) bad[yy * w + xx] = 1;
          }
        }
      }
    }
    const mask = new Uint8Array(this.n);
    let useful = 0, valid = 0, clear = 0;
    for (let py = 0; py < H; py++) {
      for (let px = 0; px < W; px++) {
        const [tx, ty] = mapper.at(px, py);
        const sx = Math.floor((tx - scl.x0) / scl.res);
        const sy = Math.floor((scl.y1 - ty) / scl.res);
        if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
        const v = data[sy * w + sx];
        if (v === 0) continue;
        const i = py * W + px;
        valid++;
        this.seen[i] = 1;
        if (bad[sy * w + sx]) continue;
        clear++;
        if (this.cnt[i] >= this.M || this.last[i] === pass || (onlyEmpty && this.cnt[i] > 0)) continue;
        mask[i] = 1;
        useful++;
      }
    }
    return { mask, useful, valid, clear };
  }

  // bands: 3 ventanas {data, w, h, x0, y1, res, scale, offset}.
  add(pass, dateIso, mapper, mask, bands) {
    const { width: W, height: H } = this.grid;
    const M = this.M;
    const NB = this.nb;
    let added = 0;
    for (let py = 0; py < H; py++) {
      for (let px = 0; px < W; px++) {
        const i = py * W + px;
        if (!mask[i]) continue;
        const [tx, ty] = mapper.at(px, py);
        const vals = new Array(NB).fill(0);
        let ok = true;
        for (let b = 0; b < NB; b++) {
          const B = bands[b];
          const sx = Math.floor((tx - B.x0) / B.res);
          const sy = Math.floor((B.y1 - ty) / B.res);
          if (sx < 0 || sy < 0 || sx >= B.w || sy >= B.h) { ok = false; break; }
          const dn = B.data[sy * B.w + sx];
          if (!dn) { ok = false; break; }
          const r = (dn * B.scale + B.offset) * 10000;
          vals[b] = r < 1 ? 1 : r > 65535 ? 65535 : Math.round(r);
        }
        if (!ok) continue;
        const c = this.cnt[i];
        const o = (i * M + c) * NB;
        for (let b = 0; b < NB; b++) this.obs[o + b] = vals[b];
        this.date[i * M + c] = pass;
        this.cnt[i] = c + 1;
        this.last[i] = pass;
        added++;
      }
    }
    if (added) {
      this.dates[pass] = dateIso;
      this.used.add(pass);
    }
    return added;
  }

  // Test temporal y mezcla final.
  // La bruma y las sombras que escapan a la SCL se buscan por bloques de 16x16 px
  // (160 m a 10 m/px): una pasada se descarta en un bloque solo si el bloque entero
  // está más brumoso (índice HOT = azul - 0,5 rojo) o más oscuro que lo habitual.
  // Así una obra nueva o un techo brillante, que ocupan pocos píxeles, se conservan.
  // hazeBand/redBand: índices de banda (color natural: 2 y 0; infrarrojo: 2 y 1).
  finalize(hazeBand = 2, redBand = 0) {
    const { n, M, K, grid, nb: NB } = this;
    const W = grid.width;
    const BS = 16;
    const bw = Math.ceil(W / BS), bh = Math.ceil(grid.height / BS), nb = bw * bh;
    const passIds = [...this.used].sort((x, y) => x - y);
    const slot = new Map(passIds.map((p, i) => [p, i]));
    const np = passIds.length;
    const sumH = new Float32Array(np * nb), sumR = new Float32Array(np * nb), cntB = new Uint32Array(np * nb);
    const refHa = new Float32Array(n), refSa = new Float32Array(n);
    const hz = new Float32Array(M), sm = new Float32Array(M), tmp = new Float32Array(M);
    const med = (arr, len) => {
      for (let k = 0; k < len; k++) tmp[k] = arr[k];
      const t = tmp.subarray(0, len).sort();
      return len % 2 ? t[(len - 1) >> 1] : (t[len / 2 - 1] + t[len / 2]) / 2;
    };
    const load = (i, c) => {
      const base = i * M * NB;
      for (let k = 0; k < c; k++) {
        const o = base + k * NB;
        hz[k] = this.obs[o + hazeBand] - 0.5 * this.obs[o + redBand];
        sm[k] = this.obs[o] + this.obs[o + 1] + this.obs[o + 2];
      }
    };
    // 1) Referencias por píxel y promedios por (pasada, bloque).
    for (let i = 0; i < n; i++) {
      const c = this.cnt[i];
      if (c < 2) continue;
      load(i, c);
      const refH = c >= 3 ? med(hz, c) : Math.min(hz[0], hz[1]);
      const refS = c >= 3 ? med(sm, c) : 0;
      refHa[i] = refH;
      refSa[i] = refS;
      const blk = Math.floor(Math.floor(i / W) / BS) * bw + Math.floor((i % W) / BS);
      for (let k = 0; k < c; k++) {
        const q = slot.get(this.date[i * M + k]) * nb + blk;
        sumH[q] += Math.max(-500, Math.min(1500, hz[k] - refH));
        sumR[q] += refS ? Math.max(0, Math.min(2, sm[k] / refS)) : 1;
        cntB[q]++;
      }
    }
    const hazy = new Uint8Array(np * nb), dark = new Uint8Array(np * nb);
    for (let q = 0; q < np * nb; q++) {
      if (cntB[q] < 8) continue;
      if (sumH[q] / cntB[q] > 300) hazy[q] = 1; // +0,03 de reflectancia en todo el bloque
      if (sumR[q] / cntB[q] < 0.7) dark[q] = 1;
    }
    // 2) Selección y mezcla.
    const out = new Float32Array(n * NB);
    const valid = new Uint8Array(n);
    const newest = new Int32Array(n).fill(-1);
    const acc = new Int32Array(M);
    for (let i = 0; i < n; i++) {
      const c = this.cnt[i];
      if (!c) continue;
      const base = i * M * NB;
      let na = 0;
      if (c >= 2) {
        load(i, c);
        const blk = Math.floor(Math.floor(i / W) / BS) * bw + Math.floor((i % W) / BS);
        for (let k = 0; k < c; k++) {
          const q = slot.get(this.date[i * M + k]) * nb + blk;
          if (hazy[q] && hz[k] - refHa[i] > 150) continue;
          if (c >= 3 && dark[q] && sm[k] < 0.8 * refSa[i]) continue;
          acc[na++] = k;
        }
      }
      if (!na) {
        for (let k = 0; k < c; k++) acc[k] = k;
        na = c;
      }
      const take = Math.min(K, na);
      if (K >= 5 && take >= 3) {
        for (let b = 0; b < NB; b++) {
          for (let t = 0; t < take; t++) tmp[t] = this.obs[base + acc[t] * NB + b];
          out[i * NB + b] = med(tmp, take);
        }
      } else {
        for (let b = 0; b < NB; b++) {
          let sum = 0;
          for (let t = 0; t < take; t++) sum += this.obs[base + acc[t] * NB + b];
          out[i * NB + b] = sum / take;
        }
      }
      valid[i] = 1;
      newest[i] = this.date[i * M + acc[0]];
    }
    return { rgb: out, valid, newest, nb: NB };
  }
}

// ---------- Lectura de ventanas COG ----------
const tiffCache = new Map();
function openTiff(url, signal) {
  if (!tiffCache.has(url)) {
    const p = fromUrl(url, { allowFullFile: false }, signal);
    p.catch(() => tiffCache.delete(url));
    tiffCache.set(url, p);
    if (tiffCache.size > 80) tiffCache.delete(tiffCache.keys().next().value);
  }
  return tiffCache.get(url);
}

// Ventana de la escena que cubre la rejilla, alineada a la grilla de la escena.
async function sceneWindow(tile, grid, mapper, signal) {
  const tiff = await openTiff(tile.scl, signal);
  const img = await tiff.getImage();
  const [ulx, uly] = img.getOrigin();
  const ib = img.getBoundingBox();
  const { width: W, height: H } = grid;
  let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
  for (const [px, py] of [[0, 0], [W, 0], [0, H], [W, H], [W / 2, 0], [W / 2, H], [0, H / 2], [W, H / 2]]) {
    const [x, y] = mapper.at(px - 0.5, py - 0.5);
    minx = Math.min(minx, x); maxx = Math.max(maxx, x);
    miny = Math.min(miny, y); maxy = Math.max(maxy, y);
  }
  const step = Math.max(20, grid.res);
  const pad = step;
  let x0 = ulx + Math.floor((minx - pad - ulx) / step) * step;
  let x1 = ulx + Math.ceil((maxx + pad - ulx) / step) * step;
  let y1 = uly - Math.floor((uly - maxy - pad) / step) * step;
  let y0 = uly - Math.ceil((uly - miny + pad) / step) * step;
  x0 = Math.max(x0, ib[0]); x1 = Math.min(x1, ib[2]);
  y0 = Math.max(y0, ib[1]); y1 = Math.min(y1, ib[3]);
  if (x1 - x0 < step || y1 - y0 < step) return null;
  return { tiff, bbox: [x0, y0, x1, y1] };
}

async function readWindow(tiff, bbox, res, method, signal) {
  const w = Math.round((bbox[2] - bbox[0]) / res);
  const h = Math.round((bbox[3] - bbox[1]) / res);
  const ras = await tiff.readRasters({ bbox, width: w, height: h, resampleMethod: method, signal });
  return { data: ras[0], w, h, x0: bbox[0], y1: bbox[3], res };
}

function groupByPass(scenes) {
  const map = new Map();
  for (const s of scenes) {
    const k = `${s.dt.slice(0, 10)}|${s.platform}`;
    if (!map.has(k)) map.set(k, { key: k, dt: s.dt, tiles: [] });
    map.get(k).tiles.push(s);
  }
  return [...map.values()].sort((a, b) => (a.dt < b.dt ? 1 : -1));
}

export const BANDSETS = { rgb: ['red', 'green', 'blue'], infrared: ['nir', 'red', 'green'], rgbn: ['red', 'green', 'blue', 'nir'] };

// Recorre las pasadas (de la más nueva a la más vieja) y llena el acumulador.
// Devuelve estadísticas. onProgress({done, total, pass, coverage, msg}).
export async function accumulate(acc, scenes, { bandset = 'rgb', signal, onProgress, passOffset = 0, stopAt = 0.995, onlyEmpty = false, stopCoverage = 0 } = {}) {
  const keys = BANDSETS[bandset] || BANDSETS.rgb;
  const passes = groupByPass(scenes.filter((s) => keys.every((k) => s.bands[k])));
  const stats = { reviewed: 0, skippedCloudy: 0, read: 0, total: passes.length };
  const minUseful = Math.max(30, Math.round(acc.n * 0.002));
  for (let p = 0; p < passes.length; p++) {
    if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
    const pass = passes[p];
    const pIdx = passOffset + p;
    const day = pass.dt.slice(0, 10);
    stats.reviewed++;
    let usedHere = false;
    for (const tile of pass.tiles) {
      const mapper = makeMapper(acc.grid, tile.epsg);
      let win;
      try {
        win = await sceneWindow(tile, acc.grid, mapper, signal);
      } catch (e) {
        if (signal?.aborted) throw e;
        continue;
      }
      if (!win) continue;
      onProgress?.({ done: p, total: passes.length, coverage: acc.coverage(), msg: `${day}: leyendo máscara de nubes…` });
      const sclRes = Math.max(20, acc.grid.res);
      let scl;
      try {
        scl = await readWindow(win.tiff, win.bbox, sclRes, 'nearest', signal);
      } catch (e) {
        if (signal?.aborted) throw e;
        continue;
      }
      const um = acc.usefulMask(pIdx, mapper, scl, onlyEmpty);
      const pct = um.valid ? Math.round((um.clear / um.valid) * 100) : 0;
      if (um.useful < minUseful) {
        if (um.valid) stats.skippedCloudy++;
        onProgress?.({ done: p + 1, total: passes.length, coverage: acc.coverage(), msg: `${day}: ${pct}% despejado, no aporta` });
        continue;
      }
      onProgress?.({ done: p, total: passes.length, coverage: acc.coverage(), msg: `${day}: ${pct}% despejado, leyendo color…` });
      const method = acc.grid.res > 10 ? 'bilinear' : 'nearest';
      let bands;
      try {
        bands = await Promise.all(
          keys.map(async (k) => {
            const info = tile.bands[k];
            const t = await openTiff(info.href, signal);
            const w = await readWindow(t, win.bbox, acc.grid.res, method, signal);
            return { ...w, scale: info.scale, offset: info.offset };
          })
        );
      } catch (e) {
        if (signal?.aborted) throw e;
        continue;
      }
      const added = acc.add(pIdx, pass.dt, mapper, um.mask, bands);
      if (added) usedHere = true;
      stats.read++;
      // Cede el hilo para que la interfaz respire.
      await new Promise((r) => setTimeout(r, 0));
    }
    if (usedHere) onProgress?.({ done: p + 1, total: passes.length, coverage: acc.coverage(), msg: `${day}: incorporada` });
    if (stopCoverage ? acc.coverage() >= stopCoverage : acc.full() >= stopAt) break;
  }
  stats.passCount = passes.length;
  return stats;
}

// ---------- Color ----------
function percentile(hist, total, q) {
  const target = total * q;
  let s = 0;
  for (let i = 0; i < hist.length; i++) {
    s += hist[i];
    if (s >= target) return i;
  }
  return hist.length - 1;
}

// Convierte reflectancias (x10000) a RGBA de 8 bits.
// style: 'enhanced' (estiramiento por percentiles + saturación), 'natural' (fijo), 'infrared'.
// ch: índices de banda que van a rojo, verde y azul; nb: bandas por píxel.
export function toRGBA(result, n, style = 'enhanced', ch = [0, 1, 2]) {
  const { rgb, valid } = result;
  const NB = result.nb || 3;
  const out = new Uint8ClampedArray(n * 4);
  let lo = [0, 0, 0], hi = 2500, gamma = 0.8, sat = 1;
  if (style !== 'natural') {
    const hists = [new Uint32Array(4096), new Uint32Array(4096), new Uint32Array(4096)];
    let tot = 0;
    for (let i = 0; i < n; i++) {
      if (!valid[i]) continue;
      tot++;
      for (let b = 0; b < 3; b++) hists[b][Math.min(4095, Math.max(0, rgb[i * NB + ch[b]]) >> 2)]++;
    }
    if (tot > 50) {
      lo = hists.map((h) => percentile(h, tot, 0.005) * 4);
      const his = hists.map((h, b) => percentile(h, tot, 0.995) * 4 - lo[b]);
      hi = Math.max(300, ...his);
      gamma = style === 'infrared' ? 0.9 : 0.75;
      sat = style === 'infrared' ? 1 : 1.18;
    }
  }
  const lut = new Uint8Array(1025);
  for (let k = 0; k <= 1024; k++) lut[k] = Math.round(255 * Math.pow(k / 1024, gamma));
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (!valid[i]) continue;
    const q = i * NB;
    let r = Math.max(0, Math.min(1, (rgb[q + ch[0]] - lo[0]) / hi));
    let g = Math.max(0, Math.min(1, (rgb[q + ch[1]] - lo[1]) / hi));
    let b = Math.max(0, Math.min(1, (rgb[q + ch[2]] - lo[2]) / hi));
    r = lut[Math.round(r * 1024)]; g = lut[Math.round(g * 1024)]; b = lut[Math.round(b * 1024)];
    if (sat !== 1) {
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat;
    }
    out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = 255;
  }
  return out;
}

// Realce de bordes (máscara de desenfoque 3x3) sobre RGBA, respeta píxeles transparentes.
export function unsharp(data, w, h, amount = 0.6) {
  const src = new Uint8ClampedArray(data);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const o = (y * w + x) * 4;
      if (!src[o + 3]) continue;
      for (let c = 0; c < 3; c++) {
        let s = 0, k = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const q = ((y + dy) * w + (x + dx)) * 4;
            if (!src[q + 3]) continue;
            s += src[q + c];
            k++;
          }
        }
        const blur = s / k;
        data[o + c] = src[o + c] + amount * (src[o + c] - blur);
      }
    }
  }
  return data;
}

// Antigüedad (días) de la observación más reciente usada en cada píxel.
export function ageClasses(result, acc, refDate = new Date()) {
  const n = acc.n;
  const cls = new Uint8Array(n); // 0 sin dato, 1..5 por rango de días
  const counts = [0, 0, 0, 0, 0, 0];
  const dayMs = 86400000;
  const ageOf = new Map();
  for (const p of acc.used) ageOf.set(p, Math.floor((refDate - new Date(acc.dates[p])) / dayMs));
  for (let i = 0; i < n; i++) {
    const p = result.newest[i];
    let c = 0;
    if (p >= 0) {
      const a = ageOf.get(p) ?? 999;
      c = a <= 7 ? 1 : a <= 15 ? 2 : a <= 30 ? 3 : a <= 60 ? 4 : 5;
    }
    cls[i] = c;
    counts[c]++;
  }
  return { cls, counts };
}
