import Map from 'ol/Map.js';
import View from 'ol/View.js';
import TileLayer from 'ol/layer/Tile.js';
import WebGLTileLayer from 'ol/layer/WebGLTile.js';
import VectorLayer from 'ol/layer/Vector.js';
import VectorSource from 'ol/source/Vector.js';
import XYZ from 'ol/source/XYZ.js';
import OSM from 'ol/source/OSM.js';
import GeoTIFF from 'ol/source/GeoTIFF.js';
import Feature from 'ol/Feature.js';
import Point from 'ol/geom/Point.js';
import { circular } from 'ol/geom/Polygon.js';
import { Style, Stroke, Fill, Circle as CircleStyle } from 'ol/style.js';
import { fromLonLat, toLonLat, get as getProjection } from 'ol/proj.js';
import { register } from 'ol/proj/proj4.js';
import { getRenderPixel } from 'ol/render.js';
import { defaults as defaultControls, ScaleLine } from 'ol/control.js';
import proj4 from 'proj4';
import ImageLayer from 'ol/layer/Image.js';
import Static from 'ol/source/ImageStatic.js';
import { fromExtent } from 'ol/geom/Polygon.js';
import { transformExtent } from 'ol/proj.js';

import { placesRepo, kv, cloudCache, reportsRepo } from './db.js';
import { searchOptical, searchRadar, groupPasses, searchArea } from './stac.js';
import { planGrid, Accumulator, accumulate, toRGBA, ageClasses, MODES } from './composite.js';
import { imageCanvas, enhancedCanvas, ageCanvas, drawSheet, canvasBlob, geotiffBlob } from './report.js';
import { saveBlob, shareBlob } from './save.js';
import { waybackItems, latestItem, localItems, tileTemplate, metaAt, pickZoom, renderArea } from './wayback.js';
import { modelInfo, superResolve } from './sr.js';
import { analyzeTile, utmDef, makeQueue } from './clouds.js';

// ---------- Estado ----------
const PRESETS = [
  { id: 'malvinas', name: 'Malvinas (Lote 88)', lat: -11.839661, lon: -72.945552, preset: true },
  { id: 'iquitos', name: 'Iquitos', lat: -3.7491, lon: -73.2538, preset: true },
  { id: 'lima', name: 'Lima', lat: -12.0464, lon: -77.0428, preset: true },
];

const DEFAULT_SETTINGS = {
  days: 60,
  radius: 2000,
  maxAnalyze: 30,
  minClear: 80,
  maxCloud: 100,
  collection: 'auto',
  haptics: true,
};

const S = {
  settings: { ...DEFAULT_SETTINGS },
  places: [],
  place: null,
  tab: 's2',
  sort: 'recent',
  passes: { s2: [], s1: [] },
  slotA: null,
  slotB: null,
  mode: 'natural',
  base: 'esri',
  gibs: { on: false, date: yesterdayUTC(), layer: 'VIIRS_NOAA20_CorrectedReflectance_TrueColor' },
  swipe: 50,
  abort: null,
  offlineList: false,
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

function yesterdayUTC() {
  return new Date(Date.now() - 86400000).toISOString().slice(0, 10);
}

// ---------- Haptica ----------
function buzz(ms = 8) {
  if (S.settings.haptics && navigator.vibrate) navigator.vibrate(ms);
}
document.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, select, .card, label.switch, input[type=range], input[type=checkbox], input[type=radio]')) buzz(8);
});
document.addEventListener('input', (e) => {
  if (e.target.matches('input[type=text], input[type=search], input[type=number], textarea')) buzz(4);
});

// ---------- Toast ----------
let toastTimer;
function toast(msg, ms = 2800) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

// ---------- Proyecciones ----------
function ensureProj(epsg) {
  const code = `EPSG:${epsg}`;
  if (!getProjection(code)) {
    proj4.defs(code, utmDef(epsg));
    register(proj4);
  }
}

// ---------- Mapa ----------
const ESRI_ATTR = 'Fondo: Esri, Maxar, Earthstar Geographics (fecha variable)';
const S2_ATTR = 'Contiene datos Copernicus Sentinel modificados (ESA) vía Earth Search';
const S1_ATTR = 'Contiene datos Copernicus Sentinel-1 modificados (ESA) vía Microsoft Planetary Computer';

const baseLayers = {
  esri: new TileLayer({
    source: new XYZ({
      // blankTile=false: donde Esri no tiene imagen responde 404 y el mapa
      // amplía la tesela del nivel anterior en vez de "Map data not yet available".
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false',
      maxZoom: 19,
      crossOrigin: 'anonymous',
      attributions: ESRI_ATTR,
    }),
    zIndex: 0,
    preload: 4,
  }),
  osm: new TileLayer({ source: new OSM({ crossOrigin: 'anonymous' }), zIndex: 0, visible: false }),
  wayback: new TileLayer({ zIndex: 0, visible: false, preload: 4 }),
};

const labelsLayer = new TileLayer({
  source: new XYZ({
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 19,
    crossOrigin: 'anonymous',
  }),
  zIndex: 50,
  visible: false,
});

const gibsLayer = new TileLayer({ zIndex: 5, visible: false, opacity: 1 });

