// Recordatorios en el teléfono (solo APK): cierre de lo que guardaste y próximos pasos de tus postulaciones.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { sumarDias } from '../scanner/puntaje.mjs';

export const NATIVO = Capacitor.isNativePlatform();
export const recOn = () => localStorage.getItem('recordar') === '1';
const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) % 2000000000; };
const alas = (f, h) => new Date(`${f}T${String(h).padStart(2, '0')}:00:00`);

// items: [{ id, titulo, cierre, etapa, proximo: { fecha, texto } }]. Separado para poder probarlo.
export function planear(items, ahora = Date.now()) {
  const out = [];
  for (const x of items) {
    if (x.cierre && x.etapa === 'por') {
      out.push({ k: `c1${x.id}`, at: alas(sumarDias(x.cierre, -1), 18), title: 'Cierra mañana', body: x.titulo, o: x.id });
      out.push({ k: `c0${x.id}`, at: alas(x.cierre, 8), title: 'Cierra hoy', body: x.titulo, o: x.id });
    }
    if (x.proximo?.fecha && x.etapa !== 'cerrada') out.push({ k: `p${x.id}`, at: alas(x.proximo.fecha, 8), title: x.proximo.texto || 'Próximo paso', body: x.titulo, o: x.id });
  }
  return out.filter((n) => n.at.getTime() > ahora).sort((a, b) => a.at - b.at).slice(0, 40);
}
export async function programar(items) {
  if (!NATIVO || !recOn()) return 0;
  try {
    const { notifications } = await LocalNotifications.getPending();
    if (notifications.length) await LocalNotifications.cancel({ notifications: notifications.map(({ id }) => ({ id })) });
    const l = planear(items);
    if (l.length) await LocalNotifications.schedule({ notifications: l.map((n) => ({ id: hash(n.k), title: n.title, body: n.body, schedule: { at: n.at, allowWhileIdle: true }, extra: { o: n.o } })) });
    return l.length;
  } catch { return 0; }
}
export async function activarRecordatorios(si) {
  if (si) {
    const p = await LocalNotifications.requestPermissions();
    if (p.display !== 'granted') return false;
  } else {
    const { notifications } = await LocalNotifications.getPending();
    if (notifications.length) await LocalNotifications.cancel({ notifications: notifications.map(({ id }) => ({ id })) });
  }
  localStorage.setItem('recordar', si ? '1' : '0');
  return true;
}
export function alTocar(abrir) {
  if (NATIVO) LocalNotifications.addListener('localNotificationActionPerformed', (e) => e.notification?.extra?.o && abrir(e.notification.extra.o));
}

// Texto que otra app comparte con Empleos JC ("Compartir > Empleos JC").
const Compartir = registerPlugin('Compartir');
export async function alCompartir(fn) {
  if (NATIVO) {
    const tomar = async () => { const r = await Compartir.tomar().catch(() => null); if (r?.texto) fn(r.texto); };
    Compartir.addListener('llego', tomar);
    return tomar();
  }
  const p = new URLSearchParams(location.search);
  const t = [p.get('titulo'), p.get('texto'), p.get('enlace')].filter(Boolean).join('\n');
  if (t) { history.replaceState(null, '', location.pathname + location.hash); fn(t); }
}
