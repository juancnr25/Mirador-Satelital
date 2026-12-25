// Ruta profesional: metas con requisitos oficiales, expediente, brecha por convocatoria y banco de preguntas.
// Los datos viven en IndexedDB y se sincronizan con empleos_ruta, que solo se lee con la clave de la app.
import { rutaLocal } from './store.js';
import { api, clave } from './api.js';
import { BANCO, REVISADO, sm2, fechaLocal } from './banco.js';

export const METAS = [
  { id: 'sunafil', nombre: 'Inspector auxiliar SUNAFIL', nota: 'Requisitos de la convocatoria publicada el 29/12/2025, con inscripción desde el 6 de enero de 2026. Confirma los del próximo concurso en sus bases.',
    fuente: 'https://elperuano.pe/noticia/286043-eres-profesional-sunafil-ofrece-12-plazas-de-inspector-auxiliar-inicia-tu-postulacion', portal: 'https://aplicativosweb10.sunafil.gob.pe/si.convocatoria/',
    req: [['titulo', 'Título profesional universitario'], ['exp', 'Dos años de experiencia profesional, con constancias'], ['curso', 'Diplomado o curso de especialización en legislación laboral o SST'],
      ['nac', 'Nacionalidad peruana'], ['salud', 'Buen estado de salud física y mental'], ['disp', 'Disponibilidad para turnos, feriados y traslado en la región'], ['conoc', 'Conocimientos: norma sociolaboral, inspección, SST, ética y derecho sancionador']] },
  { id: 'auditor', nombre: 'Auditor del SGSST (MTPE)', nota: 'Requisitos del art. 5 del D.S. 014-2013-TR. El 5.8 es el que más tiempo toma: suma auditorías con certificado que indique fechas y horas.',
    fuente: 'https://busquedas.elperuano.pe/dispositivo/NL/1031708-2',
    req: [['dni', '5.1 Copia del DNI'], ['ruc', '5.2 Copia de la ficha RUC'], ['recibo', '5.3 Copia de recibo de agua, luz o teléfono'], ['titulo', '5.4 Copia certificada del título profesional'], ['cip', '5.5 Constancia de habilitación del colegio'],
      ['cv', '5.6 Currículum documentado'], ['exp5', '5.7 Cinco años de experiencia en la profesión'], ['aud', '5.8 Cuatro años auditando, dos en SST o sistemas integrados, con 160 h de campo'], ['sig', '5.9 Curso de Sistemas Integrados de Gestión, copia certificada']] },
];
const EST = { pend: ['?', 'Por verificar'], ok: ['✓', 'Lo tengo'], falta: ['✕', 'Me falta'] };
const TIPOS = { titulo: 'Título o grado', curso: 'Curso o diplomado', trabajo: 'Constancia de trabajo', auditoria: 'Auditoría realizada', habil: 'Habilitación', otro: 'Otro' };

const M = new Map();
let H = null; // utilidades que entrega main.js
let sub = 'metas';
let ses = null;

export async function iniciarRuta(h) { H = h; for (const r of await rutaLocal.todos()) M.set(r.id, r); }
const vivos = (tipo) => [...M.values()].filter((r) => r.tipo === tipo && !r.borrado);
async function guardar(id, tipo, data, borrado = false) {
  const r = { id, tipo, data, borrado, actualizado: new Date().toISOString() };
  M.set(id, r);
  await rutaLocal.guardar(r);
  if (clave.get()) api.guardarRuta([r]).catch(() => {});
}
// Datos sueltos que otras pantallas guardan con el mismo sistema (seguimiento de postulaciones: "s:<oferta>").
export const dato = (id) => { const r = M.get(id); return r && !r.borrado ? r.data : null; };
export const ponerDato = (id, data) => guardar(id, 'hito', data);
export const porRepasar = () => { const hoy = fechaLocal(); return BANCO.filter((q) => { const r = M.get(`q:${q.id}`); return r && r.data.vence <= hoy; }).length; };
export const preguntasNuevas = () => BANCO.filter((q) => !M.get(`q:${q.id}`)).length;
export const verSub = (k) => { sub = k; };
export async function sincronizarRuta() {
  if (!clave.get()) return;
  const rem = new Map((await api.ruta()).map((r) => [r.id, r]));
  for (const r of rem.values()) {
    const l = M.get(r.id);
    if (!l || new Date(r.actualizado) > new Date(l.actualizado)) { M.set(r.id, r); await rutaLocal.guardar(r); }
  }
  const subir = [...M.values()].filter((l) => !rem.has(l.id) || new Date(l.actualizado) > new Date(rem.get(l.id).actualizado));
  // Una clave inválida devuelve cero filas y rechaza la escritura: los datos quedan locales.
  if (subir.length) await api.guardarRuta(subir);
}

