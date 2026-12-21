// Puntaje por palabras clave (0 a 100). Filtra antes de gastar consultas de IA.
export const norm = (s = '') => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function tiene(textoNorm, termino) {
  const t = norm(termino).trim();
  if (!t) return false;
  if (t.length <= 4) return new RegExp(`(^|[^a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(textoNorm);
  return textoNorm.includes(t);
}

const RE_REGIMEN = /\b(\d{1,2})\s*(x|×|\*|por)\s*(\d{1,2})\b/;

export function puntuar(o, cfg) {
  const titulo = norm(o.titulo);
  const resto = norm([o.entidad, o.lugar, o.resumen, o.contrato, o.detalle].filter(Boolean).join(' '));
  const todo = `${titulo} ${resto}`;

  const excluida = (cfg.excluir || []).find((x) => tiene(titulo, x));
  if (excluida) return { kw: 0, razon: `excluida por "${excluida}"` };

  const unicos = (l) => [...new Set((l || []).map((x) => norm(x).trim()).filter(Boolean))];
  const fuerte = unicos(cfg.fuerte);
  const medio = unicos(cfg.medio).filter((x) => !fuerte.includes(x));
  const fT = fuerte.filter((x) => tiene(titulo, x));
  const fR = fuerte.filter((x) => !fT.includes(x) && tiene(resto, x));
  const mT = medio.filter((x) => tiene(titulo, x));
  const mR = medio.filter((x) => !mT.includes(x) && tiene(resto, x));

  let s = 0;
  if (fT.length) s += 30 + Math.min(20, (fT.length - 1) * 10);
  s += Math.min(20, fR.length * 7);
  s += Math.min(24, mT.length * 8);
  s += Math.min(9, mR.length * 3);

  const razones = [];
  if ((cfg.zonas_preferidas || []).some((z) => tiene(norm(o.lugar), z) || tiene(titulo, z))) { s += 10; razones.push('zona'); }
  if (RE_REGIMEN.test(todo)) { s += 10; razones.push('régimen'); }
  if ((cfg.entidades_clave || []).some((e) => tiene(norm(o.entidad), e) || tiene(titulo, e))) { s += 15; razones.push('entidad clave'); }
  if ((cfg.empresas || []).some((e) => tiene(norm(o.entidad), e))) { s += 10; razones.push('empresa del sector'); }

  // Un título sin ningún término del perfil no pasa por más que el texto lo mencione.
  if (!fT.length && !mT.length) s = Math.min(s, 25);

  return { kw: Math.max(0, Math.min(100, s)), razon: [...fT, ...mT].slice(0, 4).concat(razones).join(', ') };
}
