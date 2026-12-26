// Efectos en la GPU: cielo, clima, fuego, lava, abismo, hierba y charcos de luz.
import * as THREE from 'three';
import {SUN} from './gfx.js';

export const time={value:0};
const NOISE=`float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return n2(p)*.55+n2(p*2.1+3.)*.29+n2(p*4.3+9.)*.16;}`;
const col=h=>({value:new THREE.Color(h)});

export function makeSky(look){
const m=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{time,top:col(look.top),mid:col(look.mid),hor:col(look.hor),sunc:col(look.sun),fogc:col(look.fog),sun:{value:SUN},stars:{value:look.stars?1:0}},
vertexShader:'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
fragmentShader:`varying vec3 vW;uniform vec3 top,mid,hor,sunc,fogc,sun;uniform float time,stars;${NOISE}
void main(){vec3 d=normalize(vW-cameraPosition);float y=d.y;
vec3 c=mix(hor,mid,smoothstep(.0,.2,y));c=mix(c,top,smoothstep(.2,.75,y));
float sd=max(dot(d,sun),0.);c+=sunc*(pow(sd,900.)*7.+pow(sd,60.)*.7+pow(sd,6.)*.22);
vec2 q=d.xz/(abs(y)+.16);float cl=fbm(q*1.15+vec2(time*.012,0.));cl=smoothstep(.46,.82,cl)*smoothstep(.02,.16,y)*(1.-smoothstep(.55,.95,y));
c=mix(c,mix(mid*.55,sunc*.95,pow(sd,3.)),cl*.62);
if(stars>.5){vec2 s=d.xz/(y+.4)*90.;float st=step(.985,h21(floor(s)))*smoothstep(.25,.0,length(fract(s)-.5));c+=vec3(st*smoothstep(.08,.3,y)*(1.+sin(time*3.+h21(floor(s))*40.)*.5));}
c=mix(fogc,c,smoothstep(-.14,.035,y));gl_FragColor=vec4(c,1.);}`});
const s=new THREE.Mesh(new THREE.SphereGeometry(420,32,20),m);s.frustumCulled=false;s.renderOrder=-10;return s}

/* ---------- partículas ambientales: todo el movimiento se calcula en la GPU ---------- */
function points(n,o){
const g=new THREE.BufferGeometry(),p=new Float32Array(n*3),s=new Float32Array(n);for(let i=0;i<n;i++){p[i*3]=Math.random();p[i*3+1]=Math.random();p[i*3+2]=Math.random();s[i]=Math.random()}
g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('seed',new THREE.BufferAttribute(s,1));
const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:o.add?THREE.AdditiveBlending:THREE.NormalBlending,
uniforms:{time,center:{value:new THREE.Vector3()},box:{value:new THREE.Vector3(...o.box)},vel:{value:new THREE.Vector3(...o.vel)},wob:{value:o.wob},size:{value:o.size},color:{value:new THREE.Color(o.color).multiplyScalar(o.glow||1)},alpha:{value:o.alpha},twinkle:{value:o.twinkle||0},scale:{value:400}},
vertexShader:`attribute float seed;uniform float time,wob,size,twinkle,scale;uniform vec3 center,box,vel;varying float vA;
void main(){vec3 lo=center-box*.5;vec3 p=position*box+vel*time*(.6+seed*.8);p+=vec3(sin(time*.9+seed*40.),sin(time*1.3+seed*71.),cos(time*.7+seed*23.))*wob;
p=lo+mod(p-lo,box);vec4 mv=viewMatrix*vec4(p,1.);float d=-mv.z;gl_PointSize=min(40.,size*(.45+seed)*scale/max(d,.1));
vA=smoothstep(.6,2.2,d)*exp(-d*d*.0007)*mix(1.,.5+.5*sin(time*4.+seed*90.),twinkle);gl_Position=projectionMatrix*mv;}`,
fragmentShader:'uniform vec3 color;uniform float alpha;varying float vA;void main(){float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.15,r)*alpha*vA;if(a<.01)discard;gl_FragColor=vec4(color,a);}'});
const pts=new THREE.Points(g,m);pts.frustumCulled=false;return pts}

