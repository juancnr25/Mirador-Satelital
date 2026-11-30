// Superresolución opcional con IA: SEN2SRLite (ESA OpenSR, licencia MIT),
// Sentinel-2 RGBN de 10 m a 2,5 m, ejecutada en el dispositivo con ONNX Runtime Web.
// El detalle fino que agrega es una estimación del modelo.
const BASE = typeof location !== 'undefined' ? new URL('./', location.href).href : './';
let ortPromise, sessionPromise, infoPromise;

export function modelInfo() {
  if (!infoPromise) {
    infoPromise = fetch(`${BASE}models/sen2sr_export.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (j?.result ? j : null))
      .catch(() => null);
  }
  return infoPromise;
}

function loadOrt() {
  if (!ortPromise) {
    ortPromise = new Promise((resolve, reject) => {
      if (window.ort) return resolve(window.ort);
      const s = document.createElement('script');
      s.src = `${BASE}ort/ort.wasm.min.js`;
      s.onload = () => resolve(window.ort);
      s.onerror = () => {
        ortPromise = null;
        reject(new Error('No se pudo cargar el motor de IA'));
      };
      document.head.appendChild(s);
    }).then((ort) => {
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmPaths = { mjs: `${BASE}ort/ort-wasm-simd-threaded.js`, wasm: `${BASE}ort/ort-wasm-simd-threaded.wasm` };
      return ort;
    });
  }
  return ortPromise;
}

async function session() {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const ort = await loadOrt();
      const r = await fetch(`${BASE}models/sen2sr_rgbn_x4.onnx`);
      if (!r.ok) throw new Error('Modelo de IA no disponible');
      const buf = await r.arrayBuffer();
      return ort.InferenceSession.create(buf, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
    })().catch((e) => {
      sessionPromise = null;
      throw e;
    });
  }
  return sessionPromise;
}

// ---------- Restricción de Fourier (si el modelo se exportó sin ella) ----------
// Conserva las frecuencias bajas de la imagen original ampliada y toma de la IA
// solo las altas: los colores y formas grandes siguen siendo los del satélite.
function fft1d(re, im, inv) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inv ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}

function fft2(re, im, N, inv) {
  const r = new Float64Array(N), i2 = new Float64Array(N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) { r[x] = re[y * N + x]; i2[x] = im[y * N + x]; }
    fft1d(r, i2, inv);
    for (let x = 0; x < N; x++) { re[y * N + x] = r[x]; im[y * N + x] = i2[x]; }
  }
  for (let x = 0; x < N; x++) {
    for (let y = 0; y < N; y++) { r[y] = re[y * N + x]; i2[y] = im[y * N + x]; }
    fft1d(r, i2, inv);
    for (let y = 0; y < N; y++) { re[y * N + x] = r[y]; im[y * N + x] = i2[y]; }
  }
}

// Interpolación bicúbica 128 -> 512 de una banda.
export function bicubicUp(src, n, f, A = -0.5) {
  const N = n * f;
  const out = new Float32Array(N * N);
  const w = (t) => {
    const a = A, x = Math.abs(t);
    return x <= 1 ? (a + 2) * x ** 3 - (a + 3) * x ** 2 + 1 : x < 2 ? a * x ** 3 - 5 * a * x ** 2 + 8 * a * x - 4 * a : 0;
  };
  const at = (x, y) => src[Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))];
  for (let Y = 0; Y < N; Y++) {
    const sy = (Y + 0.5) / f - 0.5, y0 = Math.floor(sy), ty = sy - y0;
    for (let X = 0; X < N; X++) {
      const sx = (X + 0.5) / f - 0.5, x0 = Math.floor(sx), tx = sx - x0;
      let v = 0;
      for (let m = -1; m <= 2; m++) {
        const wy = w(m - ty);
        for (let k = -1; k <= 2; k++) v += at(x0 + k, y0 + m) * w(k - tx) * wy;
      }
      out[Y * N + X] = v;
    }
  }
  return out;
}

let maskPromise;
function lowPassMask() {
  if (!maskPromise) maskPromise = fetch(`${BASE}models/sen2sr_lowpass.bin`).then((r) => r.arrayBuffer()).then((b) => new Float32Array(b));
  return maskPromise;
}

export function applyConstraint(lrTile, srTile, mask, n, f) {
  const N = n * f;
  const shift = (k) => (k + N / 2) % N; // fftshift
  for (let b = 0; b < 4; b++) {
    const up = bicubicUp(lrTile.subarray(b * n * n, (b + 1) * n * n), n, f);
    const sr = srTile.subarray(b * N * N, (b + 1) * N * N);
    const ar = Float64Array.from(sr), ai = new Float64Array(N * N);
    const br = Float64Array.from(up), bi = new Float64Array(N * N);
    fft2(ar, ai, N, false);
    fft2(br, bi, N, false);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const m = mask[shift(y) * N + shift(x)];
        const q = y * N + x;
        ar[q] = br[q] * m + ar[q] * (1 - m);
        ai[q] = bi[q] * m + ai[q] * (1 - m);
      }
    }
    fft2(ar, ai, N, true);
    for (let q = 0; q < N * N; q++) sr[q] = ar[q];
  }
}

// result: salida de Accumulator.finalize con 4 bandas (R, G, B, NIR) x10000.
export async function superResolve(result, grid, { signal, onProgress } = {}) {
  const info = await modelInfo();
  if (!info) throw new Error('El modelo de IA todavía no está instalado en la app');
  const sess = await session();
  const needConstraint = info.result.variant === 'core';
  const mask = needConstraint ? await lowPassMask() : null;
  const P = 128, F = 4, OV = 32, NB = 4;
  const W0 = grid.width, H0 = grid.height;
  const W = Math.max(P, W0), H = Math.max(P, H0);
  // Entrada con huecos rellenos por la media y bordes replicados.
  const mean = [0, 0, 0, 0];
  let cnt = 0;
  for (let i = 0; i < W0 * H0; i++) {
    if (!result.valid[i]) continue;
    cnt++;
    for (let b = 0; b < NB; b++) mean[b] += result.rgb[i * NB + b];
  }
  for (let b = 0; b < NB; b++) mean[b] = cnt ? mean[b] / cnt : 500;
  const X = new Float32Array(NB * W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = Math.min(y, H0 - 1) * W0 + Math.min(x, W0 - 1);
      for (let b = 0; b < NB; b++) X[b * W * H + y * W + x] = (result.valid[i] ? result.rgb[i * NB + b] : mean[b]) / 10000;
    }
  }
  const starts = (len) => {
    const s = [];
    for (let p = 0; ; p += P - OV) {
      if (p + P >= len) {
        s.push(len - P);
        break;
      }
      s.push(p);
    }
    return [...new Set(s)];
  };
  const xs = starts(W), ys = starts(H);
  const W4 = W0 * F, H4 = H0 * F;
  const out = new Float32Array(W4 * H4 * NB);
  const total = xs.length * ys.length;
  let done = 0;
  const tile = new Float32Array(NB * P * P);
  for (const ty of ys) {
    for (const tx of xs) {
      if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
      for (let b = 0; b < NB; b++)
        for (let y = 0; y < P; y++) tile.set(X.subarray(b * W * H + (ty + y) * W + tx, b * W * H + (ty + y) * W + tx + P), b * P * P + y * P);
      const feeds = { lr: new window.ort.Tensor('float32', tile, [1, NB, P, P]) };
      const res = await sess.run(feeds);
      const sr = res[sess.outputNames[0]].data;
      const srTile = Float32Array.from(sr);
      for (let q = 0; q < srTile.length; q++) if (srTile[q] < 0) srTile[q] = 0;
      if (needConstraint) applyConstraint(tile, srTile, mask, P, F);
      // Solo el centro de cada tesela (bordes de solape fuera).
      const cx0 = tx === 0 ? 0 : OV / 2, cy0 = ty === 0 ? 0 : OV / 2;
      const cx1 = tx + P >= W ? P : P - OV / 2, cy1 = ty + P >= H ? P : P - OV / 2;
      const N = P * F;
      for (let y = cy0 * F; y < cy1 * F; y++) {
        const oy = ty * F + y;
        if (oy >= H4) continue;
        for (let x = cx0 * F; x < cx1 * F; x++) {
          const ox = tx * F + x;
          if (ox >= W4) continue;
          const o = (oy * W4 + ox) * NB;
          for (let b = 0; b < NB; b++) out[o + b] = srTile[b * N * N + y * N + x] * 10000;
        }
      }
      done++;
      onProgress?.(done, total);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  const valid = new Uint8Array(W4 * H4);
  for (let y = 0; y < H4; y++) for (let x = 0; x < W4; x++) valid[y * W4 + x] = result.valid[Math.floor(y / F) * W0 + Math.floor(x / F)];
  return {
    result: { rgb: out, valid, nb: NB },
    grid: { ...grid, res: grid.res / F, width: W4, height: H4 },
    variant: info.result.variant,
  };
}
