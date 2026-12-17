// Turbo Legends · audio sintetizado (sin archivos): motor, derrape, armas y música synthwave.
export const AU = { ctx: null, on: true, music: true, sfxG: null, musG: null, master: null, eng: null, skid: null, scrape: null, tempo: 1, playing: false, nextT: 0, step: 0, timer: 0, intensity: .6 };

function noiseBuf(sec) { const c = AU.ctx, n = c.sampleRate * sec | 0, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; }
let NB = null;

export function initAudio() {
  if (AU.ctx) { if (AU.ctx.state !== 'running') wakeAudio(); return; }
  if (document.hidden) return;
  try {
    const c = AU.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
    AU.master = c.createGain(); AU.master.gain.value = .9; AU.master.connect(comp).connect(c.destination);
    AU.sfxG = c.createGain(); AU.sfxG.gain.value = AU.on ? 1 : 0; AU.sfxG.connect(AU.master);
    AU.musG = c.createGain(); AU.musG.gain.value = AU.music ? .42 : 0; AU.musG.connect(AU.master);
    NB = noiseBuf(2);
    // motor: dos osciladores con distorsión y filtro que sigue las revoluciones
    const o1 = c.createOscillator(), o2 = c.createOscillator(), o3 = c.createOscillator(); o1.type = 'sawtooth'; o2.type = 'square'; o3.type = 'sawtooth';
    const ws = c.createWaveShaper(); const cv = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = i / 256 - 1; cv[i] = Math.tanh(x * 2.5); } ws.curve = cv;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 3; const g = c.createGain(); g.gain.value = 0;
    const g2 = c.createGain(); g2.gain.value = .5; o2.connect(g2); o1.connect(ws); g2.connect(ws); o3.connect(ws); ws.connect(lp).connect(g).connect(AU.sfxG);
    o1.start(); o2.start(); o3.start(); AU.eng = { o1, o2, o3, lp, g };
    const loopNoise = (type, f, q) => { const s = c.createBufferSource(); s.buffer = NB; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const gg = c.createGain(); gg.gain.value = 0; s.connect(fl).connect(gg).connect(AU.sfxG); s.start(); return gg; };
    c.onstatechange = () => { if (document.hidden && c.state === 'running') sleepAudio(); };
    AU.skid = loopNoise('bandpass', 2200, 2.5); AU.scrape = loopNoise('highpass', 3500, 1); AU.wind = loopNoise('lowpass', 500, .7);
  } catch (e) { AU.ctx = null; }
}
export function setSfx(on) { AU.on = on; if (AU.sfxG) AU.sfxG.gain.setTargetAtTime(on ? 1 : 0, AU.ctx.currentTime, .05); }
export function setMusic(on) { AU.music = on; if (AU.musG) AU.musG.gain.setTargetAtTime(on ? .42 : 0, AU.ctx.currentTime, .1); }

// v: velocidad m/s, thr: acelerador 0..1, boost, drift, scrape, active
export function engineUpdate(v, thr, boost, drift, scrape, active, tone = 1) {
  if (!AU.eng) return; const c = AU.ctx, t = c.currentTime, e = AU.eng;
  const gear = Math.min(5, Math.floor(v / 13)), r = (v - gear * 13) / 13, rpm = .22 + r * .78;
  const f = (36 + rpm * 74 + gear * 7 + (boost ? 18 : 0)) * tone;
  e.o1.frequency.setTargetAtTime(f, t, .03); e.o2.frequency.setTargetAtTime(f * .5, t, .03); e.o3.frequency.setTargetAtTime(f * 1.007, t, .03);
  e.lp.frequency.setTargetAtTime(400 + rpm * 1400 * (.5 + thr * .5) + (boost ? 900 : 0), t, .05);
  e.g.gain.setTargetAtTime(active ? .07 + thr * .07 + (boost ? .04 : 0) : 0, t, .08);
  AU.skid.gain.setTargetAtTime(active && drift ? .09 : 0, t, .05);
  AU.scrape.gain.setTargetAtTime(active && scrape ? .1 : 0, t, .03);
  AU.wind.gain.setTargetAtTime(active ? Math.min(.12, v / 600) : 0, t, .2);
}

function osc(type, f0, f1, dur, vol, delay = 0, dest) { const c = AU.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0005, t + dur); o.connect(g).connect(dest || AU.sfxG); o.start(t); o.stop(t + dur + .05); }
function nz(dur, type, f0, f1, vol, delay = 0, q = 1, dest) { const c = AU.ctx, t = c.currentTime + delay, s = c.createBufferSource(); s.buffer = NB; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); fl.Q.value = q; const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0005, t + dur); s.connect(fl).connect(g).connect(dest || AU.sfxG); s.start(t, Math.random()); s.stop(t + dur + .05); }

