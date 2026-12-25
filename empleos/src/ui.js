// Piezas de pantalla: íconos, manómetro de calce y fechas.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s = '') => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const P = {
  hoy: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v9h11v-9"/><path d="M10 19v-5h4v5"/>',
  ofertas: '<rect x="3.5" y="8" width="17" height="11.5" rx="2"/><path d="M9 8V6.2A1.7 1.7 0 0 1 10.7 4.5h2.6A1.7 1.7 0 0 1 15 6.2V8"/><path d="M3.5 13h17"/>',
  post: '<path d="M20.5 4 10.8 13.7"/><path d="M20.5 4 14.4 20l-3.6-6.3L4.5 10z"/>',
  ruta: '<path d="M6.5 20V4"/><path d="M6.5 5h10.8l-2 3.6 2 3.6H6.5"/>',
  ajustes: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.1"/><circle cx="9" cy="17" r="2.1"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  sync: '<path d="M19.5 12a7.5 7.5 0 1 1-2.3-5.4"/><path d="M19.8 3.6v4h-4"/>',
  marca: '<path d="M7 4.5h10v15l-5-3.7-5 3.7z"/>',
  marcaLlena: '<path d="M7 4.5h10v15l-5-3.7-5 3.7z" fill="currentColor"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  atras: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  der: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
  abajo: '<path d="M5.5 9.5 12 16l6.5-6.5"/>',
  fuera: '<path d="M10 5H5v14h14v-5"/><path d="M14 4.5h5.5V10"/><path d="m19 5-8 8"/>',
  compartir: '<path d="M12 15V4"/><path d="m8 7.5 4-4 4 4"/><path d="M6 11H4.5v9h15v-9H18"/>',
  buscar: '<circle cx="11" cy="11" r="6.2"/><path d="m15.7 15.7 4.3 4.3"/>',
  reloj: '<circle cx="12" cy="12.5" r="7.5"/><path d="M12 8.2v4.5l3 1.9"/>',
  lugar: '<path d="M12 20.5s6.5-5.9 6.5-10.5a6.5 6.5 0 0 0-13 0c0 4.6 6.5 10.5 6.5 10.5z"/><circle cx="12" cy="10" r="2.2"/>',
  ok: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  brecha: '<path d="M4 6h6v12H4zM14 6h6v12h-6z"/><path d="M10 12h4" stroke-dasharray="1.6 1.6"/>',
  lupa: '<path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3"/><circle cx="12" cy="12" r="3.6"/>',
  carta: '<rect x="3.5" y="5.5" width="17" height="13" rx="1.8"/><path d="m4.2 7 7.8 6 7.8-6"/>',
  cv: '<path d="M6 3.5h8.5L18.5 8v12.5H6z"/><path d="M14 3.5V8h4.5M9 12h6.5M9 15.5h6.5"/>',
  charla: '<path d="M4 5h16v11h-8.5L7 19.8V16H4z"/><path d="M8 9h8M8 12h5"/>',
  campana: '<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.7H5z"/><path d="M10.2 20.5h3.6"/>',
  estado: '<path d="M4 9.5 12 4.5l8 5"/><path d="M5 9.5h14M6.5 9.5V17M10.2 9.5V17M13.8 9.5V17M17.5 9.5V17M4.5 19.5h15"/>',
  empresa: '<path d="M4 20V10.5l5 3v-3l5 3V5h5.5v15z"/><path d="M8 17h1M12 17h1M16 17h1"/>',
  privado: '<rect x="4" y="8" width="16" height="11" rx="1.8"/><path d="M9 8V5.8h6V8"/>',
  papel: '<path d="M5 7h14M9 7V4.8h6V7M7 7l1 12.5h8L17 7"/>',
  calendario: '<rect x="4" y="5.5" width="16" height="14.5" rx="1.8"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
};
export const ico = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

// ---------- manómetro ----------
// Escala de 0 a 100 en 270°, como el de una línea de proceso. Bajo 50 gris, 50 a 69 cian, 70 o más ámbar.
export const nivel = (p) => (p >= 70 ? 'alto' : p >= 50 ? 'medio' : 'bajo');
export const veredicto = (p) => ({ alto: 'Calza bien contigo', medio: 'Vale la pena mirarla', bajo: 'Calza poco' }[nivel(p)]);
const punto = (cx, r, v) => { const a = ((135 + v * 2.7) * Math.PI) / 180; return [cx + r * Math.cos(a), cx + r * Math.sin(a)].map((x) => x.toFixed(2)); };
const arco = (cx, r, a, b) => { const [x1, y1] = punto(cx, r, a); const [x2, y2] = punto(cx, r, b); return `M${x1} ${y1}A${r} ${r} 0 ${(b - a) * 2.7 > 180 ? 1 : 0} 1 ${x2} ${y2}`; };

