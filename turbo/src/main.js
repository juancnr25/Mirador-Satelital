// Turbo Legends · carreras de autos 3D (base de Velocity Rush, optimizado para Xiaomi 12 y iPad mini 5)
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {TRACKS, buildTrack, glowTex, canvasTex} from './tracks.js';
import {CARS, PAINTS, makeCar, wheelGeometry} from './cars.js';
import {AU, initAudio, setSfx, setMusic, engineUpdate, sfx, musicStart, musicTempo} from './audio.js';

const VERSION = 'v1.0.2';
const $ = id => document.getElementById(id);
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, sgn = x => x < 0 ? -1 : 1;
const UA = navigator.userAgent, IPAD = /iPad/.test(UA) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform)), IOS = IPAD || /iPhone|iPod/.test(UA);
const MOBILE = IOS || /Android|Mobile/i.test(UA);
// iPad mini 5: 3 GB de RAM y A12 → menos partículas y resolución 1x; Android de gama alta → igual arranca en media
const LOWMEM = IPAD || (navigator.deviceMemory && navigator.deviceMemory <= 4);
const CF = .42, G = 28, KMH = 4.3, STEP = 1 / 60;

// ---------------- guardado ----------------
const DEF_SAVE = { coins: 0, car: 0, track: 0, owned: ['hyper', 'rally', 'muscle'], paint: {}, up: {}, best: {}, daily: { date: '', done: false }, opt: { cam: 0, q: MOBILE ? 1 : 2, vib: true, sfx: true, mus: true, auto: true, wx: true }, races: 0, wins: 0 };
let SV; try { SV = Object.assign(JSON.parse(JSON.stringify(DEF_SAVE)), JSON.parse(localStorage.getItem('tl-save') || '{}')); SV.opt = Object.assign({}, DEF_SAVE.opt, SV.opt || {}); } catch (e) { SV = JSON.parse(JSON.stringify(DEF_SAVE)); }
const save = () => { try { localStorage.setItem('tl-save', JSON.stringify(SV)); } catch (e) {} };
const upOf = id => SV.up[id] || (SV.up[id] = { spd: 0, acc: 0, han: 0, dur: 0, nit: 0 });
const owns = def => SV.owned.includes(def.id);
AU.on = SV.opt.sfx; AU.music = SV.opt.mus;

// ---------------- render ----------------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !MOBILE, powerPreference: 'high-performance', stencil: false });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, .1, 1800);
const composer = new EffectComposer(renderer);
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .65, .4, .82);
composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass());
const PR = [.7, 1, Math.min(IPAD ? 1.5 : 1.75, devicePixelRatio || 1)], QN = ['BAJA', 'MEDIA', 'ALTA'];
let QL = clamp(SV.opt.q | 0, 0, 2);
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, PR[QL])); renderer.setSize(w, h, false);
  composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
}
function setQ(q) { QL = clamp(q, 0, 2); SV.opt.q = QL; save(); resize(); setWeather(); }
addEventListener('resize', resize); resize();
function render() { if (QL > 0) composer.render(); else renderer.render(scene, camera); }

// ---------------- partículas ----------------
const PMAX = LOWMEM ? 700 : 1000;
const pPos = new Float32Array(PMAX * 3), pCol = new Float32Array(PMAX * 3), pSize = new Float32Array(PMAX), pVel = new Float32Array(PMAX * 3), pLife = new Float32Array(PMAX), pMax = new Float32Array(PMAX), pBase = new Float32Array(PMAX * 3), pDrag = new Float32Array(PMAX), pGrav = new Float32Array(PMAX), pS0 = new Float32Array(PMAX);
let pHead = 0, pAlive = 0;
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
pGeo.setAttribute('size', new THREE.BufferAttribute(pSize, 1).setUsage(THREE.DynamicDrawUsage));
const pMat = new THREE.ShaderMaterial({ uniforms: { map: { value: glowTex }, uScale: { value: 400 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'attribute float size;attribute vec3 color;varying vec3 vC;uniform float uScale;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=min(300.,size*uScale/max(.1,-mv.z));vC=color;gl_Position=projectionMatrix*mv;}',
  fragmentShader: 'uniform sampler2D map;varying vec3 vC;void main(){gl_FragColor=vec4(vC*texture2D(map,gl_PointCoord).a,1.);}' });
const partsObj = new THREE.Points(pGeo, pMat); partsObj.frustumCulled = false; partsObj.renderOrder = 5; scene.add(partsObj);
function emit(x, y, z, vx, vy, vz, r, g, b, size, life, drag = 1.5, grav = 0) {
  const i = pHead; pHead = (pHead + 1) % PMAX; const a = i * 3;
  pPos[a] = x; pPos[a + 1] = y; pPos[a + 2] = z; pVel[a] = vx; pVel[a + 1] = vy; pVel[a + 2] = vz; pBase[a] = r; pBase[a + 1] = g; pBase[a + 2] = b;
  pS0[i] = size; pLife[i] = life; pMax[i] = life; pDrag[i] = drag; pGrav[i] = grav; pAlive = PMAX;
}
function updParts(dt) {
  if (!pAlive) return; let alive = 0;
  for (let i = 0; i < PMAX; i++) {
    if (pLife[i] <= 0) continue; pLife[i] -= dt; const a = i * 3;
    if (pLife[i] <= 0) { pSize[i] = 0; continue; } alive++;
    const k = pLife[i] / pMax[i], dr = 1 - pDrag[i] * dt;
    pVel[a] *= dr; pVel[a + 1] = pVel[a + 1] * dr - pGrav[i] * dt; pVel[a + 2] *= dr;
    pPos[a] += pVel[a] * dt; pPos[a + 1] += pVel[a + 1] * dt; pPos[a + 2] += pVel[a + 2] * dt;
    pCol[a] = pBase[a] * k; pCol[a + 1] = pBase[a + 1] * k; pCol[a + 2] = pBase[a + 2] * k; pSize[i] = pS0[i] * (.35 + .65 * k);
  }
  pAlive = alive; pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true; pGeo.attributes.size.needsUpdate = true;
}
function burst(p, n, r, g, b, spd, size, life, grav = 0) { if (LOWMEM) n = Math.ceil(n * .6); for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, th = Math.random() * 6.283, q = Math.sqrt(1 - u * u), s = spd * (.4 + Math.random() * .6); emit(p.x, p.y, p.z, q * Math.cos(th) * s, u * s + spd * .2, q * Math.sin(th) * s, r, g, b, size * (.6 + Math.random() * .7), life * (.6 + Math.random() * .6), 2, grav); } }
function explosion(p, big = 1) { burst(p, 26 * big, 1, .55, .15, 15 * big, 2.6, .7); burst(p, 14 * big, 1, .9, .5, 7, 3.6, .45); burst(p, 10, .25, .2, .2, 5, 3.4, 1.1, -2); }

// ---------------- clima en la GPU (1 llamada de dibujo, 0 trabajo de CPU) ----------------
const WX_N = LOWMEM ? 900 : 1800;
const wxGeo = new THREE.BufferGeometry(); { const a = new Float32Array(WX_N * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random(); wxGeo.setAttribute('position', new THREE.BufferAttribute(a, 3)); }
const wxMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(70, 36, 70) }, uFall: { value: 30 }, uWind: { value: new THREE.Vector2(2, 0) }, uSize: { value: .5 }, uCol: { value: new THREE.Color(.6, .7, .85) }, uScale: { value: 400 }, uKind: { value: 0 } },
  vertexShader: 'uniform float uT,uFall,uSize,uScale;uniform vec3 uCam,uBox;uniform vec2 uWind;varying float vA;void main(){vec3 p=position*uBox;p.y-=uFall*uT;p.x+=uWind.x*uT+sin(uT*1.7+position.z*40.)*1.2;p.z+=uWind.y*uT;p=mod(p-uCam+uBox*.5,uBox)+uCam-uBox*.5;vec4 mv=modelViewMatrix*vec4(p,1.);float d=-mv.z;vA=smoothstep(1.,6.,d)*(1.-smoothstep(25.,34.,d));gl_PointSize=min(64.,uSize*uScale/max(d,.5));gl_Position=projectionMatrix*mv;}',
  fragmentShader: 'uniform vec3 uCol;uniform float uKind;varying float vA;void main(){vec2 c=gl_PointCoord-.5;float a=uKind<.5?(1.-smoothstep(.02,.08,abs(c.x)))*(1.-smoothstep(.3,.5,abs(c.y))):1.-smoothstep(.2,.5,length(c));gl_FragColor=vec4(uCol*a*vA,1.);}' });
const wxObj = new THREE.Points(wxGeo, wxMat); wxObj.frustumCulled = false; wxObj.renderOrder = 6; wxObj.visible = false; scene.add(wxObj);
function setWeather() {
  const k = T && SV.opt.wx ? T.weather : null; wxObj.visible = !!k; if (!k) return;
  wxGeo.setDrawRange(0, QL === 0 ? WX_N / 2 : WX_N); const u = wxMat.uniforms;
  if (k === 'rain') { u.uKind.value = 0; u.uFall.value = 38; u.uWind.value.set(3, 1); u.uSize.value = 1.4; u.uCol.value.setRGB(.45, .55, .7); }
  else if (k === 'snow') { u.uKind.value = 1; u.uFall.value = 4; u.uWind.value.set(2.5, 1.2); u.uSize.value = .32; u.uCol.value.setRGB(.9, .92, 1); }
  else { u.uKind.value = 1; u.uFall.value = 1.2; u.uWind.value.set(16, 4); u.uSize.value = .3; u.uCol.value.setRGB(.28, .17, .08); }
}

// ---------------- objetos compartidos (instanciados) ----------------
const m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), sc1 = new THREE.Vector3(), YAX = new THREE.Vector3(0, 1, 0), XAX = new THREE.Vector3(1, 0, 0), ZAX = new THREE.Vector3(0, 0, 1);
const tP = new THREE.Vector3(), tF = new THREE.Vector3(), tU = new THREE.Vector3(), tN = new THREE.Vector3(), basis = new THREE.Matrix4();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const boxTex = canvasTex(128, 128, (g, w) => { const gr = g.createLinearGradient(0, 0, w, w); gr.addColorStop(0, '#ff3a3a'); gr.addColorStop(.5, '#7a3aff'); gr.addColorStop(1, '#2ad8ff'); g.fillStyle = gr; g.fillRect(0, 0, w, w); g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, w - 12); g.fillStyle = '#fff'; g.font = '900 64px Arial Black, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TL', w / 2, w / 2 + 4); });
const boxIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 1.7, 1.7), new THREE.MeshBasicMaterial({ map: boxTex, transparent: true, opacity: .92 }), 32); boxIM.frustumCulled = false; scene.add(boxIM);
const coinTex = canvasTex(64, 64, (g, w) => { g.fillStyle = '#ffc21a'; g.beginPath(); g.arc(32, 32, 31, 0, 6.3); g.fill(); g.fillStyle = '#a86a00'; g.font = '900 30px Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TL', 32, 34); });
const coinIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(.65, .65, .16, 16).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xffd23a, emissive: 0x8a5a00, map: coinTex }), 96); coinIM.frustumCulled = false; scene.add(coinIM);
const oilIM = new THREE.InstancedMesh(new THREE.CircleGeometry(2, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0c0a14, transparent: true, opacity: .88, depthWrite: false }), 24); oilIM.frustumCulled = false; oilIM.count = 0; scene.add(oilIM);
const barrelGeo = (() => { const a = new THREE.CylinderGeometry(.6, .6, 1.3, 12), b = new THREE.CylinderGeometry(.62, .62, .2, 12); const c = (g, col) => { g = g.toNonIndexed(); const k = new THREE.Color(col), arr = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < arr.length; i += 3) { arr[i] = k.r; arr[i + 1] = k.g; arr[i + 2] = k.b; } g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(arr, 3)); return g; }; return mergeG([c(a, 0xd8202a), c(b, 0xffd21a)]); })();
function mergeG(list) { const g = new THREE.BufferGeometry(); let n = 0; list.forEach(x => n += x.attributes.position.count); const P = new Float32Array(n * 3), N = new Float32Array(n * 3), Cc = new Float32Array(n * 3); let o = 0; list.forEach(x => { P.set(x.attributes.position.array, o * 3); N.set(x.attributes.normal.array, o * 3); Cc.set(x.attributes.color.array, o * 3); o += x.attributes.position.count; }); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(Cc, 3)); return g; }
const barrelIM = new THREE.InstancedMesh(barrelGeo, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x220000 }), 16); barrelIM.frustumCulled = false; barrelIM.count = 0; scene.add(barrelIM);
const shTex = canvasTex(64, 64, (g, w) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.8)'); r.addColorStop(.7, 'rgba(0,0,0,.5)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
const shadowIM = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }), 8); shadowIM.frustumCulled = false; scene.add(shadowIM);
const underIM = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 8); underIM.frustumCulled = false; underIM.setColorAt(0, new THREE.Color()); scene.add(underIM);
const shieldIM = new THREE.InstancedMesh(new THREE.SphereGeometry(2.8, 16, 12), new THREE.MeshBasicMaterial({ color: 0x3ac8ff, transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false }), 8); shieldIM.frustumCulled = false; scene.add(shieldIM);
const wheelIM = new THREE.InstancedMesh(wheelGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), 48); wheelIM.frustumCulled = false; scene.add(wheelIM);
const empMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshBasicMaterial({ color: 0x40e0ff, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true })); empMesh.visible = false; scene.add(empMesh);
const misGeo = [new THREE.CylinderGeometry(.16, .16, 1.1, 8).rotateZ(Math.PI / 2), new THREE.ConeGeometry(.16, .4, 8).rotateZ(-Math.PI / 2).translate(.75, 0, 0)];
const missiles = []; for (let i = 0; i < 10; i++) { const g = new THREE.Group(); g.add(new THREE.Mesh(misGeo[0], new THREE.MeshBasicMaterial({ color: 0xdedede })), new THREE.Mesh(misGeo[1], new THREE.MeshBasicMaterial({ color: 0xff3a2a }))); g.visible = false; scene.add(g); missiles.push({ on: false, g, s: 0, d: 0, y: 0, v: 0, owner: null, tgt: null, life: 0 }); }
const oils = [];