// ---------- expediente ----------
export const docs = () => vivos('doc').map((r) => ({ id: r.id, ...r.data }));
const mesesDe = (d) => {
  if (!d.desde) return [];
  const [y1, m1] = d.desde.split('-').map(Number); const [y2, m2] = (d.hasta || fechaLocal().slice(0, 7)).split('-').map(Number);
  const out = []; for (let k = y1 * 12 + m1; k <= y2 * 12 + m2; k++) out.push(k); return out;
};
// Cuenta meses únicos: dos trabajos a la vez no suman doble.
export const mesesExp = (l) => new Set(l.flatMap(mesesDe)).size;
const anios = (m) => (m < 12 ? `${m} ${m === 1 ? 'mes' : 'meses'}` : `${Math.floor(m / 12)} a ${m % 12} m`);
const diasPara = (f) => Math.round((new Date(`${f}T12:00:00`) - new Date(`${fechaLocal()}T12:00:00`)) / 864e5);

export function resumenExpediente() {
  return docs().map((d) => `- ${TIPOS[d.tipo] || d.tipo}: ${d.nombre}${d.inst ? ` (${d.inst})` : ''}${d.horas ? `, ${d.horas} h` : ''}${d.desde ? `, ${d.desde} a ${d.hasta || 'la fecha'}` : ''}${d.tengo ? ', documento en mano' : ', sin documento a la mano'}${d.nota ? `. ${d.nota}` : ''}`).join('\n');
}

// ---------- pantalla ----------
export function pintarRuta() {
  const { $, esc } = H;
  const v = $('#vista-ruta');
  const hoy = fechaLocal();
  const pend = BANCO.filter((q) => { const r = M.get(`q:${q.id}`); return r && r.data.vence <= hoy; }).length;
  v.innerHTML = `<div class="chips seg3">${[['metas', 'Metas'], ['exp', 'Expediente'], ['est', `Estudiar${pend ? ` · ${pend}` : ''}`]].map(([k, t]) => `<button class="chip ${sub === k ? 'on' : ''}" data-r="sub" data-k="${k}">${t}</button>`).join('')}</div>
    ${sub === 'metas' ? vMetas(esc) : sub === 'exp' ? vExp(esc) : vEst(esc)}`;
}

function vMetas(esc) {
  const plan = vivos('hito').filter((r) => r.id.startsWith('p:')).sort((a, b) => (a.data.hecho ? 1 : 0) - (b.data.hecho ? 1 : 0) || a.actualizado.localeCompare(b.actualizado));
  return METAS.map((m) => {
    const st = m.req.map(([k]) => M.get(`m:${m.id}:${k}`)?.data.estado || 'pend');
    const ok = st.filter((x) => x === 'ok').length;
    return `<section class="box"><h2>${m.nombre}</h2><p class="mono">${ok} de ${m.req.length} listos</p><div class="barra"><i style="width:${(ok / m.req.length) * 100}%"></i></div>
      <ul class="req">${m.req.map(([k, t], i) => { const n = M.get(`m:${m.id}:${k}`)?.data.nota; return `<li><button class="est e-${st[i]}" data-r="req" data-id="m:${m.id}:${k}" aria-label="${esc(t)}: ${EST[st[i]][1]}">${EST[st[i]][0]}</button><span>${esc(t)}<small>${EST[st[i]][1]}${n ? `. ${esc(n)}` : ''}</small></span></li>`; }).join('')}</ul>
      <p class="peq">${m.nota}</p><div class="acc">${m.portal ? `<button class="btn cyan" data-ext="${m.portal}">Portal de postulación ↗</button>` : ''}<button class="btn" data-ext="${m.fuente}">Ver fuente ↗</button></div></section>`;
  }).join('') + `<section class="box"><h2>Plan para cerrar brechas</h2>
    ${plan.length ? `<ul class="req">${plan.map((r) => `<li class="${r.data.hecho ? 'hecho' : ''}"><button class="est e-${r.data.hecho ? 'ok' : 'pend'}" data-r="plan" data-id="${esc(r.id)}" aria-label="${r.data.hecho ? 'Marcar pendiente' : 'Marcar hecho'}">${r.data.hecho ? '✓' : ''}</button><span>${esc(r.data.texto)}${r.data.de ? `<small>${esc(r.data.de)}</small>` : ''}</span><button class="quita" data-r="planx" data-id="${esc(r.id)}" aria-label="Quitar">✕</button></li>`).join('')}</ul>` : '<p class="peq">Abre una oferta, toca "Mi brecha" y agrega aquí lo que te falta.</p>'}
    <div class="fila"><input type="text" id="plan-t" placeholder="Agregar una acción" maxlength="300"><button class="btn" data-r="planadd">Agregar</button></div></section>`;
}

