// Pruebas del buscador sin red: node pruebas.mjs
import assert from 'node:assert/strict';
import { puntuar, carreraPedida, aFecha, aPublicado, huella, norm } from './puntaje.mjs';
import { reglaRobots, leerCDT, leerTO, leerTA, leerRSS, leerTB, leerOCA, fichaJSON, idDe } from './fuentes.mjs';
import { ofertasDeBusqueda, esOferta } from './ia.mjs';

const H = '2026-12-25';
let n = 0; const t = (nombre, fn) => { fn(); n++; console.log(`  ok  ${nombre}`); };

t('carrera directa en el requisito', () => {
  for (const s of ['Título profesional Ingeniero de Minas, Ing. Químico y Carreras afines, colegiado', 'Ingeniería Industrial, Ambiental, Química o afines', 'Bachiller en Ingeniería Química', 'Ing. Quimica']) assert.equal(carreraPedida(norm(s)), 'directa', s);
});
t('no confunde química con otras cosas', () => {
  for (const s of ['Título de químico farmacéutico, con grado de maestría', 'Ingeniero con manejo de productos químicos', 'Farmacia y Bioquímica', 'Ingeniero para limpieza química de tanques', 'Título en Administración']) assert.equal(carreraPedida(norm(s)), '', s);
  assert.equal(carreraPedida(norm('Ingeniero Ambiental o carreras afines')), 'afin');
});
t('fechas', () => {
  assert.equal(aFecha('30 dic 2026', H), '2026-12-30'); assert.equal(aFecha('11 de enero de 2027', H), '2027-01-11'); assert.equal(aFecha('8 ene', H), '2027-01-08');
  assert.equal(aFecha('Finaliza en 5 días', H), '2026-12-30'); assert.equal(aFecha('Finaliza hoy', H), H); assert.equal(aFecha('Finaliza mañana', H), '2026-12-26');
  assert.equal(aFecha('29/12/2026', H), '2026-12-29'); assert.equal(aFecha('2026-01-23', H), '2026-01-23'); assert.equal(aFecha('A tratar', H), '');
  assert.equal(aPublicado('hace 10 días', H), '2026-12-15'); assert.equal(aPublicado('Última actualización: hace más de 30 días', H), '2026-11-10'); assert.equal(aPublicado('ayer', H), '2026-12-24');
});
const cfg = { fuerte: ['hse', 'ssoma', 'hidrocarburos'], medio: ['supervisor', 'ambiental', 'seguridad'], excluir: ['practicante', 'docente'], zonas_preferidas: ['loreto', 'lima'], entidades_clave: ['oefa'], empresas: ['sodexo'] };
t('puntaje', () => {
  const lab = puntuar({ titulo: 'CAS N° 007: LABORATORISTA I', resumen: 'Título profesional Ingeniero de Minas, Ing. Químico y Carreras afines', lugar: 'Apurimac' }, cfg);
  assert.ok(lab.kw >= 30 && /tu carrera/.test(lab.razon), JSON.stringify(lab));
  assert.ok(puntuar({ titulo: 'CAS 12: CHOFER II', resumen: 'Conocimiento de hidrocarburos y hse', lugar: 'Loreto' }, cfg).kw <= 25);
  assert.ok(puntuar({ titulo: 'Supervisor HSE', entidad: 'Sodexo Peru', lugar: 'Iquitos, Loreto' }, cfg).kw >= 55);
  assert.equal(puntuar({ titulo: 'Practicante SSOMA' }, cfg).kw, 0); assert.equal(puntuar({ titulo: 'CURSO: Química General', resumen: 'Ing. Químico' }, cfg).kw, 0);
});
t('orden de los cargos', () => {
  const c = { ...cfg, fuerte: [...cfg.fuerte, 'ingeniero químico'] };
  const q = puntuar({ titulo: 'Ingeniero Químico', lugar: 'Lima' }, c).kw, a = puntuar({ titulo: 'Supervisor Ambiental', lugar: 'Lima' }, c).kw, h = puntuar({ titulo: 'Supervisor HSE', lugar: 'Lima' }, c).kw;
  assert.ok(h > q && a >= 40 && q >= 30, `${h} ${a} ${q}`);
});
t('misma oferta en dos portales', () => {
  assert.equal(huella({ titulo: 'SUPERVISOR HSE', entidad: 'SODEXO PERU', lugar: 'La Joya, Arequipa' }), huella({ titulo: 'Supervisor hse', entidad: 'Sodexo Peru S.A.C.', lugar: 'La Joya' }));
  assert.notEqual(huella({ titulo: 'Supervisor HSE', entidad: 'Sodexo', lugar: 'Lima' }), huella({ titulo: 'Supervisor HSE', entidad: 'Sodexo', lugar: 'Moquegua' }));
  assert.equal(huella({ titulo: 'Supervisor HSE' }), '');
});
t('robots.txt', () => {
  const r = 'User-agent: *\nDisallow: /privado/\nDisallow: /*?*location=\nAllow: /privado/ok\n\nUser-agent: GPTBot\nDisallow: /';
  assert.equal(reglaRobots(r, '/empleo-hse'), true); assert.equal(reglaRobots(r, '/privado/x'), false); assert.equal(reglaRobots(r, '/privado/ok'), true); assert.equal(reglaRobots(r, '/jobs?term=a&location=peru'), false);
  assert.equal(reglaRobots('User-agent: *\nDisallow: /', '/x'), false); assert.equal(reglaRobots('', '/x'), true); assert.equal(reglaRobots('User-agent: a\nUser-agent: *\nDisallow: /v$', '/v'), false);
});
t('lector del Estado con plazo', () => {
  const h = `<article><a href="/oportunidad-laboral-cas-007-lab-651489.html"><h2>CAS N° 007: LABORATORISTA I</h2></a><h3>UNIVERSIDAD MICAELA BASTIDAS</h3><span>Finaliza en 4 días</span><p>Título profesional Ingeniero de Minas, Ing. Químico y Carreras afines</p><div>Departamento</div><div>Apurimac</div><div>Sueldo</div><div>S/. 2500</div><div>Vigente hasta: 29 dic 2026</div></article>`;
  const [o] = leerCDT(h); assert.equal(o.cierre, '2026-12-29'); assert.equal(o.lugar, 'Apurimac'); assert.match(o.resumen, /Químico/);
});
t('trabajo.org', () => {
  const c = (id, a, b, l) => `<div class="j"><h2><a href="https://pe.trabajo.org/oferta-3134-${id}">${a}</a></h2><span>${b}</span><span>${l}</span><i>Nuevo</i><p>Buscamos un profesional titulado y colegiado con experiencia en operaciones de hidrocarburos.</p><a href="https://pe.trabajo.org/oferta-3134-${id}">Postular rápido →</a></div>`;
  const l = leerTO(c('775267de50051bf102ec85d779006a33', 'Supervisor hse', 'Sodexo Peru', 'La Joya') + c('9991c79b99d7a018d4822e23c1175a79', 'Supervisor Hse', 'WSP Global Inc.', 'Perú'));
  assert.equal(l.length, 2); assert.deepEqual([l[0].titulo, l[0].entidad, l[0].lugar], ['Supervisor hse', 'Sodexo Peru', 'La Joya']); assert.match(l[0].resumen, /hidrocarburos/);
});
t('talent.com', () => {
  const l = leerTA('<section><a href="/view?id=650363613253215958"><h2>SUPERVISOR HSE</h2></a><div>SODEXO PERU</div><div>La Joya, Arequipa, Peru</div><span>Última actualización: hace 10 días</span></section><section><a href="/view?id=1"><h2>HSE Supervisor</h2></a><div>ConeTec</div><div>Chorrillos, Lima, Peru</div></section>');
  assert.equal(l.length, 2); assert.equal(l[0].entidad, 'SODEXO PERU'); assert.equal(l[0].lugar, 'La Joya, Arequipa'); assert.ok(l[0].publicado); assert.notEqual(idDe(l[0].url), idDe(l[1].url));
});
t('canales RSS', () => {
  const it = (l, ti, d) => `<item><title>${ti}</title><link>${l}</link><pubDate>Fri, 18 Dec 2026 22:11:55 +0000</pubDate><description><![CDATA[<p>${d}</p>]]></description></item>`;
  const x = leerTB(`<rss>${it('https://trabajando.pe/como-es-trabajar/', 'Artículo', 'x')}${it('https://trabajando.pe/trabajo/grupo-la-libertad-13-especialista/', 'Especialista &amp; SSO', 'Pide 3 años')}</rss>`);
  assert.equal(x.length, 1); assert.equal(x[0].titulo, 'Especialista & SSO'); assert.equal(x[0].publicado, '2026-12-18'); assert.equal(x[0].lugar, 'La libertad');
  assert.equal(leerOCA(`<rss>${it('https://ocaglobal.teamtailor.com/jobs/1-a', 'Técnico', 'Puesto en Madrid')}${it('https://ocaglobal.teamtailor.com/jobs/2-b', 'Supervisor SSOMA - Lima', 'Perú')}</rss>`).length, 1);
});
t('ficha JSON-LD', () => {
  const f = fichaJSON('<script type="application/ld+json">{"@type":"JobPosting","title":"Supervisor","datePosted":"2026-12-09 08:45:39","validThrough":"2027-01-23","hiringOrganization":{"name":"ACME"},"jobLocation":{"address":{"addressLocality":"Iquitos","addressRegion":"Loreto"}},"baseSalary":{"value":{"minValue":2000,"maxValue":2500}},"description":"&lt;p&gt;Requisitos: titulado&lt;/p&gt;"}</script>');
  assert.deepEqual([f.publicado, f.cierre, f.entidad, f.lugar, f.sueldo, f.texto], ['2026-12-09', '2027-01-23', 'ACME', 'Iquitos, Loreto', 'S/ 2000 a 2500', 'Requisitos: titulado']);
  assert.equal(fichaJSON('<script type="application/ld+json">{roto</script>'), null);
});
t('la búsqueda web solo acepta enlaces reales de ofertas', () => {
  const m = { content: '{"ofertas":[{"titulo":"Supervisor HSEQ","empresa":"Confipetrol","lugar":"Lima","url":"https://www.bumeran.com.pe/empleos/supervisor-hseq-1118699396.html"},{"titulo":"Inventada","url":"https://www.bumeran.com.pe/empleos/inventada-1234567.html"}]}',
    executed_tools: [{ search_results: { results: [{ title: 'Supervisor HSEQ - Hidrocarburos - diciembre 2026 | Bumeran Perú', url: 'https://www.bumeran.com.pe/empleos/supervisor-hseq-1118699396.html?utm_source=x' }, { title: 'Viejo - marzo 2025 | Bumeran', url: 'https://www.bumeran.com.pe/empleos/viejo-111111111.html' }, { title: '103 empleos', url: 'https://pe.linkedin.com/jobs/supervisor-empleos' }] } }] };
  const l = ofertasDeBusqueda(m, 2026); assert.equal(l.length, 1); assert.equal(l[0].titulo, 'Supervisor HSEQ - Hidrocarburos'); assert.equal(l[0].entidad, 'Confipetrol');
  assert.equal(esOferta('https://pe.computrabajo.com/trabajo-de-hse-en-loreto'), false);
});
console.log(`${n} pruebas correctas`);
