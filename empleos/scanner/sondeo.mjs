// Sondeo temporal: qué portales dejan leer a un robot identificado y qué devuelven.
import { traerHTML, texto } from './fuentes.mjs';
const UA='Mozilla/5.0 (compatible; EmpleosJC/1.0; buscador personal; +https://github.com/juancnr25/Mirador-Satelital)';
const robots=new Map();
async function permitido(url){
  const u=new URL(url);
  if(!robots.has(u.origin)){ try{ const r=await fetch(u.origin+'/robots.txt',{headers:{'User-Agent':UA},signal:AbortSignal.timeout(15000)}); robots.set(u.origin,r.ok?await r.text():`#${r.status}`); }catch(e){ robots.set(u.origin,'#err '+e.message); } }
  const t=robots.get(u.origin); if(t.startsWith('#')&&t.length<60) return 'sin robots ('+t+')';
  let ag=[], reglas=[], ult=false; const g=[];
  for(const l of t.split(/\r?\n/)){ const m=l.replace(/#.*/,'').match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i); if(!m) continue;
    if(/user-agent/i.test(m[1])){ if(!ult){ ag=[]; reglas=[]; g.push([ag,reglas]); } ag.push(m[2].toLowerCase()); ult=true; } else { ult=false; reglas.push([m[1].toLowerCase(),m[2]]); } }
  const path=u.pathname+u.search, grupo=g.filter(x=>x[0].includes('*')).flatMap(x=>x[1]);
  let best=['allow',''];
  for(const [k,p] of grupo){ if(!p) continue; const re=new RegExp('^'+p.replace(/[.+?^${}()|[\]\\]/g,'\\$&').replace(/\*/g,'.*').replace(/\\\$$/,'$')); if(re.test(path)&&p.length>=best[1].length) best=[k,p]; }
  return best[0]==='allow'?'sí':'NO ('+best[1]+')';
}
const L=`https://pe.jooble.org/trabajo-supervisor-hse
https://pe.jooble.org/SearchResult?ukw=supervisor%20hse
https://pe.trabajo.org/empleo-supervisor-hse
https://pe.trabajo.org/empleos-supervisor-ssoma
https://bebee.com/pe/jobs?term=supervisor%20hse&location=peru
https://www.opcionempleo.com.pe/empleo?s=supervisor+hse&l=Per%C3%BA
https://www.opcionempleo.com.pe/trabajo-supervisor-hse.html
https://pe.talent.com/jobs?k=supervisor+hse&l=Peru
https://pe.talent.com/es/jobs?k=supervisor+hse
https://www.empleosperu.gob.pe/
https://mtpe-candidatos.empleosperu.gob.pe/search-jobs?q=supervisor%20ssoma
https://www.michaelpage.pe/jobs/health-safety
https://www.michaelpage.pe/jobs/oil-gas
https://api.smartrecruiters.com/v1/companies/SGS/postings?country=pe&limit=100
https://api.smartrecruiters.com/v1/companies/BureauVeritas/postings?country=pe&limit=100
https://pluspetrol.hiringroom.com/jobs
https://ransa.hiringroom.com/jobs
https://www.buscojobs.pe/ofertas/tc123/trabajo-de-seguridad
https://www.convocape.com/
https://www.convocape.com/feed/
https://www.convocatoriascas.com/
https://app.servir.gob.pe/DifusionOfertasExterno/faces/consultas/ofertas_laborales.xhtml
https://www.gob.pe/institucion/sunafil/campa%C3%B1as
https://www.gob.pe/busquedas?term=convocatoria%20cas%20sunafil
https://aplicativosweb10.sunafil.gob.pe/si.convocatoria/
https://www.trabajosdiarios.pe/
https://trabajando.pe/?s=ssoma
https://trabajando.pe/feed/?s=ssoma
https://pe.jobrapido.com/?w=supervisor%20hse
https://jobs.pe.trovit.com/index.php/cod.search_jobs/what_d.supervisor%20hse
https://www.convocatoriasdetrabajo.com/buscar-empleos-ssoma.html
https://www.convocatoriasdetrabajo.com/robots.txt
https://www.adecco.com.pe/ofertas-de-empleo
https://www.manpower.com.pe/
https://t.me/s/empleosssomaperu
https://t.me/s/ssomaperu
https://t.me/s/trabajosssoma`.split('\n');
for(const u of L){
  const p=await permitido(u); let s='';
  try{ const r=await fetch(u,{headers:{'User-Agent':UA,'Accept-Language':'es-PE,es;q=0.9'},redirect:'follow',signal:AbortSignal.timeout(25000)}); const t=await r.text();
    const n=(t.match(/ssoma|\bhse\b|hsse|seguridad y salud/gi)||[]).length, ld=(t.match(/"JobPosting"/g)||[]).length, tit=(t.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1]||'';
    const enl=[...t.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)].map(m=>[m[1],texto(m[2])]).filter(x=>/ssoma|hse|hsse|sst|seguridad y salud|ambiental/i.test(x[1])).slice(0,4);
    s=`${r.status} ${t.length}b hse=${n} ld=${ld} final=${r.url===u?'=':r.url} «${texto(tit).slice(0,80)}» ${JSON.stringify(enl).slice(0,700)}`;
  }catch(e){ s='ERR '+(e.cause?.code||e.message); }
  console.log(`SONDA robots:${p} | ${u}\n      ${s}`);
}
// IA con búsqueda web
const gk=(process.env.GROQ_API_KEY||'').trim(), mk=(process.env.GEMINI_API_KEY||'').trim();
const Q='Busca ofertas de empleo vigentes en Perú publicadas en los últimos 10 días para Supervisor HSE o SSOMA en hidrocarburos o gas (Loreto, Cusco, Ucayali, Piura, Lima). Lista hasta 8 con título, empresa, lugar y URL de la publicación.';
if(mk) for(const mod of ['gemini-3.6-flash','gemini-3.8-flash']) try{ const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${mod}:generateContent`,{method:'POST',headers:{'x-goog-api-key':mk,'content-type':'application/json'},body:JSON.stringify({contents:[{role:'user',parts:[{text:Q}]}],tools:[{google_search:{}}]})}); const j=await r.json(); const c=j.candidates?.[0];
  console.log('SONDA GEMINI',mod,r.status,(j.error?.message||'').slice(0,300)); console.log((c?.content?.parts||[]).map(p=>p.text||'').join('').slice(0,2500)); console.log(JSON.stringify((c?.groundingMetadata?.groundingChunks||[]).slice(0,12)).slice(0,2500)); if(r.ok) break; }catch(e){ console.log('SONDA GEMINI ERR',e.message); }
if(gk) try{ const r=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{authorization:`Bearer ${gk}`,'content-type':'application/json'},body:JSON.stringify({model:'openai/gpt-oss-120b',messages:[{role:'user',content:Q}],tools:[{type:'browser_search'}],tool_choice:'required',reasoning_effort:'low',max_completion_tokens:4000})}); const j=await r.json();
  console.log('SONDA GROQ',r.status,(j.error?.message||'').slice(0,300)); console.log((j.choices?.[0]?.message?.content||'').slice(0,2500)); console.log(JSON.stringify(j.choices?.[0]?.message?.executed_tools||[]).slice(0,3000)); }catch(e){ console.log('SONDA GROQ ERR',e.message); }
