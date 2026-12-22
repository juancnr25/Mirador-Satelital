// Buscador de empleos de JC. Corre en GitHub Actions cada 3 horas.
import { leerConfig, idsExistentes, insertarOfertas, contarOfertas, ultimasCorridas, guardarCorrida, guardarMeta, leerMeta } from './db.mjs';
import { recorrer, leerCDT, leerCT, leerPT, leerTB, leerEnlaces, urlsEstado, urlsPrivadas, urlsEmpresas, urlsPT, urlsTB, idDe, detalle } from './fuentes.mjs';
import { puntuar } from './puntaje.mjs';
import { evaluar, iaDisponible } from './ia.mjs';
import { avisarTelegram, avisarPush, avisarTexto } from './avisos.mjs';

const SECO = process.env.DRY_RUN === '1';
const inicio = Date.now();
const resumen = { ia: iaDisponible(), fuentes: {}, leidas: 0, candidatas: 0, nuevas: 0, evaluadas_ia: 0, alertas: 0, errores: [], seco: SECO };

// GitHub atrasa o se salta ejecuciones programadas. El workflow lo intenta cada 30 min
// y aquí se descarta si la última búsqueda tiene menos de 2 h 30 min: así se cumple el ritmo de ~3 h.
if (process.env.GITHUB_EVENT_NAME === 'schedule') {
  const [ult] = await ultimasCorridas(1).catch(() => []);
  const min = ult ? (Date.now() - new Date(ult.inicio)) / 60000 : Infinity;
  if (min < 150) {
    console.log(`Última búsqueda hace ${Math.round(min)} min: todavía no toca.`);
    process.exit(0);
  }
}

const cfg = await leerConfig();
cfg.umbral_alerta ??= 65;
cfg.umbral_guardar ??= 30;
const f = cfg.fuentes || { estado: true, privado: true, empresas: true };