function gibsSource() {
  const { date, layer } = S.gibs;
  return new XYZ({
    url: `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${layer}/default/${date}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
    maxZoom: 9,
    crossOrigin: 'anonymous',
    attributions: `NASA GIBS / ${layer.split('_')[0]} ${date}`,
  });
}

const markerSource = new VectorSource();
const markerLayer = new VectorLayer({
  source: markerSource,
  zIndex: 100,
  style: (f) =>
    f.get('kind') === 'frame'
      ? new Style({ stroke: new Stroke({ color: '#f59e0b', width: 2.5, lineDash: [10, 6] }), fill: new Fill({ color: 'rgba(245,158,11,0.05)' }) })
      : f.get('kind') === 'radius'
      ? new Style({ stroke: new Stroke({ color: '#06b6d4', width: 2, lineDash: [6, 6] }), fill: new Fill({ color: 'rgba(6,182,212,0.06)' }) })
      : new Style({
          image: new CircleStyle({ radius: 6, fill: new Fill({ color: '#f59e0b' }), stroke: new Stroke({ color: '#0a0c0f', width: 2 }) }),
        }),
});

const map = new Map({
  target: 'map',
  layers: [baseLayers.esri, baseLayers.osm, baseLayers.wayback, gibsLayer, labelsLayer, markerLayer],
  view: new View({ center: fromLonLat([-72.945552, -11.839661]), zoom: 13, maxZoom: 19 }),
  controls: defaultControls({ zoom: false, rotate: false, attributionOptions: { collapsible: true, collapsed: true } }).extend([
    new ScaleLine({ units: 'metric' }),
  ]),
});

function drawMarker() {
  markerSource.clear();
  if (!S.place) return;
  const c = fromLonLat([S.place.lon, S.place.lat]);
  markerSource.addFeature(new Feature({ geometry: new Point(c), kind: 'point' }));
  if (S.tab === 's2') {
    const circle = circular([S.place.lon, S.place.lat], S.settings.radius, 64).transform('EPSG:4326', 'EPSG:3857');
    markerSource.addFeature(new Feature({ geometry: circle, kind: 'radius' }));
  }
}

// ---------- Capas de escenas ----------
const PC_TILES = 'https://planetarycomputer.microsoft.com/api/data/v1/item/tiles/WebMercatorQuad/{z}/{x}/{y}@1x';
const S1_EXPR =
  '0.03 + log (10e-4 - log (0.05 / (0.02 + 2 * vv)));0.05 + exp (0.25 * (log (0.01 + 2 * vv) + log (0.02 + 5 * vh)));1 - log (0.05 / (0.045 - 0.9 * vv))';

function radarTileUrl(item) {
  const p = new URLSearchParams();
  p.set('collection', 'sentinel-1-rtc');
  p.set('item', item.id);
  if (item.hasVH) {
    p.set('expression', S1_EXPR);
    p.append('rescale', '0,.8');
    p.append('rescale', '0,1');
    p.append('rescale', '0,1');
    p.set('asset_as_band', 'true');
  } else {
    p.set('assets', 'vv');
    p.set('rescale', '0,.2');
    p.set('colormap_name', 'gray');
  }
  p.set('tile_format', 'png');
  return `${PC_TILES}?${p.toString()}`;
}

function opticalLayer(tile) {
  ensureProj(tile.epsg);
  let sources;
  if (S.mode === 'infrared' && tile.nir && tile.red && tile.green) {
    sources = [
      { url: tile.nir, min: 1000, max: 5500, nodata: 0 },
      { url: tile.red, min: 1000, max: 2600, nodata: 0 },
      { url: tile.green, min: 1000, max: 2600, nodata: 0 },
    ];
  } else {
    sources = [{ url: tile.visual, nodata: 0 }];
  }
  const source = new GeoTIFF({ sources, transition: 150, attributions: S2_ATTR });
  return new WebGLTileLayer({ source });
}

function radarLayer(item) {
  return new TileLayer({
    source: new XYZ({ url: radarTileUrl(item), crossOrigin: 'anonymous', maxZoom: 15, attributions: S1_ATTR }),
    minZoom: 7.5,
  });
}

function layersForPass(pass) {
  if (pass.kind === 's1') return pass.tiles.map(radarLayer);
  // Teselas con dato en el punto encima; las demás debajo para cubrir bordes.
  const tiles = [...pass.tiles].sort((a, b) => (a.analysis?.valid || 0) - (b.analysis?.valid || 0));
  return tiles.map(opticalLayer);
}

function clearSlot(slot) {
  const s = S[slot];
  if (s?.layers) s.layers.forEach((l) => map.removeLayer(l));
  S[slot] = null;
}

function attachSwipe(layer) {
  const isGL = layer instanceof WebGLTileLayer;
  layer.on('prerender', (e) => {
    const size = map.getSize();
    const w = (size[0] * S.swipe) / 100;
    if (isGL) {
      const gl = e.context;
      gl.enable(gl.SCISSOR_TEST);
      const bl = getRenderPixel(e, [0, size[1]]);
      const tr = getRenderPixel(e, [size[0], 0]);
      const width = Math.round((tr[0] - bl[0]) * (S.swipe / 100));
      gl.scissor(bl[0], bl[1], Math.max(0, width), tr[1] - bl[1]);
    } else {
      const ctx = e.context;
      const tl = getRenderPixel(e, [0, 0]);
      const trp = getRenderPixel(e, [w, 0]);
      const blp = getRenderPixel(e, [0, size[1]]);
      const brp = getRenderPixel(e, [w, size[1]]);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(tl[0], tl[1]);
      ctx.lineTo(blp[0], blp[1]);
      ctx.lineTo(brp[0], brp[1]);
      ctx.lineTo(trp[0], trp[1]);
      ctx.closePath();
      ctx.clip();
    }
  });
  layer.on('postrender', (e) => {
    if (isGL) e.context.disable(e.context.SCISSOR_TEST);
    else e.context.restore();
  });
}

function showPass(pass, slot = 'slotA') {
  clearSlot(slot);
  if (!pass) {
    updateSceneInfo();
    renderList();
    return;
  }
  const layers = layersForPass(pass);
  const z = slot === 'slotA' ? 10 : 20;
  layers.forEach((l, i) => {
    l.setZIndex(z + i * 0.01);
    if (slot === 'slotB') attachSwipe(l);
    map.addLayer(l);
  });
  S[slot] = { pass, layers };
  if (S.sceneHidden) setSceneHidden(false);
  if (pass.kind === 's1' && map.getView().getZoom() < 8) map.getView().animate({ zoom: 10, duration: 400 });
  updateSceneInfo();
  renderList();
}

function rebuildSlots() {
  const a = S.slotA?.pass;
  const b = S.slotB?.pass;
  if (a) showPass(a, 'slotA');
  if (b) showPass(b, 'slotB');
}

// ---------- Formatos ----------
const fmtDate = new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'America/Lima' });
const fmtTime = new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Lima' });

function ageText(dt) {
  const h = (Date.now() - new Date(dt).getTime()) / 3600000;
  if (h < 24) return `hace ${Math.max(1, Math.round(h))} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'hace 1 día' : `hace ${d} días`;
}

function passLabel(pass) {
  return `${fmtDate.format(new Date(pass.dt))} · ${fmtTime.format(new Date(pass.dt))} · ${pass.platform}`;
}

function updateSceneInfo() {
  const el = $('#sceneInfo');
  const a = S.slotA?.pass;
  const b = S.slotB?.pass;
  if (!a && !b) {
    el.hidden = true;
  } else {
    el.hidden = false;
    el.innerHTML = '';
    if (a) el.insertAdjacentHTML('beforeend', `<span class="tagA">A</span> ${passLabel(a)} <span class="muted">(${ageText(a.dt)})</span>`);
    if (b) el.insertAdjacentHTML('beforeend', `<br><span class="tagB">B</span> ${passLabel(b)} <span class="muted">(${ageText(b.dt)})</span>`);
  }
  $('#swipeWrap').hidden = !b;
  $('#swipeLeft').textContent = b ? `B · ${fmtDate.format(new Date(b.dt))}` : '';
  $('#swipeRight').textContent = a ? `A · ${fmtDate.format(new Date(a.dt))}` : '';
  $('#btnCompareOff').hidden = !b;
  $('#radarLegend').hidden = !(a?.kind === 's1' || b?.kind === 's1');
  updateZoomHint();
}

// ---------- Aviso de zoom cercano ----------
// Sentinel-1 y Sentinel-2 tienen 10 m por píxel. Al acercarte más, el aviso
// lo explica, da la fecha de captura del fondo Esri y deja ocultar la escena.
let zhTimer;
let zhSeq = 0;
function setSceneHidden(hidden) {
  S.sceneHidden = hidden;
  [S.slotA, S.slotB].forEach((s) => s?.layers.forEach((l) => l.setVisible(!hidden)));
}
function updateZoomHint() {
  clearTimeout(zhTimer);
  const el = $('#zoomHint');
  if (!el) return;
  const view = map.getView();
  const center = view.getCenter();
  if (!center) return;
  const [lon, lat] = toLonLat(center);
  const ground = view.getResolution() * Math.cos((lat * Math.PI) / 180);
  if (ground > 3) {
    el.hidden = true;
    zhSeq++;
    return;
  }
  const a = S.slotA?.pass;
  el.hidden = false;
  $('#zhText').textContent = a
    ? `${a.kind === 's2' ? 'Sentinel-2' : 'Sentinel-1'} tiene 10 m por píxel: a esta distancia se ve borroso.`
    : 'Sentinel tiene 10 m por píxel. Para ver más cerca usa el fondo Esri.';
  const btn = $('#zhToggle');
  btn.hidden = !a;
  btn.textContent = S.sceneHidden ? 'Volver a la escena Sentinel' : 'Ver fondo Esri (más detalle)';
  const dateEl = $('#zhDate');
  if (S.base !== 'esri' && S.base !== 'wayback') {
    dateEl.textContent = 'Activa el fondo Esri en Capas para ver más detalle.';
    return;
  }
  dateEl.textContent = 'Fondo Esri: consultando fecha de captura…';
  const seq = ++zhSeq;
  const z = Math.min(19, Math.round(view.getZoom()));
  zhTimer = setTimeout(async () => {
    try {
      const rel = S.base === 'wayback' ? S.wbRelease : (await latestItem())?.releaseNum;
      const m = rel ? await metaAt(lon, lat, z, rel) : null;
      if (seq !== zhSeq) return;
      dateEl.textContent = m?.date
        ? `Fondo Esri aquí: captura ${fmtDayUTC(m.date)}${m.resolution ? ` · ${m.resolution} m` : ''}${m.provider ? ` · ${m.provider}` : ''}`
        : 'Fondo Esri: sin fecha registrada para este punto.';
    } catch {
      if (seq === zhSeq) dateEl.textContent = 'Fondo Esri: no se pudo consultar la fecha.';
    }
  }, 600);
}
map.on('moveend', updateZoomHint);
$('#zhToggle').addEventListener('click', () => {
  setSceneHidden(!S.sceneHidden);
  updateZoomHint();
});

// ---------- Lista de pasadas ----------
function clearClass(p) {
  if (p == null) return 'pending';
  if (p >= 80) return 'good';
  if (p >= 50) return 'mid';
  return 'bad';
}

function sortedPasses() {
  const list = [...S.passes[S.tab]];
  if (S.tab === 's2' && S.sort === 'clear') {
    list.sort((a, b) => (b.clear ?? -1) - (a.clear ?? -1) || (a.dt < b.dt ? 1 : -1));
  }
  return list;
}

function renderList() {
  const ul = $('#passList');
  const list = sortedPasses();
  $('#sortWrap').hidden = S.tab !== 's2';
  if (!list.length) {
    ul.innerHTML = `<li class="empty">${S.place ? 'Sin escenas en el rango. Amplía los días en Ajustes.' : 'Elige un lugar.'}</li>`;
    return;
  }
  ul.innerHTML = list
    .map((p) => {
      const isA = S.slotA?.pass?.key === p.key;
      const isB = S.slotB?.pass?.key === p.key;
      let stat = '';
      if (p.kind === 's2') {
        const best = p.best;
        let txt;
        if (p.analyzing) txt = '<span class="spin"></span> analizando…';
        else if (p.error) txt = 'error al analizar';
        else if (p.outside) txt = 'punto fuera de la franja';
        else if (p.clear == null) txt = 'sin analizar';
        else txt = `${p.clear}% despejado en tu punto`;
        const pct = p.clear ?? 0;
        const cc = p.tiles[0].cc != null ? `escena ${Math.round(Math.min(...p.tiles.map((t) => t.cc ?? 100)))}% nubes` : '';
        stat = `
          <div class="bar ${clearClass(p.clear)}"><i style="width:${p.clear == null ? 0 : pct}%"></i></div>
          <div class="meta"><span>${txt}</span><span class="muted">${cc}</span></div>
          ${best && !best.outside && best.pctCloud != null ? `<div class="meta mono muted">nube ${best.pctCloud}% · sombra ${best.pctShadow}% · cirro ${best.pctCirrus}% · agua ${best.pctWater}%</div>` : ''}`;
      } else {
        stat = `<div class="meta"><span class="radar">Radar · atraviesa nubes</span><span class="muted">${p.orbit === 'ascending' ? 'órbita asc.' : 'órbita desc.'} · ${p.tiles[0].pols.join('+')}</span></div>`;
      }
      const thumb = p.kind === 's2' ? (p.bestTile || p.tiles[0]).thumb : null;
      return `
      <li class="card ${isA ? 'isA' : ''} ${isB ? 'isB' : ''}" data-key="${p.key}">
        ${thumb ? `<img class="thumb" loading="lazy" src="${thumb}" alt="">` : '<div class="thumb radarThumb">SAR</div>'}
        <div class="body">
          <div class="title mono">${fmtDate.format(new Date(p.dt))} <span class="muted">${fmtTime.format(new Date(p.dt))}</span> <b>${p.platform}</b></div>
          <div class="sub muted">${ageText(p.dt)}${p.kind === 's2' ? ` · tesela ${p.tiles.map((t) => t.tile).join(', ')}` : ''}</div>
          ${stat}
        </div>
        <div class="actions">
          ${isA ? '<span class="tagA">A</span>' : ''}${isB ? '<span class="tagB">B</span>' : ''}
          <button class="mini" data-act="b" title="Comparar con la imagen activa">⇆</button>
          <button class="mini" data-act="more" title="Más opciones">⋯</button>
        </div>
      </li>`;
    })
    .join('');
}

$('#passList').addEventListener('click', (e) => {
  const li = e.target.closest('.card');
  if (!li) return;
  const pass = S.passes[S.tab].find((p) => p.key === li.dataset.key);
  if (!pass) return;
  const act = e.target.closest('button')?.dataset.act;
  if (act === 'b') {
    if (!S.slotA) {
      showPass(pass, 'slotA');
      toast('Elige ahora otra fecha con ⇆ para comparar');
      return;
    }
    if (S.slotA.pass.key === pass.key) {
      toast('Esa ya es la imagen A. Elige otra fecha.');
      return;
    }
    showPass(pass, 'slotB');
    setSheet('peek');
    toast('Desliza la barra para comparar A y B');
  } else if (act === 'more') {
    openSceneModal(pass);
  } else {
    showPass(pass, 'slotA');
    if (window.innerHeight < 800) setSheet('peek');
  }
});

// ---------- Búsqueda y análisis ----------
function cacheKey(tile, place, radius) {
  return `${tile.id}|${place.lat.toFixed(5)}|${place.lon.toFixed(5)}|${radius}`;
}

function setStatus(msg) {
  $('#status').textContent = msg;
}

function slimPasses(passes) {
  return passes.map((p) => ({ ...p, analyzing: false, tiles: p.tiles.map((t) => ({ ...t })) }));
}

async function runSearch() {
  if (!S.place) return;
  S.abort?.abort();
  const ctrl = new AbortController();
  S.abort = ctrl;
  const tab = S.tab;
  const { lat, lon } = S.place;
  S.offlineList = false;
  setStatus(tab === 's2' ? 'Buscando escenas Sentinel-2…' : 'Buscando pasadas de radar Sentinel-1…');
  $('#btnSearch').classList.add('busy');
  try {
    let passes;
    if (tab === 's2') {
      const items = await searchOptical({
        lon,
        lat,
        days: S.settings.days,
        maxCloud: S.settings.maxCloud,
        collection: S.settings.collection,
        signal: ctrl.signal,
      });
      passes = groupPasses(items, 's2');
    } else {
      const items = await searchRadar({ lon, lat, days: S.settings.days, signal: ctrl.signal });
      passes = groupPasses(items, 's1');
    }
    if (ctrl.signal.aborted) return;
    S.passes[tab] = passes;
    renderList();
    if (!passes.length) {
      setStatus(`Sin escenas en los últimos ${S.settings.days} días.`);
      return;
    }
    if (tab === 's1') {
      setStatus(`${passes.length} pasadas de radar · la más reciente ${ageText(passes[0].dt)}`);
      if (!S.slotA || S.slotA.pass.kind !== 's1') showPass(passes[0], 'slotA');
      kv.set(`last:${S.place.id}:s1`, { at: Date.now(), passes: slimPasses(passes) }).catch(() => {});
      return;
    }
    await analyzePasses(passes, ctrl.signal);
  } catch (e) {
    if (ctrl.signal.aborted) return;
    console.error(e);
    const cached = await kv.get(`last:${S.place.id}:${tab}`).catch(() => null);
    if (cached?.passes?.length) {
      S.passes[tab] = cached.passes;
      S.offlineList = true;
      renderList();
      setStatus(`Sin conexión con el catálogo. Mostrando la última lista guardada (${ageText(new Date(cached.at).toISOString())}).`);
    } else {
      setStatus(`No se pudo consultar el catálogo: ${e.message}`);
    }
  } finally {
    if (S.abort === ctrl) $('#btnSearch').classList.remove('busy');
  }
}

async function analyzePasses(passes, signal) {
  const { lat, lon } = S.place;
  const radius = S.settings.radius;
  const place = S.place;
  const queue = makeQueue(3);
  const limit = Math.min(passes.length, S.settings.maxAnalyze);
  let done = 0;
  let autoShown = false;
  const wantAuto = !S.slotA || S.slotA.pass.kind !== 's2';
  setStatus(`${passes.length} pasadas encontradas · analizando nubes en tu punto (0/${limit})…`);

  const tasks = passes.slice(0, limit).map((pass) => {
    pass.analyzing = true;
    return Promise.all(
      pass.tiles.map((tile) =>
        queue(async () => {
          if (signal.aborted) return;
          const k = cacheKey(tile, place, radius);
          let res = await cloudCache.get(k).catch(() => null);
          if (!res) {
            res = await analyzeTile(tile, lon, lat, radius, signal);
            cloudCache.set(k, res).catch(() => {});
          }
          tile.analysis = res;
        })
      )
    )
      .then(() => {
        const inside = pass.tiles.filter((t) => t.analysis && !t.analysis.outside);
        inside.sort((a, b) => b.analysis.valid - a.analysis.valid);
        pass.bestTile = inside[0] || null;
        pass.best = inside[0]?.analysis || null;
        pass.outside = !inside.length;
        pass.clear = pass.best ? pass.best.pctClear : null;
      })
      .catch((e) => {
        if (!signal.aborted) {
          console.warn('Análisis falló', pass.key, e);
          pass.error = true;
        }
      })
      .finally(() => {
        pass.analyzing = false;
        if (signal.aborted) return;
        done++;
        setStatus(`${passes.length} pasadas · analizando nubes en tu punto (${done}/${limit})…`);
        renderList();
        // Muestra la pasada más reciente que cumpla el umbral, sin esperar al resto,
        // siempre que todas las más nuevas ya estén analizadas.
        if (wantAuto && !autoShown && S.tab === 's2') {
          const ready = passes.slice(0, limit);
          for (const p of ready) {
            if (p.analyzing) break;
            if ((p.clear ?? -1) >= S.settings.minClear) {
              autoShown = true;
              showPass(p, 'slotA');
              break;
            }
          }
        }
      });
  });

  await Promise.allSettled(tasks);
  if (signal.aborted) return;
  const analyzed = passes.slice(0, limit).filter((p) => p.clear != null);
  if (wantAuto && !autoShown && analyzed.length && S.tab === 's2') {
    const best = [...analyzed].sort((a, b) => b.clear - a.clear)[0];
    showPass(best, 'slotA');
    toast(`Ninguna pasada supera ${S.settings.minClear}% despejado. Muestro la mejor: ${best.clear}%`, 4000);
  }
  const good = analyzed.filter((p) => p.clear >= S.settings.minClear);
  const newestGood = good[0];
  setStatus(
    `${passes.length} pasadas en ${S.settings.days} días · ${analyzed.length} analizadas · ` +
      (newestGood ? `última despejada: ${ageText(newestGood.dt)} (${newestGood.clear}%)` : `ninguna ≥ ${S.settings.minClear}% despejada`)
  );
  kv.set(`last:${S.place.id}:s2`, { at: Date.now(), passes: slimPasses(passes) }).catch(() => {});
}

// ---------- Lugares ----------
function newId() {
  return Math.random().toString(36).slice(2, 10);
}

async function loadPlaces() {
  let list = await placesRepo.all().catch(() => []);
  if (!list.length) {
    for (const p of PRESETS) await placesRepo.put(p).catch(() => {});
    list = [...PRESETS];
  }
  S.places = list;
}

function selectPlace(place, { fly = true, search = true } = {}) {
  S.place = place;
  $('#placeName').textContent = place.name;
  kv.set('lastPlace', place).catch(() => {});
  drawMarker();
  clearSlot('slotA');
  clearSlot('slotB');
  S.passes = { s2: [], s1: [] };
  updateSceneInfo();
  renderList();
  if (fly) map.getView().animate({ center: fromLonLat([place.lon, place.lat]), zoom: Math.max(13, Math.min(map.getView().getZoom(), 15)), duration: 500 });
  if (search) runSearch();
}

function renderPlaces() {
  const ul = $('#placeList');
  ul.innerHTML = S.places
    .map(
      (p) => `
    <li data-id="${p.id}">
      <button class="placeSel" data-act="sel"><b>${escapeHtml(p.name)}</b><span class="mono muted">${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}</span></button>
      <button class="mini" data-act="ren" title="Renombrar">✎</button>
      <button class="mini danger" data-act="del" title="Eliminar">✕</button>
    </li>`
    )
    .join('');
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

$('#placeList').addEventListener('click', async (e) => {
  const li = e.target.closest('li');
  if (!li) return;
  const act = e.target.closest('button')?.dataset.act;
  const p = S.places.find((x) => x.id === li.dataset.id);
  if (!p) return;
  if (act === 'sel') {
    closeModal();
    selectPlace(p);
  } else if (act === 'del') {
    if (!confirmInline(li, `¿Eliminar "${p.name}"?`)) return;
    await placesRepo.remove(p.id);
    S.places = S.places.filter((x) => x.id !== p.id);
    renderPlaces();
  } else if (act === 'ren') {
    const input = document.createElement('input');
    input.type = 'text';
    input.value = p.name;
    input.className = 'renInput';
    const btn = li.querySelector('.placeSel');
    btn.replaceWith(input);
    input.focus();
    const save = async () => {
      p.name = input.value.trim() || p.name;
      await placesRepo.put(p);
      if (S.place?.id === p.id) $('#placeName').textContent = p.name;
      renderPlaces();
    };
    input.addEventListener('keydown', (ev) => ev.key === 'Enter' && save());
    input.addEventListener('blur', save);
  }
});

// Confirmación de dos toques sin diálogos del navegador.
function confirmInline(el, msg) {
  if (el.dataset.confirm === '1') return true;
  el.dataset.confirm = '1';
  toast(`${msg} Toca de nuevo para confirmar.`);
  setTimeout(() => delete el.dataset.confirm, 3000);
  return false;
}

$('#btnAddCenter').addEventListener('click', async () => {
  const [lon, lat] = toLonLat(map.getView().getCenter());
  const name = $('#newPlaceName').value.trim() || `Punto ${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  const p = { id: newId(), name, lat, lon };
  await placesRepo.put(p);
  S.places.push(p);
  $('#newPlaceName').value = '';
  renderPlaces();
  closeModal();
  selectPlace(p, { fly: false });
});

$('#btnAddCoords').addEventListener('click', async () => {
  const raw = $('#coordsInput').value.trim();
  const m = raw.match(/(-?\d+(?:[.,]\d+)?)\s*[,; ]\s*(-?\d+(?:[.,]\d+)?)/);
  if (!m) {
    toast('Escribe latitud y longitud, ej.: -11.8397, -72.9456');
    return;
  }
  const lat = parseFloat(m[1].replace(',', '.'));
  const lon = parseFloat(m[2].replace(',', '.'));
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    toast('Coordenadas fuera de rango');
    return;
  }
  const name = $('#newPlaceName').value.trim() || `Punto ${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  const p = { id: newId(), name, lat, lon };
  await placesRepo.put(p);
  S.places.push(p);
  $('#coordsInput').value = '';
  $('#newPlaceName').value = '';
  renderPlaces();
  closeModal();
  selectPlace(p);
});

function locate(save) {
  if (!navigator.geolocation) {
    toast('Este dispositivo no da ubicación');
    return;
  }
  toast('Obteniendo ubicación…');
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude: lat, longitude: lon } = pos.coords;
      if (save) {
        const name = $('#newPlaceName').value.trim() || `Mi ubicación ${new Date().toLocaleDateString('es-PE')}`;
        const p = { id: newId(), name, lat, lon };
        await placesRepo.put(p);
        S.places.push(p);
        $('#newPlaceName').value = '';
        closeModal();
        selectPlace(p);
      } else {
        map.getView().animate({ center: fromLonLat([lon, lat]), zoom: 15, duration: 500 });
      }
    },
    (err) => toast(`Ubicación no disponible: ${err.message}`),
    { enableHighAccuracy: true, timeout: 15000 }
  );
}
$('#btnAddGps').addEventListener('click', () => locate(true));
$('#btnLocate').addEventListener('click', () => locate(false));

$('#btnHere').addEventListener('click', () => {
  const [lon, lat] = toLonLat(map.getView().getCenter());
  selectPlace({ id: 'temp', name: `Punto ${lat.toFixed(4)}, ${lon.toFixed(4)}`, lat, lon, temp: true }, { fly: false });
});

// ---------- Modales ----------
function openModal(id) {
  $$('.modal').forEach((m) => (m.hidden = m.id !== id));
  $('#backdrop').hidden = false;
}
function closeModal() {
  $$('.modal').forEach((m) => (m.hidden = true));
  $('#backdrop').hidden = true;
}
$('#backdrop').addEventListener('click', closeModal);
$$('[data-close]').forEach((b) => b.addEventListener('click', closeModal));

$('#placeBtn').addEventListener('click', () => {
  renderPlaces();
  openModal('placesModal');
});
$('#btnLayers').addEventListener('click', () => {
  syncLayerForm();
  openModal('layersModal');
});
$('#btnSettings').addEventListener('click', () => {
  syncSettingsForm();
  openModal('settingsModal');
});
$('#btnHelp').addEventListener('click', () => openModal('helpModal'));

function openSceneModal(pass) {
  const t = pass.bestTile || pass.tiles[0];
  const d = pass.dt.slice(0, 10);
  const { lat, lon } = S.place;
  const body = $('#sceneBody');
  const coper = `https://browser.dataspace.copernicus.eu/?zoom=14&lat=${lat}&lng=${lon}&datasetId=${pass.kind === 's2' ? 'S2_L2A_CDAS' : 'S1_CDAS_IW_VVVH'}&fromTime=${d}T00:00:00.000Z&toTime=${d}T23:59:59.999Z`;
  body.innerHTML = `
    <p class="mono">${passLabel(pass)}<br><span class="muted">${new Date(pass.dt).toISOString().replace('T', ' ').slice(0, 19)} UTC</span></p>
    ${pass.kind === 's2' && pass.best ? `<p class="mono small">Ventana de ${(S.settings.radius * 2) / 1000} km: despejado ${pass.best.pctClear}% · nube ${pass.best.pctCloud}% · sombra ${pass.best.pctShadow}% · cirro ${pass.best.pctCirrus}% · cobertura ${pass.best.coverage}%</p>` : ''}
    <div class="col">
      <button class="btn" data-sa="a">Ver como imagen A</button>
      <button class="btn" data-sa="b">Comparar como B</button>
      ${pass.kind === 's2' ? `<a class="btn ghost" href="${t.visual}" target="_blank" rel="noopener">Archivo original color natural (GeoTIFF, pesado)</a>` : ''}
      ${pass.kind === 's2' && t.thumb ? `<a class="btn ghost" href="${t.thumb}" target="_blank" rel="noopener">Vista previa de la tesela completa</a>` : ''}
      <a class="btn ghost" href="${coper}" target="_blank" rel="noopener">Abrir la fecha en Copernicus Browser</a>
      <button class="btn ghost" data-sa="copy">Copiar ID de escena</button>
    </div>
    <p class="small muted mono">${pass.tiles.map((x) => x.id).join('<br>')}</p>`;
  body.onclick = (e) => {
    const sa = e.target.closest('[data-sa]')?.dataset.sa;
    if (sa === 'a') {
      showPass(pass, 'slotA');
      closeModal();
    } else if (sa === 'b') {
      if (!S.slotA || S.slotA.pass.key === pass.key) {
        toast('Primero deja otra fecha como imagen A');
        return;
      }
      showPass(pass, 'slotB');
      closeModal();
    } else if (sa === 'copy') {
      navigator.clipboard?.writeText(pass.tiles.map((x) => x.id).join('\n')).then(() => toast('ID copiado'));
    }
  };
  openModal('sceneModal');
}

// ---------- Capas (formulario) ----------
function syncLayerForm() {
  $$('input[name=base]').forEach((r) => (r.checked = r.value === S.base));
  $$('input[name=mode]').forEach((r) => (r.checked = r.value === S.mode));
  $('#labelsOn').checked = labelsLayer.getVisible();
  $('#gibsOn').checked = S.gibs.on;
  $('#gibsDate').value = S.gibs.date;
  $('#gibsDate').max = new Date().toISOString().slice(0, 10);
  $('#gibsLayer').value = S.gibs.layer;
  $('#sceneOpacity').value = Math.round((S.slotA?.layers?.[0]?.getOpacity() ?? 1) * 100);
  $('#wbRelease').hidden = S.base !== 'wayback';
  updateBaseInfo();
}

$('#layersModal').addEventListener('change', (e) => {
  const t = e.target;
  if (t.name === 'base') {
    S.base = t.value;
    baseLayers.esri.setVisible(S.base === 'esri');
    baseLayers.osm.setVisible(S.base === 'osm');
    baseLayers.wayback.setVisible(S.base === 'wayback');
    $('#wbRelease').hidden = S.base !== 'wayback';
    if (S.base === 'wayback') fillWbReleases();
    updateBaseInfo();
  } else if (t.name === 'mode') {
    S.mode = t.value;
    rebuildSlots();
  } else if (t.id === 'labelsOn') {
    labelsLayer.setVisible(t.checked);
  } else if (['gibsOn', 'gibsDate', 'gibsLayer'].includes(t.id)) {
    S.gibs.on = $('#gibsOn').checked;
    S.gibs.date = $('#gibsDate').value || yesterdayUTC();
    S.gibs.layer = $('#gibsLayer').value;
    gibsLayer.setSource(gibsSource());
    gibsLayer.setVisible(S.gibs.on);
    if (S.gibs.on && map.getView().getZoom() > 10) toast('La vista diaria NASA tiene 375 m por píxel: aleja el mapa para verla bien');
  }
  saveUiPrefs();
});
$('#sceneOpacity').addEventListener('input', (e) => {
  const v = Number(e.target.value) / 100;
  [S.slotA, S.slotB].forEach((s) => s?.layers.forEach((l) => l.setOpacity(v)));
});

function saveUiPrefs() {
  kv.set('ui', { base: S.base, wbRelease: S.wbRelease, mode: S.mode, labels: labelsLayer.getVisible(), gibs: S.gibs }).catch(() => {});
}

// ---------- Ajustes ----------
function syncSettingsForm() {
  const s = S.settings;
  $('#setDays').value = s.days;
  $('#setRadius').value = s.radius;
  $('#setMax').value = s.maxAnalyze;
  $('#setMin').value = s.minClear;
  $('#setMaxCloud').value = s.maxCloud;
  $('#setCollection').value = s.collection;
  $('#setHaptics').checked = s.haptics;
}

$('#settingsModal').addEventListener('change', () => {
  const s = S.settings;
  const before = JSON.stringify(s);
  s.days = Number($('#setDays').value);
  s.radius = Number($('#setRadius').value);
  s.maxAnalyze = Number($('#setMax').value);
  s.minClear = Number($('#setMin').value);
  s.maxCloud = Number($('#setMaxCloud').value);
  s.collection = $('#setCollection').value;
  s.haptics = $('#setHaptics').checked;
  kv.set('settings', s).catch(() => {});
  drawMarker();
  const changed = JSON.parse(before);
  if (['days', 'radius', 'maxAnalyze', 'maxCloud', 'collection'].some((k) => changed[k] !== s[k])) S.needsSearch = true;
});
$('#settingsModal [data-close]')?.addEventListener('click', () => {
  if (S.needsSearch) {
    S.needsSearch = false;
    runSearch();
  }
});
$('#btnClearCache').addEventListener('click', async () => {
  await cloudCache.clear();
  toast('Caché de análisis borrada');
});

// ---------- Pestañas, orden, hoja inferior ----------
$$('.tab').forEach((b) =>
  b.addEventListener('click', () => {
    if (S.tab === b.dataset.tab) return;
    S.tab = b.dataset.tab;
    $$('.tab').forEach((x) => x.classList.toggle('on', x === b));
    clearSlot('slotA');
    clearSlot('slotB');
    drawMarker();
    updateSceneInfo();
    renderList();
    if (!S.passes[S.tab].length) runSearch();
    else {
      setStatus(`${S.passes[S.tab].length} pasadas`);
      autoPick();
    }
  })
);

// Muestra la pasada más reciente que cumpla el umbral de despejado
// (o la mejor analizada); en radar, la más reciente.
function autoPick() {
  const list = S.passes[S.tab];
  if (!list?.length) return;
  let p;
  if (S.tab === 's2') {
    p =
      list.find((x) => (x.clear ?? -1) >= S.settings.minClear) ||
      list.filter((x) => x.clear != null).sort((a, b) => b.clear - a.clear)[0];
  } else {
    p = list[0];
  }
  if (p) showPass(p, 'slotA');
}
$('#sortSel').addEventListener('change', (e) => {
  S.sort = e.target.value;
  renderList();
});
$('#btnSearch').addEventListener('click', () => runSearch());

function setSheet(state) {
  const sh = $('#sheet');
  sh.dataset.state = state;
  setTimeout(updatePadding, 280);
}

// El centro útil del mapa es el área que no tapa la hoja inferior.
function updatePadding() {
  const sh = $('#sheet').getBoundingClientRect();
  const mapEl = $('#map').getBoundingClientRect();
  const wide = window.innerWidth >= 900;
  const pad = wide ? [0, Math.round(mapEl.right - sh.left), 0, 0] : [0, 0, Math.round(Math.max(0, mapEl.bottom - sh.top)), 0];
  const view = map.getView();
  const c = view.getCenter();
  view.padding = pad;
  if (c) view.setCenter(c);
  const cx = mapEl.left + (mapEl.width - pad[1]) / 2;
  const cy = mapEl.top + (mapEl.height - pad[2]) / 2;
  const ch = $('.crosshair');
  ch.style.left = `${cx}px`;
  ch.style.top = `${cy}px`;
}
window.addEventListener('resize', () => setTimeout(updatePadding, 100));
$('#sheetHandle').addEventListener('click', () => {
  const sh = $('#sheet');
  const order = ['peek', 'half', 'full'];
  const i = order.indexOf(sh.dataset.state);
  setSheet(order[(i + 1) % order.length]);
});

// ---------- Comparador ----------
$('#swipe').addEventListener('input', (e) => {
  S.swipe = Number(e.target.value);
  $('#swipeLine').style.left = `${S.swipe}%`;
  map.render();
});
$('#btnCompareOff').addEventListener('click', () => {
  clearSlot('slotB');
  updateSceneInfo();
  renderList();
});

// ---------- Exportar PNG ----------
$('#btnExport').addEventListener('click', () => {
  toast('Preparando imagen…');
  map.once('rendercomplete', () => {
    try {
      const size = map.getSize();
      const pr = window.devicePixelRatio || 1;
      const out = document.createElement('canvas');
      out.width = Math.round(size[0] * pr);
      out.height = Math.round(size[1] * pr);
      const ctx = out.getContext('2d');
      ctx.fillStyle = '#0a0c0f';
      ctx.fillRect(0, 0, out.width, out.height);
      map
        .getViewport()
        .querySelectorAll('.ol-layer canvas, canvas.ol-layer')
        .forEach((cv) => {
          if (cv.width === 0) return;
          const op = cv.parentNode.style.opacity || cv.style.opacity;
          ctx.globalAlpha = op === '' ? 1 : Number(op);
          let matrix;
          const tr = cv.style.transform;
          const m = tr && tr.match(/^matrix\(([^(]*)\)$/);
          if (m) matrix = m[1].split(',').map(Number);
          else matrix = [parseFloat(cv.style.width) / cv.width, 0, 0, parseFloat(cv.style.height) / cv.height, 0, 0];
          ctx.setTransform(matrix[0] * pr, matrix[1], matrix[2], matrix[3] * pr, matrix[4] * pr, matrix[5] * pr);
          ctx.drawImage(cv, 0, 0);
        });
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      // Sello con fecha, fuente y coordenadas.
      const a = S.slotA?.pass;
      const [lon, lat] = toLonLat(map.getView().getCenter());
      const lines = [
        a ? `${a.kind === 's2' ? 'Sentinel-2' : 'Sentinel-1 radar'} ${passLabel(a)}` : 'Mapa base (fecha variable)',
        `Centro ${lat.toFixed(5)}, ${lon.toFixed(5)} · Mirador Satelital`,
        a ? (a.kind === 's2' ? 'Copernicus Sentinel data, ESA' : 'Copernicus Sentinel-1 data, ESA / Planetary Computer') : '',
      ].filter(Boolean);
      const fs = Math.round(13 * pr);
      ctx.font = `${fs}px ui-monospace, monospace`;
      const pad = 8 * pr;
      const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + pad * 2;
      const h = lines.length * fs * 1.35 + pad * 1.5;
      ctx.fillStyle = 'rgba(10,12,15,0.78)';
      ctx.fillRect(0, out.height - h, w, h);
      ctx.fillStyle = '#f59e0b';
      lines.forEach((l, i) => ctx.fillText(l, pad, out.height - h + pad + fs * (i + 0.9) * 1.3));
      out.toBlob(async (blob) => {
        if (!blob) {
          toast('No se pudo generar la imagen');
          return;
        }
        const name = `mirador_${a ? a.dt.slice(0, 10) : 'mapa'}_${lat.toFixed(4)}_${lon.toFixed(4)}.png`;
        try {
          const msg = await shareBlob(blob, name);
          if (msg) toast(msg);
        } catch (err) {
          toast('No se pudo guardar: ' + err.message);
        }
      }, 'image/png');
    } catch (err) {
      console.error(err);
      toast('No se pudo exportar: ' + err.message);
    }
  });
  map.renderSync();
});


// ---------- Informe sin nubes ----------
const R = { frames: [], running: null, results: [], layer: null, layerIdx: -1, wbItems: null, wbKey: '' };
const fmtDay = (d) => fmtDate.format(new Date(d));
// Las fechas de captura de Esri son días (medianoche UTC): se muestran en UTC.
const fmtDayUTC = (d) => new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(d));
const AI_MAX_PX = 300 * 300; // 3 x 3 km a 10 m
const SMALL_M = 1500;

function bboxAround(lat, lon, km) {
  const dLat = km / 2 / 111.32;
  const dLon = dLat / Math.cos((lat * Math.PI) / 180);
  return [lon - dLon, lat - dLat, lon + dLon, lat + dLat];
}

function visibleBBox() {
  const size = map.getSize();
  const pad = map.getView().padding || [0, 0, 0, 0];
  const tl = toLonLat(map.getCoordinateFromPixel([pad[3], pad[0]]));
  const br = toLonLat(map.getCoordinateFromPixel([size[0] - pad[1], size[1] - pad[2]]));
  return [tl[0], br[1], br[0], tl[1]];
}

function presetFrames() {
  const m = PRESETS[0];
  return [{ id: 'malvinas3', name: 'Planta Malvinas · 3 km', bbox: bboxAround(m.lat, m.lon, 3), preset: true }];
}

async function loadFrames() {
  const saved = (await kv.get('frames').catch(() => null)) || [];
  R.frames = [...presetFrames(), ...saved];
}

function areaBBox() {
  const v = $('#rpArea').value;
  if (v === 'view') return visibleBBox();
  if (v.startsWith('p')) return bboxAround(S.place.lat, S.place.lon, Number(v.slice(1)));
  return R.frames.find((f) => `f:${f.id}` === v)?.bbox || visibleBBox();
}

function renderAreaSelect(keep) {
  const sel = $('#rpArea');
  const place = S.place?.name || 'el lugar';
  const opts = [`<option value="view">Lo que ves en el mapa</option>`];
  for (const km of [0.5, 1, 2, 3, 5, 10, 20]) opts.push(`<option value="p${km}">${String(km).replace('.', ',')} × ${String(km).replace('.', ',')} km alrededor de ${escapeHtml(place)}</option>`);
  if (R.frames.length) {
    opts.push('<optgroup label="Encuadres guardados">');
    for (const f of R.frames) opts.push(`<option value="f:${f.id}">${escapeHtml(f.name)}</option>`);
    opts.push('</optgroup>');
  }
  sel.innerHTML = opts.join('');
  if (keep && [...sel.options].some((o) => o.value === keep)) sel.value = keep;
  updateAreaInfo();
}

const kmTxt = (m) => (m / 1000).toLocaleString('es-PE', { maximumFractionDigits: 1 });

function updateAreaInfo() {
  const v = $('#rpArea').value;
  const src = $('#rpSource').value;
  $('#rpDelFrame').hidden = !(v.startsWith('f:') && !R.frames.find((f) => `f:${f.id}` === v)?.preset);
  $('#rpWbBox').hidden = src === 'sentinel';
  $('#rpS2Box').hidden = src === 'wayback';
  const info = $('#rpAreaInfo');
  info.classList.remove('warn');
  try {
    const g = planGrid(areaBBox(), $('#rpMode').value === 'clean' ? 1e6 : 1.5e6);
    const wM = g.width * g.res, hM = g.height * g.res;
    let txt = `${kmTxt(wM)} × ${kmTxt(hM)} km`;
    if (src !== 'wayback') txt += ` · Sentinel ${g.res} m/píxel (${g.width}×${g.height} px)`;
    const warns = [];
    if (src !== 'wayback' && Math.min(wM, hM) < SMALL_M) warns.push('Área chica para Sentinel-2: a 10 m saldrá borrosa. Usa la fuente "Detalle Esri", activa la IA o encuadra 2 km o más.');
    if (src !== 'wayback' && g.res > 10) warns.push('Área grande: Sentinel baja a ' + g.res + ' m/píxel.');
    if (src !== 'wayback' && $('#rpAI').checked && g.width * g.height > AI_MAX_PX) warns.push('La IA solo se aplica hasta 3 × 3 km: achica el área.');
    info.textContent = [txt, ...warns].join(' · ');
    if (warns.length) info.classList.add('warn');
  } catch {
    info.textContent = '';
  }
}

function showFrameOnMap(bbox, fit = true) {
  markerSource.getFeatures().filter((f) => f.get('kind') === 'frame').forEach((f) => markerSource.removeFeature(f));
  const ext = transformExtent(bbox, 'EPSG:4326', 'EPSG:3857');
  markerSource.addFeature(new Feature({ geometry: fromExtent(ext), kind: 'frame' }));
  if (fit) map.getView().fit(ext, { padding: [30, 30, 30, 30], duration: 400 });
}

// Versiones de Esri Wayback con cambios en el centro del área.
async function loadWbVersions(force) {
  const bbox = areaBBox();
  const lon = (bbox[0] + bbox[2]) / 2, lat = (bbox[1] + bbox[3]) / 2;
  const key = `${lon.toFixed(3)},${lat.toFixed(3)}`;
  if (!force && R.wbKey === key && R.wbItems) return;
  R.wbKey = key;
  const sel = $('#rpWb');
  const keep = sel.value;
  sel.innerHTML = '<option value="">Buscando versiones…</option>';
  $('#rpWbInfo').textContent = '';
  try {
    const items = await localItems(lon, lat, 16);
    R.wbItems = items;
    sel.innerHTML = items.map((it, i) => `<option value="${it.releaseNum}">${i === 0 ? 'Más reciente · ' : ''}versión ${it.releaseDateLabel}</option>`).join('');
    if (keep && items.some((it) => String(it.releaseNum) === keep)) sel.value = keep;
    updateWbInfo();
  } catch {
    sel.innerHTML = '<option value="">Más reciente</option>';
    $('#rpWbInfo').textContent = 'Sin conexión con Esri Wayback';
  }
}

async function updateWbInfo() {
  const it = R.wbItems?.find((x) => String(x.releaseNum) === $('#rpWb').value) || R.wbItems?.[0];
  if (!it) return;
  const bbox = areaBBox();
  const m = await metaAt((bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2, 17, it.releaseNum);
  $('#rpWbInfo').textContent = m?.date ? `Captura en el centro: ${fmtDayUTC(m.date)} · ${m.provider || 'proveedor s/d'} · ${m.resolution ? m.resolution + ' m' : ''}` : 'Sin metadatos de fecha para este punto';
}

async function openReport() {
  await loadFrames();
  const prefs = (await kv.get('reportPrefs').catch(() => null)) || {};
  $('#rpSource').value = prefs.source || 'sentinel';
  renderAreaSelect(prefs.area || 'view');
  $('#rpDays').value = String(prefs.days || 90);
  $('#rpMode').value = prefs.mode || 'recent';
  $('#rpColor').value = prefs.color || 'enhanced';
  $('#rpSharp').checked = prefs.sharp ?? true;
  $('#rpExtend').checked = prefs.extend ?? true;
  $('#rpPlaces').checked = prefs.places ?? true;
  $('#rpOrg').value = prefs.org || '';
  if (!$('#rpTitle').value) $('#rpTitle').value = S.place?.name || '';
  const info = await modelInfo();
  $('#rpAI').disabled = !info;
  $('#rpAI').checked = !!info && !!prefs.ai;
  if (!info) $('#rpAINote').textContent = 'El modelo de IA todavía no está instalado en esta versión de la app.';
  updateAreaInfo();
  renderHistory();
  openModal('reportModal');
  if ($('#rpSource').value !== 'sentinel' && navigator.onLine) loadWbVersions();
}

function reportPrefs() {
  return {
    area: $('#rpArea').value,
    source: $('#rpSource').value,
    wb: $('#rpWb').value,
    days: Number($('#rpDays').value),
    mode: $('#rpMode').value,
    color: $('#rpColor').value,
    sharp: $('#rpSharp').checked,
    extend: $('#rpExtend').checked,
    ai: $('#rpAI').checked && !$('#rpAI').disabled,
    places: $('#rpPlaces').checked,
    org: $('#rpOrg').value.trim(),
  };
}

$('#btnReport').addEventListener('click', openReport);
['#rpArea', '#rpMode', '#rpAI'].forEach((s) => $(s).addEventListener('change', updateAreaInfo));
$('#rpArea').addEventListener('change', () => {
  if ($('#rpSource').value !== 'sentinel') loadWbVersions();
});
$('#rpSource').addEventListener('change', () => {
  updateAreaInfo();
  if ($('#rpSource').value !== 'sentinel') loadWbVersions();
});
$('#rpWb').addEventListener('change', updateWbInfo);
$('#rpShowArea').addEventListener('click', () => {
  showFrameOnMap(areaBBox(), $('#rpArea').value !== 'view');
  closeModal();
});
$('#rpSaveFrame').addEventListener('click', async () => {
  const name = $('#rpFrameName').value.trim() || `Encuadre ${new Date().toLocaleDateString('es-PE')}`;
  const frame = { id: newId(), name, bbox: areaBBox() };
  const saved = (await kv.get('frames').catch(() => null)) || [];
  saved.push(frame);
  await kv.set('frames', saved);
  await loadFrames();
  $('#rpFrameName').value = '';
  renderAreaSelect(`f:${frame.id}`);
  toast('Encuadre guardado');
});
$('#rpDelFrame').addEventListener('click', async () => {
  const id = $('#rpArea').value.slice(2);
  const saved = ((await kv.get('frames').catch(() => null)) || []).filter((f) => f.id !== id);
  await kv.set('frames', saved);
  await loadFrames();
  renderAreaSelect('view');
  toast('Encuadre borrado');
});
$('#rpCancel').addEventListener('click', () => R.running?.abort());

function setProgress(done, total, msg, coverage) {
  const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
  $('#rpBar').style.width = `${Math.max(pct, Math.round((coverage || 0) * 100))}%`;
  $('#rpMsg').textContent = `${msg}${coverage != null ? ` · área cubierta sin nubes ${Math.round(coverage * 100)}%` : ''}`;
}

function slug(t) {
  return (t || 'zona').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40) || 'zona';
}

function placesIn(grid) {
  const out = [];
  const code = `EPSG:${grid.epsg}`;
  ensureProj(grid.epsg);
  for (const p of S.places) {
    const [x, y] = proj4('EPSG:4326', code, [p.lon, p.lat]);
    const px = (x - grid.x0) / grid.res, py = (grid.y0 - y) / grid.res;
    if (px >= 0 && py >= 0 && px < grid.width && py < grid.height) out.push({ name: p.name, px, py });
  }
  return out;
}

// Sello sobre la imagen (para la lámina de IA).
function stamp(canvas, text) {
  const ctx = canvas.getContext('2d');
  const fs = Math.max(14, Math.round(canvas.width / 45));
  ctx.font = `bold ${fs}px system-ui, sans-serif`;
  const w = ctx.measureText(text).width + fs;
  ctx.fillStyle = 'rgba(17,24,39,.72)';
  ctx.fillRect(fs * 0.6, fs * 0.6, w, fs * 1.7);
  ctx.fillStyle = '#f59e0b';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, fs * 1.1, fs * 1.45);
  return canvas;
}