function rain(n,color){
const g=new THREE.BufferGeometry(),p=new Float32Array(n*6),e=new Float32Array(n*2);for(let i=0;i<n;i++){const x=Math.random(),y=Math.random(),z=Math.random();p.set([x,y,z,x,y,z],i*6);e[i*2+1]=1}
g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('end',new THREE.BufferAttribute(e,1));
const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time,center:{value:new THREE.Vector3()},color:col(color)},
vertexShader:`attribute float end;uniform float time;uniform vec3 center;varying float vA;
void main(){vec3 box=vec3(34.,18.,24.),lo=center-box*.5,vel=vec3(-2.4,-21.,.8);vec3 p=position*box+vel*time;p=lo+mod(p-lo,box);p+=vel*.026*end;vec4 mv=viewMatrix*vec4(p,1.);vA=(1.-end)*smoothstep(1.,4.,-mv.z);gl_Position=projectionMatrix*mv;}`,
fragmentShader:'uniform vec3 color;varying float vA;void main(){gl_FragColor=vec4(color,vA*.42);}'});
const l=new THREE.LineSegments(g,m);l.frustumCulled=false;return l}

// Devuelve las capas de clima de la campaña; cada una sigue a la cámara.
export function makeWeather(type){
const B=[36,16,24],motes=(color,extra)=>points(420,Object.assign({box:B,vel:[-.35,-.22,.05],wob:.35,size:.05,color,alpha:.75},extra));
switch(type){
case 'rain':return [rain(700,'#c4d4f0'),motes('#b8bcc8',{alpha:.35})];
case 'snow':return [points(900,{box:B,vel:[-.7,-1.25,.15],wob:.45,size:.085,color:'#ffffff',alpha:.9})];
case 'ember':return [points(460,{box:B,vel:[-.2,1.25,.1],wob:.5,size:.06,color:'#ff7a22',glow:3,alpha:.95,add:true,twinkle:.7}),motes('#2a1c18',{alpha:.6})];
case 'firefly':return [points(150,{box:[30,6,18],vel:[.05,.05,.02],wob:1.1,size:.075,color:'#b8ff9a',glow:3,alpha:1,add:true,twinkle:1}),motes('#a8fff0',{alpha:.35,size:.035})];
case 'sand':return [points(700,{box:[36,8,24],vel:[-4.2,-.12,.6],wob:.25,size:.042,color:'#f0c0d8',alpha:.6})];
case 'spark':return [points(260,{box:B,vel:[.1,.7,-.1],wob:.7,size:.05,color:'#ff3048',glow:3,alpha:.9,add:true,twinkle:1}),motes('#8a5060',{alpha:.5})];
case 'gold':return [points(380,{box:B,vel:[-.15,.34,.05],wob:.55,size:.062,color:'#ffd860',glow:2.4,alpha:1,add:true,twinkle:.9}),motes('#ffe8b0',{alpha:.4})];
default:return [motes('#ffe2b0',{alpha:.8}),points(110,{box:B,vel:[-.2,.45,.05],wob:.5,size:.05,color:'#ffaa40',glow:2.6,alpha:.9,add:true,twinkle:.8})]}}

/* ---------- llamas de los braseros (una sola llamada de dibujo) ---------- */
export function makeFires(list,hot,mid){
const g=new THREE.PlaneGeometry(1,1.5).translate(0,.6,0);
const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{time,hot:col(hot),mid:col(mid)},
vertexShader:`varying vec2 vUv;varying float vP;void main(){vUv=uv;vec4 c=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.);vP=fract(c.x*.37+c.z*.11)*9.;float s=length(instanceMatrix[0].xyz);vec4 mv=viewMatrix*c;mv.xy+=position.xy*s;gl_Position=projectionMatrix*mv;}`,
fragmentShader:`uniform float time;uniform vec3 hot,mid;varying vec2 vUv;varying float vP;${NOISE}
void main(){vec2 u=vUv;float n=fbm(vec2(u.x*3.2+vP,u.y*3.4-time*2.6));float x=(u.x-.5)*2.+(n-.5)*.9*u.y;
float shape=1.-smoothstep(.15,.9-u.y*.55,abs(x));shape*=smoothstep(0.,.14,u.y)*(1.-smoothstep(.35,.98,u.y+(n-.5)*.55));
vec3 c=mix(mid,hot,smoothstep(.45,.95,shape*(1.15-u.y)));gl_FragColor=vec4(c*shape*3.2,shape);}`});
const im=new THREE.InstancedMesh(g,m,Math.max(1,list.length)),mx=new THREE.Matrix4();
list.forEach(([x,y,z,s],i)=>{mx.makeScale(s,s,s);mx.setPosition(x,y,z);im.setMatrixAt(i,mx)});im.count=list.length;im.frustumCulled=false;return im}

