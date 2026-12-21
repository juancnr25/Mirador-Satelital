// Diagnóstico: prueba qué bolsas de empleo responden desde GitHub Actions y qué enlaces devuelven.
import { traerHTML, texto } from './fuentes.mjs';

const PRUEBAS = [
  ['Computrabajo', 'https://pe.computrabajo.com/trabajo-de-hse-en-loreto'],
  ['Bumeran', 'https://www.bumeran.com.pe/empleos-busqueda-hse.html'],
  ['Indeed', 'https://pe.indeed.com/jobs?q=hse&l=Loreto'],
  ['Jooble', 'https://pe.jooble.org/trabajo-hse/Loreto'],
  ['Mipleo', 'https://www.mipleo.com.pe/trabajo/hse/loreto/'],
  ['Opcionempleo', 'https://www.opcionempleo.com.pe/buscar/empleos?s=hse&l=Loreto'],
  ['Perutrabajos', 'https://www.perutrabajos.com/'],
  ['LinkedIn guest', 'https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=HSE&location=Per%C3%BA&start=0'],
  ['Talento Peru', 'https://app.servir.gob.pe/DifusionOfertasExterno/faces/consultas/ofertas_laborales.xhtml'],
  ['SUNAFIL convocatorias', 'https://aplicativosweb10.sunafil.gob.pe/si.convocatoria/'],
  ['gob.pe SUNAFIL', 'https://www.gob.pe/institucion/sunafil/convocatorias'],
  ['Trabajando.pe', 'https://www.trabajando.pe/trabajo-empleo/hse'],
  ['Laborum', 'https://www.laborum.pe/empleos-busqueda-hse.html'],
];

for (const [nombre, url] of PRUEBAS) {
  try {
    const html = await traerHTML(url);
    const enlaces = [...html.matchAll(/<a\b[^>]*href="([^"#]+)"[^>]*>([\s\S]*?)<\/a>/gi)]
      .map((m) => [m[1], texto(m[2])])
      .filter(([, t]) => t.length > 12 && t.length < 160 && /hse|ssoma|seguridad|supervisor|ingenier|sst/i.test(t));
    console.log(`OK  ${nombre}: ${html.length} bytes, ${enlaces.length} enlaces útiles`);
    for (const [h, t] of enlaces.slice(0, 6)) console.log(`      ${t}  ->  ${h.slice(0, 140)}`);
  } catch (e) {
    console.log(`ERR ${nombre}: ${e.message}`);
  }
}
