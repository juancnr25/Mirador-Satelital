// Empleos JC: ofertas filtradas por perfil, seguimiento de postulaciones y ruta profesional.
import { App } from '@capacitor/app';
import { api, clave, ultimaVersionApk } from './api.js';
import { kv, estadosLocal } from './store.js';
import { analizar, brecha, carta, cvAdaptado, entrevista, iaLocal, hayIA } from './ia.js';
import { iniciarRuta, sincronizarRuta, pintarRuta, clicRuta, alPlan, brechaLocal, brechaHTML, resumenExpediente, dato, ponerDato, porRepasar, preguntasNuevas, verSub } from './ruta.js';
import { $, $$, esc, ico, manometro, nivel, veredicto, partes, fechaLarga, plazo, hace, cargo, sitio } from './ui.js';
import { ETAPAS, nombreEtapa, cierreDe, diasCierre, filtrar } from './ofertas.js';
import { abrirAgregar, esPropiaSinEnlace } from './agregar.js';
import { NATIVO, recOn, programar, activarRecordatorios, alTocar, alCompartir } from './recordatorios.js';
import { hoyLima, sumarDias, aFecha } from '../scanner/puntaje.mjs';
import { VAPID_PUBLICA, MODELOS_GROQ, MODELOS_GEMINI, VERSION_WEB } from './config.js';

const S = {
  ofertas: [], estados: new Map(), vistas: new Set(), config: {}, tab: 'hoy', sub: 'buscador', corridas: [], meta: {},
  filtro: { q: '', sector: '', zona: '', pronto: false, orden: 'calce' }, online: navigator.onLine, sincronizado: null, abierta: null,
};
const TITULOS = { hoy: 'Empleos JC', ofertas: 'Ofertas', post: 'Postulaciones', ruta: 'Ruta', ajustes: 'Ajustes' };
const NAV = [['hoy', 'Hoy', 'hoy'], ['ofertas', 'Ofertas', 'ofertas'], ['post', 'Postulaciones', 'post'], ['ruta', 'Ruta', 'ruta'], ['ajustes', 'Ajustes', 'ajustes']];
const SECTOR = { estado: 'Estado', privado: 'Privado', empresa: 'Empresa' };
const BOLSAS = [
  ['Bumeran', 'HSE en todo el Perú', 'https://www.bumeran.com.pe/empleos-busqueda-hse.html'],
  ['Computrabajo', 'HSE en Loreto', 'https://pe.computrabajo.com/trabajo-de-hse-en-loreto'],
  ['Computrabajo', 'Supervisor HSE en todo el Perú', 'https://pe.computrabajo.com/trabajo-de-supervisor-hse'],
  ['LinkedIn', 'HSE en hidrocarburos', 'https://www.linkedin.com/jobs/search/?keywords=HSE%20hidrocarburos&location=Per%C3%BA'],
  ['Indeed', 'Supervisor HSE', 'https://pe.indeed.com/jobs?q=supervisor+hse&l=Per%C3%BA'],
];

// ---------- utilidades ----------
const vibrarOn = () => localStorage.getItem('vib') !== '0';
const vibrar = (ms = 8) => { if (vibrarOn() && navigator.vibrate) navigator.vibrate(ms); };
document.addEventListener('pointerdown', (e) => { if (e.target.closest('button,.chip,.of-a,.card,select,label.sw,summary')) vibrar(); }, { passive: true });
document.addEventListener('input', (e) => { if (e.target.matches('input:not([type=range]):not([type=checkbox]),textarea')) vibrar(5); }, { passive: true });