// ---------------- estado de carrera ----------------
let T = null, racers = [], human = null, mode = 'boot', paused = false, raceT = 0, countT = 0, finishT = 0, trackIdx = SV.track | 0, carIdx = SV.car | 0, demoFocus = 0, demoT = 0, lastAIfinish = 0;
const carCache = new Map();
function getCar(def, paint) { const key = def.id + ':' + (paint || 0); let c = carCache.get(key); if (!c) { c = makeCar(def, paint); carCache.set(key, c); scene.add(c.root); } return c; }

function stats(r, aiUp) {
  const st = r.def.stat, u = r.human ? upOf(r.def.id) : { spd: aiUp, acc: aiUp, han: aiUp, dur: aiUp, nit: aiUp };
  r.vmax = 40 + st.spd * .32 + u.spd * 1.6; r.acc = 6 + st.acc * .15 + u.acc * 1.2; r.grip = 12 + st.han * .3 + u.han * 1.5; r.hpMax = 60 + st.dur * .6 + u.dur * 6; r.hp = r.hpMax;
  r.nitDur = 1 + st.nit * .008 + u.nit * .12; r.nitGain = .8 + st.nit * .004 + u.nit * .08; r.mass = r.def.mass;
}
function mkRacer(def, isHuman, paint) {
  const car = getCar(def, paint);
  return { def, human: isHuman, car, len: car.len, wid: car.wid, s: 0, d: 0, y: 0, v: 0, vd: 0, vy: 0, air: false, lastK: 0, lastSlope: 0, hp: 100, hpMax: 100, item: null, roll: 0, shieldT: 0, slowT: 0, boostT: 0, invT: 0, spinT: 0, bashT: 0, bashCd: 0, bashHit: false, magT: 0, hitT: 9, crashT: 0, lastBy: null, lastByT: 9, rockCd: 0,
    nitro: 0, drift: false, ddir: 0, dT: 0, dLvl: 0, trick: -1, st: 0, scrape: false, onPad: false, slip: 0, lap: 0, lapT0: 0, bestLap: 1e9, finished: false, finishTime: 0, place: 1, coins: 0, takedowns: 0, combo: 0, lastDB: -9,
    ctl: { thr: 0, brk: false, steer: 0, drift: false, nitroP: false, itemP: false, trickP: false }, skill: 1, aggr: .5, lineOff: 0, lineT: 0, useT: 0, rb: 1, visYaw: 0, roll2: 0, pitch: 0, prevV: 0, bounce: 0, bounceV: 0, wheelA: 0,
    wp: new THREE.Vector3(), wf: new THREE.Vector3(1, 0, 0), wu: new THREE.Vector3(0, 1, 0), crashSpin: 0 };
}

function setupRace(ti, ci, demo) {
  if (T) { scene.remove(T.group); T.dispose(); }
  trackIdx = ti; carIdx = ci;
  T = buildTrack(TRACKS[ti]); scene.add(T.group); scene.fog = T.fog; scene.background = T.bg;
  for (const c of carCache.values()) c.root.visible = false;
  const pdef = CARS[ci], others = CARS.filter(c => c !== pdef);
  racers = []; human = null;
  const order = demo ? [pdef, ...others] : [...others.slice(0, 5), pdef, ...others.slice(5)];
  const totalUp = Object.values(SV.up).reduce((a, u) => a + u.spd + u.acc + u.han + (u.dur || 0) + u.nit, 0), aiUp = Math.min(5, totalUp / 8);
  order.forEach((def, k) => {
    const isH = !demo && def === pdef, r = mkRacer(def, isH, def === pdef ? SV.paint[def.id] : 0); stats(r, aiUp);
    r.s = -9 - Math.floor(k / 2) * 10; r.d = k % 2 ? 4.6 : -4.6; r.car.root.visible = true;
    r.skill = .93 + Math.random() * .07 + Math.min(.06, totalUp * .0025); r.aggr = .3 + Math.random() * .6; r.lineOff = (Math.random() - .5) * 3;
    underIM.setColorAt(k, new THREE.Color(def.under)); if (isH) human = r; racers.push(r);
  });
  underIM.instanceColor.needsUpdate = true;
  for (const b of T.boxes) { b.on = true; b.t = 0; b.d *= 1.15; b.p = T.pos(b.s, b.d, T.kickAt(b.s) + 1.5, new THREE.Vector3()); }
  for (const c of T.coins) { c.on = true; c.t = 0; c.p = T.pos(c.s, c.d, T.kickAt(c.s) + 1.1, new THREE.Vector3()); }
  for (const b of T.barrels) { b.on = true; b.t = 0; b.p = T.pos(b.s, b.d, T.kickAt(b.s) + .65, new THREE.Vector3()); }
  boxIM.count = T.boxes.length; coinIM.count = T.coins.length; barrelIM.count = T.barrels.length;
  oils.length = 0; oilIM.count = 0; for (const m of missiles) { m.on = false; m.g.visible = false; }
  pLife.fill(0); pSize.fill(0); pAlive = 1;
  empT = -1; empMesh.visible = false; raceT = 0; lastAIfinish = 0; camInit = false; tvIdx = -1;
  const b = T.bounds, sz = 140, sc = (sz - 16) / Math.max(b.mxx - b.mnx, b.mxz - b.mnz);
  miniTf = { sc, ox: (sz - (b.mxx - b.mnx) * sc) / 2 - b.mnx * sc, oz: (sz - (b.mxz - b.mnz) * sc) / 2 - b.mnz * sc };
  const g = miniBase.getContext('2d'); g.clearRect(0, 0, sz, sz); g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 9; g.beginPath(); for (let i = 0; i < T.mini.length; i += 2) { const x = T.mini[i] * sc + miniTf.ox, z = T.mini[i + 1] * sc + miniTf.oz; i ? g.lineTo(x, z) : g.moveTo(x, z); } g.closePath(); g.stroke();
  g.strokeStyle = '#e8e6f2'; g.lineWidth = 4; g.stroke();
  setWeather();
  if (demo) { mode = 'demo'; musicStart(.35); } else { mode = 'count'; countT = 3.6; lastCount = 4; musicStart(.65); musicTempo(1, .65); }
  T.haloMat.uniforms.uScale.value = 400;
  // compilación síncrona solo al empezar una carrera (durante la cuenta regresiva); compileAsync fallaba si la pista se liberaba antes de terminar
  if (!demo) { try { renderer.compile(scene, camera); } catch (e) {} }
}

// ---------------- entrada ----------------
const KEYS = new Set();
const IN = { steer: 0, steerS: 0, thr: 0, brk: false, drift: false, look: false, ev: { nitro: false, item: false, trick: false, reset: false } };
const TS = { steer: 0, brk: false, drift: false };
let usingTouch = matchMedia('(pointer:coarse)').matches, padOn = false, curPad = null;
const realPad = p => !!p && p.connected && !/uinput|fpc|goodix|fingerprint|gpio|sensor|touch|keys|virtual/i.test(p.id) && p.buttons.length >= 12 && p.axes.length >= 2 && (p.mapping === 'standard' || /054c|dualshock|dualsense|wireless controller|xbox|gamepad|controller/i.test(p.id));
const padName = id => /dualsense|0ce6|0df2/i.test(id) ? 'DualSense' : /054c|wireless controller|dualshock/i.test(id) ? 'DualShock 4' : 'Mando';
const GP = { b: new Array(17).fill(false), pb: new Array(17).fill(false), v: new Array(17).fill(0), ax: [0, 0, 0, 0], navT: 0, navHeld: false };
const pe = i => GP.b[i] && !GP.pb[i];
function pollPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : []; let p = null;
  for (const q of pads) if (realPad(q)) { p = q; break; }
  curPad = p; for (let i = 0; i < 17; i++) GP.pb[i] = GP.b[i];
  if (!p) { GP.b.fill(false); GP.v.fill(0); GP.ax.fill(0); return; }
  // calibración: algunos PS reportan R2/L2 en reposo cerca de .5 con ruido (aceleraba/frenaba solo).
  // Se guarda el reposo de cada botón y eje al conectar y se exige superar ese reposo con histéresis.
  const pid = p.index + '|' + p.id;
  if (GP.pid !== pid) { GP.pid = pid; GP.base = []; GP.held = []; GP.abase = []; for (let i = 0; i < 17; i++) { const bt = p.buttons[i], v = bt ? (typeof bt === 'object' ? bt.value : bt) : 0; GP.base[i] = v > .6 ? 0 : v; GP.held[i] = false; } for (let i = 0; i < 4; i++) { const a = p.axes[i] || 0; GP.abase[i] = Math.abs(a) > .3 ? a : 0; } }
  let any = false;
  for (let i = 0; i < 17; i++) {
    const bt = p.buttons[i], v = bt ? (typeof bt === 'object' ? bt.value : bt) : 0;
    if (v < GP.base[i]) GP.base[i] = v;
    const bs = GP.base[i], nv = bs >= .99 ? 0 : Math.max(0, (v - bs) / (1 - bs));
    let h = GP.held[i] ? nv > .3 : nv > .6; if (!h && v === 0 && bt && bt.pressed) h = true;
    GP.held[i] = h; GP.b[i] = h; GP.v[i] = nv > .15 ? (nv - .15) / .85 : 0; if (h) any = true;
  }
  for (let i = 0; i < 4; i++) { const a = clamp((p.axes[i] || 0) - GP.abase[i], -1, 1); GP.ax[i] = Math.abs(a) < .14 ? 0 : a; if (GP.ax[i]) any = true; }
  if (any && !padOn) { padOn = true; usingTouch = false; uiMode(); toast(padName(p.id) + ' conectado'); }
}
function rumble(strong, weak, ms) {
  if (!SV.opt.vib) return;
  try { if (padOn && curPad && curPad.vibrationActuator) curPad.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {}); else if (usingTouch && navigator.vibrate) navigator.vibrate(Math.min(ms, 120)); } catch (e) {}
}
addEventListener('keydown', e => {
  initAudio(); if (padOn) { padOn = false; uiMode(); }
  if (usingTouch) { usingTouch = false; uiMode(); }
  if (e.repeat) return; KEYS.add(e.code);
  if (screen) { menuKey(e.code, e); return; }
  if (e.code === 'KeyN' || e.code === 'KeyQ') IN.ev.nitro = true;
  if (e.code === 'KeyE' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') IN.ev.item = true;
  if (e.code === 'Space') IN.ev.trick = true;
  if (e.code === 'KeyC') cycleCam();
  if (e.code === 'KeyR') IN.ev.reset = true;
  if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => KEYS.delete(e.code));
addEventListener('blur', () => KEYS.clear());
addEventListener('pointerdown', e => { initAudio(); if (e.pointerType === 'touch' && !usingTouch) { usingTouch = true; padOn = false; uiMode(); } }, { capture: true });
function bindHold(id, on, off) { const el = $(id); el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (x) {} el.classList.add('dn'); on(); }); const up = () => { el.classList.remove('dn'); off && off(); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up); }
bindHold('tDrift', () => { TS.drift = true; IN.ev.trick = true; }, () => TS.drift = false);
bindHold('tBrake', () => TS.brk = true, () => TS.brk = false);
bindHold('tItem', () => IN.ev.item = true);
bindHold('tNitro', () => IN.ev.nitro = true);
bindHold('tCam', () => cycleCam());
bindHold('tPause', () => togglePause());
{ const z = $('steer'), knob = $('knob'); let id = -1, x0 = 0;
  z.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; x0 = e.clientX; try { z.setPointerCapture(id); } catch (x) {} knob.style.left = x0 + 'px'; knob.style.top = e.clientY + 'px'; knob.classList.add('on'); TS.steer = 0; });
  z.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const dx = e.clientX - x0; TS.steer = clamp(dx / 55, -1, 1); if (Math.abs(dx) > 75) x0 = e.clientX - sgn(dx) * 75; knob.style.setProperty('--dx', (TS.steer * 34) + 'px'); });
  const end = e => { if (e.pointerId !== id) return; id = -1; TS.steer = 0; knob.classList.remove('on'); knob.style.setProperty('--dx', '0px'); };
  z.addEventListener('pointerup', end); z.addEventListener('pointercancel', end); }

