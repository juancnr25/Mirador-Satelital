// Gráficos de Ceniza: ambiente por campaña, niebla con altura, texturas generadas, sombreadores de superficie y postproceso.
import * as THREE from 'three';

// Dirección del sol en coordenadas del mundo: delante, arriba y a un lado, para que se vea al fondo del pasillo.
export const SUN=new THREE.Vector3(.86,.3,-.4).normalize();

// Complemento visual de cada campaña (los colores base siguen en CAMPS).
export const LOOKS=[
{top:'#4c3426',mid:'#a8784a',hor:'#f0c486',sun:'#ffe4b0',glow:'#ffcf88',fog:'#8f7358',dust:'#a89470',acc:.34,wet:.12,grass:'#8c8a52',lift:[.002,.004,.012],gain:[1.04,1,.94],sat:.98,weather:'ash',expo:1.0},
{top:'#14161e',mid:'#464c5c',hor:'#98a0b4',sun:'#dfe6f4',glow:'#aeb8cc',fog:'#555a68',dust:'#8e9096',acc:.5,wet:.85,grass:'#6e6c66',lift:[0,.003,.012],gain:[.94,.99,1.08],sat:.9,weather:'rain',expo:1.12},
{top:'#160402',mid:'#5c160a',hor:'#e8661f',sun:'#ffc070',glow:'#ff7830',fog:'#5e2416',dust:'#241009',acc:.45,wet:0,grass:null,lift:[.014,0,0],gain:[1.07,.97,.9],sat:.95,weather:'ember',expo:1.08},
{top:'#041014',mid:'#16404a',hor:'#6ec8b0',sun:'#d8fff0',glow:'#8ae8cc',fog:'#24575a',dust:'#3f7a44',acc:.52,wet:.7,grass:'#4f9c5c',lift:[0,.008,.008],gain:[.9,1.05,1.02],sat:1.05,weather:'firefly',expo:1.14},
{top:'#46525f',mid:'#92a0b0',hor:'#e6edf4',sun:'#ffffff',glow:'#f2f6ff',fog:'#aab4c0',dust:'#eef3fa',acc:.72,wet:.15,grass:'#c4ccd2',lift:[0,.002,.01],gain:[.98,1,1.05],sat:.92,weather:'snow',expo:.92},
{top:'#12061f',mid:'#4a2a68',hor:'#f09a9c',sun:'#ffd0b8',glow:'#ff9ac0',fog:'#66406c',dust:'#c69ac6',acc:.34,wet:0,grass:'#8e5e84',lift:[.006,0,.014],gain:[1.06,.95,1.07],sat:1.1,weather:'sand',expo:1.26},
{top:'#030108',mid:'#16081a',hor:'#7a1026',sun:'#ff8890',glow:'#ff3048',fog:'#260c16',dust:'#1a0a10',acc:.3,wet:.75,grass:null,lift:[.006,0,.012],gain:[1.08,.92,1],sat:1.08,weather:'spark',expo:1.22,stars:true},
{top:'#1c1206',mid:'#80581e',hor:'#ffe08a',sun:'#fff2c0',glow:'#ffd86a',fog:'#8a662a',dust:'#e0b850',acc:.38,wet:0,grass:'#c8a444',lift:[.012,.007,0],gain:[1.09,1.01,.86],sat:1.12,weather:'gold',expo:1.02}];

const lin=h=>new THREE.Color(h);
const v3=c=>`vec3(${c.r.toFixed(5)},${c.g.toFixed(5)},${c.b.toFixed(5)})`;
const f=n=>Number(n).toFixed(5);

/* ---------- niebla: exponencial + acumulada en lo profundo + resplandor hacia el sol ----------
   Se reemplazan los fragmentos de Three.js una sola vez (cada cambio de campaña recarga la página). */