export function lavaMaterial(){return new THREE.ShaderMaterial({uniforms:{time},
vertexShader:'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
fragmentShader:`uniform float time;varying vec3 vW;${NOISE}
void main(){vec2 p=vW.xz*.34;float a=fbm(p+vec2(time*.07,0.));float v=fbm(p*1.6+a*2.4+vec2(0.,-time*.11));
float crack=1.-smoothstep(.0,.11,abs(v-.5));float pool=smoothstep(.56,.72,v);
vec3 c=vec3(.05,.008,.004)+vec3(.35,.05,.01)*a;c+=vec3(2.6,.55,.05)*crack+vec3(3.6,1.5,.2)*pool*(.8+.2*sin(time*3.+a*20.));
float d=distance(vW,cameraPosition);gl_FragColor=vec4(mix(c,vec3(.35,.06,.02),smoothstep(30.,110.,d)),1.);}`})}

// Fondo del abismo: roca oscura con grietas que brillan, perdido en la bruma.
export function makeAbyss(len,fog,glow){
const m=new THREE.ShaderMaterial({uniforms:{time,fogc:col(fog),glow:col(glow)},
vertexShader:'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
fragmentShader:`uniform float time;uniform vec3 fogc,glow;varying vec3 vW;${NOISE}
void main(){vec2 p=vW.xz*.085;float a=fbm(p);float v=fbm(p*2.2+a*1.8);float crack=1.-smoothstep(0.,.05,abs(v-.5));
vec3 c=fogc*(.22+a*.3)+glow*crack*(.7+.3*sin(time*1.4+a*30.))*1.5;float d=distance(vW,cameraPosition);
gl_FragColor=vec4(mix(c,fogc,smoothstep(25.,120.,d)*.95+.18),1.);}`});
const a=new THREE.Mesh(new THREE.PlaneGeometry(len+700,520).rotateX(-Math.PI/2),m);a.position.set(len/2,-24,0);return a}

/* ---------- hierba que se mece ---------- */
export function makeGrass(list,color){
const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
for(let i=0;i<34;i++){const x=20+Math.random()*88,h=38+Math.random()*86,lean=(Math.random()-.5)*44,w=2.5+Math.random()*3.5,v=170+Math.random()*85|0;g.fillStyle=`rgb(${v},${v},${v})`;g.beginPath();g.moveTo(x-w,128);g.quadraticCurveTo(x+lean*.3,128-h*.6,x+lean,128-h);g.quadraticCurveTo(x+lean*.3+w,128-h*.55,x+w,128);g.fill()}
const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
const a=new THREE.PlaneGeometry(.8,.55).translate(0,.26,0),b=a.clone().rotateY(Math.PI/2);
const geo=new THREE.BufferGeometry();for(const k of ['position','normal','uv']){const x=a.toNonIndexed().attributes[k],y=b.toNonIndexed().attributes[k],arr=new Float32Array(x.array.length+y.array.length);arr.set(x.array);arr.set(y.array,x.array.length);geo.setAttribute(k,new THREE.BufferAttribute(arr,x.itemSize))}
const n=geo.attributes.normal;for(let i=0;i<n.count;i++)n.setXYZ(i,0,1,0);
const m=new THREE.MeshLambertMaterial({color,map:tex,alphaTest:.5,side:THREE.DoubleSide});
m.onBeforeCompile=sh=>{sh.uniforms.time=time;sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);');sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float time;').replace('#include <begin_vertex>','#include <begin_vertex>\n{float ph=instanceMatrix[3].x*.9+instanceMatrix[3].z*.7;transformed.x+=sin(time*1.9+ph)*.11*uv.y*uv.y;transformed.z+=cos(time*1.4+ph)*.06*uv.y*uv.y;}')};
const im=new THREE.InstancedMesh(geo,m,Math.max(1,list.length)),mx=new THREE.Matrix4(),q=new THREE.Quaternion(),up=new THREE.Vector3(0,1,0),sc=new THREE.Vector3(),pos=new THREE.Vector3();
list.forEach(([x,y,z,s,r],i)=>im.setMatrixAt(i,mx.compose(pos.set(x,y,z),q.setFromAxisAngle(up,r),sc.set(s,s,s))));im.count=list.length;im.receiveShadow=true;return im}

// Charcos de luz pintados en el piso: dan sensación de luces reales sin costar luces.
export function makePools(list,tex){
const m=new THREE.MeshBasicMaterial({map:tex,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,polygonOffset:true,polygonOffsetFactor:-2});
const im=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),m,Math.max(1,list.length)),mx=new THREE.Matrix4(),c=new THREE.Color();
list.forEach(([x,y,z,s,color,k],i)=>{mx.makeScale(s,1,s);mx.setPosition(x,y+.015,z);im.setMatrixAt(i,mx);im.setColorAt(i,c.set(color).multiplyScalar(k))});im.count=list.length;im.frustumCulled=false;return im}