function areaRow(grid, bbox) {
  const [cLon, cLat] = [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2];
  return ['Área y referencia', `${kmTxt(grid.width * grid.res)} × ${kmTxt(grid.height * grid.res)} km · WGS 84 / UTM ${grid.epsg % 100}${cLat < 0 ? 'S' : 'N'} (EPSG:${grid.epsg}) · centro ${cLat.toFixed(5)}, ${cLon.toFixed(5)}`];
}

const COLOR_TXT = {
  enhanced: 'Natural (bandas 4-3-2) con realce de contraste por percentiles',
  natural: 'Natural (bandas 4-3-2) sin realce',
  infrared: 'Infrarrojo (bandas 8-4-3)',
};

// ---- Sentinel-2 (y opcionalmente IA) ----
async function buildSentinel(prefs, bbox, title, note, signal, now) {
  const bandset = prefs.ai ? 'rgbn' : prefs.color === 'infrared' ? 'infrared' : 'rgb';
  const ch = bandset === 'rgbn' && prefs.color === 'infrared' ? [3, 0, 1] : [0, 1, 2];
  const redIdx = bandset === 'infrared' ? 1 : 0;
  const grid = planGrid(bbox, prefs.mode === 'clean' ? 1e6 : 1.5e6);
  const acc = new Accumulator(grid, prefs.mode, bandset === 'rgbn' ? 4 : 3);
  setProgress(0, 1, 'Buscando pasadas de Sentinel-2…');
  const start = new Date(now.getTime() - prefs.days * 86400000);
  let extStart = null;
  let reviewed = 0;
  const iso = (d) => d.toISOString().slice(0, 19) + 'Z';
  const scenes = await searchArea({ bbox, start: iso(start), end: iso(now), collection: S.settings.collection, signal });
  if (!scenes.length) throw new Error('No hay pasadas de Sentinel-2 en ese periodo');
  const st = await accumulate(acc, scenes, { bandset, signal, onProgress: (p) => setProgress(p.done, p.total, p.msg, p.coverage) });
  reviewed += st.reviewed;
  if (prefs.extend && acc.coverage() < 0.998 && prefs.days < 365) {
    extStart = new Date(now.getTime() - 365 * 86400000);
    setProgress(0, 1, 'Quedan huecos: buscando pasadas más antiguas…', acc.coverage());
    const older = await searchArea({ bbox, start: iso(extStart), end: iso(start), collection: S.settings.collection, signal });
    const st2 = await accumulate(acc, older, {
      bandset,
      signal,
      passOffset: st.passCount,
      onlyEmpty: true,
      stopCoverage: 0.999,
      onProgress: (p) => setProgress(p.done, p.total, `Completando huecos · ${p.msg}`, p.coverage),
    });
    reviewed += st2.reviewed;
  }
  setProgress(1, 1, 'Armando la imagen…', acc.coverage());
  await new Promise((r) => setTimeout(r, 30));
  if (!acc.used.size) throw new Error('Todas las pasadas del periodo tienen nubes en el área. Amplía el periodo o usa el detalle Esri.');
  const res = acc.finalize(2, redIdx);

  const perPass = new globalThis.Map();
  for (let i = 0; i < acc.n; i++) if (res.newest[i] >= 0) perPass.set(res.newest[i], (perPass.get(res.newest[i]) || 0) + 1);
  const byDate = [...perPass.entries()].sort((a, b) => a[0] - b[0]);
  const newestP = byDate[0][0];
  const pctOf = (c, n = acc.n) => ((c / n) * 100).toLocaleString('es-PE', { maximumFractionDigits: 1 });
  const covered = res.valid.reduce((a, v) => a + v, 0);
  const gaps = acc.n - covered;
  const datesTxt = [...byDate]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([p, c]) => `${fmtDay(acc.dates[p])} (${pctOf(c)}%)`)
    .join(', ');
  const small = Math.min(grid.width, grid.height) * grid.res < SMALL_M;
  const up = prefs.sharp && !small && acc.n <= 1.6e6;
  const ages = ageClasses(res, acc, now);
  const ageC = ageCanvas(ages.cls, grid.width, grid.height);
  const newestTxt = fmtDay(acc.dates[newestP]);
  const commonRows = [
    ['Periodo analizado', `${fmtDay(start)} al ${fmtDay(now)}${extStart ? `; huecos completados con pasadas desde ${fmtDay(extStart)}` : ''}`],
    ['Dato más reciente', `${newestTxt}, cubre ${pctOf(perPass.get(newestP))}% del área`],
    ['Fechas que aportan', `${datesTxt}${byDate.length > 5 ? ` y ${byDate.length - 5} más` : ''}`],
    ['Pasadas revisadas', `${reviewed} de Sentinel-2; ${acc.used.size} aportaron píxeles despejados`],
    ['Cobertura sin nubes', `${pctOf(covered)}%${gaps ? ` (sin dato despejado: ${pctOf(gaps)}%, rayado en gris)` : ''}`],
    ['Método', `Compuesto multitemporal, ${MODES[prefs.mode].label}. Nubes, cirros y sombras por máscara SCL ampliada 20 m, más control temporal de bruma.`],
    ['Color', COLOR_TXT[prefs.color]],
  ];
  const attribution = `Contiene datos Copernicus Sentinel modificados ${now.getFullYear()} (ESA), vía Earth Search (Element 84, AWS). Procesado con Mirador Satelital.`;
  const generated = `Generado el ${fmtDate.format(now)}, ${fmtTime.format(now)}`;
  const out = [];

  // Lámina Sentinel-2
  const rgba = toRGBA(res, acc.n, prefs.color, ch);
  const base = imageCanvas(rgba, grid.width, grid.height);
  const enh = enhancedCanvas(base, up);
  const f = up ? 2 : 1;
  const sheet = drawSheet({
    img: enh,
    grid,
    places: prefs.places ? placesIn(grid).map((p) => ({ ...p, px: p.px * f, py: p.py * f })) : [],
    age: ageC,
    ageCounts: ages.counts,
    meta: {
      title, org: prefs.org, note, generated,
      subtitle: `Sentinel-2 L2A · compuesto sin nubes · dato más reciente ${newestTxt}`,
      rows: [
        ...commonRows,
        ['Resolución', `${grid.res} m por píxel${up ? '; presentada al doble con remuestreo y realce de bordes (no agrega detalle real)' : ''}${small ? '. Área menor a 1,5 km: a esta escala Sentinel-2 se ve borroso' : ''}`],
        areaRow(grid, bbox),
      ],
      attribution: attribution + ' A 10 m no se distinguen vehículos ni personas.',
    },
  });
  out.push({ kind: 's2', label: 'Sentinel-2 sin nubes (actual, 10 m)', sheet, enh, rgba, grid, bbox, title, suffix: 's2', summary: `Sin nubes ${pctOf(covered)}% · dato más reciente ${newestTxt} · ${acc.used.size} pasadas` });

  // Lámina IA
  if (prefs.ai) {
    if (acc.n > AI_MAX_PX) {
      toast('IA omitida: el área supera 3 × 3 km', 4000);
    } else {
      setProgress(0, 1, 'IA: cargando el modelo (solo la primera vez, unos 20 MB)…');
      const sr = await superResolve(res, grid, { signal, onProgress: (d, t) => setProgress(d, t, `IA: procesando bloque ${d} de ${t}`) });
      const n4 = sr.grid.width * sr.grid.height;
      const rgba4 = toRGBA(sr.result, n4, prefs.color, ch);
      const base4 = imageCanvas(rgba4, sr.grid.width, sr.grid.height);
      const enh4 = stamp(enhancedCanvas(base4, false), 'IA · detalle estimado');
      const sheet4 = drawSheet({
        img: enh4,
        grid: sr.grid,
        places: prefs.places ? placesIn(sr.grid) : [],
        age: ageC,
        ageCounts: ages.counts,
        meta: {
          title, org: prefs.org, note, generated,
          subtitle: `Sentinel-2 L2A · sin nubes · superresolución IA 2,5 m · dato más reciente ${newestTxt}`,
          rows: [
            ...commonRows,
            ['Superresolución IA', 'SEN2SRLite (ESA OpenSR, licencia MIT) amplía las bandas de 10 m a 2,5 m y conserva las frecuencias bajas del satélite. El detalle fino es una estimación del modelo: no usar para medir, contar objetos ni como evidencia única.'],
            ['Resolución', `${sr.grid.res} m por píxel (estimada por IA a partir de ${grid.res} m)`],
            areaRow(sr.grid, bbox),
          ],
          attribution: attribution + ' Superresolución: SEN2SR (ESA OpenSR).',
        },
      });
      out.push({ kind: 'ai', label: 'Sentinel-2 + IA (2,5 m, detalle estimado)', sheet: sheet4, enh: enh4, rgba: rgba4, grid: sr.grid, bbox, title, suffix: 'ia', summary: `IA 2,5 m · dato más reciente ${newestTxt}` });
    }
  }
  return out;
}