function toast(msg, ms = 2800, accion = null) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${accion ? `<button>${esc(accion[0])}</button>` : ''}`;
  if (accion) $('button', t).onclick = () => { t.classList.remove('on'); accion[1](); };
  t.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), accion ? Math.max(ms, 5500) : ms);
}
function abrirExterno(url) { if (NATIVO) location.href = url; else window.open(url, '_blank', 'noopener'); }
async function copiar(t, ok = 'Copiado') {
  try { await navigator.clipboard.writeText(t); toast(ok); } catch {
    const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); const si = document.execCommand('copy'); a.remove(); toast(si ? ok : 'No se pudo copiar');
  }
}
async function compartir(titulo, text, url) {
  if (navigator.share) { try { await navigator.share({ title: titulo, text, ...(url ? { url } : {}) }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  copiar([text, url].filter(Boolean).join('\n'));
}
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const estadoDe = (id) => S.estados.get(id)?.estado || 'nueva';
const seg = (id) => dato(`s:${id}`) || {};
// Etapa real: "guardada" y "postulé" vienen de la primera versión; el detalle fino vive en el seguimiento.
const etapaDe = (id) => { const e = estadoDe(id); if (e === 'guardada') return 'por'; if (e === 'postule') { const s = seg(id).etapa; return s && s !== 'por' ? s : 'enviada'; } return ''; };
const oferta = (id) => S.ofertas.find((o) => o.id === id);
const nuevas = () => filtrar(S.ofertas, {}, { estado: estadoDe, cfg: S.config });
const enSeguimiento = () => S.ofertas.filter((o) => etapaDe(o.id));

// ---------- datos ----------
async function cargarCache() {
  const [of, cfg, vis, corr, meta] = await Promise.all(['ofertas', 'config', 'vistas', 'corridas', 'meta'].map((k) => kv.get(k)));
  if (of) S.ofertas = of;
  if (cfg) S.config = cfg;
  if (vis) S.vistas = new Set(vis);
  if (corr) S.corridas = corr;
  if (meta) S.meta = meta;
  for (const e of await estadosLocal.todos()) S.estados.set(e.oferta_id, e);
  S.sincronizado = await kv.get('sync');
}

async function sincronizar(manual = false) {
  if (sincronizar.va) return;
  sincronizar.va = true;
  $('#sync').classList.add('girando');
  const antes = new Set(S.ofertas.map((o) => o.id));
  try {
    const [ofertas, cfg, corridas, meta] = await Promise.all([api.ofertas(), api.config().catch(() => null), api.corridas().catch(() => null), api.meta().catch(() => null)]);
    S.ofertas = ofertas;
    await kv.set('ofertas', ofertas);
    if (cfg?.data && Object.keys(cfg.data).length) { S.config = cfg.data; await kv.set('config', S.config); }
    if (corridas) { S.corridas = corridas; await kv.set('corridas', corridas); }
    if (meta?.length) { S.meta = Object.fromEntries(meta.map((x) => [x.clave, true])); await kv.set('meta', S.meta); }
    if (clave.get()) {
      try {
        const remotos = await api.estados();
        for (const r of remotos) {
          const l = S.estados.get(r.oferta_id);
          if (!l || new Date(r.actualizado) >= new Date(l.actualizado)) { S.estados.set(r.oferta_id, r); await estadosLocal.guardar(r); }
        }
        // Sube los cambios hechos sin conexión o antes de poner la clave.
        const remIds = new Map(remotos.map((r) => [r.oferta_id, r.actualizado]));
        for (const l of S.estados.values()) {
          const ra = remIds.get(l.oferta_id);
          if (!ra || new Date(l.actualizado) > new Date(ra)) await api.guardarEstado(l).catch(() => {});
        }
      } catch { /* clave inválida: los estados quedan en el equipo */ }
      await sincronizarRuta().catch(() => {});
    }
    S.sincronizado = new Date().toISOString();
    await kv.set('sync', S.sincronizado);
    recordar();
    if (manual) {
      const n = nuevas().filter((o) => !antes.has(o.id)).length;
      toast(n ? `Llegaron ${plural(n, 'oferta nueva', 'ofertas nuevas')}` : 'Todo al día');
    }
  } catch (e) {
    toast(navigator.onLine ? `No se pudo actualizar: ${e.name === 'TimeoutError' ? 'la conexión está muy lenta' : e.message.slice(0, 70)}` : 'Sin conexión. Ves la última copia guardada');
  } finally {
    sincronizar.va = false;
    $('#sync').classList.remove('girando');
    if (!escribiendo()) pintar();
  }
}
// No repintar Ajustes o Ruta mientras se escribe: se perdería el texto.
const escribiendo = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') && Boolean(document.activeElement.closest('#v-ajustes,#vista-ruta'));

const recordar = () => programar(enSeguimiento().map((o) => ({ id: o.id, titulo: o.titulo, cierre: cierreDe(o), etapa: etapaDe(o.id), proximo: seg(o.id).proximo })));

async function guardarEstado(id, estado, nota) {
  const prev = S.estados.get(id);
  const e = { oferta_id: id, estado, nota: nota !== undefined ? nota : prev?.nota ?? null, actualizado: new Date().toISOString() };
  S.estados.set(id, e);
  await estadosLocal.guardar(e);
  if (clave.get()) api.guardarEstado(e).catch(() => {});
  recordar();
}
async function ponerEtapa(id, etapa) {
  const s = seg(id);
  const fechas = { ...s.fechas };
  // Al retroceder se borran las fechas de las etapas que dejaron de ser ciertas.
  const orden = ETAPAS.map((x) => x[0]);
  for (const k of orden) if (orden.indexOf(k) > orden.indexOf(etapa)) delete fechas[k];
  fechas[etapa] ||= hoyLima();
  await ponerDato(`s:${id}`, { ...s, etapa, fechas });
  await guardarEstado(id, etapa === 'por' ? 'guardada' : 'postule');
}
function cambiar(id, estado, aviso) {
  const prev = { e: estadoDe(id), s: dato(`s:${id}`) };
  const hacer = estado === 'guardada' ? ponerEtapa(id, 'por') : estado === 'postule' ? ponerEtapa(id, 'enviada') : guardarEstado(id, estado);
  return hacer.then(() => {
    pintar();
    toast(aviso, 5500, ['Deshacer', async () => { if (prev.s) await ponerDato(`s:${id}`, prev.s); await guardarEstado(id, prev.e); pintar(); }]);
    if (estado === 'guardada') sugerirRecordatorio();
  });
}
function sugerirRecordatorio() {
  if (!NATIVO || recOn() || localStorage.getItem('rec_pregunta')) return;
  localStorage.setItem('rec_pregunta', '1');
  setTimeout(() => toast('¿Te recuerdo antes de que cierren las que guardas?', 9000, ['Sí', async () => { const ok = await activarRecordatorios(true).catch(() => false); recordar(); toast(ok ? 'Te avisaré un día antes y el mismo día' : 'El teléfono no dio permiso para notificar'); }]), 5800);
}
function marcarVista(id) { if (!S.vistas.has(id)) { S.vistas.add(id); kv.set('vistas', [...S.vistas].slice(-900)); } }

// ---------- filas ----------
function datosFila(o, { conEtapa = false } = {}) {
  const d = diasCierre(o);
  const s = seg(o.id);
  const p = conEtapa && s.proximo?.fecha ? `<span class="prox">${ico('calendario')}${esc(s.proximo.texto || 'Próximo paso')}, ${fechaLarga(s.proximo.fecha)}</span>` : '';
  return `<div class="dat">${p}${o.lugar ? `<span>${ico('lugar')}${esc(sitio(o.lugar))}</span>` : ''}${d !== null && !(conEtapa && etapaDe(o.id) !== 'por') ? `<span class="${d <= 3 ? 'urge' : 'plazo'}">${ico('reloj')}${plazo(d)}</span>` : ''}${o.sueldo && /\d/.test(o.sueldo) ? `<span class="mono">${esc(o.sueldo)}</span>` : ''}</div>`;
}
function fila(o, op = {}) {
  const est = estadoDe(o.id);
  const sin = est === 'nueva' && !S.vistas.has(o.id);
  return `<div class="desl" data-id="${o.id}"><div class="tras"><span>${ico('marca')}Guardar</span><span>Descartar${ico('papel')}</span></div>
    <article class="of${sin ? ' sin' : ''}"><a class="of-a" draggable="false" href="#o=${o.id}">${manometro(o.puntaje)}<div><h3>${esc(cargo(o.titulo))}</h3><p class="ent">${esc([o.entidad || o.fuente, o.sector === 'estado' ? 'Estado' : ''].filter(Boolean).join(', '))}</p>${datosFila(o, op)}</div></a>
    <button class="of-g" data-g="${o.id}" aria-pressed="${est === 'guardada' || est === 'postule'}" aria-label="${est === 'guardada' ? 'Quitar de guardadas' : est === 'postule' ? 'Ya postulaste' : 'Guardar'}">${ico(est === 'postule' ? 'ok' : est === 'guardada' ? 'marcaLlena' : 'marca')}</button></article></div>`;
}

// ---------- hoy ----------
const ult = () => S.corridas[0];
function pintarHoy() {
  const hoy = hoyLima();
  const n = nuevas();
  const buenas = n.filter((o) => o.puntaje >= 50);
  const sinVer = buenas.filter((o) => !S.vistas.has(o.id));
  const guard = enSeguimiento();
  const conCierre = [...buenas, ...guard.filter((o) => etapaDe(o.id) === 'por')].map((o) => ({ o, d: diasCierre(o) })).filter((x) => x.d !== null && x.d >= 0).sort((a, b) => a.d - b.d);
  const activas = guard.filter((o) => !['por', 'cerrada'].includes(etapaDe(o.id)));
  const u = ult();

  let titular, bajada;
  if (!S.ofertas.length && !S.sincronizado) { titular = 'Preparando tu lista'; bajada = 'Estoy trayendo las ofertas guardadas.'; }
  else if (sinVer.length) { titular = `${plural(sinVer.length, 'oferta nueva calza', 'ofertas nuevas calzan')} contigo`; bajada = conCierre.length ? `La que cierra antes es ${esc(cargo(conCierre[0].o.titulo))}: ${conCierre[0].d === 0 ? 'hoy' : conCierre[0].d === 1 ? 'mañana' : `en ${conCierre[0].d} días`}.` : 'Ninguna indica fecha de cierre, así que conviene postular pronto.'; }
  else if (buenas.length) { titular = 'Ya viste todo lo nuevo'; bajada = `Quedan ${plural(buenas.length, 'oferta', 'ofertas')} con buen calce por decidir.`; }
  else { titular = 'Hoy no hay ofertas para ti'; bajada = u ? `El buscador leyó ${u.resumen.leidas} avisos ${hace(u.inicio)} y ninguno nuevo calza. Revisa a mano las bolsas de abajo: ahí no puede entrar.` : 'El buscador todavía no ha corrido.'; }

  const dias = Array.from({ length: 14 }, (_, i) => { const f = sumarDias(hoy, i); return { f, i, l: conCierre.filter((x) => x.d === i) }; });
  const hayDias = dias.some((d) => d.l.length);
  const mejor = buenas[0];
  const sig = buenas.filter((o) => o !== mejor).slice(0, 4);
  const rep = porRepasar();

  $('#v-hoy').innerHTML = `<h2 class="titular">${titular}</h2><p class="bajada">${bajada}</p>
    ${hayDias ? `<div class="dias" role="group" aria-label="Cierres de los próximos 14 días">${dias.map((d) => { const p = partes(d.f); return `<button ${d.l.length ? `data-dia="${d.f}" class="con${d.i <= 2 ? ' ya' : ''}" style="--h:${Math.min(30, 8 + d.l.length * 6)}px" aria-label="${fechaLarga(d.f)}: ${plural(d.l.length, 'cierre', 'cierres')}"` : 'disabled'}><b>${p.n}</b>${p.dia[0]}</button>`; }).join('')}</div><p>Días en que cierran tus ofertas. Toca uno para verlas.</p>` : ''}
    ${mejor ? `<article class="mejor" data-id="${mejor.id}"><div class="fila-m"><div><h3>${esc(cargo(mejor.titulo))}</h3><p class="ent">${esc(mejor.entidad || mejor.fuente)}</p>${datosFila(mejor)}</div>${manometro(mejor.puntaje, true)}</div>
      ${mejor.motivo ? `<p class="mot">${esc(mejor.motivo)}</p>` : ''}<div class="acc"><button class="btn main" data-ver="${mejor.id}">Ver oferta</button><button class="btn" data-g="${mejor.id}">${ico('marca')}Guardar</button></div></article>` : ''}
    ${sig.length ? `<section class="sec"><h2>También calzan</h2>${sig.map((o) => fila(o)).join('')}</section>` : ''}
    ${n.length ? `<button class="enlace" data-ir="ofertas">Ver las ${n.length} ofertas${ico('der')}</button>` : ''}
    ${guard.length ? `<section class="sec"><h2>En marcha</h2>${[...activas, ...guard.filter((o) => etapaDe(o.id) === 'por' && (diasCierre(o) ?? 1) >= 0)].sort((a, b) => (seg(a.id).proximo?.fecha || '9').localeCompare(seg(b.id).proximo?.fecha || '9')).slice(0, 3).map((o) => fila(o, { conEtapa: true })).join('') || '<p class="peq">No tienes postulaciones abiertas.</p>'}<button class="enlace" data-ir="post">Ver mis postulaciones${ico('der')}</button></section>` : ''}
    <section class="sec"><h2>Revisa a mano</h2><p class="peq">Estas bolsas no dejan entrar al buscador. Si ves algo bueno, toca + y pega el aviso.</p>${bolsas()}</section>
    <section class="sec"><h2>Prepárate para el examen</h2><p class="bajada">${rep ? `Tienes ${plural(rep, 'pregunta', 'preguntas')} de SST para repasar hoy.` : preguntasNuevas() ? `Te faltan ${preguntasNuevas()} preguntas de SST por ver.` : 'Terminaste el repaso de hoy.'}</p><button class="enlace" data-estudiar>Abrir el banco de preguntas${ico('der')}</button></section>`;
}
function bolsas() {
  const ab = JSON.parse(localStorage.getItem('bolsas') || '{}');
  return BOLSAS.map(([n, d, u], i) => `<button class="fuera" data-bolsa="${i}"><span>${n}<small>${d}${ab[u] ? `. La abriste ${hace(ab[u])}` : ''}</small></span>${ico('fuera')}</button>`).join('');
}

// ---------- ofertas ----------
function pintarFiltros() {
  const f = S.filtro;
  const c = (k, v, t) => `<button class="chip${(k === 'pronto' ? f.pronto : f[k] === v) ? ' on' : ''}" data-f="${k}" data-v="${v}" aria-pressed="${k === 'pronto' ? f.pronto : f[k] === v}">${t}</button>`;
  $('#filtros').innerHTML = c('pronto', '1', 'Cierran pronto') + c('zona', 'selva', 'Selva') + c('zona', 'lima', 'Lima') + c('zona', 'remoto', 'Remoto') + c('sector', 'estado', 'Estado') + c('sector', 'privado', 'Privado') + c('sector', 'empresa', 'Empresas');
}
function pintarLista() {
  const l = filtrar(S.ofertas, S.filtro, { estado: estadoDe, cfg: S.config });
  const desc = filtrar(S.ofertas, S.filtro, { estado: estadoDe, cfg: S.config, ver: 'descartada' });
  const f = S.filtro;
  const conFiltro = f.q || f.sector || f.zona || f.pronto;
  $('#cuenta').textContent = plural(l.length, 'oferta', 'ofertas');
  $('#orden').value = f.orden;
  const por = { alto: [], medio: [], bajo: [] };
  for (const o of l) por[nivel(o.puntaje)].push(o);
  const filas = (x) => x.map((o) => fila(o)).join('');
  let h = '';
  if (!l.length) {
    h = conFiltro ? '<div class="vacio"><b>Nada con estos filtros</b><p>Quita alguno para ver más ofertas.</p><div class="acc"><button class="btn" data-limpiar>Quitar filtros</button></div></div>'
      : `<div class="vacio"><b>Tu lista está vacía</b><p>${ult() ? `El buscador revisó ${ult().resumen.leidas} avisos ${hace(ult().inicio)}. Cuando uno calce, aparece aquí.` : 'Cuando el buscador encuentre algo para ti, aparece aquí.'}</p><p>Si viste un aviso en otro lado, agrégalo y te digo cuánto calza.</p><div class="acc"><button class="btn main" data-agregar>${ico('mas')}Agregar oferta</button></div></div>`;
  } else if (f.orden !== 'calce') h = `<div class="gr">${filas(l)}</div>`;
  else {
    if (por.alto.length) h += `<section class="gr n-alto"><h2>Calzan bien contigo <small>70 o más</small></h2>${filas(por.alto)}</section>`;
    if (por.medio.length) h += `<section class="gr n-medio"><h2>Vale la pena mirarlas <small>50 a 69</small></h2>${filas(por.medio)}</section>`;
    if (por.bajo.length) h += `<details class="gr" ${!por.alto.length && !por.medio.length ? 'open' : ''}><summary>Calzan poco (${por.bajo.length})${ico('abajo')}</summary>${filas(por.bajo)}</details>`;
  }
  if (desc.length) h += `<details class="gr"><summary>Descartadas (${desc.length})${ico('abajo')}</summary>${filas(desc)}</details>`;
  const abiertos = $$('#lista details[open]>summary').map((x) => x.textContent.replace(/\d+/g, ''));
  $('#lista').innerHTML = h;
  $$('#lista details').forEach((d) => { if (abiertos.includes($('summary', d).textContent.replace(/\d+/g, ''))) d.open = true; });
}

// ---------- postulaciones ----------
function pintarPost() {
  const l = enSeguimiento();
  const por = Object.fromEntries(ETAPAS.map((e) => [e[0], []]));
  for (const o of l) por[etapaDe(o.id)].push(o);
  const env = l.filter((o) => etapaDe(o.id) !== 'por');
  const resp = env.filter((o) => seg(o.id).fechas && ['evaluacion', 'entrevista', 'propuesta'].some((k) => seg(o.id).fechas[k]));
  for (const k in por) por[k].sort((a, b) => (seg(a.id).proximo?.fecha || cierreDe(a) || '9').localeCompare(seg(b.id).proximo?.fecha || cierreDe(b) || '9'));
  $('#v-post').innerHTML = l.length ? `
    ${env.length ? `<div class="kpis k3"><div><b>${env.length}</b><span>enviadas</span></div><div><b>${resp.length}</b><span>con respuesta</span></div><div><b>${por.entrevista.length + por.propuesta.length}</b><span>en la recta final</span></div></div>` : ''}
    ${['entrevista', 'propuesta', 'evaluacion', 'por', 'enviada'].filter((k) => por[k].length).map((k) => `<section class="gr"><h2>${nombreEtapa(k)} <small>${por[k].length}</small></h2>${por[k].map((o) => fila(o, { conEtapa: true })).join('')}</section>`).join('')}
    ${por.cerrada.length ? `<details class="gr"><summary>${nombreEtapa('cerrada')} (${por.cerrada.length})${ico('abajo')}</summary>${por.cerrada.map((o) => fila(o, { conEtapa: true })).join('')}</details>` : ''}`
    : `<div class="vacio"><b>Aún no sigues ninguna oferta</b><p>Guarda una con el marcador o deslizando la fila a la derecha. Cuando postules, aquí ves en qué etapa va y qué toca hacer.</p><div class="acc"><button class="btn main" data-ir="ofertas">Ver ofertas</button></div></div>`;
}

// ---------- pintar ----------
function pintarSub() {
  const u = ult();
  $('#sub').textContent = `${u ? `Buscó ${hace(u.inicio)}` : 'Sin búsquedas todavía'}${S.online ? '' : ', sin conexión'}`;
}
function pintar() {
  $('#tit').textContent = TITULOS[S.tab];
  $$('nav.tabs button').forEach((b) => { const on = b.dataset.tab === S.tab; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  for (const [k, id] of [['hoy', '#v-hoy'], ['ofertas', '#v-ofertas'], ['post', '#v-post'], ['ruta', '#vista-ruta'], ['ajustes', '#v-ajustes']]) $(id).hidden = S.tab !== k;
  $('#agregar').hidden = S.tab === 'ruta' || S.tab === 'ajustes';
  $('#aviso-clave').hidden = Boolean(clave.get()) || S.tab === 'ajustes';
  pintarSub();
  const bn = $('[data-tab=ofertas] i'); if (bn) bn.textContent = nuevas().filter((o) => o.puntaje >= 50 && !S.vistas.has(o.id)).length || '';
  const br = $('[data-tab=ruta] i'); if (br) br.textContent = porRepasar() || '';
  if (S.tab === 'hoy') pintarHoy();
  if (S.tab === 'ofertas') { pintarFiltros(); pintarLista(); }
  if (S.tab === 'post') pintarPost();
  if (S.tab === 'ruta') pintarRuta();
  if (S.tab === 'ajustes') pintarAjustes();
}
function ir(tab) { $('#toast').classList.remove('on'); S.tab = tab; window.scrollTo(0, 0); pintar(); }

// ---------- hoja ----------
function abrirHoja(html, acciones = '') {
  const h = $('#hoja');
  const ya = h.classList.contains('on');
  h.onclick = null;
  h.innerHTML = `<div class="hj"><div class="barra-h"><button class="redondo cerrar" aria-label="Cerrar">${ico('x')}</button><span></span>${acciones}</div>${html}</div>`;
  h.classList.add('on');
  document.body.classList.add('fija');
  // En el APK el botón atrás se maneja aparte: Android descarta entradas del historial creadas sin un toque (al abrir desde una notificación).
  if (!ya && !NATIVO) history.pushState({ hoja: 1 }, '');
  h.onclick = (e) => { if (e.target === h || e.target.closest('.cerrar')) cerrarHoja(); };
  return h;
}
function ocultarHoja() { $('#hoja').classList.remove('on'); $('#hoja').innerHTML = ''; document.body.classList.remove('fija'); S.abierta = null; }
function cerrarHoja() {
  if (!$('#hoja').classList.contains('on')) return;
  ocultarHoja();
  if (history.state?.hoja) history.back();
}
window.addEventListener('popstate', () => { if (!history.state?.hoja && $('#hoja').classList.contains('on')) ocultarHoja(); });
if (NATIVO) App.addListener('backButton', () => { if ($('#hoja').classList.contains('on')) cerrarHoja(); else if (S.tab !== 'hoy') ir('hoy'); else App.minimizeApp(); });
const agregar = (t = '') => abrirAgregar({ abrirHoja, cerrarHoja, toast, config: () => S.config, abrir: abrirDetalle, alGuardar: async (o) => { if (!oferta(o.id)) S.ofertas.unshift(o); await kv.set('ofertas', S.ofertas); await ponerEtapa(o.id, 'por'); marcarVista(o.id); pintar(); toast(`Agregada con calce ${o.puntaje}`); setTimeout(() => abrirDetalle(o.id), 300); } }, t);

function abrirDia(f) {
  const l = [...nuevas().filter((o) => o.puntaje >= 50), ...enSeguimiento().filter((o) => etapaDe(o.id) === 'por')].filter((o) => cierreDe(o) === f);
  if (l.length === 1) return abrirDetalle(l[0].id);
  const h = abrirHoja(`<h2>Cierran el ${fechaLarga(f)}</h2><div class="gr">${l.map((o) => fila(o)).join('')}</div>`);
  h.onclick = (e) => {
    if (e.target === h || e.target.closest('.cerrar')) return cerrarHoja();
    const c = e.target.closest('.desl'); if (c) { e.preventDefault(); abrirDetalle(c.dataset.id); }
  };
}

// ---------- detalle ----------
const HERR = [['brecha', 'Mi brecha', 'brecha'], ['analisis', 'Analizar', 'lupa'], ['carta', 'Carta', 'carta'], ['cv', 'Adaptar mi CV', 'cv'], ['entrevista', 'Preparar entrevista', 'charla']];
async function traerDetalle(o) {
  const g = await kv.get(`det:${o.id}`);
  if (g) return g;
  const t = await api.detalle(o.id).catch(() => '');
  if (t) await kv.set(`det:${o.id}`, t);
  return t;
}

async function abrirDetalle(id, prev = null) {
  const o = oferta(id);
  if (!o) return toast('Esa oferta ya no está en tu lista');
  const era = !S.vistas.has(id);
  marcarVista(id);
  const guardado = (await kv.get(`ia:${id}`)) || {};
  const et = etapaDe(id);
  const d = diasCierre(o);
  const c = cierreDe(o);
  const s = seg(id);
  const nota = S.estados.get(id)?.nota || '';
  const pub = aFecha(o.publicado);
  const est = estadoDe(id);
  const sinEnlace = esPropiaSinEnlace(o);
  const orden = ETAPAS.map((x) => x[0]);
  const dl = (t, v, cl = '') => (v ? `<div><dt>${t}</dt><dd class="${cl}">${v}</dd></div>` : '');
  const h = abrirHoja(`<h2>${esc(cargo(o.titulo))}</h2><p class="ent">${esc([o.entidad, sitio(o.lugar)].filter(Boolean).join(', ') || o.fuente)}</p>
    <div class="calce">${manometro(o.puntaje, true)}<div><b>${veredicto(o.puntaje)}</b><p>${esc(o.motivo || 'Sin comentario de la IA.')}</p></div></div>
    ${o.faltantes?.length ? `<h3>Lo que te podría faltar</h3><ul class="lista falt">${o.faltantes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <dl class="ficha">
      ${c ? dl('Cierra', `${fechaLarga(c)} <span class="${d <= 3 ? 'err' : 'dim'}">(${d < 0 ? 'ya cerró' : d === 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`})</span>`) : dl('Cierra', 'No lo indica')}
      ${dl('Sueldo', esc(o.sueldo), 'mono')}${dl('Contrato', esc(o.contrato))}${pub ? dl('Publicada', fechaLarga(pub)) : ''}${dl('Encontrada', hace(o.encontrado))}${dl('Fuente', esc(o.fuente))}${dl('Contrata', SECTOR[o.sector] || esc(o.sector))}
    </dl>
    ${et ? `<h3>Cómo va</h3><div class="etapas">${ETAPAS.filter((e) => e[0] !== 'cerrada' || et === 'cerrada' || et !== 'por').map(([k, t]) => `<button data-etapa="${k}" class="${k === et ? 'es' : orden.indexOf(k) < orden.indexOf(et) && et !== 'cerrada' ? 'ya' : et === 'cerrada' && s.fechas?.[k] ? 'ya' : ''}${k === 'cerrada' ? ' no' : ''}" aria-pressed="${k === et}">${t}<small>${s.fechas?.[k] && (k === et || orden.indexOf(k) < orden.indexOf(et)) ? fechaLarga(s.fechas[k]) : ''}</small></button>`).join('')}</div>
      <div class="dos"><div><label class="lbl" for="p-fecha">Próximo paso</label><input type="date" id="p-fecha" value="${esc(s.proximo?.fecha || '')}"></div><div><label class="lbl" for="p-texto">Qué toca</label><input type="text" id="p-texto" maxlength="80" placeholder="Llamar a RR. HH." value="${esc(s.proximo?.texto || '')}"></div></div>
      <button class="enlace" data-a="cal">${ico('calendario')}Poner en mi calendario</button>` : ''}
    <h3>Prepara tu postulación</h3>
    <div class="herr">${HERR.map(([k, t, i]) => `<button data-h="${k}" class="${guardado[k] ? 'hecho' : ''}">${ico(i)}${t}</button>`).join('')}</div>
    <div id="ia-out"></div>
    <label class="lbl" for="nota">Nota</label><textarea id="nota" rows="2" maxlength="1000" placeholder="Contacto, correo al que enviaste, qué te pidieron">${esc(nota)}</textarea>
    <details class="plega" id="det"><summary>Texto del aviso${ico('abajo')}</summary><pre id="det-txt">Cargando</pre></details>
    <div class="fijo">${sinEnlace ? '' : `<button class="btn main" data-a="abrir">Abrir aviso${ico('fuera', 's')}</button>`}${et && et !== 'por' ? '' : `<button class="btn ${sinEnlace ? 'main' : ''}" data-a="postule">Ya postulé</button>`}${est === 'nueva' ? '<button class="btn" data-a="descartada">Descartar</button>' : est === 'descartada' ? '<button class="btn" data-a="nueva">Recuperar</button>' : ''}</div>`,
  `<button class="redondo" data-a="compartir" aria-label="Compartir">${ico('compartir')}</button><button class="redondo ${et ? 'on' : ''}" data-a="marca" aria-pressed="${Boolean(et)}" aria-label="${et ? 'Quitar de mis postulaciones' : 'Guardar'}">${ico(et ? 'marcaLlena' : 'marca')}</button>`);
  S.abierta = id;
  if (era) { pintarFondo(); }
  if (prev === null) $('.calce', h).classList.add('barrido'); else $('.hj', h).scrollTop = prev;
  const viva = () => S.abierta === id && $('#hoja').classList.contains('on');
  const repintar = () => abrirDetalle(id, $('.hj', h)?.scrollTop || 0);

  $('#det', h).addEventListener('toggle', async (e) => { if (!e.target.open) return; const t = await traerDetalle(o); if (viva()) $('#det-txt', h).textContent = t || o.resumen || 'El buscador no pudo guardar el texto de este aviso. Ábrelo en la web.'; });
  $('#nota', h).addEventListener('change', async (e) => { const v = e.target.value.trim() || null; if (estadoDe(id) === 'nueva') await ponerEtapa(id, 'por'); await guardarEstado(id, estadoDe(id), v); pintarFondo(); });
  for (const k of ['fecha', 'texto']) $(`#p-${k}`, h)?.addEventListener('change', async () => {
    const f = $('#p-fecha', h).value; const t = $('#p-texto', h).value.trim();
    await ponerDato(`s:${id}`, { ...seg(id), etapa: et, proximo: f || t ? { fecha: f, texto: t } : null });
    recordar(); pintarFondo();
  });

  h.onclick = async (e) => {
    if (e.target === h || e.target.closest('.cerrar')) return cerrarHoja();
    const etapa = e.target.closest('[data-etapa]')?.dataset.etapa;
    if (etapa) { $('#toast').classList.remove('on'); await ponerEtapa(id, etapa); pintarFondo(); return repintar(); }
    const herr = e.target.closest('[data-h]')?.dataset.h;
    if (herr) return usar(herr);
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    if (a === 'abrir') { S.salio = { id, t: Date.now() }; return abrirExterno(o.url); }
    if (a === 'compartir') return compartir(o.titulo, `${o.titulo}${o.entidad ? `, ${o.entidad}` : ''}${o.lugar ? ` (${o.lugar})` : ''}`, sinEnlace ? '' : o.url);
    if (a === 'cal') {
      const f = $('#p-fecha', h).value || c;
      if (!f) return toast('Primero elige la fecha');
      const q = f.replace(/-/g, ''); const fin = sumarDias(f, 1).replace(/-/g, '');
      const t = $('#p-fecha', h).value ? $('#p-texto', h).value.trim() || 'Próximo paso' : 'Cierra';
      return abrirExterno(`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`${t}: ${o.titulo}`)}&dates=${q}/${fin}&details=${encodeURIComponent(sinEnlace ? '' : o.url)}`);
    }
    if (a === 'marca') { if (et) { await cambiar(id, 'nueva', 'Quitada de tus postulaciones'); } else await cambiar(id, 'guardada', 'Guardada'); return repintar(); }
    if (a === 'postule') { await cambiar(id, 'postule', 'Anotada como enviada'); return repintar(); }
    cerrarHoja();
    cambiar(id, a, a === 'descartada' ? 'Descartada' : 'De vuelta en tu lista');
  };

  async function usar(k, otra = false) {
    const out = $('#ia-out', h);
    $$('[data-h]', h).forEach((b) => b.classList.toggle('on', b.dataset.h === k));
    let r = otra ? null : guardado[k];
    if (!r) {
      if (k !== 'brecha' && !hayIA()) {
        out.innerHTML = '<div class="iabox"><p>Para esto necesito tu clave de Groq o Gemini en este teléfono.</p><div class="acc"><button class="btn cyan" id="ir-ia">Poner mi clave</button></div></div>';
        $('#ir-ia', out).onclick = () => { cerrarHoja(); S.sub = 'ia'; ir('ajustes'); };
        return;
      }
      out.innerHTML = `<p class="cargando">${k === 'brecha' ? 'Comparando con tu expediente' : 'La IA está leyendo el aviso'}</p>`;
      out.scrollIntoView({ block: 'nearest' });
      try {
        const texto = await traerDetalle(o);
        const perfil = S.config.perfil || '';
        if (k !== 'brecha' && !perfil) throw new Error('Falta tu perfil. Escribe tu clave en Ajustes para traerlo.');
        if (k === 'brecha') {
          let aviso = '';
          if (hayIA() && perfil) r = await brecha(o, texto, perfil, resumenExpediente()).catch((err) => { aviso = `La IA falló: ${err.message.slice(0, 60)}. `; return null; });
          r ||= { requisitos: brechaLocal([o.titulo, o.resumen, texto].join('\n')), por: `${aviso}Revisión por palabras, sin IA. Confirma con las bases.`, basica: true };
        } else r = await { analisis: () => analizar(o, texto, perfil), carta: () => carta(o, texto, perfil), cv: () => cvAdaptado(o, texto, perfil, resumenExpediente()), entrevista: () => entrevista(o, texto, perfil) }[k]();
        if (!r.basica) { guardado[k] = r; await kv.set(`ia:${id}`, guardado); if (viva()) $(`[data-h=${k}]`, h).classList.add('hecho'); }
      } catch (err) {
        if (viva()) out.innerHTML = `<p class="error">${esc(err.message)}</p>`;
        return;
      }
    }
    if (!viva() || !$(`[data-h=${k}].on`, h)) return;
    const lista = (t, xs) => (Array.isArray(xs) && xs.length ? `<b class="t">${t}</b><ul class="lista">${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
    const pie = `<p class="pie">${esc(r.por)}</p>`;
    let texto = '';
    if (k === 'brecha') {
      const b = brechaHTML(r.requisitos, r.por, esc);
      out.innerHTML = b.html;
      if ($('#al-plan', out)) $('#al-plan', out).onclick = async (ev) => { ev.target.disabled = true; const n = await alPlan(b.acciones, o.titulo); toast(n ? `${plural(n, 'acción agregada', 'acciones agregadas')} a tu plan en Ruta` : 'Ya estaban en tu plan'); };
    } else if (k === 'analisis') out.innerHTML = `<div class="iabox"><p><b>${esc(r.puntaje)} de 100.</b> ${esc(r.veredicto || '')}</p>${lista('A tu favor', r.fortalezas)}${lista('En contra', r.brechas)}${lista('Para postular mejor', r.consejos)}${lista('Averigua antes', r.preguntas)}${pie}</div>`;
    else if (k === 'entrevista') { out.innerHTML = `<div class="iabox">${r.preguntas.map((p) => `<b class="t">${esc(p.pregunta)}</b><p>${esc(p.respuesta)}</p>`).join('')}${pie}</div>`; texto = r.preguntas.map((p) => `${p.pregunta}\n${p.respuesta}`).join('\n\n'); } else { out.innerHTML = `<div class="iabox"><pre class="carta">${esc(r.texto)}</pre>${pie}</div>`; texto = r.texto; }
    const acc = document.createElement('div');
    acc.className = 'acc';
    acc.innerHTML = `${texto ? '<button class="btn" data-x="copiar">Copiar</button><button class="btn" data-x="enviar">Compartir</button>' : ''}<button class="btn" data-x="otra">Hacer de nuevo</button>`;
    out.append(acc);
    acc.onclick = (ev) => { const x = ev.target.closest('[data-x]')?.dataset.x; ev.stopPropagation(); if (x === 'copiar') copiar(texto); if (x === 'enviar') compartir(o.titulo, texto); if (x === 'otra') usar(k, true); };
    out.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}
const pintarFondo = () => { if (['hoy', 'ofertas', 'post'].includes(S.tab)) pintar(); };

// ---------- ajustes ----------
const lineasDe = (arr) => (arr || []).join('\n');
const deLineas = (t) => t.split(/\n|,/).map((s) => s.trim()).filter(Boolean);
const ATRASO_H = 9; // GitHub espacia las búsquedas: lo normal hoy es de 5 a 7 h
function selectorModelo(id, lista, actual) {
  const otro = actual && !lista.includes(actual);
  return `<select id="${id}-sel">${lista.map((m) => `<option ${m === actual ? 'selected' : ''}>${m}</option>`).join('')}<option value="__otro" ${otro ? 'selected' : ''}>Otro</option></select>
    <input type="text" id="${id}-txt" placeholder="Nombre exacto del modelo" value="${otro ? esc(actual) : ''}" ${otro ? '' : 'hidden'} style="margin-top:8px">`;
}
const leerModelo = (id) => ($(`#${id}-sel`).value === '__otro' ? $(`#${id}-txt`).value.trim() : $(`#${id}-sel`).value);
const sw = (id, si, t) => `<label class="sw"><span>${t}</span><input type="checkbox" id="${id}" ${si ? 'checked' : ''}></label>`;

function vBuscador() {
  const u = ult();
  if (!u) return '<div class="vacio"><b>Sin datos del buscador</b><p>Actualiza con señal para ver cuándo buscó y qué encontró.</p></div>';
  const r = u.resumen;
  const atraso = Date.now() - new Date(u.inicio) > ATRASO_H * 3600e3;
  const g = new Map();
  for (const [k, x] of Object.entries(r.fuentes || {})) { const [n, ...p] = k.split(': '); if (!g.has(n)) g.set(n, []); g.get(n).push([p.join(': '), x]); }
  return `<section class="box"><h2>${atraso ? 'El buscador está atrasado' : 'El buscador está al día'}</h2>
      <p class="bajada">Última búsqueda: ${new Date(u.inicio).toLocaleString('es-PE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })} h, ${hace(u.inicio)}. ${atraso ? 'Debería buscar varias veces al día. Revisa Actions en GitHub.' : 'Busca varias veces al día, aunque tengas la app cerrada.'}</p>
      <div class="kpis"><div><b>${r.leidas}</b><span>leídas</span></div><div><b>${r.candidatas}</b><span>calzan</span></div><div><b>${r.nuevas}</b><span>nuevas</span></div><div><b>${r.alertas}</b><span>avisadas</span></div></div>
      ${r.pendientes ? `<p class="peq">Quedan ${r.pendientes} en cola: la IA gratuita evalúa por tandas y sigue en la próxima búsqueda.</p>` : ''}
      <p class="peq">Telegram: ${S.meta.telegram_chat_id ? '<span class="ok">conectado</span>. Mándale al bot el enlace de una oferta y la evalúa en la próxima búsqueda.' : '<span class="warn">sin conectar</span>. Escríbele /start a tu bot.'}</p></section>
    <section class="box"><h2>Dónde busca</h2>${[...g].map(([n, l]) => { const mal = l.filter(([, x]) => !x.ok); const t = l.reduce((a, [, x]) => a + x.n, 0); return `<div class="fte"><span class="pto ${mal.length === l.length ? 'mal' : t ? '' : 'cero'}"></span><span>${esc(n)}<small>${mal.length ? esc(`${mal[0][0] ? `${mal[0][0]}: ` : ''}${mal[0][1].error}`) : esc(l.map(([p]) => p).filter(Boolean).join(', '))}</small></span><span class="mono">${t}</span></div>`; }).join('')}</section>
    ${r.errores?.length ? `<section class="box"><h2>Avisos técnicos</h2><ul class="lista peq">${r.errores.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
    <section class="box"><h2>Búsquedas anteriores</h2>${S.corridas.map((c) => `<div class="fte"><span></span><span>${new Date(c.inicio).toLocaleString('es-PE', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span><span class="mono">${c.resumen.nuevas} de ${c.resumen.leidas}</span></div>`).join('')}</section>`;
}
function vPerfil() {
  const c = S.config; const f = c.fuentes || {};
  const area = (id, t, sub, v, filas) => `<label class="lbl" for="${id}">${t}<small>${sub}</small></label><textarea id="${id}" rows="${filas}">${esc(v)}</textarea>`;
  return `<section class="box"><h2>Tu perfil</h2>${area('perfil', '', 'La IA compara cada oferta con este texto. Incluye lo que te falta, para que te avise si lo piden.', c.perfil || '', 9)}</section>
  <section class="box"><h2>Qué buscar</h2>
    ${area('carreras', 'Tu carrera', 'Si el aviso la pide, la oferta pasa aunque el cargo no diga HSE.', lineasDe(c.carreras || ['ingeniería química']), 2)}
    ${area('fuerte', 'Palabras que más pesan', 'Una por línea. Cuentan más si están en el cargo.', lineasDe(c.fuerte), 5)}
    ${area('medio', 'Palabras de apoyo', 'Suman menos.', lineasDe(c.medio), 4)}
    ${area('excluir', 'No mostrar si el cargo dice', 'También oculta lo que ya estaba en tu lista.', lineasDe(c.excluir), 4)}
    ${area('zonas', 'Zonas que prefieres', 'Suman puntos, no descartan el resto.', lineasDe(c.zonas_preferidas), 3)}
    ${area('empresas', 'Empresas de tu sector', 'Sus avisos suman puntos.', lineasDe(c.empresas), 3)}
    ${area('urls', 'Páginas que quieres vigilar', 'La dirección de “Trabaja con nosotros” de una empresa, una por línea.', lineasDe(c.urls_vigilar), 3)}</section>
  <section class="box"><h2>Avisos y fuentes</h2>
    <label class="lbl" for="ua">Avisarme por Telegram desde <span id="ua-v">${c.umbral_alerta ?? 65}</span></label><input type="range" id="ua" min="40" max="95" step="5" value="${c.umbral_alerta ?? 65}">
    <label class="lbl" for="ug">Evaluar con IA desde <span id="ug-v">${c.umbral_guardar ?? 30}</span><small>Más bajo trae más ofertas, pero la cola avanza más lento.</small></label><input type="range" id="ug" min="15" max="60" step="5" value="${c.umbral_guardar ?? 30}">
    ${sw('f-estado', f.estado !== false, 'Empleos del Estado')}${sw('f-privado', f.privado !== false, 'Bolsas privadas')}${sw('f-empresas', f.empresas !== false, 'Webs de empresas')}${sw('f-web', f.web !== false, 'Búsqueda en la web con IA')}</section>
  <button class="btn main ancho guarda" id="guardar-cfg">Guardar cambios</button>`;
}
function vIA() {
  const ia = S.config.ia || {}; const loc = iaLocal();
  const op = (v, a, t) => `<option value="${v}" ${v === a ? 'selected' : ''}>${t}</option>`;
  return `<section class="box"><h2>IA en este teléfono</h2><p class="peq">Escribe cartas, adapta tu CV y prepara entrevistas. Tus claves se quedan en este equipo.</p>
    <label class="lbl" for="l-prov">Usar primero</label><select id="l-prov">${op('groq', loc.proveedor, 'Groq')}${op('gemini', loc.proveedor, 'Gemini')}</select>
    <label class="lbl" for="l-gk">Clave de Groq</label><input type="password" id="l-gk" value="${esc(loc.groq.key)}" placeholder="gsk_" autocomplete="off">
    <label class="lbl">Modelo de Groq</label>${selectorModelo('lg', MODELOS_GROQ, loc.groq.modelo)}
    <label class="lbl" for="l-mk">Clave de Gemini</label><input type="password" id="l-mk" value="${esc(loc.gemini.key)}" placeholder="AIza" autocomplete="off">
    <label class="lbl">Modelo de Gemini</label>${selectorModelo('lm', MODELOS_GEMINI, loc.gemini.modelo)}
    <div class="acc"><button class="btn main" id="guardar-loc">Guardar en este teléfono</button></div></section>
  <section class="box"><h2>IA del buscador</h2><p class="peq">Evalúa las ofertas en GitHub con las claves que guardaste allí.</p>
    <label class="lbl" for="ia-prov">Usar</label><select id="ia-prov">${op('groq', ia.proveedor || 'groq', 'Groq, y Gemini si falla')}${op('gemini', ia.proveedor, 'Gemini, y Groq si falla')}${op('ambos', ia.proveedor, 'Los dos y promediar')}</select>
    <label class="lbl">Modelo de Groq</label>${selectorModelo('mg', MODELOS_GROQ, ia.groq_modelo || MODELOS_GROQ[0])}
    <label class="lbl">Modelo de Gemini</label>${selectorModelo('mm', MODELOS_GEMINI, ia.gemini_modelo || MODELOS_GEMINI[0])}
    <label class="lbl" for="ia-max">Ofertas por búsqueda</label><input type="text" inputmode="numeric" id="ia-max" value="${ia.max_por_corrida ?? 25}">
    <div class="acc"><button class="btn main" id="guardar-ia">Guardar</button></div></section>`;
}
function vApp() {
  const pushOk = 'serviceWorker' in navigator && 'PushManager' in window && !NATIVO;
  const ios = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
  return `<section class="box"><h2>Tu clave</h2><p class="peq">Lleva tus postulaciones, tu ruta y tus ajustes a todos tus equipos.</p>
    <div class="fila"><input type="password" id="k" value="${esc(clave.get())}" placeholder="Pega aquí tu clave" autocomplete="off" aria-label="Clave de la app"><button class="btn" id="k-ok">Guardar</button></div><p class="peq" id="k-est">${S.claveOk && clave.get() ? '<span class="ok">Clave correcta. Este equipo está sincronizado.</span>' : ''}</p></section>
  <section class="box"><h2>Avisos en este equipo</h2>
    ${NATIVO ? `${sw('rec', recOn(), 'Recordarme cierres y próximos pasos')}<p class="peq">Las ofertas nuevas te llegan por Telegram.</p>` : pushOk ? '<div class="acc"><button class="btn" id="push">Activar notificaciones</button></div>' : `<p class="peq">${ios ? 'Primero instala la app: en Safari toca Compartir y luego “Agregar a inicio”. Después vuelve aquí.' : 'Este navegador no admite notificaciones. Usa Telegram.'}</p>`}
    ${sw('vib', vibrarOn(), 'Vibrar al tocar')}</section>
  <section class="box"><h2>Versión</h2><p class="peq" id="ver">Versión ${VERSION_WEB}</p>${NATIVO ? '<div class="acc"><button class="btn" id="buscar-act">Buscar actualización</button></div>' : '<p class="peq">Se actualiza sola cuando la abres con señal.</p>'}</section>`;
}
function pintarAjustes() {
  const v = $('#v-ajustes');
  v.innerHTML = `<div class="chips seg3">${[['buscador', 'Buscador'], ['perfil', 'Perfil'], ['ia', 'IA'], ['app', 'App']].map(([k, t]) => `<button class="chip ${S.sub === k ? 'on' : ''}" data-sub="${k}">${t}</button>`).join('')}</div>${{ buscador: vBuscador, perfil: vPerfil, ia: vIA, app: vApp }[S.sub]()}`;
  v.onclick = (e) => { const b = e.target.closest('[data-sub]'); if (b) { S.sub = b.dataset.sub; window.scrollTo(0, 0); pintarAjustes(); } };
  $$('select[id$="-sel"]', v).forEach((s) => s.addEventListener('change', () => { $(`#${s.id.replace('-sel', '-txt')}`).hidden = s.value !== '__otro'; }));
  const on = (id, ev, fn) => { const el = $(`#${id}`, v); if (el) el[ev] = fn; };
  on('ua', 'oninput', (e) => ($('#ua-v').textContent = e.target.value));
  on('ug', 'oninput', (e) => ($('#ug-v').textContent = e.target.value));
  on('vib', 'onchange', (e) => localStorage.setItem('vib', e.target.checked ? '1' : '0'));
  on('rec', 'onchange', async (e) => { const si = e.target.checked; const ok = await activarRecordatorios(si).catch(() => false); if (si && !ok) { e.target.checked = false; toast('Android no dio permiso. Actívalo en los ajustes del teléfono', 4500); } else { recordar(); toast(si ? 'Te avisaré un día antes y el mismo día' : 'Recordatorios apagados'); } });
  on('k-ok', 'onclick', async () => {
    clave.set($('#k').value);
    if (!clave.get()) { $('#k-est').textContent = 'Clave quitada de este equipo.'; return; }
    $('#k-est').textContent = 'Comprobando';
    const ok = await api.claveValida().catch(() => null);
    $('#k-est').innerHTML = ok ? '<span class="ok">Clave correcta. Trayendo tus datos.</span>' : ok === null ? '<span class="warn">No hay señal para comprobarla. La guardé igual.</span>' : '<span class="err">Esa clave no es correcta. Está en tu archivo “Empleos JC claves.txt”.</span>';
    document.activeElement?.blur();
    S.claveOk = Boolean(ok);
    if (ok) sincronizar(true);
  });
  on('push', 'onclick', activarPush);
  on('buscar-act', 'onclick', () => revisarActualizacion(true));
  on('guardar-loc', 'onclick', () => {
    for (const [k, x] of [['ia_proveedor', $('#l-prov').value], ['ia_groq_key', $('#l-gk').value.trim()], ['ia_gemini_key', $('#l-mk').value.trim()], ['ia_groq_modelo', leerModelo('lg')], ['ia_gemini_modelo', leerModelo('lm')]]) localStorage.setItem(k, x);
    toast('Guardado en este teléfono');
  });
  const guardar = async (cambios) => {
    const nuevo = { ...S.config, ...cambios };
    try { await api.guardarConfig(nuevo); S.config = nuevo; await kv.set('config', nuevo); toast('Guardado. Se aplica en la próxima búsqueda'); } catch (e) { toast(!clave.get() ? 'Primero escribe tu clave en la sección App' : navigator.onLine ? e.message.slice(0, 90) : 'Sin conexión. Guárdalo cuando tengas señal', 4000); }
  };
  on('guardar-cfg', 'onclick', () => {
    if (!$('#perfil').value.trim()) return toast('El perfil no puede quedar vacío: la IA compara con él', 4000);
    return guardar({
      perfil: $('#perfil').value.trim(), carreras: deLineas($('#carreras').value), fuerte: deLineas($('#fuerte').value), medio: deLineas($('#medio').value), excluir: deLineas($('#excluir').value),
      zonas_preferidas: deLineas($('#zonas').value), empresas: deLineas($('#empresas').value), urls_vigilar: deLineas($('#urls').value).filter((u) => /^https?:\/\//.test(u)),
      umbral_alerta: Number($('#ua').value), umbral_guardar: Number($('#ug').value),
      fuentes: { ...S.config.fuentes, estado: $('#f-estado').checked, privado: $('#f-privado').checked, empresas: $('#f-empresas').checked, web: $('#f-web').checked },
    });
  });
  on('guardar-ia', 'onclick', () => guardar({ ia: { ...S.config.ia, proveedor: $('#ia-prov').value, groq_modelo: leerModelo('mg'), gemini_modelo: leerModelo('mm'), max_por_corrida: Math.max(0, Math.min(60, parseInt($('#ia-max').value, 10) || 0)) } }));
  if (NATIVO && $('#ver')) App.getInfo().then((i) => { if ($('#ver')) $('#ver').textContent = `Versión ${i.version}`; }).catch(() => {});
}

// ---------- notificaciones de la web ----------
function b64aUint8(b64) {
  const p = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
async function activarPush() {
  if (!clave.get()) return toast('Primero escribe tu clave');
  try {
    if ((await Notification.requestPermission()) !== 'granted') return toast('No diste permiso para notificar');
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64aUint8(VAPID_PUBLICA) }));
    await api.guardarPush(sub.toJSON(), /iPhone|iPad/.test(navigator.userAgent) ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'Navegador');
    toast('Notificaciones activadas en este equipo');
  } catch (e) { toast(`No se pudo activar: ${e.message.slice(0, 90)}`); }
}

// ---------- actualización del APK sin desinstalar ----------
function banda(texto, boton, fn) {
  const b = $('#act');
  b.innerHTML = `<span>${esc(texto)}</span><button class="btn main">${boton}</button><button class="redondo" aria-label="Más tarde">${ico('x')}</button>`;
  b.hidden = false;
  $('.main', b).onclick = fn;
  $('.redondo', b).onclick = () => (b.hidden = true);
}
async function revisarActualizacion(manual = false) {
  if (!NATIVO) return;
  try {
    const [info, nueva] = await Promise.all([App.getInfo(), ultimaVersionApk()]);
    if (nueva && nueva.code > (Number(info.build) || 0)) banda(`Hay una versión nueva: ${nueva.nombre || nueva.code}`, 'Actualizar', () => { toast('Se descarga el APK. Ábrelo y toca “Actualizar”: tus datos se mantienen', 6500); abrirExterno(nueva.url); });
    else if (manual) toast(nueva ? 'Ya tienes la última versión' : 'No encontré versiones publicadas');
  } catch { if (manual) toast('No se pudo revisar. Prueba con mejor señal'); }
}

// ---------- gestos ----------
// Deslizar a la derecha guarda; a la izquierda descarta. Solo en ofertas sin decidir.
function gestos(raiz) {
  let g = null;
  raiz.addEventListener('pointerdown', (e) => {
    const c = e.target.closest('.desl');
    if (!c || e.button || e.target.closest('.of-g') || estadoDe(c.dataset.id) !== 'nueva') return;
    g = { c, of: $('.of', c), x: e.clientX, y: e.clientY, dx: 0, va: false, id: e.pointerId };
  });
  raiz.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x; const dy = e.clientY - g.y;
    if (!g.va) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { g = null; return; }
      if (Math.abs(dx) < 14) return;
      g.va = true; g.of.classList.remove('suelta'); try { g.c.setPointerCapture(e.pointerId); } catch { /* sin captura también funciona */ }
    }
    g.dx = dx;
    g.of.style.transform = `translateX(${dx}px)`;
    g.c.classList.toggle('dere', dx > 0); g.c.classList.toggle('izq', dx < 0);
    const listo = Math.abs(dx) > 96; if (listo && !g.listo) vibrar(12); g.listo = listo;
  });
  const fin = (e) => {
    if (!g || e.pointerId !== g.id) return;
    const { c, of, va } = g;
    // Con el teléfono lento faltan movimientos intermedios: manda el punto donde se suelta el dedo.
    const dx = e.type === 'pointerup' ? e.clientX - g.x : g.dx; g = null;
    if (!va) return;
    c.dataset.movio = '1'; setTimeout(() => delete c.dataset.movio, 350);
    of.classList.add('suelta');
    if (e.type === 'pointerup' && Math.abs(dx) > 96) {
      of.style.transform = `translateX(${dx > 0 ? 110 : -110}%)`;
      setTimeout(() => cambiar(c.dataset.id, dx > 0 ? 'guardada' : 'descartada', dx > 0 ? 'Guardada' : 'Descartada'), 170);
    } else { of.style.transform = ''; setTimeout(() => c.classList.remove('dere', 'izq'), 200); }
  };
  raiz.addEventListener('pointerup', fin); raiz.addEventListener('pointercancel', fin);
}

