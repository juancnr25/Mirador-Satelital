// Búsqueda de escenas en catálogos STAC públicos (sin clave).
// Óptico: Sentinel-2 L2A en Earth Search (Element 84, AWS).
// Radar: Sentinel-1 RTC en Microsoft Planetary Computer.
const E84 = 'https://earth-search.aws.element84.com/v1/search';
const PC = 'https://planetarycomputer.microsoft.com/api/stac/v1/search';

async function postJSON(url, body, signal) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  if (!r.ok) throw new Error(`Catálogo respondió ${r.status}`);
  return r.json();
}

// Sigue la paginación STAC (POST con token "next") hasta maxItems.
async function searchAll(url, body, signal, maxItems) {
  let page = await postJSON(url, body, signal);
  const feats = [...(page.features || [])];
  let guard = 0;
  while (feats.length < maxItems && guard++ < 5) {
    const next = (page.links || []).find((l) => l.rel === 'next');
    if (!next) break;
    if ((next.method || 'GET').toUpperCase() === 'POST') {
      const nb = next.merge ? { ...body, ...(next.body || {}) } : next.body || body;
      page = await postJSON(next.href, nb, signal);
    } else {
      const r = await fetch(next.href, { signal });
      if (!r.ok) break;
      page = await r.json();
    }
    feats.push(...(page.features || []));
  }
  return feats.slice(0, maxItems);
}

function dateRange(days) {
  const end = new Date();
  const start = new Date(end.getTime() - days * 86400000);
  return `${start.toISOString().slice(0, 19)}Z/..`;
}

function epsgOf(props, asset) {
  const v = props['proj:epsg'] ?? asset?.['proj:epsg'] ?? props['proj:code'] ?? asset?.['proj:code'];
  if (typeof v === 'number') return v;
  if (typeof v === 'string') {
    const m = v.match(/(\d{4,5})$/);
    if (m) return Number(m[1]);
  }
  return null;
}

function shortPlatform(p = '') {
  const m = p.match(/sentinel-?(\d)([a-d])/i);
  return m ? `S${m[1]}${m[2].toUpperCase()}` : p.toUpperCase();
}

// Escala y desplazamiento de reflectancia de una banda (raster:bands del STAC).
function bandInfo(asset, collection) {
  if (!asset?.href) return null;
  const rb = asset['raster:bands']?.[0] || {};
  const scale = typeof rb.scale === 'number' ? rb.scale : 0.0001;
  const offset = typeof rb.offset === 'number' ? rb.offset : collection === 'sentinel-2-c1-l2a' ? -0.1 : 0;
  return { href: asset.href, scale, offset };
}

function normOptical(f, collection) {
  const p = f.properties || {};
  const a = f.assets || {};
  const tileMatch = f.id.match(/_T?(\d{2}[A-Z]{3})_/);
  return {
    id: f.id,
    collection,
    dt: p.datetime,
    platform: shortPlatform(p.platform || f.id.slice(0, 3)),
    cc: typeof p['eo:cloud_cover'] === 'number' ? p['eo:cloud_cover'] : null,
    epsg: epsgOf(p, a.visual),
    tile: tileMatch ? tileMatch[1] : '',
    visual: a.visual?.href,
    scl: a.scl?.href,
    red: a.red?.href,
    green: a.green?.href,
    nir: a.nir?.href,
    bands: {
      red: bandInfo(a.red, collection),
      green: bandInfo(a.green, collection),
      blue: bandInfo(a.blue, collection),
      nir: bandInfo(a.nir, collection),
    },
    thumb: a.thumbnail?.href || a.preview?.href,
    bbox: f.bbox,
    updated: p.updated || p.created || '',
  };
}