export function installFog(look){
const C=THREE.ShaderChunk,s=`vec3(${f(SUN.x)},${f(SUN.y)},${f(SUN.z)})`;
C.fog_pars_vertex='#ifdef USE_FOG\nvarying float vFogDepth;\nvarying vec3 vFogW;\n#endif';
C.fog_vertex='#ifdef USE_FOG\nvFogDepth=-mvPosition.z;\nvFogW=mvPosition.xyz*mat3(viewMatrix)+cameraPosition;\n#endif';
C.fog_pars_fragment=`#ifdef USE_FOG
uniform vec3 fogColor;
varying float vFogDepth;
varying vec3 vFogW;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear;
uniform float fogFar;
#endif
#endif`;
C.fog_fragment=`#ifdef USE_FOG
{
float fd=fogDensity*vFogDepth;
float ff=1.0-exp(-fd*fd);
float deep=clamp((-1.0-vFogW.y)/17.0,0.0,1.0);
ff=mix(ff,1.0,deep*0.93);
vec3 fdir=normalize(vFogW-cameraPosition);
float toSun=pow(max(dot(fdir,${s}),0.0),5.0);
vec3 fc=mix(fogColor,${v3(lin(look.glow))},toSun*0.62);
gl_FragColor.rgb=mix(gl_FragColor.rgb,fc,ff);
}
#endif`;
}

/* ---------- texturas generadas: color + relieve ---------- */
function hash(x,y,s){let h=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(s,1274126177);h=Math.imul(h^(h>>>13),1103515245);return((h^(h>>>16))>>>0)/4294967296}
const sm=t=>t*t*(3-2*t);
function noise(x,y,p,s){const ix=Math.floor(x),iy=Math.floor(y),fx=sm(x-ix),fy=sm(y-iy),m=v=>((v%p)+p)%p;
const a=hash(m(ix),m(iy),s),b=hash(m(ix+1),m(iy),s),c=hash(m(ix),m(iy+1),s),d=hash(m(ix+1),m(iy+1),s);
return a+(b-a)*fx+(c-a)*fy+(a-b-c+d)*fx*fy}
function fbm(x,y,p,s,o=4){let v=0,a=.5,k=1;for(let i=0;i<o;i++){v+=a*noise(x*k,y*k,p*k,s+i*17);a*=.5;k*=2}return v/(1-Math.pow(.5,o))}
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v;

function surface(N,fn,bump,aniso){
const col=document.createElement('canvas'),nor=document.createElement('canvas');col.width=col.height=nor.width=nor.height=N;
const cg=col.getContext('2d'),ng=nor.getContext('2d'),ci=cg.createImageData(N,N),ni=ng.createImageData(N,N),H=new Float32Array(N*N),out=[0,0,0,0];
for(let y=0;y<N;y++)for(let x=0;x<N;x++){fn(x,y,out);const i=y*N+x;H[i]=out[0];ci.data[i*4]=clamp(out[1])*255;ci.data[i*4+1]=clamp(out[2])*255;ci.data[i*4+2]=clamp(out[3])*255;ci.data[i*4+3]=255}
for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=y*N+x,l=H[y*N+((x+N-1)%N)],r=H[y*N+((x+1)%N)],u=H[((y+N-1)%N)*N+x],d=H[((y+1)%N)*N+x];
let nx=(l-r)*bump,ny=(d-u)*bump,nz=1;const k=1/Math.hypot(nx,ny,nz);ni.data[i*4]=(nx*k*.5+.5)*255;ni.data[i*4+1]=(ny*k*.5+.5)*255;ni.data[i*4+2]=(nz*k*.5+.5)*255;ni.data[i*4+3]=255}
cg.putImageData(ci,0,0);ng.putImageData(ni,0,0);
const map=new THREE.CanvasTexture(col),normalMap=new THREE.CanvasTexture(nor);map.colorSpace=THREE.SRGBColorSpace;
for(const t of [map,normalMap]){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=aniso}
return {map,normalMap}}

