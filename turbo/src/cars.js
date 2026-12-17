// Turbo Legends · los 8 autos de la lámina de diseño
// Cada auto = carrocería (Lambert con color por vértice) + brillos (Basic). Las ruedas de todos se dibujan
// juntas en un InstancedMesh desde main.js, así 8 autos cuestan ~17 llamadas de dibujo.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// estadísticas 0-100 como en la lámina; rasgo = ventaja propia de la clase
export const CARS = [
  { id: 'hyper', name: 'VXR-1 REDCOMET', cls: 'Hiperauto', main: 0xd8202a, sec: 0x1a1a1e, acc: 0xffffff, glow: 0x7ab8ff, under: 0xff2a3a, stat: { spd: 98, acc: 97, han: 92, dur: 74, nit: 100 }, mass: 1, price: 0, trait: 'Aero activo: más velocidad punta a fondo' },
  { id: 'rally', name: 'RALLY-X', cls: 'Rally hatchback', main: 0xf2f2f2, sec: 0x1d4fd8, acc: 0xe02a2a, glow: 0xfff2c0, under: 0x3a7aff, stat: { spd: 85, acc: 90, han: 95, dur: 78, nit: 87 }, mass: .9, price: 0, trait: 'Tracción rally: el turbo de derrape carga más rápido' },
  { id: 'muscle', name: 'IRONHORSE V8', cls: 'Muscle sedán', main: 0x2a2c34, sec: 0xff8a1a, acc: 0xff8a1a, glow: 0xffe0a0, under: 0xff6a1a, stat: { spd: 86, acc: 89, han: 78, dur: 92, nit: 85 }, mass: 1.3, price: 0, trait: 'V8 de choque: embestidas 50% más fuertes' },
  { id: 'electric', name: 'VOLT-E', cls: 'Eléctrico', main: 0xc8ccd4, sec: 0x22262e, acc: 0x30e8ff, glow: 0x9af6ff, under: 0x30e8ff, stat: { spd: 90, acc: 95, han: 93, dur: 76, nit: 88 }, mass: 1, price: 1500, trait: 'Recuperación: el derrape recarga 60% más nitro' },
  { id: 'pickup', name: 'RAMPAGE', cls: 'Pickup', main: 0x1d4aa8, sec: 0x1a1a1e, acc: 0x9adcff, glow: 0xdff0ff, under: 0x3ac8ff, stat: { spd: 82, acc: 83, han: 80, dur: 90, nit: 82 }, mass: 1.4, price: 1200, trait: 'Carrocería reforzada: recibe 20% menos daño' },
  { id: 'offroad', name: 'TRAILBREAKER', cls: 'Todoterreno', main: 0x26262a, sec: 0xff7a1a, acc: 0xffb02a, glow: 0xfff0b0, under: 0xff9a2a, stat: { spd: 84, acc: 84, han: 82, dur: 94, nit: 86 }, mass: 1.5, price: 2000, trait: 'Todo terreno: el hielo y los muros casi no lo frenan' },
  { id: 'monster', name: 'CRUSHER', cls: 'Monster truck', main: 0x3ad82a, sec: 0x8a2ad8, acc: 0xff3ad8, glow: 0xd0a0ff, under: 0xb04cff, stat: { spd: 78, acc: 80, han: 70, dur: 100, nit: 90 }, mass: 2, price: 3000, trait: 'Aplasta: salta más y destroza al caer encima' },
  { id: 'alpha', name: 'ALPHA-6', cls: 'Experimental 6 ruedas', main: 0x2a1a3a, sec: 0xb04cff, acc: 0xff3ad8, glow: 0xff70f0, under: 0xd04cff, stat: { spd: 96, acc: 94, han: 96, dur: 88, nit: 98 }, mass: 1.1, price: 8000, trait: 'Tracción 6x6: agarre extremo en curvas' }
];
export const PAINTS = [null, 0xe02030, 0x1fc8ff, 0x9a2ae0, 0xffd21a, 0xd8dce2, 0x16161a, 0x2ae07a];

