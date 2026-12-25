// Puntaje por reglas (0 a 100) y lectura de plazos. Lo usan el buscador y la app, así los dos filtran igual.
export const norm = (s = '') => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function tiene(textoNorm, termino) {
  const t = norm(termino).trim();
  if (!t) return false;
  if (t.length <= 4) return new RegExp(`(^|[^a-z0-9])${escRe(t)}([^a-z0-9]|$)`).test(textoNorm);
  return textoNorm.includes(t);
}

// ---------- carrera pedida ----------
// En los avisos del Estado el título dice "CAS 007: Laboratorista I" y la carrera va en el requisito.
export const CARRERAS_BASE = ['ingeniería química'];
const AFINES = ['ambiental', 'seguridad industrial', 'seguridad y salud', 'higiene', 'petrol', 'petroquimic', 'gas natural', 'industrial'];
const RUIDO_QUIMICO = /\b(productos?|sustancias?|agentes?|riesgos?|insumos?|materiales?|limpieza|residuos?|peligros?|compuestos?|analisis|reactivos?|procesos?|manejo de)\s+(fisico\s*[-,y]?\s*)?quimic\w*/g;

export function carreraPedida(textoNorm, carreras = CARRERAS_BASE) {
  const t = textoNorm.replace(RUIDO_QUIMICO, ' ').replace(/quimic[oa]s?\s*[-/,y]?\s*farmac\w*/g, ' ').replace(/farmac\w*\s*[-/,y]+\s*bioquimic\w*/g, ' ').replace(/bioquimic\w*/g, ' ');
  const conIngenieria = (raiz) => {
    let i = -1;
    while ((i = t.indexOf(raiz, i + 1)) >= 0) {
      if (i > 0 && /[a-z]/.test(t[i - 1])) continue;
      if (/\bing(enier\w*|s?\.)|\bing\s/.test(t.slice(Math.max(0, i - 180), i))) return true;
    }
    return false;
  };
  for (const c of carreras.length ? carreras : CARRERAS_BASE) {
    const n = norm(c).trim();
    if (!n) continue;
    const resto = n.replace(/^ing(enier\w*|\.)?\s*(en|de)?\s*/, '');
    const raiz = resto.replace(/(ia|[oa]s?)$/, '');
    if (n !== resto ? conIngenieria(raiz) : t.includes(raiz)) return 'directa';
  }
  if (/\bafin(es)?\b|carreras? (similares|relacionadas)|ramas? de (la )?ingenieria/.test(t) && AFINES.some(conIngenieria)) return 'afin';
  return '';
}

