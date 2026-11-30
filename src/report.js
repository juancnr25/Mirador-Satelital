// Lámina para informes: imagen con grilla UTM, escala, norte, lugares,
// mapa de antigüedad del dato y ficha técnica. También GeoTIFF georreferenciado.
import { writeArrayBuffer } from 'geotiff';
import { unsharp, gridToLonLat } from './composite.js';

export const AGE_COLORS = ['#9ca3af', '#0f766e', '#14b8a6', '#a3e635', '#facc15', '#f97316'];
export const AGE_LABELS = ['Sin dato despejado', '0 a 7 días', '8 a 15 días', '16 a 30 días', '31 a 60 días', 'Más de 60 días'];

function hexRGB(h) {
  const v = parseInt(h.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

// Imagen base a resolución nativa; los huecos sin dato se rayan en gris.
export function imageCanvas(rgba, w, h) {
  const data = new Uint8ClampedArray(rgba);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (data[o + 3]) continue;
      const stripe = (x + y) % 8 < 2;
      data[o] = stripe ? 140 : 214;
      data[o + 1] = stripe ? 146 : 218;
      data[o + 2] = stripe ? 156 : 224;
      data[o + 3] = 255;
    }
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0);
  return c;
}

// Versión mejorada: realce de bordes leve y, si se pide, remuestreo 2x con nitidez.
export function enhancedCanvas(base, upscale) {
  const f = upscale ? 2 : 1;
  const w = base.width * f, h = base.height * f;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(base, 0, 0, w, h);
  const id = ctx.getImageData(0, 0, w, h);
  unsharp(id.data, w, h, upscale ? 0.85 : 0.45);
  ctx.putImageData(id, 0, 0);
  return c;
}

export function ageCanvas(cls, w, h) {
  const cols = AGE_COLORS.map(hexRGB);
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const [r, g, b] = cols[cls[i]];
    data[i * 4] = r; data[i * 4 + 1] = g; data[i * 4 + 2] = b; data[i * 4 + 3] = 255;
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0);
  return c;
}

function niceStep(span, target) {
  const raw = span / target;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= raw) return m * p;
  return 10 * p;
}

function fmtDist(m) {
  return m >= 1000 ? `${(m / 1000).toLocaleString('es-PE', { maximumFractionDigits: 1 })} km` : `${m} m`;
}

function wrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