export function sfx(k, v = 1) {
  if (!AU.ctx) return;
  try {
    switch (k) {
      case 'count': return osc('square', 440, 440, .22, .12);
      case 'go': osc('square', 880, 880, .5, .14); return osc('square', 1320, 1320, .5, .06);
      case 'coin': osc('square', 1320, 1320, .06, .05); return osc('square', 1760, 1760, .12, .05, .05);
      case 'item': [660, 880, 1100, 1320].forEach((f, i) => osc('triangle', f, f, .1, .07, i * .04)); return;
      case 'boost': nz(.7, 'bandpass', 400, 2400, .3, 0, 1.2); return osc('sawtooth', 120, 260, .6, .06);
      case 'driftlvl': return osc('triangle', 700 + v * 300, 900 + v * 300, .12, .07);
      case 'missile': nz(.6, 'bandpass', 2400, 500, .3, 0, 2); return osc('sawtooth', 600, 180, .5, .06);
      case 'mine': return osc('square', 300, 200, .15, .08);
      case 'boom': nz(1.1, 'lowpass', 1600, 60, .9 * v); return osc('sine', 120, 30, .9, .4 * v);
      case 'emp': osc('sawtooth', 1800, 80, .7, .12); return nz(.6, 'highpass', 6000, 1500, .25);
      case 'shield': [523, 659, 784].forEach(f => osc('sine', f, f, .6, .06)); return;
      case 'shieldhit': return osc('triangle', 1600, 400, .3, .1);
      case 'bash': nz(.18, 'lowpass', 900, 150, .7); return osc('square', 220, 90, .18, .1);
      case 'hurt': nz(.3, 'bandpass', 1400, 400, .5, 0, 3); return osc('sawtooth', 200, 70, .3, .1);
      case 'land': return nz(.18, 'lowpass', 600, 100, .5);
      case 'trick': return osc('triangle', 500, 1600, .35, .08);
      case 'lap': [880, 1175].forEach((f, i) => osc('square', f, f, .18, .07, i * .12)); return;
      case 'final': [988, 784, 988, 1319].forEach((f, i) => osc('square', f, f, .16, .08, i * .14)); return;
      case 'finish': [523, 659, 784, 1047, 1319].forEach((f, i) => osc('square', f, f, .3, .08, i * .11)); return;
      case 'magnet': return osc('sine', 300, 900, .4, .07);
      case 'click': return osc('square', 900, 900, .03, .04);
      case 'fall': return osc('sawtooth', 500, 60, 1, .1);
    }
  } catch (e) {}
}

// ---------- música synthwave por pasos (secuenciador con planificación anticipada) ----------
const PROG = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function note(type, m, t, dur, vol, cutoff) { const c = AU.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = mtof(m); let n = o; if (cutoff) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 6; o.connect(f); n = f; } n.connect(g); g.connect(AU.musG); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0005, t + dur); o.start(t); o.stop(t + dur + .05); }
function drum(k, t) { const c = AU.ctx; if (k === 'k') { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + .18); g.gain.setValueAtTime(.9, t); g.gain.exponentialRampToValueAtTime(.001, t + .25); o.connect(g).connect(AU.musG); o.start(t); o.stop(t + .3); return; }
  const s = c.createBufferSource(); s.buffer = NB; const f = c.createBiquadFilter(); f.type = k === 'h' ? 'highpass' : 'bandpass'; f.frequency.value = k === 'h' ? 8000 : 1800; const g = c.createGain(); const d = k === 'h' ? .04 : .16; g.gain.setValueAtTime(k === 'h' ? .18 : .5, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(f).connect(g).connect(AU.musG); s.start(t, Math.random()); s.stop(t + d + .02); }
function schedule() {
  const c = AU.ctx; if (!c || !AU.playing) return;
  if (document.hidden) return sleepAudio();
  const spb = 60 / (122 * AU.tempo) / 4; // semicorchea
  while (AU.nextT < c.currentTime + .15) {
    const st = AU.step % 64, bar = Math.floor(st / 16), ch = PROG[bar], t = AU.nextT, b16 = st % 16;
    if (b16 % 4 === 0) drum('k', t); if (b16 % 8 === 4) drum('s', t); if (b16 % 2 === 1 || AU.intensity > .7) drum('h', t);
    if (b16 % 2 === 0) note('sawtooth', ch[0] - 24 + (b16 % 4 === 2 ? 12 : 0), t, spb * 1.8, .16, 500 + AU.intensity * 500);
    if (AU.intensity > .3) note('square', ch[(b16) % 3] + 12 + (b16 >= 8 ? 12 : 0), t, spb * .9, .035, 2600);
    if (b16 === 0) ch.forEach(m => note('sawtooth', m, t, spb * 15, .025, 1400));
    AU.nextT += spb; AU.step++;
  }
}
export function musicStart(intensity = .6) { if (!AU.ctx) return; AU.intensity = intensity; if (AU.playing) return; AU.playing = true; AU.nextT = AU.ctx.currentTime + .05; AU.step = 0; clearInterval(AU.timer); AU.timer = setInterval(schedule, 30); }
export function musicStop() { AU.playing = false; clearInterval(AU.timer); }
export function musicTempo(t, intensity) { AU.tempo = t; if (intensity != null) AU.intensity = intensity; }

// ---------- ciclo de vida: callar todo al salir de la app ----------
// iOS deja el AudioContext vivo en segundo plano y lo reactiva cuando otra app usa el audio
// (por ejemplo una app con voz). Al ocultarse: silencio, secuenciador detenido y contexto suspendido.
let wasPlaying = false;
function sleepAudio() {
  if (!AU.ctx) return;
  try { AU.master.gain.cancelScheduledValues(0); AU.master.gain.setValueAtTime(0, AU.ctx.currentTime); } catch (e) {}
  if (AU.playing) wasPlaying = true;
  AU.playing = false; clearInterval(AU.timer);
  if (AU.ctx.state !== 'closed') AU.ctx.suspend().catch(() => {});
}
export function wakeAudio() {
  if (!AU.ctx || document.hidden) return;
  AU.ctx.resume().then(() => {
    if (document.hidden) return sleepAudio();
    try { AU.master.gain.cancelScheduledValues(0); AU.master.gain.setTargetAtTime(.9, AU.ctx.currentTime, .15); } catch (e) {}
    if (wasPlaying && !AU.playing) { wasPlaying = false; AU.playing = true; AU.nextT = AU.ctx.currentTime + .05; clearInterval(AU.timer); AU.timer = setInterval(schedule, 30); }
  }).catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (document.hidden) sleepAudio(); else wakeAudio(); });
addEventListener('pagehide', sleepAudio);
addEventListener('freeze', sleepAudio);
