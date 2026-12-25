// Supabase (ofertas, estados, ajustes, push) y GitHub (versión del APK).
import { SUPABASE_URL, SUPABASE_KEY, REPO, TAG_APK } from './config.js';

export const clave = {
  get: () => localStorage.getItem('empleos_clave') || '',
  set: (k) => localStorage.setItem('empleos_clave', k.trim()),
};

// La clave viaja en todos los pedidos: la base decide qué exige clave y qué no.
async function rest(path, { method = 'GET', body, prefer } = {}) {
  const headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };
  if (prefer) headers.Prefer = prefer;
  if (clave.get()) headers['x-empleos-key'] = clave.get();
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout ? AbortSignal.timeout(25000) : undefined });
  const t = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}

const CAMPOS = 'id,fuente,sector,titulo,entidad,lugar,sueldo,contrato,cierre,publicado,url,resumen,puntaje,puntaje_kw,motivo,faltantes,ia,encontrado';

export const api = {
  ofertas: () => rest(`empleos_ofertas?select=${CAMPOS}&order=encontrado.desc&limit=600`),
  detalle: async (id) => (await rest(`empleos_ofertas?select=detalle&id=eq.${id}`))?.[0]?.detalle || '',
  // Devuelve null si ya existía.
  agregarOferta: async (o) => (await rest('empleos_ofertas?on_conflict=id', { method: 'POST', body: [o], prefer: 'resolution=ignore-duplicates,return=representation' }))?.[0] || null,
  estados: () => rest('empleos_estado?select=*', {}),
  guardarEstado: (e) => rest('empleos_estado?on_conflict=oferta_id', { method: 'POST', body: [e], prefer: 'resolution=merge-duplicates,return=minimal' }),
  config: async () => (await rest('empleos_config?id=eq.1&select=data,actualizado'))?.[0] || { data: {} },
  guardarConfig: async (data) => {
    const r = await rest('empleos_config?id=eq.1', { method: 'PATCH', body: { data, actualizado: new Date().toISOString() }, prefer: 'return=representation' });
    if (!r?.length) throw new Error('La clave de la app no es válida');
  },
  claveValida: async () => {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/empleos_ok`, { method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', 'x-empleos-key': clave.get() }, body: '{}' });
    return r.ok && (await r.json()) === true;
  },
  ruta: () => rest('empleos_ruta?select=*&limit=1000', {}),
  guardarRuta: (filas) => rest('empleos_ruta?on_conflict=id', { method: 'POST', body: filas, prefer: 'resolution=merge-duplicates,return=minimal' }),
  meta: () => rest('empleos_meta?select=clave,valor,actualizado'),
  corridas: () => rest('empleos_runs?select=inicio,resumen&order=id.desc&limit=8'),
  guardarPush: (sub, dispositivo) => rest('empleos_push?on_conflict=endpoint', { method: 'POST', body: [{ endpoint: sub.endpoint, sub, dispositivo }], prefer: 'resolution=merge-duplicates,return=minimal' }),
};

// Última versión del APK publicada en Releases. La API de GitHub permite CORS.
export async function ultimaVersionApk() {
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/${TAG_APK}`, { headers: { Accept: 'application/vnd.github+json' } });
  if (!r.ok) return null;
  const j = await r.json();
  const code = Number((j.body || '').match(/versionCode=(\d+)/)?.[1] || 0);
  const nombre = (j.body || '').match(/versionName=([\w.]+)/)?.[1] || '';
  const apk = (j.assets || []).find((a) => a.name.endsWith('.apk'));
  return code && apk ? { code, nombre, url: apk.browser_download_url, fecha: j.published_at } : null;
}
