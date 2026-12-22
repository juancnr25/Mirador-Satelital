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

// Busca el chat: secreto, luego lo guardado, luego el último /start que recibió el bot.
async function chatId(resumen) {
  if (process.env.TELEGRAM_CHAT_ID) return process.env.TELEGRAM_CHAT_ID;
  const guardado = await leerMeta('telegram_chat_id').catch(() => null);
  const yo = await tg('getMe', {}).catch((e) => ({ error: e.message }));
  console.log(`Telegram bot: ${yo.username ? '@' + yo.username : 'token rechazado (' + (yo.error || '?') + ')'}`);
  const updates = await tg('getUpdates', { limit: 50, allowed_updates: ['message'] }).catch((e) => { console.log('getUpdates: ' + e.message); return []; });
  console.log(`Telegram mensajes pendientes: ${updates.length}`);
  const ultimo = [...updates].reverse().find((u) => u.message?.chat?.id);
  if (ultimo) {
    const id = String(ultimo.message.chat.id);
    if (id !== guardado?.valor) {
      await guardarMeta('telegram_chat_id', id);
      await tg('sendMessage', {
        chat_id: id, parse_mode: 'HTML',
        text: `✅ <b>Buscador de empleos conectado.</b>\nTe aviso aquí cuando salga una oferta que calce con tu perfil (revisa cada 3 horas).\n\nPanel: ${APP_URL}`,
      }).catch(() => {});
      resumen.telegram = 'conectado';
    }
    await tg('getUpdates', { offset: ultimo.update_id + 1, limit: 1 }).catch(() => {});
    return id;
  }
  return guardado?.valor || null;
}

function lineaOferta(o) {
  const datos = [o.entidad, o.lugar, o.sueldo, o.contrato].filter(Boolean).map(esc).join(' · ');
  const sector = o.sector === 'estado' ? '🏛️ Estado' : o.sector === 'empresa' ? '🏭 Empresa' : '💼 Privado';
  return `${o.puntaje >= 80 ? '🟢' : '🟠'} <b>${esc(o.titulo)}</b>\n${datos}\n${sector} · Puntaje <b>${o.puntaje}/100</b>${o.cierre ? ` · Cierra: ${esc(o.cierre)}` : ''}${o.motivo ? `\n<i>${esc(o.motivo)}</i>` : ''}\n<a href="${esc(o.url)}">Ver oferta</a>`;
}

export async function avisarTelegram(ofertas, resumen, { primeraVez = false, total = 0 } = {}) {
  if (!process.env.TELEGRAM_BOT_TOKEN) { resumen.telegram = 'sin token'; return; }
  const id = await chatId(resumen);
  if (!id) { resumen.telegram = 'falta escribir /start al bot'; return; }
  if (!ofertas.length) return;
  const lista = ofertas.slice(0, primeraVez ? 5 : 10);
  if (primeraVez) {
    await tg('sendMessage', { chat_id: id, parse_mode: 'HTML', disable_web_page_preview: true,
      text: `🔎 <b>Primera búsqueda lista:</b> guardé ${total} ofertas en el panel. Te muestro las ${lista.length} con mejor puntaje.\n${APP_URL}` });
  }
  for (const o of lista) {
    await tg('sendMessage', { chat_id: id, parse_mode: 'HTML', disable_web_page_preview: true, text: lineaOferta(o) });
  }
  if (ofertas.length > lista.length) {
    await tg('sendMessage', { chat_id: id, parse_mode: 'HTML', disable_web_page_preview: true,
      text: `…y ${ofertas.length - lista.length} ofertas más sobre tu umbral. Míralas en el panel: ${APP_URL}` });
  }
  resumen.telegram = `enviadas ${lista.length}`;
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