function readInput(dt) {
  let st = 0, thr = 0, brk = false, drift = false;
  const k = KEYS;
  if (k.has('ArrowLeft') || k.has('KeyA')) st -= 1; if (k.has('ArrowRight') || k.has('KeyD')) st += 1;
  if (k.has('ArrowUp') || k.has('KeyW')) thr = 1; if (k.has('ArrowDown') || k.has('KeyS')) brk = true; if (k.has('Space')) drift = true;
  IN.steerS = st ? clamp(IN.steerS + sgn(st - IN.steerS) * Math.min(Math.abs(st - IN.steerS), dt * 7), -1, 1) : IN.steerS * Math.max(0, 1 - dt * 14);
  let steer = IN.steerS;
  if (usingTouch) { steer += TS.steer; if (!TS.brk) thr = 1; brk = brk || TS.brk; drift = drift || TS.drift; }
  if (curPad) {
    const ax = GP.ax[0]; if (ax) steer += sgn(ax) * Math.pow(Math.abs(ax), 1.35); if (GP.b[14]) steer -= 1; if (GP.b[15]) steer += 1;
    thr = Math.max(thr, GP.v[7] || 0, GP.b[0] ? 1 : 0); brk = brk || GP.v[6] > .3; drift = drift || GP.b[5];
    if (!screen) { if (pe(4)) IN.ev.nitro = true; if (pe(2)) IN.ev.item = true; if (pe(5)) IN.ev.trick = true; if (pe(3)) cycleCam(); if (pe(8)) IN.ev.reset = true; }
  }
  IN.steer = clamp(steer, -1, 1); IN.thr = thr; IN.brk = brk; IN.drift = drift; IN.look = k.has('KeyB') || (curPad && GP.b[1] && !screen);
}

// ---------------- física ----------------
function nearGapRamp(s, ahead) { for (const r of T.ramps) { if (!r.gap) continue; const rel = T.wrap(r.s0 - s); if (rel > -2 && rel < ahead) return true; } return false; }
function endDrift(r, give) {
  if (give && r.dLvl > 0) { r.boostT = Math.max(r.boostT, [0, .6, 1.1, 1.7][r.dLvl]); r.nitro = Math.min(3, r.nitro + .12 * r.dLvl * r.nitGain * (r.def.id === 'electric' ? 1.6 : 1)); r.lastDB = raceT; if (r.human) { sfx('boost'); rumble(.3, .5, 160); popup(['', 'TURBO DERRAPE', 'SÚPER TURBO', 'ULTRA TURBO'][r.dLvl], ['', '#5ac8ff', '#ff9a2a', '#d15aff'][r.dLvl]); } }
  r.drift = false; r.dT = 0; r.dLvl = 0;
}
function damage(r, amt, src, kind) {
  if (r.crashT > 0 || r.invT > 0 || (mode === 'demo' && (screen === 'pick' || screen === 'garage'))) return false;
  if (r.shieldT > 0) { r.shieldT = 0; sfx('shieldhit'); burst(r.wp, 16, .3, .8, 1, 8, 1.8, .5); if (r.human) popup('ESCUDO ROTO', '#5ad8ff'); return false; }
  if (r.def.id === 'pickup') amt *= .8;
  r.hp -= amt; r.hitT = 0; if (src && src !== r) { r.lastBy = src; r.lastByT = 0; }
  if (kind === 'spin') { r.spinT = .85; r.v *= .5; endDrift(r, false); }
  if (r.human) { shake = Math.max(shake, .5); rumble(.9, .6, 260); sfx('hurt'); flashHurt(); }
  if (r.hp <= 0) crash(r, src);
  return true;
}
function crash(r, src) {
  r.crashT = 1.8; r.hp = 0; endDrift(r, false); r.trick = -1; explosion(r.wp, 1.2); sfx('boom', r.human ? 1 : .6);
  const by = src && src !== r ? src : (r.lastByT < 3 ? r.lastBy : null);
  if (by && by !== r) {
    by.takedowns++; by.nitro = Math.min(3, by.nitro + .5);
    if (by.human) { const combo = raceT - by.lastDB < 4; popup(combo ? '¡COMBO! DERRIBO' : '¡DERRIBO!', '#ff3a5a'); rumble(.6, .9, 300); if (combo) { by.combo++; by.nitro = Math.min(3, by.nitro + 1); } }
  }
  if (r.human) { popup('¡DESTROZADO!', '#ff3a3a'); shake = 1; rumble(1, 1, 450); }
}
function respawn(r) { r.hp = r.hpMax; r.invT = 2.2; r.d *= .3; r.vd = 0; r.v = Math.max(r.v, 26); r.air = false; r.vy = 0; r.spinT = 0; r.crashSpin = 0; let n = 0; while (T.gapAt(r.s) && n++ < 60) r.s += 2; r.y = T.kickAt(r.s); r.lastK = r.y; r.lastSlope = 0; }

function physics(r, c, dt) {
  if (r.crashT > 0) { r.crashT -= dt; r.v *= Math.max(0, 1 - 2.5 * dt); r.s += r.v * dt; r.crashSpin += dt * 7; if (r.air) { r.vy -= G * dt; r.y += r.vy * dt; } if (r.crashT <= 0) respawn(r); return; }
  r.boostT = Math.max(0, r.boostT - dt); r.slowT = Math.max(0, r.slowT - dt); r.shieldT = Math.max(0, r.shieldT - dt); r.invT = Math.max(0, r.invT - dt); r.spinT = Math.max(0, r.spinT - dt);
  r.bashT = Math.max(0, r.bashT - dt); r.bashCd = Math.max(0, r.bashCd - dt); r.magT = Math.max(0, r.magT - dt); r.hitT += dt; r.lastByT += dt; r.rockCd = Math.max(0, r.rockCd - dt);
  if (r.hitT > 4 && r.hp < r.hpMax) r.hp = Math.min(r.hpMax, r.hp + 3 * dt);
  if (r.roll > 0) { r.roll -= dt; if (r.roll <= 0 && r.human) sfx('item'); }
  const id = r.def.id;
  let vmax = r.vmax * r.rb * (r.slowT > 0 ? .62 : 1) + (r.slip > 1.2 ? 5 : 0) + (r.magT > 0 ? 3 : 0) + (id === 'hyper' && r.v > r.vmax * .85 ? 3 : 0);
  if (r.boostT > 0) vmax += 21;
  const thr = r.spinT > 0 ? 0 : c.thr;
  r.prevV = r.v;
  if (!r.air) {
    if (r.boostT > 0) r.v += r.acc * 1.9 * dt; else if (thr > 0) r.v += r.acc * thr * (1.15 - r.v / vmax) * dt; else r.v -= 5 * dt;
    if (c.brk) r.v -= 36 * dt;
    if (r.v > vmax) r.v = Math.max(vmax, r.v - 16 * dt);
    if (r.v < 0) r.v = 0;
  } else r.v -= .8 * dt;
  const onIce = !r.air && T.ice.length && T.iceAt(r.s, r.d), iceK = onIce ? (id === 'offroad' || id === 'rally' ? .8 : .5) : 1;
  const steer = c.steer;
  if (!r.air && c.drift && !r.drift && r.v > 22 && Math.abs(steer) > .25 && r.spinT <= 0) { r.drift = true; r.ddir = sgn(steer); r.dT = 0; r.dLvl = 0; }
  if (r.drift) {
    if (!c.drift || r.v < 15 || r.spinT > 0) endDrift(r, true);
    else if (!r.air) { r.dT += dt * (id === 'rally' ? 1.25 : 1); const lvl = r.dT > 2.6 ? 3 : r.dT > 1.6 ? 2 : r.dT > .8 ? 1 : 0; if (lvl > r.dLvl) { r.dLvl = lvl; if (r.human) { sfx('driftlvl', lvl); rumble(.1, .3, 80); } } r.v -= 2.5 * dt; }
  }
  let st = r.drift ? r.ddir * (.55 + .45 * clamp(steer * r.ddir, -.75, 1)) : steer;
  if (r.spinT > 0) st = 0; r.st = st;
  const k = T.curv(r.s), g = r.grip * T.grip * iceK * (id === 'alpha' ? 1.08 : 1) * (r.drift ? 1.32 : 1);
  const ad = r.air ? st * 5 - k * r.v * r.v * CF * .35 - r.vd * .6 : st * g * Math.min(1, r.v / 24) - k * r.v * r.v * CF - r.vd * (onIce ? 1.4 : 3.2);
  r.vd += ad * dt; r.d += r.vd * dt;
  const lim = T.W / 2 - r.wid / 2 - .15; r.scrape = false;
  if (r.d > lim || r.d < -lim) {
    const sd = sgn(r.d); r.d = sd * lim;
    if (r.vd * sd > 0) { if (Math.abs(r.vd) > 7 && !r.air) { if (id !== 'offroad' && id !== 'monster') r.v *= .88; if (r.human) { shake = Math.max(shake, .35); rumble(.5, .3, 120); sfx('bash'); } } r.vd = -r.vd * .3; }
    if (!r.air) { r.scrape = true; if (id !== 'offroad') r.v -= 6 * dt; }
  }
  const ds = r.v * dt; r.s += ds;
  const kh = T.kickAt(r.s);
  if (!r.air) {
    if (ds > .005) {
      const slope = (kh - r.lastK) / ds;
      if (r.lastSlope > .05 && slope <= r.lastSlope * .4) {
        const gap = nearGapRamp(r.s - 1, 4); r.air = true; r.vy = Math.min(id === 'monster' ? 15 : 13, (r.v * r.lastSlope * (gap ? 1.15 : .95) + (gap ? 3 : 0)) * (id === 'monster' ? 1.25 : 1)); r.y = r.lastK; r.trick = -1;
        if (r.drift) endDrift(r, true);
      } else if (T.gapAt(r.s)) { r.air = true; r.vy = 0; }
      else r.y = kh;
      if (!r.air) r.lastSlope = slope; else r.lastSlope = 0;
    }
  }
  if (r.air) {
    r.vy -= G * dt; r.y += r.vy * dt;
    if (r.trick >= 0) r.trick += dt * 1.7;
    if (!T.gapAt(r.s) && r.y <= kh) {
      if (r.y > kh - 1.3) {
        const impact = -r.vy; r.air = false; r.y = kh; r.vy = 0; r.lastSlope = 0; r.bounceV = -Math.min(4, impact * .25);
        if (r.human) { sfx('land'); if (impact > 6) { shake = Math.max(shake, .25); rumble(.4, .2, 120); } }
        if (r.trick >= 0) { if (r.trick >= 1) { const n = Math.floor(r.trick); r.nitro = Math.min(3, r.nitro + .35 * n * r.nitGain); if (r.human) { popup(n > 1 ? `ACROBACIA x${n}` : '¡ACROBACIA!', '#ffd23a'); sfx('trick'); } } else { r.v *= .55; r.spinT = .4; if (r.human) sfx('hurt'); } r.trick = -1; }
        if (id === 'monster' && impact > 4) for (const o of racers) { if (o === r || o.crashT > 0) continue; if (Math.abs(T.wrap(o.s - r.s)) < 3.2 && Math.abs(o.d - r.d) < 2.6) { if (damage(o, 30, r, 'spin') && r.human) popup('¡APLASTADO!', '#b04cff'); } }
      } else { r.y = kh; crash(r, null); }
    } else if (T.gapAt(r.s) && r.y < -8) { r.vy = 0; crash(r, null); if (r.human) sfx('fall'); }
  }
  r.lastK = r.air ? kh : r.y;
  let pad = false;
  if (!r.air) for (const b of T.boosts) { const rel = ((r.s - b.s0) % T.L + T.L) % T.L; if (rel < 12 && Math.abs(r.d - b.d) < b.w / 2 + .6) { pad = true; break; } }
  if (pad) { r.boostT = Math.max(r.boostT, 1.1); if (!r.onPad && r.human) { sfx('boost'); rumble(.2, .6, 150); } }
  r.onPad = pad;
  // rocas
  if (r.rockCd <= 0 && !r.air) for (const rk of T.rocks) { if (Math.abs(T.wrap(r.s - rk.s)) < 2.3 && Math.abs(r.d - rk.d) < r.wid / 2 + 1.1) { r.rockCd = .7; r.vd += sgn(r.d - rk.d) * 8; if (id === 'monster') { r.v *= .92; burst(rk.p, 10, .6, .5, .4, 6, 1.4, .5, 10); } else { r.v *= .6; damage(r, 12, null); burst(rk.p, 8, .6, .5, .4, 6, 1.4, .5, 10); } if (r.human) { sfx('bash'); shake = Math.max(shake, .4); } break; } }
  if (c.nitroP && r.nitro >= 1 && r.boostT < .3) { r.nitro -= 1; r.boostT = r.nitDur; if (r.human) { sfx('boost'); rumble(.4, .8, 300); popup('NITRO', '#3ae0ff'); } }
  if (c.itemP) { if (r.item && r.roll <= 0) useItem(r); else if (!r.item && r.bashCd <= 0) bash(r); }
  if (c.trickP && r.air && r.trick < 0 && r.y - kh > 1.2) r.trick = 0;
}