function vExp(esc) {
  const l = docs().sort((a, b) => (b.desde || b.fecha || '').localeCompare(a.desde || a.fecha || ''));
  const cur = l.filter((d) => d.tipo === 'curso'); const trab = l.filter((d) => d.tipo === 'trabajo');
  const horas = cur.filter((d) => d.tengo).reduce((s, d) => s + (Number(d.horas) || 0), 0);
  const aud = l.filter((d) => d.tipo === 'auditoria' && d.tengo);
  const vencen = l.filter((d) => d.vence && diasPara(d.vence) <= 60);
  return `<section class="box"><h2>Lo que puedes demostrar</h2><div class="kpis k3"><div><b>${anios(mesesExp(trab.filter((d) => d.tengo)))}</b><span>experiencia</span></div><div><b>${horas}</b><span>horas de cursos</span></div><div><b>${aud.reduce((s, d) => s + (Number(d.horas) || 0), 0)}</b><span>horas auditando</span></div></div>
      <p class="peq">Cuenta solo lo que tiene documento en mano. Los trabajos necesitan fechas para sumar.</p>
      ${vencen.map((d) => `<p class="warn">${esc(d.nombre)}: ${diasPara(d.vence) < 0 ? 'venció' : 'vence'} el ${d.vence.split('-').reverse().join('/')}</p>`).join('')}
      <button class="btn main ancho" data-r="nuevo">Agregar documento</button></section>
    ${l.length ? l.map((d) => `<article class="card" data-r="doc" data-id="${esc(d.id)}"><div class="cb"><h3>${esc(d.nombre)}</h3><p class="ent">${esc([TIPOS[d.tipo], d.inst].filter(Boolean).join(' · '))}</p>
      <p class="mt"><span class="${d.tengo ? 'ok' : 'warn'}">${d.tengo ? 'Documento en mano' : 'Falta ubicar el documento'}</span>${d.horas ? `<span class="mono">${esc(d.horas)} h</span>` : ''}${d.desde ? `<span class="mono">${esc(d.desde)} a ${esc(d.hasta || 'hoy')}</span>` : ''}</p>${d.nota ? `<p class="mot">${esc(d.nota)}</p>` : ''}</div></article>`).join('') : '<p class="vacio">Tu expediente está vacío.</p>'}`;
}