// ---- Detalle Esri Wayback ----
const WB_STEPS = [0.3, 0.4, 0.5, 0.6, 0.8, 1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30, 40, 60];
async function buildWayback(prefs, bbox, title, note, signal, now) {
  setProgress(0, 1, 'Detalle Esri: buscando versión…');
  const lon = (bbox[0] + bbox[2]) / 2, lat = (bbox[1] + bbox[3]) / 2;
  const items = R.wbItems?.length ? R.wbItems : await waybackItems();
  const item = items.find((x) => String(x.releaseNum) === prefs.wb) || items[0];
  const m0 = await metaAt(lon, lat, 17, item.releaseNum, signal);
  const srcRes = m0?.resolution || 0.5;
  const steps = WB_STEPS.filter((r) => r >= srcRes * 0.8);
  const grid = planGrid(bbox, 5e6, steps.length ? steps : WB_STEPS);
  const z = pickZoom(bbox, lat, srcRes);
  const { rgba, failed, tiles } = await renderArea(item, grid, z, { signal, onProgress: (d, t) => setProgress(d, t, `Detalle Esri: tesela ${d} de ${t}`) });
  // Fechas de captura en el centro y en cuatro puntos interiores.
  const pts = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].map(([a, b]) => [bbox[0] + (bbox[2] - bbox[0]) * a, bbox[1] + (bbox[3] - bbox[1]) * b]);
  const metas = (await Promise.all(pts.map(([x, y]) => metaAt(x, y, Math.min(z, 18), item.releaseNum, signal)))).filter((m) => m?.date);
  const uniq = [...new globalThis.Map(metas.map((m) => [`${m.date.toISOString().slice(0, 10)}|${m.provider}`, m])).values()].sort((a, b) => b.date - a.date);
  const dateTxt = uniq.length ? uniq.map((m) => `${fmtDayUTC(m.date)} (${m.provider || 's/d'}${m.resolution ? `, ${m.resolution} m` : ''})`).join('; ') : 'sin metadatos para esta zona';
  const oldest = uniq.length ? uniq[uniq.length - 1].date : null;
  const months = oldest ? Math.round((now - oldest) / (30.44 * 86400000)) : null;
  const providers = [...new Set(uniq.map((m) => m.provider).filter(Boolean))].join(', ') || 'Maxar y otros';
  const base = imageCanvas(rgba, grid.width, grid.height);
  const sheet = drawSheet({
    img: base,
    grid,
    places: prefs.places ? placesIn(grid) : [],
    age: null,
    ageCounts: null,
    meta: {
      title, org: prefs.org, note,
      generated: `Generado el ${fmtDate.format(now)}, ${fmtTime.format(now)}`,
      subtitle: `Detalle Esri World Imagery · captura ${uniq.length ? fmtDayUTC(uniq[0].date) : 's/d'} · NO es imagen actual`,
      rows: [
        ['Fuente', `Esri World Imagery, versión Wayback ${item.releaseDateLabel}`],
        ['Fecha de captura', dateTxt],
        ['Antigüedad', months != null ? `${months} meses al ${fmtDay(now)}. Para el estado actual usa la lámina Sentinel-2.` : 'desconocida'],
        ['Resolución', `origen ${srcRes} m; presentada a ${grid.res} m por píxel`],
        areaRow(grid, bbox),
        ...(failed ? [['Aviso', `${failed} de ${tiles} teselas no se descargaron (gris)`]] : []),
      ],
      attribution: `Imagen: Esri World Imagery (${providers}, Earthstar Geographics y comunidad SIG), archivo Wayback. Procesado con Mirador Satelital.`,
    },
  });
  return { kind: 'wb', label: `Detalle Esri (captura ${uniq.length ? fmtDayUTC(uniq[0].date) : 's/d'})`, sheet, enh: base, rgba, grid, bbox, title, suffix: 'detalle', summary: `Detalle ${srcRes} m · captura ${uniq.length ? fmtDayUTC(uniq[0].date) : 's/d'}` };
}

