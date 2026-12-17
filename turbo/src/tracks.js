// Turbo Legends · pistas
// Cada pista es una curva cerrada en 3D. La carretera, los muros y los objetos se construyen a lo largo de ella
// y el juego trabaja en "coordenadas de pista": s = distancia recorrida, d = desplazamiento lateral, y = altura.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

export function canvasTex(w, h, fn, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
  return t;
}
export const glowTex = canvasTex(64, 64, (g, w) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });

const V = (x, y, z) => new THREE.Vector3(x, y, z);
function vc(g, c) { const k = new THREE.Color(c); g = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n); const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
const vcBox = () => mergeGeometries([vc(new THREE.BoxGeometry(1, .5, 1).translate(0, -.15, 0), 0x8a3a1a), vc(new THREE.BoxGeometry(.8, .45, .5).translate(0, .3, -.05), 0x5a4a3a)]);

export const TRACKS = [
  {
    id: 'neon', name: 'Neon Mega City', tag: 'Noche · ocho con paso elevado · saltos de azotea', laps: 3, W: 20, ground: -0.2, grip: 1, weather: 'rain',
    pts: () => { const a = []; for (let i = 0; i < 40; i++) { const t = i / 40 * TAU; a.push(V(290 * Math.cos(t), 6.5 + 6.5 * Math.sin(t), 410 * Math.sin(t) * Math.cos(t))); } return a; },
    ramps: [{ u: .30, gap: 0 }, { u: .70, gap: 0 }], boosts: [{ u: .02, d: 0 }, { u: .46, d: -5 }, { u: .55, d: 5 }, { u: .93, d: 0 }],
    items: [.08, .34, .62, .86], coins: [[.12, 0], [.18, -5], [.40, 5], [.66, -5], [.75, 4], [.95, -2]], hazards: [], ice: [], tunnels: [],
    theme: { night: true, sky: ['#030008', '#22073f', '#a01e7a'], fog: 0x1c0a33, fogD: .0042, hemi: [0xb09cff, 0x2a1440, 1.7], sun: [0xff8ad0, .9, -1, 2, 1],
      road: ['#2c2840', '#ff4fd8', '#2bd9ff'], wall: 0x3e3060, neonL: 0xff2bd6, neonR: 0x2bd9ff, scenery: 'city' }
  },
  {
    id: 'canyon', name: 'Canyon Desert Route', tag: 'Día · salto sobre el abismo · arco de roca', laps: 2, W: 21, ground: -6, grip: 1, weather: 'dust',
    pts: () => [V(0, 2, 0), V(170, 7, -30), V(340, 14, -20), V(480, 14, 60), V(540, 9, 210), V(450, 5, 340), V(280, 3, 360), V(130, 4, 450), V(-60, 9, 480), V(-240, 7, 410), V(-340, 4, 260), V(-310, 2, 100), V(-170, 1, 25)],
    ramps: [{ u: .155, gap: 26 }, { u: .56, gap: 0 }], boosts: [{ u: .03, d: 0 }, { u: .12, d: 0 }, { u: .64, d: -4 }, { u: .82, d: 4 }],
    items: [.07, .30, .50, .76], coins: [[.20, 0], [.35, -4], [.45, 4], [.60, 0], [.70, -3], [.88, 3]], hazards: [{ u: .40, d: -5, t: 'rock' }, { u: .43, d: 4, t: 'rock' }, { u: .72, d: 0, t: 'rock' }, { u: .91, d: -6, t: 'rock' }], ice: [], tunnels: [],
    theme: { night: false, sky: ['#3a6ab0', '#e3aa72', '#ffd9a8'], fog: 0xe2b086, fogD: .0024, hemi: [0xffe6c8, 0x8a4a22, 1.35], sun: [0xffdcaa, 1.7, -1, 1.2, .4],
      road: ['#4a4440', '#f2c230', '#f2f2f2'], wall: 0xa86c46, neonL: 0xffa22a, neonR: 0xff5a2a, scenery: 'canyon' }
  },
  {
    id: 'jungle', name: 'Jungle Coast Highway', tag: 'Costa tropical · túnel de cascada · lluvia', laps: 2, W: 20, ground: -3, grip: .96, weather: 'rain',
    pts: () => [V(0, 4, 0), V(180, 6, -20), V(330, 10, 30), V(430, 14, 150), V(390, 12, 300), V(250, 8, 390), V(80, 5, 430), V(-90, 7, 390), V(-210, 11, 270), V(-230, 8, 120), V(-130, 5, 30)],
    ramps: [{ u: .22, gap: 0 }, { u: .80, gap: 18 }], boosts: [{ u: .03, d: 0 }, { u: .36, d: 4 }, { u: .66, d: -4 }, { u: .74, d: 0 }],
    items: [.10, .32, .58, .88], coins: [[.15, 0], [.28, -4], [.45, 3], [.62, -3], [.70, 4], [.93, 0]], hazards: [{ u: .27, d: 5, t: 'rock' }, { u: .52, d: -5, t: 'rock' }], ice: [], tunnels: [{ u0: .47, u1: .53, k: 'cave' }],
    theme: { night: false, sky: ['#2a6ec0', '#8fd0ee', '#e8f6ff'], fog: 0x9cc8d8, fogD: .0028, hemi: [0xe8fff0, 0x2a5a3a, 1.35], sun: [0xfff2d0, 1.5, .6, 1.4, -.8],
      road: ['#3a3a40', '#f2f2f2', '#ffd23a'], wall: 0x6a8a6a, neonL: 0x3aff8a, neonR: 0x3ad8ff, scenery: 'jungle' }
  },
  {
    id: 'snow', name: 'Snow Mountain Pass', tag: 'Alpes · cueva de hielo · viaducto · nieve', laps: 2, W: 20, ground: 0, grip: .9, weather: 'snow',
    pts: () => [V(0, 5, 0), V(160, 10, -30), V(300, 18, 10), V(360, 26, 120), V(280, 32, 200), V(150, 36, 170), V(60, 40, 240), V(120, 44, 350), V(280, 40, 400), V(400, 30, 330), V(430, 20, 200), V(500, 12, 80), V(420, 6, -60), V(250, 4, -120), V(80, 3, -90)],
    ramps: [{ u: .64, gap: 18 }, { u: .24, gap: 0 }], boosts: [{ u: .03, d: 0 }, { u: .56, d: 0 }, { u: .85, d: -4 }],
    items: [.09, .33, .52, .78], coins: [[.14, 0], [.30, 4], [.47, -4], [.70, 0], [.90, 3]], hazards: [], ice: [{ u: .17, len: 40, d: -3, w: 9 }, { u: .60, len: 30, d: 3, w: 10 }, { u: .88, len: 45, d: 0, w: 12 }], tunnels: [{ u0: .38, u1: .46, k: 'ice' }],
    theme: { night: false, sky: ['#5a86c8', '#b8d4f0', '#f4f8ff'], fog: 0xd4e2f0, fogD: .0032, hemi: [0xf4f8ff, 0x8a9ab0, 1.4], sun: [0xffffff, 1.3, -1, 1.5, .6],
      road: ['#4a4e58', '#f2f2f2', '#7ac8ff'], wall: 0x9aa4b4, neonL: 0x7ac8ff, neonR: 0x7ac8ff, scenery: 'snow' }
  },
  {
    id: 'refinery', name: 'Industrial Refinery Night Run', tag: 'Noche · barriles explosivos · fuego', laps: 3, W: 19, ground: -0.2, grip: 1, weather: null,
    pts: () => [V(0, 0, 0), V(200, 0, 0), V(265, 1, 55), V(235, 4, 145), V(130, 7, 175), V(90, 9, 245), V(150, 9, 325), V(290, 6, 335), V(350, 3, 255), V(440, 1, 265), V(470, 1, 385), V(340, 3, 455), V(140, 5, 445), V(-30, 4, 385), V(-85, 2, 235), V(-55, 1, 85)],
    ramps: [{ u: .34, gap: 16 }, { u: .72, gap: 0 }], boosts: [{ u: .02, d: 0 }, { u: .52, d: 3 }, { u: .90, d: -3 }],
    items: [.09, .30, .57, .80], coins: [[.15, 0], [.24, 3], [.45, -3], [.63, 0], [.85, 3]], hazards: [{ u: .20, d: -4, t: 'barrel' }, { u: .21, d: 5, t: 'barrel' }, { u: .48, d: 0, t: 'barrel' }, { u: .66, d: -6, t: 'barrel' }, { u: .84, d: 5, t: 'barrel' }], ice: [], tunnels: [{ u0: .12, u1: .16, k: 'arch' }],
    theme: { night: true, sky: ['#04050c', '#161a2c', '#c4521a'], fog: 0x15151f, fogD: .0048, hemi: [0xa0aad0, 0x3a2a18, 1.6], sun: [0xffa060, 1, 1, 1.5, -1],
      road: ['#2e2e36', '#ffc21a', '#ff3a2a'], wall: 0x4c4c5c, neonL: 0xffc21a, neonR: 0xff3a2a, scenery: 'refinery' }
  },
  {
    id: 'arena', name: 'Monster Arena', tag: 'Páramo · rampas gigantes · aro de fuego', laps: 3, W: 22, ground: -0.2, grip: .95, weather: 'dust',
    pts: () => [V(0, 0, 0), V(160, 0, -10), V(250, 2, 60), V(240, 4, 170), V(150, 2, 230), V(60, 6, 200), V(-30, 8, 260), V(-150, 4, 250), V(-220, 1, 160), V(-200, 0, 40), V(-110, 0, -20)],
    ramps: [{ u: .10, gap: 20 }, { u: .35, gap: 0 }, { u: .56, gap: 0 }, { u: .78, gap: 0 }], boosts: [{ u: .04, d: 0 }, { u: .30, d: 0 }, { u: .70, d: 0 }],
    items: [.18, .45, .64, .90], coins: [[.22, 0], [.40, -5], [.50, 5], [.60, 0], [.84, -4]], hazards: [{ u: .25, d: -6, t: 'barrel' }, { u: .26, d: 6, t: 'barrel' }, { u: .47, d: 0, t: 'barrel' }, { u: .68, d: -7, t: 'barrel' }, { u: .69, d: 7, t: 'barrel' }, { u: .95, d: 0, t: 'barrel' }], ice: [], tunnels: [],
    theme: { night: false, sky: ['#6a4a5a', '#e0905a', '#ffc890'], fog: 0xc89068, fogD: .0036, hemi: [0xffe0c0, 0x5a3a22, 1.35], sun: [0xffc890, 1.5, 1, 1.1, .5],
      road: ['#6a4e36', '#e8d0a0', '#ff6a2a'], wall: 0x5a4a3a, neonL: 0xff6a2a, neonR: 0xffd23a, scenery: 'arena', dirt: true }
  }
];

