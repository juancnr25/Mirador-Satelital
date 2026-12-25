// Lectores de cada fuente. Cada uno devuelve ofertas con la misma forma:
// { fuente, sector, titulo, entidad, lugar, sueldo, contrato, cierre, publicado, url, resumen }
import { createHash } from 'node:crypto';
import { aFecha, aPublicado } from './puntaje.mjs';

// Se identifica tal cual es. Si un sitio bloquea lectores automáticos, se respeta y se reporta.
const UA = 'Mozilla/5.0 (compatible; EmpleosJC/1.0; buscador personal; +https://github.com/juancnr25/Mirador-Satelital)';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- robots.txt ----------
// Cada sitio decide qué páginas puede leer un robot. Se consulta una vez por corrida y se cumple.
const reglas = new Map();
export function reglaRobots(txt, ruta) {
  const grupos = [];
  let agentes = [], lista = [], enAgentes = false;
  for (const l of String(txt).split(/\r?\n/)) {
    const m = l.replace(/#.*/, '').match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i);
    if (!m) continue;
    if (/user-agent/i.test(m[1])) {
      if (!enAgentes) { agentes = []; lista = []; grupos.push([agentes, lista]); }
      agentes.push(m[2].toLowerCase()); enAgentes = true;
    } else { enAgentes = false; lista.push([m[1].toLowerCase() === 'allow', m[2]]); }
  }
  const propio = grupos.filter(([a]) => a.some((x) => x !== '*' && x && 'empleosjc'.includes(x)));
  const r = (propio.length ? propio : grupos.filter(([a]) => a.includes('*'))).flatMap(([, l]) => l);
  let mejor = [true, ''];
  for (const [permite, patron] of r) {
    if (!patron) continue;
    const re = new RegExp('^' + patron.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    if (re.test(ruta) && (patron.length > mejor[1].length || (patron.length === mejor[1].length && permite))) mejor = [permite, patron];
  }
  return mejor[0];
}
export async function permitido(url) {
  const u = new URL(url);
  if (!reglas.has(u.origin)) {
    let txt = '';
    try {
      const r = await fetch(`${u.origin}/robots.txt`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
      if (r.ok) txt = await r.text(); else if (r.status >= 500) txt = 'User-agent: *\nDisallow: /';
    } catch { txt = 'User-agent: *\nDisallow: /'; }
    reglas.set(u.origin, txt);
  }
  return reglaRobots(reglas.get(u.origin), u.pathname + u.search);
}

export async function traerHTML(url) {
  if (!(await permitido(url))) throw new Error('el sitio no permite lectura automática (robots.txt)');
  const r = await fetch(url, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'es-PE,es;q=0.9', Accept: 'text/html,application/xhtml+xml,application/rss+xml,application/xml' },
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
  // La mayoría identifica la oferta en la ruta; talent.com la lleva en ?id=, y sin eso todas serían la misma.
  const [base, q = ''] = url.split('#')[0].split('?');
  const id = q.match(/(?:^|&)(id|jobid|jk|currentjobid)=([\w-]+)/i);
  const u = (base.replace(/\/+$/, '') + (id ? `?id=${id[2]}` : '')).toLowerCase();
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
    const iv = L.findIndex((l) => /vigente hasta/i.test(l));
    const estadoPlazo = L.find((l) => /finaliza (en|hoy|mañana)|cierra (en|hoy|mañana)|último día/i.test(l)) || '';
    const cierre = aFecha(iv >= 0 ? `${L[iv]} ${L[iv + 1] || ''}`.replace(/.*vigente hasta/i, '') : '') || aFecha(estadoPlazo);
    const requisito = L.find((l) => l.length > 35 && l !== titulo && !/vigente hasta|publicidad|whatsapp/i.test(l)) || '';
    out.push({
      fuente: 'convocatoriasdetrabajo.com', sector: 'estado', titulo,
      entidad: h3 ? texto(h3[1]) : '',
      lugar: tras('departamento'), sueldo: tras('sueldo'), contrato: tras('contrato'),
      cierre, publicado: '', url, resumen: requisito.slice(0, 500),
    });
  }
  return out;
}

// ---------- perutrabajos.com (empleos del Estado, segunda fuente) ----------
const PT = 'https://www.perutrabajos.com/';
export const PAGINAS_PT = [
  ['Ing. Ambiental', 'ofertas-para-INGENIERIA-AMBIENTAL-109.html'],
  ['Ing. Industrial', 'ofertas-para-INGENIERIA-INDUSTRIAL-107.html'],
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

// ---------- canales RSS (trabajando.pe y portales Teamtailor) ----------
const campo = (x, et) => decodificar((x.match(new RegExp(`<${et}\\b[^>]*>([\\s\\S]*?)</${et}>`, 'i')) || [])[1]?.replace(/<!\[CDATA\[|\]\]>/g, '') || '').trim();
const fechaRSS = (s) => { const d = Date.parse(s); return Number.isNaN(d) ? '' : new Date(d - 5 * 3600e3).toISOString().slice(0, 10); };
export function leerRSS(xml, { fuente, sector = 'privado', entidad = '', acepta = () => true }) {
  const out = [];
  for (const it of xml.split(/<item\b/i).slice(1)) {
    const url = campo(it, 'link') || campo(it, 'guid');
    const titulo = texto(campo(it, 'title'));
    if (!/^https?:/.test(url) || titulo.length < 4 || !acepta(url, it)) continue;
    const cuerpo = lineas(campo(it, 'content:encoded') || campo(it, 'description')).join('\n');
    const lugar = (url.match(/-(lima|loreto|iquitos|arequipa|cusco|piura|ucayali|pucallpa|la-libertad|ica|junin|callao|cajamarca|ancash|moquegua|tacna|puno)(?:-|\/)/i) || [])[1] || [campo(it, 'tt:city'), campo(it, 'tt:country')].filter(Boolean).join(', ');
    out.push({ fuente, sector, titulo, entidad, lugar: lugar.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()), sueldo: '', contrato: '', cierre: '', publicado: fechaRSS(campo(it, 'pubDate')), url, resumen: cuerpo.replace(/\n/g, ' ').slice(0, 500), detalle: cuerpo.slice(0, 4000) });
  }
  return out;
}
export const PAGINAS_TB = ['ssoma', 'hse', 'seguridad industrial'].map((q) => [q, `https://trabajando.pe/feed/?s=${encodeURIComponent(q)}`]);
export const leerTB = (xml) => leerRSS(xml, { fuente: 'trabajando.pe', acepta: (u) => /trabajando\.pe\/trabajo\//.test(u) });

// Portales propios de empresas del sector que publican su canal de vacantes.
export const EMPRESAS_RSS = [['OCA Global', 'https://ocaglobal.teamtailor.com/jobs.rss']];
export const leerOCA = (xml) => leerRSS(xml, { fuente: 'OCA Global', sector: 'empresa', entidad: 'OCA Global', acepta: (u, it) => /per[uú]\b|\blima\b/i.test(texto(it).slice(0, 400) + campo(it, 'tt:country') + campo(it, 'tt:locations') + campo(it, 'tt:location')) });
export const EMPRESAS_WEB = [['Ransa', 'https://ransa.hiringroom.com/jobs']];

// ---------- listados por tarjetas: se corta la página en cada enlace a una oferta ----------
function tarjetas(html, reEnlace) {
  const limpio = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const cortes = [];
  for (const m of limpio.matchAll(/<a\b[^>]*?href="([^"]+)"[^>]*>/gi)) {
    const url = decodificar(m[1]);
    if (!reEnlace.test(url)) continue;
    if (!cortes.length || cortes[cortes.length - 1].url !== url) cortes.push({ url, i: m.index });
  }
  const vistos = new Set();
  return cortes.map((c, k) => ({ url: c.url, html: limpio.slice(c.i, cortes[k + 1]?.i ?? c.i + 6000) }))
    .filter((c) => !vistos.has(c.url) && vistos.add(c.url));
}
const RUIDO = /^(nuevo|nueva|destacado|postular|postular rápido|postulación rápida|ver oferta|ver más|guardar|compartir|tiempo completo|a tiempo completo|medio tiempo|jornada|full.?time|part.?time|temporal|contrato|indefinido|remoto|híbrido|presencial|empleo|patrocinado|→|›|•|\||-|,)[\s→]*$/i;

// ---------- trabajo.org ----------
export const BUSQUEDAS_TO = ['supervisor-hse', 'ssoma', 'hidrocarburos', 'ingeniero-quimico', 'supervisor-ambiental', 'seguridad-de-procesos', 'coordinador-ssoma', 'hse-loreto'];
export function leerTO(html) {
  return tarjetas(html, /\/oferta-\d+-[a-f0-9]{16,}/i).map((c) => {
    const L = lineas(c.html).filter((l) => !RUIDO.test(l));
    const [titulo = '', entidad = '', lugar = ''] = L;
    const extracto = L.slice(1).filter((l) => l.length > 60).join(' ').slice(0, 500);
    return { fuente: 'trabajo.org', sector: 'privado', titulo, entidad: entidad.length < 90 ? entidad : '', lugar: lugar.length < 60 ? lugar : '', sueldo: '', contrato: '', cierre: '', publicado: '', url: new URL(c.url, 'https://pe.trabajo.org/').href, resumen: extracto };
  }).filter((o) => o.titulo.length > 3 && o.titulo.length < 200);
}

// ---------- talent.com ----------
export const BUSQUEDAS_TA = [['HSE', 'supervisor hse', 'Peru'], ['SSOMA', 'ssoma', 'Peru'], ['Hidrocarburos', 'hidrocarburos', 'Peru'], ['HSE Loreto', 'hse', 'Loreto'], ['Ing. químico', 'ingeniero quimico', 'Peru']];
export function leerTA(html) {
  return tarjetas(html, /\/view\?id=[\w-]+/i).map((c) => {
    const L = lineas(c.html).filter((l) => !RUIDO.test(l));
    const h = c.html.match(/<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]>/i);
    const titulo = h ? texto(h[1]) : L[0] || '';
    const i = L.indexOf(titulo);
    const D = L.slice(i + 1);
    const lugar = D.find((l) => l.length < 70 && /,\s*(per[uú]|[a-záéíóúñ ]+,\s*per[uú])$/i.test(l)) || '';
    const edad = D.find((l) => /hace\s|ayer|hoy|última actualización/i.test(l) && l.length < 60) || '';
    const entidad = D.find((l) => l !== lugar && l !== edad && l.length < 90) || '';
    return { fuente: 'talent.com', sector: 'privado', titulo, entidad, lugar: lugar.replace(/,\s*per[uú]$/i, ''), sueldo: '', contrato: '', cierre: '', publicado: aPublicado(edad), url: new URL(c.url, 'https://pe.talent.com/').href, resumen: D.filter((l) => l.length > 60).join(' ').slice(0, 500) };
  }).filter((o) => o.titulo.length > 3 && o.titulo.length < 200);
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
// Muchos portales incluyen la ficha en JSON-LD (schema.org/JobPosting): trae fechas y empresa exactas.
export function fichaJSON(html) {
  for (const m of html.matchAll(/<script\b[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let j;
    try { j = JSON.parse(m[1].replace(/[\u0000-\u001f]+/g, ' ')); } catch { continue; }
    const p = [j, ...(Array.isArray(j) ? j : []), ...(j?.['@graph'] || [])].find((x) => [].concat(x?.['@type'] || []).includes('JobPosting'));
    if (!p) continue;
    const l = [].concat(p.jobLocation || [])[0]?.address || {};
    const s = p.baseSalary?.value || {};
    const monto = s.minValue || s.value;
    return {
      titulo: texto(String(p.title || '')).slice(0, 200),
      publicado: aFecha(p.datePosted), cierre: aFecha(p.validThrough),
      entidad: texto(String(p.hiringOrganization?.name || '')),
      lugar: [l.addressLocality, l.addressRegion].filter((x) => typeof x === 'string' && x).filter((x, i, a) => a.indexOf(x) === i).join(', '),
      sueldo: Number(monto) > 0 ? `S/ ${monto}${s.maxValue && s.maxValue !== monto ? ` a ${s.maxValue}` : ''}` : '',
      texto: lineas(decodificar(String(p.description || ''))).join('\n'),
    };
  }
  return null;
}
export async function detalle(url) {
  try {
    const html = await traerHTML(url);
    const f = fichaJSON(html);
    const L = lineas(html);
    const todo = L.join('\n');
    const i = todo.search(/requisitos|requerimientos|perfil del puesto|descripci[oó]n de la oferta|funciones/i);
    const iv = L.findIndex((l) => /vigente hasta|fecha (de )?cierre|cierra el|plazo de postulaci/i.test(l));
    return {
      pagina: texto((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').slice(0, 200),
      ...(f || {}),
      cierre: f?.cierre || (iv >= 0 ? aFecha(`${L[iv]} ${L[iv + 1] || ''}`) : ''),
      texto: (f?.texto?.length > 200 ? f.texto : i > 0 ? todo.slice(Math.max(0, i - 300)) : todo).slice(0, 4000),
    };
  } catch {
    return { texto: '' };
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
export const urlsTB = () => PAGINAS_TB;
export const urlsTO = () => BUSQUEDAS_TO.map((s) => [s.replace(/-/g, ' '), `https://pe.trabajo.org/empleo-${s}`]);
export const urlsTA = () => BUSQUEDAS_TA.map(([n, k, l]) => [n, `https://pe.talent.com/jobs?k=${encodeURIComponent(k).replace(/%20/g, '+')}&l=${l}`]);