$('#rpGo').addEventListener('click', async () => {
  if (R.running) return;
  if (!navigator.onLine) {
    toast('Necesitas conexión para generar la imagen');
    return;
  }
  const prefs = reportPrefs();
  kv.set('reportPrefs', prefs).catch(() => {});
  const bbox = areaBBox();
  const title = $('#rpTitle').value.trim() || S.place?.name || 'Zona';
  const note = $('#rpNote').value.trim();
  const ctrl = new AbortController();
  R.running = ctrl;
  $('#rpGo').classList.add('busy');
  $('#rpProgress').hidden = false;
  $('#rpResults').innerHTML = '';
  const now = new Date();
  const results = [];
  try {
    if (prefs.source !== 'sentinel') {
      try {
        results.push(await buildWayback(prefs, bbox, title, note, ctrl.signal, now));
      } catch (err) {
        if (err.name === 'AbortError') throw err;
        if (prefs.source === 'wayback') throw err;
        toast(`Detalle Esri no disponible: ${err.message}`, 5000);
      }
    }
    if (prefs.source !== 'wayback') results.push(...(await buildSentinel(prefs, bbox, title, note, ctrl.signal, now)));
    const name = `mirador_${slug(title)}_${now.toISOString().slice(0, 10)}`;
    for (const r of results) {
      r.name = `${name}_${r.suffix}`;
      r.jpg = await canvasBlob(r.sheet, 'image/jpeg', 0.9);
      const thumb = document.createElement('canvas');
      thumb.width = 280;
      thumb.height = Math.round((280 * r.sheet.height) / r.sheet.width);
      thumb.getContext('2d').drawImage(r.sheet, 0, 0, thumb.width, thumb.height);
      await reportsRepo.put({ id: newId(), created: Date.now(), title: `${title} · ${r.label}`, name: r.name, summary: r.summary, jpg: r.jpg, thumb: thumb.toDataURL('image/jpeg', 0.7) });
    }
    const all = await reportsRepo.all();
    for (const old of all.slice(15)) await reportsRepo.remove(old.id);
    if (R.layer) {
      map.removeLayer(R.layer);
      R.layer = null;
    }
    R.results.forEach((r) => r.url && URL.revokeObjectURL(r.url));
    R.results = results;
    renderResults();
    renderHistory();
    $('#rpProgress').hidden = true;
    if ($('#reportModal').hidden) toast('Informe listo · toca ✦ para descargarlo', 5000);
    else $('#rpResults').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    console.error(err);
    $('#rpProgress').hidden = true;
    toast(err.name === 'AbortError' ? 'Generación cancelada' : `No se pudo generar: ${err.message}`, 6000);
  } finally {
    R.running = null;
    $('#rpGo').classList.remove('busy');
  }
});

