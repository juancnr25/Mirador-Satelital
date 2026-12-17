// Velocity Rush · motos y pilotos (según las láminas de diseño)
// Cada moto se arma con piezas simples y se fusiona en pocas mallas con color por vértice:
// cuerpo opaco + brillos + 2 ruedas (llanta y aro luminoso) = 6 llamadas de dibujo por moto.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export const BIKES = [
  { id: 'voltar', name: 'VOLTAR-X', rider: 'Kai Ryder', tag: 'El favorito del público', cls: 'Equilibrada', main: 0xd8262e, sec: 0xf2efe8, acc: 0xf4b41e, rim: 0xff9a2a, light: 0x6ab8ff, suit: 0xc8202a, suit2: 0xf2f2f2, helmet: 0xd8262e, stat: { spd: 3, acc: 3, han: 3, nit: 3 } },
  { id: 'raven', name: 'RAVEN-S', rider: 'Vex Kross', tag: 'La retadora implacable', cls: 'Aceleración', main: 0x26222e, sec: 0x8f3cff, acc: 0xe24cff, rim: 0xd63cff, light: 0xe060ff, suit: 0x2a2230, suit2: 0xb04cff, helmet: 0x3a2a4a, stat: { spd: 3, acc: 5, han: 3, nit: 2 } },
  { id: 'slide', name: 'SLIDE-R', rider: 'Jax Torres', tag: 'El especialista del derrape', cls: 'Derrape', main: 0x86d81e, sec: 0x1c1f1a, acc: 0xc8ff3a, rim: 0xb6ff2a, light: 0xc8ff6a, suit: 0x2a3a1a, suit2: 0x9adc2a, helmet: 0x1c1f1a, stat: { spd: 3, acc: 3, han: 5, nit: 3 } },
  { id: 'titan', name: 'TITAN-R', rider: 'Mina Okabe', tag: 'La ingeniera de potencia', cls: 'Potencia', main: 0xd6dae0, sec: 0x2a2c30, acc: 0xff8a1e, rim: 0xff7a14, light: 0xffb050, suit: 0xf0f0f0, suit2: 0x1a1a1a, helmet: 0xf2c23a, stat: { spd: 5, acc: 2, han: 2, nit: 4 } }
];
export const RIVALS = [
  { id: 'rex', name: 'HAWK-V', rider: 'Rex Hartley', main: 0x1d3f8a, sec: 0xf0c040, acc: 0xf0c040, rim: 0x3aa0ff, light: 0x8ac8ff, suit: 0x1d2a4a, suit2: 0xf0c040, helmet: 0xf0c040, stat: { spd: 4, acc: 3, han: 3, nit: 3 } },
  { id: 'nova', name: 'PULSE-9', rider: 'Nova Chen', main: 0xeef2f6, sec: 0x20c8e0, acc: 0x30e8ff, rim: 0x30e8ff, light: 0x9af6ff, suit: 0xf0f0f0, suit2: 0x20c8e0, helmet: 0xffffff, stat: { spd: 3, acc: 4, han: 4, nit: 3 } },
  { id: 'stella', name: 'STARLET', rider: 'Stella Vega', main: 0xff5aa8, sec: 0xffd060, acc: 0xffe080, rim: 0xff80c8, light: 0xffc0e0, suit: 0xff8ac0, suit2: 0xffd060, helmet: 0xffd060, stat: { spd: 4, acc: 4, han: 2, nit: 3 } }
];

// perfil lateral del carenado (x hacia adelante, y hacia arriba)
function shape(pts) { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath(); return s; }
const FAIRING = shape([[1.08, .62], [.98, .78], [.72, .9], [.38, .98], [.02, .96], [-.3, .9], [-.62, .93], [-1.02, 1.02], [-.96, .84], [-.6, .7], [-.28, .52], [.2, .44], [.62, .44], [.96, .5]]);
const PANEL = shape([[.92, .56], [.62, .78], [.28, .74], [.12, .55], [.4, .5]]);
const TAIL = shape([[-.36, .9], [-.62, .93], [-1.02, 1.02], [-.94, .86], [-.62, .8]]);
const SCREEN = shape([[1.0, .76], [.84, 1.02], [.66, 1.08], [.72, .9]]);
const BOLT = shape([[.5, .78], [.3, .66], [.4, .66], [.2, .54], [.46, .68], [.36, .68]]);

const ext = (s, d) => { const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: .03, bevelSize: .025, bevelSegments: 1, steps: 1 }); g.translate(0, 0, -d / 2); return g; };
function col(g, c) { const k = new THREE.Color(c); g = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n); if (!g.attributes.normal) g.computeVertexNormals(); const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)); g.applyMatrix4(m); return g; };

