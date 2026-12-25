// Agregar a mano una oferta vista en LinkedIn, Bumeran, WhatsApp o donde sea.
import { $, esc } from './ui.js';
import { puntuar, claveUrl, aFecha } from '../scanner/puntaje.mjs';
import { analizar, leerAviso, hayIA } from './ia.js';
import { api } from './api.js';

const APP_URL = 'https://juancnr25.github.io/Mirador-Satelital/empleos/';
export const esPropiaSinEnlace = (o) => o.url.startsWith(`${APP_URL}#`);
const sha1 = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
export const idDe = (url) => sha1(claveUrl(url));

// Lo que se puede sacar del texto sin IA.
export function leerSimple(t) {
  const url = (t.match(/https?:\/\/[^\s<>"]+/) || [])[0]?.replace(/[).,]+$/, '') || '';
  const L = t.replace(/https?:\/\/\S+/g, ' ').split('\n').map((x) => x.replace(/[*_•]+/g, ' ').replace(/\s+/g, ' ').trim()).filter((x) => x.length > 3);
  const cargo = L.find((x) => x.length < 120 && /supervis|coordinad|jef[ea]|ingenier|especialista|inspector|analista|auditor|asistente|gerente|hse|ssoma|sst/i.test(x)) || L[0] || '';
  const val = (re) => (t.match(re) || [])[1]?.trim().slice(0, 90) || '';
  return {
    titulo: cargo.replace(/^(puesto|cargo|se (busca|requiere|necesita)|buscamos|oferta( de empleo)?|convocatoria)\s*:?\s*/i, '').slice(0, 200),
    entidad: val(/(?:empresa|entidad)\s*:\s*([^\n]+)/i), lugar: val(/(?:lugar|ubicaci[oó]n|sede|ciudad)\s*(?:de trabajo)?\s*:\s*([^\n]+)/i),
    sueldo: val(/((?:S\/\.?|US\$|\$)\s?\d[\d.,]*)/), cierre: aFecha((t.match(/(?:cierre|vence|hasta|plazo|fecha l[ií]mite)[^\n]{0,50}/i) || [])[0] || ''), url,
  };
}

export function abrirAgregar({ abrirHoja, cerrarHoja, toast, config, alGuardar, abrir }, texto = '') {
  const s = leerSimple(texto);
  const h = abrirHoja(`<h2>Agregar una oferta</h2>
    <p class="peq">Pega el enlace, el texto del aviso o los dos. Entra a tu lista con su calce, junto a las que encuentra el buscador.</p>
    <textarea id="a-texto" rows="5" maxlength="6000" placeholder="Pega aquí el aviso completo" aria-label="Texto del aviso">${esc(texto)}</textarea>
    <div class="acc"><button class="btn cyan" id="a-leer">Llenar los datos</button></div>
    <label class="lbl" for="a-titulo">Cargo</label><input type="text" id="a-titulo" maxlength="200" value="${esc(s.titulo)}">
    <div class="dos"><div><label class="lbl" for="a-entidad">Empresa</label><input type="text" id="a-entidad" maxlength="120" value="${esc(s.entidad)}"></div><div><label class="lbl" for="a-lugar">Lugar</label><input type="text" id="a-lugar" maxlength="80" value="${esc(s.lugar)}"></div>
      <div><label class="lbl" for="a-sueldo">Sueldo</label><input type="text" id="a-sueldo" maxlength="60" value="${esc(s.sueldo)}"></div><div><label class="lbl" for="a-cierre">Cierra el</label><input type="date" id="a-cierre" value="${esc(s.cierre)}"></div></div>
    <label class="lbl" for="a-url">Enlace</label><input type="url" id="a-url" maxlength="800" inputmode="url" placeholder="https://" value="${esc(s.url)}">
    <label class="lbl" for="a-sector">Quién contrata</label><select id="a-sector"><option value="privado">Empresa privada</option><option value="estado">Estado</option></select>
    <div class="fijo"><button class="btn main" id="a-ok">Agregar oferta</button></div>`);
  const pon = (d) => { for (const k of ['titulo', 'entidad', 'lugar', 'sueldo', 'cierre', 'url']) if (d[k]) $(`#a-${k}`).value = d[k]; if (d.sector === 'estado') $('#a-sector').value = 'estado'; };
  const leer = async () => {
    const t = $('#a-texto').value.trim();
    if (!t) return toast('Primero pega el aviso');
    pon(leerSimple(t));
    if (!hayIA() || t.length < 60) return;
    const b = $('#a-leer'); b.disabled = true; b.textContent = 'Leyendo el aviso';
    try { const d = await leerAviso(t); pon({ ...d, cierre: aFecha(d.cierre) }); } catch (e) { toast(`La IA no respondió: ${e.message.slice(0, 80)}`); }
    if ($('#a-leer')) { b.disabled = false; b.textContent = 'Llenar los datos'; }
  };
  $('#a-leer').onclick = leer;
  $('#a-texto').addEventListener('paste', () => setTimeout(() => { if (!$('#a-titulo').value) pon(leerSimple($('#a-texto').value)); }, 30));
  if (texto && hayIA() && texto.length >= 60) leer();
  $('#a-ok').onclick = async () => {
    const g = (k) => $(`#a-${k}`).value.trim();
    if (g('titulo').length < 3) return toast('Escribe el cargo');
    if (g('url') && !/^https?:\/\/\S+\.\S+/.test(g('url'))) return toast('El enlace debe empezar con https://');
    const b = $('#a-ok'); b.disabled = true; b.textContent = 'Calculando tu calce';
    try {
      const url = g('url') || `${APP_URL}#sin-enlace-${Date.now().toString(36)}`;
      const o = { id: g('url') ? await idDe(url) : await sha1(url), fuente: 'Agregada por ti', sector: g('sector'), titulo: g('titulo'), entidad: g('entidad') || null, lugar: g('lugar') || null, sueldo: g('sueldo') || null, contrato: null, cierre: g('cierre') || null, publicado: null, url, resumen: g('texto').replace(/\s+/g, ' ').slice(0, 500) || null, detalle: g('texto').slice(0, 4000) || null };
      const r = puntuar(o, config());
      Object.assign(o, { puntaje: r.kw, puntaje_kw: r.kw, motivo: r.razon ? `Coincide: ${r.razon}` : null, faltantes: null, ia: null });
      if (hayIA() && config().perfil) {
        const a = await analizar(o, o.detalle || '', config().perfil).catch(() => null);
        if (a) Object.assign(o, { puntaje: Math.round(Math.max(0, Math.min(100, Number(a.puntaje) || 0))), motivo: String(a.veredicto || '').slice(0, 400) || o.motivo, faltantes: (a.brechas || []).slice(0, 6).map((x) => String(x).slice(0, 140)), ia: a.por });
      }
      const nueva = await api.agregarOferta(o);
      if (!nueva) { toast('Esa oferta ya estaba en tu lista'); cerrarHoja(); return setTimeout(() => abrir(o.id), 260); }
      cerrarHoja();
      await alGuardar({ ...o, detalle: undefined, encontrado: nueva.encontrado || new Date().toISOString() });
    } catch (e) {
      toast(navigator.onLine ? `No se pudo guardar: ${e.message.slice(0, 90)}` : 'Sin conexión. Inténtalo cuando tengas señal', 4000);
      if ($('#a-ok')) { b.disabled = false; b.textContent = 'Agregar oferta'; }
    }
  };
  return h;
}