const C = (g, c) => { const k = new THREE.Color(c); g = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n); if (!g.attributes.normal) g.computeVertexNormals(); const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); return g; };
const box = (w, h, d, x, y, z, c, rz = 0) => C(at(new THREE.BoxGeometry(w, h, d), x, y, z, 0, 0, rz), c);
function ext(pts, depth, bevel = .05) { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * .8, bevelSegments: 1, steps: 1 }); g.translate(0, 0, -depth / 2); return g; }

// perfil lateral (x adelante, y arriba), ancho, vidrio, ruedas [x], radio, vía, alto de suspensión
const SHAPES = {
  hyper: { body: [[2.3, .35], [2.25, .55], [1.2, .74], [.45, 1.0], [-.5, 1.08], [-1.6, .92], [-2.25, .88], [-2.3, .45], [-2.1, .3], [2.0, .3]], W: 1.96, glass: [[1.05, .8], [.4, 1.02], [-.5, 1.08], [-1.15, .96], [.2, .82]], gw: 1.36, wx: [1.45, -1.42], r: .36, track: .86, lift: 0 },
  rally: { body: [[2.0, .42], [2.0, .74], [1.0, .84], [.45, 1.36], [-1.5, 1.4], [-1.95, 1.18], [-2.0, .44], [-1.8, .3], [1.8, .3]], W: 1.84, glass: [[.95, .88], [.45, 1.32], [-1.45, 1.36], [-1.85, 1.16], [-1.0, .92]], gw: 1.72, wx: [1.3, -1.3], r: .35, track: .82, lift: .05 },
  muscle: { body: [[2.4, .45], [2.4, .8], [.8, .9], [.3, 1.34], [-1.0, 1.36], [-1.5, .95], [-2.4, .9], [-2.4, .45], [-2.1, .3], [2.1, .3]], W: 1.96, glass: [[.75, .92], [.3, 1.3], [-1.0, 1.32], [-1.4, .96]], gw: 1.74, wx: [1.55, -1.5], r: .37, track: .86, lift: 0 },
  electric: { body: [[2.3, .4], [2.2, .64], [1.3, .78], [.5, 1.22], [-.6, 1.28], [-1.8, 1.0], [-2.3, .86], [-2.3, .45], [-2.0, .32], [2.0, .32]], W: 1.9, glass: [[1.25, .82], [.5, 1.22], [-.6, 1.26], [-1.65, .98], [.1, .86]], gw: 1.62, wx: [1.5, -1.5], r: .37, track: .84, lift: 0 },
  pickup: { body: [[2.45, .55], [2.45, 1.05], [1.25, 1.14], [.85, 1.74], [-.55, 1.77], [-.65, 1.14], [-2.5, 1.14], [-2.5, .55], [-2.2, .42], [2.2, .42]], W: 2.0, glass: [[1.2, 1.16], [.82, 1.7], [-.5, 1.72], [-.6, 1.16]], gw: 1.84, wx: [1.6, -1.6], r: .46, track: .9, lift: .1 },
  offroad: { body: [[2.45, .55], [2.45, 1.05], [1.25, 1.14], [.85, 1.74], [-.55, 1.77], [-.65, 1.14], [-2.5, 1.14], [-2.5, .55], [-2.2, .42], [2.2, .42]], W: 2.0, glass: [[1.2, 1.16], [.82, 1.7], [-.5, 1.72], [-.6, 1.16]], gw: 1.84, wx: [1.6, -1.6], r: .58, track: 1.02, lift: .45 },
  monster: { body: [[2.0, .5], [2.0, .95], [1.0, 1.04], [.65, 1.55], [-.45, 1.58], [-.55, 1.04], [-2.0, 1.04], [-2.0, .5], [-1.8, .38], [1.8, .38]], W: 1.8, glass: [[.98, 1.06], [.62, 1.5], [-.4, 1.52], [-.5, 1.06]], gw: 1.66, wx: [1.55, -1.55], r: 1.0, track: 1.3, lift: 1.25 },
  alpha: { body: [[2.55, .3], [2.45, .5], [1.0, .7], [.2, .98], [-.9, 1.0], [-2.0, .84], [-2.6, .8], [-2.65, .4], [-2.35, .28], [2.25, .28]], W: 2.1, glass: [[.95, .74], [.2, .96], [-.9, .98], [-1.5, .84], [.1, .76]], gw: 1.4, wx: [1.75, -.55, -1.8], r: .36, track: .92, lift: 0 }
};

