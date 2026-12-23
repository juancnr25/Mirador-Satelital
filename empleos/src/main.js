// Empleos JC: panel de ofertas filtradas por perfil, estados sincronizados entre equipos y aviso de actualización del APK.
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { api, clave, ultimaVersionApk } from './api.js';
import { kv, estadosLocal } from './store.js';
import { analizar, brecha, carta, iaLocal } from './ia.js';
import { iniciarRuta, sincronizarRuta, pintarRuta, clicRuta, alPlan, brechaLocal, brechaHTML, resumenExpediente } from './ruta.js';
import { VAPID_PUBLICA, MODELOS_GROQ, MODELOS_GEMINI, VERSION_WEB } from './config.js';

const NATIVO = Capacitor.isNativePlatform();
const $ = (s, r = document) => r.querySelector(s);
const esc = (s = '') => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const S = {
  ofertas: [], estados: new Map(), config: {}, tab: 'nuevas',
  filtro: { q: '', sector: 'todas', min: 40, orden: 'puntaje', verDescartadas: false },
  online: navigator.onLine, sincronizado: null, busqueda: null,
};

// ---------- utilidades ----------
const vibrarOn = () => localStorage.getItem('vib') !== '0';
const vibrar = (ms = 8) => { if (vibrarOn() && navigator.vibrate) navigator.vibrate(ms); };
document.addEventListener('pointerdown', (e) => { if (e.target.closest('button,.chip,.card,select,label.sw')) vibrar(); }, { passive: true });
document.addEventListener('input', (e) => { if (e.target.matches('input[type=text],input[type=search],input[type=password],textarea')) vibrar(5); }, { passive: true });

function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), ms);
}

function abrirExterno(url) {
  if (NATIVO) location.href = url; else window.open(url, '_blank', 'noopener');
}

const fecha = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const min = Math.round((Date.now() - d) / 60000);
  if (min < 60) return `hace ${Math.max(1, min)} min`;
  if (min < 1440) return `hace ${Math.round(min / 60)} h`;
  return d.toLocaleDateString('es-PE', { day: '2-digit', month: 'short' });
};
// Hora de la última búsqueda del robot (distinta de la hora en que este equipo bajó los datos).
const HORAS_ATRASO = 5;
const hora = (iso) => new Date(iso).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' });
const atrasada = (iso) => Date.now() - new Date(iso) > HORAS_ATRASO * 3600e3;
const colorPuntaje = (p) => (p >= 80 ? 'var(--ok)' : p >= 60 ? 'var(--amber)' : p >= 40 ? 'var(--cyan)' : 'var(--dim)');
const estadoDe = (id) => S.estados.get(id)?.estado || 'nueva';

// ---------- datos ----------
async function cargarCache() {
  const [of, cfg] = await Promise.all([kv.get('ofertas'), kv.get('config')]);
  if (of) S.ofertas = of;
  if (cfg) S.config = cfg;
  for (const e of await estadosLocal.todos()) S.estados.set(e.oferta_id, e);
  S.sincronizado = await kv.get('sync');
  S.busqueda = await kv.get('busqueda');
}

async function sincronizar(manual = false) {
  $('#sync').classList.add('girando');
  try {
    const [ofertas, cfg, corridas] = await Promise.all([api.ofertas(), api.config(), api.corridas().catch(() => [])]);
    S.ofertas = ofertas;
    S.config = cfg.data || {};
    await kv.set('ofertas', ofertas);
    await kv.set('config', S.config);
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
      } catch { /* clave inválida: los estados quedan locales */ }
      await sincronizarRuta().catch(() => {});
    }
    S.sincronizado = new Date().toISOString();
    await kv.set('sync', S.sincronizado);
    if (corridas?.[0]) { S.busqueda = corridas[0].inicio; await kv.set('busqueda', S.busqueda); }
    if (manual) {
      const n = ofertas.filter((o) => estadoDe(o.id) === 'nueva' && o.puntaje >= S.filtro.min && calza(o)).length;
      toast(n ? `${n} ${n === 1 ? 'oferta nueva' : 'ofertas nuevas'} para ti` : 'Al día: no hay ofertas nuevas para tu perfil');
    }
  } catch (e) {
    toast(S.online ? `No se pudo actualizar (${e.message.slice(0, 60)})` : 'Sin conexión: muestro la última copia');
  } finally {
    $('#sync').classList.remove('girando');
    pintar();
  }
}

async function ponerEstado(o, estado, nota) {
  const prev = S.estados.get(o.id);
  const e = { oferta_id: o.id, estado, nota: nota ?? prev?.nota ?? null, actualizado: new Date().toISOString() };
  S.estados.set(o.id, e);
  await estadosLocal.guardar(e);
  if (clave.get()) api.guardarEstado(e).catch(() => toast('Guardado en este equipo; se sincroniza cuando haya conexión'));
  pintar();
}

