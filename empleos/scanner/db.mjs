// Acceso a Supabase por REST con la clave publicable. Las reglas RLS limitan lo que puede hacer.
import { createHash } from 'node:crypto';

export const SUPABASE_URL = process.env.SUPABASE_URL || 'https://ogtulnjjvqhnbirpbozc.supabase.co';
export const SUPABASE_KEY = process.env.SUPABASE_KEY || 'sb_publishable_skyLtCcjbkWt6Ngs29875A_fux44WVb';

// Identidad del buscador: se deriva de un secreto que ya existe en GitHub, así no hay que crear otro.
// Solo tiene efecto si su huella está registrada en empleos_clave; mientras tanto la base la ignora.
const secreto = (process.env.VAPID_PRIVATE_KEY || '').trim();
const sha = (s) => createHash('sha256').update(s).digest('hex');
const ROBOT = secreto ? sha(`empleos-robot:${secreto}`) : '';

async function rest(path, { method = 'GET', body, headers = {} } = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(ROBOT ? { 'x-empleos-key': ROBOT } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`Supabase ${method} ${path.split('?')[0]}: ${r.status} ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : null;
}

export async function leerConfig() {
  const filas = await rest('empleos_config?id=eq.1&select=data');
  return filas?.[0]?.data || {};
}

export async function idsExistentes(ids) {
  const vistos = new Set();
  for (let i = 0; i < ids.length; i += 80) {
    const lote = ids.slice(i, i + 80);
    const filas = await rest(`empleos_ofertas?select=id&id=in.(${lote.join(',')})`);
    for (const f of filas) vistos.add(f.id);
  }
  return vistos;
}

// Ofertas recientes, para no repetir la misma vacante publicada en otro portal.
export async function recientes(dias = 45) {
  const desde = new Date(Date.now() - dias * 864e5).toISOString();
  return (await rest(`empleos_ofertas?select=titulo,entidad,lugar&encontrado=gte.${desde}&limit=1000`)) || [];
}

export async function contarOfertas() {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/empleos_ofertas?select=id&limit=1`, {
    headers: { apikey: SUPABASE_KEY, Prefer: 'count=exact', Range: '0-0' },
  });
  const rango = r.headers.get('content-range') || '*/0';
  return Number(rango.split('/')[1]) || 0;
}

// Inserta sin pisar las existentes y devuelve solo las nuevas.
export async function insertarOfertas(filas) {
  const nuevas = [];
  for (let i = 0; i < filas.length; i += 50) {
    const r = await rest('empleos_ofertas?on_conflict=id', {
      method: 'POST',
      body: filas.slice(i, i + 50),
      headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
    });
    if (Array.isArray(r)) nuevas.push(...r);
  }
  return nuevas;
}

export async function leerMeta(clave) {
  const f = await rest(`empleos_meta?clave=eq.${clave}&select=valor,actualizado`);
  return f?.[0] || null;
}

export async function guardarMeta(clave, valor) {
  await rest('empleos_meta?on_conflict=clave', {
    method: 'POST',
    body: [{ clave, valor: String(valor), actualizado: new Date().toISOString() }],
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
  });
}

export async function suscripcionesPush() {
  return (await rest('empleos_push?select=endpoint,sub,dispositivo')) || [];
}

export async function ultimasCorridas(n = 3) {
  return (await rest(`empleos_runs?select=inicio,resumen&order=id.desc&limit=${n}`)) || [];
}

export async function guardarCorrida(resumen) {
  await rest('empleos_runs', { method: 'POST', body: [{ resumen }], headers: { Prefer: 'return=minimal' } });
}