// 1. Leer fuentes
let todas = [];
if (f.estado !== false) {
  todas.push(...await recorrer(urlsEstado(), leerCDT, resumen, 'Estado'));
  todas.push(...await recorrer(urlsPT(), leerPT, resumen, 'Estado (perutrabajos)'));
}
if (f.privado !== false) todas.push(...await recorrer(urlsTB(), leerTB, resumen, 'trabajando.pe'));
// Computrabajo bloquea lectores automáticos desde servidores; queda apagado salvo que se active.
if (f.computrabajo === true) {
  todas.push(...await recorrer(urlsPrivadas(), (h) => leerCT(h, 'privado'), resumen, 'Computrabajo'));
  todas.push(...await recorrer(urlsEmpresas(cfg.empresas || []), (h) => leerCT(h, 'empresa'), resumen, 'Empresa'));
}
if (f.empresas !== false) {
  const vigilar = (cfg.urls_vigilar || []).filter((u) => /^https?:\/\//.test(u)).map((u) => [new URL(u).hostname, u]);
  todas.push(...await recorrer(vigilar, (h, u) => leerEnlaces(h, u), resumen, 'Web'));
}
resumen.leidas = todas.length;

// 2. Quitar duplicados y puntuar por palabras clave
const porId = new Map();
for (const o of todas) {
  o.id = idDe(o.url);
  if (!porId.has(o.id)) porId.set(o.id, o);
}
const candidatas = [];
for (const o of porId.values()) {
  const { kw, razon } = puntuar(o, cfg);
  o.puntaje_kw = kw;
  o.razon = razon;
  if (kw >= cfg.umbral_guardar) candidatas.push(o);
}
resumen.candidatas = candidatas.length;
if (SECO) {
  console.log(`Config: fuerte=${(cfg.fuerte || []).length} medio=${(cfg.medio || []).length} excluir=${(cfg.excluir || []).length} umbral=${cfg.umbral_guardar}`);
  const top = [...porId.values()].sort((a, b) => b.puntaje_kw - a.puntaje_kw).slice(0, 30);
  for (const o of top) console.log(`  ${String(o.puntaje_kw).padStart(3)} [${o.fuente}] ${o.titulo.slice(0, 90)} · ${o.razon || ''}`);
  const tb = [...porId.values()].filter((o) => o.fuente === 'trabajando.pe').slice(0, 8);
  for (const o of tb) console.log(`  tb: ${o.titulo.slice(0, 90)} | ${o.url}`);
}

// 3. Solo las que no están en la base
const existentes = candidatas.length ? await idsExistentes(candidatas.map((o) => o.id)) : new Set();
const nuevas = candidatas.filter((o) => !existentes.has(o.id)).sort((a, b) => b.puntaje_kw - a.puntaje_kw);
const totalPrevio = await contarOfertas();
const primeraVez = totalPrevio === 0;

// 4. IA sobre las mejores (con el detalle de la publicación)
const maxIA = Math.max(0, Number(cfg.ia?.max_por_corrida ?? 25));
const conIA = iaDisponible();
for (const [i, o] of nuevas.entries()) {
  o.puntaje = o.puntaje_kw;
  o.motivo = o.razon ? `Coincide: ${o.razon}` : '';
  if (i >= maxIA) continue;
  o.detalle = await detalle(o.url);
  if (/convocatoria concluida|ya no (esta|está) vigente|proceso (concluido|finalizado)|esta oferta (ha )?(caducado|expirado)/i.test(o.detalle)) { o.cerrada = true; continue; }
  if (!conIA) continue;
  const ev = await evaluar(o, cfg, resumen.errores);
  if (ev) {
    resumen.evaluadas_ia++;
    o.puntaje = Math.round(0.7 * ev.puntaje + 0.3 * o.puntaje_kw);
    o.motivo = ev.motivo;
    o.faltantes = ev.faltantes;
    o.ia = ev.ia;
  }
}

// 5. Guardar
const filas = nuevas.filter((o) => !o.cerrada).map((o) => ({
  id: o.id, fuente: o.fuente, sector: o.sector, titulo: o.titulo.slice(0, 380), entidad: o.entidad || null,
  lugar: o.lugar || null, sueldo: o.sueldo || null, contrato: o.contrato || null, cierre: o.cierre || null,
  publicado: o.publicado || null, url: o.url, resumen: o.resumen || null, detalle: o.detalle ? o.detalle.slice(0, 4000) : null,
  puntaje: o.puntaje, puntaje_kw: o.puntaje_kw, motivo: o.motivo || null, faltantes: o.faltantes || null, ia: o.ia || null,
}));
let insertadas = [];
if (!SECO && filas.length) insertadas = await insertarOfertas(filas);
resumen.nuevas = SECO ? filas.length : insertadas.length;

// 6. Avisar
const alertas = (SECO ? filas : insertadas).filter((o) => o.puntaje >= cfg.umbral_alerta).sort((a, b) => b.puntaje - a.puntaje);
resumen.alertas = alertas.length;
if (!SECO) {
  try { await avisarTelegram(alertas, resumen, { primeraVez, total: insertadas.length }); } catch (e) { resumen.errores.push(e.message); }
  try { await avisarPush(alertas, resumen); } catch (e) { resumen.errores.push(`push: ${e.message}`); }
}

// 7. Salud de las fuentes: aviso si una falla dos corridas seguidas (máximo uno al día)
const caidas = Object.entries(resumen.fuentes).filter(([, v]) => !v.ok).map(([k]) => k);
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

// Registro legible en el log de Actions
console.log('Fuentes:');
for (const [k, v] of Object.entries(resumen.fuentes)) console.log(`  ${v.ok ? 'OK ' : 'ERR'} ${String(v.n).padStart(3)}  ${k}${v.error ? `  (${v.error})` : ''}`);
if (iaDisponible() && process.env.PRUEBA_IA === '1') {
  try {
    const errs = [];
    const ev = await evaluar({ titulo: 'Supervisor HSE para Lote 95 – régimen 21x21', entidad: 'Ransa', lugar: 'Iquitos, Loreto', resumen: 'Ingeniero titulado y colegiado, 5 años en SSOMA en hidrocarburos.' }, cfg, errs);
    console.log(`Prueba IA: ${ev ? ev.puntaje + '/100 vía ' + ev.ia + ' · ' + ev.motivo.slice(0, 120) : 'sin respuesta'}${errs.length ? ' · errores: ' + errs.join(' | ').slice(0, 300) : ''}`);
  } catch (e) { console.log('Prueba IA falló: ' + e.message); }
}
console.log(`Leídas ${resumen.leidas} · candidatas ${resumen.candidatas} · nuevas ${resumen.nuevas} · IA ${resumen.evaluadas_ia} · alertas ${resumen.alertas} · ${resumen.segundos}s`);
console.log(`Telegram: ${resumen.telegram || '-'} · Push: ${resumen.push || '-'}`);
for (const o of nuevas.slice(0, 25)) console.log(`  [${String(o.puntaje).padStart(3)}|kw ${String(o.puntaje_kw).padStart(3)}] ${o.titulo} — ${o.entidad || ''} — ${o.lugar || ''}`);
if (SECO) {
  console.log('Diagnóstico (mejores puntajes por palabras clave, incluidas las ya guardadas):');
  for (const o of [...porId.values()].sort((a, b) => b.puntaje_kw - a.puntaje_kw).slice(0, 40)) console.log(`  kw ${String(o.puntaje_kw).padStart(3)} | ${o.titulo} — ${o.entidad || ''} — ${o.lugar || ''} | ${o.razon}`);
}
if (resumen.errores.length) console.log('Errores:\n  ' + resumen.errores.join('\n  '));