// Sillería: hileras de bloques de ancho irregular, cantos gastados, grietas y manchas.
function blocks(N,rows,minW,maxW,seed,wear){
const rh=N/rows,list=[];for(let r=0;r<rows;r++){const cuts=[];let x=hash(r,1,seed)*maxW*N;const x0=x;while(x<x0+N-minW*N){cuts.push(x);x+=N*(minW+hash(r,cuts.length+2,seed)*(maxW-minW))}list.push(cuts)}
return (x,y,o)=>{const wob=(fbm(x/N*12,y/N*12,12,seed+3,3)-.5)*9,yy=y+wob*.5,row=((Math.floor(yy/rh)%rows)+rows)%rows,cuts=list[row],xx=x+wob;
let k=cuts.length-1,u=((xx-cuts[0])%N+N)%N+cuts[0];for(let i=0;i<cuts.length;i++){const a=cuts[i],b=i+1<cuts.length?cuts[i+1]:cuts[0]+N;if(u>=a&&u<b){k=i;break}}
const a=cuts[k],b=k+1<cuts.length?cuts[k+1]:cuts[0]+N,ly=((yy%rh)+rh)%rh,d=Math.min(u-a,b-u,ly,rh-ly);
const n=fbm(x/N*8,y/N*8,8,seed+9,5),fine=noise(x/N*128,y/N*128,128,seed+5),chip=fbm(x/N*26,y/N*26,26,seed+11,3);
const edge=sm(clamp((d-1.5-Math.max(0,chip-.56)*wear*60)/9)),tone=.7+hash(row,k,seed+1)*.3;
const cr=fbm(x/N*5,y/N*5,5,seed+21+((row*7+k)%3),4),crack=hash(row,k,seed+2)<.42?clamp(1-Math.abs(cr-.5)*95):0;
let h=edge*(.78+n*.3+fine*.05+(hash(row,k,seed+4)-.5)*.16)-crack*.3;
let v=tone*(.74+n*.5)+(fine-.5)*.13;v*=.42+.58*edge;v*=1-crack*.45;
const streak=noise(x/N*40,.5,40,seed+31);if(streak>.62)v*=1-(streak-.62)*.55;
const warm=(hash(row,k,seed+6)-.5)*.07;o[0]=h;o[1]=v*(1+warm);o[2]=v;o[3]=v*(1-warm)}}

export function makeTextures(renderer){
const a=Math.min(4,renderer.capabilities.getMaxAnisotropy());
const wall=surface(512,blocks(512,4,.24,.46,101,.55),5.5,a);
const floor=surface(512,blocks(512,3,.28,.44,207,.9),4.5,a);
const metal=surface(256,(x,y,o)=>{const n=fbm(x/256*6,y/256*6,6,301,5),sc=noise(x/256*90,y/256*4,90,302),rv=Math.hypot((x%64)-32,(y%64)-32)<5?1:0;
o[0]=n*.3+rv*.9;const v=.66+n*.5+(sc>.7?.14:0)+rv*.12,rust=clamp((fbm(x/256*9,y/256*9,9,303,4)-.54)*4);o[1]=v*(1+rust*.18);o[2]=v*(1-rust*.16);o[3]=v*(1-rust*.36)},2.6,a);
return {wall,floor,metal}}

// Coordenadas de textura en metros según la cara: sin estiramientos y continuas entre piezas vecinas.
export function boxUV(g,ox=0,oy=0,oz=0,s=3){
const p=g.attributes.position,n=g.attributes.normal;let uv=g.attributes.uv;if(!uv||uv.count!==p.count){uv=new THREE.BufferAttribute(new Float32Array(p.count*2),2);g.setAttribute('uv',uv)}
for(let i=0;i<p.count;i++){const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i)),az=Math.abs(n.getZ(i)),x=p.getX(i)+ox,y=p.getY(i)+oy,z=p.getZ(i)+oz;
if(ax>=ay&&ax>=az)uv.setXY(i,z/s,y/s);else if(ay>=az)uv.setXY(i,x/s,z/s);else uv.setXY(i,x/s,y/s)}
return g}