// ---------- listas ----------
// Revisa cada oferta con el perfil vigente: si cambias palabras clave o exclusiones en Ajustes,
// las ofertas viejas que ya no calzan desaparecen de "Nuevas" sin borrar nada.
const normT = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const tieneT = (texto, termino) => {
  const x = normT(termino).trim();
  if (!x) return false;
  if (x.length <= 4) return new RegExp(`(^|[^a-z0-9])${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(texto);
  return texto.includes(x);
};
function calza(o) {
  const c = S.config || {};
  const t = normT(o.titulo);
  if ((c.excluir || []).some((x) => tieneT(t, x))) return false;
  const terminos = [...(c.fuerte || []), ...(c.medio || [])];
  return !terminos.length || terminos.some((x) => tieneT(t, x));
}

function filtradas() {
  const f = S.filtro;
  const q = f.q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let l = S.ofertas.filter((o) => {
    const est = estadoDe(o.id);
    if (S.tab === 'nuevas' && (est === 'postule' || est === 'guardada')) return false;
    if (S.tab === 'nuevas' && est === 'descartada' && !f.verDescartadas) return false;
    if (S.tab === 'guardadas' && est !== 'guardada') return false;
    if (S.tab === 'postule' && est !== 'postule') return false;
    if (S.tab === 'nuevas' && o.puntaje < f.min) return false;
    if (S.tab === 'nuevas' && est === 'nueva' && !f.verDescartadas && !calza(o)) return false;
    if (f.sector !== 'todas' && o.sector !== f.sector) return false;
    if (q) {
      const t = [o.titulo, o.entidad, o.lugar, o.fuente].join(' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (!t.includes(q)) return false;
    }
    return true;
  });
  l.sort(f.orden === 'fecha' ? (a, b) => new Date(b.encontrado) - new Date(a.encontrado) : (a, b) => b.puntaje - a.puntaje || new Date(b.encontrado) - new Date(a.encontrado));
  return l;
}

function tarjeta(o) {
  const est = estadoDe(o.id);
  const sector = { estado: 'Estado', privado: 'Privado', empresa: 'Empresa' }[o.sector] || o.sector;
  const nuevo = Date.now() - new Date(o.encontrado) < 36 * 3600e3 && est === 'nueva';
  return `<article class="card ${est}" data-id="${o.id}">
    <div class="pt" style="--c:${colorPuntaje(o.puntaje)}"><b>${o.puntaje}</b></div>
    <div class="cb">
      <h3>${nuevo ? '<span class="nuevo">NUEVA</span>' : ''}${esc(o.titulo)}</h3>
      <p class="ent">${esc(o.entidad || o.fuente)}</p>
      <p class="mt"><span class="tag ${o.sector}">${sector}</span>${o.lugar ? `<span>${esc(o.lugar)}</span>` : ''}${o.sueldo ? `<span class="mono">${esc(o.sueldo)}</span>` : ''}${o.cierre ? `<span class="cierre">Cierra ${esc(o.cierre)}</span>` : ''}</p>
      ${o.motivo ? `<p class="mot">${esc(o.motivo)}</p>` : ''}
      <p class="pie mono">${esc(o.fuente)} · ${fecha(o.encontrado)}${est !== 'nueva' ? ` · <b class="est-${est}">${{ guardada: 'Guardada', postule: 'Postulé', descartada: 'Descartada' }[est]}</b>` : ''}</p>
    </div>
  </article>`;
}

function pintarLista() {
  const l = filtradas();
  const vacio = S.ofertas.length
    ? 'No hay ofertas con estos filtros.'
    : 'Todavía no hay ofertas guardadas. El buscador revisa las fuentes cada 3 horas.';
  $('#lista').innerHTML = l.length ? l.map(tarjeta).join('') : `<p class="vacio">${vacio}</p>`;
  const cont = { nuevas: 0, guardadas: 0, postule: 0 };
  for (const o of S.ofertas) {
    const e = estadoDe(o.id);
    if (e === 'guardada') cont.guardadas++; else if (e === 'postule') cont.postule++; else if (e === 'nueva' && o.puntaje >= S.filtro.min && calza(o)) cont.nuevas++;
  }
  for (const k of Object.keys(cont)) { const b = $(`[data-tab="${k}"] i`); if (b) b.textContent = cont[k] || ''; }
}

function pintarSub() {
  $('#sub').textContent = (S.busqueda ? `Última búsqueda ${fecha(S.busqueda)}` : S.sincronizado ? 'Sin búsquedas todavía' : 'Sin sincronizar') + (S.online ? '' : ' · sin conexión');
}

function pintar() {
  document.querySelectorAll('nav.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab));
  const enLista = ['nuevas', 'guardadas', 'postule'].includes(S.tab);
  $('#vista-lista').hidden = !enLista;
  $('#vista-fuentes').hidden = S.tab !== 'fuentes';
  $('#vista-ajustes').hidden = S.tab !== 'ajustes';
  $('#vista-ruta').hidden = S.tab !== 'ruta';
  $('#filtros').hidden = !enLista;
  pintarSub();
  $('#aviso-clave').hidden = Boolean(clave.get());
  if (enLista) pintarLista();
  if (S.tab === 'ruta' && document.activeElement?.id !== 'plan-t') pintarRuta();
  if (S.tab === 'fuentes') pintarFuentes();
  if (S.tab === 'ajustes') pintarAjustes();
}

// ---------- detalle ----------
async function abrirDetalle(id) {
  const o = S.ofertas.find((x) => x.id === id);
  if (!o) return;
  const est = estadoDe(o.id);
  const hoja = $('#hoja');
  const nota = S.estados.get(o.id)?.nota || '';
  hoja.innerHTML = `<div class="hj">
    <button class="cerrar" aria-label="Cerrar">✕</button>
    <div class="hj-top"><div class="pt grande" style="--c:${colorPuntaje(o.puntaje)}"><b>${o.puntaje}</b></div>
      <div><h2>${esc(o.titulo)}</h2><p class="ent">${esc(o.entidad || '')}</p></div></div>
    <dl class="datos mono">
      ${o.lugar ? `<dt>Lugar</dt><dd>${esc(o.lugar)}</dd>` : ''}
      ${o.sueldo ? `<dt>Sueldo</dt><dd>${esc(o.sueldo)}</dd>` : ''}
      ${o.contrato ? `<dt>Contrato</dt><dd>${esc(o.contrato)}</dd>` : ''}
      ${o.cierre ? `<dt>Cierre</dt><dd>${esc(o.cierre)}</dd>` : ''}
      <dt>Fuente</dt><dd>${esc(o.fuente)}</dd>
      <dt>Encontrada</dt><dd>${new Date(o.encontrado).toLocaleString('es-PE')}</dd>
      <dt>Puntaje</dt><dd>${o.puntaje}/100 (palabras clave ${o.puntaje_kw})${o.ia ? ` · ${esc(o.ia)}` : ''}</dd>
    </dl>
    ${o.motivo ? `<p class="mot">${esc(o.motivo)}</p>` : ''}
    ${o.faltantes?.length ? `<div class="falt"><b>Te podría faltar:</b><ul>${o.faltantes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    ${o.resumen ? `<p class="res">${esc(o.resumen)}</p>` : ''}
    <div class="acc">
      <button class="btn main" data-a="abrir">Abrir publicación ↗</button>
      <button class="btn ${est === 'guardada' ? 'on' : ''}" data-a="guardada">★ Guardar</button>
      <button class="btn ${est === 'postule' ? 'on' : ''}" data-a="postule">✓ Postulé</button>
      <button class="btn ${est === 'descartada' ? 'on' : ''}" data-a="descartada">✕ Descartar</button>
      ${est !== 'nueva' ? '<button class="btn" data-a="nueva">↺ Volver a nueva</button>' : ''}
    </div>
    <label class="lbl">Nota personal</label>
    <textarea id="nota" rows="2" placeholder="Ej.: envié CV el 22/12, contacto RR. HH.">${esc(nota)}</textarea>
    <div class="acc">
      <button class="btn cyan" data-a="brecha">⇄ Mi brecha</button>
      <button class="btn cyan" data-a="ia">✦ Analizar con IA</button>
      <button class="btn cyan" data-a="carta">✎ Carta de presentación</button>
    </div>
    <div id="ia-out"></div>
    <details id="det"><summary>Texto de la publicación</summary><pre class="mono" id="det-txt">Cargando…</pre></details>
  </div>`;
  hoja.classList.add('on');
  history.pushState({ hoja: 1 }, '');
  let detalle = null;
  const traerDetalle = async () => (detalle ??= await api.detalle(o.id).catch(() => ''));
  $('#det', hoja).addEventListener('toggle', async (e) => {
    if (e.target.open) $('#det-txt', hoja).textContent = (await traerDetalle()) || 'El buscador no guardó el texto de esta publicación. Ábrela en la web.';
  });
  $('#nota', hoja).addEventListener('change', (e) => ponerEstado(o, estadoDe(o.id) === 'nueva' ? 'guardada' : estadoDe(o.id), e.target.value));
  hoja.onclick = async (e) => {
    if (e.target === hoja || e.target.closest('.cerrar')) return cerrarHoja();
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    if (a === 'abrir') return abrirExterno(o.url);
    if (['guardada', 'postule', 'descartada', 'nueva'].includes(a)) {
      await ponerEstado(o, a, $('#nota', hoja).value || null);
      toast({ guardada: 'Guardada', postule: 'Marcada como postulada', descartada: 'Descartada', nueva: 'De vuelta en nuevas' }[a]);
      return cerrarHoja();
    }
    const out = $('#ia-out', hoja);
    const perfil = S.config.perfil || '';
    if (a === 'brecha') {
      out.innerHTML = '<p class="cargando">Comparando con tu expediente…</p>';
      const texto = await traerDetalle();
      let r = null, aviso = '';
      if (iaLocal().groq.key || iaLocal().gemini.key) r = await brecha(o, texto, perfil, resumenExpediente()).catch((err) => { aviso = `La IA falló (${err.message.slice(0, 60)}). `; return null; });
      const b = brechaHTML(r ? r.requisitos : brechaLocal([o.titulo, o.resumen, texto].join('\n')), r ? r.por : `${aviso}Revisión básica por palabras, sin IA. Confirma con las bases.`, esc);
      out.innerHTML = b.html;
      if ($('#al-plan', out)) $('#al-plan', out).onclick = async (ev) => { ev.target.disabled = true; const n = await alPlan(b.acciones, o.titulo); toast(n ? `${n} ${n === 1 ? 'acción agregada' : 'acciones agregadas'} a Ruta › Metas` : 'Ya estaban en tu plan'); };
      return;
    }
    out.innerHTML = '<p class="cargando">Consultando a la IA…</p>';
    try {
      if (a === 'ia') {
        const r = await analizar(o, await traerDetalle(), perfil);
        const lista = (t, xs) => (xs?.length ? `<b>${t}</b><ul>${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
        out.innerHTML = `<div class="iabox"><p><b style="color:${colorPuntaje(r.puntaje)}">${esc(r.puntaje)}/100</b> · ${esc(r.veredicto || '')}</p>
          ${lista('Fortalezas', r.fortalezas)}${lista('Brechas', r.brechas)}${lista('Para postular mejor', r.consejos)}${lista('Averigua antes', r.preguntas)}
          <p class="pie mono">${esc(r.por)}</p></div>`;
      } else {
        const r = await carta(o, await traerDetalle(), perfil);
        out.innerHTML = `<div class="iabox"><pre class="carta">${esc(r.texto)}</pre><button class="btn" id="copiar">Copiar carta</button><p class="pie mono">${esc(r.por)}</p></div>`;
        $('#copiar', out).onclick = async () => { await navigator.clipboard.writeText(r.texto).catch(() => {}); toast('Carta copiada'); };
      }
    } catch (err) {
      out.innerHTML = `<p class="error">${esc(err.message)}</p>`;
    }
  };
}

function abrirHoja(html) {
  const h = $('#hoja');
  h.innerHTML = `<div class="hj"><button class="cerrar" aria-label="Cerrar">✕</button>${html}</div>`;
  h.classList.add('on');
  history.pushState({ hoja: 1 }, '');
  return h;
}

function cerrarHoja() {
  const h = $('#hoja');
  if (!h.classList.contains('on')) return;
  h.classList.remove('on');
  if (history.state?.hoja) history.back();
}
window.addEventListener('popstate', () => $('#hoja').classList.remove('on'));

// ---------- fuentes ----------
async function pintarFuentes() {
  const v = $('#vista-fuentes');
  v.innerHTML = '<p class="cargando">Cargando estado del buscador…</p>';
  try {
    const [corridas, meta] = await Promise.all([api.corridas(), api.meta()]);
    const m = Object.fromEntries((meta || []).map((x) => [x.clave, x]));
    const u = corridas[0];
    const tg = m.telegram_chat_id ? `<span class="ok">Conectado</span>` : `<span class="warn">Sin conectar: escribe /start a tu bot</span>`;
    const filas = u ? Object.entries(u.resumen.fuentes || {}).map(([k, x]) => `<tr><td>${x.ok ? '<span class="ok">●</span>' : '<span class="err">●</span>'}</td><td>${esc(k)}</td><td class="mono r">${x.n}</td></tr>${x.error ? `<tr class="e"><td></td><td colspan="2">${esc(x.error)}</td></tr>` : ''}`).join('') : '';
    v.innerHTML = `<section class="box">
        <h2>Última búsqueda</h2>
        ${u ? `<p class="mono">${fecha(u.inicio)} · ${new Date(u.inicio).toLocaleDateString('es-PE', { day: '2-digit', month: 'short' })}, ${hora(u.inicio)}</p>${atrasada(u.inicio) ? '<p class="warn">Está atrasada: debería correr cada 3 horas.</p>' : ''}
        <div class="kpis"><div><b>${u.resumen.leidas}</b><span>leídas</span></div><div><b>${u.resumen.candidatas}</b><span>calzan</span></div><div><b>${u.resumen.nuevas}</b><span>nuevas</span></div><div><b>${u.resumen.alertas}</b><span>alertas</span></div></div>
        <p>IA: ${u.resumen.evaluadas_ia ? `${u.resumen.evaluadas_ia} evaluadas` : u.resumen.ia === false ? '<span class="warn">sin claves en GitHub</span>' : u.resumen.nuevas ? '<span class="warn">no respondió</span>' : 'lista, sin ofertas nuevas que evaluar'} · Avisos: ${u.resumen.alertas ? `Telegram ${esc(u.resumen.telegram || '-')}, push ${esc(u.resumen.push || '-')}` : 'ninguno que enviar'}</p>` : '<p>El buscador todavía no ha corrido.</p>'}
        <p>Telegram: ${tg}</p>
      </section>
      ${u ? `<section class="box"><h2>Fuentes</h2><table class="tb">${filas}</table></section>` : ''}
      ${u?.resumen.errores?.length ? `<section class="box"><h2>Errores</h2><ul class="mono peq">${u.resumen.errores.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
      <section class="box"><h2>Bolsas privadas</h2>
        <p class="peq">Computrabajo, Bumeran, Indeed y LinkedIn bloquean lectores automáticos, así que el buscador no las revisa. Ábrelas aquí y activa sus alertas propias con las mismas búsquedas.</p>
        <div class="acc">${[
          ['Computrabajo · HSE Loreto', 'https://pe.computrabajo.com/trabajo-de-hse-en-loreto'],
          ['Computrabajo · Supervisor HSE', 'https://pe.computrabajo.com/trabajo-de-supervisor-hse'],
          ['Computrabajo · Seguridad de procesos', 'https://pe.computrabajo.com/trabajo-de-ingeniero-de-seguridad-de-procesos'],
          ['Bumeran · HSE', 'https://www.bumeran.com.pe/empleos-busqueda-hse.html'],
          ['Indeed · HSE Perú', 'https://pe.indeed.com/jobs?q=supervisor+hse&l=Per%C3%BA'],
          ['LinkedIn · HSE Perú', 'https://www.linkedin.com/jobs/search/?keywords=HSE%20hidrocarburos&location=Per%C3%BA'],
        ].map(([t, u]) => `<button class="btn" data-ext="${u}">${t} ↗</button>`).join('')}</div>
      </section>
      <section class="box"><h2>Historial</h2><table class="tb mono">${corridas.map((c) => `<tr><td>${new Date(c.inicio).toLocaleString('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td><td class="r">${c.resumen.nuevas} nuevas</td><td class="r">${c.resumen.alertas} alertas</td></tr>`).join('')}</table></section>`;
  } catch (e) {
    v.innerHTML = `<p class="error">No se pudo leer el estado: ${esc(e.message)}</p>`;
  }
}

// ---------- ajustes ----------
const lineasDe = (arr) => (arr || []).join('\n');
const deLineas = (t) => t.split(/\n|,/).map((s) => s.trim()).filter(Boolean);

function selectorModelo(id, lista, actual) {
  const otro = actual && !lista.includes(actual);
  return `<select id="${id}-sel">${lista.map((m) => `<option ${m === actual ? 'selected' : ''}>${m}</option>`).join('')}<option value="__otro" ${otro ? 'selected' : ''}>Otro…</option></select>
    <input type="text" id="${id}-txt" placeholder="Escribe el nombre exacto del modelo" value="${otro ? esc(actual) : ''}" ${otro ? '' : 'hidden'}>`;
}
const leerModelo = (id) => ($(`#${id}-sel`).value === '__otro' ? $(`#${id}-txt`).value.trim() : $(`#${id}-sel`).value);

function pintarAjustes() {
  const c = S.config;
  const ia = c.ia || {};
  const loc = iaLocal();
  const f = c.fuentes || {};
  const pushOk = 'serviceWorker' in navigator && 'PushManager' in window;
  $('#vista-ajustes').innerHTML = `
  <section class="box"><h2>Conexión</h2>
    <label class="lbl">Clave de la app <small>(sincroniza estados y ajustes entre tu iPhone y tu Xiaomi)</small></label>
    <div class="fila"><input type="password" id="k" value="${esc(clave.get())}" placeholder="Pega aquí tu clave" autocomplete="off"><button class="btn" id="k-ok">Guardar</button></div>
    <p class="peq" id="k-est"></p>
    <label class="lbl">Notificaciones en este equipo</label>
    ${pushOk ? `<button class="btn" id="push">🔔 Activar notificaciones push</button><p class="peq">En iPhone primero agrega la app a la pantalla de inicio desde Safari.</p>`
      : `<p class="peq">${NATIVO ? 'En el APK las alertas llegan por Telegram.' : 'Este navegador no admite notificaciones push. Usa Telegram.'}</p>`}
  </section>
  <section class="box"><h2>Tu perfil</h2>
    <p class="peq">La IA del buscador compara cada oferta con este texto. Incluye tus brechas para que te avise si te falta algún requisito.</p>
    <textarea id="perfil" rows="9">${esc(c.perfil || '')}</textarea>
  </section>
  <section class="box"><h2>Qué buscar</h2>
    <label class="lbl">Palabras fuertes <small>(una por línea; pesan más en el título)</small></label><textarea id="fuerte" rows="5">${esc(lineasDe(c.fuerte))}</textarea>
    <label class="lbl">Palabras de apoyo</label><textarea id="medio" rows="4">${esc(lineasDe(c.medio))}</textarea>
    <label class="lbl">Excluir si el título dice</label><textarea id="excluir" rows="4">${esc(lineasDe(c.excluir))}</textarea>
    <label class="lbl">Zonas preferidas</label><textarea id="zonas" rows="3">${esc(lineasDe(c.zonas_preferidas))}</textarea>
    <label class="lbl">Empresas del sector <small>(busca sus avisos en Computrabajo)</small></label><textarea id="empresas" rows="3">${esc(lineasDe(c.empresas))}</textarea>
    <label class="lbl">Páginas a vigilar <small>(URL de "trabaja con nosotros" de empresas, una por línea)</small></label><textarea id="urls" rows="3" placeholder="https://…">${esc(lineasDe(c.urls_vigilar))}</textarea>
    <label class="lbl">Avisarme desde <b id="ua-v">${c.umbral_alerta ?? 65}</b>/100</label><input type="range" id="ua" min="40" max="95" step="5" value="${c.umbral_alerta ?? 65}">
    <label class="lbl">Guardar en el panel desde <b id="ug-v">${c.umbral_guardar ?? 30}</b>/100</label><input type="range" id="ug" min="15" max="60" step="5" value="${c.umbral_guardar ?? 30}">
    <label class="lbl">Fuentes</label>
    <label class="sw"><input type="checkbox" id="f-estado" ${f.estado !== false ? 'checked' : ''}> Estado (SUNAFIL, OEFA, OSINERGMIN y demás)</label>
    <label class="sw"><input type="checkbox" id="f-privado" ${f.privado !== false ? 'checked' : ''}> Bolsas privadas que permiten lectura (trabajando.pe)</label>
    <label class="sw"><input type="checkbox" id="f-empresas" ${f.empresas !== false ? 'checked' : ''}> Empresas y páginas vigiladas</label>
  </section>
  <section class="box"><h2>IA del buscador</h2>
    <p class="peq">Usa las claves GROQ_API_KEY y GEMINI_API_KEY guardadas en los secretos de GitHub.</p>
    <label class="lbl">Proveedor</label>
    <select id="ia-prov"><option value="groq" ${ia.proveedor !== 'gemini' && ia.proveedor !== 'ambos' ? 'selected' : ''}>Groq primero, Gemini de respaldo</option><option value="gemini" ${ia.proveedor === 'gemini' ? 'selected' : ''}>Gemini primero, Groq de respaldo</option><option value="ambos" ${ia.proveedor === 'ambos' ? 'selected' : ''}>Los dos y promedio</option></select>
    <label class="lbl">Modelo Groq</label>${selectorModelo('mg', MODELOS_GROQ, ia.groq_modelo || MODELOS_GROQ[0])}
    <label class="lbl">Modelo Gemini</label>${selectorModelo('mm', MODELOS_GEMINI, ia.gemini_modelo || MODELOS_GEMINI[0])}
    <label class="lbl">Máximo de ofertas evaluadas por búsqueda</label><input type="text" inputmode="numeric" id="ia-max" value="${ia.max_por_corrida ?? 25}">
  </section>
  <button class="btn main ancho" id="guardar-cfg">Guardar ajustes del buscador</button>
  <section class="box"><h2>IA en este teléfono</h2>
    <p class="peq">Para "Analizar con IA" y "Carta de presentación". Las claves quedan solo en este equipo.</p>
    <label class="lbl">Proveedor</label><select id="l-prov"><option value="groq" ${loc.proveedor !== 'gemini' ? 'selected' : ''}>Groq</option><option value="gemini" ${loc.proveedor === 'gemini' ? 'selected' : ''}>Gemini</option></select>
    <label class="lbl">Clave Groq</label><input type="password" id="l-gk" value="${esc(loc.groq.key)}" placeholder="gsk_…" autocomplete="off">
    <label class="lbl">Modelo Groq</label>${selectorModelo('lg', MODELOS_GROQ, loc.groq.modelo)}
    <label class="lbl">Clave Gemini</label><input type="password" id="l-mk" value="${esc(loc.gemini.key)}" placeholder="AIza…" autocomplete="off">
    <label class="lbl">Modelo Gemini</label>${selectorModelo('lm', MODELOS_GEMINI, loc.gemini.modelo)}
    <button class="btn" id="guardar-loc">Guardar en este teléfono</button>
  </section>
  <section class="box"><h2>App</h2>
    <label class="sw"><input type="checkbox" id="vib" ${vibrarOn() ? 'checked' : ''}> Vibración al tocar</label>
    <p class="mono peq" id="ver">Versión web ${VERSION_WEB}</p>
    ${NATIVO ? '<button class="btn" id="buscar-act">Buscar actualización del APK</button>' : ''}
  </section>`;

  const v = $('#vista-ajustes');
  v.querySelectorAll('select[id$="-sel"]').forEach((s) => s.addEventListener('change', () => { $(`#${s.id.replace('-sel', '-txt')}`).hidden = s.value !== '__otro'; }));
  $('#ua').oninput = (e) => ($('#ua-v').textContent = e.target.value);
  $('#ug').oninput = (e) => ($('#ug-v').textContent = e.target.value);
  $('#vib').onchange = (e) => localStorage.setItem('vib', e.target.checked ? '1' : '0');
  $('#k-ok').onclick = async () => {
    clave.set($('#k').value);
    $('#k-est').textContent = 'Verificando…';
    const ok = clave.get() && (await api.claveValida().catch(() => false));
    $('#k-est').innerHTML = ok ? '<span class="ok">Clave correcta. Sincronizando…</span>' : '<span class="err">Clave incorrecta</span>';
    if (ok) sincronizar(true);
    $('#aviso-clave').hidden = Boolean(clave.get());
  };
  if ($('#push')) $('#push').onclick = activarPush;
  if ($('#buscar-act')) $('#buscar-act').onclick = () => revisarActualizacion(true);
  $('#guardar-loc').onclick = () => {
    localStorage.setItem('ia_proveedor', $('#l-prov').value);
    localStorage.setItem('ia_groq_key', $('#l-gk').value.trim());
    localStorage.setItem('ia_gemini_key', $('#l-mk').value.trim());
    localStorage.setItem('ia_groq_modelo', leerModelo('lg'));
    localStorage.setItem('ia_gemini_modelo', leerModelo('lm'));
    toast('IA del teléfono guardada');
  };
  $('#guardar-cfg').onclick = async () => {
    const nuevo = {
      ...S.config,
      perfil: $('#perfil').value.trim(),
      fuerte: deLineas($('#fuerte').value), medio: deLineas($('#medio').value), excluir: deLineas($('#excluir').value),
      zonas_preferidas: deLineas($('#zonas').value), empresas: deLineas($('#empresas').value),
      urls_vigilar: deLineas($('#urls').value).filter((u) => /^https?:\/\//.test(u)),
      umbral_alerta: Number($('#ua').value), umbral_guardar: Number($('#ug').value),
      fuentes: { estado: $('#f-estado').checked, privado: $('#f-privado').checked, empresas: $('#f-empresas').checked },
      ia: { proveedor: $('#ia-prov').value, groq_modelo: leerModelo('mg'), gemini_modelo: leerModelo('mm'), max_por_corrida: Math.max(0, Math.min(60, Number($('#ia-max').value) || 25)) },
    };
    try {
      await api.guardarConfig(nuevo);
      S.config = nuevo;
      await kv.set('config', nuevo);
      toast('Ajustes guardados. Se aplican en la próxima búsqueda');
    } catch (e) {
      toast(clave.get() ? e.message : 'Primero guarda la clave de la app');
    }
  };
  if (NATIVO) App.getInfo().then((i) => ($('#ver').textContent = `APK ${i.version} (build ${i.build}) · web ${VERSION_WEB}`)).catch(() => {});
}

// ---------- push (PWA) ----------
function b64aUint8(b64) {
  const p = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function activarPush() {
  if (!clave.get()) return toast('Primero guarda la clave de la app');
  try {
    const permiso = await Notification.requestPermission();
    if (permiso !== 'granted') return toast('Permiso de notificaciones denegado');
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64aUint8(VAPID_PUBLICA) }));
    const disp = /iPhone|iPad/.test(navigator.userAgent) ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'Navegador';
    await api.guardarPush(sub.toJSON(), disp);
    toast('Notificaciones activadas en este equipo');
  } catch (e) {
    toast(`No se pudo activar: ${e.message}`);
  }
}

// ---------- actualización del APK sin desinstalar ----------
async function revisarActualizacion(manual = false) {
  if (!NATIVO) return;
  try {
    const [info, ult] = await Promise.all([App.getInfo(), ultimaVersionApk()]);
    const actual = Number(info.build) || 0;
    if (ult && ult.code > actual) {
      const b = $('#act');
      b.innerHTML = `<span>Nueva versión ${esc(ult.nombre || ult.code)} disponible</span><button class="btn main" id="act-ir">Actualizar</button><button class="x" aria-label="Más tarde">✕</button>`;
      b.hidden = false;
      $('#act-ir').onclick = () => { toast('Se descarga el APK. Ábrelo y toca "Actualizar": tus datos se mantienen', 6000); abrirExterno(ult.url); };
      $('.x', b).onclick = () => (b.hidden = true);
    } else if (manual) {
      toast(ult ? 'Ya tienes la última versión' : 'No encontré versiones publicadas');
    }
  } catch {
    if (manual) toast('No se pudo revisar la versión');
  }
}

// ---------- arranque ----------
function eventos() {
  document.querySelector('nav.tabs').onclick = (e) => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    S.tab = b.dataset.tab;
    window.scrollTo({ top: 0 });
    pintar();
  };
  $('#lista').onclick = (e) => { const c = e.target.closest('.card'); if (c) abrirDetalle(c.dataset.id); };
  $('#vista-fuentes').onclick = (e) => { const b = e.target.closest('[data-ext]'); if (b) abrirExterno(b.dataset.ext); };
  $('#vista-ruta').onclick = (e) => { const b = e.target.closest('[data-ext]'); if (b) abrirExterno(b.dataset.ext); else clicRuta(e); };
  $('#sync').onclick = () => sincronizar(true);
  $('#q').oninput = (e) => { S.filtro.q = e.target.value; pintarLista(); };
  $('#filtros').onclick = (e) => {
    const ch = e.target.closest('.chip');
    if (!ch) return;
    if (ch.dataset.sector) { S.filtro.sector = ch.dataset.sector; document.querySelectorAll('[data-sector]').forEach((x) => x.classList.toggle('on', x === ch)); }
    if (ch.dataset.desc !== undefined) { S.filtro.verDescartadas = !S.filtro.verDescartadas; ch.classList.toggle('on', S.filtro.verDescartadas); }
    pintarLista();
  };
  $('#min').onchange = (e) => { S.filtro.min = Number(e.target.value); localStorage.setItem('min', e.target.value); pintarLista(); };
  $('#orden').onchange = (e) => { S.filtro.orden = e.target.value; pintarLista(); };
  $('#aviso-clave').onclick = () => { S.tab = 'ajustes'; pintar(); };
  window.addEventListener('online', () => { S.online = true; sincronizar(); });
  window.addEventListener('offline', () => { S.online = false; pintar(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - new Date(S.sincronizado || 0) > 10 * 60e3) { sincronizar(); revisarActualizacion(); }
  });
}

async function iniciar() {
  const m = location.hash.match(/k=([\w-]+)/);
  if (m) { clave.set(m[1]); history.replaceState(null, '', location.pathname); }
  S.filtro.min = Number(localStorage.getItem('min') || 40);
  $('#min').value = String(S.filtro.min);
  eventos();
  await cargarCache().catch(() => {});
  await iniciarRuta({ $, esc, toast, abrirHoja, cerrarHoja }).catch(() => {});
  pintar();
  await sincronizar();
  const o = location.hash.match(/o=([0-9a-f]+)/);
  if (o) abrirDetalle(o[1]);
  revisarActualizacion();
  setInterval(() => revisarActualizacion(), 6 * 3600e3);
  setInterval(pintarSub, 60e3);
  if (!NATIVO && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        nw?.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            const b = $('#act');
            b.innerHTML = '<span>Hay una versión nueva del panel</span><button class="btn main" id="act-ir">Recargar</button>';
            b.hidden = false;
            $('#act-ir').onclick = () => location.reload();
          }
        });
      });
    }).catch(() => {});
  }
}

iniciar();