const matBody = new THREE.MeshLambertMaterial({ vertexColors: true });
const matGlow = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });

export function makeBike(def) {
  const root = new THREE.Group(), lean = new THREE.Group(); root.add(lean);
  const B = [], G = [];
  const black = 0x15151a, dark = 0x2a2a30, metal = 0x8a8e96;
  // carenado
  B.push(col(ext(FAIRING, .44), def.main));
  B.push(col(at(ext(PANEL, .04), 0, 0, .225), def.sec), col(at(ext(PANEL, .04), 0, 0, -.225), def.sec));
  B.push(col(ext(TAIL, .47), def.sec));
  B.push(col(at(ext(BOLT, .03), 0, 0, .25), def.acc), col(at(ext(BOLT, .03), 0, 0, -.25), def.acc));
  B.push(col(ext(SCREEN, .3), 0x1a2230));
  // asiento, horquillas, basculante, escape
  B.push(col(at(new THREE.BoxGeometry(.5, .07, .3), -.4, .95, 0, 0, 0, -.12), black));
  for (const z of [-.12, .12]) B.push(col(at(new THREE.CylinderGeometry(.03, .03, .62, 6), .86, .55, z, 0, 0, -.42), metal));
  for (const z of [-.13, .13]) B.push(col(at(new THREE.BoxGeometry(.7, .06, .05), -.42, .42, z, 0, 0, .15), dark));
  B.push(col(at(new THREE.CylinderGeometry(.07, .09, .55, 8), -.72, .56, .2, 0, 0, Math.PI / 2 + .2), metal));
  B.push(col(at(new THREE.BoxGeometry(.06, .05, .62), .62, 1.0, 0), black));
  // piloto
  B.push(col(at(new THREE.BoxGeometry(.5, .32, .34), -.05, 1.18, 0, 0, 0, -.55), def.suit));
  B.push(col(at(new THREE.BoxGeometry(.3, .1, .36), .02, 1.3, 0, 0, 0, -.55), def.suit2));
  for (const z of [-.15, .15]) {
    B.push(col(at(new THREE.BoxGeometry(.42, .13, .13), -.32, .98, z, 0, 0, .25), def.suit));
    B.push(col(at(new THREE.BoxGeometry(.13, .38, .13), -.08, .78, z * 1.1, 0, 0, -.35), def.suit2));
    B.push(col(at(new THREE.BoxGeometry(.2, .09, .11), -.02, .6, z * 1.1), black));
    B.push(col(at(new THREE.BoxGeometry(.42, .1, .1), .32, 1.18, z * 1.5, 0, z > 0 ? -.25 : .25, .45), def.suit));
  }
  B.push(col(at(new THREE.SphereGeometry(.17, 12, 9), .3, 1.4, 0), def.helmet));
  B.push(col(at(new THREE.SphereGeometry(.15, 10, 8, -1.1, 2.2, .7, 1.1), .33, 1.4, 0), 0x0a0c12));
  B.push(col(at(new THREE.BoxGeometry(.06, .05, .34), .2, 1.47, 0), def.acc));
  // brillos: faro, luz trasera, tiras LED
  G.push(col(at(new THREE.BoxGeometry(.08, .07, .26), 1.06, .62, 0), def.light));
  G.push(col(at(new THREE.BoxGeometry(.05, .06, .22), -1.02, .96, 0), 0xff2030));
  for (const z of [-.23, .23]) G.push(col(at(new THREE.BoxGeometry(.5, .025, .02), .45, .72, z, 0, 0, .35), def.rim));
  const body = new THREE.Mesh(mergeGeometries(B), matBody), glow = new THREE.Mesh(mergeGeometries(G), matGlow);
  lean.add(body, glow);
  const wheel = (x) => { const w = new THREE.Group(); w.position.set(x, .34, 0);
    const tire = new THREE.Mesh(mergeGeometries([col(new THREE.TorusGeometry(.26, .085, 8, 20), black), col(new THREE.CylinderGeometry(.07, .07, .2, 8).rotateX(Math.PI / 2), metal), col(new THREE.BoxGeometry(.42, .03, .03), dark), col(new THREE.BoxGeometry(.03, .42, .03), dark)]), matBody);
    const rim = new THREE.Mesh(col(new THREE.TorusGeometry(.2, .022, 4, 20), def.rim), matGlow); w.add(tire, rim); lean.add(w); return w; };
  const wf = wheel(.74), wb = wheel(-.72);
  // estela de faro y sombra
  return { root, lean, wf, wb, body };
}