// meta: { title, org, note, subtitle, rows: [[etiqueta, valor]], attribution, generated }
export function drawSheet({ img, grid, places = [], age, ageCounts, meta }) {
  const W = 2400, M = 64, LEFT = 150;
  // Medición previa del pie para calcular el alto total.
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = `24px ${FONT}`;
  const colW = W - 2 * M - 520;
  const rowLines = meta.rows.map(([k, v]) => {
    probe.font = `bold 24px ${FONT}`;
    const kw = probe.measureText(k + ': ').width;
    probe.font = `24px ${FONT}`;
    return { k, kw, lines: wrap(probe, v, colW - kw) };
  });
  probe.font = `italic 24px ${FONT}`;
  const noteLines = meta.note ? wrap(probe, meta.note, colW) : [];
  const footTextH = rowLines.reduce((a, r) => a + r.lines.length * 34, 0) + (noteLines.length ? noteLines.length * 34 + 16 : 0);

  const maxIW = W - M - LEFT - 30;
  const maxIH = 1550;
  const s = Math.min(maxIW / img.width, maxIH / img.height);
  const dw = Math.round(img.width * s), dh = Math.round(img.height * s);
  const ix = LEFT + Math.round((maxIW - dw) / 2), iy = 210;
  const footTop = iy + dh + 110;
  const ageSide = 400;
  const ageH = age ? Math.round(ageSide * Math.min(1, age.height / age.width)) : 0;
  const footH = Math.max(footTextH, ageH + 50 + 6 * 30);
  const H = footTop + footH + 110;

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, W, 12);

  // Encabezado
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#111827';
  ctx.font = `bold 54px ${FONT}`;
  ctx.textAlign = 'left';
  const titleMax = W - 2 * M - 640;
  let title = meta.title || 'Imagen satelital';
  while (ctx.measureText(title).width > titleMax && title.length > 8) title = title.slice(0, -2);
  if (title !== (meta.title || 'Imagen satelital')) title += '…';
  ctx.fillText(title, M, 92);
  ctx.font = `28px ${FONT}`;
  ctx.fillStyle = '#4b5563';
  ctx.fillText(meta.subtitle, M, 140);
  ctx.textAlign = 'right';
  if (meta.org) {
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillStyle = '#111827';
    ctx.fillText(meta.org, W - M, 88);
  }
  ctx.font = `22px ${FONT}`;
  ctx.fillStyle = '#6b7280';
  ctx.fillText(meta.generated, W - M, meta.org ? 128 : 92);
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(M, 168, W - 2 * M, 2);

  // Imagen
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, ix, iy, dw, dh);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 3;
  ctx.strokeRect(ix - 1.5, iy - 1.5, dw + 3, dh + 3);

  // Grilla UTM: marcas en los cuatro bordes y etiquetas arriba e izquierda.
  const spanX = grid.width * grid.res, spanY = grid.height * grid.res;
  const step = niceStep(Math.max(spanX, spanY), 5);
  const pxPerM = dw / spanX;
  ctx.font = `20px ${FONT}`;
  ctx.fillStyle = '#374151';
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2;
  const dec = step % 1000 === 0 ? 0 : step % 100 === 0 ? 1 : 2;
  ctx.textAlign = 'center';
  for (let e = Math.ceil(grid.x0 / step) * step; e <= grid.x0 + spanX; e += step) {
    const x = ix + (e - grid.x0) * pxPerM;
    ctx.beginPath();
    ctx.moveTo(x, iy - 14); ctx.lineTo(x, iy);
    ctx.moveTo(x, iy + dh); ctx.lineTo(x, iy + dh + 14);
    ctx.stroke();
    ctx.fillText(`${(e / 1000).toFixed(dec)} km E`, x, iy - 22);
  }
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let nth = Math.ceil((grid.y0 - spanY) / step) * step; nth <= grid.y0; nth += step) {
    const y = iy + (grid.y0 - nth) * pxPerM;
    ctx.beginPath();
    ctx.moveTo(ix - 14, y); ctx.lineTo(ix, y);
    ctx.moveTo(ix + dw, y); ctx.lineTo(ix + dw + 14, y);
    ctx.stroke();
    ctx.fillText(`${(nth / 1000).toFixed(dec)} km N`, ix - 20, y);
  }
  ctx.textBaseline = 'alphabetic';

  // Esquinas en grados
  const [swLon, swLat] = gridToLonLat(grid, 0, grid.height);
  const [neLon, neLat] = gridToLonLat(grid, grid.width, 0);
  ctx.font = `20px ${FONT}`;
  ctx.fillStyle = '#6b7280';
  ctx.textAlign = 'left';
  ctx.fillText(`SO ${swLat.toFixed(5)}°, ${swLon.toFixed(5)}°`, ix, iy + dh + 42);
  ctx.textAlign = 'right';
  ctx.fillText(`NE ${neLat.toFixed(5)}°, ${neLon.toFixed(5)}°`, ix + dw, iy + dh + 42);

  // Lugares
  ctx.save();
  ctx.beginPath();
  ctx.rect(ix, iy, dw, dh);
  ctx.clip();
  for (const p of places) {
    const x = ix + p.px * s, y = iy + p.py * s;
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#f59e0b';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#111827';
    ctx.stroke();
    ctx.font = `bold 26px ${FONT}`;
    ctx.textAlign = x > ix + dw - 300 ? 'right' : 'left';
    const tx = ctx.textAlign === 'right' ? x - 18 : x + 18;
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.strokeStyle = 'rgba(255,255,255,.92)';
    ctx.strokeText(p.name, tx, y + 9);
    ctx.fillStyle = '#111827';
    ctx.fillText(p.name, tx, y + 9);
  }
  ctx.restore();

  // Norte
  const nx = ix + dw - 70, ny = iy + 80;
  ctx.beginPath();
  ctx.arc(nx, ny, 50, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  ctx.fill();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(nx, ny - 36); ctx.lineTo(nx + 16, ny + 18); ctx.lineTo(nx, ny + 8); ctx.closePath();
  ctx.fillStyle = '#111827';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(nx, ny - 36); ctx.lineTo(nx - 16, ny + 18); ctx.lineTo(nx, ny + 8); ctx.closePath();
  ctx.fillStyle = '#9ca3af';
  ctx.fill();
  ctx.font = `bold 22px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#111827';
  ctx.fillText('N', nx, ny + 42);

  // Escala gráfica
  const total = niceStep(spanX * 0.28, 1);
  const segs = 4;
  const sw = total * pxPerM;
  const bx = ix + 28, by = iy + dh - 70;
  ctx.fillStyle = 'rgba(255,255,255,.92)';
  ctx.fillRect(bx - 16, by - 40, sw + 32 + 70, 82);
  for (let k = 0; k < segs; k++) {
    ctx.fillStyle = k % 2 ? '#ffffff' : '#111827';
    ctx.fillRect(bx + (sw / segs) * k, by, sw / segs, 14);
  }
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, sw, 14);
  ctx.font = `20px ${FONT}`;
  ctx.fillStyle = '#111827';
  ctx.textAlign = 'center';
  ctx.fillText('0', bx, by - 10);
  ctx.fillText(fmtDist(total / 2), bx + sw / 2, by - 10);
  ctx.textAlign = 'left';
  ctx.fillText(fmtDist(total), bx + sw - 6, by - 10);
  ctx.fillText(`1 px = ${grid.res} m`, bx, by + 36);

  // Ficha técnica
  let y = footTop;
  ctx.textAlign = 'left';
  for (const r of rowLines) {
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillStyle = '#111827';
    ctx.fillText(r.k + ':', M, y);
    ctx.font = `24px ${FONT}`;
    ctx.fillStyle = '#374151';
    r.lines.forEach((l, i) => ctx.fillText(l, M + r.kw, y + i * 34));
    y += r.lines.length * 34;
  }
  if (noteLines.length) {
    y += 16;
    ctx.font = `italic 24px ${FONT}`;
    ctx.fillStyle = '#111827';
    noteLines.forEach((l, i) => ctx.fillText(l, M, y + i * 34));
  }

  // Antigüedad del dato
  if (age) {
    const ax = W - M - ageSide, ay = footTop - 6;
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillStyle = '#111827';
    ctx.fillText('Antigüedad del dato por píxel', ax, ay);
    const aw = Math.round(ageSide * Math.min(1, age.width / age.height));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(age, ax, ay + 14, aw, ageH);
    ctx.imageSmoothingEnabled = true;
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ax, ay + 14, aw, ageH);
    const tot = ageCounts.reduce((a, b) => a + b, 0) || 1;
    let ly = ay + 14 + ageH + 36;
    ctx.font = `20px ${FONT}`;
    for (const k of [1, 2, 3, 4, 5, 0]) {
      if (!ageCounts[k]) continue;
      ctx.fillStyle = AGE_COLORS[k];
      ctx.fillRect(ax, ly - 16, 22, 18);
      ctx.fillStyle = '#374151';
      ctx.fillText(`${AGE_LABELS[k]} · ${((ageCounts[k] / tot) * 100).toLocaleString('es-PE', { maximumFractionDigits: 1 })}%`, ax + 32, ly);
      ly += 30;
    }
  }

  // Pie
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(M, H - 70, W - 2 * M, 2);
  ctx.font = `19px ${FONT}`;
  ctx.fillStyle = '#6b7280';
  ctx.textAlign = 'left';
  ctx.fillText(meta.attribution, M, H - 34);
  return c;
}

export function canvasBlob(canvas, type = 'image/png', q = 0.92) {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo crear la imagen'))), type, q));
}

// GeoTIFF RGB de 8 bits en UTM (abre en QGIS, ArcGIS y Google Earth Pro).
export function geotiffBlob(rgba, grid) {
  const n = grid.width * grid.height;
  const rgb = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    rgb[i * 3] = rgba[i * 4];
    rgb[i * 3 + 1] = rgba[i * 4 + 1];
    rgb[i * 3 + 2] = rgba[i * 4 + 2];
  }
  const buf = writeArrayBuffer(rgb, {
    width: grid.width,
    height: grid.height,
    SamplesPerPixel: 3,
    BitsPerSample: [8, 8, 8],
    PhotometricInterpretation: 2,
    ModelPixelScale: [grid.res, grid.res, 0],
    ModelTiepoint: [0, 0, 0, grid.x0, grid.y0, 0],
    GTModelTypeGeoKey: 1,
    GTRasterTypeGeoKey: 1,
    ProjectedCSTypeGeoKey: grid.epsg,
  });
  return new Blob([buf], { type: 'image/tiff' });
}
