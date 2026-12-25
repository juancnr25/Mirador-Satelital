// Reglas de la lista: vigencia, zona, filtros y etapas. Sin pantalla, para poder probarlas solas.
import { norm, aFecha, hoyLima, diasEntre, puntuar } from '../scanner/puntaje.mjs';

export const ETAPAS = [
  ['por', 'Por postular', 'Guardaste la oferta y todavía no envías tus documentos.'],
  ['enviada', 'Enviada', 'Ya postulaste. Falta que respondan.'],
  ['evaluacion', 'En evaluación', 'Revisan tu CV o te tomaron un examen.'],
  ['entrevista', 'Entrevista', 'Te citaron o ya te entrevistaron.'],
  ['propuesta', 'Propuesta', 'Te hicieron una oferta.'],
  ['cerrada', 'No salió', 'El proceso terminó sin contrato.'],
];
export const nombreEtapa = (k) => ETAPAS.find((e) => e[0] === k)?.[1] || '';

const SELVA = /\b(loreto|iquitos|nauta|yurimaguas|requena|puinahua|contamana|trompeteros|andoas|ucayali|pucallpa|atalaya|san martin|tarapoto|moyobamba|juanjui|madre de dios|puerto maldonado|amazonas|bagua|chachapoyas|camisea|malvinas|echarati|megantoni|kiteni|selva|lote \d{1,3})\b/;
const OTRAS = /\b(arequipa|cusco|cuzco|piura|talara|paita|la libertad|trujillo|viru|ancash|chimbote|huaraz|cajamarca|junin|huancayo|la oroya|pasco|ica|pisco|nazca|marcona|moquegua|ilo|tacna|puno|juliaca|apurimac|ayacucho|huancavelica|huanuco|lambayeque|chiclayo|tumbes)\b/;
const LIMA = /\b(lima|callao|ate|san isidro|miraflores|surco|san borja|huachipa|lurin|lurigancho|villa el salvador|magdalena|chorrillos|los olivos|la victoria|puente piedra|mi peru|ventanilla|brena|pueblo libre|san miguel|jesus maria|comas|independencia|santa anita|el agustino|san luis|la molina|barranco|lince|rimac|chaclacayo|huacho|cajamarquilla)\b/;
export function zonaDe(o) {
  const l = norm(o.lugar); const t = `${l} ${norm(o.titulo)}`;
  if (/\b(remoto|teletrabajo|virtual)\b/.test(t)) return 'remoto';
  if (SELVA.test(t)) return 'selva';
  if (OTRAS.test(l)) return 'resto';
  if (LIMA.test(l)) return 'lima';
  return OTRAS.test(t) ? 'resto' : LIMA.test(t) ? 'lima' : 'resto';
}

export const cierreDe = (o, hoy = hoyLima()) => aFecha(o.cierre, o.encontrado ? hoyLima(new Date(o.encontrado).getTime()) : hoy);
export const diasCierre = (o, hoy = hoyLima()) => { const c = cierreDe(o, hoy); return c ? diasEntre(hoy, c) : null; };
export function vigente(o, hoy = hoyLima()) {
  const d = diasCierre(o, hoy);
  if (d !== null) return d >= 0;
  return diasEntre(hoyLima(new Date(o.encontrado).getTime()), hoy) <= 35;
}
// Se vuelve a pasar por tus exclusiones: si agregas una en Ajustes, lo que ya estaba guardado también se oculta.
export const excluida = (o, cfg) => puntuar({ ...o, detalle: '' }, cfg).excluida;

export function filtrar(ofertas, { q = '', sector = '', zona = '', pronto = false, orden = 'calce' }, { hoy = hoyLima(), estado = () => 'nueva', cfg = {}, ver = 'nueva' } = {}) {
  const b = norm(q).trim().split(/\s+/).filter(Boolean);
  const l = ofertas.filter((o) => {
    if (estado(o.id) !== ver) return false;
    if (ver === 'nueva' && (!vigente(o, hoy) || excluida(o, cfg))) return false;
    if (sector && o.sector !== sector) return false;
    if (zona && zonaDe(o) !== zona) return false;
    if (pronto) { const d = diasCierre(o, hoy); if (d === null || d > 5) return false; }
    if (b.length) { const t = norm([o.titulo, o.entidad, o.lugar, o.fuente, o.resumen].join(' ')); if (!b.every((x) => t.includes(x))) return false; }
    return true;
  });
  const cierra = (o) => { const d = diasCierre(o, hoy); return d === null ? 999 : d; };
  const orden_ = { calce: (a, c) => c.puntaje - a.puntaje, cierre: (a, c) => cierra(a) - cierra(c) || c.puntaje - a.puntaje, fecha: () => 0 }[orden];
  return l.sort((a, c) => orden_(a, c) || new Date(c.encontrado) - new Date(a.encontrado));
}