// ---------------- armas ----------------
const ITEMS = { missile: { n: 'MISIL', i: '🚀' }, oil: { n: 'ACEITE', i: '🛢️' }, emp: { n: 'PULSO EMP', i: '⚡' }, shield: { n: 'ESCUDO', i: '🛡️' }, nitro: { n: 'NITRO', i: '🔥' }, magnet: { n: 'IMÁN', i: '🧲' } };
const IKEYS = Object.keys(ITEMS);
function pickItem(r) {
  const p = (r.place - 1) / Math.max(1, racers.length - 1);
  const w = { missile: 1 + 2.2 * p, oil: 2.2 - 1.6 * p, emp: .4 + 1.6 * p, shield: 1.6 - .8 * p, nitro: .6 + 1.8 * p, magnet: .7 };
  let tot = 0; for (const k of IKEYS) tot += w[k]; let x = Math.random() * tot; for (const k of IKEYS) { x -= w[k]; if (x <= 0) return k; } return 'missile';
}
function targetAhead(r, maxD) { let best = null, bd = maxD; for (const o of racers) { if (o === r || o.crashT > 0) continue; const rel = T.wrap(o.s - r.s); if (rel > 3 && rel < bd) { bd = rel; best = o; } } return best; }
function useItem(r) {
  const it = r.item; r.item = null;
  if (it === 'missile') { const m = missiles.find(m => !m.on); if (m) { Object.assign(m, { on: true, s: r.s + r.len / 2 + .5, d: r.d, y: r.y + 1, v: Math.max(r.v, 30) + 42, owner: r, tgt: targetAhead(r, 280), life: 4.5 }); m.g.visible = true; sfx('missile'); } }
  else if (it === 'oil') { if (oils.length >= 24) oils.shift(); const m = { s: r.s - r.len / 2 - 2, d: r.d, owner: r, arm: 0, life: 30, p: new THREE.Vector3() }; T.pos(m.s, m.d, T.kickAt(m.s) + .05, m.p); oils.push(m); sfx('mine'); }
  else if (it === 'emp') { empT = 0; empPos.copy(r.wp); sfx('emp'); for (const o of racers) { if (o === r) continue; if (Math.abs(T.wrap(o.s - r.s)) < 34) { if (damage(o, 20, r, 'zap')) { o.slowT = 2.2; burst(o.wp, 14, .4, .9, 1, 7, 1.6, .6); } } } if (r.human) rumble(.4, .8, 250); }
  else if (it === 'shield') { r.shieldT = 9; sfx('shield'); }
  else if (it === 'nitro') { r.boostT = Math.max(r.boostT, 2.2); sfx('boost'); if (r.human) rumble(.4, .8, 300); }
  else if (it === 'magnet') { r.magT = 7; sfx('magnet'); }
  if (r.human && ITEMS[it]) popup(ITEMS[it].n, '#ffffff');
}
function bash(r) {
  r.bashT = .34; r.bashCd = 1.1; r.bashHit = false; let best = null, bd = 12;
  for (const o of racers) { if (o === r || o.crashT > 0) continue; const rel = Math.abs(T.wrap(o.s - r.s)), dd = Math.abs(o.d - r.d); if (rel < 6 && dd < 6 && rel + dd < bd) { bd = rel + dd; best = o; } }
  if (best) r.vd += sgn(best.d - r.d) * 11;
  if (r.human) sfx('bash');
}
let empT = -1; const empPos = new THREE.Vector3();
function updWeapons(dt) {
  for (const m of missiles) {
    if (!m.on) continue; m.life -= dt; m.s += m.v * dt;
    if (m.tgt) { if (m.tgt.crashT > 0) m.tgt = null; else { m.d += clamp(m.tgt.d - m.d, -16 * dt, 16 * dt); m.y = lerp(m.y, m.tgt.y + 1, dt * 4); } }
    m.d = clamp(m.d, -T.W / 2 + .6, T.W / 2 - .6);
    let hit = null;
    for (const o of racers) { if (o === m.owner || o.crashT > 0) continue; const rel = T.wrap(o.s - m.s); if (Math.abs(rel) < o.len / 2 + .6 && Math.abs(o.d - m.d) < o.wid / 2 + .5 && Math.abs(o.y + 1 - m.y) < 2.2) { hit = o; break; } }
    T.frame(m.s, tP, tF, tU, tN); v1.copy(tP).addScaledVector(tN, m.d).addScaledVector(tU, m.y);
    if (hit) { damage(hit, 40, m.owner, 'spin'); explosion(v1); sfx('boom', .8); m.on = false; }
    else if (m.life <= 0 || (m.tgt && T.wrap(m.tgt.s - m.s) < -6)) { explosion(v1, .6); m.on = false; }
    m.g.visible = m.on; if (m.on) { basis.makeBasis(tF, tU, tN); m.g.quaternion.setFromRotationMatrix(basis); m.g.position.copy(v1); emit(v1.x - tF.x * .7, v1.y - tF.y * .7, v1.z - tF.z * .7, 0, .5, 0, 1, .6, .2, 1.2, .35, 3); }
  }
  for (let i = oils.length - 1; i >= 0; i--) {
    const m = oils[i]; m.arm += dt; m.life -= dt; let hit = null;
    for (const o of racers) { if ((o === m.owner && m.arm < 1.5) || o.crashT > 0 || o.air || o.spinT > 0) continue; if (Math.abs(T.wrap(o.s - m.s)) < o.len / 2 + 1 && Math.abs(o.d - m.d) < o.wid / 2 + 1.2) { hit = o; break; } }
    if (hit) { damage(hit, 10, m.owner, 'spin'); hit.spinT = 1.1; burst(m.p, 10, .2, .2, .3, 5, 1.4, .6, 8); if (hit.human) popup('¡ACEITE!', '#9a9ab0'); m.life = Math.min(m.life, 4); }
    if (m.life <= 0) oils.splice(i, 1);
  }
  for (const b of T.barrels) {
    if (!b.on) { b.t -= dt; if (b.t <= 0) b.on = true; continue; }
    for (const o of racers) { if (o.crashT > 0 || o.y > 2) continue; if (Math.abs(T.wrap(o.s - b.s)) < o.len / 2 + .7 && Math.abs(o.d - b.d) < o.wid / 2 + .7) { b.on = false; b.t = 9; damage(o, 30, null, 'spin'); explosion(b.p, 1.1); sfx('boom', o.human ? 1 : .5); if (o.human) shake = Math.max(shake, .7); break; } }
  }
  if (empT >= 0) { empT += dt; if (empT > .55) { empT = -1; empMesh.visible = false; } }
}

