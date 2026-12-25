// Buscador de empleos de JC. Corre en GitHub Actions; el ritmo lo marca `cada_min`.
import { leerConfig, idsExistentes, insertarOfertas, contarOfertas, recientes, ultimasCorridas, guardarCorrida, guardarMeta, leerMeta } from './db.mjs';
import * as F from './fuentes.mjs';
import { puntuar, huella, hoyLima, diasEntre, aFecha } from './puntaje.mjs';
import { evaluar, iaDisponible, buscarWeb, CONSULTAS_WEB } from './ia.mjs';
import { avisarTelegram, avisarPush, avisarTexto, enlacesDelBot, confirmarBot } from './avisos.mjs';

const SECO = process.env.DRY_RUN === '1';
const inicio = Date.now();
const HOY = hoyLima();
const DIAS_MAX = 40;            // un aviso privado más viejo que esto casi nunca sigue abierto
const LIMITE_IA = 13 * 60e3;    // el trabajo de GitHub se corta a los 25 min
const resumen = { ia: iaDisponible(), fuentes: {}, leidas: 0, candidatas: 0, nuevas: 0, evaluadas_ia: 0, pendientes: 0, vencidas: 0, repetidas: 0, alertas: 0, errores: [], seco: SECO };

// GitHub atrasa o se salta ejecuciones programadas. El workflow lo intenta cada 30 min
// y aquí se descarta si la última búsqueda es muy reciente.
if (process.env.GITHUB_EVENT_NAME === 'schedule') {
  const [ult] = await ultimasCorridas(1).catch(() => []);
  const min = ult ? (Date.now() - new Date(ult.inicio)) / 60000 : Infinity;
  if (min < 150) {
    console.log(`Última búsqueda hace ${Math.round(min)} min: todavía no toca.`);
    process.exit(0);
  }
}

const cfg = await leerConfig();
if (!cfg.perfil) { console.error('No se pudo leer el perfil: la base no reconoce al buscador o la configuración está vacía.'); process.exit(1); }
cfg.umbral_alerta ??= 65;
cfg.umbral_guardar ??= 30;
const f = cfg.fuentes || {};