/* ---------- sombreador de superficie: variación a gran escala, oclusión junto al suelo, polvo/nieve/musgo y charcos ---------- */
const NOISE_GLSL=`float cHash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
float cNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(cHash(i),cHash(i+vec2(1,0)),f.x),mix(cHash(i+vec2(0,1)),cHash(i+vec2(1,1)),f.x),f.y);}`;
export function worldPatch(mat,{key,dust,acc=0,wet=0,floor=false,half=8.5}){
const d=lin(dust);
mat.onBeforeCompile=sh=>{
sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;')
.replace('#include <fog_vertex>',`#include <fog_vertex>
{vec4 wp4=vec4(transformed,1.0);vec3 on=objectNormal;
#ifdef USE_INSTANCING
wp4=instanceMatrix*wp4;on=mat3(instanceMatrix)*on;
#endif
vWP=(modelMatrix*wp4).xyz;vWN=normalize(mat3(modelMatrix)*on);}`);
sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;\n'+NOISE_GLSL)
.replace('#include <map_fragment>',`#include <map_fragment>
float cUp=smoothstep(0.55,0.9,vWN.y);
float cN1=cNoise(vWP.xz*0.27+vWP.y*0.19),cN2=cNoise(vWP.xz*1.9+vec2(vWP.y*1.4,0.0));
diffuseColor.rgb*=0.72+0.56*cN1;
diffuseColor.rgb*=mix(mix(0.46,1.0,smoothstep(0.0,1.25,vWP.y)),1.0,max(cUp,step(vWP.y,-0.05)));
float cAcc=cUp*smoothstep(1.0-${f(acc)},1.3-${f(acc)},cN1*0.55+cN2*0.45);
${floor?`float cEdge=cUp*smoothstep(${f(half-2.6)},${f(half)},abs(vWP.z));
cAcc=max(cAcc,cEdge*smoothstep(0.25,0.75,cN2+cEdge*0.3)*${f(Math.min(1,acc*2))});
diffuseColor.rgb*=1.0-cEdge*0.34;`:''}
diffuseColor.rgb=mix(diffuseColor.rgb,${v3(d)}*(0.75+0.35*cN2),cAcc);
float cWet=${f(wet)}*cUp*smoothstep(0.5,0.68,cNoise(vWP.xz*0.42+7.0)*0.75+cN2*0.25);
diffuseColor.rgb*=1.0-cWet*0.5;`)
.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(roughnessFactor,1.0,cAcc),0.07,cWet);')
.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,max(cWet,cAcc*0.55)));');
};
mat.customProgramCacheKey=()=>'w:'+key;
return mat}