// ---------------- IA ----------------
function aiControl(r, dt) {
  const c = r.ctl; c.itemP = false; c.nitroP = false; c.drift = false; c.brk = false; c.trickP = false;
  if (r.crashT > 0) { c.thr = 0; c.steer = 0; return; }
  const la = Math.max(18, r.v * .75); let kmax = 0;
  for (let i = 1; i <= 5; i++) { const k = Math.abs(T.curv(r.s + la * i * .35)); if (k > kmax) kmax = k; }
  const kA = T.curv(r.s + la * .6);
  let vt = kmax > 1e-4 ? Math.sqrt(r.grip * T.grip * .9 / (CF * kmax)) : 999;
  if (nearGapRamp(r.s, 160)) vt = 999;
  vt *= r.skill;
  c.thr = r.v < vt ? 1 : r.v < vt * 1.05 ? .3 : 0; c.brk = r.v > vt * 1.15;
  if ((r.lineT -= dt) <= 0) { r.lineT = 2 + Math.random() * 3; r.lineOff = (Math.random() - .5) * 4; }
  const lim = T.W / 2 - r.wid / 2 - .8;
  let dt_ = clamp(kA * 600, -1, 1) * (T.W / 2 - 3) + r.lineOff;
  if (!r.item && r.roll <= 0) { let bb = null, bd = 60; for (const b of T.boxes) { if (!b.on) continue; const rel = T.wrap(b.s - r.s); if (rel > 5 && rel < bd) { bd = rel; bb = b; } } if (bb) { let best = bb.d, dd = 99; for (const b of T.boxes) if (b.on && Math.abs(b.s - bb.s) < 1 && Math.abs(b.d - r.d) < dd) { dd = Math.abs(b.d - r.d); best = b.d; } dt_ = best; } }
  for (const m of oils) { const rel = T.wrap(m.s - r.s); if (rel > 0 && rel < 34 && Math.abs(m.d - r.d) < 3) { dt_ = m.d + (r.d > m.d ? 4 : -4); break; } }
  for (const b of T.barrels) { if (!b.on) continue; const rel = T.wrap(b.s - r.s); if (rel > 0 && rel < 40 && Math.abs(b.d - r.d) < 2.8) { dt_ = b.d + (r.d > b.d ? 3.6 : -3.6); break; } }
  for (const rk of T.rocks) { const rel = T.wrap(rk.s - r.s); if (rel > 0 && rel < 40 && Math.abs(rk.d - r.d) < 3) { dt_ = rk.d + (r.d > rk.d ? 3.8 : -3.8); break; } }
  let near = null, nd = 99; for (const o of racers) { if (o === r || o.crashT > 0) continue; const rel = Math.abs(T.wrap(o.s - r.s)), dd = Math.abs(o.d - r.d); if (rel < 8 && rel + dd < nd) { nd = rel + dd; near = o; } }
  if (near && !r.item && r.bashCd <= 0 && r.aggr > .55 && Math.abs(T.wrap(near.s - r.s)) < 4) dt_ = near.d;
  dt_ = clamp(dt_, -lim, lim);
  const f = r.grip * T.grip * Math.min(1, Math.max(r.v, 4) / 24);
  c.steer = clamp((T.curv(r.s) * r.v * r.v * CF + 5 * (dt_ - r.d) - 1.2 * r.vd) / f, -1, 1);
  if (near && !r.item && r.bashCd <= 0 && nd < 6 && Math.abs(near.d - r.d) < 3.4 && Math.random() < r.aggr * dt * 4) c.itemP = true;
  if (r.item && r.roll <= 0 && (r.useT -= dt) <= 0) {
    const it = r.item; let go = false;
    if (it === 'missile') go = !!targetAhead(r, 150); else if (it === 'oil') { go = racers.some(o => o !== r && T.wrap(o.s - r.s) < -4 && T.wrap(o.s - r.s) > -45) || r.useT < -6; }
    else if (it === 'emp') go = racers.some(o => o !== r && Math.abs(T.wrap(o.s - r.s)) < 28) || r.useT < -8; else if (it === 'nitro') go = kmax < .004; else go = true;
    if (go) c.itemP = true;
  }
  r.nitro = Math.min(3, r.nitro + .02 * dt);
  if (r.nitro >= 1 && kmax < .0035 && Math.random() < dt * .4) c.nitroP = true;
}

// ---------------- interacciones ----------------
function interactions(dt) {
  const n = racers.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = racers[i], b = racers[j]; if (a.crashT > 0 || b.crashT > 0) continue;
    const rel = T.wrap(a.s - b.s), dd = a.d - b.d, L2 = (a.len + b.len) / 2, W2 = (a.wid + b.wid) / 2; if (Math.abs(rel) > L2 + 2 || Math.abs(a.y - b.y) > 1.8) continue;
    for (const [x, y] of [[a, b], [b, a]]) if (x.bashT > 0 && !x.bashHit && Math.abs(rel) < L2 + .6 && Math.abs(dd) < W2 + .7) {
      x.bashHit = true; const mr = clamp(x.mass / y.mass, .5, 2), dmg = 25 * (x.def.id === 'muscle' ? 1.5 : x.def.id === 'monster' ? 1.8 : 1) * Math.sqrt(mr);
      if (damage(y, dmg, x)) { y.vd += sgn(y.d - x.d) * 9 * mr; y.v *= .88; burst(y.wp, 12, 1, .8, .4, 6, 1.4, .4); sfx('bash'); if (x.human) { rumble(.6, .4, 160); shake = Math.max(shake, .3); } }
    }
    if (Math.abs(rel) < L2 * .92 && Math.abs(dd) < W2 * .95) {
      const ov = (W2 * .95 - Math.abs(dd)), s = sgn(dd || (Math.random() - .5)), ka = b.mass / (a.mass + b.mass), kb = 1 - ka;
      a.d += s * ov * ka; b.d -= s * ov * kb; const av = (a.vd * a.mass + b.vd * b.mass) / (a.mass + b.mass); a.vd = av + s * 2 * ka; b.vd = av - s * 2 * kb;
      if (Math.abs(dd) < W2 * .5) { if (rel > 0) b.v = Math.min(b.v, a.v * .985); else a.v = Math.min(a.v, b.v * .985); }
      if ((a.human || b.human) && Math.random() < dt * 8) sfx('bash');
    }
  }
  for (const r of racers) { let s = false; for (const o of racers) { if (o === r) continue; const rel = T.wrap(o.s - r.s); if (rel > 6 && rel < 30 && Math.abs(o.d - r.d) < 2.6) { s = true; break; } } r.slip = s && !r.air ? r.slip + dt : 0; if (r.human && r.slip > 1.2 && r.slip - dt <= 1.2) popup('REBUFO', '#9ad8ff'); }
  for (const b of T.boxes) {
    if (!b.on) { b.t -= dt; if (b.t <= 0) b.on = true; continue; }
    for (const r of racers) { if (r.item || r.roll > 0 || r.crashT > 0 || r.y > 3.5) continue; if (Math.abs(T.wrap(r.s - b.s)) < r.len / 2 + .6 && Math.abs(r.d - b.d) < r.wid / 2 + .9) { b.on = false; b.t = 3; r.item = pickItem(r); r.useT = .8 + Math.random() * 2; if (r.human) { r.roll = .9; sfx('click'); } burst(b.p, 14, .9, .5, 1, 7, 1.5, .5); break; } }
  }
  if (human) for (const c of T.coins) {
    if (!c.on) { c.t -= dt; if (c.t <= 0) c.on = true; continue; }
    const rel = T.wrap(c.s - human.s), dd = c.d - human.d, R = human.magT > 0 ? 9 : 0;
    if (Math.abs(rel) < human.len / 2 + .6 + R && Math.abs(dd) < human.wid / 2 + .8 + R && human.y < 3.5) { c.on = false; c.t = 12; human.coins++; human.nitro = Math.min(3, human.nitro + .06 * human.nitGain); sfx('coin'); burst(c.p, 6, 1, .8, .2, 4, 1, .35); }
  }
}

// ---------------- bucle de carrera ----------------
let lastCount = 4;
function update(dt) {
  if (!T) return;
  if (mode === 'count') {
    countT -= dt; const n = Math.ceil(countT - .6);
    if (n !== lastCount && n >= 1 && n <= 3) { lastCount = n; showCount(String(n)); sfx('count'); }
    if (human) { const launch = usingTouch ? TS.drift : IN.thr > 0; human.ctl.thr = IN.thr; if (launch && countT > .95) human.early = true; if (launch && countT < .95 && countT > .6) human.rocket = true; }
    if (countT <= .6) { mode = 'race'; showCount('¡YA!', true); sfx('go'); raceT = 0; for (const r of racers) { r.lapT0 = 0; if (!r.human && Math.random() < .5) r.boostT = .8; } if (human && human.rocket && !human.early) { human.boostT = 1.3; popup('¡SALIDA PERFECTA!', '#ffd23a'); sfx('boost'); rumble(.5, .9, 300); } else if (human && human.early) { human.spinT = .5; popup('SALIDA EN FALSO', '#ff6a3a'); } }
    IN.ev.nitro = IN.ev.item = IN.ev.trick = IN.ev.reset = false;
    return;
  }
  const racing = mode === 'race' || mode === 'post' || mode === 'demo';
  if (!racing) return;
  raceT += dt;
  for (const r of racers) {
    if (r.human && !r.finished) {
      const c = r.ctl; c.thr = IN.thr; c.brk = IN.brk; c.steer = IN.steer; c.drift = IN.drift; c.nitroP = IN.ev.nitro; c.itemP = IN.ev.item; c.trickP = IN.ev.trick;
      if (IN.ev.reset && r.crashT <= 0) { r.d = 0; r.vd = 0; r.v *= .6; r.invT = Math.max(r.invT, 1); }
    } else aiControl(r, dt);
    if (mode === 'demo' || !human) r.rb = 1; else if (!r.human) { const diff = r.s - human.s; r.rb = diff > 60 ? Math.max(.9, 1 - (diff - 60) / 1200) : diff < -60 ? Math.min(1.1, 1 + (-diff - 60) / 900) : 1; }
  }
  IN.ev.nitro = IN.ev.item = IN.ev.trick = IN.ev.reset = false;
  for (const r of racers) physics(r, r.ctl, dt);
  interactions(dt); updWeapons(dt);
  const ord = racers.slice().sort((a, b) => (a.finished !== b.finished) ? (a.finished ? -1 : 1) : a.finished ? a.finishTime - b.finishTime : b.s - a.s);
  ord.forEach((r, i) => r.place = i + 1);
  if (mode === 'demo') return;
  const laps = T.def.laps, L = T.L;
  for (const r of racers) {
    if (r.finished) continue;
    const lap = Math.floor(r.s / L);
    if (lap > r.lap && r.s > 0) {
      const lt = raceT - r.lapT0; r.lapT0 = raceT; r.lap = lap; if (lap >= 1) r.bestLap = Math.min(r.bestLap, lt);
      if (r.human) {
        if (lap >= 1) { lastLapTxt = fmt(lt); lapFlash = 3; }
        if (lap === laps - 1) { popup('ÚLTIMA VUELTA', '#ff3a5a'); sfx('final'); musicTempo(1.12, 1); }
        else if (lap > 0 && lap < laps) { popup(`VUELTA ${lap + 1}`, '#ffffff'); sfx('lap'); }
      }
    }
    if (r.s >= laps * L) { r.finished = true; r.finishTime = raceT; if (!r.human) lastAIfinish = raceT; else { mode = 'post'; finishT = 0; sfx('finish'); popup(r.place === 1 ? '¡VICTORIA!' : `META · ${r.place}º`, r.place === 1 ? '#ffd23a' : '#ffffff'); rumble(.5, .9, 500); } }
  }
  if (mode === 'race' && human && lastAIfinish && racers.every(r => r.finished || r.human) && raceT - lastAIfinish > 25) { human.finished = true; human.finishTime = raceT + (laps * L - human.s) / Math.max(20, human.v); mode = 'post'; finishT = 0; }
  if (mode === 'post') { finishT += dt; if (finishT > 3.8 && screen !== 'results') showResults(); }
}

