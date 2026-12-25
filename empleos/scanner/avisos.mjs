// Alertas: Telegram (iPhone y Xiaomi a la vez) y notificaciones push de la PWA.
import webpush from 'web-push';
import { leerMeta, guardarMeta, suscripcionesPush } from './db.mjs';

const APP_URL = 'https://juancnr25.github.io/Mirador-Satelital/empleos/';
export const VAPID_PUBLICA = process.env.VAPID_PUBLIC_KEY || 'BIIuj8MR80dPEz6uxoEoS6pDyDUjNR4wkex7Y8cdfEQxF3fkZBVfo5hOHHugItGJNt3N2LcM9CIJ4ajM9RYN3OM';

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function tg(metodo, cuerpo) {
  const token = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const r = await fetch(`https://api.telegram.org/bot${token}/${metodo}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(20000),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(`Telegram ${metodo}: ${j.description || r.status}`);
  return j.result;
}

// Busca el chat: secreto, luego el guardado. Solo si no hay ninguno adopta al último que escribió /start:
// así otra persona que encuentre el bot no puede quedarse con tus avisos.
async function chatId(resumen) {
  if (process.env.TELEGRAM_CHAT_ID) return process.env.TELEGRAM_CHAT_ID.trim();
  const guardado = await leerMeta('telegram_chat_id').catch(() => null);
  if (guardado?.valor) return guardado.valor;
  const updates = await tg('getUpdates', { limit: 50, allowed_updates: ['message'] }).catch((e) => { console.log('getUpdates: ' + e.message); return []; });
  const ultimo = [...updates].reverse().find((u) => u.message?.chat?.type === 'private');
  if (!ultimo) return null;
  const id = String(ultimo.message.chat.id);
  await guardarMeta('telegram_chat_id', id);
  await tg('sendMessage', {
    chat_id: id, parse_mode: 'HTML',
    text: `✅ <b>Buscador de empleos conectado.</b>\nTe aviso aquí cuando salga una oferta que calce con tu perfil.\nTambién puedes enviarme el enlace de una oferta: la evalúo en la próxima búsqueda.\n\nPanel: ${APP_URL}`,
  }).catch(() => {});
  resumen.telegram = 'conectado';
  return id;
}

// Enlaces que JC le manda al bot (LinkedIn, Bumeran, WhatsApp): entran a la búsqueda como una fuente más.
export async function enlacesDelBot(resumen) {
  const nada = { ofertas: [], hasta: 0 };
  if (!process.env.TELEGRAM_BOT_TOKEN) return nada;
  const id = await chatId(resumen).catch(() => null);
  if (!id) return nada;
  const updates = await tg('getUpdates', { limit: 100, allowed_updates: ['message'] }).catch(() => []);
  const out = [];
  for (const u of updates) {
    const m = u.message;
    if (String(m?.chat?.id) !== String(id)) continue;
    const t = m.text || m.caption || '';
    const oculto = [...(m.entities || []), ...(m.caption_entities || [])].find((e) => e.type === 'text_link')?.url;
    const url = (t.match(/https?:\/\/[^\s<>"]+/) || [])[0] || oculto;
    if (!url) continue;
    const L = t.replace(/https?:\/\/\S+/g, ' ').split('\n').map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => x.length > 3);
    out.push({ fuente: 'Enviada por ti', sector: 'privado', titulo: (L[0] || '').slice(0, 200), entidad: '', lugar: '', sueldo: '', contrato: '', cierre: '', publicado: '', url: url.replace(/[).,]+$/, ''), resumen: L.slice(1).join(' ').slice(0, 500), detalle: t.length > 200 ? t.slice(0, 4000) : '', propia: true });
  }
  return { ofertas: out, hasta: updates.length ? updates[updates.length - 1].update_id + 1 : 0 };
}
export const confirmarBot = (hasta) => (hasta ? tg('getUpdates', { offset: hasta, limit: 1 }).catch(() => {}) : null);

const dm = (f) => (/^\d{4}-/.test(f || '') ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : f);
const icono = (o) => (o.puntaje >= 80 ? '🟢' : o.puntaje >= 65 ? '🟠' : '⚪');
function lineaOferta(o) {
  const datos = [o.entidad, o.lugar, o.sueldo, o.contrato].filter(Boolean).map(esc).join(' · ');
  const sector = o.sector === 'estado' ? '🏛️ Estado' : o.sector === 'empresa' ? '🏭 Empresa' : '💼 Privado';
  return `${icono(o)} <b>${esc(o.titulo)}</b>\n${datos}\n${sector} · Puntaje <b>${o.puntaje}/100</b>${o.cierre ? ` · Cierra: ${esc(dm(o.cierre))}` : ''}${o.motivo ? `\n<i>${esc(o.motivo)}</i>` : ''}\n<a href="${esc(o.url)}">Ver oferta</a> · <a href="${APP_URL}#o=${o.id}">Abrir en la app</a>`;
}

export async function avisarTelegram(ofertas, resumen, { primeraVez = false, total = 0 } = {}) {
  if (!process.env.TELEGRAM_BOT_TOKEN) { resumen.telegram = 'sin token'; return; }
  const id = await chatId(resumen);
  if (!id) { resumen.telegram = 'falta escribir /start al bot'; return; }
  if (!ofertas.length) return;
  const enviar = (text) => tg('sendMessage', { chat_id: id, parse_mode: 'HTML', disable_web_page_preview: true, text });
  if (ofertas.length <= 3 && !primeraVez) {
    for (const o of ofertas) await enviar(lineaOferta(o));
    resumen.telegram = `enviadas ${ofertas.length}`;
    return;
  }
  // Varias a la vez van en un solo mensaje: una ráfaga de avisos termina silenciada.
  const lista = ofertas.slice(0, 12);
  const renglon = (o) => `${icono(o)} <b>${o.puntaje}</b> <a href="${esc(o.url)}">${esc(o.titulo.slice(0, 110))}</a>\n     ${[o.entidad, o.lugar, o.cierre && `cierra ${dm(o.cierre)}`].filter(Boolean).map(esc).join(' · ').slice(0, 160)}`;
  await enviar(`🔎 <b>${ofertas.length} ofertas nuevas para ti</b>${primeraVez ? ` (guardé ${total} en el panel)` : ''}\n\n${lista.map(renglon).join('\n')}${ofertas.length > lista.length ? `\n\n…y ${ofertas.length - lista.length} más.` : ''}\n\n<a href="${APP_URL}">Abrir Empleos JC</a>`);
  resumen.telegram = `enviadas ${ofertas.length} en un mensaje`;
}

export async function avisarTexto(texto, resumen) {
  if (!process.env.TELEGRAM_BOT_TOKEN) return;
  const id = await chatId(resumen).catch(() => null);
  if (id) await tg('sendMessage', { chat_id: id, parse_mode: 'HTML', disable_web_page_preview: true, text: texto }).catch(() => {});
}

export async function avisarPush(ofertas, resumen) {
  const privada = (process.env.VAPID_PRIVATE_KEY || "").trim();
  if (!privada) { resumen.push = 'sin VAPID_PRIVATE_KEY'; return; }
  if (!ofertas.length) return;
  webpush.setVapidDetails(APP_URL, VAPID_PUBLICA, privada);
  const subs = await suscripcionesPush();
  const top = ofertas[0];
  const payload = JSON.stringify({
    title: ofertas.length === 1 ? `Empleo ${top.puntaje}/100: ${top.titulo}` : `${ofertas.length} empleos nuevos para ti`,
    body: ofertas.length === 1 ? [top.entidad, top.lugar].filter(Boolean).join(' · ') : ofertas.slice(0, 3).map((o) => `• ${o.titulo}`).join('\n'),
    url: ofertas.length === 1 ? `${APP_URL}#o=${top.id}` : APP_URL,
    tag: 'empleos',
  });
  let ok = 0;
  for (const s of subs) {
    try { await webpush.sendNotification(s.sub, payload, { TTL: 86400 }); ok++; } catch (e) { resumen.errores.push(`push ${s.dispositivo || ''}: ${e.statusCode || e.message}`); }
  }
  resumen.push = `enviadas ${ok}/${subs.length}`;
}