export async function searchOptical({ lon, lat, days, maxCloud, collection, signal }) {
  const body = {
    intersects: { type: 'Point', coordinates: [lon, lat] },
    datetime: dateRange(days),
    limit: 100,
    sortby: [{ field: 'properties.datetime', direction: 'desc' }],
  };
  if (maxCloud < 100) body.query = { 'eo:cloud_cover': { lte: maxCloud } };

  const order = collection === 'auto' ? ['sentinel-2-c1-l2a', 'sentinel-2-l2a'] : [collection];
  let lastErr;
  for (const col of order) {
    try {
      const feats = await searchAll(E84, { ...body, collections: [col] }, signal, 300);
      if (!feats.length && col !== order[order.length - 1]) continue;
      // Quita duplicados (reprocesos): misma tesela y misma fecha, se queda el más nuevo.
      const byKey = new Map();
      for (const f of feats) {
        const it = normOptical(f, col);
        if (!it.visual || !it.scl) continue;
        const k = `${it.tile}|${it.dt.slice(0, 16)}`;
        const prev = byKey.get(k);
        if (!prev || it.updated > prev.updated) byKey.set(k, it);
      }
      return [...byKey.values()];
    } catch (e) {
      if (signal?.aborted) throw e;
      lastErr = e;
    }
  }
  if (lastErr) throw lastErr;
  return [];
}

// Escenas Sentinel-2 que tocan un rectángulo [oeste, sur, este, norte] entre dos fechas ISO.
export async function searchArea({ bbox, start, end, collection = 'auto', signal }) {
  const body = {
    bbox,
    datetime: `${start}/${end}`,
    limit: 100,
    sortby: [{ field: 'properties.datetime', direction: 'desc' }],
  };
  const order = collection === 'auto' ? ['sentinel-2-c1-l2a', 'sentinel-2-l2a'] : [collection];
  let lastErr;
  for (const col of order) {
    try {
      const feats = await searchAll(E84, { ...body, collections: [col] }, signal, 500);
      if (!feats.length && col !== order[order.length - 1]) continue;
      const byKey = new Map();
      for (const f of feats) {
        const it = normOptical(f, col);
        if (!it.scl || !it.bands.red || !it.bands.green || !it.bands.blue) continue;
        const k = `${it.tile}|${it.dt.slice(0, 16)}`;
        const prev = byKey.get(k);
        if (!prev || it.updated > prev.updated) byKey.set(k, it);
      }
      return [...byKey.values()].sort((a, b) => (a.dt < b.dt ? 1 : -1));
    } catch (e) {
      if (signal?.aborted) throw e;
      lastErr = e;
    }
  }
  if (lastErr) throw lastErr;
  return [];
}

export async function searchRadar({ lon, lat, days, signal }) {
  const body = {
    collections: ['sentinel-1-rtc'],
    intersects: { type: 'Point', coordinates: [lon, lat] },
    datetime: dateRange(days),
    limit: 100,
    sortby: [{ field: 'properties.datetime', direction: 'desc' }],
  };
  const feats = await searchAll(PC, body, signal, 200);
  return feats.map((f) => {
    const p = f.properties || {};
    const pols = p['sar:polarizations'] || [];
    return {
      id: f.id,
      dt: p.datetime,
      platform: shortPlatform(p.platform || f.id.slice(0, 3)),
      orbit: p['sat:orbit_state'] || '',
      hasVH: !!f.assets?.vh,
      pols,
      bbox: f.bbox,
    };
  });
}

// Agrupa teselas del mismo paso del satélite (misma fecha UTC y misma plataforma).
export function groupPasses(items, kind) {
  const map = new Map();
  for (const it of items) {
    const key = `${it.dt.slice(0, 10)}|${it.platform}${kind === 's1' ? '|' + it.orbit : ''}`;
    if (!map.has(key)) map.set(key, { key, kind, dt: it.dt, platform: it.platform, orbit: it.orbit, tiles: [] });
    const pass = map.get(key);
    pass.tiles.push(it);
    if (it.dt > pass.dt) pass.dt = it.dt;
  }
  return [...map.values()].sort((a, b) => (a.dt < b.dt ? 1 : -1));
}