function abrirDoc(id) {
  const { $, esc, abrirHoja, cerrarHoja, toast } = H;
  const d = id ? docs().find((x) => x.id === id) : { tipo: 'curso' };
  if (!d) return;
  const h = abrirHoja(`<h2>${id ? 'Editar documento' : 'Nuevo documento'}</h2>
    <label class="lbl" for="d-tipo">Tipo</label><select id="d-tipo">${Object.entries(TIPOS).map(([k, t]) => `<option value="${k}" ${d.tipo === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <label class="lbl" for="d-nombre">Nombre o cargo</label><input type="text" id="d-nombre" maxlength="200" value="${esc(d.nombre || '')}">
    <label class="lbl" for="d-inst">Institución o empresa</label><input type="text" id="d-inst" maxlength="200" value="${esc(d.inst || '')}">
    <div class="dos"><div><label class="lbl" for="d-desde">Desde</label><input type="month" id="d-desde" value="${esc(d.desde || '')}"></div><div><label class="lbl" for="d-hasta">Hasta</label><input type="month" id="d-hasta" value="${esc(d.hasta || '')}"></div>
      <div><label class="lbl" for="d-horas">Horas</label><input type="text" inputmode="numeric" id="d-horas" value="${esc(d.horas || '')}"></div><div><label class="lbl" for="d-vence">Vence</label><input type="date" id="d-vence" value="${esc(d.vence || '')}"></div></div>
    <p class="peq">Deja "Hasta" vacío si sigues ahí.</p>
    <label class="sw"><input type="checkbox" id="d-tengo" ${d.tengo ? 'checked' : ''}> Tengo el documento en mano</label>
    <label class="lbl" for="d-nota">Nota <small>(dónde está guardado, qué falta pedir)</small></label><textarea id="d-nota" rows="2" maxlength="500">${esc(d.nota || '')}</textarea>
    <p class="peq">No escribas aquí tu número de DNI ni datos de cuentas.</p>
    <div class="acc"><button class="btn main" data-d="ok">Guardar</button>${id ? '<button class="btn" data-d="borrar">Eliminar</button>' : ''}</div>`);
  let seguro = false;
  h.onclick = async (e) => {
    if (e.target === h || e.target.closest('.cerrar')) return cerrarHoja();
    const b = e.target.closest('[data-d]'); if (!b) return;
    if (b.dataset.d === 'borrar') {
      if (!seguro) { seguro = true; b.textContent = 'Toca otra vez para eliminar'; return; }
      await guardar(id, 'doc', {}, true);
    } else {
      const g = (k) => $(`#d-${k}`).value.trim();
      if (!g('nombre')) return toast('Escribe el nombre');
      if (g('hasta') && g('desde') > g('hasta')) return toast('"Hasta" es anterior a "Desde"');
      if (g('horas') && !/^\d+$/.test(g('horas'))) return toast('Escribe las horas solo con números');
      await guardar(id || `d:${crypto.randomUUID()}`, 'doc', { tipo: g('tipo'), nombre: g('nombre'), inst: g('inst'), desde: g('desde'), hasta: g('hasta'), horas: g('horas'), vence: g('vence'), tengo: $('#d-tengo').checked, nota: g('nota') });
      toast('Documento guardado');
    }
    cerrarHoja(); pintarRuta();
  };
}