export function manometro(p, grande = false) {
  const v = Math.max(0, Math.min(100, Math.round(Number(p) || 0)));
  const et = `Calce ${v} de 100`;
  if (!grande) {
    return `<svg class="mano n-${nivel(v)}" viewBox="0 0 56 56" role="img" aria-label="${et}"><path class="riel" d="${arco(28, 24, 0, 100)}"/>${v ? `<path class="carga" d="${arco(28, 24, 0, Math.max(v, 1))}"/>` : ''}<text x="28" y="34">${v}</text></svg>`;
  }
  let marcas = '';
  for (let k = 0; k <= 100; k += 5) { const [a, b] = punto(80, k % 10 ? 62 : 58, k); const [c, d] = punto(80, 66, k); marcas += `<path d="M${a} ${b}L${c} ${d}"/>`; }
  const num = [0, 50, 100].map((k) => { const [x, y] = punto(80, 47, k); return `<text class="esc" x="${x}" y="${Number(y) + 3.5}">${k}</text>`; }).join('');
  return `<svg class="mano grande n-${nivel(v)}" viewBox="0 0 160 160" role="img" aria-label="${et}">
    <path class="riel" d="${arco(80, 72, 0, 49)}"/><path class="riel cian" d="${arco(80, 72, 51, 69)}"/><path class="riel ambar" d="${arco(80, 72, 71, 100)}"/>
    <g class="marcas">${marcas}</g>${num}
    <g class="aguja" style="--g:${(v * 2.7).toFixed(1)}deg"><path d="M80 80 40.4 119.6"/></g><circle class="eje" cx="80" cy="80" r="6"/>
    <text class="val" x="80" y="128">${v}</text></svg>`;
}

// ---------- fechas ----------
const DIA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
export const partes = (f) => { const d = new Date(`${f}T12:00:00`); return { dia: DIA[d.getDay()], n: d.getDate(), mes: MES[d.getMonth()] }; };
export const fechaLarga = (f) => { const p = partes(f); return `${p.dia} ${p.n} ${p.mes}`; };
export const plazo = (d) => (d < 0 ? 'Cerró' : d === 0 ? 'Cierra hoy' : d === 1 ? 'Cierra mañana' : `Cierra en ${d} días`);
export const hace = (iso) => {
  if (!iso) return '';
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  if (min < 1440) return `hace ${Math.round(min / 60)} h`;
  const d = Math.round(min / 1440);
  return d === 1 ? 'ayer' : `hace ${d} días`;
};

// ---------- texto de los avisos ----------
// Los portales publican "SUPERVISOR HSE" o "Supervisor/A Hse": se muestran parejos y con sus siglas bien escritas.
const SIGLAS = 'HSE HSEQ HSSE EHS SSOMA SSOMAC SSMA SST SSO SIG CAS CAP SMA PMO QA QC QHSE ISO OSINERGMIN OEFA SUNAFIL MINEM SENACE GLP GNV PTAR RRHH TI UMA II III IV VI'.split(' ');
const RE_SIGLAS = new RegExp(`(^|[^\\p{L}])(${SIGLAS.join('|')})(?![\\p{L}])`, 'giu');
export function cargo(t) {
  let s = String(t || '').replace(/\s+/g, ' ').trim();
  const letras = s.replace(/[^\p{L}]/gu, '');
  const may = letras.replace(/[^\p{Lu}]/gu, '').length;
  if (letras.length > 5 && may / letras.length > 0.7) s = s.split(' ').map((w) => (/\d/.test(w) || /^(I|V|N°|N\.°)$/.test(w) ? w : w.toLowerCase())).join(' ').replace(/(^|[:.–-]\s*)(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
  return s.replace(/\/(A|As|Os|O)\b/g, (m) => m.toLowerCase()).replace(/ (De|Del|La|Las|El|Los|En|Para|Por|Con|Y) (?=\S)/g, (m) => m.toLowerCase()).replace(RE_SIGLAS, (_, a, b) => a + b.toUpperCase());
}
export const sitio = (l) => String(l || '').split(',').map((x) => x.trim()).filter((x, i, a) => x && a.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i && !(a.length > 1 && /^per[uú]$/i.test(x))).join(', ');