// ---------- 1. Leer fuentes ----------
let todas = [];
let bot = { ofertas: [], hasta: 0 };
if (!SECO) {
  bot = await enlacesDelBot(resumen).catch(() => bot);
  if (bot.ofertas.length) resumen.fuentes['Enviadas por ti al bot'] = { ok: true, n: bot.ofertas.length };
  todas.push(...bot.ofertas);
}
const tareas = [];
if (f.estado !== false) {
  tareas.push(F.recorrer(F.urlsEstado(), F.leerCDT, resumen, 'Estado'));
  tareas.push(F.recorrer(F.urlsPT(), F.leerPT, resumen, 'Estado (perutrabajos)'));
}
if (f.privado !== false) {
  tareas.push(F.recorrer(F.urlsTO(), F.leerTO, resumen, 'trabajo.org'));
  tareas.push(F.recorrer(F.urlsTA(), F.leerTA, resumen, 'talent.com'));
  tareas.push(F.recorrer(F.urlsTB(), F.leerTB, resumen, 'trabajando.pe'));
}
if (f.web !== false && iaDisponible()) {
  // Dos consultas por corrida, rotando la lista: cubre todas en un día sin gastar el cupo gratuito.
  const turno = Math.floor(Date.now() / (3 * 3600e3)) % CONSULTAS_WEB.length;
  tareas.push(buscarWeb([0, 1].map((k) => CONSULTAS_WEB[(turno * 2 + k) % CONSULTAS_WEB.length]), resumen));
}
if (f.computrabajo === true) {
  tareas.push(F.recorrer(F.urlsPrivadas(), (h) => F.leerCT(h, 'privado'), resumen, 'Computrabajo'));
}
if (f.empresas !== false) {
  const vigilar = (cfg.urls_vigilar || []).filter((u) => /^https?:\/\//.test(u)).map((u) => [new URL(u).hostname, u]);
  tareas.push(F.recorrer(F.EMPRESAS_RSS, F.leerOCA, resumen, 'Empresa'));
  tareas.push(F.recorrer(F.EMPRESAS_WEB, (h, u) => F.leerEnlaces(h, u).map((o) => ({ ...o, entidad: 'Ransa' })), resumen, 'Empresa'));
  tareas.push(F.recorrer(vigilar, (h, u) => F.leerEnlaces(h, u), resumen, 'Web'));
}
for (const l of await Promise.all(tareas)) todas.push(...l);
resumen.leidas = todas.length;

// ---------- 2. Quitar repetidas, vencidas y lo que no calza ----------
const caduca = (o) => (aFecha(o.cierre, HOY) && aFecha(o.cierre, HOY) < HOY) || (o.sector !== 'estado' && o.publicado && diasEntre(o.publicado, HOY) > DIAS_MAX);
const porId = new Map();
for (const o of todas) {
  o.id = F.idDe(o.url);
  if (!porId.has(o.id)) porId.set(o.id, o);
}
const candidatas = [];
for (const o of porId.values()) {
  Object.assign(o, (({ kw, razon }) => ({ puntaje_kw: kw, razon }))(puntuar(o, cfg)));
  if (caduca(o)) { resumen.vencidas++; continue; }
  if (o.propia || o.puntaje_kw >= cfg.umbral_guardar) candidatas.push(o);
}
resumen.candidatas = candidatas.length;
const existentes = candidatas.length ? await idsExistentes(candidatas.map((o) => o.id)) : new Set();
const vistas = new Set((await recientes().catch(() => [])).map(huella).filter(Boolean));
const nuevas = [];
for (const o of candidatas.filter((x) => !existentes.has(x.id)).sort((a, b) => (b.propia ? 1 : 0) - (a.propia ? 1 : 0) || b.puntaje_kw - a.puntaje_kw)) {
  const h = huella(o);
  if (h && vistas.has(h)) { resumen.repetidas++; continue; }
  if (h) vistas.add(h);
  nuevas.push(o);
}
const totalPrevio = await contarOfertas();
const primeraVez = totalPrevio === 0;

// ---------- 3. Leer cada aviso y evaluarlo con IA ----------
const maxIA = Math.min(SECO ? 8 : 60, Math.max(0, Number(cfg.ia?.max_por_corrida ?? 25)));
const conIA = iaDisponible() && maxIA > 0;
let intentos = 0;
for (const o of nuevas) {
  o.puntaje = o.puntaje_kw;
  o.motivo = o.razon ? `Coincide: ${o.razon}` : '';
  // Lo que no alcanza turno no se guarda: queda para la próxima búsqueda y así toda oferta llega evaluada.
  if (conIA && (intentos >= maxIA || Date.now() - inicio > LIMITE_IA)) { o.pendiente = true; resumen.pendientes++; continue; }
  const d = await F.detalle(o.url);
  if (o.propia && !o.titulo) o.titulo = (d.titulo || d.pagina || decodeURIComponent(new URL(o.url).pathname.split('/').filter(Boolean).pop() || o.url).replace(/[-_]+/g, ' ')).slice(0, 200);
  o.entidad ||= d.entidad || '';
  o.lugar ||= d.lugar || '';
  o.sueldo ||= d.sueldo || '';
  o.cierre ||= d.cierre || '';
  o.publicado ||= d.publicado || '';
  if ((d.texto || '').length > (o.detalle || '').length) o.detalle = d.texto;
  if (/convocatoria concluida|ya no (esta|está) (vigente|disponible)|proceso (concluido|finalizado)|(oferta|empleo) (ha |ya )?(caducad|expirad|finaliz|no est)/i.test(o.detalle || '')) o.cerrada = true;
  if (!o.propia && (o.cerrada || caduca(o))) { o.cerrada = true; resumen.vencidas++; continue; }
  const r = puntuar(o, cfg);
  if (!o.propia && r.excluida) { o.cerrada = true; continue; }
  o.puntaje_kw = Math.max(o.puntaje_kw, r.kw);
  if (r.razon) o.motivo = `Coincide: ${r.razon}`;
  o.puntaje = o.puntaje_kw;
  if (!conIA) continue;
  intentos++;
  const ev = await evaluar(o, cfg, resumen.errores);
  if (!ev) { o.sinIA = true; continue; }
  resumen.evaluadas_ia++;
  o.puntaje = Math.round(0.85 * ev.puntaje + 0.15 * o.puntaje_kw);
  o.motivo = ev.motivo;
  o.faltantes = ev.faltantes;
  o.ia = ev.ia;
}
// Si la IA respondió a otras, las que fallaron esperan a la próxima. Si no respondió a ninguna, se guardan con el puntaje por reglas.
for (const o of nuevas) if (o.sinIA && resumen.evaluadas_ia && !o.propia) { o.pendiente = true; resumen.pendientes++; }

// ---------- 4. Guardar ----------
const filas = nuevas.filter((o) => !o.cerrada && !o.pendiente && (o.titulo || '').length >= 3).map((o) => ({
  id: o.id, fuente: o.fuente, sector: o.sector, titulo: o.titulo.slice(0, 380), entidad: o.entidad || null,
  lugar: o.lugar || null, sueldo: o.sueldo || null, contrato: o.contrato || null, cierre: aFecha(o.cierre, HOY) || o.cierre || null,
  publicado: o.publicado || null, url: o.url, resumen: o.resumen || null, detalle: o.detalle ? o.detalle.slice(0, 4000) : null,
  puntaje: o.puntaje, puntaje_kw: o.puntaje_kw, motivo: o.motivo || null, faltantes: o.faltantes || null, ia: o.ia || null,
}));
let insertadas = [];
if (!SECO && filas.length) insertadas = await insertarOfertas(filas);
if (!SECO) await confirmarBot(bot.hasta);
resumen.nuevas = SECO ? filas.length : insertadas.length;

// ---------- 5. Avisar ----------
const propias = new Set(nuevas.filter((o) => o.propia).map((o) => o.id));
const alertas = (SECO ? filas : insertadas).filter((o) => o.puntaje >= cfg.umbral_alerta || propias.has(o.id)).sort((a, b) => b.puntaje - a.puntaje);
resumen.alertas = alertas.length;
if (!SECO) {
  try { await avisarTelegram(alertas, resumen, { primeraVez, total: insertadas.length }); } catch (e) { resumen.errores.push(e.message); }
  try { await avisarPush(alertas, resumen); } catch (e) { resumen.errores.push(`push: ${e.message}`); }
}

// ---------- 6. Salud de las fuentes ----------
// Avisa si una falla dos corridas seguidas (máximo uno al día). La búsqueda web rota, por eso no cuenta.
const caidas = Object.entries(resumen.fuentes).filter(([k, v]) => !v.ok && !k.startsWith('Búsqueda web')).map(([k]) => k);
if (!SECO && caidas.length) {
  const previas = await ultimasCorridas(1).catch(() => []);
  const antes = previas[0]?.resumen?.fuentes || {};
  const repetidas = caidas.filter((k) => antes[k] && !antes[k].ok);
  const ultimoAviso = await leerMeta('telegram_avisos').catch(() => null);
  const hace = ultimoAviso ? Date.now() - Date.parse(ultimoAviso.actualizado) : Infinity;
  if (repetidas.length && hace > 86400000) {
    await avisarTexto(`⚠️ <b>Fuentes sin respuesta en las dos últimas búsquedas:</b>\n${repetidas.map((k) => `• ${k}: ${resumen.fuentes[k].error}`).join('\n')}\nEl resto sigue funcionando.`, resumen);
    await guardarMeta('telegram_avisos', new Date().toISOString()).catch(() => {});
  }
}

resumen.segundos = Math.round((Date.now() - inicio) / 1000);
resumen.errores = resumen.errores.slice(0, 20);
if (!SECO) await guardarCorrida(resumen).catch((e) => console.error('No se guardó la corrida:', e.message));

// ---------- registro legible en Actions ----------
console.log('Fuentes:');
for (const [k, v] of Object.entries(resumen.fuentes)) console.log(`  ${v.ok ? 'OK ' : 'ERR'} ${String(v.n).padStart(3)}  ${k}${v.error ? `  (${v.error})` : ''}`);
console.log(`Leídas ${resumen.leidas} · candidatas ${resumen.candidatas} · repetidas ${resumen.repetidas} · vencidas ${resumen.vencidas} · nuevas ${resumen.nuevas} · IA ${resumen.evaluadas_ia} · pendientes ${resumen.pendientes} · alertas ${resumen.alertas} · ${resumen.segundos}s`);
console.log(`Telegram: ${resumen.telegram || '-'} · Push: ${resumen.push || '-'}`);
for (const o of nuevas.slice(0, 60)) console.log(`  [${String(o.puntaje ?? 0).padStart(3)}|kw ${String(o.puntaje_kw).padStart(3)}]${o.cerrada ? ' CERRADA' : o.pendiente ? ' PENDIENTE' : ''} ${o.titulo} — ${o.entidad || '?'} — ${o.lugar || '?'} — cierra ${o.cierre || '?'} — pub ${o.publicado || '?'} (${o.fuente}) ${o.razon || ''}`);
if (SECO) {
  console.log('Lo que leyó la IA:');
  for (const o of nuevas.filter((x) => x.ia).slice(0, 8)) console.log(`  ${o.puntaje} ${o.titulo.slice(0, 60)} | ${(o.detalle || '').length} caracteres | ${(o.detalle || '').replace(/\s+/g, ' ').slice(0, 220)}`);
  console.log('Quedaron cerca (no pasan el umbral):');
  for (const o of [...porId.values()].filter((x) => x.puntaje_kw < cfg.umbral_guardar && x.puntaje_kw > 14).sort((a, b) => b.puntaje_kw - a.puntaje_kw).slice(0, 25)) console.log(`  kw ${String(o.puntaje_kw).padStart(3)} | ${o.titulo} — ${o.entidad || ''} — ${o.lugar || ''} | ${o.razon} | ${(o.resumen || '').slice(0, 110)}`);
}
if (resumen.errores.length) console.log('Errores:\n  ' + resumen.errores.join('\n  '));