// ---------- estudiar ----------
function vEst(esc) {
  const hoy = fechaLocal();
  if (ses) return vPregunta(esc);
  const p = BANCO.map((q) => ({ q, d: M.get(`q:${q.id}`)?.data }));
  const vencidas = p.filter((x) => x.d && x.d.vence <= hoy).length; const nuevas = p.filter((x) => !x.d).length; const firmes = p.filter((x) => x.d?.int >= 21).length;
  const n = Math.min(10, vencidas + Math.min(5, nuevas));
  const normas = [...new Set(BANCO.map((q) => q.norma))];
  return `<section class="box"><h2>Sesión de hoy</h2><div class="kpis k3"><div><b>${vencidas}</b><span>por repasar</span></div><div><b>${nuevas}</b><span>sin ver</span></div><div><b>${firmes}</b><span>firmes</span></div></div>
      ${n ? `<button class="btn main ancho" data-r="empezar">Empezar ${n} ${n === 1 ? 'pregunta' : 'preguntas'}</button>` : '<p>Terminaste lo de hoy. Vuelve mañana.</p>'}
      <p class="peq">Lo que fallas vuelve mañana. Lo que dominas se espacia cada vez más.</p></section>
    <section class="box"><h2>Avance por norma</h2>${normas.map((k) => { const l = p.filter((x) => x.q.norma === k); const v = l.filter((x) => x.d); const f = v.reduce((s, x) => s + x.d.fallas, 0); const t = v.reduce((s, x) => s + x.d.vistas, 0);
      return `<p class="norma"><span>${k}</span><span class="mono">${v.length}/${l.length} vistas${t ? ` · ${Math.round((1 - f / t) * 100)} % acierto` : ''}</span></p><div class="barra"><i style="width:${(v.length / l.length) * 100}%"></i></div>`; }).join('')}
      <p class="peq">${BANCO.length} preguntas revisadas en ${REVISADO}. Antes de un examen, confirma que la norma no haya cambiado.</p></section>`;
}
const mezclar = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
function empezar() {
  const hoy = fechaLocal(); const d = (q) => M.get(`q:${q.id}`)?.data;
  const venc = BANCO.filter((q) => d(q)?.vence <= hoy).sort((a, b) => d(a).vence.localeCompare(d(b).vence));
  ses = { cola: [...venc, ...mezclar(BANCO.filter((q) => !d(q))).slice(0, 5)].slice(0, 10), i: 0, bien: 0, sel: null };
  siguiente();
}
function siguiente() { const q = ses.cola[ses.i]; ses.sel = null; if (q) ses.ops = mezclar(q.ops); }
function vPregunta(esc) {
  const q = ses.cola[ses.i];
  if (!q) return `<section class="box"><h2>Sesión terminada</h2><p class="fin mono">${ses.bien} de ${ses.cola.length}</p><button class="btn main ancho" data-r="cerrar">Listo</button></section>`;
  const r = ses.sel !== null; const bien = r && ses.sel === q.ops[0];
  return `<section class="box"><p class="peq mono">${ses.i + 1} de ${ses.cola.length} · ${q.norma}</p><p class="preg">${esc(q.q)}</p>
    <div class="ops">${ses.ops.map((o, i) => `<button data-r="op" data-i="${i}" ${r ? 'disabled' : ''} class="${r && o === q.ops[0] ? 'bien' : r && o === ses.sel ? 'mal' : ''}">${esc(o)}</button>`).join('')}</div>
    ${r ? `<p class="${bien ? 'ok' : 'err'}">${bien ? 'Correcto.' : 'Incorrecto. La respuesta está en verde.'}</p><p class="mot">${esc(q.exp)}</p>
      <div class="acc">${bien ? '<button class="btn" data-r="cal" data-c="3">Me costó</button><button class="btn main" data-r="cal" data-c="4">Bien</button><button class="btn" data-r="cal" data-c="5">Fácil</button>' : '<button class="btn main" data-r="cal" data-c="1">Siguiente</button>'}</div>` : ''}
    <button class="btn salir" data-r="cerrar">Salir</button></section>`;
}

export async function clicRuta(e) {
  const b = e.target.closest('[data-r]'); if (!b) return;
  const { r: a, id, k } = b.dataset;
  if (a === 'sub') sub = k;
  else if (a === 'req') { const o = M.get(id)?.data || {}; const orden = ['pend', 'ok', 'falta']; await guardar(id, 'hito', { ...o, estado: orden[(orden.indexOf(o.estado || 'pend') + 1) % 3] }); }
  else if (a === 'plan') { const o = M.get(id).data; await guardar(id, 'hito', { ...o, hecho: !o.hecho }); }
  else if (a === 'planx') await guardar(id, 'hito', {}, true);
  else if (a === 'planadd') { const t = H.$('#plan-t').value.trim(); if (!t) return H.toast('Escribe la acción'); await alPlan([t], ''); }
  else if (a === 'nuevo') return abrirDoc(null);
  else if (a === 'doc') return abrirDoc(id);
  else if (a === 'empezar') empezar();
  else if (a === 'cerrar') ses = null;
  else if (a === 'op') { const q = ses.cola[ses.i]; ses.sel = ses.ops[Number(b.dataset.i)]; if (ses.sel === q.ops[0]) ses.bien++; }
  else if (a === 'cal') { const q = ses.cola[ses.i]; const c = Number(b.dataset.c); ses.i++; siguiente(); pintarRuta(); await guardar(`q:${q.id}`, 'repaso', sm2(M.get(`q:${q.id}`)?.data, c, fechaLocal())); return; }
  pintarRuta();
}

export async function alPlan(textos, de) {
  const ya = new Set(vivos('hito').filter((r) => r.id.startsWith('p:')).map((r) => r.data.texto));
  let n = 0;
  for (const t of textos.map((x) => String(x).trim().slice(0, 300)).filter(Boolean)) if (!ya.has(t)) { ya.add(t); await guardar(`p:${crypto.randomUUID()}`, 'hito', { texto: t, de, hecho: false }); n++; }
  return n;
}