// ---------- fechas ----------
const MES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, set: 9, sep: 9, oct: 10, nov: 11, dic: 12 };
const iso = (a, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '');
export const hoyLima = (ms = Date.now()) => new Date(ms - 5 * 3600e3).toISOString().slice(0, 10);
export const sumarDias = (f, n) => new Date(Date.parse(`${f}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const diasEntre = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

// Convierte "30 dic 2026", "11 de enero de 2027", "29/12/2026", "2026-12-29" o "Finaliza en 5 días" en una fecha.
export function aFecha(s, hoy = hoyLima()) {
  const t = norm(s);
  if (!t) return '';
  let m = t.match(/\b(20\d\d)-(\d\d)-(\d\d)/);
  if (m) return iso(m[1], +m[2], +m[3]);
  m = t.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d)\b/);
  if (m) return iso(m[3], +m[2], +m[1]);
  m = t.match(/\b(\d{1,2})\s*(?:de\s+)?(ene|feb|mar|abr|may|jun|jul|ago|set|sep|oct|nov|dic)[a-z]*\.?\s*(?:de[l]?\s+)?(20\d\d)?/);
  if (m) {
    let a = Number(m[3]) || Number(hoy.slice(0, 4));
    if (!m[3] && MES[m[2]] < Number(hoy.slice(5, 7)) - 6) a += 1;
    return iso(a, MES[m[2]], +m[1]);
  }
  m = t.match(/(?:finaliza|cierra|vence|termina|queda[n]?)\D{0,12}(\d{1,3})\s*dia/);
  if (m) return sumarDias(hoy, +m[1]);
  if (/(finaliza|cierra|vence|termina|ultimo dia)\D{0,12}hoy|ultimo dia/.test(t)) return hoy;
  if (/(finaliza|cierra|vence|termina)\D{0,12}manana/.test(t)) return sumarDias(hoy, 1);
  return '';
}
// "hace 10 días", "hace más de 30 días", "ayer" → fecha de publicación.
export function aPublicado(s, hoy = hoyLima()) {
  const t = norm(s);
  const m = t.match(/hace\s+(mas de\s+)?(\d{1,3}|un|una)\s*(minuto|hora|dia|semana|mes)/);
  if (m) {
    const n = /^un/.test(m[2]) ? 1 : +m[2];
    return sumarDias(hoy, -n * { minuto: 0, hora: 0, dia: 1, semana: 7, mes: 30 }[m[3]] - (m[1] ? 15 : 0));
  }
  if (/\bayer\b/.test(t)) return sumarDias(hoy, -1);
  if (/\bhoy\b/.test(t)) return hoy;
  return aFecha(s, hoy);
}

// ---------- puntaje ----------
// Cargo de tu nivel + tu área en el mismo título: "Supervisor ambiental", "Jefe de seguridad y salud".
const RE_ROL = /\b(supervisor|coordinador|jefe|jefatura|especialista|ingenier|inspector|auditor|gestor|fiscalizador|lider|superintendente|residente)/;
const RE_AREA = /\b(hse|hseq|hsse|ehs|ssoma|ssomac|ssma|sst|sso|sig|ambiental|medio ambiente|seguridad (industrial|y salud|de procesos|ocupacional)|salud ocupacional|prevencion de riesgos)\b/;
const RE_REGIMEN = /\b(4|5|6|7|8|9|10|14|15|20|21|22|28|30|42)\s*(x|×|\*|por)\s*(\d{1,2})\b/;

export function puntuar(o, cfg = {}) {
  const titulo = norm(o.titulo);
  const resto = norm([o.entidad, o.lugar, o.resumen, o.contrato, o.detalle].filter(Boolean).join(' '));
  const todo = `${titulo} ${resto}`;

  const excluida = (cfg.excluir || []).find((x) => tiene(titulo, x));
  if (excluida) return { kw: 0, razon: `excluida por "${excluida}"`, excluida: true, carrera: '' };
  if (/^(curso|asignatura|catedra)\s*:/.test(titulo)) return { kw: 0, razon: 'docencia', excluida: true, carrera: '' };

  const unicos = (l) => [...new Set((l || []).map((x) => norm(x).trim()).filter(Boolean))];
  const fuerte = unicos(cfg.fuerte);
  const medio = unicos(cfg.medio).filter((x) => !fuerte.includes(x));
  const fT = fuerte.filter((x) => tiene(titulo, x));
  const fR = fuerte.filter((x) => !fT.includes(x) && tiene(resto, x));
  const mT = medio.filter((x) => tiene(titulo, x));
  const mR = medio.filter((x) => !mT.includes(x) && tiene(resto, x));
  const carrera = carreraPedida(todo, cfg.carreras);

  let s = 0;
  if (fT.length) s += 30 + Math.min(20, (fT.length - 1) * 10);
  s += Math.min(20, fR.length * 7);
  s += Math.min(24, mT.length * 8);
  s += Math.min(9, mR.length * 3);
  // Si el título ya nombra la carrera, no se cuenta dos veces: "Ingeniero Químico" solo suele ser laboratorio o producción.
  if (carrera === 'directa') s += fT.length && fT.every((x) => /quimic/.test(x)) ? 8 : 32;
  else if (carrera === 'afin') s += 12;

  if (RE_ROL.test(titulo) && RE_AREA.test(titulo)) s += 14;

  const razones = [];
  if (carrera === 'directa') razones.push('pide tu carrera');
  else if (carrera === 'afin') razones.push('acepta carreras afines');
  if ((cfg.zonas_preferidas || []).some((z) => tiene(norm(o.lugar), z) || tiene(titulo, z))) { s += 10; razones.push('zona'); }
  if (RE_REGIMEN.test(todo)) { s += 10; razones.push('régimen'); }
  if ((cfg.entidades_clave || []).some((e) => tiene(norm(o.entidad), e) || tiene(titulo, e))) { s += 15; razones.push('entidad clave'); }
  if ((cfg.empresas || []).some((e) => tiene(norm(o.entidad), e))) { s += 10; razones.push('empresa del sector'); }

  // Sin términos del perfil en el título, solo pasa si el requisito pide la carrera.
  if (!fT.length && !mT.length) s = Math.min(s, carrera === 'directa' ? 70 : 25);

  return { kw: Math.max(0, Math.min(100, s)), razon: [...fT, ...mT].slice(0, 4).concat(razones).join(', '), excluida: false, carrera };
}

// Misma oferta publicada en dos portales: mismo cargo, empresa y lugar.
export function huella(o) {
  const p = (s, n) => norm(s).replace(/\b(s\.?a\.?c?\.?|e\.?i\.?r\.?l\.?|s\.?r\.?l\.?|peru|del|de|la|el|en|para|y)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).slice(0, n).join(' ');
  const ent = p(o.entidad, 2);
  return ent ? `${p(o.titulo, 8)}|${ent}|${p(String(o.lugar || '').split(',')[0], 2)}` : '';
}

// Identidad de un aviso por su enlace. La mayoría la lleva en la ruta; talent.com y otros, en ?id=.
export function claveUrl(url) {
  const [base, q = ''] = String(url).split('#')[0].split('?');
  const id = q.match(/(?:^|&)(id|jobid|jk|currentjobid)=([\w-]+)/i);
  return (base.replace(/\/+$/, '') + (id ? `?id=${id[2]}` : '')).toLowerCase();
}