// ---------- arranque ----------
function eventos() {
  $('#sync').innerHTML = ico('sync'); $('#agregar').innerHTML = ico('mas'); $('#caja-q').insertAdjacentHTML('afterbegin', ico('buscar'));
  $('nav.tabs').innerHTML = NAV.map(([k, t, i]) => `<button data-tab="${k}">${ico(i)}${t}<i></i></button>`).join('');
  $('nav.tabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) ir(b.dataset.tab); };
  $('#sync').onclick = () => sincronizar(true);
  $('#agregar').onclick = () => agregar();
  $('#aviso-clave').onclick = () => { S.sub = 'app'; ir('ajustes'); };
  window.addEventListener('scroll', () => $('#cab').classList.toggle('baja', scrollY > 6), { passive: true });
  const m = $('main');
  gestos(m);
  m.addEventListener('click', (e) => {
    const t = (s) => e.target.closest(s);
    const g = t('[data-g]');
    if (g) {
      const id = g.dataset.g; const est = estadoDe(id);
      if (est === 'postule') return abrirDetalle(id);
      return est === 'guardada' ? cambiar(id, 'nueva', 'Quitada de guardadas') : cambiar(id, 'guardada', 'Guardada');
    }
    const a = t('.of-a');
    if (a) { e.preventDefault(); const c = a.closest('.desl'); if (!c.dataset.movio) abrirDetalle(c.dataset.id); return; }
    if (t('[data-ver]')) return abrirDetalle(t('[data-ver]').dataset.ver);
    if (t('.mejor') && !t('button')) return abrirDetalle(t('.mejor').dataset.id);
    if (t('[data-ir]')) return ir(t('[data-ir]').dataset.ir);
    if (t('[data-dia]')) return abrirDia(t('[data-dia]').dataset.dia);
    if (t('[data-agregar]')) return agregar();
    if (t('[data-limpiar]')) { S.filtro = { ...S.filtro, q: '', sector: '', zona: '', pronto: false }; $('#q').value = ''; return pintar(); }
    if (t('[data-estudiar]')) { verSub('est'); return ir('ruta'); }
    if (t('[data-bolsa]')) { const u = BOLSAS[t('[data-bolsa]').dataset.bolsa][2]; const ab = JSON.parse(localStorage.getItem('bolsas') || '{}'); ab[u] = new Date().toISOString(); localStorage.setItem('bolsas', JSON.stringify(ab)); abrirExterno(u); return setTimeout(pintarFondo, 400); }
    const f = t('[data-f]');
    if (f) { const { f: k, v } = f.dataset; S.filtro[k] = k === 'pronto' ? !S.filtro.pronto : S.filtro[k] === v ? '' : v; pintarFiltros(); pintarLista(); }
  });
  $('#vista-ruta').onclick = (e) => { const b = e.target.closest('[data-ext]'); if (b) abrirExterno(b.dataset.ext); else clicRuta(e); };
  let tq; $('#q').oninput = (e) => { S.filtro.q = e.target.value; clearTimeout(tq); tq = setTimeout(pintarLista, 120); };
  $('#orden').onchange = (e) => { S.filtro.orden = e.target.value; localStorage.setItem('orden', e.target.value); pintarLista(); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarHoja(); });
  window.addEventListener('online', () => { S.online = true; sincronizar(); });
  window.addEventListener('offline', () => { S.online = false; pintarSub(); });
  window.addEventListener('hashchange', porHash);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    const s = S.salio; S.salio = null;
    // Al volver de la web de la empresa es el momento de anotar la postulación.
    if (s && Date.now() - s.t > 12000 && ['nueva', 'guardada'].includes(estadoDe(s.id))) setTimeout(() => toast('¿Ya postulaste a esa oferta?', 9000, ['Sí, anotarla', async () => { await ponerEtapa(s.id, 'enviada'); pintarFondo(); if (S.abierta === s.id) abrirDetalle(s.id, 0); toast('Anotada como enviada'); }]), 500);
    if (Date.now() - new Date(S.sincronizado || 0) > 10 * 60e3) { sincronizar(); revisarActualizacion(); }
  });
}
async function porHash() {
  const h = location.hash;
  const o = h.match(/^#o=([0-9a-f]+)/);
  if (!o && h !== '#agregar' && h !== '#post') return;
  history.replaceState(history.state, '', location.pathname);
  if (h === '#agregar') return agregar();
  if (h === '#post') return ir('post');
  if (!oferta(o[1])) await sincronizar();
  abrirDetalle(o[1]);
}

async function iniciar() {
  const m = location.hash.match(/k=([\w-]+)/);
  if (m) { clave.set(m[1]); history.replaceState(null, '', location.pathname); }
  S.filtro.orden = localStorage.getItem('orden') || 'calce';
  eventos();
  await cargarCache().catch(() => {});
  await iniciarRuta({ $, esc, toast, abrirHoja, cerrarHoja }).catch(() => {});
  pintar();
  alCompartir(agregar);
  alTocar(async (id) => { if (!oferta(id)) await sincronizar(); abrirDetalle(id); });
  if (location.hash) porHash();
  await sincronizar();
  revisarActualizacion();
  setInterval(() => revisarActualizacion(), 6 * 3600e3);
  setInterval(pintarSub, 60e3);
  if (!NATIVO && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        nw?.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) banda('Hay una versión nueva', 'Recargar', () => location.reload()); });
      });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(() => {});
  }
}

iniciar();