// ---------------- visual ----------------
const qBase = new THREE.Quaternion(), qYaw = new THREE.Quaternion(), wq = new THREE.Quaternion(), wqs = new THREE.Quaternion(), wqy = new THREE.Quaternion();
let clock = 0, wheelN = 0;
function syncCar(r, dt, idx) {
  T.frame(r.s, tP, tF, tU, tN);
  r.wp.copy(tP).addScaledVector(tN, r.d).addScaledVector(tU, r.y);
  let yaw = Math.atan2(r.vd, Math.max(r.v, 6)) + (r.drift ? r.ddir * .5 : 0) + (r.spinT > 0 ? r.spinT * 8 : 0);
  r.visYaw = lerp(r.visYaw, yaw, 1 - Math.exp(-dt * 10));
  basis.makeBasis(tF, tU, tN); qBase.setFromRotationMatrix(basis); qYaw.setFromAxisAngle(YAX, -r.visYaw);
  const root = r.car.root; root.quaternion.copy(qBase).multiply(qYaw); root.position.copy(r.wp);
  // carrocería: balanceo en curvas, cabeceo al acelerar y rebote al aterrizar
  const rollT = clamp(-(T.curv(r.s) * r.v * r.v * .004) - r.st * .05, -.12, .12), pitchT = r.air ? clamp(-r.vy * .012, -.25, .2) : clamp((r.v - r.prevV) / Math.max(dt, 1e-3) * .003, -.07, .06);
  r.roll2 = lerp(r.roll2, rollT, 1 - Math.exp(-dt * 6)); r.pitch = lerp(r.pitch, pitchT, 1 - Math.exp(-dt * 6));
  r.bounceV += (-r.bounce * 140 - r.bounceV * 9) * dt; r.bounce += r.bounceV * dt;
  const body = r.car.body;
  if (r.crashT > 0) { body.rotation.set(r.crashSpin, r.crashSpin * .5, r.crashSpin * .3); body.position.y = Math.abs(Math.sin(r.crashSpin * .7)) * 1.6; }
  else { body.rotation.set(r.roll2 + (r.trick >= 0 ? r.trick * Math.PI * 2 : 0), 0, r.pitch); body.position.y = r.bounce + (r.trick >= 0 ? .6 : 0); }
  r.wheelA -= r.v * dt;
  root.visible = r.invT > 0 ? (Math.floor(clock * 16) % 2 === 0) : true;
  const cy = Math.cos(r.visYaw), sy = Math.sin(r.visYaw);
  r.wf.set(tF.x * cy + tN.x * sy, tF.y * cy + tN.y * sy, tF.z * cy + tN.z * sy); r.wu.copy(tU);
  // ruedas instanciadas (se mueven con la carrocería para acompañar volteretas y choques)
  root.updateMatrixWorld(true);
  for (const w of r.car.wheels) {
    if (wheelN >= 48) break;
    if (!root.visible) { wheelIM.setMatrixAt(wheelN++, ZERO); continue; }
    wqs.setFromAxisAngle(ZAX, r.wheelA / w.r); if (w.front) { wqy.setFromAxisAngle(YAX, -r.st * .42); wq.copy(wqy).multiply(wqs); } else wq.copy(wqs);
    m5.compose(v1.set(w.x, w.y, w.z), wq, sc1.set(w.r, w.r, w.w));
    m4.multiplyMatrices(r.crashT > 0 || r.trick >= 0 ? body.matrixWorld : root.matrixWorld, m5); wheelIM.setMatrixAt(wheelN++, m4);
  }
  if (T.gapAt(r.s) || !root.visible) { shadowIM.setMatrixAt(idx, ZERO); underIM.setMatrixAt(idx, ZERO); }
  else { const kh = T.kickAt(r.s), h = Math.max(0, r.y - kh), s = Math.max(.2, 1 - h / 12); v1.copy(tP).addScaledVector(tN, r.d).addScaledVector(tU, kh + .05); m4.compose(v1, root.quaternion, sc1.set(r.len * 1.05 * s, 1, r.wid * 1.25 * s)); shadowIM.setMatrixAt(idx, m4);
    v1.addScaledVector(tU, .03); m4.compose(v1, root.quaternion, sc1.set(r.len * 1.3 * s, 1, r.wid * 1.9 * s)); underIM.setMatrixAt(idx, m4); }
  if (r.shieldT > 0) { v1.copy(r.wp).addScaledVector(tU, 1); const p = (r.len / 4.4) * (1 + Math.sin(clock * 10) * .04); m4.compose(v1, q1.identity(), sc1.set(p, p * .7, p)); shieldIM.setMatrixAt(idx, m4); } else shieldIM.setMatrixAt(idx, ZERO);
  const near = r.human || r.wp.distanceToSquared(camera.position) < 3600;
  if (near && r.crashT <= 0) {
    const bk = r.len / 2 + .1, ex = r.wp.x - r.wf.x * bk + tU.x * .45, ey = r.wp.y - r.wf.y * bk + tU.y * .45, ez = r.wp.z - r.wf.z * bk + tU.z * .45;
    if (r.boostT > 0) { const vx = r.wf.x * r.v * .85, vz = r.wf.z * r.v * .85; for (const sd of [-.4, .4]) { emit(ex + tN.x * sd, ey, ez + tN.z * sd, vx + (Math.random() - .5) * 2, (Math.random() - .5) * 1.5, vz + (Math.random() - .5) * 2, .35, .65, 1, .7, .16, 2); } emit(ex, ey, ez, vx, 0, vz, 1, .55, .2, .45, .1, 2); }
    if (r.drift && !r.air) { const c = [[1, 1, 1], [.3, .7, 1], [1, .55, .15], [.85, .3, 1]][r.dLvl]; for (const sd of [-1, 1]) { const bx = r.wp.x - r.wf.x * (r.len * .32) + tN.x * sd * r.wid * .45, bz = r.wp.z - r.wf.z * (r.len * .32) + tN.z * sd * r.wid * .45; emit(bx, r.wp.y + .15, bz, (Math.random() - .5) * 5 - tN.x * r.ddir * 3, Math.random() * 4, (Math.random() - .5) * 5 - tN.z * r.ddir * 3, c[0], c[1], c[2], .55 + r.dLvl * .25, .3, 2, 12); }
      if (Math.random() < .5) emit(r.wp.x - r.wf.x * r.len * .4, r.wp.y + .4, r.wp.z - r.wf.z * r.len * .4, (Math.random() - .5) * 3, 1.5, (Math.random() - .5) * 3, .35, .35, .38, 2.4, .9, 1.2, -1); }
    if (r.scrape) { const sd = sgn(r.d); emit(r.wp.x + tN.x * sd * r.wid * .5, r.wp.y + .5, r.wp.z + tN.z * sd * r.wid * .5, -r.wf.x * 8 + (Math.random() - .5) * 4, Math.random() * 5, -r.wf.z * 8 + (Math.random() - .5) * 4, 1, .8, .3, .45, .35, 1, 14); }
    if (r.slowT > 0 && Math.random() < .5) emit(r.wp.x + (Math.random() - .5) * 3, r.wp.y + Math.random() * 1.8, r.wp.z + (Math.random() - .5) * 3, 0, 1, 0, .4, .9, 1, .5, .25, 1);
    if (r.hp < r.hpMax * .35 && Math.random() < .3) emit(r.wp.x + r.wf.x * r.len * .35, r.wp.y + 1, r.wp.z + r.wf.z * r.len * .35, 0, 2.5, 0, .25, .24, .26, 2, 1, 1, -1);
  }
}

const CAMS = ['PERSECUCIÓN', 'CERCANA', 'CAPÓ', 'ARCADE', 'TV'];
let camMode = clamp(SV.opt.cam | 0, 0, 4), camInit = false, tvIdx = -1, shake = 0, fovCur = 72;
const camOff = new THREE.Vector3(), lookOff = new THREE.Vector3(), camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), camF = new THREE.Vector3(1, 0, 0), dP = new THREE.Vector3(), dL = new THREE.Vector3();
function cycleCam() { camMode = (camMode + 1) % 5; SV.opt.cam = camMode; save(); camInit = false; toast('Cámara: ' + CAMS[camMode]); sfx('click'); }
function updCam(dt, r, cm, look) {
  T.frame(r.s, tP, tF, tU, tN);
  camF.lerp(v1.copy(tF).multiplyScalar(.7).addScaledVector(r.wf, .3), 1 - Math.exp(-dt * 6)).normalize();
  const wp = r.wp, spdK = r.v / 70, big = r.car.height > 2.5 ? 1.6 : r.car.height > 1.6 ? .6 : 0; let fov = 70, k = 1 - Math.exp(-dt * 9), snap = !camInit;
  camera.up.set(0, 1, 0);
  if (look) { dP.copy(wp).addScaledVector(camF, 8).addScaledVector(tU, 2.8 + big); dL.copy(wp).addScaledVector(camF, -12).addScaledVector(tU, 1); fov = 70; snap = true; }
  else if (cm === 0) { dP.copy(wp).addScaledVector(camF, -7 - spdK * 1 - big).addScaledVector(tU, 2.7 + big); dL.copy(wp).addScaledVector(camF, 8).addScaledVector(tU, 1.2 + big * .5); fov = 68 + spdK * 12 + (r.boostT > 0 ? 7 : 0); }
  else if (cm === 1) { dP.copy(wp).addScaledVector(camF, -4.9 - big * .6).addScaledVector(tU, 1.9 + big * .8); dL.copy(wp).addScaledVector(camF, 10).addScaledVector(tU, 1 + big * .4); fov = 72 + spdK * 12 + (r.boostT > 0 ? 7 : 0); k = 1 - Math.exp(-dt * 14); }
  else if (cm === 2) { r.car.root.updateMatrixWorld(true); r.car.body.localToWorld(dP.set(r.len * .12, r.car.height + .05, 0)); dL.copy(dP).addScaledVector(r.wf, 20).addScaledVector(tU, -1.4); fov = 76 + spdK * 14 + (r.boostT > 0 ? 8 : 0); snap = true; }
  else if (cm === 3) { dP.copy(wp).addScaledVector(camF, -12).add(v2.set(0, 23, 0)); dL.copy(wp).addScaledVector(camF, 7); fov = 52; k = 1 - Math.exp(-dt * 5); }
  else {
    if (tvIdx < 0 || T.wrap(r.s - T.cams[tvIdx].s) > 70 || T.wrap(r.s - T.cams[tvIdx].s) < -160) { let best = 0, bd = 1e9; T.cams.forEach((c, i) => { const rel = Math.abs(T.wrap(c.s - r.s - 45)); if (rel < bd) { bd = rel; best = i; } }); tvIdx = best; snap = true; }
    dP.copy(T.cams[tvIdx].p); dL.copy(wp).addScaledVector(tU, 1); const dist = dP.distanceTo(dL); fov = clamp(2 * Math.atan(9 / dist) * 57.3, 10, 62); snap = true;
  }
  dP.sub(wp); dL.sub(wp);
  if (snap) { camOff.copy(dP); lookOff.copy(dL); camInit = true; } else { camOff.lerp(dP, k); lookOff.lerp(dL, 1 - Math.exp(-dt * 16)); }
  camPos.copy(wp).add(camOff); camLook.copy(wp).add(lookOff);
  camera.position.copy(camPos);
  if (shake > 0) { shake = Math.max(0, shake - dt * 2.2); const a = shake * shake * .6; camera.position.x += (Math.random() - .5) * a; camera.position.y += (Math.random() - .5) * a; camera.position.z += (Math.random() - .5) * a; }
  camera.lookAt(camLook);
  fovCur = lerp(fovCur, fov, snap && cm === 4 ? 1 : 1 - Math.exp(-dt * 4));
  if (Math.abs(camera.fov - fovCur) > .05) { camera.fov = fovCur; camera.updateProjectionMatrix(); }
}