// ---------- brecha sin IA: detecta requisitos frecuentes en el texto y los cruza con el expediente ----------
export function brechaLocal(texto) {
  const n = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const t = n(texto); const l = docs(); const con = (re) => l.find((d) => re.test(n(`${d.nombre} ${d.nota || ''}`)));
  const out = [];
  const add = (requisito, d, siNo) => out.push({ requisito, estado: d ? (d.tengo ? 'cumple' : 'dudoso') : 'falta', evidencia: d ? d.nombre : '', accion: d ? (d.tengo ? '' : `Ubica el documento: ${d.nombre}`) : siNo });
  const ex = [...t.matchAll(/(\d{1,2})\s*(?:\)\s*)?anos?[^.;\n]{0,60}experiencia|experiencia[^.;\n]{0,60}?(\d{1,2})\s*(?:\)\s*)?anos?/g)].map((m) => Number(m[1] || m[2])).filter((x) => x > 0 && x < 30);
  if (ex.length) {
    const pide = Math.max(...ex); const m = mesesExp(l.filter((d) => d.tipo === 'trabajo' && d.tengo));
    out.push({ requisito: `${pide} ${pide === 1 ? 'año' : 'años'} de experiencia`, estado: m >= pide * 12 ? 'cumple' : 'dudoso', evidencia: `${anios(m)} con constancia en tu expediente`, accion: m >= pide * 12 ? '' : 'Completa fechas y constancias de trabajo en tu expediente' });
  }
  if (/titulo profesional|titulad/.test(t)) add('Título profesional', l.find((d) => d.tipo === 'titulo' && /titulo|ingenier/.test(n(d.nombre))), 'Registra tu título en el expediente');
  if (/colegiad|colegiatura|habilitacion profesional|habilitad/.test(t)) add('Colegiatura y habilitación', l.find((d) => d.tipo === 'habil'), 'Pide tu constancia de habilitación al CIP');
  if (/diplomado|especializacion/.test(t)) add('Diplomado o especialización', con(/diplomado|especializacion/), 'Llevar un diplomado de la materia que piden las bases');
  if (/maestria|magister/.test(t)) add('Maestría', con(/maestria|magister/), 'Revisa en las bases si la maestría es obligatoria o da puntaje');
  if (/auditor lider|lead auditor/.test(t)) add('Auditor líder', con(/auditor lider|lead auditor/), 'Certificarte como auditor líder ISO 45001');
  if (/ingles/.test(t)) add('Inglés', con(/ingles/), 'Rendir un examen que acredite tu nivel de inglés');
  if (/licencia de conducir|brevete/.test(t)) add('Licencia de conducir', con(/licencia de conducir|brevete/), 'Registra tu licencia o revisa la categoría que piden');
  return out;
}
export function brechaHTML(req, por, esc) {
  const E = { cumple: ['✓', 'ok', 'Cumples'], dudoso: ['?', 'pend', 'Por confirmar'], falta: ['✕', 'falta', 'Te falta'] };
  const l = req.map((r) => ({ ...r, estado: E[r.estado] ? r.estado : 'dudoso' }));
  const ac = l.filter((r) => r.estado !== 'cumple' && r.accion);
  return { acciones: ac.map((r) => r.accion), html: `<div class="iabox"><b>Tu brecha en esta oferta</b>${l.length ? `<ul class="req">${l.map((r) => `<li><i class="est e-${E[r.estado][1]}">${E[r.estado][0]}</i><span>${esc(r.requisito)}<small>${E[r.estado][2]}${r.evidencia ? `. ${esc(r.evidencia)}` : ''}${r.accion && r.estado !== 'cumple' ? `. ${esc(r.accion)}` : ''}</small></span></li>`).join('')}</ul>` : '<p>No encontré requisitos en el texto guardado. Abre la publicación y revisa las bases.</p>'}
    ${ac.length ? '<button class="btn main" id="al-plan">Agregar a mi plan</button>' : ''}<p class="pie mono">${esc(por)}</p></div>` };
}