function renderResults() {
  $('#rpResults').innerHTML = R.results
    .map((r, i) => {
      r.url = URL.createObjectURL(r.jpg);
      return `<div class="resCard" data-i="${i}"><h4>${escapeHtml(r.label)}</h4>
      <img class="preview" src="${r.url}" alt="Vista previa de la lámina">
      <p class="mono small">${escapeHtml(r.summary)}</p>
      <div class="grid2">
        <button class="btn" data-rp="sheetPng">Lámina PNG</button>
        <button class="btn" data-rp="sheetJpg">Lámina JPG</button>
        <button class="btn ghost" data-rp="imgPng">Imagen sola PNG</button>
        <button class="btn ghost" data-rp="tif">GeoTIFF (QGIS)</button>
        <button class="btn ghost" data-rp="share">Compartir lámina</button>
        <button class="btn ghost" data-rp="map">Ver en el mapa</button>
      </div></div>`;
    })
    .join('');
}

function toggleReportLayer(i) {
  const L = R.results[i];
  if (!L) return;
  if (R.layer) {
    map.removeLayer(R.layer);
    R.layer = null;
    if (R.layerIdx === i) {
      toast('Imagen quitada del mapa');
      return;
    }
  }
  ensureProj(L.grid.epsg);
  const g = L.grid;
  R.layer = new ImageLayer({
    zIndex: 30,
    source: new Static({
      url: L.enh.toDataURL('image/jpeg', 0.92),
      imageExtent: [g.x0, g.y0 - g.height * g.res, g.x0 + g.width * g.res, g.y0],
      projection: `EPSG:${g.epsg}`,
      attributions: L.kind === 'wb' ? ESRI_ATTR : S2_ATTR,
    }),
  });
  R.layerIdx = i;
  map.addLayer(R.layer);
  showFrameOnMap(L.bbox, true);
  closeModal();
  toast('Imagen en el mapa · toca ✦ y "Ver en el mapa" para quitarla', 4000);
}