// Contraluz: dibuja un borde luminoso para separar personajes del fondo.
export function rim(mat,color,k=.6,pow=2.4){const c=lin(color);
mat.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
totalEmissiveRadiance+=${v3(c)}*pow(1.0-saturate(dot(normalize(vViewPosition),normal)),${f(pow)})*${f(k)};`)};
mat.customProgramCacheKey=()=>'r:'+color+k+pow;return mat}

// Reflejos ambientales: una esfera con los colores del cielo de la campaña.
export function makeEnv(renderer,look){
const s=new THREE.Scene(),m=new THREE.ShaderMaterial({side:THREE.BackSide,uniforms:{},vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
fragmentShader:`varying vec3 d;void main(){vec3 n=normalize(d);vec3 c=mix(${v3(lin(look.hor))},${v3(lin(look.mid))},smoothstep(0.,.35,n.y));c=mix(c,${v3(lin(look.top))},smoothstep(.35,1.,n.y));c=mix(c,${v3(lin(look.fog).multiplyScalar(.25))},smoothstep(0.,-.4,n.y));c+=${v3(lin(look.sun))}*pow(max(dot(n,vec3(${f(SUN.x)},${f(SUN.y)},${f(SUN.z)})),0.),40.)*5.;gl_FragColor=vec4(c,1.);}`});
s.add(new THREE.Mesh(new THREE.SphereGeometry(10,32,16),m));
const p=new THREE.PMREMGenerator(renderer),t=p.fromScene(s,.02).texture;p.dispose();m.dispose();return t}

/* ---------- postproceso: brillo, rayos de sol, tono cinematográfico y color por campaña ---------- */
const VS='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
export function createPipeline(renderer,scene,camera,look){
const tri=new THREE.BufferGeometry();tri.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));tri.setAttribute('uv',new THREE.BufferAttribute(new Float32Array([0,0,2,0,0,2]),2));
const quad=new THREE.Mesh(tri),qs=new THREE.Scene(),qc=new THREE.OrthographicCamera(-1,1,1,-1,0,1);quad.frustumCulled=false;qs.add(quad);
const mk=(uniforms,fs,extra)=>new THREE.ShaderMaterial(Object.assign({uniforms,vertexShader:VS,fragmentShader:'varying vec2 vUv;\n'+fs,depthTest:false,depthWrite:false},extra||{}));
const down=mk({t:{value:null},d:{value:new THREE.Vector2()},th:{value:0}},`uniform sampler2D t;uniform vec2 d;uniform float th;
void main(){vec3 s=texture2D(t,vUv).rgb*4.+texture2D(t,vUv-d).rgb+texture2D(t,vUv+d).rgb+texture2D(t,vUv+vec2(d.x,-d.y)).rgb+texture2D(t,vUv+vec2(-d.x,d.y)).rgb;s/=8.;
if(th>0.){s=min(s,vec3(9.));float l=max(s.r,max(s.g,s.b));s*=max(l-th,0.)/max(l,1e-4);}gl_FragColor=vec4(s,1.);}`);
const up=mk({t:{value:null},d:{value:new THREE.Vector2()}},`uniform sampler2D t;uniform vec2 d;
void main(){vec3 s=texture2D(t,vUv+vec2(-d.x*2.,0)).rgb+texture2D(t,vUv+vec2(d.x*2.,0)).rgb+texture2D(t,vUv+vec2(0,-d.y*2.)).rgb+texture2D(t,vUv+vec2(0,d.y*2.)).rgb;
s+=(texture2D(t,vUv+d).rgb+texture2D(t,vUv-d).rgb+texture2D(t,vUv+vec2(d.x,-d.y)).rgb+texture2D(t,vUv+vec2(-d.x,d.y)).rgb)*2.;gl_FragColor=vec4(s/12.*.85,1.);}`,{blending:THREE.AdditiveBlending,transparent:true});
const ray=mk({t:{value:null},sun:{value:new THREE.Vector2()}},`uniform sampler2D t;uniform vec2 sun;
void main(){vec2 d=(sun-vUv)/28.;vec2 p=vUv+d*fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5);float w=1.;vec3 a=vec3(0.);
for(int i=0;i<28;i++){vec3 s=texture2D(t,p).rgb;a+=min(s,vec3(2.5))*w;w*=.935;p+=d;}gl_FragColor=vec4(a/13.,1.);}`);
const U={tScene:{value:null},tBloom:{value:null},tRays:{value:null},px:{value:new THREE.Vector2()},bloomK:{value:.6},rayK:{value:0},expo:{value:look.expo},time:{value:0},
lift:{value:new THREE.Vector3(...look.lift)},gain:{value:new THREE.Vector3(...look.gain)},sat:{value:look.sat},rayCol:{value:lin(look.glow)},danger:{value:0},hurt:{value:0},flash:{value:0},sharp:{value:.22}};
const comp=mk(U,`uniform sampler2D tScene,tBloom,tRays;uniform vec2 px;uniform float bloomK,rayK,expo,time,sat,danger,hurt,flash,sharp;uniform vec3 lift,gain,rayCol;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 q=vUv-.5;float r2=dot(q,q);vec3 c=texture2D(tScene,vUv).rgb;
if(hurt>0.){vec2 o=q*hurt*.022;c.r=texture2D(tScene,vUv+o).r;c.b=texture2D(tScene,vUv-o).b;}
if(sharp>0.){vec3 nb=(texture2D(tScene,vUv+vec2(px.x,0)).rgb+texture2D(tScene,vUv-vec2(px.x,0)).rgb+texture2D(tScene,vUv+vec2(0,px.y)).rgb+texture2D(tScene,vUv-vec2(0,px.y)).rgb)*.25;c=max(c+(c-nb)*sharp,0.);}
c+=texture2D(tBloom,vUv).rgb*bloomK;c+=texture2D(tRays,vUv).rgb*rayCol*rayK;
c=aces(c*expo);{float l=dot(c,vec3(.299,.587,.114));c*=mix(vec3(.9,.98,1.12),vec3(1.0),smoothstep(0.,.42,l));}
float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,sat);c*=mix(vec3(1.),gain,smoothstep(0.,.8,l));
c=pow(max(c,0.),vec3(1./2.2));c+=lift*(1.-l)*3.;
c=mix(c,c*c*(3.-2.*c),.14);
c*=1.-.46*smoothstep(.12,.62,r2);
c=mix(c,vec3(.55,.04,.01),clamp(danger*smoothstep(.1,.55,r2)+hurt*smoothstep(.05,.45,r2),0.,.85));
c=mix(c,vec3(1.,.92,.78),flash);
c+=(fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.026;
gl_FragColor=vec4(c,1.);}`);
const black=new THREE.DataTexture(new Uint8Array([0,0,0,255]),1,1);black.needsUpdate=true;
let main=null,mips=[],rays=null,quality=1,W=0,H=0,cur=-1;
// respaldo para GPU sin render a punto flotante
const HDR=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float'),TYPE=HDR?THREE.HalfFloatType:THREE.UnsignedByteType;
const opt={type:TYPE,depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter};
function setSize(w,h,samples){w=Math.max(4,w|0);h=Math.max(4,h|0);if(w===W&&h===H&&samples===cur)return;W=w;H=h;cur=samples;
for(const t of [main,rays,...mips])if(t)t.dispose();
main=new THREE.WebGLRenderTarget(w,h,{type:TYPE,samples,depthBuffer:true});
mips=[2,4,8,16].map(k=>new THREE.WebGLRenderTarget(Math.max(2,w/k|0),Math.max(2,h/k|0),opt));
rays=new THREE.WebGLRenderTarget(Math.max(2,w/4|0),Math.max(2,h/4|0),opt);U.px.value.set(1/w,1/h)}
const pass=(mat,target)=>{quad.material=mat;renderer.setRenderTarget(target);renderer.render(qs,qc)};
const sunW=new THREE.Vector3(),fwd=new THREE.Vector3();
return {U,setSize,setQuality(q){quality=q},get size(){return [W,H]},
render(t){
renderer.setRenderTarget(main);renderer.render(scene,camera);
const n=quality>0?4:2;
for(let i=0;i<n;i++){const src=i?mips[i-1]:main;down.uniforms.t.value=src.texture;down.uniforms.d.value.set(1/src.width,1/src.height);down.uniforms.th.value=i?0:1.05;pass(down,mips[i])}
// rayos: solo si el sol queda delante de la cámara
let rk=0;if(quality>0){camera.getWorldDirection(fwd);const facing=fwd.dot(SUN);if(facing>.15){sunW.copy(camera.position).addScaledVector(SUN,100).project(camera);
ray.uniforms.sun.value.set(sunW.x*.5+.5,sunW.y*.5+.5);ray.uniforms.t.value=mips[0].texture;pass(ray,rays);rk=Math.min(1,(facing-.15)*1.8)}}
renderer.autoClear=false;for(let i=n-2;i>=0;i--){const s=mips[i+1];up.uniforms.t.value=s.texture;up.uniforms.d.value.set(1/s.width,1/s.height);pass(up,mips[i])}renderer.autoClear=true;
U.tScene.value=main.texture;U.tBloom.value=mips[0].texture;U.tRays.value=rk>0?rays.texture:black;U.rayK.value=rk*.75;U.time.value=t%100;
pass(comp,null)}}}