function sync(dt) {
  if (!T) return; clock += dt; wheelN = 0;
  racers.forEach((r, i) => syncCar(r, dt, i));
  wheelIM.count = wheelN; wheelIM.instanceMatrix.needsUpdate = true;
  for (const im of [shadowIM, shieldIM, underIM]) { im.count = racers.length; im.instanceMatrix.needsUpdate = true; }
  T.boxes.forEach((b, i) => { if (!b.on) { boxIM.setMatrixAt(i, ZERO); return; } q1.setFromAxisAngle(YAX, clock * 1.6 + i); q2.setFromAxisAngle(XAX, .5); q1.multiply(q2); v1.copy(b.p); v1.y += Math.sin(clock * 3 + i) * .2; m4.compose(v1, q1, sc1.set(1, 1, 1)); boxIM.setMatrixAt(i, m4); });
  boxIM.instanceMatrix.needsUpdate = true;
  q1.setFromAxisAngle(YAX, clock * 4);
  T.coins.forEach((c, i) => { if (!c.on) { coinIM.setMatrixAt(i, ZERO); return; } m4.compose(c.p, q1, sc1.set(1, 1, 1)); coinIM.setMatrixAt(i, m4); });
  coinIM.instanceMatrix.needsUpdate = true;
  T.barrels.forEach((b, i) => { if (!b.on) { barrelIM.setMatrixAt(i, ZERO); return; } m4.compose(b.p, q2.identity(), sc1.set(1, 1, 1)); barrelIM.setMatrixAt(i, m4); }); barrelIM.instanceMatrix.needsUpdate = true;
  oilIM.count = oils.length; oils.forEach((m, i) => { const s = Math.min(1, m.arm * 3) * Math.min(1, m.life / 2); m4.compose(m.p, q2.identity(), sc1.set(s, 1, s)); oilIM.setMatrixAt(i, m4); }); oilIM.instanceMatrix.needsUpdate = true;
  if (empT >= 0) { empMesh.visible = true; const s = 2 + empT / .55 * 34; empMesh.position.copy(empPos); empMesh.scale.set(s, s * .35, s); empMesh.material.opacity = .6 * (1 - empT / .55); }
  for (const tx of T.anim) tx.offset.y += dt * 1.8;
  let focus = human;
  if (mode === 'demo') { demoT += dt; if (screen === 'pick' || screen === 'garage') focus = racers.find(r => r.def === CARS[carIdx]) || racers[0]; else { if (demoT > 7) { demoT = 0; demoFocus = (demoFocus + 1) % racers.length; camInit = false; } focus = racers[demoFocus % racers.length]; } }
  const cm = mode === 'demo' ? (screen === 'pick' || screen === 'garage' ? 1 : (Math.floor(clock / 7) % 2 ? 4 : 0)) : mode === 'post' ? 4 : camMode;
  if (focus) updCam(dt, focus, cm, IN.look && mode === 'race');
  const uS = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
  pMat.uniforms.uScale.value = uS; T.haloMat.uniforms.uScale.value = uS; T.haloMat.uniforms.uT.value = clock;
  if (wxObj.visible) { wxMat.uniforms.uT.value = clock % 1000; wxMat.uniforms.uCam.value.copy(camera.position); wxMat.uniforms.uScale.value = uS; }
  if (T.sky) T.sky.position.copy(camera.position); if (T.stars) T.stars.position.copy(camera.position);
  if (T.flames.length && Math.random() < (LOWMEM ? .35 : .6)) { const f = T.flames[Math.floor(Math.random() * T.flames.length)]; emit(f.x, f.y, f.z, (Math.random() - .5) * 2, 6 + Math.random() * 4, (Math.random() - .5) * 2, 1, .5, .1, 7, .8, .5, -2); }
  updParts(dt);
  if (human && (mode === 'race' || mode === 'count' || mode === 'post')) { engineUpdate(human.v, human.ctl.thr, human.boostT > 0, human.drift, human.scrape, !paused && human.crashT <= 0, human.def.id === 'electric' ? 1.9 : human.def.id === 'monster' ? .75 : human.def.id === 'hyper' ? 1.15 : 1); hud(dt); }
  else engineUpdate(0, 0, false, false, false, false);
}

// ---------------- HUD ----------------
const miniBase = document.createElement('canvas'); miniBase.width = miniBase.height = 140; let miniTf = null;
const miniC = $('mini'), miniG = miniC.getContext('2d');
const TC = new Map(); function txt(id, v) { if (TC.get(id) === v) return; TC.set(id, v); $(id).textContent = v; }
const SC = new Map(); function css(id, prop, v) { const k = id + prop; if (SC.get(k) === v) return; SC.set(k, v); $(id).style[prop] = v; }
const fmt = t => { if (!(t < 1e8)) return '--:--.--'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); };
let lastLapTxt = '', lapFlash = 0, hudF = 0;
const hex = c => '#' + c.toString(16).padStart(6, '0');
function hud(dt) {
  const r = human, laps = T.def.laps;
  txt('hPos', String(r.place)); txt('hPosN', '/' + racers.length);
  txt('hLap', `${Math.min(laps, Math.max(1, r.lap + 1))}/${laps}`);
  txt('hTime', fmt(mode === 'count' ? 0 : r.finished ? r.finishTime : raceT));
  lapFlash = Math.max(0, lapFlash - dt); css('hLast', 'opacity', lapFlash > 0 ? '1' : '0'); if (lapFlash > 0) txt('hLast', 'VUELTA ' + lastLapTxt);
  txt('hSpd', String(Math.round(r.v * KMH)));
  for (let i = 0; i < 3; i++) css('n' + i, 'width', (clamp(r.nitro - i, 0, 1) * 100).toFixed(0) + '%');
  const hpk = Math.max(0, r.hp / r.hpMax);
  css('hpFill', 'width', (hpk * 100).toFixed(0) + '%'); css('hpFill', 'background', hpk < .3 ? '#ff3a3a' : hpk < .6 ? '#ffb02a' : '#3aff8a');
  const itemTxt = r.roll > 0 ? ITEMS[IKEYS[Math.floor(clock * 14) % IKEYS.length]].i : r.item ? ITEMS[r.item].i : '';
  txt('hItem', itemTxt); css('itemBox', 'borderColor', r.item && r.roll <= 0 ? '#ffd23a' : 'rgba(255,255,255,.35)');
  css('tItem', 'opacity', r.item && r.roll <= 0 ? '1' : '.6'); txt('tItemL', r.item && r.roll <= 0 ? 'ARMA' : 'EMBESTIR');
  css('tNitro', 'opacity', r.nitro >= 1 ? '1' : '.45');
  css('speedo', 'borderColor', r.drift ? ['#ffffff', '#5ac8ff', '#ff9a2a', '#d15aff'][r.dLvl] : r.boostT > 0 ? '#3ae0ff' : 'rgba(255,255,255,.25)');
  if ((hudF++ & 1) === 0 && miniTf) {
    miniG.clearRect(0, 0, 140, 140); miniG.drawImage(miniBase, 0, 0);
    for (const o of racers) { const x = o.wp.x * miniTf.sc + miniTf.ox, z = o.wp.z * miniTf.sc + miniTf.oz; miniG.fillStyle = o.human ? '#ffffff' : hex(o.def.under); miniG.beginPath(); miniG.arc(x, z, o.human ? 5 : 3.5, 0, 6.283); miniG.fill(); if (o.human) { miniG.strokeStyle = '#ff2b2b'; miniG.lineWidth = 2; miniG.stroke(); } }
  }
}
function popup(t, col = '#fff') { const p = $('pop'); p.textContent = t; p.style.color = col; p.classList.remove('go'); void p.offsetWidth; p.classList.add('go'); }
function showCount(t, go) { const p = $('count'); p.textContent = t; p.classList.toggle('yay', !!go); p.classList.remove('go'); void p.offsetWidth; p.classList.add('go'); }
let toastTm = 0; function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastTm); toastTm = setTimeout(() => e.classList.remove('on'), 1800); }
function flashHurt() { const e = $('hurt'); e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); }

// ---------------- desafío diario ----------------
function today() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function daily() {
  const key = today(); let h = 0; for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  if (SV.daily.date !== key) { SV.daily = { date: key, done: false }; save(); }
  const ti = h % TRACKS.length, kind = (h >> 4) % 4, tn = TRACKS[ti].name;
  const D = [{ txt: `Termina en el podio en ${tn}`, ok: (r, p) => trackIdx === ti && p <= 3 }, { txt: `Gana en ${tn}`, ok: (r, p) => trackIdx === ti && p === 1 }, { txt: 'Logra 3 derribos en una carrera', ok: r => r.takedowns >= 3 }, { txt: 'Recoge 20 monedas en una carrera', ok: r => r.coins >= 20 }][kind];
  return { ...D, done: SV.daily.done, reward: 800 };
}

