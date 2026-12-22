// Evaluación con IA: Groq y Gemini, con respaldo mutuo.
const SISTEMA = `Eres un reclutador senior de HSE/SSOMA en hidrocarburos, minería y sector público del Perú.
Evalúa qué tan bien calza la OFERTA con el PERFIL del candidato.
Responde SOLO un objeto JSON con esta forma:
{"puntaje": entero 0-100, "motivo": "máximo 2 frases en español, concretas", "faltantes": ["requisito que no cumple", "..."], "cumple_minimos": true o false}
Criterios:
- 80 a 100: puesto de HSE, SSOMA, seguridad industrial o de procesos, fiscalización laboral o ambiental, supervisión ambiental o afín, y cumple carrera, años y certificaciones mínimas.
- 50 a 79: área afín pero le falta algún requisito o la ubicación/régimen no está claro.
- 0 a 49: otra área o carrera que no acepta Ingeniería Química, o requisitos que no cumple.
Si la oferta pide un título o certificación que el perfil no tiene, inclúyelo en "faltantes".`;

function extraerJSON(t) {
  if (!t) return null;
  const i = t.indexOf('{');
  const j = t.lastIndexOf('}');
  if (i < 0 || j <= i) return null;
  try { return JSON.parse(t.slice(i, j + 1)); } catch { return null; }
}

function mensajeUsuario(perfil, o) {
  return `PERFIL:\n${perfil}\n\nOFERTA:\nTítulo: ${o.titulo}\nEntidad/empresa: ${o.entidad || '-'}\nLugar: ${o.lugar || '-'}\nSueldo: ${o.sueldo || '-'}\nContrato: ${o.contrato || '-'}\nCierre: ${o.cierre || '-'}\nFuente: ${o.fuente}\nResumen: ${o.resumen || '-'}\nDetalle de la publicación:\n${(o.detalle || '').slice(0, 3500) || '-'}`;
}

async function groq(modelo, usuario) {
  const key = (process.env.GROQ_API_KEY || "").trim();
  if (!key) throw new Error('sin GROQ_API_KEY');
  const cuerpo = {
    model: modelo,
    messages: [{ role: 'system', content: SISTEMA }, { role: 'user', content: usuario }],
    response_format: { type: 'json_object' },
    max_completion_tokens: 900,
  };
  if (modelo.startsWith('openai/gpt-oss')) cuerpo.reasoning_effort = 'low';
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(45000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Groq ${r.status}: ${(j.error?.message || '').slice(0, 160)}`);
  const out = extraerJSON(j.choices?.[0]?.message?.content);
  if (!out) throw new Error('Groq: respuesta sin JSON');
  return out;
}

async function gemini(modelo, usuario) {
  const key = (process.env.GEMINI_API_KEY || "").trim();
  if (!key) throw new Error('sin GEMINI_API_KEY');
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SISTEMA }] },
      contents: [{ role: 'user', parts: [{ text: usuario }] }],
      generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 900 },
    }),
    signal: AbortSignal.timeout(45000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Gemini ${r.status}: ${(j.error?.message || '').slice(0, 160)}`);
  const t = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
  const out = extraerJSON(t);
  if (!out) throw new Error('Gemini: respuesta sin JSON');
  return out;
}

export function iaDisponible() {
  return Boolean(process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY);
}

// Devuelve { puntaje, motivo, faltantes, ia } o null si ninguna IA respondió.
export async function evaluar(o, cfg, errores) {
  const ia = cfg.ia || {};
  const mG = ia.groq_modelo || 'openai/gpt-oss-120b';
  const mM = ia.gemini_modelo || 'gemini-3.6-flash';
  const usuario = mensajeUsuario(cfg.perfil || '', o);
  const limpio = (x, nombre) => ({
    puntaje: Math.max(0, Math.min(100, Math.round(Number(x.puntaje) || 0))),
    motivo: String(x.motivo || '').slice(0, 400),
    faltantes: Array.isArray(x.faltantes) ? x.faltantes.slice(0, 6).map((s) => String(s).slice(0, 140)) : [],
    ia: nombre,
  });
  const intentar = async (nombre) => {
    try {
      return limpio(nombre === 'groq' ? await groq(mG, usuario) : await gemini(mM, usuario), nombre === 'groq' ? `Groq ${mG}` : `Gemini ${mM}`);
    } catch (e) {
      if (!/^sin /.test(e.message)) errores.push(e.message);
      return null;
    }
  };
  const prov = ia.proveedor || 'groq';
  if (prov === 'ambos') {
    const [a, b] = await Promise.all([intentar('groq'), intentar('gemini')]);
    if (a && b) return { ...a, puntaje: Math.round((a.puntaje + b.puntaje) / 2), motivo: a.motivo, faltantes: [...new Set([...a.faltantes, ...b.faltantes])], ia: 'Groq + Gemini' };
    return a || b;
  }
  const orden = prov === 'gemini' ? ['gemini', 'groq'] : ['groq', 'gemini'];
  return (await intentar(orden[0])) || (await intentar(orden[1]));
}