$('#rpResults').addEventListener('click', async (e) => {
  const act = e.target.closest('[data-rp]')?.dataset.rp;
  const i = Number(e.target.closest('.resCard')?.dataset.i);
  const L = R.results[i];
  if (!act || !L) return;
  if (act === 'map') return toggleReportLayer(i);
  const btn = e.target.closest('button');
  btn.classList.add('busy');
  try {
    let msg = '';
    if (act === 'sheetPng') msg = await saveBlob(await canvasBlob(L.sheet, 'image/png'), `${L.name}_lamina.png`);
    else if (act === 'sheetJpg') msg = await saveBlob(L.jpg, `${L.name}_lamina.jpg`);
    else if (act === 'imgPng') msg = await saveBlob(await canvasBlob(L.enh, 'image/png'), `${L.name}_imagen.png`);
    else if (act === 'tif') msg = await saveBlob(geotiffBlob(L.rgba, L.grid), `${L.name}_utm${L.grid.epsg % 100}.tif`);
    else if (act === 'share') msg = await shareBlob(L.jpg, `${L.name}_lamina.jpg`, L.title);
    if (msg) toast(msg, 4000);
  } catch (err) {
    toast('No se pudo guardar: ' + err.message);
  } finally {
    btn.classList.remove('busy');
  }
});