// ---------------- menús ----------------
let screen = null, focusIdx = 0;
const SCREENS = ['title', 'pick', 'garage', 'opts', 'pause', 'results'];
function show(id) { for (const s of SCREENS) $(s).classList.toggle('on', s === id); screen = id; focusIdx = 0; uiMode(); if (id) refreshScreen(); }
function uiMode() {
  const racing = !screen && (mode === 'race' || mode === 'count' || mode === 'post');
  document.body.classList.toggle('racing', racing); document.body.classList.toggle('touch', usingTouch && racing); document.body.classList.toggle('pad', padOn);
  refreshFocus();
}
function focusables() { return screen ? [...$(screen).querySelectorAll('.fb')].filter(e => e.offsetParent !== null && !e.disabled) : []; }
function refreshFocus() { document.querySelectorAll('.foc').forEach(e => e.classList.remove('foc')); const f = focusables(); if (focusIdx >= f.length) focusIdx = Math.max(0, f.length - 1); f.forEach((e, i) => e.classList.toggle('foc', (padOn || !usingTouch) && i === focusIdx)); }
function menuMove(d) { const f = focusables(); if (!f.length) return; focusIdx = (focusIdx + d + f.length) % f.length; refreshFocus(); sfx('click'); }
function menuLR(d) { const f = focusables()[focusIdx]; if (f && f.dataset.lr) { lrAction(f.dataset.lr, d); sfx('click'); } else menuMove(d); }
function menuOK() { const f = focusables()[focusIdx]; if (f) f.click(); }
function menuBack() { const b = screen && $(screen).querySelector('[data-back]'); if (b) b.click(); }
function menuKey(code, e) {
  if (code === 'ArrowUp' || code === 'KeyW') menuMove(-1); else if (code === 'ArrowDown' || code === 'KeyS') menuMove(1);
  else if (code === 'ArrowLeft' || code === 'KeyA') menuLR(-1); else if (code === 'ArrowRight' || code === 'KeyD') menuLR(1);
  else if (code === 'Enter' || code === 'Space') menuOK(); else if (code === 'Escape' || code === 'Backspace') { if (screen === 'pause') togglePause(); else menuBack(); }
  e.preventDefault();
}
function padMenu(dt) {
  if (!curPad || !screen) return;
  const ax = GP.ax[0], ay = GP.ax[1], up = GP.b[12] || ay < -.5, dn = GP.b[13] || ay > .5, lf = GP.b[14] || ax < -.5, rt = GP.b[15] || ax > .5, any = up || dn || lf || rt;
  if (!any) { GP.navHeld = false; GP.navT = 0; }
  else { GP.navT -= dt; if (!GP.navHeld || GP.navT <= 0) { GP.navT = GP.navHeld ? .14 : .36; GP.navHeld = true; if (up) menuMove(-1); else if (dn) menuMove(1); else if (lf) menuLR(-1); else menuLR(1); } }
  if (pe(0)) menuOK(); if (pe(1)) { if (screen === 'pause') togglePause(); else menuBack(); }
}
function lrAction(what, d) {
  if (what === 'car') { carIdx = (carIdx + d + CARS.length) % CARS.length; if (owns(CARS[carIdx])) { SV.car = carIdx; save(); } refreshScreen(); }
  else if (what === 'track') { trackIdx = (trackIdx + d + TRACKS.length) % TRACKS.length; SV.track = trackIdx; save(); setupRace(trackIdx, carIdx, true); refreshScreen(); }
  else if (what === 'paint') { const def = CARS[carIdx]; if (!owns(def)) return toast('Compra el auto para pintarlo'); const cur = PAINTS.indexOf(SV.paint[def.id] || null); SV.paint[def.id] = PAINTS[(Math.max(0, cur) + d + PAINTS.length) % PAINTS.length]; save(); repaintDemo(); refreshScreen(); }
  else if (what === 'cam') { camMode = (camMode + d + 5) % 5; SV.opt.cam = camMode; save(); refreshScreen(); }
  else if (what === 'q') { setQ((QL + d + 3) % 3); refreshScreen(); }
}
function repaintDemo() { if (mode !== 'demo') return; const def = CARS[carIdx], r = racers.find(x => x.def === def); if (!r) return; r.car.root.visible = false; r.car = getCar(def, SV.paint[def.id]); r.car.root.visible = true; }
const statBar = (lbl, base, up) => `<div class="stat"><span>${lbl}</span><i><b style="width:${base}%"></b><b class="up" style="width:${up * 4}%"></b></i><em>${base}</em></div>`;
function refreshScreen() {
  txt('coinsT', SV.coins.toLocaleString('es-PE')); txt('coinsG', SV.coins.toLocaleString('es-PE'));
  const dl = daily(); $('daily').innerHTML = `<b>DESAFÍO DIARIO</b> ${dl.txt} · ${dl.done ? '<span class="ok">✔ COMPLETADO</span>' : '🪙 +' + dl.reward}`;
  const c = CARS[carIdx], u = upOf(c.id), own = owns(c), paint = SV.paint[c.id] || c.main;
  if (screen === 'pick' || screen === 'garage') {
    const pre = screen === 'pick' ? 'p' : 'g';
    $(pre + 'Car').innerHTML = `<div class="bn" style="--c:${hex(paint === 0x16161a || paint === 0x2a2c34 || paint === 0x26262a || paint === 0x2a1a3a ? c.sec : paint)}">${own ? '' : '🔒 '}${c.name}</div><div class="br">${c.cls} · <em>${c.trait}</em></div>`;
    $(pre + 'Stats').innerHTML = statBar('VELOCIDAD', c.stat.spd, u.spd) + statBar('ACELERACIÓN', c.stat.acc, u.acc) + statBar('MANEJO', c.stat.han, u.han) + statBar('RESISTENCIA', c.stat.dur, u.dur || 0) + statBar('NITRO', c.stat.nit, u.nit);
    if (screen === 'pick') {
      const t = TRACKS[trackIdx], best = SV.best[t.id] || {};
      $('pTrack').innerHTML = `<div class="bn">${t.name}</div><div class="br">${t.tag} · ${t.laps} vueltas</div><div class="br">Récord: vuelta ${best.lap ? fmt(best.lap) : '—'} · carrera ${best.race ? fmt(best.race) : '—'}</div>`;
      $('pGo').classList.toggle('dis', !own); $('pGoL').textContent = own ? '¡A CORRER!' : `BLOQUEADO · 🪙 ${c.price} en el garaje`;
    } else {
      $('gBuy').style.display = own ? 'none' : ''; $('gBuyL').textContent = `COMPRAR · 🪙 ${c.price.toLocaleString('es-PE')}`; $('gBuy').classList.toggle('dis', SV.coins < c.price);
      $('gPaint').style.display = own ? '' : 'none'; $('gPaintC').style.background = hex(paint);
      const rows = [['spd', 'MOTOR (VELOCIDAD)'], ['acc', 'TURBO (ACELERACIÓN)'], ['han', 'SUSPENSIÓN (MANEJO)'], ['dur', 'BLINDAJE (RESISTENCIA)'], ['nit', 'NITRO']];
      rows.forEach(([k, n], i) => { const lvl = u[k] || 0, cost = 300 * (lvl + 1), el = $('up' + i); el.style.display = own ? '' : 'none'; el.innerHTML = `<span class="un">${n}</span><span class="pips">${[0, 1, 2, 3, 4].map(j => `<b class="${j < lvl ? 'on' : ''}"></b>`).join('')}</span><span class="uc">${lvl >= 5 ? 'MÁX' : '🪙 ' + cost}</span>`; el.classList.toggle('dis', lvl >= 5 || SV.coins < cost); });
    }
  }
  if (screen === 'opts' || screen === 'pause') {
    const p = screen === 'opts' ? 'o' : 'x';
    txt(p + 'Cam', 'Cámara: ' + CAMS[camMode]); txt(p + 'Q', 'Calidad: ' + QN[QL]); txt(p + 'Sfx', 'Sonido: ' + (SV.opt.sfx ? 'SÍ' : 'NO')); txt(p + 'Mus', 'Música: ' + (SV.opt.mus ? 'SÍ' : 'NO'));
    if (p === 'o') { txt('oVib', 'Vibración: ' + (SV.opt.vib ? 'SÍ' : 'NO')); txt('oAuto', 'Calidad automática: ' + (SV.opt.auto ? 'SÍ' : 'NO')); txt('oWx', 'Clima (lluvia/nieve/polvo): ' + (SV.opt.wx ? 'SÍ' : 'NO')); }
  }
  refreshFocus();
}
function buyUp(i) {
  const k = ['spd', 'acc', 'han', 'dur', 'nit'][i], u = upOf(CARS[carIdx].id), lvl = u[k] || 0, cost = 300 * (lvl + 1);
  if (lvl >= 5) return toast('Nivel máximo'); if (SV.coins < cost) { sfx('hurt'); return toast('Te faltan ' + (cost - SV.coins) + ' monedas'); }
  SV.coins -= cost; u[k] = lvl + 1; save(); sfx('item'); toast('¡Mejora instalada!'); refreshScreen();
}
function buyCar() {
  const c = CARS[carIdx]; if (owns(c)) return; if (SV.coins < c.price) { sfx('hurt'); return toast('Te faltan ' + (c.price - SV.coins) + ' monedas'); }
  SV.coins -= c.price; SV.owned.push(c.id); SV.car = carIdx; save(); sfx('finish'); toast('¡' + c.name + ' es tuyo!'); refreshScreen();
}
function togglePause() {
  if (!(mode === 'race' || mode === 'count')) return;
  if (screen === 'pause') { paused = false; show(null); } else if (!screen) { paused = true; show('pause'); }
}
function startRace() { initAudio(); if (!owns(CARS[carIdx])) { sfx('hurt'); return toast('Ese auto está bloqueado: cómpralo en el garaje'); } show(null); paused = false; setupRace(trackIdx, carIdx, false); uiMode(); }
function toMenu() { paused = false; if (!owns(CARS[carIdx])) carIdx = SV.car | 0; setupRace(trackIdx, carIdx, true); show('title'); }
function showResults() {
  const laps = T.def.laps, L = T.L, rows = racers.map(r => ({ r, t: r.finished ? r.finishTime : raceT + (laps * L - r.s) / Math.max(25, r.v) })).sort((a, b) => a.t - b.t);
  const hp = rows.findIndex(x => x.r === human) + 1, reward = [700, 500, 360, 260, 190, 140, 110, 90][hp - 1] || 80;
  const coinR = human.coins * 10, tdR = human.takedowns * 60, comboR = human.combo * 100;
  // caja de recompensa
  const roll = Math.random(), epic = hp === 1 ? .15 : hp <= 3 ? .07 : .02, rare = hp === 1 ? .5 : hp <= 3 ? .3 : .12;
  const crate = roll < epic ? ['ÉPICA', 800, '#ffd23a'] : roll < epic + rare ? ['RARA', 300, '#c070ff'] : ['BÁSICA', 100, '#9ad8ff'];
  const dl = daily(); let dailyR = 0; if (!dl.done && dl.ok(human, hp)) { dailyR = dl.reward; SV.daily.done = true; }
  const total = reward + coinR + tdR + comboR + crate[1] + dailyR;
  SV.coins += total; SV.races++; if (hp === 1) SV.wins++;
  const id = T.def.id, best = SV.best[id] || (SV.best[id] = {}); let rec = '';
  if (human.bestLap < 1e8 && (!best.lap || human.bestLap < best.lap)) { best.lap = human.bestLap; rec += ' · ¡Récord de vuelta!'; }
  if (!best.race || human.finishTime < best.race) { best.race = human.finishTime; rec += ' · ¡Récord de carrera!'; }
  save();
  $('rTitle').textContent = hp === 1 ? '¡VICTORIA!' : `${hp}º LUGAR`; $('rTitle').style.color = hp === 1 ? '#ffd23a' : hp <= 3 ? '#ffffff' : '#ff8a9a';
  $('rTable').innerHTML = rows.map((x, i) => `<div class="rr${x.r === human ? ' me' : ''}"><b>${i + 1}</b><span style="color:${hex(x.r.def.under)}">${x.r.def.name}</span><em>${x.r === human ? 'TÚ' : x.r.def.cls}</em><i>${i === 0 ? fmt(x.t) : '+' + (x.t - rows[0].t).toFixed(2)}</i></div>`).join('');
  $('rRew').innerHTML = `Puesto <b>+${reward}</b> · Monedas ${human.coins}×10 <b>+${coinR}</b> · Derribos ${human.takedowns}×60 <b>+${tdR}</b>${human.combo ? ` · Combos <b>+${comboR}</b>` : ''}<br><span style="color:${crate[2]}">📦 Caja ${crate[0]} +${crate[1]}</span>${dailyR ? ' · <span class="ok">Desafío diario +' + dailyR + '</span>' : ''} · Total <b class="tot">🪙 +${total}</b>${rec}`;
  show('results');
}
function wire(id, fn) { $(id).addEventListener('click', e => { e.preventDefault(); initAudio(); fn(); }); }
wire('bRace', () => show('pick')); wire('bGarage', () => show('garage')); wire('bOpts', () => show('opts'));
wire('pGo', startRace); wire('pBack', () => show('title')); wire('gBack', () => { if (!owns(CARS[carIdx])) { carIdx = SV.car | 0; } show('title'); }); wire('oBack', () => show('title'));
for (const [id, w, d] of [['pBL', 'car', -1], ['pBR', 'car', 1], ['pTL', 'track', -1], ['pTR', 'track', 1], ['gBL', 'car', -1], ['gBR', 'car', 1], ['gPL', 'paint', -1], ['gPR', 'paint', 1]]) wire(id, () => lrAction(w, d));
for (let i = 0; i < 5; i++) wire('up' + i, () => buyUp(i));
wire('gBuy', buyCar);
for (const p of ['o', 'x']) { wire(p + 'Cam', () => lrAction('cam', 1)); wire(p + 'Q', () => lrAction('q', 1)); wire(p + 'Sfx', () => { SV.opt.sfx = !SV.opt.sfx; setSfx(SV.opt.sfx); save(); refreshScreen(); }); wire(p + 'Mus', () => { SV.opt.mus = !SV.opt.mus; setMusic(SV.opt.mus); save(); refreshScreen(); }); }
wire('oVib', () => { SV.opt.vib = !SV.opt.vib; save(); refreshScreen(); }); wire('oAuto', () => { SV.opt.auto = !SV.opt.auto; save(); refreshScreen(); }); wire('oWx', () => { SV.opt.wx = !SV.opt.wx; save(); setWeather(); refreshScreen(); });
wire('xGo', togglePause); wire('xRestart', startRace); wire('xMenu', toMenu);
wire('rAgain', startRace); wire('rNext', () => { trackIdx = (trackIdx + 1) % TRACKS.length; SV.track = trackIdx; save(); startRace(); }); wire('rMenu', toMenu);
document.addEventListener('visibilitychange', () => { if (document.hidden && (mode === 'race' || mode === 'count') && !screen) togglePause(); });

// ---------------- bucle principal ----------------
let last = performance.now(), acc = 0, perfA = 0, perfN = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000; if (raw < 1 / 64) return; last = now;
  const fdt = Math.min(.1, raw);
  pollPad(); readInput(fdt);
  if (curPad && pe(9) && (!screen || screen === 'pause')) togglePause(); else padMenu(fdt);
  if (!paused) { acc += fdt; let n = 0; while (acc >= STEP && n < 3) { update(STEP); acc -= STEP; n++; } if (n === 3) acc = 0; }
  sync(paused ? 0 : fdt); render();
  if (mode === 'race' && !paused && SV.opt.auto) { perfA += raw; if (++perfN >= 120) { const avg = perfA / perfN; perfA = perfN = 0; if (avg > 1 / 40 && QL > 0) { setQ(QL - 1); toast('Calidad ajustada: ' + QN[QL]); } } }
}
function start() {
  try {
    if (!owns(CARS[carIdx])) carIdx = 0;
    setupRace(trackIdx, carIdx, true);
    for (let i = 0; i < 90; i++) update(STEP);
    show('title'); $('ver').textContent = VERSION; $('boot').hidden = true;
    requestAnimationFrame(loop);
  } catch (e) { window.showErr && window.showErr(e); throw e; }
}
start();
if ('serviceWorker' in navigator && !window.Capacitor && location.protocol === 'https:') addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
window.__tl = { get racers() { return racers; }, get T() { return T; }, get mode() { return mode; }, get screen() { return screen; }, IN, update, sync, render, setupRace, startRace, show, renderer, scene, camera, setQ, get camMode() { return camMode; }, set camMode(v) { camMode = v; camInit = false; }, useItem, SV, GP, missiles, oils, save, refreshScreen, get carIdx() { return carIdx; }, set carIdx(v) { carIdx = v; } };