const matBody = new THREE.MeshLambertMaterial({ vertexColors: true });
const matGlow = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
export function makeCar(def, paint) {
  const S = SHAPES[def.id], main = paint || def.main, B = [], G = [], L = S.lift, black = 0x141418, metal = 0x9a9ea8;
  // carrocería hasta la línea de cintura + cabina de vidrio más angosta + techo del color del auto
  const belt = Math.min(...S.glass.map(p => p[1])) + .02;
  const body = ext(S.body.map(p => [p[0], Math.min(p[1], belt)]), S.W - .1); body.translate(0, L, 0); B.push(C(body, main));
  const gl = ext(S.glass, S.gw, .03); gl.translate(0, L, 0); B.push(C(gl, 0x0e141c));
  { const sorted = S.glass.slice().sort((a, b) => b[1] - a[1]), a = sorted[0], b = sorted[1], len = Math.hypot(a[0] - b[0], a[1] - b[1]) + .08, ang = Math.atan2(a[1] - b[1], a[0] - b[0]);
    B.push(C(at(new THREE.BoxGeometry(len, .07, S.gw + .06), (a[0] + b[0]) / 2, L + (a[1] + b[1]) / 2 + .02, 0, 0, 0, ang), main));
    // pilares delanteros y traseros del color del auto
    const fr = S.glass.reduce((m, p) => p[0] > m[0] ? p : m), rr = S.glass.reduce((m, p) => p[0] < m[0] ? p : m);
    for (const [p0, p1] of [[fr, a[0] > b[0] ? a : b], [rr, a[0] < b[0] ? a : b]]) for (const sd of [-1, 1]) { const l2 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); B.push(C(at(new THREE.BoxGeometry(l2, .06, .06), (p0[0] + p1[0]) / 2, L + (p0[1] + p1[1]) / 2, sd * (S.gw / 2 + .02), 0, 0, Math.atan2(p1[1] - p0[1], p1[0] - p0[0])), main)); } }
  const xs = S.body.map(p => p[0]), xf = Math.max(...xs), xr = Math.min(...xs), hw = S.W / 2;
  // detalles por clase
  if (def.id === 'hyper') { B.push(box(.5, .06, 2.1, -2.05, L + 1.28, 0, def.sec), box(.12, .4, .08, -1.95, L + 1.08, .7, def.sec), box(.12, .4, .08, -1.95, L + 1.08, -.7, def.sec), box(.9, .06, 2.0, 2.0, L + .33, 0, def.sec), box(1.6, .02, .3, .4, L + 1.0, 0, def.acc)); }
  if (def.id === 'rally') { B.push(box(.5, .06, 1.7, -1.9, L + 1.44, 0, def.sec), box(3.6, .5, .02, 0, L + .62, hw + .01, def.sec), box(3.6, .5, .02, 0, L + .62, -hw - .01, def.sec), box(3.4, .12, .02, 0, L + .9, hw + .02, def.acc), box(3.4, .12, .02, 0, L + .9, -hw - .02, def.acc)); G.push(box(.06, .16, .16, 2.02, L + .62, .35, 0xfff6c0), box(.06, .16, .16, 2.02, L + .62, -.35, 0xfff6c0)); }
  if (def.id === 'muscle') { B.push(box(4.4, .02, .26, .1, L + .92, .2, def.sec), box(4.4, .02, .26, .1, L + .92, -.2, def.sec), box(.5, .16, .9, 1.4, L + .98, 0, black), box(.3, .2, 1.9, 2.42, L + .44, 0, metal)); }
  if (def.id === 'electric') { B.push(box(4.2, .03, .05, 0, L + .7, hw + .01, def.sec), box(4.2, .03, .05, 0, L + .7, -hw - .01, def.sec)); G.push(box(.02, .03, 1.5, 2.3, L + .6, 0, def.acc)); }
  if (def.id === 'pickup' || def.id === 'offroad') { B.push(box(1.8, .5, .06, -1.55, L + 1.38, hw - .05, main), box(1.8, .5, .06, -1.55, L + 1.38, -hw + .05, main), box(.3, .3, 2.0, 2.5, L + .6, 0, black)); if (def.id === 'offroad') { B.push(box(.06, .7, .06, -.6, L + 2.05, .9, black), box(.06, .7, .06, -.6, L + 2.05, -.9, black), box(2.6, .06, .06, -1.7, L + 2.35, .9, black), box(2.6, .06, .06, -1.7, L + 2.35, -.9, black), box(4.6, .3, .1, 0, L + .9, hw + .02, def.sec), box(4.6, .3, .1, 0, L + .9, -hw - .02, def.sec)); G.push(box(.12, .14, 1.5, .55, L + 1.86, 0, 0xfff0b0)); } }
  if (def.id === 'monster') { B.push(box(3.2, .3, 1.5, 0, L - .25, 0, black), box(4.0, .26, .06, 0, L + .8, hw + .01, def.sec), box(4.0, .26, .06, 0, L + .8, -hw - .01, def.sec), box(1.2, .06, 1.4, -1.2, L + 1.1, 0, def.acc)); for (const z of [-1, 1]) B.push(box(3.6, .12, .12, 0, L - .35, z * .8, metal)); G.push(box(.1, .12, 1.3, .7, L + 1.6, 0, def.glow)); }
  if (def.id === 'alpha') { B.push(box(.5, .05, 2.2, -2.3, L + 1.12, 0, def.sec), box(.1, .3, .06, -2.2, L + .96, .8, def.sec), box(.1, .3, .06, -2.2, L + .96, -.8, def.sec)); for (const z of [-1, 1]) G.push(box(4.4, .04, .03, 0, L + .55, z * (hw + .02), def.sec)); }
  // faros y luces traseras
  G.push(box(.05, .07, .5, xf - .04, L + (def.id === 'monster' ? .8 : def.id === 'pickup' || def.id === 'offroad' ? .9 : .55), hw * .58, def.glow), box(.05, .07, .5, xf - .04, L + (def.id === 'monster' ? .8 : def.id === 'pickup' || def.id === 'offroad' ? .9 : .55), -hw * .58, def.glow));
  G.push(box(.05, .08, S.W * .8, xr + .02, L + (def.id === 'hyper' || def.id === 'alpha' ? .7 : .85), 0, 0xff1a2a));
  const root = new THREE.Group(), bodyG = new THREE.Group(); root.add(bodyG);
  bodyG.add(new THREE.Mesh(mergeGeometries(B), matBody), new THREE.Mesh(mergeGeometries(G), matGlow));
  const wheels = []; for (const x of S.wx) for (const sd of [-1, 1]) wheels.push({ x, y: S.r, z: sd * (S.W / 2 - .05 + (def.id === 'monster' ? .2 : 0)), r: S.r, w: def.id === 'monster' ? .9 : S.r * .7 + .05, front: x > 0 });
  const len = xf - xr;
  return { root, body: bodyG, wheels, len, wid: S.W + (def.id === 'monster' ? .7 : 0), lift: L, height: Math.max(...S.body.map(p => p[1])) + L,
    dispose() { bodyG.children.forEach(m => m.geometry.dispose()); } };
}
// rueda unitaria (radio 1, ancho 1) con llanta y rayos, para instanciar
export function wheelGeometry() {
  const parts = [C(new THREE.CylinderGeometry(1, 1, 1, 16).rotateX(Math.PI / 2), 0x18181c), C(new THREE.CylinderGeometry(.62, .62, 1.04, 12).rotateX(Math.PI / 2), 0xa8acb4), C(new THREE.CylinderGeometry(.2, .2, 1.08, 8).rotateX(Math.PI / 2), 0x3a3a42)];
  for (let k = 0; k < 5; k++) parts.push(C(new THREE.BoxGeometry(.14, 1.1, 1.06).rotateZ(k * Math.PI / 5), 0x6a6e78));
  return mergeGeometries(parts);
}
