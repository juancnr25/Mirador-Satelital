// Lectores de cada fuente. Cada uno devuelve ofertas con la misma forma:
// { fuente, sector, titulo, entidad, lugar, sueldo, contrato, cierre, publicado, url, resumen }
import { createHash } from 'node:crypto';

// Se identifica tal cual es. Si un sitio bloquea lectores automáticos, se respeta y se reporta.
const UA = 'Mozilla/5.0 (compatible; EmpleosJC/1.0; buscador personal; +https://github.com/juancnr25/Mirador-Satelital)';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

export async function traerHTML(url) {
  const r = await fetch(url, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'es-PE,es;q=0.9', Accept: 'text/html,application/xhtml+xml' },
    redirect: 'follow',
    signal: AbortSignal.timeout(25000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return await r.text();
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', uuml: 'ü', ordm: 'º', ordf: 'ª', deg: '°', iexcl: '¡', iquest: '¿', laquo: '«', raquo: '»', ndash: '–', mdash: '-', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', bull: '•', middot: '·' };
export function decodificar(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n] ?? m);
}

export function texto(html) {
  return decodificar(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

export function lineas(html) {
  const limpio = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/h\d|\/li|\/a|\/span|\/article|\/section|\/td|\/tr|\/dt|\/dd)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return decodificar(limpio).split('\n').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

export function idDe(url) {
  const u = url.split('#')[0].split('?')[0].replace(/\/+$/, '').toLowerCase();
  return createHash('sha1').update(u).digest('hex').slice(0, 24);
}

function bloques(html, etiqueta = 'article') {
  return html.split(new RegExp(`<${etiqueta}\\b`, 'i')).slice(1).map((b) => b.split(new RegExp(`</${etiqueta}>`, 'i'))[0]);
}

// ---------- convocatoriasdetrabajo.com (empleos del Estado) ----------
const CDT = 'https://www.convocatoriasdetrabajo.com/';
export const PAGINAS_ESTADO = [
  ['Ing. Química', 'ofertas-de-empleo-en-QUIMICA-49.html'],
  ['Ing. Seguridad y Salud en el Trabajo', 'ofertas-de-empleo-en-ingenieria-de-seguridad-y-salud-en-el-trabajo-137.html'],
  ['Ing. Higiene y Seguridad Industrial', 'ofertas-de-empleo-en-ingenieria-de-higiene-y-seguridad-industrial-138.html'],
  ['Ing. Seguridad Industrial y Minera', 'ofertas-de-empleo-en-ingenieria-de-seguridad-industrial-y-minera-139.html'],
  ['Ing. Ambiental', 'ofertas-de-empleo-en-INGENIERIA-AMBIENTAL-47.html'],
  ['Ing. Petrolera', 'ofertas-de-empleo-en-INGENIERIA-PETROLERA-109.html'],
  ['Inspectores', 'ofertas-de-empleo-para-INSPECTOR-93.html'],
  ['Titulados universitarios', 'ofertas-de-empleo-para-PERSONAS-CON-TITULO-UNIVERSITARIO-84.html'],
  ['Loreto', 'buscar-trabajos-en-LORETO-16.html'],
  ['Ucayali', 'buscar-trabajos-en-UCAYALI-25.html'],
  ['Últimas del Estado', 'vigentes.php'],
];

export function leerCDT(html) {
  const out = [];
  for (const b of bloques(html)) {
    const m = b.match(/href="((?:https?:\/\/www\.convocatoriasdetrabajo\.com)?\/oportunidad-laboral-[^"#?]+)"/i);
    if (!m) continue;
    const url = m[1].startsWith('http') ? m[1] : CDT + m[1].replace(/^\//, '');
    const L = lineas('<x' + b);
    if (L.some((l) => /^finalizad[oa]$/i.test(l) || /convocatoria concluida/i.test(l))) continue;
    const h2 = b.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i);
    const h3 = b.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i);
    const titulo = h2 ? texto(h2[1]) : '';
    if (!titulo) continue;
    const tras = (et) => { const i = L.findIndex((l) => l.toLowerCase() === et); return i >= 0 ? L[i + 1] : ''; };
    const cierre = (L.find((l) => /^vigente hasta/i.test(l)) || '').replace(/^vigente hasta:?\s*/i, '');
    const requisito = L.find((l) => l.length > 35 && l !== titulo && !/vigente hasta|publicidad|whatsapp/i.test(l)) || '';
    const estadoPlazo = L.find((l) => /^finaliza en|^vigente$|^nuevo$/i.test(l)) || '';
    out.push({
      fuente: 'convocatoriasdetrabajo.com', sector: 'estado', titulo,
      entidad: h3 ? texto(h3[1]) : '',
      lugar: tras('departamento'), sueldo: tras('sueldo'), contrato: tras('contrato'),
      cierre, publicado: estadoPlazo, url, resumen: requisito.slice(0, 500),
    });
  }
  return out;
}

// ---------- perutrabajos.com (empleos del Estado, segunda fuente) ----------
const PT = 'https://www.perutrabajos.com/';
export const PAGINAS_PT = [
  ['Ing. Ambiental', 'ofertas-para-INGENIERIA-AMBIENTAL-109.html'],
  ['Ing. Industrial', 'ofertas-para-INGENIERIA-INDUSTRIAL-107.html'],
  ['Portada', ''],
];
export function leerPT(html) {
  const out = [];
  const vistos = new Set();
  for (const m of html.matchAll(/<a\b[^>]*href="((?:https?:\/\/www\.perutrabajos\.com)?\/empleos-para-[^"#?]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const url = m[1].startsWith('http') ? m[1] : PT + m[1].replace(/^\//, '');
    const t = texto(m[2]);
    if (t.length < 6 || vistos.has(url)) continue;
    vistos.add(url);
    const ent = (url.match(/empleos-para-[a-z-]*?-([a-z]+)-(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|setiembre|septiembre|octubre|noviembre|diciembre)-/i) || [])[1] || '';
    out.push({ fuente: 'perutrabajos.com', sector: 'estado', titulo: t, entidad: ent.toUpperCase(), lugar: '', sueldo: '', contrato: '', cierre: '', publicado: '', url, resumen: '' });
  }
  return out;
}

// ---------- trabajando.pe (bolsa privada que permite lectura) ----------
const TB = 'https://trabajando.pe/';
export const PAGINAS_TB = [['HSE', 'trabajo-empleo/hse'], ['SSOMA', 'trabajo-empleo/ssoma'], ['Seguridad', 'trabajo-empleo/seguridad'], ['Supervisor', 'trabajo-empleo/supervisor']];
export function leerTB(html) {
  const out = [];
  const vistos = new Set();
  for (const m of html.matchAll(/<a\b[^>]*href="(https?:\/\/trabajando\.pe\/trabajo\/[^"#?]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const t = texto(m[2]);
    if (t.length < 6 || vistos.has(m[1])) continue;
    vistos.add(m[1]);
    const lugar = (m[1].match(/trabajo\/[^/]*?-(lima|loreto|iquitos|arequipa|cusco|piura|ucayali|pucallpa|la-libertad|ica|junin|callao)-/i) || [])[1] || '';
    out.push({ fuente: 'trabajando.pe', sector: 'privado', titulo: t, entidad: '', lugar: lugar.replace('-', ' '), sueldo: '', contrato: '', cierre: '', publicado: '', url: m[1], resumen: '' });
  }
  return out;
}

// ---------- Computrabajo (bolsa privada) ----------
// Desde servidores de GitHub responde 403 (bloquea lectores automáticos). Solo se usa si se activa en Ajustes.
const CT = 'https://pe.computrabajo.com';
export const BUSQUEDAS_PRIVADAS = [
  'trabajo-de-hse-en-loreto', 'trabajo-de-ssoma-en-loreto', 'trabajo-de-seguridad-en-loreto',
  'trabajo-de-supervisor-en-loreto', 'trabajo-de-ingeniero-en-loreto', 'trabajo-de-hse-en-ucayali',
  'trabajo-de-supervisor-hse', 'trabajo-de-supervisor-ssoma', 'trabajo-de-ingeniero-hse',
  'trabajo-de-ingeniero-de-seguridad-de-procesos', 'trabajo-de-ingeniero-quimico', 'trabajo-de-hidrocarburos',
  'trabajo-de-supervisor-hse-21x21', 'trabajo-de-auditor-sst', 'trabajo-de-supervisor-ambiental',
];

const REGIONES = 'Amazonas|Áncash|Ancash|Apurímac|Apurimac|Arequipa|Ayacucho|Cajamarca|Callao|Cusco|Huancavelica|Huánuco|Huanuco|Ica|Junín|Junin|La Libertad|Lambayeque|Lima|Loreto|Madre de Dios|Moquegua|Pasco|Piura|Puno|San Martín|San Martin|Tacna|Tumbes|Ucayali';
const RE_LUGAR = new RegExp(`(,\\s*(${REGIONES})$)|^(${REGIONES})$`, 'i');

export function leerCT(html, sector = 'privado') {
  const out = [];
  for (const b of bloques(html)) {
    const m = b.match(/<a\b[^>]*href="(\/ofertas-de-trabajo\/[^"#?]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!m) continue;
    const url = CT + m[1];
    const titulo = texto(m[2]);
    if (!titulo) continue;
    const L = lineas('<x' + b);
    const i0 = Math.max(0, L.indexOf(titulo));
    const resto = L.slice(i0 + 1);
    const lugar = resto.find((l) => RE_LUGAR.test(l)) || '';
    const publicado = resto.find((l) => /^(hace|ayer|hoy|publicad)/i.test(l)) || '';
    const sueldo = resto.find((l) => /s\/\.?\s?[\d.,]+/i.test(l)) || '';
    const entidad = resto.find((l) => l !== lugar && l !== publicado && l !== sueldo && l.length < 90
      && !/^[\d,.]+$/.test(l) && !/se precisa urgente|empleo destacado|nuevo|postulad/i.test(l)) || '';
    out.push({ fuente: 'Computrabajo', sector, titulo, entidad, lugar, sueldo, contrato: '', cierre: '', publicado, url, resumen: '' });
  }
  return out;
}

export function slug(s) {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// ---------- Páginas que el usuario quiere vigilar (webs de empresas) ----------
export function leerEnlaces(html, base) {
  const out = [];
  const vistos = new Set();
  for (const m of html.matchAll(/<a\b[^>]*href="([^"#]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const t = texto(m[2]);
    if (t.length < 8 || t.length > 200) continue;
    let url;
    try { url = new URL(decodificar(m[1]), base).href; } catch { continue; }
    if (!/^https?:/.test(url) || vistos.has(url)) continue;
    vistos.add(url);
    out.push({ fuente: new URL(base).hostname, sector: 'empresa', titulo: t, entidad: new URL(base).hostname, lugar: '', sueldo: '', contrato: '', cierre: '', publicado: '', url, resumen: '' });
  }
  return out;
}

// ---------- Detalle de una oferta (para que la IA lea los requisitos) ----------
export async function detalle(url) {
  try {
    const L = lineas(await traerHTML(url));
    const todo = L.join('\n');
    const i = todo.search(/requisitos|requerimientos|perfil del puesto|descripci[oó]n de la oferta|funciones/i);
    return (i > 0 ? todo.slice(Math.max(0, i - 300)) : todo).slice(0, 3800);
  } catch {
    return '';
  }
}

// Recorre una lista de URLs con pausa entre pedidos y registra el resultado por fuente.
export async function recorrer(lista, lector, resumen, etiquetaFuente) {
  const todas = [];
  for (const [nombre, url] of lista) {
    const clave = `${etiquetaFuente}: ${nombre}`;
    try {
      const ofertas = lector(await traerHTML(url), url);
      resumen.fuentes[clave] = { ok: true, n: ofertas.length };
      todas.push(...ofertas);
    } catch (e) {
      resumen.fuentes[clave] = { ok: false, n: 0, error: String(e.message || e).slice(0, 160) };
    }
    await espera(1200);
  }
  return todas;
}

export const urlsEstado = () => PAGINAS_ESTADO.map(([n, p]) => [n, CDT + p]);
export const urlsPrivadas = () => BUSQUEDAS_PRIVADAS.map((s) => [s.replace('trabajo-de-', ''), `${CT}/${s}`]);
export const urlsEmpresas = (empresas) => empresas.map((e) => [e, `${CT}/trabajo-de-${slug(e)}`]);
export const urlsPT = () => PAGINAS_PT.map(([n, p]) => [n, PT + p]);
export const urlsTB = () => PAGINAS_TB.map(([n, p]) => [n, TB + p]);