async function renderHistory() {
  const list = await reportsRepo.all().catch(() => []);
  const ul = $('#rpHistory');
  if (!list.length) {
    ul.innerHTML = '<li class="small muted">Aún no generas informes.</li>';
    return;
  }
  ul.innerHTML = list
    .map(
      (r) => `<li data-id="${r.id}"><img src="${r.thumb}" alt=""><div class="hb"><b>${escapeHtml(r.title)}</b><span class="muted mono">${fmtDate.format(new Date(r.created))} · ${escapeHtml(r.summary || '')}</span></div>
      <div class="ha"><button class="mini" data-h="save" title="Guardar">⤓</button><button class="mini" data-h="share" title="Compartir">↗</button><button class="mini danger" data-h="del" title="Borrar">✕</button></div></li>`
    )
    .join('');
}

$('#rpHistory').addEventListener('click', async (e) => {
  const act = e.target.closest('[data-h]')?.dataset.h;
  const id = e.target.closest('li')?.dataset.id;
  if (!act || !id) return;
  const r = (await reportsRepo.all()).find((x) => x.id === id);
  if (!r) return;
  try {
    if (act === 'del') {
      await reportsRepo.remove(id);
      renderHistory();
    } else if (act === 'save') toast(await saveBlob(r.jpg, `${r.name}_lamina.jpg`), 4000);
    else if (act === 'share') {
      const m = await shareBlob(r.jpg, `${r.name}_lamina.jpg`, r.title);
      if (m) toast(m);
    }
  } catch (err) {
    toast('No se pudo: ' + err.message);
  }
});

// ---------- Fondo Esri por versión (Wayback) ----------
let wbInfoTimer;
async function fillWbReleases() {
  const c = toLonLat(map.getView().getCenter());
  const sel = $('#wbRelease');
  sel.hidden = false;
  if (!S.wbList) {
    sel.innerHTML = '<option>Buscando versiones…</option>';
    try {
      S.wbList = await localItems(c[0], c[1], Math.min(17, Math.round(map.getView().getZoom())));
    } catch {
      sel.innerHTML = '<option>Sin conexión con Esri Wayback</option>';
      return;
    }
  }
  sel.innerHTML = S.wbList.map((it, i) => `<option value="${it.releaseNum}">${i === 0 ? 'Más reciente · ' : ''}versión ${it.releaseDateLabel}</option>`).join('');
  if (S.wbRelease && S.wbList.some((it) => it.releaseNum === S.wbRelease)) sel.value = String(S.wbRelease);
  setWaybackBase(Number(sel.value));
}

function setWaybackBase(releaseNum) {
  const it = S.wbList?.find((x) => x.releaseNum === releaseNum) || S.wbList?.[0];
  if (!it) return;
  S.wbRelease = it.releaseNum;
  baseLayers.wayback.setSource(new XYZ({ url: `${tileTemplate(it)}?blankTile=false`, maxZoom: 19, crossOrigin: 'anonymous', attributions: `Esri World Imagery Wayback ${it.releaseDateLabel}` }));
  baseLayers.wayback.setVisible(S.base === 'wayback');
  updateBaseInfo();
}

function updateBaseInfo() {
  clearTimeout(wbInfoTimer);
  const el = $('#wbInfo');
  if (S.base !== 'wayback' && S.base !== 'esri') {
    el.textContent = '';
    return;
  }
  wbInfoTimer = setTimeout(async () => {
    const rel = S.base === 'wayback' ? S.wbRelease : (await latestItem().catch(() => null))?.releaseNum;
    if (!rel) return;
    const [lon, lat] = toLonLat(map.getView().getCenter());
    const m = await metaAt(lon, lat, Math.min(19, Math.round(map.getView().getZoom())), rel);
    el.textContent = m?.date ? `Fondo en el centro: captura ${fmtDayUTC(m.date)} · ${m.provider || ''}${m.resolution ? ` · ${m.resolution} m` : ''}` : '';
  }, 500);
}
map.on('moveend', () => {
  if (!$('#layersModal').hidden) updateBaseInfo();
});
$('#wbRelease').addEventListener('change', (e) => {
  setWaybackBase(Number(e.target.value));
  saveUiPrefs();
});

// ---------- Conexión ----------
function updateOnline() {
  $('#offline').hidden = navigator.onLine;
}
window.addEventListener('online', () => {
  updateOnline();
  if (S.offlineList) runSearch();
});
window.addEventListener('offline', updateOnline);

// ---------- Inicio ----------
async function init() {
  updateOnline();
  const saved = await kv.get('settings').catch(() => null);
  if (saved) S.settings = { ...DEFAULT_SETTINGS, ...saved };
  const ui = await kv.get('ui').catch(() => null);
  if (ui) {
    S.base = ui.base || 'esri';
    S.mode = ui.mode || 'natural';
    if (ui.gibs) S.gibs = { ...S.gibs, ...ui.gibs, on: false };
    labelsLayer.setVisible(!!ui.labels);
    baseLayers.esri.setVisible(S.base === 'esri');
    baseLayers.osm.setVisible(S.base === 'osm');
    S.wbRelease = ui.wbRelease;
    if (S.base === 'wayback') fillWbReleases().catch(() => {});
  }
  gibsLayer.setSource(gibsSource());
  updatePadding();
  await loadPlaces();
  const last = await kv.get('lastPlace').catch(() => null);
  const start = (last && (S.places.find((p) => p.id === last.id) || (last.temp ? last : null))) || S.places[0];
  map.getView().setCenter(fromLonLat([start.lon, start.lat]));
  selectPlace(start, { fly: false, search: navigator.onLine });
  if (!navigator.onLine) runSearch();
}
init();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