function roadTex(c, dirt) {
  return canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = c[0]; g.fillRect(0, 0, w, h);
    if (dirt) { for (let i = 0; i < 1800; i++) { const v = Math.random() * 50 - 25; g.fillStyle = `rgba(${110 + v},${80 + v},${50 + v},.35)`; g.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 5, 2 + Math.random() * 4); } g.fillStyle = 'rgba(40,25,15,.35)'; g.fillRect(w * .22, 0, 26, h); g.fillRect(w * .66, 0, 26, h); g.fillStyle = c[2]; g.fillRect(6, 0, 5, h); g.fillRect(w - 11, 0, 5, h); return; }
    for (let i = 0; i < 2600; i++) { const v = Math.random() * 30 - 15; g.fillStyle = `rgba(${128 + v},${128 + v},${128 + v},.07)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    g.fillStyle = c[2]; g.fillRect(8, 0, 6, h); g.fillRect(w - 14, 0, 6, h);
    g.fillStyle = c[1]; for (let y = 0; y < h; y += 128) { g.fillRect(w / 3 - 2, y, 4, 64); g.fillRect(2 * w / 3 - 2, y, 4, 64); }
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, 4, h); g.fillRect(w - 4, 0, 4, h);
  }, true);
}

// Construye la pista y devuelve funciones de muestreo sin crear objetos por cuadro.
export function buildTrack(def) {
  seed = def.id.length * 977 + 13;
  const curve = new THREE.CatmullRomCurve3(def.pts(), true, 'centripetal', .5);
  const L = curve.getLength(), N = Math.ceil(L / 2), st = L / N, W = def.W;
  const P = new Float32Array(N * 3), Tn = new Float32Array(N * 3), Nn = new Float32Array(N * 3), Un = new Float32Array(N * 3), K = new Float32Array(N), kick = new Float32Array(N), gap = new Uint8Array(N);
  const p = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < N; i++) { curve.getPointAt(i / N, p); curve.getTangentAt(i / N, t); P.set([p.x, p.y, p.z], i * 3); Tn.set([t.x, t.y, t.z], i * 3); }
  // curvatura con signo (positiva = curva a la derecha) y peralte suavizado
  const hn = (i, o) => { const tx = Tn[i * 3], tz = Tn[i * 3 + 2], l = Math.hypot(tx, tz) || 1; o.set(-tz / l, 0, tx / l); return o; };
  const kr = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = (i - 2 + N) % N, b = (i + 2) % N; hn(i, n); kr[i] = ((Tn[b * 3] - Tn[a * 3]) * n.x + (Tn[b * 3 + 2] - Tn[a * 3 + 2]) * n.z) / (4 * st); }
  for (let i = 0; i < N; i++) { let s = 0; for (let k = -6; k <= 6; k++) s += kr[(i + k + N) % N]; K[i] = s / 13; }
  for (let i = 0; i < N; i++) {
    hn(i, n); const bank = Math.max(-.26, Math.min(.26, K[i] * 32));
    t.set(Tn[i * 3], Tn[i * 3 + 1], Tn[i * 3 + 2]);
    n.applyAxisAngle(t, bank); n.normalize(); const u = new THREE.Vector3().crossVectors(n, t).normalize();
    Nn.set([n.x, n.y, n.z], i * 3); Un.set([u.x, u.y, u.z], i * 3);
  }
  // rampas y abismos
  const ramps = def.ramps.map(r => ({ s0: r.u * L, gap: r.gap, s1: r.u * L + r.gap }));
  for (const r of ramps) {
    for (let i = 0; i < N; i++) {
      let s = i * st, ds = s - r.s0; if (ds < -L / 2) ds += L; if (ds > L / 2) ds -= L;
      if (ds > -14 && ds <= 0) kick[i] = Math.max(kick[i], 1.9 * (1 + ds / 14));
      if (r.gap && ds > 0 && ds < r.gap) gap[i] = 1;
      if (!r.gap && ds > 0 && ds < 3) kick[i] = Math.max(kick[i], 1.9 * (1 - ds / 3));
    }
  }
  const T = { def, L, N, st, W, K, kick, gap, ramps, ground: def.ground };
  const idx = s => { const sm = ((s % L) + L) % L, f = sm / st; let i = Math.floor(f); const fr = f - i; i %= N; return [i, (i + 1) % N, fr]; };
  // salidas reutilizables
  T.frame = (s, Po, Fo, Uo, No) => {
    const sm = ((s % L) + L) % L, f = sm / st; let i = Math.floor(f) % N; const j = (i + 1) % N, fr = f - Math.floor(f);
    const a = i * 3, b = j * 3, g = 1 - fr;
    Po.set(P[a] * g + P[b] * fr, P[a + 1] * g + P[b + 1] * fr, P[a + 2] * g + P[b + 2] * fr);
    if (Fo) Fo.set(Tn[a] * g + Tn[b] * fr, Tn[a + 1] * g + Tn[b + 1] * fr, Tn[a + 2] * g + Tn[b + 2] * fr).normalize();
    if (Uo) Uo.set(Un[a] * g + Un[b] * fr, Un[a + 1] * g + Un[b + 1] * fr, Un[a + 2] * g + Un[b + 2] * fr).normalize();
    if (No) No.set(Nn[a] * g + Nn[b] * fr, Nn[a + 1] * g + Nn[b + 1] * fr, Nn[a + 2] * g + Nn[b + 2] * fr).normalize();
  };
  const _p = new THREE.Vector3(), _u = new THREE.Vector3(), _n = new THREE.Vector3();
  T.pos = (s, d, h, out) => { T.frame(s, _p, null, _u, _n); return out.set(_p.x + _n.x * d + _u.x * h, _p.y + _n.y * d + _u.y * h, _p.z + _n.z * d + _u.z * h); };
  T.curv = s => { const sm = ((s % L) + L) % L; return K[Math.floor(sm / st) % N]; };
  T.kickAt = s => { const sm = ((s % L) + L) % L, f = sm / st, i = Math.floor(f) % N, j = (i + 1) % N, fr = f - Math.floor(f); return kick[i] * (1 - fr) + kick[j] * fr; };
  T.gapAt = s => { const sm = ((s % L) + L) % L; return gap[Math.floor(sm / st) % N] === 1; };
  T.wrap = x => { x %= L; if (x > L / 2) x -= L; if (x < -L / 2) x += L; return x; };

  const group = new THREE.Group(); T.group = group;
  const th = def.theme;
  // ---------- carretera, base y muros ----------
  const rv = [], ru = [], rn = [], ri = [], wv = [], wi = [], nv = [], nc = [], ni = [], uv_ = [], ui = [];
  const cL = new THREE.Color(th.neonL), cR = new THREE.Color(th.neonR);
  for (let i = 0; i <= N; i++) {
    const k = i % N, a = k * 3, px = P[a], py = P[a + 1], pz = P[a + 2], nx = Nn[a], ny = Nn[a + 1], nz = Nn[a + 2], ux = Un[a], uy = Un[a + 1], uz = Un[a + 2], kh = kick[k];
    const hw = W / 2, sv = i * st / 14;
    const lx = px - nx * hw + ux * kh, ly = py - ny * hw + uy * kh, lz = pz - nz * hw + uz * kh, rx = px + nx * hw + ux * kh, ry = py + ny * hw + uy * kh, rz = pz + nz * hw + uz * kh;
    rv.push(lx, ly, lz, rx, ry, rz); ru.push(0, sv, 1, sv); rn.push(ux, uy, uz, ux, uy, uz);
    // base inferior
    uv_.push(lx - ux * .9, ly - uy * .9, lz - uz * .9, rx - ux * .9, ry - uy * .9, rz - uz * .9);
    // muros (izq: base y tope, der: base y tope) y franja neón
    const wh = 1.05;
    wv.push(lx, ly, lz, lx + ux * wh, ly + uy * wh, lz + uz * wh, rx, ry, rz, rx + ux * wh, ry + uy * wh, rz + uz * wh);
    nv.push(lx + ux * wh, ly + uy * wh, lz + uz * wh, lx + ux * (wh + .16) - nx * .02, ly + uy * (wh + .16), lz + uz * (wh + .16) - nz * .02, rx + ux * wh, ry + uy * wh, rz + uz * wh, rx + ux * (wh + .16) + nx * .02, ry + uy * (wh + .16), rz + uz * (wh + .16) + nz * .02);
    nc.push(cL.r, cL.g, cL.b, cL.r, cL.g, cL.b, cR.r, cR.g, cR.b, cR.r, cR.g, cR.b);
    if (i < N && !gap[k] && !gap[(k + 1) % N]) {
      const o = i * 2; ri.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
      const q = i * 4; wi.push(q, q + 4, q + 1, q + 1, q + 4, q + 5, q + 2, q + 3, q + 6, q + 3, q + 7, q + 6);
      ni.push(q, q + 4, q + 1, q + 1, q + 4, q + 5, q + 2, q + 3, q + 6, q + 3, q + 7, q + 6);
    }
  }
  const mkGeo = (pos, idx2, extra) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (extra) for (const k in extra) g.setAttribute(k, new THREE.Float32BufferAttribute(extra[k][0], extra[k][1])); g.setIndex(idx2); return g; };
  const roadG = mkGeo(rv, ri, { uv: [ru, 2], normal: [rn, 3] });
  const roadM = new THREE.MeshLambertMaterial({ map: roadTex(th.road, th.dirt) });
  group.add(new THREE.Mesh(roadG, roadM));
  const underIdx = []; for (let i = 0; i < N; i++) { if (gap[i] || gap[(i + 1) % N]) continue; const o = i * 2; underIdx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  const underG = mkGeo(uv_, underIdx); underG.computeVertexNormals();
  group.add(new THREE.Mesh(underG, new THREE.MeshLambertMaterial({ color: 0x15121c, side: THREE.DoubleSide })));
  const wallG = mkGeo(wv, wi); wallG.computeVertexNormals();
  group.add(new THREE.Mesh(wallG, new THREE.MeshLambertMaterial({ color: th.wall, side: THREE.DoubleSide })));
  const neonG = mkGeo(nv, ni, { color: [nc, 3] });
  group.add(new THREE.Mesh(neonG, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })));

  // pilares bajo tramos elevados
  const pil = [];
  for (let i = 0; i < N; i += 9) { const a = i * 3; if (gap[i]) continue; const top = P[a + 1] - .9, hgt = top - def.ground; if (hgt <= 2.4) continue;
    let blocked = false; for (let j = 0; j < N; j += 2) { let di = Math.abs(i - j); di = Math.min(di, N - di); if (di < 25) continue; const b = j * 3; if (P[b + 1] < top - 1 && Math.hypot(P[b] - P[a], P[b + 2] - P[a + 2]) < W / 2 + 3) { blocked = true; break; } }
    if (!blocked) pil.push([P[a], top, P[a + 2], hgt]); }
  if (pil.length) {
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.2, 1, 8), new THREE.MeshLambertMaterial({ color: th.scenery === 'canyon' ? 0x8a4a2a : th.scenery === 'snow' ? 0x8a8e98 : th.scenery === 'jungle' ? 0x9a9a8a : 0x2a2436 }), pil.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    pil.forEach(([x, top, z, h], k) => { sc.set(1.3, h, 1.3); m4.compose(V(x, top - h / 2, z), q, sc); im.setMatrixAt(k, m4); });
    group.add(im);
  }
  // ---------- línea de meta y arco ----------
  {
    const fp = new THREE.Vector3(), ff = new THREE.Vector3(), fu = new THREE.Vector3(), fn = new THREE.Vector3(); T.frame(0, fp, ff, fu, fn);
    const chk = canvasTex(256, 32, (g, w, h) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#eee'; g.fillRect(x * 16, y * 16, 16, 16); } });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(W, 3), new THREE.MeshLambertMaterial({ map: chk }));
    const m = new THREE.Matrix4().makeBasis(fn, ff, fu); line.quaternion.setFromRotationMatrix(m); line.position.copy(fp).addScaledVector(fu, .04); group.add(line);
    const arch = new THREE.Group(); const am = new THREE.MeshLambertMaterial({ color: 0x1a1626 });
    for (const sd of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(1.2, 9, 1.2), am); c.position.set(0, 4.5, sd * (W / 2 + 1)); arch.add(c); }
    const sign = canvasTex(512, 64, (g, w, h) => { g.fillStyle = '#0d0a16'; g.fillRect(0, 0, w, h); g.font = 'italic 900 46px Arial Black, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ff2b5c'; g.fillText('TURBO LEGENDS', w / 2, h / 2 + 2); g.strokeStyle = '#ffd23a'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6); });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, W + 3.4), [am, am, am, am, new THREE.MeshBasicMaterial({ map: sign, fog: false }), new THREE.MeshBasicMaterial({ map: sign, fog: false })]);
    beam.position.set(0, 9.2, 0); arch.add(beam);
    const mb = new THREE.Matrix4().makeBasis(ff, fu, fn); arch.quaternion.setFromRotationMatrix(mb); arch.position.copy(fp); group.add(arch);
  }
  // ---------- placas de turbo ----------
  T.boosts = def.boosts.map(b => ({ s0: b.u * L, s1: b.u * L + 12, d: b.d, w: 5 }));
  {
    const at = canvasTex(64, 128, (g, w, h) => { g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, w, h); g.fillStyle = '#ffd23a'; for (let y = 8; y < h; y += 42) { g.beginPath(); g.moveTo(6, y + 26); g.lineTo(32, y); g.lineTo(58, y + 26); g.lineTo(46, y + 26); g.lineTo(32, y + 12); g.lineTo(18, y + 26); g.closePath(); g.fill(); } });
    const geos = []; const pp = new THREE.Vector3();
    for (const b of T.boosts) {
      const pos = [], uv = [], id = []; let r = 0;
      for (let s = b.s0; s <= b.s1 + .01; s += 2) { for (const sd of [-1, 1]) { T.pos(s, b.d + sd * b.w / 2, T.kickAt(s) + .05, pp); pos.push(pp.x, pp.y, pp.z); uv.push(sd < 0 ? 0 : 1, (s - b.s0) / 12 * 1.5); } if (r) { const o = (r - 1) * 2; id.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } r++; }
      geos.push(mkGeo(pos, id, { uv: [uv, 2] }));
    }
    const bg = mergeGeometries(geos.map(g => g.toNonIndexed()));
    group.add(new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ map: at, transparent: true, depthWrite: false, fog: false })));
  }
  // ---------- cajas de armas y monedas ----------
  T.boxes = []; for (const u of def.items) for (const d of [-.32, -.11, .11, .32]) T.boxes.push({ s: u * L, d: d * W, on: true, t: 0 });
  T.coins = []; for (const [u, d] of def.coins) for (let k = 0; k < 7; k++) T.coins.push({ s: u * L + k * 5, d, on: true, t: 0 });
  // cámaras de televisión a un costado
  T.cams = []; for (let s = 30, k = 0; s < L; s += 150, k++) { const o = new THREE.Vector3(); T.pos(s, (k % 2 ? 1 : -1) * (W / 2 + 10), 7, o); T.cams.push({ s, p: o }); }
  // minimapa (planta)
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (let i = 0; i < N; i++) { mnx = Math.min(mnx, P[i * 3]); mxx = Math.max(mxx, P[i * 3]); mnz = Math.min(mnz, P[i * 3 + 2]); mxz = Math.max(mxz, P[i * 3 + 2]); }
  T.bounds = { mnx, mxx, mnz, mxz };
  T.mini = []; for (let i = 0; i < N; i += 3) T.mini.push(P[i * 3], P[i * 3 + 2]);

  // ---------- cielo, suelo y escenografía ----------
  const sky = canvasTex(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, th.sky[0]); gr.addColorStop(.62, th.sky[1]); gr.addColorStop(1, th.sky[2]); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  T.sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 12), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, fog: false, depthWrite: false })); group.add(T.sky);
  if (th.night) { const n2 = 700, sp = new Float32Array(n2 * 3); for (let i = 0; i < n2; i++) { const a = rnd() * TAU, e = rnd() * .5 + .08; sp.set([Math.cos(a) * Math.cos(e) * 1300, Math.sin(e) * 1300, Math.sin(a) * Math.cos(e) * 1300], i * 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(sp, 3)); T.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false })); group.add(T.stars); }
  else { const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd8a0, fog: false, depthWrite: false, blending: THREE.AdditiveBlending })); sun.scale.set(520, 520, 1); sun.position.set(-900, 260, 500); group.add(sun); T.sun = sun; }
  const gTex = th.scenery === 'city' ? canvasTex(128, 128, (g, w) => { g.fillStyle = '#0a0814'; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(160,60,255,.55)'; g.lineWidth = 2; g.strokeRect(0, 0, w, w); }, true)
    : th.scenery === 'canyon' ? canvasTex(128, 128, (g, w) => { g.fillStyle = '#c07a44'; g.fillRect(0, 0, w, w); for (let i = 0; i < 900; i++) { const v = rnd() * 40 - 20; g.fillStyle = `rgba(${190 + v},${120 + v},${70 + v},.5)`; g.fillRect(rnd() * w, rnd() * w, 2, 2); } }, true)
      : th.scenery === 'jungle' ? canvasTex(128, 128, (g, w) => { g.fillStyle = '#1a6a9a'; g.fillRect(0, 0, w, w); for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * .18})`; g.fillRect(rnd() * w, rnd() * w, 6 + rnd() * 10, 1); } }, true)
      : th.scenery === 'snow' ? canvasTex(128, 128, (g, w) => { g.fillStyle = '#e8eef6'; g.fillRect(0, 0, w, w); for (let i = 0; i < 500; i++) { const v = rnd() * 30; g.fillStyle = `rgba(${200 + v},${210 + v},${230},.5)`; g.fillRect(rnd() * w, rnd() * w, 2, 2); } }, true)
      : th.scenery === 'arena' ? canvasTex(128, 128, (g, w) => { g.fillStyle = '#8a6440'; g.fillRect(0, 0, w, w); for (let i = 0; i < 900; i++) { const v = rnd() * 40 - 20; g.fillStyle = `rgba(${140 + v},${100 + v},${60 + v},.5)`; g.fillRect(rnd() * w, rnd() * w, 3, 2); } }, true)
      : canvasTex(128, 128, (g, w) => { g.fillStyle = '#15161b'; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 2; g.strokeRect(0, 0, w, w); g.fillStyle = 'rgba(255,190,30,.25)'; g.fillRect(0, w / 2 - 2, w, 4); }, true);
  gTex.repeat.set(140, 140);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: gTex }));
  ground.position.set((mnx + mxx) / 2, def.ground, (mnz + mxz) / 2); group.add(ground);

  // rejilla gruesa para saber si un punto está cerca de la pista
  const cell = 30, hash = new Map(); for (let i = 0; i < N; i += 2) { const k = Math.floor(P[i * 3] / cell) + ',' + Math.floor(P[i * 3 + 2] / cell); hash.set(k, 1); }
  const nearTrack = (x, z, r) => { const c = Math.ceil(r / cell); const cx = Math.floor(x / cell), cz = Math.floor(z / cell); for (let a = -c; a <= c; a++) for (let b = -c; b <= c; b++) if (hash.has((cx + a) + ',' + (cz + b))) return true; return false; };
  const cx0 = mnx - 320, cx1 = mxx + 320, cz0 = mnz - 320, cz1 = mxz + 320;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), scl = new THREE.Vector3(), pos = new THREE.Vector3();
  const inst = (geo, mat, list) => { if (!list.length) return null; const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((o, k) => { q.setFromAxisAngle(up, o[6] || 0); scl.set(o[3], o[4], o[5]); pos.set(o[0], o[1], o[2]); m4.compose(pos, q, scl); im.setMatrixAt(k, m4); }); group.add(im); return im; };
  T.flames = [];
  if (th.scenery === 'city') {
    const win = (hue) => canvasTex(64, 256, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); for (let y = 6; y < h; y += 9) for (let x = 4; x < w; x += 10) { if (rnd() < .42) { g.fillStyle = hue[Math.floor(rnd() * hue.length)]; g.fillRect(x, y, 6, 5); } } }, true);
    const lists = [[], [], []];
    for (let x = cx0; x < cx1; x += 44) for (let z = cz0; z < cz1; z += 44) {
      const jx = x + rnd() * 18, jz = z + rnd() * 18, w = 14 + rnd() * 18, dd = 14 + rnd() * 18;
      if (nearTrack(jx, jz, 34)) continue; const h = 28 + Math.pow(rnd(), 1.6) * 170; lists[Math.floor(rnd() * 3)].push([jx, def.ground + h / 2, jz, w, h, dd, 0]);
    }
    const hues = [['#2be0ff', '#7af2ff', '#ffffff'], ['#ff4fd8', '#ff9ae6', '#ffd23a'], ['#ffb03a', '#ffe0a0', '#8a6cff']];
    lists.forEach((l, k) => { const tx = win(hues[k]); tx.repeat.set(1, 3); inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0x0e0c18, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: .95 }), l); });
    // pantallas gigantes junto a la pista
    const ads = ['TURBO LEGENDS', 'NEON MEGA CITY', 'NITRO', 'TL GRAND PRIX'];
    for (let k = 0; k < 6; k++) { const s = L * (k + .5) / 6, o = new THREE.Vector3(), f = new THREE.Vector3(), u2 = new THREE.Vector3(), n2 = new THREE.Vector3(); T.frame(s, o, f, u2, n2);
      const sd = k % 2 ? 1 : -1; const tx = canvasTex(256, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, k % 2 ? '#ff2bd6' : '#2bd9ff'); gr.addColorStop(1, '#3a0a6a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; let fs = 40; g.font = `italic 900 ${fs}px Arial Black, Impact, sans-serif`; const tw = g.measureText(ads[k % 4]).width; if (tw > w - 24) { fs = Math.floor(fs * (w - 24) / tw); g.font = `italic 900 ${fs}px Arial Black, Impact, sans-serif`; } g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ads[k % 4], w / 2, h / 2 + 2); });
      const pg2 = new THREE.PlaneGeometry(26, 13), bk = new THREE.PlaneGeometry(26, 13).rotateY(Math.PI); const pl = new THREE.Mesh(mergeGeometries([pg2, bk]), new THREE.MeshBasicMaterial({ map: tx, fog: false })); pl.position.copy(o).addScaledVector(n2, sd * (W / 2 + 16)).add(V(0, 13, 0)); pl.lookAt(o.x, o.y + 13, o.z); group.add(pl); }
  } else if (th.scenery === 'canyon') {
    const mesas = [], rocks = [];
    for (let k = 0; k < 160; k++) { const x = cx0 + rnd() * (cx1 - cx0), z = cz0 + rnd() * (cz1 - cz0), r = 18 + rnd() * 40; if (nearTrack(x, z, r + 24)) continue; const h = 30 + rnd() * 70; mesas.push([x, def.ground + h / 2, z, r, h, r * (.7 + rnd() * .6), rnd() * 6]); }
    for (let k = 0; k < 420; k++) { const i = Math.floor(rnd() * N), sd = rnd() < .5 ? -1 : 1, o = new THREE.Vector3(); if (gap[i]) continue; T.pos(i * st, sd * (W / 2 + 4 + rnd() * 26), 0, o); const r = 1 + rnd() * 4.5; rocks.push([o.x, Math.max(def.ground, o.y - 1) + r * .3, o.z, r, r * (.6 + rnd() * .6), r, rnd() * 6]); }
    inst(new THREE.CylinderGeometry(.9, 1.1, 1, 7), new THREE.MeshLambertMaterial({ color: 0xa65430 }), mesas);
    inst(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x8a4a2c }), rocks);
    // arco de roca sobre el salto
    const r0 = ramps.find(r => r.gap); if (r0) { const o = new THREE.Vector3(), f = new THREE.Vector3(); T.frame(r0.s0 + r0.gap / 2, o, f); const arc = new THREE.Mesh(new THREE.TorusGeometry(W / 2 + 10, 4.5, 8, 28, Math.PI), new THREE.MeshLambertMaterial({ color: 0xb05a32 })); arc.position.set(o.x, def.ground, o.z); arc.lookAt(o.x + f.x, def.ground, o.z + f.z); arc.scale.set(1, (o.y - def.ground + 16) / (W / 2 + 10), 1); group.add(arc); }
  } else if (th.scenery === 'refinery') {
    const tanks = [], stacks = [], pipes = [];
    for (let k = 0; k < 140; k++) { const x = cx0 + rnd() * (cx1 - cx0), z = cz0 + rnd() * (cz1 - cz0), r = 8 + rnd() * 12; if (nearTrack(x, z, r + 22)) continue; const h = 10 + rnd() * 22; tanks.push([x, def.ground + h / 2, z, r, h, r, 0]); }
    for (let k = 0; k < 26; k++) { const x = cx0 + rnd() * (cx1 - cx0), z = cz0 + rnd() * (cz1 - cz0); if (nearTrack(x, z, 30)) continue; const h = 45 + rnd() * 40; stacks.push([x, def.ground + h / 2, z, 2.4, h, 2.4, 0]); T.flames.push(V(x, def.ground + h + 3, z)); }
    for (let i = 0; i < N; i += 14) { if (gap[i]) continue; for (const sd of [-1, 1]) { if (rnd() < .45) continue; const o = new THREE.Vector3(), f = new THREE.Vector3(); T.pos(i * st, sd * (W / 2 + 8), .9, o); T.frame(i * st, new THREE.Vector3(), f); pipes.push([o.x, o.y, o.z, 1.6, 1.6, 30, Math.atan2(f.x, f.z)]); } }
    inst(new THREE.CylinderGeometry(1, 1, 1, 14), new THREE.MeshLambertMaterial({ color: 0x5e626e }), tanks);
    inst(new THREE.CylinderGeometry(1, 1.2, 1, 8), new THREE.MeshLambertMaterial({ color: 0x3a3c44 }), stacks);
    inst(new THREE.CylinderGeometry(.5, .5, 1, 8).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6a5030 }), pipes);
  } else if (th.scenery === 'jungle') {
    // autopista costera sobre el mar: islas con palmeras, acantilados y cerros
    const palmG = mergeGeometries([vc(new THREE.CylinderGeometry(.25, .4, 9, 6).translate(0, 4.5, 0), 0x7a5a36),
      ...[0, 1, 2, 3, 4, 5].map(k => vc(new THREE.ConeGeometry(.9, 5, 4).rotateZ(Math.PI / 2 - .5).translate(2.2, 9, 0).rotateY(k * 1.05), k % 2 ? 0x2a9a3a : 0x3ab84a))]);
    const isl = [], palms = [], cliffs = [], hills = [];
    for (let k = 0; k < 70; k++) { const x = cx0 + rnd() * (cx1 - cx0), z = cz0 + rnd() * (cz1 - cz0), r = 20 + rnd() * 55; if (nearTrack(x, z, r + 14)) continue; isl.push([x, def.ground, z, r, 4, r * (.6 + rnd() * .5), rnd() * 6]); const n = 2 + Math.floor(rnd() * 6); for (let j = 0; j < n; j++) { const a = rnd() * TAU, rr = rnd() * r * .5, s = .8 + rnd() * .6; palms.push([x + Math.cos(a) * rr, def.ground + 2, z + Math.sin(a) * rr, s, s, s, rnd() * 6]); } if (rnd() < .4) hills.push([x, def.ground, z, r * .7, 30 + rnd() * 50, r * .7, 0]); }
    for (let i = 0; i < N; i += 7) { if (gap[i]) continue; const sd = rnd() < .5 ? -1 : 1, o = new THREE.Vector3(); T.pos(i * st, sd * (W / 2 + 5 + rnd() * 4), 0, o); if (rnd() < .45) { const s = .8 + rnd() * .5; palms.push([o.x, o.y - 1.2, o.z, s, s, s, rnd() * 6]); } else if (rnd() < .3) { const r = 3 + rnd() * 6; cliffs.push([o.x + (rnd() - .5) * 8, (o.y + def.ground) / 2, o.z + (rnd() - .5) * 8, r, (o.y - def.ground) / 2 + r, r, rnd() * 6]); } }
    inst(new THREE.CylinderGeometry(1, 1.15, 1, 10).translate(0, .5, 0), new THREE.MeshLambertMaterial({ color: 0xd8c08a }), isl);
    inst(new THREE.ConeGeometry(1, 1, 8).translate(0, .5, 0), new THREE.MeshLambertMaterial({ color: 0x2f7a3a }), hills);
    inst(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x6a7a5a }), cliffs);
    inst(palmG, new THREE.MeshLambertMaterial({ vertexColors: true }), palms);
  } else if (th.scenery === 'snow') {
    const pineG = mergeGeometries([vc(new THREE.CylinderGeometry(.25, .35, 2, 5).translate(0, 1, 0), 0x5a3a22), vc(new THREE.ConeGeometry(2.4, 4.5, 7).translate(0, 3.8, 0), 0x1e4a32), vc(new THREE.ConeGeometry(1.8, 3.6, 7).translate(0, 6, 0), 0x245a3a), vc(new THREE.ConeGeometry(1.1, 2.6, 7).translate(0, 8, 0), 0xe8f0f8)]);
    const mts = [], caps = [], pines = [];
    for (let k = 0; k < 90; k++) { const x = cx0 - 200 + rnd() * (cx1 - cx0 + 400), z = cz0 - 200 + rnd() * (cz1 - cz0 + 400), r = 60 + rnd() * 120; if (nearTrack(x, z, r + 30)) continue; const h = 90 + rnd() * 200; mts.push([x, def.ground, z, r, h, r, rnd() * 6]); caps.push([x, def.ground + h * .62, z, r * .385, h * .385, r * .385, mts[mts.length - 1][6]]); }
    for (let k = 0; k < 500; k++) { const x = cx0 + rnd() * (cx1 - cx0), z = cz0 + rnd() * (cz1 - cz0); if (nearTrack(x, z, 16)) continue; const s = .7 + rnd() * .9; pines.push([x, def.ground, z, s, s, s, rnd() * 6]); }
    for (let i = 0; i < N; i += 6) { if (gap[i] || rnd() < .4) continue; const sd = rnd() < .5 ? -1 : 1, o = new THREE.Vector3(); T.pos(i * st, sd * (W / 2 + 5 + rnd() * 10), 0, o); if (o.y - def.ground > 4) continue; const s = .8 + rnd() * .6; pines.push([o.x, def.ground, o.z, s, s, s, rnd() * 6]); }
    inst(new THREE.ConeGeometry(1, 1, 7).translate(0, .5, 0), new THREE.MeshLambertMaterial({ color: 0x7a8494 }), mts);
    inst(new THREE.ConeGeometry(1, 1, 7).translate(0, .5, 0), new THREE.MeshLambertMaterial({ color: 0xf4f8ff }), caps);
    inst(pineG, new THREE.MeshLambertMaterial({ vertexColors: true }), pines);
  } else if (th.scenery === 'arena') {
    const ruins = [], wrecks = [], stands = [], tires = [];
    for (let k = 0; k < 120; k++) { const x = cx0 + rnd() * (cx1 - cx0), z = cz0 + rnd() * (cz1 - cz0); if (nearTrack(x, z, 26)) continue; const h = 6 + rnd() * 26, w = 6 + rnd() * 14; ruins.push([x, def.ground + h / 2, z, w, h, w * (.4 + rnd() * .8), rnd() * 6]); }
    for (let i = 0; i < N; i += 9) { if (gap[i] || rnd() < .35) continue; const sd = rnd() < .5 ? -1 : 1, o = new THREE.Vector3(); T.pos(i * st, sd * (W / 2 + 4 + rnd() * 8), 0, o); if (rnd() < .5) wrecks.push([o.x, Math.max(def.ground, o.y - 1) + .7, o.z, 2, 1.4, 4.4, rnd() * 6]); else tires.push([o.x, Math.max(def.ground, o.y - 1) + .5, o.z, 1, 1, 1, rnd() * 6]); }
    for (const s0 of [L * .97, L * .02, L * .45]) for (const sd of [-1, 1]) { const o = new THREE.Vector3(), f = new THREE.Vector3(); T.pos(s0, sd * (W / 2 + 14), 0, o); T.frame(s0, new THREE.Vector3(), f); for (let r = 0; r < 4; r++) stands.push([o.x + f.z * sd * r * 3, def.ground + 1.5 + r * 2.2, o.z - f.x * sd * r * 3, 4, 3 + r * 4.4, 46, Math.atan2(f.x, f.z)]); }
    inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0x7a6a5a }), ruins);
    inst(vcBox(), new THREE.MeshLambertMaterial({ vertexColors: true }), wrecks);
    inst(new THREE.TorusGeometry(.6, .32, 6, 12).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x1a1a1a }), tires);
    inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0x3a3440 }), stands);
    // aro de fuego sobre el salto grande
    const r0 = ramps.find(r => r.gap); if (r0) { const o = new THREE.Vector3(), f = new THREE.Vector3(), u2 = new THREE.Vector3(), n2 = new THREE.Vector3(); T.frame(r0.s0 + r0.gap / 2, o, f, u2, n2); const R = W / 2 + 3;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R, .7, 8, 40), new THREE.MeshBasicMaterial({ color: 0xff7a1a, fog: false })); ring.position.copy(o).addScaledVector(u2, R * .55); ring.lookAt(ring.position.clone().add(f)); group.add(ring);
      for (let k = 0; k < 28; k++) { const a = k / 28 * TAU; T.flames.push(ring.position.clone().addScaledVector(n2, Math.cos(a) * R).addScaledVector(u2, Math.sin(a) * R)); } }
    const sgn2 = canvasTex(512, 128, (g, w, h) => { g.fillStyle = '#1a0e08'; g.fillRect(0, 0, w, h); g.font = 'italic 900 62px Arial Black, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ff5a1a'; g.fillText('MONSTER ARENA', w / 2, h / 2); g.strokeStyle = '#ffd23a'; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10); });
    { const o = new THREE.Vector3(), n2 = new THREE.Vector3(); T.frame(L * .5, o, null, null, n2); const pl = new THREE.Mesh(mergeGeometries([new THREE.PlaneGeometry(44, 11), new THREE.PlaneGeometry(44, 11).rotateY(Math.PI)]), new THREE.MeshBasicMaterial({ map: sgn2, fog: false })); pl.position.copy(o).addScaledVector(n2, W / 2 + 26).add(V(0, 18, 0)); pl.lookAt(o.x, o.y + 18, o.z); group.add(pl); }
  }
  // ---------- túneles (cueva de hielo, cascada, arcos industriales) ----------
  T.anim = []; T.tunnelLamps = [];
  for (const tn of def.tunnels) {
    const s0 = tn.u0 * L, s1 = tn.u1 * L, step = tn.k === 'arch' ? 7 : 3, R = W / 2 + 2.6, tube = tn.k === 'arch' ? .9 : 2.6;
    const col = tn.k === 'ice' ? 0xbfe6ff : tn.k === 'cave' ? 0x5a6a4a : 0x5a5a66;
    const n = Math.floor((s1 - s0) / step) + 1, im = new THREE.InstancedMesh(new THREE.TorusGeometry(R, tube, 6, 14, Math.PI), new THREE.MeshLambertMaterial({ color: col, emissive: tn.k === 'ice' ? 0x1a3a5a : 0x000000 }), n);
    const o = new THREE.Vector3(), f = new THREE.Vector3(), u2 = new THREE.Vector3(), n2 = new THREE.Vector3(), mm = new THREE.Matrix4();
    for (let k = 0; k < n; k++) { const s = s0 + k * step; T.frame(s, o, f, u2, n2); mm.makeBasis(n2, u2, f.negate()).setPosition(o.x, o.y, o.z); im.setMatrixAt(k, mm); if (k % 3 === 1) T.tunnelLamps.push(o.clone().addScaledVector(u2, R - tube - .3)); }
    group.add(im);
    if (tn.k === 'cave') { // cortina de agua en la entrada
      const wt = canvasTex(64, 128, (g, w, h) => { g.fillStyle = 'rgba(180,230,255,.25)'; g.fillRect(0, 0, w, h); for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${.2 + Math.random() * .5})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 8 + Math.random() * 30); } }, true); wt.repeat.set(4, 1);
      T.frame(s0 - 1, o, f, u2, n2); const wf = new THREE.Mesh(new THREE.PlaneGeometry(2 * R + 6, R + 4), new THREE.MeshBasicMaterial({ map: wt, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      wf.position.copy(o).addScaledVector(u2, (R + 4) / 2 - .5); wf.lookAt(wf.position.clone().add(f)); group.add(wf); T.anim.push(wt);
    }
  }
  // ---------- hielo, rocas y barriles ----------
  T.ice = (def.ice || []).map(z => ({ s0: z.u * L, s1: z.u * L + z.len, d: z.d, w: z.w }));
  if (T.ice.length) { const geos = [], pp = new THREE.Vector3(); for (const z of T.ice) { const pos = [], id = []; let r = 0; for (let s = z.s0; s <= z.s1 + .01; s += 2) { for (const sd of [-1, 1]) { T.pos(s, z.d + sd * z.w / 2, T.kickAt(s) + .04, pp); pos.push(pp.x, pp.y, pp.z); } if (r) { const o2 = (r - 1) * 2; id.push(o2, o2 + 1, o2 + 2, o2 + 1, o2 + 3, o2 + 2); } r++; } geos.push(mkGeo(pos, id).toNonIndexed()); }
    group.add(new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: .5, depthWrite: false }))); }
  T.iceAt = (s, d) => { for (const z of T.ice) { const rel = ((s - z.s0) % L + L) % L; if (rel < z.s1 - z.s0 && Math.abs(d - z.d) < z.w / 2) return true; } return false; };
  T.grip = def.grip || 1; T.weather = def.weather;
  T.rocks = (def.hazards || []).filter(h => h.t === 'rock').map(h => ({ s: h.u * L, d: h.d, p: T.pos(h.u * L, h.d, T.kickAt(h.u * L) + .6, new THREE.Vector3()) }));
  if (T.rocks.length) inst(new THREE.DodecahedronGeometry(1.3, 0), new THREE.MeshLambertMaterial({ color: th.scenery === 'canyon' ? 0x9a5a34 : 0x6a6a62 }), T.rocks.map(r => [r.p.x, r.p.y, r.p.z, 1, .8, 1, r.s]));
  T.barrels = (def.hazards || []).filter(h => h.t === 'barrel').map(h => ({ s: h.u * L, d: h.d }));
  // halos fijos (faroles junto a la pista y llamas) en un único sistema de puntos
  {
    const pts = [], cols = [], sz = [];
    for (let s = 0; s < L; s += 40) for (const sd of [-1, 1]) { if (T.gapAt(s)) continue; const o = new THREE.Vector3(); T.pos(s, sd * (W / 2 + .2), 1.4, o); pts.push(o.x, o.y, o.z); const c = sd < 0 ? cL : cR; cols.push(c.r * .8, c.g * .8, c.b * .8); sz.push(3.2); }
    for (const f of T.flames) { pts.push(f.x, f.y, f.z); cols.push(1, .55, .15); sz.push(26); }
    for (const f of T.tunnelLamps) { pts.push(f.x, f.y, f.z); cols.push(1, .9, .7); sz.push(5); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.setAttribute('size', new THREE.Float32BufferAttribute(sz, 1));
    T.haloMat = new THREE.ShaderMaterial({ uniforms: { map: { value: glowTex }, uScale: { value: 400 }, uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float size;attribute vec3 color;varying vec3 vC;uniform float uScale;uniform float uT;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);float d=-mv.z;float fl=size>20.?(.8+.2*sin(uT*9.+position.x)):1.;gl_PointSize=min(260.,size*fl*uScale/d)*smoothstep(3.,14.,d);vC=color*clamp(exp(-pow(d*.0035,2.)),.15,1.);gl_Position=projectionMatrix*mv;}',
      fragmentShader: 'uniform sampler2D map;varying vec3 vC;void main(){gl_FragColor=vec4(vC*texture2D(map,gl_PointCoord).a,1.);}' });
    const hp = new THREE.Points(g, T.haloMat); hp.frustumCulled = false; group.add(hp);
  }
  // luces de la pista
  T.lights = { hemi: new THREE.HemisphereLight(th.hemi[0], th.hemi[1], th.hemi[2]), sun: new THREE.DirectionalLight(th.sun[0], th.sun[1]) };
  T.lights.sun.position.set(th.sun[2] * 100, th.sun[3] * 100, th.sun[4] * 100); group.add(T.lights.hemi, T.lights.sun);
  T.fog = new THREE.FogExp2(th.fog, th.fogD); T.bg = new THREE.Color(th.fog);
  T.dispose = () => { group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { if (m.map) m.map.dispose(); if (m.emissiveMap) m.emissiveMap.dispose(); m.dispose(); }); } }); };
  return T;
}
