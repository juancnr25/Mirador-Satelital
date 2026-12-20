import * as THREE from 'three';
var haloPts=null;
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const $=id=>document.getElementById(id);
let VIB=true;try{VIB=localStorage.getItem('ceniza-vib')!=='0'}catch(e){}
const GP={idx:null,active:false,prev:[],name:'',actPrev:false};
function curPad(){if(GP.idx==null||!navigator.getGamepads)return null;const g=navigator.getGamepads()[GP.idx];return g&&g.connected?g:null}
function rumble(ms,strong,weak){if(!VIB)return;const g=curPad();const a=g&&g.vibrationActuator;if(a&&a.playEffect)a.playEffect('dual-rumble',{duration:ms,strongMagnitude:strong,weakMagnitude:weak}).catch(()=>{})}
const buzz=p=>{if(!VIB)return;if(GP.active){const ms=Array.isArray(p)?p.reduce((a,b)=>a+b,0):p;if(ms>=20)rumble(Math.min(400,ms*1.4),Array.isArray(p)?.9:.45,.6);return}if(navigator.vibrate)try{navigator.vibrate(p)}catch(e){}};
const cv=$('cv'),area=$('area');
/* ================= CAMPAÑAS ================= */
// 8 campañas sobre el mismo templo: cada una cambia la atmósfera, refleja el recorrido (las pares) y endurece a los enemigos.
const CAMPS=[
{n:'Ruinas del Alba',t:'El Guardián despierta entre las ruinas doradas. Aprende a escapar de los perros, a empujar cajas y a esconderte de los drones.',fog:0x8a6c45,fogD:.03,sky:['#3a291a','#8f6c42','#b48a55'],hemi:[0xffdca8,0x2a1d12,.62],sun:[0xffc878,1.9],ash:0xffe6b8,ashS:.06,ashV:-1,stone:0x8a7253,dark:0x4e3f30,floor:0x7a6448,arch:0x7d6648,ground:0x5e4a33,far:0x8e7553,pil:0xffffff,mir:false},
{n:'Tormenta de Ceniza',t:'Una tormenta gris cubre el templo. Escalones de piedra, plataformas sobre la lava y tres perros sueltos.',fog:0x4a4a52,fogD:.036,sky:['#16161c','#4a4a56','#74747e'],hemi:[0xc8d0e0,0x1a1a20,.6],sun:[0xd0d8e8,1.4],ash:0xd8d8e0,ashS:.07,ashV:-1.6,stone:0x7a7672,dark:0x48464a,floor:0x6a6662,arch:0x6e6a66,ground:0x3a3a3e,far:0x5a5a60,pil:0xb0c0ff,mir:true},
{n:'Forja Carmesí',t:'Las brasas suben desde la forja. Una plataforma te cruza la lava y un corredor lleno de drones protege el santuario.',fog:0x5a2014,fogD:.032,sky:['#1a0604','#6a1c0c','#c0461c'],hemi:[0xffb090,0x2a0a04,.62],sun:[0xff7a48,1.8],ash:0xff8a3a,ashS:.07,ashV:1.2,stone:0x7e4c3a,dark:0x4a2a20,floor:0x6a4030,arch:0x7a4636,ground:0x3a1a10,far:0x6a3a2a,pil:0xff9060,mir:false},
{n:'Templo Sumergido',t:'El agua inundó el santuario. La perrera está escondida en lo profundo y las plataformas se mueven más rápido.',fog:0x1e4a4a,fogD:.038,sky:['#061416','#1e4a4c','#3a7a76'],hemi:[0xa8f4e4,0x0a1a1a,.62],sun:[0x9af0e0,1.5],ash:0xb8fff4,ashS:.05,ashV:.8,stone:0x4e6e66,dark:0x2a4040,floor:0x3e5a54,arch:0x4a6a62,ground:0x16302e,far:0x3a5a56,pil:0x80fff0,mir:true},
{n:'Invierno Gris',t:'La nieve cae sobre las ruinas. Los perros despiertan apenas entras y los drones te fijan más rápido.',fog:0xb8c0c8,fogD:.03,sky:['#5a6470','#a8b4c0','#dce4ec'],hemi:[0xf4f8ff,0x404850,.82],sun:[0xffffff,1.6],ash:0xffffff,ashS:.1,ashV:-.7,stone:0x9ea2aa,dark:0x5a5e66,floor:0x8e929a,arch:0x9498a0,ground:0xc8ccd4,far:0xa8acb4,pil:0xe0f0ff,mir:false},
{n:'Desierto de Cristal',t:'Un atardecer violeta sobre el desierto. El recorrido más largo hasta ahora, con cuatro perros más veloces.',fog:0x5a3a6a,fogD:.03,sky:['#1a0a2a','#5a3a7a','#c87ab4'],hemi:[0xe8b8ff,0x1a0a20,.64],sun:[0xffa0d4,1.7],ash:0xf0b0ff,ashS:.06,ashV:-1,stone:0x7e6890,dark:0x4a3a58,floor:0x64506e,arch:0x76608a,ground:0x3a2a48,far:0x6a5480,pil:0xff90e0,mir:true},
{n:'Ciudad de los Drones',t:'Noche roja. Drones en cada corredor y plataformas sobre el vacío. Muévete de sombra en sombra.',fog:0x1c0a12,fogD:.04,sky:['#05020a','#1e0a16','#5a0c1e'],hemi:[0xff9aa8,0x05020a,.55],sun:[0xff5068,1.3],ash:0xff6070,ashS:.06,ashV:-1.2,stone:0x5a4652,dark:0x342630,floor:0x463842,arch:0x52404c,ground:0x1a1016,far:0x3e2e38,pil:0xff3050,mir:false},
{n:'Santuario del Oro',t:'La última prueba: todas las salas del templo, todos los peligros al máximo y, al final, la caja con las monedas de oro.',fog:0x6a5020,fogD:.028,sky:['#1a1206','#7a5a20','#e8b850'],hemi:[0xffeaa8,0x2a1e08,.72],sun:[0xffd478,2],ash:0xffdc6a,ashS:.07,ashV:.9,stone:0x9e8454,dark:0x5a4626,floor:0x7e6842,arch:0x967c4e,ground:0x4a3a18,far:0x8a7044,pil:0xffd060,mir:true}];
let CAMP=1;try{CAMP=Math.max(1,Math.min(8,+localStorage.getItem('ceniza-cur')||1))}catch(e){}
const CF=CAMPS[CAMP-1],CI=CAMP-1,MIR=!!CF.mir,MS=MIR?-1:1;
// dificultad que escala con la campaña
const HN=[2,3,3,3,3,4,4,4][CI],HS=9.2+CI*.22,SUSR=2.2*(1+CI*.07),LOCKT=.75-CI*.03,BWU=.7-CI*.03,BDV=11+CI*.4,MOVS=.8+CI*.06,MOVA=Math.min(3.3,2.6+CI*.1),FCD=2.2+CI*.1,REGEN=4.5+CI*.3;
const PROG_K='ceniza-prog';
function loadProg(){let p={};try{p=JSON.parse(localStorage.getItem(PROG_K)||'{}')||{}}catch(e){}return Object.assign({unl:1,coins:0,best:{},shards:{},done:{},treasure:false},p)}
function saveProg(p){try{localStorage.setItem(PROG_K,JSON.stringify(p))}catch(e){}}
let PROG=loadProg();
let seed=11;const rnd=()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};

/* ================= ESCENA BASE ================= */
const renderer=new THREE.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
const scene=new THREE.Scene();const FOG=CF.fog;scene.background=new THREE.Color(FOG);scene.fog=new THREE.FogExp2(FOG,CF.fogD);if(MIR)scene.scale.z=-1;
const camera=new THREE.PerspectiveCamera(55,16/9,.1,500);
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));
const bloom=new UnrealBloomPass(new THREE.Vector2(512,256),.8,.5,.8);composer.addPass(bloom);composer.addPass(new OutputPass());
const MOBILE=matchMedia('(pointer:coarse)').matches;
let QL=MOBILE?1:2;try{const v=localStorage.getItem('ceniza-q');if(v!==null)QL=+v}catch(e){}
let HQ=QL>0;

function canvasTex(w,h,fn,srgb=true){const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);if(srgb)t.colorSpace=THREE.SRGBColorSpace;return t}
function diamond(g,cx,cy,r,lw,col){g.strokeStyle=col;g.lineWidth=lw;g.beginPath();g.moveTo(cx,cy-r);g.lineTo(cx+r,cy);g.lineTo(cx,cy+r);g.lineTo(cx-r,cy);g.closePath();g.stroke()}
const glowTex=canvasTex(128,128,(g,w)=>{const r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.25,'rgba(255,255,255,.45)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,w,w)});
const shaftTex=canvasTex(64,256,(g,w,h)=>{const a=g.createLinearGradient(0,0,0,h);a.addColorStop(0,'rgba(255,225,170,.95)');a.addColorStop(1,'rgba(255,225,170,0)');g.fillStyle=a;g.fillRect(0,0,w,h);g.globalCompositeOperation='destination-in';const b=g.createLinearGradient(0,0,w,0);b.addColorStop(0,'rgba(0,0,0,0)');b.addColorStop(.5,'rgba(0,0,0,1)');b.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=b;g.fillRect(0,0,w,h)});
const pillarTex=canvasTex(64,256,(g,w,h)=>{const b=g.createLinearGradient(0,0,w,0);b.addColorStop(0,'rgba(255,230,180,0)');b.addColorStop(.5,'rgba(255,240,205,1)');b.addColorStop(1,'rgba(255,230,180,0)');g.fillStyle=b;g.fillRect(0,0,w,h);g.globalCompositeOperation='destination-in';const a=g.createLinearGradient(0,0,0,h);a.addColorStop(0,'rgba(0,0,0,.2)');a.addColorStop(.6,'rgba(0,0,0,1)');a.addColorStop(1,'rgba(0,0,0,.6)');g.fillStyle=a;g.fillRect(0,0,w,h)});
const crateTex=canvasTex(256,256,(g,w)=>{g.fillStyle='#6a5236';g.fillRect(0,0,w,w);g.globalAlpha=.18;for(let i=0;i<500;i++){g.fillStyle=rnd()<.5?'#000':'#fff';g.fillRect(rnd()*w,rnd()*w,2,rnd()*14)}g.globalAlpha=1;
g.strokeStyle='#3a2b1d';g.lineWidth=14;g.strokeRect(7,7,w-14,w-14);g.fillStyle='#4a4038';for(const [x,y] of [[0,0],[w-46,0],[0,w-46],[w-46,w-46]]){g.fillRect(x,y,46,46);g.fillStyle='#8a7a62';g.fillRect(x+18,y+18,10,10);g.fillStyle='#4a4038'}
diamond(g,w/2,w/2,70,12,'#3a2b1d');diamond(g,w/2,w/2,62,7,'#e0a845');diamond(g,w/2,w/2,22,8,'#e0a845')});
const gateTex=canvasTex(256,256,(g,w,h)=>{g.fillStyle='#3d3024';g.fillRect(0,0,w,h);g.fillStyle='#271e16';for(let y=0;y<h;y+=18)g.fillRect(0,y,w,4);for(let x=0;x<w;x+=64)g.fillRect(x,0,5,h);diamond(g,w/2,h/2,46,9,'#d99a3a');g.fillStyle='#d99a3a';g.fillRect(w/2-3,h/2+46,6,h/2-46)});
gateTex.wrapS=THREE.RepeatWrapping;gateTex.repeat.set(3,1);
const concTex=canvasTex(256,256,(g,w)=>{g.fillStyle='#808080';g.fillRect(0,0,w,w);for(let i=0;i<2500;i++){const v=105+rnd()*45|0;g.fillStyle=`rgb(${v},${v},${v})`;g.fillRect(rnd()*w,rnd()*w,1+rnd()*3,1+rnd()*3)}g.strokeStyle='rgba(55,55,55,.55)';g.lineWidth=2;for(let y=0;y<w;y+=64){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke();const o=(y/64)%2*48;for(let x=o;x<w;x+=96){g.beginPath();g.moveTo(x,y);g.lineTo(x,y+64);g.stroke()}}});
concTex.wrapS=concTex.wrapT=THREE.RepeatWrapping;
const floorTex=canvasTex(256,256,(g,w)=>{for(let y=0;y<4;y++)for(let x=0;x<4;x++){const v=100+rnd()*40|0;g.fillStyle=`rgb(${v},${v},${v})`;g.fillRect(x*64,y*64,64,64)}for(let i=0;i<2500;i++){const v=90+rnd()*55|0;g.fillStyle=`rgba(${v},${v},${v},.6)`;g.fillRect(rnd()*w,rnd()*w,1+rnd()*2,1+rnd()*2)}
g.strokeStyle='rgba(30,30,30,.7)';g.lineWidth=3;for(let i=0;i<=4;i++){g.beginPath();g.moveTo(i*64,0);g.lineTo(i*64,w);g.moveTo(0,i*64);g.lineTo(w,i*64);g.stroke()}g.lineWidth=1.5;for(let i=0;i<5;i++){g.beginPath();let x=rnd()*w,y=rnd()*w;g.moveTo(x,y);for(let k=0;k<4;k++){x+=rnd()*24-12;y+=rnd()*24-12;g.lineTo(x,y)}g.stroke()}});
floorTex.wrapS=floorTex.wrapT=THREE.RepeatWrapping;
const bannerTex=canvasTex(128,320,(g,w,h)=>{g.fillStyle='#7d2418';g.beginPath();g.moveTo(0,0);g.lineTo(w,0);g.lineTo(w,h-40);g.lineTo(w*.75,h-12);g.lineTo(w/2,h-40);g.lineTo(w*.25,h-12);g.lineTo(0,h-40);g.closePath();g.fill();
g.strokeStyle='#c98a35';g.lineWidth=5;g.beginPath();g.moveTo(8,0);g.lineTo(8,h-46);g.moveTo(w-8,0);g.lineTo(w-8,h-46);g.stroke();diamond(g,w/2,130,38,7,'#d99a3a');diamond(g,w/2,130,14,6,'#d99a3a');g.globalAlpha=.25;for(let i=0;i<120;i++){g.fillStyle='#000';g.fillRect(rnd()*w,rnd()*h,1,rnd()*20)}});
const reticleTex=canvasTex(128,128,(g,w)=>{g.strokeStyle='#ff3a26';g.lineWidth=7;const s=28,o=12;for(const [x,y,dx,dy] of [[o,o,1,1],[w-o,o,-1,1],[o,w-o,1,-1],[w-o,w-o,-1,-1]]){g.beginPath();g.moveTo(x,y+dy*s);g.lineTo(x,y);g.lineTo(x+dx*s,y);g.stroke()}g.lineWidth=4;g.beginPath();g.arc(64,64,14,0,7);g.stroke()});
const alertTex=canvasTex(128,128,(g,w)=>{g.fillStyle='rgba(30,8,4,.75)';g.beginPath();g.moveTo(64,6);g.lineTo(122,64);g.lineTo(64,122);g.lineTo(6,64);g.closePath();g.fill();diamond(g,64,64,54,7,'#ff3a26');g.fillStyle='#ff5a40';g.font='bold 70px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('!',64,68)});
const runeTex=canvasTex(128,256,(g,w,h)=>{g.fillStyle='#000';g.fillRect(0,0,w,h);diamond(g,w/2,80,34,8,'#fff');diamond(g,w/2,80,12,7,'#fff');g.fillStyle='#fff';g.fillRect(w/2-4,114,8,120)});

const M=(c,o)=>new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:.92,metalness:0},o||{}));
const E=(c,i)=>new THREE.MeshStandardMaterial({color:0x000,emissive:c,emissiveIntensity:i});
const mConc=M(0x8a7253,{map:concTex}),mDark=M(0x4e3f30,{map:concTex}),mFloor=M(0x7a6448,{map:floorTex}),mMetal=M(0x2e261f,{roughness:.55,metalness:.6}),mRust=M(0x5c3f28,{roughness:.8,metalness:.3}),mGold=M(0xc89238,{roughness:.4,metalness:.7,emissive:0x5a3a10,emissiveIntensity:.4});
const mEdge=E(0xffb84a,2.2),mRedL=E(0xff3a22,5);
mConc.color.setHex(CF.stone);mDark.color.setHex(CF.dark);mFloor.color.setHex(CF.floor);
function add(geo,mat,x,y,z,cast=true,recv=true,parent=scene){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=cast;m.receiveShadow=recv;parent.add(m);return m}
function halo(col,s,op,parent,x=0,y=0,z=0){const h=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:col,transparent:true,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false}));h.scale.set(s,s,1);h.position.set(x,y,z);(parent||scene).add(h);return h}
function diamondMesh(r,t,mat){const s=new THREE.Shape();s.moveTo(0,r);s.lineTo(r,0);s.lineTo(0,-r);s.lineTo(-r,0);s.closePath();const h=new THREE.Path();const q=r-t;h.moveTo(0,q);h.lineTo(-q,0);h.lineTo(0,-q);h.lineTo(q,0);h.closePath();s.holes.push(h);return new THREE.Mesh(new THREE.ShapeGeometry(s),mat)}

/* ================= NIVEL ================= */
const cols=[];
function B(x0,y0,z0,x1,y1,z1,mat,o={}){const b={x0,y0,z0,x1,y1,z1};if(!o.nocol)cols.push(b);
if(mat){const w=x1-x0,h=y1-y0,d=z1-z0,m=add(new THREE.BoxGeometry(w,h,d),mat,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,o.cast!==false,true);
const uv=m.geometry.attributes.uv,nr=m.geometry.attributes.normal;for(let i=0;i<uv.count;i++){const ax=Math.abs(nr.getX(i)),ay=Math.abs(nr.getY(i));const su=ax>.5?d:w,sv=ay>.5?d:h;uv.setXY(i,uv.getX(i)*su/3,uv.getY(i)*sv/3)}b.mesh=m}return b}
function edge(x0,z0,x1,z1,y){add(new THREE.BoxGeometry(Math.max(.08,x1-x0),.07,Math.max(.08,z1-z0)),mEdge,(x0+x1)/2,y+.035,(z0+z1)/2,false,false)}
const ZW=8.5;
// ---------- recorrido por salas: cada campaña encadena salas distintas ----------
const covers=[];const cover=(x,z0,z1)=>{const b=B(x-.4,0,z0,x+.4,2.6,z1,mDark);b.mesh.material=mDark.clone();b.mesh.material.transparent=true;b.op=1;covers.push(b);b.cap=add(new THREE.BoxGeometry(.9,.25,z1-z0+.1),mConc.clone(),x,2.72,(z0+z1)/2,true,true);b.cap.material.transparent=true};
const mPlat=M(CF.stone,{map:concTex});
const floorSeg=[],gates=[],plates=[],levers=[],movers=[],kennels=[],crate0=[],cps=[],hints=[],zones=[],objs=[],shardPos=[],droneDefs=[],roostDefs=[];
const CS=1.6;let crates=[];let EXIT=0,EXB=0,LEND=0,MZ=1;
const zc=z=>z*MZ,zr=(z0,z1)=>MZ>0?[z0,z1]:[-z1,-z0];
const floor=(x0,x1)=>floorSeg.push([x0,x1]);
const hint=(x0,x1,t,c)=>hints.push([x0,x1,t,c]);
const zone=(x0,x1,yaw,pitch,dist,poi,b)=>zones.push({x0,x1,yaw:yaw*MZ,pitch,dist,poi,b});
const obj=(x0,x1,f)=>objs.push({x0,x1,f});
const shard=(x,y,z)=>shardPos.push([x,y,zc(z)]);
const drone=(x,z,type,ax=5,az=4,sp=.3)=>droneDefs.push({bx:x,bz:zc(z),ax,az,sp:sp+rnd()*.04,ph:rnd()*6,type});
const roost=(x,z,trig)=>roostDefs.push([x,zc(z),trig]);
const cpAt=(x,z)=>{const l=cps[cps.length-1];if(l&&x-l.x<4)return;cps.push({x,z:zc(z)})};
const barrel=(x,z,y=0)=>{z=zc(z);B(x-.5,y,z-.5,x+.5,y+1.3,z+.5,null);add(new THREE.CylinderGeometry(.5,.5,1.3,14),rnd()<.5?mRust:mMetal,x,y+.65,z)};
const lowWall=(x,z0,z1,h=1)=>{[z0,z1]=zr(z0,z1);B(x,0,z0,x+.8,h,z1,mConc)};
const blockE=(x0,x1,h)=>{B(x0,0,-ZW,x1,h,ZW,mConc);edge(x0-.03,-ZW,x0+.05,ZW,h);edge(x1-.05,-ZW,x1+.03,ZW,h)};
const coverZ=(x,z0,z1)=>{[z0,z1]=zr(z0,z1);cover(x,z0,z1)};
const platE=(x0,x1,y,z,hz=1.6)=>{B(x0,y-.6,z-hz,x1,y,z+hz,mPlat);edge(x0,z-hz,x1,z-hz+.05,y);edge(x0,z+hz-.05,x1,z+hz,y);edge(x0,z-hz,x0+.05,z+hz,y);edge(x1-.05,z-hz,x1,z+hz,y)};
const pitFx=(x0,x1)=>add(new THREE.BoxGeometry(x1-x0,1,17),M(0x15110d),(x0+x1)/2,-6,0,false,true);
const lavaFx=(x0,x1)=>{add(new THREE.PlaneGeometry(x1-x0,18).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0x9a2a10,fog:false}),(x0+x1)/2,-7,0,false,false);for(let i=0;i<Math.max(3,(x1-x0)/2);i++)halo(0xff4a1a,6+rnd()*4,.35,null,x0+rnd()*(x1-x0),-5.5,-6+rnd()*12)};
const EXD=Math.floor(CI/3); // drones extra por sala según la campaña
const ROOMS={
start(X){floor(X-6,X+10);cps.push({x:X+2,z:0});hint(X-6,X+8,'Muévete con el joystick o WASD. Arrastra para girar la cámara');shard(X+6,1.3,-6);zone(X-9,X+10,0,.34,8.5,null,.12);return X+10},
wall(X){floor(X,X+8);lowWall(X+2,-ZW,3);shard(X+2.4,1.9,-6);hint(X,X+8,'Camina contra el muro bajo para treparlo, o rodéalo');zone(X,X+8,0,.34,8.5,()=>({x:X+8,y:0,z:P.z}),.12);return X+8},
pit(X){floor(X,X+2);floor(X+5,X+8);pitFx(X+2,X+5);hint(X,X+5,'Salta el foso');zone(X,X+8,0,.34,8.5,()=>({x:X+5,y:0,z:P.z}),.15);obj(X,X+5,()=>({x:X+6,y:.6,z:P.z}));cpAt(X+6.5,0);return X+8},
kennel(X){floor(X,X+40);const k={x0:X+3,x1:X+7.5,s:MZ,trig:X+9,esc:X+25,released:false,door:0};[k.z0,k.z1]=zr(-ZW,-5);k.zi=MZ>0?k.z1:k.z0;kennels.push(k);B(k.x0,0,k.z0,k.x1,2.3,k.z1,null);
cpAt(X+1.5,4);lowWall(X+12,-ZW,-2);lowWall(X+17,1,ZW);lowWall(X+21.5,-4,2.5);blockE(X+25,X+37,2.4);barrel(X+9,-7.6);barrel(X+10.2,-7.4);shard(X+14,1.1,6.5);shard(X+31,3.3,-7);
hint(X,X+9,'Algo se mueve dentro de esa jaula. Sigue avanzando',()=>!k.released);hint(X+9,X+25,'¡Corre! Los bordes dorados se pueden escalar y los perros no trepan',()=>k.released);hint(X+25,X+37,'Aquí arriba no te alcanzan. Baja por el otro lado');
zone(X,X+9,-.35,.34,8.5,()=>({x:X+5,y:1,z:zc(-6.5)}),.25);zone(X+9,X+25,-.7,.46,10.5,()=>({x:X+26,y:2.4,z:P.z}),.2);zone(X+25,X+40,-.45,.5,9.5,()=>({x:X+39,y:0,z:P.z}),.15);
obj(X,X+9,()=>null);obj(X+9,X+25,()=>({x:X+26.5,y:3.2,z:Math.max(-6,Math.min(6,P.z))}));obj(X+25,X+37,()=>({x:X+38,y:.6,z:P.z}));cpAt(X+39,0);return X+40},
drones(X){floor(X,X+32);roost(X+4,-3,X+1);roost(X+4,3,X+1);coverZ(X+7,-3,.5);coverZ(X+13,2,5.5);coverZ(X+21,-5.5,-1.5);coverZ(X+29,1,4.5);crate0.push([X+17,0,zc(-6.2)]);
drone(X+11,-1,'saucer',5,4.5,.3);drone(X+28,2,'ex7',6,4,.27);if(EXD>0)drone(X+20,4,'ex7',4.5,3.5,.32);if(EXD>1)drone(X+4,-3,'saucer',3.5,3,.34);barrel(X+10,7.4);barrel(X+26,-7.4);shard(X+21,3.7,-3.5);shard(X+31,1.1,7.4);
hint(X,X+6,'Murciélagos robot: pulsa ACCIÓN lejos de las cajas para lanzar un destello con el farol y aturdirlos');hint(X+6,X+14,'Los drones escanean, fijan el objetivo y disparan. Escóndete detrás de los bloques');hint(X+14,X+22,'Puedes empujar las cajas y usarlas como escudo');
zone(X,X+32,-.25,.62,11,nearDrone,.18);obj(X,X+32,()=>({x:X+33,y:.8,z:P.z}));return X+32},
terrace(X){floor(X,X+33);cpAt(X+1.5,-6);const ci=crate0.push([X+6,0,zc(4)])-1;blockE(X+11,X+31,3.6);roost(X+21,-4,X+15);roost(X+21,0,X+15);roost(X+21,4,X+15);barrel(X+25,7.4,3.6);shard(X+29,4.6,-7);
hint(X,X+11,'Empuja la caja contra el borde dorado, súbete y salta para agarrarte. Mantén ACCIÓN para arrastrarla');hint(X+11,X+31,'Desde arriba se ve el templo entero. Baja por el otro lado');
zone(X,X+11,-.3,.5,9.5,()=>({x:X+11,y:3.6,z:P.z}),.25);zone(X+11,X+33,-.2,.55,9.5,()=>({x:X+31,y:3.6,z:P.z}),.2);
obj(X,X+11,()=>P.y>1?{x:X+12,y:4.4,z:P.z}:{x:crates[ci].x,y:2.2,z:crates[ci].z});obj(X+11,X+31,()=>({x:X+32,y:.8,z:P.z}));return X+33},
plate(X){floor(X,X+22);cpAt(X+1.5,0);const ci=crate0.push([X+3.5,0,zc(-5)])-1;const pl={x:X+10,z:0,s:2.4,down:false};plates.push(pl);gates.push({x:X+19,open:0,kind:'plate',ref:plates.length-1});shard(X+13,1.1,-7);barrel(X+15,7.4);
hint(X,X+19,'Arrastra la caja hasta la placa con ACCIÓN. La compuerta solo se abre con peso encima');zone(X,X+19.6,-.95,.55,10.5,()=>({x:pl.x,y:0,z:pl.z}),.32);
obj(X,X+19.6,()=>pl.down?{x:X+20,y:1.2,z:0}:(Math.abs(crates[ci].x-pl.x)>2||Math.abs(crates[ci].z-pl.z)>2?{x:crates[ci].x,y:2.2,z:crates[ci].z}:{x:pl.x,y:.6,z:pl.z}));cpAt(X+20.5,0);return X+22},
lever(X){floor(X,X+27);coverZ(X+9,-5,-1.5);coverZ(X+18,1,4.5);const lv={x:X+14,z:zc(-7.4),on:false};levers.push(lv);B(lv.x-.45,0,lv.z-.35,lv.x+.45,1.8,lv.z+.35,null);drone(X+14,-2.5,'ex7',5,3.5,.33);if(EXD>1)drone(X+6,3,'saucer',4,3,.3);barrel(X+5,7.4);shard(X+18,3.7,2.7);
gates.push({x:X+24,open:0,kind:'lever',ref:levers.length-1});hint(X+3,X+24,'Activa el santuario con ACCIÓN cuando el dron mire a otro lado');zone(X,X+24.6,-.3,.6,10.5,()=>lv.on?{x:X+24,y:1,z:0}:{x:lv.x,y:1,z:lv.z},.28);
obj(X,X+24.6,()=>lv.on?{x:X+25,y:1.2,z:0}:{x:lv.x,y:2.6,z:lv.z});cpAt(X+25.5,0);return X+27},
chasm(X){floor(X,X+13);floor(X+25,X+27);cpAt(X+1,0);coverZ(X+6,-2,1.5);coverZ(X+11,3,6.5);drone(X+8,0,'saucer',5,5,.3);roost(X+8,0,X+3);platE(X+15.6,X+18,0,0);const mv={x:X+21.5,z:0,ax:'z',amp:MOVA,spd:MOVS,ph:0,w:2.2,d:2.8};movers.push(mv);lavaFx(X+13,X+25);shard(X+17.4,1,-1.1);
hint(X+12,X+25,'Salta por las plataformas flotantes. La segunda se mueve');zone(X,X+12,-.25,.62,11,nearDrone,.15);zone(X+12,X+27,-.6,.5,10,()=>({x:mv.x,y:.8,z:mv.z+mv.off}),.32);
obj(X,X+12,()=>({x:X+13,y:.8,z:0}));obj(X+12,X+18.2,()=>({x:X+16.8,y:.8,z:0}));obj(X+18.2,X+25,()=>P.x<X+20.2?{x:mv.x,y:1.6,z:mv.z+mv.off}:{x:X+26,y:.8,z:P.z});return X+27},
steps(X){floor(X,X+24);cpAt(X+1.5,0);blockE(X+3,X+6,1);blockE(X+6,X+9,2);blockE(X+9,X+17,3);blockE(X+17,X+20,2);blockE(X+20,X+23,1);roost(X+13,-3,X+8);roost(X+13,3,X+8);if(CI>=3)drone(X+13,0,'saucer',4,4,.3);shard(X+13,4.1,6);barrel(X+15,-7.4,3);
hint(X,X+9,'Sube por los bloques: camina contra cada escalón para treparlo');hint(X+9,X+23,'Los murciélagos anidan arriba. Usa el destello si te rodean');
zone(X,X+24,-.2,.5,10,()=>({x:Math.min(X+23,P.x+6),y:3,z:P.z}),.2);obj(X,X+23,()=>P.x<X+9?{x:P.x<X+3?X+3.6:P.x<X+6?X+6.6:X+9.6,y:P.x<X+3?1.6:P.x<X+6?2.6:3.6,z:P.z}:{x:X+24,y:.8,z:P.z});return X+24},
gaps(X){floor(X,X+3);floor(X+20.4,X+24);cpAt(X+1.5,0);const pts=[[X+5.4,X+8,0,0],[X+10.4,X+13,.8,zc(1.5)],[X+15.4,X+18,0,zc(-1.5)]];for(const [a,b,y,z] of pts)platE(a,b,y,z);lavaFx(X+3,X+20.4);shard((pts[1][0]+pts[1][1])/2,1.9,1.5);if(CI>=2)roost(X+12,0,X+6);
hint(X,X+20,'Salta de plataforma en plataforma. Mantén el salto para llegar más lejos');const nx=()=>pts.find(q=>q[1]>P.x+.3);
zone(X,X+24,-.5,.5,10,()=>{const p=nx();return p?{x:(p[0]+p[1])/2,y:p[2],z:p[3]}:{x:X+21,y:0,z:0}},.3);obj(X,X+20.4,()=>{const p=nx();return p?{x:(p[0]+p[1])/2,y:p[2]+.8,z:p[3]}:{x:X+21.5,y:.8,z:0}});return X+24},
xmover(X){floor(X,X+3);floor(X+16,X+19);cpAt(X+1.5,0);lavaFx(X+3,X+16);const mv={x:X+9.5,z:0,ax:'x',amp:5.1,spd:MOVS*.85,ph:Math.PI/2,w:2.6,d:3};movers.push(mv);shard(X+9.5,2,0);if(CI>=4)roost(X+9.5,2,X+4);
hint(X,X+16,'Espera a que la plataforma se acerque y súbete. Te lleva al otro lado');zone(X,X+19,-.55,.5,10,()=>({x:mv.x+mv.off,y:.8,z:0}),.3);
obj(X,X+16,()=>P.x<X+3.2||P.y<.5?{x:mv.x+mv.off,y:1.6,z:0}:{x:X+17,y:.8,z:0});return X+19},
gauntlet(X){floor(X,X+36);cpAt(X+1.5,0);for(let i=0;i<7;i++){const x=X+5+i*4.5;if(i%2)coverZ(x,1.5,5.5);else coverZ(x,-5.5,-1.5)}crate0.push([X+11,0,zc(6)]);
const nd=2+Math.floor(CI/2);for(let i=0;i<nd;i++)drone(X+7+i*(26/Math.max(1,nd-1)),i%2?2:-2,i%2?'ex7':'saucer',4.5,4,.3+i*.02);if(CI>=1)roost(X+20,0,X+15);barrel(X+3,7.4);barrel(X+33,-7.4);shard(X+14,3.7,-3.5);shard(X+27.5,3.7,3.5);
hint(X,X+10,'Corredor de drones: avanza de bloque en bloque y espera a que el haz pase');zone(X,X+36,-.25,.62,11,nearDrone,.18);obj(X,X+36,()=>({x:X+37,y:.8,z:P.z}));return X+36},
exit(X){floor(X,X+12);cpAt(X+.5,0);coverZ(X+1.5,0,3.5);drone(X+4,1,'ex7',4,5,.36);barrel(X+5,7.4);EXIT=X+7.5;EXB=X;if(CAMP===8)hint(X,X+12,'La caja con las monedas de oro del templo te espera al final');
zone(X,X+20,0,.3,8,()=>({x:X+11,y:3,z:0}),.3);obj(X,X+20,()=>CAMP===8?{x:X+9.2,y:1.9,z:0}:{x:X+10,y:3.2,z:0});return X+12}};
const LAY=[
['start','wall','pit','kennel','drones','terrace','plate','lever','chasm','exit'],
['start','pit','steps','kennel-','gaps','drones-','plate','chasm','exit'],
['start','wall','kennel','xmover','terrace-','gauntlet','lever','gaps','exit'],
['start','steps','pit','drones','xmover','plate-','kennel-','chasm','lever-','exit'],
['start','kennel-','gaps','gauntlet-','steps','lever-','xmover','plate','exit'],
['start','pit','drones-','kennel','terrace','chasm','gauntlet','plate-','gaps','exit'],
['start','wall','gauntlet','xmover','kennel-','lever','steps-','drones','chasm','plate','exit'],
['start','kennel','steps','gaps','gauntlet-','terrace','plate','xmover','lever-','chasm','drones-','exit']][CI];
{let X=0;for(const r of LAY){MZ=r.endsWith('-')?-1:1;X=ROOMS[r.replace('-','')](X)}MZ=1;LEND=X}
// suelo continuo donde no hay abismos
floorSeg.sort((a,b)=>a[0]-b[0]);{const mg=[];for(const s of floorSeg){const l=mg[mg.length-1];if(l&&s[0]<=l[1]+.01)l[1]=Math.max(l[1],s[1]);else mg.push(s.slice())}for(const [a,b] of mg)B(a,-3,-ZW,b,0,ZW,mFloor,{cast:false})}
// paredes invisibles del pasillo y muros de los extremos
B(-8,0,ZW,LEND+2,14,ZW+2,null);B(-8,0,-ZW-2,LEND+2,14,-ZW,null);B(-8,0,-ZW,-6,14,ZW,mDark);B(LEND,0,-ZW,LEND+2,14,ZW,mDark);
// plataformas móviles
for(const m of movers){m.off=0;m.box=m.ax==='x'?{x0:m.x-m.w/2,y0:.2,z0:m.z-m.d/2,x1:m.x+m.w/2,y1:.8,z1:m.z+m.d/2}:{x0:m.x-m.w/2,y0:.2,z0:m.z-m.d/2,x1:m.x+m.w/2,y1:.8,z1:m.z+m.d/2};
m.mesh=add(new THREE.BoxGeometry(m.w,.6,m.d),mPlat,m.x,.5,m.z);const g=new THREE.Group();for(const [w,d,x,z] of [[m.w,.07,0,-m.d/2],[m.w,.07,0,m.d/2],[.07,m.d,-m.w/2,0],[.07,m.d,m.w/2,0]])add(new THREE.BoxGeometry(w,.07,d),mEdge,x,.33,z,false,false,g);m.mesh.add(g);
for(const s of [-1,1])add(new THREE.CylinderGeometry(.03,.03,14),mMetal,s*(m.w/2-.2),7.3,0,false,false,m.mesh)}


/* ---------- Decorado: ruinas del templo ---------- */
function archShape(span,h,spring,p){const s=new THREE.Shape();s.moveTo(0,0);s.lineTo(span,0);s.lineTo(span,h);s.lineTo(0,h);s.lineTo(0,0);
const hole=new THREE.Path();hole.moveTo(p,0);hole.lineTo(span-p,0);hole.lineTo(span-p,spring);hole.absarc(span/2,spring,(span-2*p)/2,0,Math.PI,false);hole.lineTo(p,0);s.holes.push(hole);return s}
const archGeo=new THREE.ExtrudeGeometry(archShape(8,14,6.5,1.3),{depth:1.4,bevelEnabled:false});
const mArch=M(CF.arch,{map:concTex});
for(let x=-6;x<LEND;x+=8){add(archGeo,mArch,x,0,ZW,true,true);add(archGeo,mArch,x,0,-ZW-1.4,true,true)}
for(let x=-6;x<LEND;x+=8){for(const z of [ZW+.2,-ZW-.2]){add(new THREE.BoxGeometry(6.4,.12,.12),mMetal,x+4,1.3,z,false,false);for(let k=0;k<9;k++)add(new THREE.BoxGeometry(.06,1.2,.06),mMetal,x+1.2+k*.7,.7,z,false,false)}}
// estandartes
const banners=[];const banMat=new THREE.MeshStandardMaterial({map:bannerTex,transparent:true,alphaTest:.5,side:THREE.DoubleSide,roughness:.9});
for(let x=2,i=0;x<LEND;x+=16,i++){for(const s of [1,-1]){if((i+(s>0?0:1))%2)continue;const piv=new THREE.Group();piv.position.set(x,10.4,s*(ZW-.08));piv.rotation.y=s>0?Math.PI:0;scene.add(piv);
add(new THREE.CylinderGeometry(.05,.05,1.8).rotateZ(Math.PI/2),mGold,0,0,0,false,false,piv);const b=add(new THREE.PlaneGeometry(1.5,3.75),banMat,0,-1.9,0,true,false,piv);banners.push({piv,b,ph:rnd()*6})}}
// vigas y cables
for(let x=-2;x<LEND;x+=16)add(new THREE.BoxGeometry(.7,.9,ZW*2+2),mMetal,x,13.2,0,true,false);
for(let x=-6;x<LEND;x+=24){const c=new THREE.CatmullRomCurve3([new THREE.Vector3(x,11.5,-ZW),new THREE.Vector3(x+3,9.5,0),new THREE.Vector3(x+6,11.5,ZW)]);add(new THREE.TubeGeometry(c,18,.06,5),mMetal,0,0,0,true,false)}
// exterior: suelo, ruinas lejanas, torres
{const gm=M(CF.ground);for(const sd of [-1,1])add(new THREE.PlaneGeometry(LEND+900,400).rotateX(-Math.PI/2),gm,LEND/2,-.6,sd*(ZW+200),false,true)}
const archFar=new THREE.ExtrudeGeometry(archShape(14,26,14,2.2),{depth:3,bevelEnabled:false});const mFar=M(CF.far);
for(const side of [-1,1])for(let row=0;row<2;row++){const z=side*(34+row*30);for(let x=-40+row*7;x<LEND+56;x+=14)if(rnd()<.85)add(archFar,mFar,x,-1+row*6,z,false,false)}
for(const side of [-1,1])for(let x=-60;x<LEND+76;x+=22+rnd()*26){const z=side*(95+rnd()*40),h=30+rnd()*45;add(new THREE.BoxGeometry(4,h,4),mFar,x,h/2-1,z,false,false);add(new THREE.BoxGeometry(5,2,5),mFar,x,h,z,false,false);halo(0xff3a22,3,.6,null,x,h+1.6,z)}
// pilares de luz en el cielo
const pilMat=new THREE.MeshBasicMaterial({map:pillarTex,color:CF.pil,transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,side:THREE.DoubleSide});
for(const [x,z,w] of [[70,-170,10],[150,-190,14],[230,-160,8],[20,180,9],[130,200,12]]){for(const r of [0,Math.PI/2]){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,300),pilMat);m.position.set(x,140,z);m.rotation.y=r;scene.add(m)}}
// estatuas encapuchadas sosteniendo luz
function statue(x,z,face){const g=new THREE.Group();g.position.set(x,-1,z);g.rotation.y=face;const st=M(CF.arch,{map:concTex});
add(new THREE.CylinderGeometry(2.6,4.6,15,10),st,0,7.5,0,false,true,g);add(new THREE.SphereGeometry(2.7,14,12),st,0,16.2,0,false,false,g);add(new THREE.ConeGeometry(2.2,3,10),st,-.4,18.6,0,false,false,g);
add(new THREE.SphereGeometry(1.9,14,12),M(0x1d140d),0,16,1.25,false,false,g);for(const s of [-1,1])add(new THREE.SphereGeometry(.26,10,8),E(0xffc860,6),s*.7,16.3,2.95,false,false,g);
add(new THREE.BoxGeometry(3.6,1.4,2),st,0,10.5,2.4,false,false,g);add(new THREE.ConeGeometry(.5,1.6,6),E(0xffd27a,4),0,12,3,false,false,g);halo(0xffcf7a,9,.75,g,0,12,3.2);
const ring=new THREE.Mesh(new THREE.TorusGeometry(4.4,.35,6,24,Math.PI*1.4),st);ring.position.set(0,16.5,-1.2);ring.rotation.z=-.2;g.add(ring);scene.add(g)}
statue(LEND*.4,-26,0);statue(LEND*.82,26,Math.PI);
// haces de luz entre los arcos
const shaftMat=new THREE.MeshBasicMaterial({map:shaftTex,transparent:true,opacity:.24,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,side:THREE.DoubleSide});
for(let x=-2;x<LEND;x+=12){const m=new THREE.Mesh(new THREE.PlaneGeometry(3.4,24),shaftMat);m.position.set(x+4,6,-ZW+3.5);m.rotation.x=-.6;m.rotation.y=.3;scene.add(m)}
// cielo
const skyTex=canvasTex(8,256,(g,w,h)=>{const a=g.createLinearGradient(0,0,0,h);a.addColorStop(0,CF.sky[0]);a.addColorStop(.55,CF.sky[1]);a.addColorStop(1,CF.sky[2]);g.fillStyle=a;g.fillRect(0,0,w,h)});
const skyDome=new THREE.Mesh(new THREE.SphereGeometry(400,24,12),new THREE.MeshBasicMaterial({map:skyTex,side:THREE.BackSide,fog:false,depthWrite:false}));scene.add(skyDome);
// ceniza
const ashN=900,ashG=new THREE.BufferGeometry(),ashP=new Float32Array(ashN*3);for(let i=0;i<ashN;i++){ashP[i*3]=rnd()*40-20;ashP[i*3+1]=rnd()*14;ashP[i*3+2]=rnd()*17-8.5}
ashG.setAttribute('position',new THREE.BufferAttribute(ashP,3));const ash=new THREE.Points(ashG,new THREE.PointsMaterial({color:CF.ash,size:CF.ashS,transparent:true,opacity:.85,depthWrite:false}));ash.frustumCulled=false;scene.add(ash);
// luces
scene.add(new THREE.HemisphereLight(CF.hemi[0],CF.hemi[1],CF.hemi[2]));
const sunL=new THREE.DirectionalLight(CF.sun[0],CF.sun[1]);sunL.castShadow=true;sunL.shadow.mapSize.set(2048,2048);
Object.assign(sunL.shadow.camera,{left:-22,right:22,top:22,bottom:-22,near:1,far:90});sunL.shadow.bias=-.0006;sunL.shadow.normalBias=.03;scene.add(sunL,sunL.target);

const tmpV=new THREE.Vector3();
const boxOf=e=>({x0:e.x-e.hw,y0:e.y,z0:e.z-e.hw,x1:e.x+e.hw,y1:e.y+e.h,z1:e.z+e.hw});
const ov=(a,b)=>a.x0<b.x1&&a.x1>b.x0&&a.y0<b.y1&&a.y1>b.y0&&a.z0<b.z1&&a.z1>b.z0;
function rayHit(o,d,maxT,L,any){const ox=o.x,oy=o.y,oz=o.z,dx=d.x,dy=d.y,dz=d.z;let best=-1;
for(let i=0;i<L.length;i++){const b=L[i];let t0=0,t1=best>=0?best:maxT,ta,tb,t;
if(dx===0){if(ox<b.x0||ox>b.x1)continue}else{ta=(b.x0-ox)/dx;tb=(b.x1-ox)/dx;if(ta>tb){t=ta;ta=tb;tb=t}if(ta>t0)t0=ta;if(tb<t1)t1=tb;if(t0>t1)continue}
if(dy===0){if(oy<b.y0||oy>b.y1)continue}else{ta=(b.y0-oy)/dy;tb=(b.y1-oy)/dy;if(ta>tb){t=ta;ta=tb;tb=t}if(ta>t0)t0=ta;if(tb<t1)t1=tb;if(t0>t1)continue}
if(dz===0){if(oz<b.z0||oz>b.z1)continue}else{ta=(b.z0-oz)/dz;tb=(b.z1-oz)/dz;if(ta>tb){t=ta;ta=tb;tb=t}if(ta>t0)t0=ta;if(tb<t1)t1=tb;if(t0>t1)continue}
if(t0<maxT){if(any)return t0;best=t0}}return best}
const groundAt=(x,z,top)=>{const r=rayHit({x,y:top,z},{x:0,y:-1,z:0},top+5,cols);return r<0?null:top-r};
// faroles rojos enjaulados a lo largo de los muros
const lampSpr=[];
for(let x=6;x<LEND;x+=12)for(const s of [1,-1]){const z=s*7.75;const gy=groundAt(x,z,8);if(gy===null||gy<-.1)continue;const b={x0:x-.25,y0:gy,z0:z-.25,x1:x+.25,y1:gy+1.3,z1:z+.25};if(cols.some(c=>ov(b,c)&&c.y1>gy+.05&&c.y1-c.y0<13))continue;
cols.push(b);add(new THREE.BoxGeometry(.5,1,.5),mDark,x,gy+.5,z);add(new THREE.BoxGeometry(.32,.32,.32),mRedL,x,gy+1.18,z,false,false);add(new THREE.BoxGeometry(.4,.06,.4),mMetal,x,gy+1.36,z,false,false);
for(const [ox,oz] of [[-.17,-.17],[.17,-.17],[-.17,.17],[.17,.17]])add(new THREE.BoxGeometry(.03,.34,.03),mMetal,x+ox,gy+1.18,z+oz,false,false);lampSpr.push(halo(0xff4028,1.4,.55,null,x,gy+1.2,z))}
// santuarios de control (se encienden al pasar)
const shrineMat=()=>new THREE.MeshStandardMaterial({color:0x000,emissive:0xffb84a,emissiveMap:runeTex,emissiveIntensity:.25});
function shrine(x,z,rotY){const g=new THREE.Group();g.position.set(x,groundAt(x,z,8)||0,z);g.rotation.y=rotY;add(new THREE.BoxGeometry(.9,1.9,.5),mConc,0,.95,0,true,true,g);add(new THREE.ConeGeometry(.64,.5,4).rotateY(Math.PI/4),mConc,0,2.15,0,true,false,g);
const face=new THREE.Mesh(new THREE.PlaneGeometry(.6,1.2),shrineMat());face.position.set(0,1.1,.26);g.add(face);const h=halo(0xffb84a,2.2,0,g,0,1.2,.5);scene.add(g);return {g,face,h,on:0}}
const shrines=cps.map((c,i)=>i?shrine(c.x+1.4,7.2,Math.PI):null);
for(const lv of levers){lv.shrine=shrine(lv.x,lv.z,lv.z<0?0:Math.PI);lv.shrine.face.material.emissive.setHex(0xff5030);lv.shrine.face.material.emissiveIntensity=1.2}

/* ---------- Cajas, compuertas, placa, perrera, salida ---------- */
const crateGeo=new THREE.BoxGeometry(CS,CS,CS),crateMat=M(0xffffff,{map:crateTex,roughness:.85});let crateMeshes=[];
function syncCrateMeshes(){crateMeshes.forEach(m=>scene.remove(m));crateMeshes=crates.map(()=>add(crateGeo,crateMat,0,0,0))}
const gateMat=M(0xffffff,{map:gateTex,roughness:.7,metalness:.3});
gates.forEach(g=>{g.mesh=add(new THREE.BoxGeometry(.6,6,ZW*2),gateMat,g.x+.3,3,0);add(new THREE.BoxGeometry(1.4,.7,ZW*2),mMetal,g.x+.3,11.6,0,true,false);
g.lamp=add(new THREE.SphereGeometry(.16,10,8),E(0xc0412f,4),g.x-.2,6.6,0,false,false)});
const gateBox=g=>({x0:g.x,y0:g.open*5.4,z0:-ZW,x1:g.x+.6,y1:6+g.open*5.4,z1:ZW});
for(const pl of plates){pl.mesh=add(new THREE.BoxGeometry(pl.s,.12,pl.s),new THREE.MeshStandardMaterial({color:0x3c3127,emissive:0xffb84a,emissiveIntensity:0}),pl.x,.06,pl.z,false,true);const d=diamondMesh(.8,.12,mGold);d.rotation.x=-Math.PI/2;d.position.set(pl.x,.13,pl.z);scene.add(d)}
// perreras
for(const k of kennels){const W=k.x1-k.x0,D=k.z1-k.z0,H=2.3,out=k.s>0?.05:D-.05,lz=k.s>0?.6:D-.6;const kg=new THREE.Group();kg.position.set(k.x0,0,k.z0);scene.add(kg);
add(new THREE.BoxGeometry(W+.3,.2,D+.3),mMetal,W/2,H,D/2,true,false,kg);add(new THREE.PlaneGeometry(W*.6,D*.5).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xff3a22,transparent:true,opacity:.6,blending:THREE.AdditiveBlending}),W/2,H+.11,D/2,false,false,kg);
for(let i=0;i<=14;i++)add(new THREE.CylinderGeometry(.035,.035,H),mMetal,i*W/14,H/2,out,true,false,kg);
for(let i=0;i<=8;i++){add(new THREE.CylinderGeometry(.035,.035,H),mMetal,0,H/2,i*D/8,true,false,kg);add(new THREE.CylinderGeometry(.035,.035,H),mMetal,W,H/2,i*D/8,true,false,kg)}
for(const x of [.4,W-.4]){add(new THREE.BoxGeometry(.3,.3,.3),mRedL,x,.15,lz,false,false,kg);halo(0xff3a22,1.4,.6,kg,x,.2,lz)}
k.doorMesh=new THREE.Group();k.doorMesh.position.set(k.x0,0,k.zi);scene.add(k.doorMesh);
for(let i=0;i<=14;i++)add(new THREE.CylinderGeometry(.035,.035,2.3),mMetal,i*W/14,1.15,0,true,false,k.doorMesh);
add(new THREE.BoxGeometry(W,.08,.08),mMetal,W/2,.15,0,true,false,k.doorMesh)}

// salida: portal rúnico dorado (campañas 1-7) o la caja del tesoro (campaña 8)
function buildChest(){const X=EXB+9.4,g=new THREE.Group();g.position.set(X,0,0);scene.add(g);
const mWood=M(0x5a3418,{roughness:.8}),mWood2=M(0x3e2410,{roughness:.85}),mCoin=new THREE.MeshStandardMaterial({color:0xffc83a,roughness:.3,metalness:.85,emissive:0x8a5a08,emissiveIntensity:.6});
add(new THREE.BoxGeometry(2.8,.3,2.3),mConc,0,.15,0,true,true,g);add(new THREE.BoxGeometry(2.3,.12,1.9),mGold,0,.36,0,false,true,g);
add(new THREE.BoxGeometry(1.6,.85,1.15),mWood,0,.845,0,true,true,g);
for(const x of [-.55,.55])add(new THREE.BoxGeometry(.09,.88,1.19),mGold,x,.845,0,false,false,g);
for(const z of [-.585,.585])add(new THREE.BoxGeometry(1.64,.08,.05),mGold,0,1.24,z,false,false,g);
add(new THREE.BoxGeometry(.05,.26,.2),mGold,-.82,1.1,0,false,false,g);add(new THREE.OctahedronGeometry(.07,0),E(0xff2a3a,4),-.86,1.12,0,false,false,g);
add(new THREE.BoxGeometry(1.44,.1,1.0),mCoin,0,1.24,0,false,false,g);
for(let i=0;i<14;i++)add(new THREE.CylinderGeometry(.11,.11,.03,10),mCoin,(rnd()-.5)*1.2,1.31,(rnd()-.5)*.8,false,false,g).rotation.set(rnd()*.6,0,rnd()*.6);
for(const [x,z,n] of [[-1.05,.8,5],[-1.1,-.75,7],[.95,.85,4]])for(let k=0;k<n;k++)add(new THREE.CylinderGeometry(.13,.13,.035,12),mCoin,x+(rnd()-.5)*.04,.44+k*.036,z,false,false,g);
const lid=new THREE.Group();lid.position.set(X+.8,1.27,0);scene.add(lid);
add(new THREE.BoxGeometry(1.62,.26,1.17),mWood,-.81,.13,0,true,false,lid);add(new THREE.BoxGeometry(1.5,.14,.9),mWood2,-.81,.32,0,true,false,lid);
for(const x of [-.26,-1.36])add(new THREE.BoxGeometry(.09,.44,1.21),mGold,x,.2,0,false,false,lid);
const glow=halo(0xffd060,5,0,null,X,1.7,0);glow.material.fog=false;halo(0xffd090,9,.35,null,X,3.2,0).material.fog=false;
B(X-.85,0,-.62,X+.85,1.3,.62,null);
const N=90,coins=new THREE.InstancedMesh(new THREE.CylinderGeometry(.11,.11,.028,10),mCoin,N);coins.frustumCulled=false;const z0=new THREE.Matrix4().makeScale(0,0,0);for(let i=0;i<N;i++)coins.setMatrixAt(i,z0);scene.add(coins);
return {X,g,lid,glow,coins,N,burst:false,c:Array.from({length:N},()=>({x:0,y:0,z:0,vx:0,vy:0,vz:0,r:0,w:0,t:0}))}}
add(new THREE.BoxGeometry(1.2,9,7),mDark,EXB+11.6,4.5,0);
const chest=CAMP===8?buildChest():null;
if(!chest){{const s=new THREE.Shape();s.moveTo(-2,0);s.lineTo(2,0);s.lineTo(2,4.6);s.lineTo(0,6.8);s.lineTo(-2,4.6);s.closePath();const p=new THREE.Mesh(new THREE.ShapeGeometry(s),new THREE.MeshBasicMaterial({color:0xf2c878,fog:false}));p.rotation.y=-Math.PI/2;p.position.set(EXB+10.95,0,0);scene.add(p);
const fr=new THREE.Shape();fr.moveTo(-2.5,0);fr.lineTo(2.5,0);fr.lineTo(2.5,4.9);fr.lineTo(0,7.5);fr.lineTo(-2.5,4.9);fr.closePath();const h=new THREE.Path();h.moveTo(-2,0);h.lineTo(-2,4.6);h.lineTo(0,6.8);h.lineTo(2,4.6);h.lineTo(2,0);h.closePath();fr.holes.push(h);
const f=new THREE.Mesh(new THREE.ShapeGeometry(fr),mGold);f.rotation.y=-Math.PI/2;f.position.set(EXB+10.9,0,0);scene.add(f);
const d=diamondMesh(.9,.18,new THREE.MeshBasicMaterial({color:0xc8862a,fog:false}));d.rotation.y=-Math.PI/2;d.position.set(EXB+10.9,3.6,0);scene.add(d)}

halo(0xffd090,9,.4,null,EXB+10.5,3.4,0).material.fog=false;}

/* ---------- Guardián de la Ceniza ---------- */
const mCloak=M(0x55803d,{roughness:.85,side:THREE.DoubleSide}),mCloakD=M(0x35562a,{roughness:.9,side:THREE.DoubleSide}),mTrim=M(0xd09a3c,{roughness:.5,metalness:.4,emissive:0x6a4512,emissiveIntensity:.5}),mScarf=M(0xe0aa3e,{roughness:.8,side:THREE.DoubleSide}),mVoid=M(0x120c08,{roughness:1}),mLeg=M(0x231a14);
const player=new THREE.Group();scene.add(player);const pb=new THREE.Group();player.add(pb);
const legs=[0,1].map(i=>{const L=new THREE.Group();L.position.set(0,.42,i?.1:-.1);add(new THREE.CylinderGeometry(.055,.05,.42,6),mLeg,0,-.21,0,true,false,L);add(new THREE.BoxGeometry(.14,.06,.1),mLeg,.03,-.42,0,true,false,L);pb.add(L);return L});
{const cg=new THREE.ConeGeometry(.44,.82,14,2,true);const p=cg.attributes.position;for(let i=0;i<p.count;i++){if(p.getY(i)<-.4){const a=Math.atan2(p.getZ(i),p.getX(i));p.setY(i,p.getY(i)+(Math.round(a/(Math.PI/7))%2?.07:0))}}cg.computeVertexNormals();
add(cg,mCloak,0,.8,0,true,false,pb);const tr=add(new THREE.TorusGeometry(.43,.025,4,28),mTrim,0,.41,0,false,false,pb);tr.rotation.x=Math.PI/2}
const emb=diamondMesh(.08,.025,E(0xffc04a,2.4));emb.rotation.y=Math.PI/2;emb.position.set(.185,.9,0);pb.add(emb);
const head=new THREE.Group();head.position.set(0,1.32,0);pb.add(head);
add(new THREE.SphereGeometry(.31,18,14),mCloak,0,0,0,true,false,head);
{const tip=add(new THREE.ConeGeometry(.2,.42,10),mCloak,-.14,.32,0,true,false,head);tip.rotation.z=.75}
add(new THREE.SphereGeometry(.25,16,12),mVoid,.1,-.02,0,false,false,head);
{const r=add(new THREE.TorusGeometry(.245,.03,6,24),mTrim,.19,-.02,0,false,false,head);r.rotation.y=Math.PI/2}
const eyeMat=E(0xffd05a,7);for(const z of [-.085,.085]){const e=add(new THREE.SphereGeometry(.045,10,8),eyeMat,.345,.01,z,false,false,head);e.scale.set(.6,1.4,1)}
add(new THREE.TorusGeometry(.2,.06,6,16).rotateX(Math.PI/2),mScarf,0,1.08,0,true,false,pb);
const ribbons=[0,1].map(i=>{const root=new THREE.Group();root.position.set(-.16,1.07,i?.08:-.08);pb.add(root);const segs=[];let parent=root;
for(let k=0;k<4;k++){const g=new THREE.Group();g.position.set(k?-.16:0,0,0);parent.add(g);const m=add(new THREE.BoxGeometry(.17,.012,.09),mScarf,-.08,0,0,true,false,g);if(k===3){m.geometry=new THREE.BoxGeometry(.12,.012,.12);m.rotation.y=Math.PI/4;m.position.x=-.1}segs.push(g);parent=g}return segs});
const arm=new THREE.Group();arm.position.set(.06,1.0,.26);pb.add(arm);add(new THREE.CylinderGeometry(.045,.04,.38,6),mCloakD,0,-.19,0,true,false,arm);
const lantern=new THREE.Group();lantern.position.set(0,-.4,0);arm.add(lantern);
add(new THREE.TorusGeometry(.05,.012,4,10),mTrim,0,-.03,0,false,false,lantern);
add(new THREE.BoxGeometry(.2,.04,.2),mTrim,0,-.1,0,false,false,lantern);add(new THREE.BoxGeometry(.22,.04,.22),mTrim,0,-.36,0,false,false,lantern);
for(const [x,z] of [[-.09,-.09],[.09,-.09],[-.09,.09],[.09,.09]])add(new THREE.BoxGeometry(.025,.26,.025),mTrim,x,-.23,z,false,false,lantern);
add(new THREE.SphereGeometry(.07,10,8),E(0xffc052,9),0,-.23,0,false,false,lantern);
const lampL=new THREE.PointLight(0xffb04a,8,10,1.6);lampL.position.set(0,-.23,.15);lantern.add(lampL);
halo(0xffc070,1.8,.6,lantern,0,-.23,0);
const blob=new THREE.Mesh(new THREE.CircleGeometry(.4,16).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0,transparent:true,opacity:.35,depthWrite:false}));scene.add(blob);

/* ---------- Perro Electrónico Carroñero ---------- */
const mHound=M(0x5a4a3c,{roughness:.45,metalness:.6}),mHound2=M(0x76604a,{roughness:.55,metalness:.55}),mHRed=E(0xff3020,2.2),mTooth=M(0xd8cbb0);
function makeHound(){const g=new THREE.Group(),b=new THREE.Group();g.add(b);
add(new THREE.BoxGeometry(.9,.3,.32),mHound,-.08,.7,0,true,false,b);
const ch=add(new THREE.BoxGeometry(.44,.42,.44),mHound2,.32,.74,0,true,false,b);ch.rotation.z=-.25;
add(new THREE.BoxGeometry(.3,.1,.2),mHRed,-.05,.88,0,false,false,b);
for(const s of [-1,1])for(let k=0;k<3;k++){const st=add(new THREE.BoxGeometry(.035,.18,.02),mHRed,.24+k*.07,.76,s*.23,false,false,b);st.rotation.z=-.4}
for(let i=0;i<3;i++){const p=add(new THREE.BoxGeometry(.18,.12,.38),mHound,-.42+i*.2,.86,0,true,false,b);p.rotation.z=.2}
const hd=new THREE.Group();hd.position.set(.6,.92,0);b.add(hd);
add(new THREE.BoxGeometry(.3,.24,.28),mHound,0,0,0,true,false,hd);
const sn=add(new THREE.CylinderGeometry(.05,.13,.34,4).rotateY(Math.PI/4),mHound2,.27,-.02,0,true,false,hd);sn.rotation.z=-Math.PI/2;
const jaw=new THREE.Group();jaw.position.set(.08,-.1,0);hd.add(jaw);add(new THREE.BoxGeometry(.34,.06,.16),mHound2,.16,-.02,0,true,false,jaw);
for(const z of [-.05,.05]){add(new THREE.ConeGeometry(.018,.07,4),mTooth,.3,.03,z,false,false,jaw);add(new THREE.ConeGeometry(.018,.07,4).rotateX(Math.PI),mTooth,.32,-.07,z,false,false,hd)}
for(const z of [-.09,.09]){const ear=add(new THREE.ConeGeometry(.06,.26,4),mHound,-.06,.22,z,true,false,hd);ear.rotation.z=-.3;const ey=add(new THREE.BoxGeometry(.1,.035,.03),mHRed,.15,.05,z*1.25,false,false,hd);ey.rotation.z=-.3}
const lg=[];for(const [x,z,f] of [[.36,.13,1],[.36,-.13,1],[-.44,.13,0],[-.44,-.13,0]]){const L=new THREE.Group();L.position.set(x,.66,z);b.add(L);
add(new THREE.BoxGeometry(.1,.32,.09),mHound2,0,-.16,0,true,false,L);const kn=new THREE.Group();kn.position.set(0,-.32,0);L.add(kn);add(new THREE.SphereGeometry(.045,8,6),mHRed,0,0,z>0?.05:-.05,false,false,kn);
add(new THREE.BoxGeometry(.07,.32,.07),mHound,0,-.16,0,true,false,kn);add(new THREE.BoxGeometry(.13,.04,.09),mHound,.03,-.32,0,true,false,kn);lg.push({L,kn,f})}
const tail=new THREE.Group();tail.position.set(-.52,.78,0);b.add(tail);add(new THREE.BoxGeometry(.24,.05,.05),mHound,-.12,0,0,true,false,tail);const t2=new THREE.Group();t2.position.set(-.24,0,0);tail.add(t2);
add(new THREE.BoxGeometry(.22,.04,.04),mHound,-.11,0,0,true,false,t2);const tip=add(new THREE.ConeGeometry(.04,.14,4),mHRed,-.28,0,0,false,false,t2);tip.rotation.z=Math.PI/2;tail.rotation.z=.4;
halo(0xff3020,.45,.3,hd,.18,.05,0);
const al=new THREE.Sprite(new THREE.SpriteMaterial({map:alertTex,transparent:true,depthTest:false}));al.scale.set(.6,.6,1);al.position.set(.4,1.6,0);al.visible=false;g.add(al);
scene.add(g);return {g,b,hd,jaw,lg,tail,t2,al,ph:rnd()*6}}

/* ---------- Drones: Asesino Volador y Caza EX-7 ---------- */
const mDrone=M(0x3a2e24,{roughness:.4,metalness:.7}),mDrone2=M(0x56442f,{roughness:.45,metalness:.6}),mDRed=E(0xff2a1a,3.2);
const beamVS=`uniform float uLen;varying float vH;varying vec3 vN;varying vec3 vV;void main(){vH=-position.y/uLen;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`;
const beamFS=`uniform vec3 uCol;uniform float uK;varying float vH;varying vec3 vN;varying vec3 vV;void main(){float e=pow(abs(dot(vN,vV)),1.4);float a=(1.-vH*.75)*e*uK;gl_FragColor=vec4(uCol*a,1.);}`;
const BL=10,BA=.26;
const beamGeo=new THREE.ConeGeometry(Math.tan(BA)*BL,BL,32,1,true).translate(0,-BL/2,0);
function saucer(g){const body=add(new THREE.CylinderGeometry(1.15,.9,.42,8),mDrone,0,0,0,true,false,g);add(new THREE.CylinderGeometry(.62,.95,.3,8),mDrone2,0,.34,0,true,false,g);
for(const s of [-1,1]){const w=add(new THREE.BoxGeometry(.9,.12,.55),mDrone2,s*1.35,.05,0,true,false,g);w.rotation.z=s*-.25;add(new THREE.BoxGeometry(.3,.04,.5),mDRed,s*1.55,-.02,0,false,false,g)}
const d=diamondMesh(.22,.07,mDRed);d.rotation.x=-Math.PI/2;d.position.set(0,.5,0);g.add(d);
const ring=add(new THREE.TorusGeometry(.38,.06,6,20),mDRed,0,-.23,0,false,false,g);ring.rotation.x=Math.PI/2;add(new THREE.CylinderGeometry(.22,.22,.06,14),mDRed,0,-.24,0,false,false,g);return []}
function ex7(g){add(new THREE.DodecahedronGeometry(.62,0),mDrone,0,0,0,true,false,g).scale.set(1.25,.6,1);const rot=[];
add(new THREE.SphereGeometry(.17,12,10),mDRed,.62,0,0,false,false,g);halo(0xff3020,1,.6,g,.7,0,0);
for(let i=0;i<3;i++){const a=i/3*Math.PI*2+Math.PI/3,x=Math.cos(a)*1.25,z=Math.sin(a)*1.25;const arm=add(new THREE.BoxGeometry(1.1,.1,.14),mDrone2,x/2,.02,z/2,true,false,g);arm.rotation.y=-a;
add(new THREE.CylinderGeometry(.42,.36,.28,10),mDrone,x,0,z,true,false,g);const rg=add(new THREE.TorusGeometry(.3,.045,6,18),mDRed,x,-.15,z,false,false,g);rg.rotation.x=Math.PI/2;rot.push(add(new THREE.CylinderGeometry(.32,.32,.02,12),new THREE.MeshStandardMaterial({color:0x2a211a,transparent:true,opacity:.5}),x,.17,z,false,false,g))}
add(new THREE.CylinderGeometry(.14,.18,.18,10),mDrone2,0,-.36,0,false,false,g);add(new THREE.CylinderGeometry(.1,.1,.04,10),mDRed,0,-.46,0,false,false,g);return rot}
function makeDrone(type){const g=new THREE.Group();const rot=type==='ex7'?ex7(g):saucer(g);halo(0xff4030,1.8,.7,g,0,-.35,0);scene.add(g);
const bm=new THREE.ShaderMaterial({uniforms:{uLen:{value:BL},uCol:{value:new THREE.Color(1,.24,.14)},uK:{value:.5}},vertexShader:beamVS,fragmentShader:beamFS,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
const beam=new THREE.Mesh(beamGeo,bm);beam.frustumCulled=false;scene.add(beam);
const spot=halo(0xff3a22,1,.55);
const laser=new THREE.Group();add(new THREE.CylinderGeometry(.05,.05,1,8).translate(0,-.5,0),new THREE.MeshBasicMaterial({color:0xfff0e0,fog:false}),0,0,0,false,false,laser);
add(new THREE.CylinderGeometry(.16,.16,1,10,1,true).translate(0,-.5,0),new THREE.MeshBasicMaterial({color:0xff3018,transparent:true,opacity:.7,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}),0,0,0,false,false,laser);laser.visible=false;scene.add(laser);
return {g,rot,beam,bm,spot,laser}}
const drones=droneDefs;
drones.forEach(d=>{d.p=new THREE.Vector3(d.bx,7.4,d.bz);d.dir=new THREE.Vector3(0,-1,0);d.lit=0;d.on=true;d.len=7;d.mode='patrol';d.mt=0;d.m=makeDrone(d.type)});
const spots=[0,1].map(()=>{const s=new THREE.SpotLight(0xff3a26,140,22,BA,.35,1.1);s.castShadow=false;s.shadow.mapSize.set(512,512);s.shadow.bias=-.002;scene.add(s,s.target);return s});
const reticle=new THREE.Sprite(new THREE.SpriteMaterial({map:reticleTex,transparent:true,depthTest:false,blending:THREE.AdditiveBlending}));reticle.visible=false;scene.add(reticle);
const flash=halo(0xffb070,3,0);flash.material.depthTest=false;

const dustMat=new THREE.SpriteMaterial({map:glowTex,color:0xc9a982,transparent:true,opacity:0,depthWrite:false});
const dusts=Array.from({length:28},()=>{const s=new THREE.Sprite(dustMat.clone());s.visible=false;scene.add(s);return {s,t:0,vx:0,vz:0}});let dustI=0;
function dust(x,y,z,n){for(let i=0;i<n;i++){const d=dusts[dustI++%dusts.length],a=Math.random()*6.28,v=.6+Math.random()*1.4;d.s.position.set(x,y+.08,z);d.vx=Math.cos(a)*v;d.vz=Math.sin(a)*v;d.t=.55+Math.random()*.3;d.s.visible=true}}
// marcador del objetivo actual
const objTex=canvasTex(128,128,(g,w)=>{diamond(g,64,64,44,9,'#ffcf6a');diamond(g,64,64,16,8,'#ffcf6a')});
const objMark=new THREE.Sprite(new THREE.SpriteMaterial({map:objTex,transparent:true,depthTest:false,opacity:.8,blending:THREE.AdditiveBlending}));objMark.scale.set(.8,.8,1);objMark.visible=false;scene.add(objMark);

/* ================= ESTADO Y FÍSICA ================= */
const P={gy:0,x:2,y:0,z:0,hw:.3,h:1.5,vx:0,vy:0,vz:0,on:false,yaw:0,yawT:0,t:0,climb:null,coy:0,buf:0,inv:0,grab:null,push:0,step:0,ground:null};
const hounds=[];for(const k of kennels){k.hounds=[[1.2,-7],[3.2,-6.6],[2.2,-7.7],[.7,-6.1]].slice(0,HN).map(([dx,dz])=>{const h={k,sx:k.x0+dx,sz:dz*k.s};Object.assign(h,{x:h.sx,y:0,z:h.sz,hw:.42,h:.95,vx:0,vy:0,vz:0,on:true,state:'sleep',yaw:Math.PI/2,lunge:0,lcd:0,bk:0,barkT:0,ot:0,blocked:0,run:0,alert:0});h.yaw=k.s*Math.PI/2;return h});hounds.push(...k.hounds)}
hounds.forEach(h=>h.m=makeHound());

/* ---------- Murciélagos robot ---------- */
const mBat=M(0x3d3129,{roughness:.4,metalness:.75}),mBat2=M(0x5a4636,{roughness:.5,metalness:.6}),mWing=new THREE.MeshStandardMaterial({color:0x2a1812,roughness:.7,metalness:.3,side:THREE.DoubleSide,emissive:0x4a0a04,emissiveIntensity:.35,transparent:true,opacity:.93});
function wingGeo(inner){const s=new THREE.Shape();if(inner){s.moveTo(-.16,0);s.lineTo(.14,0);s.lineTo(.12,.4);s.lineTo(-.02,.36);s.lineTo(-.2,.3);s.closePath()}else{s.moveTo(.12,0);s.lineTo(.18,.08);s.lineTo(.06,.46);s.lineTo(-.06,.3);s.lineTo(-.14,.36);s.lineTo(-.2,.12);s.lineTo(-.02,0);s.closePath()}return new THREE.ShapeGeometry(s).rotateX(Math.PI/2)}
const wgIn=wingGeo(true),wgOut=wingGeo(false);
function makeBat(){const g=new THREE.Group(),b=new THREE.Group();g.add(b);
add(new THREE.ConeGeometry(.11,.36,5).rotateZ(Math.PI/2),mBat,.02,0,0,true,false,b);add(new THREE.ConeGeometry(.09,.3,5).rotateZ(-Math.PI/2),mBat,-.28,0,0,true,false,b);
add(new THREE.BoxGeometry(.12,.06,.1),E(0xff3020,2),.0,.08,0,false,false,b);
const hd=new THREE.Group();hd.position.set(.24,.03,0);b.add(hd);add(new THREE.BoxGeometry(.14,.12,.13),mBat2,0,0,0,true,false,hd);
add(new THREE.ConeGeometry(.04,.12,4).rotateZ(-Math.PI/2),mBat2,.1,-.02,0,true,false,hd);
for(const z of [-.04,.04]){const ear=add(new THREE.ConeGeometry(.03,.16,4),mBat,-.02,.12,z,true,false,hd);ear.rotation.x=z>0?-.25:.25;add(new THREE.SphereGeometry(.022,6,5),mBatEye,.07,.02,z*1.1,false,false,hd)}
for(const z of [-.04,.04])add(new THREE.BoxGeometry(.03,.14,.03),mBat,-.1,-.1,z,false,false,b);
const wings=[];for(const sd of [1,-1]){const root=new THREE.Group();root.position.set(-.02,.02,sd*.07);b.add(root);const inner=new THREE.Mesh(wgIn,mWing);inner.scale.z=sd;root.add(inner);
add(new THREE.BoxGeometry(.03,.02,.42),mBat2,.12,.005,sd*.2,false,false,root);
const tip=new THREE.Group();tip.position.set(0,0,sd*.38);root.add(tip);const outer=new THREE.Mesh(wgOut,mWing);outer.scale.z=sd;tip.add(outer);
add(new THREE.BoxGeometry(.025,.02,.46),mBat2,.1,.005,sd*.22,false,false,tip);add(new THREE.ConeGeometry(.015,.08,3).rotateX(sd*Math.PI/2),mBatEye,.06,0,sd*.47,false,false,tip);
wings.push({root,tip,sd})}
const hal=halo(0xff3020,.5,.0,hd,.08,.02,0);g.scale.setScalar(1.3);scene.add(g);return {g,b,hd,wings,hal,ph:rnd()*6}}
const mBatEye=E(0xff2a1a,5);
const roosts=roostDefs;
const bats=roosts.map(([x,z,trig])=>{const b={rx:x,ry:12.45,rz:z,trig,x,y:12.45,z,vx:0,vy:0,vz:0,state:'roost',t:0,cd:0,dur:0,ang:0,dir:rnd()<.5?1:-1,tg:null,yaw:0,flap:0};b.m=makeBat();return b});
const flashFx=(()=>{const m=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),new THREE.MeshBasicMaterial({color:0xffd27a,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.BackSide}));m.visible=false;scene.add(m);
const r=new THREE.Mesh(new THREE.RingGeometry(.9,1,48).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xffc860,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));r.visible=false;scene.add(r);return {m,r,t:0}})();
// fragmentos de memoria
// fragmentos: los coloca cada sala
const mShard=new THREE.MeshStandardMaterial({color:0x221505,emissive:0xffc24a,emissiveIntensity:2.6,metalness:.6,roughness:.3});
const shards=shardPos.map(([x,y,z])=>{const g=new THREE.Group();g.position.set(x,y,z);add(new THREE.OctahedronGeometry(.2,0),mShard,0,0,0,false,false,g).scale.set(.8,1.3,.8);halo(0xffc24a,1.3,.55,g);scene.add(g);return {g,x,y,z,got:false}});
let hpKey=-1,HP=3,regenT=0,hurtT=0,flashCd=0,shardN=0;
const K={f:0,b:0,l:0,r:0,j:0,a:0,jP:0,aP:0,cl:0,cr:0,gj:0,ga:0};
const joy={x:0,y:0},gjoy={x:0,y:0};let paused=false;
const cam={distT:8.5,distC:8.5,fx:2,fy:1.3,fz:0,fov:55,yaw:0,pitch:.34,dist:8.5,tx:2,ty:1.3,tz:0,manual:0};
let state='title',T=0,sus=0,caughtT=0,fade=1,cp=0,snap=null,deaths=0,runT=0,endT=0,shake=0,released=false,door=0,lock=null,flashT=0;

const WP=[[],[],[],[],[]];let wpi=0,STAT=null;
function world(ex){if(!STAT)STAT=cols.slice();const a=WP[wpi=(wpi+1)%WP.length];a.length=0;for(let i=0;i<STAT.length;i++)a.push(STAT[i]);for(const m of movers)a.push(m.box);
for(const g of gates){const b=g.box||(g.box={x0:0,y0:0,z0:-ZW,x1:0,y1:0,z1:ZW});b.x0=g.x;b.x1=g.x+.6;b.y0=g.open*5.4;b.y1=6+g.open*5.4;a.push(b)}
for(const c of crates)if(c!==ex){const b=c.box||(c.box={crate:c});b.x0=c.x-c.hw;b.x1=c.x+c.hw;b.y0=c.y;b.y1=c.y+c.h;b.z0=c.z-c.hw;b.z1=c.z+c.hw;a.push(b)}return a}
function moveE(e,ax,d,L){if(!d)return null;const hw=e.hw,h=e.h,ax0=e.x-hw,ax1=e.x+hw,ay0=e.y,ay1=e.y+h,az0=e.z-hw,az1=e.z+hw;e[ax]+=d;let hit=null;
for(let i=0;i<L.length;i++){const s=L[i];if(ax0<s.x1&&ax1>s.x0&&ay0<s.y1&&ay1>s.y0&&az0<s.z1&&az1>s.z0)continue;
if(!(e.x-hw<s.x1&&e.x+hw>s.x0&&e.y<s.y1&&e.y+h>s.y0&&e.z-hw<s.z1&&e.z+hw>s.z0))continue;hit=s;
if(ax==='x')e.x=d>0?s.x0-e.hw:s.x1+e.hw;else if(ax==='z')e.z=d>0?s.z0-e.hw:s.z1+e.hw;else e.y=d>0?s.y0-e.h:s.y1}return hit}
function freeAt(e,x,y,z,L){const hw=e.hw,x0=x-hw,x1=x+hw,y1=y+e.h,z0=z-hw,z1=z+hw;for(let i=0;i<L.length;i++){const s=L[i];if(x0<s.x1&&x1>s.x0&&y<s.y1&&y1>s.y0&&z0<s.z1&&z1>s.z0)return false}return true}

function saveSnap(){snap={cp,crates:crates.map(c=>[c.x,c.y,c.z]),levers:levers.map(l=>l.on)}}
function resetHounds(){const cx=cps[snap.cp].x;for(const k of kennels){if(cx<k.trig){k.released=false;k.door=0;k.hounds.forEach(h=>{h.state='sleep';h.x=h.sx;h.z=h.sz;h.y=0;h.vx=h.vz=h.vy=0;h.yaw=k.s*Math.PI/2;h.alert=0})}
else k.hounds.forEach((h,i)=>{h.state='chase';h.x=k.esc-3+i*.6;h.z=-6+i*4;h.y=0;h.vx=h.vz=h.vy=0;h.alert=0})}}
function respawn(){HP=3;regenT=0;flashCd=0;hurtT=0;bats.forEach(b=>{b.state='roost';b.cd=0;b.x=b.rx;b.y=b.ry;b.z=b.rz;b.vx=b.vy=b.vz=0});const c=cps[snap.cp];P.x=c.x;P.z=c.z;P.y=0;P.vx=P.vy=P.vz=0;P.climb=null;P.grab=null;P.inv=1.3;P.on=true;P.yaw=P.yawT=0;P.ground=null;
crates.forEach((c,i)=>{[c.x,c.y,c.z]=snap.crates[i];c.vy=0});levers.forEach((l,i)=>l.on=snap.levers[i]);sus=0;lock=null;drones.forEach(d=>{d.mode='patrol';d.m.laser.visible=false});reticle.visible=false;
resetHounds();updGates(0,true);const zz=zoneAt(P.x);cam.yaw=zz.yaw;cam.pitch=zz.pitch;cam.fx=cam.tx=P.x;cam.fz=cam.tz=P.z;cam.fy=cam.ty=P.y+1.3;P.gy=P.y;cam.manual=0;inF.held=false}
function restartAll(){shards.forEach(q=>{q.got=false;q.g.visible=true});shardN=0;crates=crate0.map(([x,y,z])=>({x,y,z,hw:CS/2,h:CS,vy:0,on:true}));syncCrateMeshes();levers.forEach(l=>l.on=false);cp=0;shrines.forEach(s=>s&&(s.on=0));saveSnap();deaths=0;runT=0;respawn();P.inv=0;fade=1;state='play';$('end').style.display='none';$('menu').style.display='none';$('camp').style.display='none';mapOpen=false;toastMsg('CAMPAÑA '+CAMP+' · '+CF.n.toUpperCase(),2.6)}

function updGates(dt,now){
for(const pl of plates){const onPlate=e=>Math.abs(e.x-pl.x)<pl.s/2+e.hw-.3&&Math.abs(e.z-pl.z)<pl.s/2+e.hw-.3&&Math.abs(e.y)<.05;pl.down=crates.some(onPlate)||(P.on&&onPlate(P))}
for(const g of gates){const tgt=g.kind==='plate'?(plates[g.ref].down?1:0):(levers[g.ref].on?1:0);if(now){g.open=tgt;continue}
let n=g.open+Math.sign(tgt-g.open)*Math.min(Math.abs(tgt-g.open),dt*(tgt>g.open?1.4:2.2));
if(n<g.open&&ov(gateBox({x:g.x,open:n}),boxOf(P)))n=g.open;g.open=n}}
function updMover(dt){for(const m of movers){const o=Math.sin(T*m.spd+m.ph)*m.amp,d=o-m.off;m.off=o;const b=m.box;
if(m.ax==='x'){b.x0=m.x+o-m.w/2;b.x1=m.x+o+m.w/2}else{b.z0=m.z+o-m.d/2;b.z1=m.z+o+m.d/2}
if(P.on&&P.ground===b&&!P.climb)moveE(P,m.ax,d,cols)}}

// El marco de entrada se congela mientras sostienes la dirección: si la cámara gira sola, tu personaje no cambia de rumbo.
const inF={yaw:0,held:false};
function inputVec(dt=0){let f=(K.f?1:0)-(K.b?1:0)-joy.y-gjoy.y,r=(K.r?1:0)-(K.l?1:0)+joy.x+gjoy.x;if(MIR)r=-r;let m=Math.hypot(f,r);if(m>1){f/=m;r/=m;m=1}
if(m>0&&m<1){const c=Math.pow(m,1.35)/m;f*=c;r*=c;m=Math.pow(m,1.35)}
if(m<.05){inF.held=false;inF.yaw=cam.yaw}else{if(!inF.held||cam.manual>1.3){inF.yaw=cam.yaw;inF.held=true}else inF.yaw=lerpA(inF.yaw,cam.yaw,Math.min(1,dt*1.2))}
const cy=Math.cos(inF.yaw),sy=Math.sin(inF.yaw);return {x:cy*f-sy*r,z:sy*f+cy*r,m}}

function updPlayer(dt){
let iv=inputVec(dt);
if(P.climb){const c=P.climb;c.t+=dt/c.d;const k=Math.min(1,c.t),ky=Math.min(1,k/.55),kx=Math.max(0,(k-.55)/.45);
P.y=c.y0+(c.y1-c.y0+.02)*(1-(1-ky)**2);P.x=c.x0+(c.x1-c.x0)*kx;P.z=c.z0+(c.z1-c.z0)*kx;if(k>=1){P.climb=null;P.on=true;P.vy=0;P.vx=P.vz=0}return}
let L=world(null);
if(K.aP&&P.on&&!P.grab){let best=null,bd=1.4;for(const c of crates){if(Math.abs(c.y-P.y)>.3)continue;const d=Math.max(Math.abs(c.x-P.x)-c.hw,Math.abs(c.z-P.z)-c.hw);if(d<bd&&d<.55){bd=d;best=c}}if(best){P.grab=best;P.gx=best.x-P.x;P.gz=best.z-P.z}}
if(!(K.a||K.ga)||!P.on)P.grab=null;
if(P.grab){if(Math.abs(P.gx)>Math.abs(P.gz))iv={x:iv.x,z:0,m:Math.abs(iv.x)};else iv={x:0,z:iv.z,m:Math.abs(iv.z)}}
const sp=P.grab?2.6:6.5;let acc=P.on?(iv.m>.05?18:24):6;if(P.on&&iv.m>.05&&(iv.x*P.vx+iv.z*P.vz)<0)acc=30;
P.vx+=(iv.x*sp-P.vx)*Math.min(1,dt*acc);P.vz+=(iv.z*sp-P.vz)*Math.min(1,dt*acc);
if(iv.m>.1&&!P.grab)P.yawT=Math.atan2(iv.z,iv.x);
if(P.grab)P.yawT=Math.atan2(P.grab.z-P.z,P.grab.x-P.x);
const dx=P.vx*dt,dz=P.vz*dt;P.push=0;
if(P.grab){const c=P.grab,LC=world(c);const ox=c.x,oz=c.z;moveE(c,'x',dx,LC);moveE(c,'z',dz,LC);const mx=c.x-ox,mz=c.z-oz;
const Lp=world(c);const px=P.x,pz=P.z;moveE(P,'x',mx,Lp);moveE(P,'z',mz,Lp);const rx=P.x-px,rz=P.z-pz;
if(Math.abs(rx-mx)>1e-4||Math.abs(rz-mz)>1e-4){c.x=ox+rx;c.z=oz+rz}
if(ov(boxOf(P),boxOf(c))){c.x=ox;c.z=oz;P.x=px;P.z=pz}
if(Math.abs(c.x-P.x-P.gx)>.6||Math.abs(c.z-P.z-P.gz)>.6)P.grab=null}
else{for(const [ax,d] of [['x',dx],['z',dz]]){const s=moveE(P,ax,d,L);if(!s)continue;
if(s.crate&&P.on&&Math.abs(s.crate.y-P.y)<.3){const c=s.crate;moveE(c,ax,d*.55,world(c));L=world(null);moveE(P,ax,d*.55,L);P.push=1;if(ax==='x')P.vx*=.9;else P.vz*=.9}
else if(P.on&&s.y1-P.y<=.42&&s.y1-P.y>0&&freeAt(P,P.x+(ax==='x'?Math.sign(d)*.05:0),s.y1,P.z+(ax==='z'?Math.sign(d)*.05:0),L)){P.y=s.y1;P[ax]+=d}
else{const inp=ax==='x'?iv.x:iv.z;if(inp*d>0&&Math.abs(inp)>.35)tryMantle(s,ax,Math.sign(d),L)}
if(P.climb)return}}
P.coy=P.on?.12:P.coy-dt;P.buf=K.jP?.14:P.buf-dt;
if(P.buf>0&&P.coy>0){P.vy=9.2;P.on=false;P.coy=0;P.buf=0;P.grab=null;sfx('jump')}
// Gravedad de plataformas: subida suave con salto sostenido, pausa breve en el punto alto y caída más rápida.
{const hold=K.j||K.gj;let g=P.vy>0?(hold?26:58):38;if(hold&&Math.abs(P.vy)<1.6)g=17;P.vy=Math.max(P.vy-g*dt,-24)}
const was=P.on;P.on=false;const s=moveE(P,'y',P.vy*dt,L);
if(s){if(P.vy<0){P.on=true;P.ground=s;P.gy=P.y;if(!was){dust(P.x,P.y,P.z,P.vy<-12?8:3);if(P.vy<-12){sfx('land');if(GP.active)rumble(90,.15,.5)}else sfx('step')}}P.vy=0}else if(!P.on)P.ground=null;
if(!P.on&&iv.m>.35){for(const [ax,sg] of [['x',Math.sign(iv.x)],['z',Math.sign(iv.z)]]){if(Math.abs(ax==='x'?iv.x:iv.z)<.35)continue;const pr=Object.assign({},P);pr[ax]+=sg*.08;const b=boxOf(pr);const w=L.find(q=>ov(b,q));if(w){tryMantle(w,ax,sg,L);if(P.climb)break}}}
const hs=Math.hypot(P.vx,P.vz);
if(P.on&&hs>.6){P.t+=dt*hs/6.5;const st=Math.floor(P.t*2.2);if(st!==P.step){P.step=st;sfx('step')}}else if(P.on)P.t=0;
if(P.y<-6)caught('fall')}
function tryMantle(s,ax,sg,L){if(s.crate&&P.on)return;const top=s.y1,dh=top-P.y;
const ok=P.on?(dh>.42&&dh<=1.1):(dh>.15&&dh<=1.35);if(!ok)return;
let nx=P.x,nz=P.z;if(ax==='x')nx=sg>0?s.x0+P.hw+.06:s.x1-P.hw-.06;else nz=sg>0?s.z0+P.hw+.06:s.z1-P.hw-.06;
if(ax==='x'&&(s.x1-s.x0)<P.hw*2+.12)nx=(s.x0+s.x1)/2;if(ax==='z'&&(s.z1-s.z0)<P.hw*2+.12)nz=(s.z0+s.z1)/2;
if(!freeAt(P,nx,top+.01,nz,L)||!freeAt(P,P.x,top+.01,P.z,L.filter(q=>q!==s)))return;
P.gy=top;P.climb={t:0,d:P.on?.3:.36,x0:P.x,y0:P.y,z0:P.z,x1:nx,y1:top,z1:nz};P.vx=P.vz=P.vy=0;P.buf=0;P.coy=0;P.grab=null;P.ground=s;sfx('climb')}
function updCrates(dt){for(const c of crates){c.vy=Math.max(c.vy-30*dt,-30);const L=world(c);if(!P.climb&&c.y>=P.y+P.h-.2)L.push(boxOf(P));const was=c.on;c.on=false;
const s=moveE(c,'y',c.vy*dt,L);if(s){if(c.vy<0){c.on=true;if(!was&&c.vy<-8){sfx('thud');shake=Math.max(shake,.25);buzz(20)}}c.vy=0}
if(c.y<-8){const i=crates.indexOf(c);[c.x,c.y,c.z]=crate0[i];c.vy=0}}}

function updHounds(dt){
for(const k of kennels){if(!k.released&&state==='play'&&P.x>k.trig){k.released=true;k.hounds.forEach((h,i)=>{h.state='wake';h.ot=-i*.2;h.alert=1.4});sfx('growl');toastMsg('¡CORRE!',1.6);buzz([40,30,40])}
if(k.released)k.door=Math.min(1,k.door+dt*2.5)}
const L=world(null);
for(const h of hounds){h.alert=Math.max(0,h.alert-dt);
if(h.state==='sleep')continue;
if(h.state==='wake'){h.ot+=dt;if(h.ot>.3){h.state='out';h.ot=0}continue}
if(h.state==='out'){const k=h.k;h.ot+=dt;h.z+=dt*6*k.s;h.yaw=k.s*Math.PI/2;h.run=1;if((h.z-k.zi)*k.s>1.2)h.state='chase';continue}
const dxp=P.x-h.x,dzp=P.z-h.z,dist=Math.hypot(dxp,dzp);
h.lunge=Math.max(0,h.lunge-dt);h.lcd-=dt;
const spd=h.lunge>0?HS*1.25:HS,want=dist>.5?1:0;
const tvx=dxp/(dist||1)*spd*want,tvz=dzp/(dist||1)*spd*want;
const acc=h.on?7:1.5;h.vx+=(tvx-h.vx)*Math.min(1,dt*acc);h.vz+=(tvz-h.vz)*Math.min(1,dt*acc);
let bl=0;for(const [ax,d] of [['x',h.vx*dt],['z',h.vz*dt]]){const s=moveE(h,ax,d,L);if(s){if(h.on&&s.y1-h.y<=1.25){h.vy=8.8;h.on=false}else{bl++;if(ax==='x')h.vx*=.2;else h.vz*=.2}}}
h.blocked=bl>0&&Math.hypot(h.vx,h.vz)<2;
if(Math.hypot(h.vx,h.vz)>.5)h.yaw=Math.atan2(h.vz,h.vx);
if(h.on&&dist<3.2&&Math.abs(P.y-h.y)<.6&&h.lcd<=0){h.vy=6.5;h.on=false;h.lunge=.4;h.lcd=1.1;sfx('bark');if(GP.active)rumble(160,.2,.7);h.barkT=.25;h.alert=.6}
h.vy=Math.max(h.vy-30*dt,-30);h.on=false;const sy=moveE(h,'y',h.vy*dt,L);if(sy){if(h.vy<0)h.on=true;h.vy=0}
if(h.y<-6){h.x=h.k.esc-3;h.z=0;h.y=0;h.vy=0}
h.run=Math.min(1,Math.hypot(h.vx,h.vz)/9.2);h.bk-=dt;h.barkT=Math.max(0,h.barkT-dt);
if(dist<22&&h.bk<=0){h.bk=(h.blocked?.5:.9)+Math.random()*.6;h.barkT=.2;sfx('bark')}
if(state==='play'&&P.inv<=0&&!P.climb&&dist<.95&&P.y-h.y<.9&&h.y-P.y<.9)caught('hound')}}

const losTo=(d,L)=>{tmpV.set(P.x-d.p.x,P.y+.9-d.p.y,P.z-d.p.z);const dist=tmpV.length();tmpV.divideScalar(dist);return rayHit({x:d.p.x,y:d.p.y,z:d.p.z},{x:tmpV.x,y:tmpV.y,z:tmpV.z},dist-.1,L,true)<0};
function updDrones(dt){const L=world(null);let lit=null;
for(const d of drones){d.on=Math.abs(d.bx-P.x)<34||d.mode!=='patrol';if(!d.on)continue;
if(d.mode==='patrol'){const t=T*d.sp+d.ph;d.p.set(d.bx+d.ax*Math.sin(t),7.4+Math.sin(T*1.7+d.ph)*.15,d.bz+d.az*Math.sin(t*.73+1.3));
const tx=d.p.x+Math.sin(T*.9+d.ph)*2.6,tz=d.p.z+Math.cos(T*1.15+d.ph)*2.6;d.dir.set(tx-d.p.x,-d.p.y,tz-d.p.z).normalize()}
else{d.dir.set(P.x-d.p.x,P.y+.8-d.p.y,P.z-d.p.z).normalize()}
d.len=Math.min(16,d.p.y/Math.max(.2,-d.dir.y));
d.lit=0;if(P.inv>0||state!=='play'||d.mode!=='patrol')continue;
for(const hh of [.3,.9,1.4]){tmpV.set(P.x-d.p.x,P.y+hh-d.p.y,P.z-d.p.z);const dist=tmpV.length();if(dist>16)continue;tmpV.divideScalar(dist);
if(tmpV.dot(d.dir)<Math.cos(BA))continue;
if(rayHit({x:d.p.x,y:d.p.y,z:d.p.z},{x:tmpV.x,y:tmpV.y,z:tmpV.z},dist-.1,L,true)<0){d.lit=1;lit=d;break}}}
if(state!=='play')return;
if(lock){const d=lock;d.mt+=dt;
if(d.mode==='lock'){if(!losTo(d,L)){d.mode='patrol';lock=null;sus=.55;reticle.visible=false;toastMsg('PERDIÓ EL OBJETIVO',1.2);return}if(d.mt>LOCKT){d.mode='fire';d.mt=0;sfx('laser');shake=.35;buzz(80)}}
else if(d.mode==='fire'&&d.mt>.28){caught('laser')}return}
if(lit&&GP.active&&Math.random()<dt*3)rumble(60,0,.25*sus+.1);sus=lit?Math.min(1,sus+dt*SUSR):Math.max(0,sus-dt*.9);
if(sus>=1&&lit){lock=lit;lit.mode='lock';lit.mt=0;sfx('lock');buzz([20,40,20])}}

function hurt(src){if(P.inv>0||state!=='play')return;HP--;regenT=0;P.inv=1.1;hurtT=.45;const k=Math.hypot(P.x-src.x,P.z-src.z)||1;P.vx=(P.x-src.x)/k*6;P.vz=(P.z-src.z)/k*6;if(P.on&&!P.climb){P.vy=4.5;P.on=false}P.grab=null;
shake=.4;sfx('hurt');buzz([40,30,70]);if(HP<=0){P.inv=0;caught('bat')}else toastMsg(HP===1?'¡ÚLTIMA LUZ!':'TE GOLPEARON',1)}
function tryFlash(){if(flashCd>0||state!=='play'||P.climb)return;flashCd=FCD;flashFx.t=.6;sfx('flash');buzz(30);let n=0;
for(const b of bats){if(b.state==='roost'||b.state==='retreat'||b.state==='stun')continue;const d=Math.hypot(b.x-P.x,b.y-(P.y+1),b.z-P.z);if(d<6){b.state='stun';b.t=0;const k=Math.hypot(b.x-P.x,b.z-P.z)||1;b.vx=(b.x-P.x)/k*4;b.vz=(b.z-P.z)/k*4;b.vy=2.5;n++}}
if(n)sfx('zap')}
const BGC=new Map();const batGround=(x,z)=>{const k=Math.round(x*2)*4096+Math.round(z*2);let v=BGC.get(k);if(v===undefined){const g=groundAt(x,z,11);v=g===null?-8:g;if(BGC.size>30000)BGC.clear();BGC.set(k,v)}return v};
function updBats(dt){for(const b of bats){b.t+=dt;b.cd=Math.max(0,b.cd-dt);const tx=P.x,ty=P.y+.85,tz=P.z,dh=Math.hypot(tx-b.x,tz-b.z);
const steer=(x,y,z,sp,k)=>{const dx=x-b.x,dy=y-b.y,dz=z-b.z,l=Math.hypot(dx,dy,dz)||1;b.vx+=(dx/l*sp-b.vx)*Math.min(1,dt*k);b.vy+=(dy/l*sp-b.vy)*Math.min(1,dt*k);b.vz+=(dz/l*sp-b.vz)*Math.min(1,dt*k)};
const active=b.state!=='roost'&&b.state!=='retreat'&&b.state!=='stun';
if(active&&(dh>24||state!=='play'))b.state='retreat';
switch(b.state){
case 'roost':b.x=b.rx;b.y=b.ry;b.z=b.rz;b.vx=b.vy=b.vz=0;if(state==='play'&&b.cd<=0&&P.x>b.trig&&Math.abs(P.x-b.rx)<10&&Math.abs(P.z-b.rz)<11){b.state='wake';b.t=0;sfx('screech')}break;
case 'wake':b.vy=-5;b.vx*=.9;b.vz*=.9;if(b.t>.45){b.state='circle';b.t=0;b.dur=1.1+Math.random()*1.3;b.ang=Math.atan2(b.z-tz,b.x-tx)}break;
case 'circle':b.ang+=dt*1.9*b.dir;steer(tx+Math.cos(b.ang)*4.4,ty+2.6+Math.sin(T*3+b.m.ph)*.5,tz+Math.sin(b.ang)*4.4,7.5,3);if(bats.some(o=>o!==b&&(o.state==='windup'||o.state==='dive')))b.t=Math.min(b.t,b.dur-.35);if(b.t>b.dur){b.state='windup';b.t=0;sfx('screech')}break;
case 'windup':b.vx*=.86;b.vy*=.86;b.vz*=.86;b.vy+=Math.sin(T*20)*.4;if(b.t>BWU){const lx=tx,ly=ty,lz=tz;const dx=lx-b.x,dy=ly-b.y,dz=lz-b.z,l=Math.hypot(dx,dy,dz)||1;b.vx=dx/l*BDV;b.vy=dy/l*BDV;b.vz=dz/l*BDV;b.state='dive';b.t=0;sfx('swoop')}break;
case 'dive':if(Math.hypot(tx-b.x,ty-b.y,tz-b.z)<.55&&P.inv<=0&&state==='play'){hurt(b);b.state='recover';b.t=0}else if(b.t>.95||b.y<batGround(b.x,b.z)+.35){b.state='recover';b.t=0}break;
case 'recover':b.vy+=dt*16;b.vx*=.97;b.vz*=.97;if(b.t>.7){b.state='circle';b.t=0;b.dur=.9+Math.random()*1.2;b.ang=Math.atan2(b.z-tz,b.x-tx)}break;
case 'stun':b.vy-=dt*18;b.vx*=.96;b.vz*=.96;{const g=batGround(b.x,b.z)+.12;if(b.y<=g&&g>-5){b.y=g;b.vy=0;b.vx=b.vz=0}}if(b.t>1.6){b.state='retreat';b.t=0}break;
case 'retreat':steer(b.rx,b.ry,b.rz,8,2.5);if(Math.hypot(b.rx-b.x,b.ry-b.y,b.rz-b.z)<.5){b.state='roost';b.cd=7}break}
if(b.state!=='roost'){b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;if(b.state!=='stun')b.y=Math.max(b.y,batGround(b.x,b.z)+.3);b.z=Math.max(-8,Math.min(8,b.z))}
if(b.state==='circle'||b.state==='dive'||b.state==='recover')b.flapT=(b.flapT||0)-dt}
const near=bats.find(b=>(b.state==='circle'||b.state==='recover'||b.state==='windup')&&Math.hypot(b.x-P.x,b.z-P.z)<9);if(near&&(near.flapT||0)<=0){sfx('flap');near.flapT=.16}}

function caught(why){if(state!=='play')return;state='caught';caughtT=0;deaths++;shake=why==='fall'?.15:.5;sfx(why==='laser'?'alarm':why==='hound'?'bark':'fall');P.vx=P.vz=0;buzz([70,40,90]);
if(why==='laser'){flashT=.5}
toastMsg(why==='laser'?'TE ELIMINARON':why==='hound'?'TE ALCANZARON':why==='bat'?'TE DERRIBARON':'CAÍSTE',1.2)}

/* ================= AUDIO: suspenso apocalíptico ================= */
// Todo se sintetiza en vivo: dron grave, viento, coro lejano, crujidos metálicos, truenos y una capa de tensión con latido.
let AC=null,master=null,revIn=null,amb=null,lastBark=0,nextCreak=0,nextBoom=0,nextBeat=0,tension=0;
function makeIR(sec,dec){const n=AC.sampleRate*sec|0,b=AC.createBuffer(2,n,AC.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,dec)}return b}
function noiseBuf(sec,brown){const n=AC.sampleRate*sec|0,b=AC.createBuffer(1,n,AC.sampleRate),d=b.getChannelData(0);let l=0;for(let i=0;i<n;i++){const w=Math.random()*2-1;if(brown){l=(l+.02*w)/1.02;d[i]=l*3.2}else d[i]=w}return b}
function out(node,wet=.3,pan=0){let n=node;if(pan&&AC.createStereoPanner){const p=AC.createStereoPanner();p.pan.value=pan;n.connect(p);n=p}n.connect(master);if(wet>0){const g=AC.createGain();g.gain.value=wet;n.connect(g);g.connect(revIn)}}
function lfo(freq,depth,target){const o=AC.createOscillator(),g=AC.createGain();o.frequency.value=freq;g.gain.value=depth;o.connect(g).connect(target);o.start();return o}
let WS=null;function shaper(){if(WS)return WS;const c=new Float32Array(1024);for(let i=0;i<1024;i++){const x=i/512-1;c[i]=Math.tanh(x*3)}WS=c;return c}
function audio(){if(AC)return;try{AC=new (window.AudioContext||window.webkitAudioContext)();
const comp=AC.createDynamicsCompressor();comp.threshold.value=-20;comp.ratio.value=4;comp.attack.value=.01;comp.release.value=.3;
master=AC.createGain();master.gain.value=.85;master.connect(comp).connect(AC.destination);AC.onstatechange=()=>{if(document.hidden&&AC.state==='running')sleepAC()};
const rev=AC.createConvolver();rev.buffer=makeIR(2.6,2.2);revIn=AC.createGain();const ro=AC.createGain();ro.gain.value=.6;revIn.connect(rev).connect(ro).connect(master);
amb={};
// dron grave: cuerdas desafinadas y sub-bajo, filtro que respira
const dF=AC.createBiquadFilter();dF.type='lowpass';dF.frequency.value=220;dF.Q.value=4;const dG=AC.createGain();dG.gain.value=.055;dF.connect(dG);out(dG,.45);
for(const [f,t] of [[55,'sawtooth'],[55.35,'sawtooth'],[82.2,'sawtooth'],[27.5,'sine'],[41.2,'triangle']]){const o=AC.createOscillator();o.type=t;o.frequency.value=f;const g=AC.createGain();g.gain.value=t==='sine'?1.3:.5;o.connect(g).connect(dF);o.start()}
lfo(.07,90,dF.frequency);amb.dF=dF;amb.dG=dG;
// viento con ráfagas
const wn=AC.createBufferSource();wn.buffer=noiseBuf(6,true);wn.loop=true;const wF=AC.createBiquadFilter();wF.type='bandpass';wF.frequency.value=500;wF.Q.value=.8;const wG=AC.createGain();wG.gain.value=.16;
wn.connect(wF).connect(wG);out(wG,.35);wn.start();lfo(.05,260,wF.frequency);lfo(.11,.07,wG.gain);
const hw=AC.createBufferSource();hw.buffer=noiseBuf(5,false);hw.loop=true;const hF=AC.createBiquadFilter();hF.type='bandpass';hF.frequency.value=1400;hF.Q.value=14;const hG=AC.createGain();hG.gain.value=.012;hw.connect(hF).connect(hG);out(hG,.6,-.3);hw.start();lfo(.09,500,hF.frequency);
// coro lejano en tono menor
const cG=AC.createGain();cG.gain.value=.0;const f1=AC.createBiquadFilter();f1.type='bandpass';f1.frequency.value=720;f1.Q.value=7;const f2=AC.createBiquadFilter();f2.type='bandpass';f2.frequency.value=1150;f2.Q.value=9;
f1.connect(cG);f2.connect(cG);out(cG,.9);for(const f of [110,130.8,164.8,220.4]){const o=AC.createOscillator();o.type='sawtooth';o.frequency.value=f;const v=lfo(4.8+Math.random(),f*.006,o.frequency);o.connect(f1);o.connect(f2);o.start()}amb.cG=cG;
// capa de tensión: segunda menor con trémolo
const tG=AC.createGain();tG.gain.value=0;const tr=AC.createGain();tr.gain.value=.6;lfo(7,.4,tr.gain);tr.connect(tG);out(tG,.7);
for(const f of [466.2,493.9,233.1]){const o=AC.createOscillator();o.type=f<300?'sawtooth':'sine';o.frequency.value=f;const g=AC.createGain();g.gain.value=f<300?.15:.5;o.connect(g).connect(tr);o.start()}amb.tG=tG;
nextCreak=AC.currentTime+4;nextBoom=AC.currentTime+9}catch(e){AC=null}}
function burst(len,type,freq,gain,{q=1,wet=.25,pan=0,f1=null,brown=false}={}){const t=AC.currentTime,s=AC.createBufferSource();s.buffer=noiseBuf(len,brown);const f=AC.createBiquadFilter();f.type=type;f.frequency.setValueAtTime(freq,t);if(f1)f.frequency.exponentialRampToValueAtTime(f1,t+len);f.Q.value=q;
const g=AC.createGain();g.gain.setValueAtTime(gain,t);g.gain.exponentialRampToValueAtTime(.0008,t+len);s.connect(f).connect(g);out(g,wet,pan);s.start(t);s.stop(t+len+.05)}
function osc(type,f0,f1,dur,vol,{wet=.25,pan=0,att=.005,dist=false,delay=0}={}){const t=AC.currentTime+delay,o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(Math.max(1,f1),t+dur);
g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+att);g.gain.exponentialRampToValueAtTime(.0008,t+dur);let n=o;if(dist){const w=AC.createWaveShaper();w.curve=shaper();o.connect(w);n=w}n.connect(g);out(g,wet,pan);o.start(t);o.stop(t+dur+.05)}
function sfx(k){if(!AC)return;try{const t=AC.currentTime,rp=()=>Math.random()*.8-.4;
switch(k){
case 'step':return burst(.08,'lowpass',700+Math.random()*500,.16,{wet:.18});
case 'land':burst(.14,'lowpass',500,.5,{wet:.25});return osc('sine',90,38,.2,.35,{wet:.2});
case 'climb':return burst(.12,'bandpass',900,.25,{q:2,wet:.2});
case 'jump':return burst(.16,'bandpass',1300,.12,{q:1.5,f1:500,wet:.15});
case 'thud':burst(.35,'lowpass',200,.9,{wet:.45});return osc('sine',70,30,.4,.5,{wet:.4});
case 'bark':{if(t-lastBark<.2)return;lastBark=t;burst(.14,'bandpass',950,1.2,{q:3,wet:.4});return osc('sawtooth',320,140,.16,.12,{wet:.4,dist:true})}
case 'growl':{for(let i=0;i<2;i++)osc('sawtooth',58+i*7,92+i*5,1.3,.12,{wet:.5,att:.25,dist:true,pan:i?.4:-.4});return}
case 'lock':{osc('sawtooth',220,1400,.75,.07,{wet:.5,att:.05});for(let i=0;i<5;i++)osc('square',1500,1500,.04,.04,{wet:.2,delay:i*.15});return}
case 'laser':{osc('sawtooth',2200,90,.5,.16,{wet:.4,dist:true});return burst(.45,'bandpass',2600,.6,{q:2,wet:.3})}
case 'alarm':case 'hit':{for(const f of [55,58.3,82.4,110.2])osc('sawtooth',f,f*.94,2.6,.09,{wet:.8,att:.02,dist:true});burst(1.8,'lowpass',260,.9,{wet:.7,brown:true});return}
case 'fall':{burst(1.1,'bandpass',1800,.35,{q:1,f1:200,wet:.5});return osc('sine',240,45,1.1,.12,{wet:.5})}
case 'click':{for(const [f,v] of [[440,.09],[1214,.04],[660,.05],[880,.03]])osc('sine',f,f*.998,3.2,v,{wet:.8,att:.004});return}
case 'cp':{for(const [f,v] of [[523.3,.06],[784,.04],[1444,.02]])osc('sine',f,f,2.4,v,{wet:.8});return}
case 'creak':{const f=80+Math.random()*80;osc('sawtooth',f,f*(.7+Math.random()*.6),1.6+Math.random(),.03,{wet:.85,att:.3,pan:rp()*2});return burst(1.2,'bandpass',400+Math.random()*600,.05,{q:12,wet:.9,pan:rp()*2})}
case 'boom':{burst(3.5,'lowpass',110,.7,{wet:.8,brown:true,pan:rp()});return osc('sine',48,26,3,.16,{wet:.7,att:.1})}
case 'screech':{const pn=rp();osc('sawtooth',2300,3600,.22,.05,{wet:.5,pan:pn,dist:true});osc('square',3100,2400,.18,.03,{wet:.5,pan:pn,delay:.05});return}
case 'swoop':return burst(.5,'bandpass',600,.35,{q:2,f1:2400,wet:.3});
case 'flap':return burst(.06,'bandpass',420+Math.random()*120,.12,{q:3,wet:.15});
case 'hurt':{burst(.25,'bandpass',1800,.6,{q:3,wet:.35});osc('sawtooth',180,70,.35,.12,{wet:.35,dist:true});return}
case 'flash':{burst(.6,'highpass',3000,.3,{wet:.7,f1:9000});for(const [f,v] of [[660,.05],[990,.04],[1320,.03],[1760,.02]])osc('sine',f*.9,f,1.4,v,{wet:.8,att:.02});return}
case 'zap':{osc('square',1200,300,.25,.05,{wet:.4});return burst(.3,'bandpass',2200,.4,{q:4,wet:.3})}
case 'shard':{[784,988,1175,1568].forEach((f,i)=>osc('sine',f,f,1.6,.05,{wet:.85,delay:i*.07}));return}
case 'beat':{osc('sine',62,34,.18,.32,{wet:.1});return osc('sine',58,32,.2,.24,{wet:.1,delay:.2})}
}}catch(e){}}
function audioTick(dt){if(!AC||!amb)return;const t=AC.currentTime;
let ch=0;if(state==='play')for(const h of hounds){if(h.state==='chase'&&!h.blocked){const d=Math.hypot(P.x-h.x,P.z-h.z);ch=Math.max(ch,1-d/16)}}
const target=state==='play'?Math.max(sus,lock?1:0,ch):state==='caught'?.6:0;tension+=(target-tension)*Math.min(1,dt*(target>tension?4:.8));
amb.tG.gain.setTargetAtTime(tension*.05,t,.15);amb.dF.frequency.setTargetAtTime(200+tension*700,t,.3);amb.dG.gain.setTargetAtTime(paused?.02:.055+tension*.03,t,.4);
amb.cG.gain.setTargetAtTime(paused?0:(1-tension)*(.012+.008*Math.sin(T*.11)),t,1.5);master.gain.setTargetAtTime(paused?.35:.85,t,.2);
if(state==='play'&&tension>.18&&t>nextBeat){sfx('beat');nextBeat=t+(1.15-tension*.7)}
if(t>nextCreak){sfx('creak');nextCreak=t+5+Math.random()*9}
if(t>nextBoom){sfx('boom');nextBoom=t+13+Math.random()*16}}
function sleepAC(){if(!AC)return;try{master.gain.cancelScheduledValues(0);master.gain.setValueAtTime(0,AC.currentTime)}catch(e){}if(AC.state!=='closed')AC.suspend().catch(()=>{})}
function wakeAC(){if(!AC||document.hidden)return;AC.resume().then(()=>{if(document.hidden)return sleepAC();try{master.gain.cancelScheduledValues(0);master.gain.setTargetAtTime(.85,AC.currentTime,.15)}catch(e){}}).catch(()=>{})}
document.addEventListener('visibilitychange',()=>{if(document.hidden)sleepAC();else wakeAC()});
addEventListener('pagehide',sleepAC);addEventListener('freeze',sleepAC);
addEventListener('pointerdown',()=>{if(AC&&AC.state!=='running')wakeAC()},{passive:true});

/* ================= TAMAÑO Y CALIDAD ================= */
function fit(){const r=area.getBoundingClientRect();if(!r.width||!r.height)return;
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,[.8,1,1.5][QL]));renderer.setSize(r.width,r.height,false);composer.setPixelRatio(renderer.getPixelRatio());composer.setSize(r.width,r.height);bloom.resolution.set(r.width/2,r.height/2);
camera.aspect=r.width/r.height;camera.fov=camera.aspect<1?70:55;camera.updateProjectionMatrix();if(haloPts)haloPts.material.uniforms.uScale.value=r.height*renderer.getPixelRatio()/(2*Math.tan(camera.fov*Math.PI/360))}
const ro=new ResizeObserver(fit);ro.observe(area);fit();
// Cambiar de calidad no recompila sombreadores: solo resolución, brillo y tamaño de sombra.
const QN=['Calidad baja','Calidad media','Calidad alta'];
function setQ(q){QL=Math.max(0,Math.min(2,q));HQ=QL>0;try{localStorage.setItem('ceniza-q',QL)}catch(e){}$('q').textContent=QN[QL];bloom.enabled=QL>=1;
const ms=[512,1024,2048][QL];sunL.shadow.mapSize.set(ms,ms);if(sunL.shadow.map){sunL.shadow.map.dispose();sunL.shadow.map=null}ash.geometry.setDrawRange(0,QL===0?350:ashN);fit()}

/* ================= MANDO DE PLAYSTATION ================= */
// Mapeo estándar: 0 ✕, 1 ○, 2 □, 3 △, 4 L1, 5 R1, 6 L2, 7 R2, 8 Share/Create, 9 Options, 12-15 cruceta; ejes 0-1 stick izq., 2-3 stick der.
const padName=id=>/dualsense|0ce6|0df2/i.test(id)?'DualSense':/054c|wireless controller|dualshock/i.test(id)?'DualShock 4':'Mando';
function setPadUI(on){GP.active=on;document.body.classList.toggle('pad',on);hintTxt='';$('padline').textContent=GP.idx!=null?`${GP.name} conectado: pulsa ✕ para jugar`:''}
// Algunos teléfonos exponen el lector de huella u otros sensores como "mandos": se ignoran.
/* calibración del mando: algunos PS reportan R2/L2 en reposo cerca de .5 con ruido; se guarda el reposo de cada botón y eje al conectar */
const PADC={id:null,base:[],held:[],abase:[]};
function padCal(gp){const id=gp.index+'|'+gp.id;if(PADC.id!==id){PADC.id=id;PADC.base=gp.buttons.map(b=>{const v=b?(typeof b==='object'?b.value:b):0;return v>.6?0:v});PADC.held=gp.buttons.map(()=>false);PADC.abase=Array.from(gp.axes,a=>Math.abs(a||0)>.3?a:0)}}
function padBtns(gp){padCal(gp);return gp.buttons.map((b,i)=>{const v=b?(typeof b==='object'?b.value:b):0;if(v<PADC.base[i])PADC.base[i]=v;const bs=PADC.base[i]||0,nv=bs>=.99?0:Math.max(0,(v-bs)/(1-bs));let h=PADC.held[i]?nv>.3:nv>.6;if(!h&&v===0&&b&&b.pressed)h=true;PADC.held[i]=h;return h})}
const padAxis=(gp,i)=>{padCal(gp);const v=(gp.axes[i]||0)-(PADC.abase[i]||0);return Math.max(-1,Math.min(1,v))};
const realPad=p=>!!p&&p.connected&&!/uinput|fpc|goodix|fingerprint|gpio|sensor|touch|keys|virtual/i.test(p.id)&&p.buttons.length>=12&&p.axes.length>=2&&(p.mapping==='standard'||/054c|dualshock|dualsense|wireless controller|xbox|gamepad|controller/i.test(p.id));
addEventListener('gamepadconnected',e=>{if(!realPad(e.gamepad))return;GP.idx=e.gamepad.index;GP.name=padName(e.gamepad.id);GP.prev=padBtns(e.gamepad);toastMsg(GP.name.toUpperCase()+' DETECTADO',2);$('padline').textContent=`${GP.name} detectado: pulsa ✕ para jugar`});
addEventListener('gamepaddisconnected',e=>{if(e.gamepad.index!==GP.idx)return;const was=GP.active;GP.idx=null;gjoy.x=gjoy.y=0;K.gj=K.ga=0;setPadUI(false);if(was){toastMsg('MANDO DESCONECTADO',2);if(state==='play'&&!paused)setPause(true)}});
function setPause(on){if(on&&state!=='play')return;paused=on;$('pause').style.display=on?'grid':'none';if(on){gjoy.x=gjoy.y=0;for(const k in K)K[k]=0}}
function pollPad(dt){if(!navigator.getGamepads)return;const pads=navigator.getGamepads();let gp=curPad();
if(!gp){for(const p of pads)if(realPad(p)){gp=p;GP.idx=p.index;GP.name=padName(p.id);GP.prev=padBtns(p);break}}if(!gp)return;
const HB=padBtns(gp),B=i=>!!HB[i],edge=i=>B(i)&&!GP.prev[i];
const dz=v=>Math.abs(v||0)<.16?0:((v-Math.sign(v)*.16)/.84);
let lx=dz(padAxis(gp,0)),ly=dz(padAxis(gp,1));if(B(14))lx=-1;if(B(15))lx=1;if(B(12))ly=-1;if(B(13))ly=1;
const rx=dz(padAxis(gp,2)),ry=dz(padAxis(gp,3));
if(!GP.active){const pressedNew=HB.some((h,i)=>h&&!GP.prev[i]);if(Math.hypot(lx,ly)>.5||Math.hypot(rx,ry)>.5||pressedNew)setPadUI(true);else{GP.prev=HB;return}}
if(mapOpen){if(edge(14))mapMove(-1);if(edge(15))mapMove(1);if(edge(12))mapMove(-4);if(edge(13))mapMove(4);{const sx=dz(padAxis(gp,0)),sy=dz(padAxis(gp,1)),dr=Math.abs(sx)>.6?(sx>0?1:-1):Math.abs(sy)>.6?(sy>0?4:-4):0;if(dr&&!GP.stk)mapMove(dr);GP.stk=dr}if(edge(0))mapPlay();if(edge(1))closeMap()}
else if(state==='title'&&!$('go').hidden){if(edge(0)||edge(9))start()}
else if(state==='end'){if($('end').style.display==='grid'){if(edge(0))endPrimary();else if(edge(3)&&CAMP<8)restartAll();else if(edge(1))openMap()}}
else if(paused){if(edge(9)||edge(0)||edge(1))setPause(false)}
else if(state==='play'){
if(edge(9))setPause(true);else{
gjoy.x=lx;gjoy.y=ly;
const cs=(B(4)?-1.6:0)+(B(5)?1.6:0);
if(rx||ry||cs){const cx=Math.sign(rx)*Math.pow(Math.abs(rx),1.6);cam.yaw+=(cx*3+cs)*dt*MS;cam.pitch=Math.max(.06,Math.min(1.1,cam.pitch+ry*1.7*dt));cam.manual=2.5}
if(edge(0))K.jP=1;K.gj=B(0)?1:0;
const act=B(2)||B(1);if(act&&!GP.actPrev)K.aP=1;K.ga=act?1:0;GP.actPrev=act;
if(edge(3)){cam.yaw=P.yaw;cam.pitch=.4;cam.manual=2.5}
if(edge(8)){respawn();fade=.6;toastMsg('PUNTO DE CONTROL',1.2)}}}
else{gjoy.x=gjoy.y=0;K.gj=K.ga=0}
GP.prev=HB}
const padText=t=>t.replace('Muévete con el joystick o WASD. Arrastra para girar la cámara','Mueve con el stick izquierdo y gira la cámara con el derecho. ✕ salta, □ es acción').replace(/ACCIÓN/g,'□');

/* ================= BUCLE ================= */
let hintTxt='',toastT=0;
function toastMsg(t,s){$('toast').textContent=t;toastT=s}
function update(dt){T+=dt;updMover(dt);
if(state==='play'){runT+=dt;P.inv=Math.max(0,P.inv-dt);for(let i=0;i<2;i++){updPlayer(dt/2);updCrates(dt/2)}
if(P.on&&Math.hypot(P.vx,P.vz)>5.5&&Math.random()<dt*7)dust(P.x,P.y,P.z,1);
const lvNear=K.aP&&P.on?levers.find(l=>!l.on&&Math.hypot(P.x-l.x,P.z-l.z)<1.8):null;if(lvNear){lvNear.on=true;sfx('click');buzz(25);toastMsg('SANTUARIO ACTIVADO',2)}
else if(K.aP&&!P.grab&&!crates.some(c=>Math.abs(c.y-P.y)<.3&&Math.max(Math.abs(c.x-P.x)-c.hw,Math.abs(c.z-P.z)-c.hw)<.55))tryFlash();
updGates(dt);for(let i=cp+1;i<cps.length;i++)if(P.x>cps[i].x+.5){cp=i;saveSnap();if(shrines[i])shrines[i].on=.001;toastMsg('PUNTO DE CONTROL',1.6);sfx('cp')}
if(P.x>EXIT){state='end';endT=0}}
if(state==='caught'){caughtT+=dt;updCrates(dt);if(caughtT>1.3){respawn();state='play';fade=1}}
if(state==='end'){endT+=dt;if(endT>(chest?3.4:1.4)&&$('end').style.display!=='grid')showEnd()}
if(state!=='title'){updHounds(dt);updBats(dt)}updDrones(dt);
flashCd=Math.max(0,flashCd-dt);hurtT=Math.max(0,hurtT-dt);
if(state==='play'){if(HP<3){regenT+=dt;if(regenT>REGEN){HP++;regenT=2;sfx('cp')}}
for(const q of shards){if(q.got)continue;if(Math.hypot(q.x-P.x,q.y-(P.y+.8),q.z-P.z)<1.15){q.got=true;q.g.visible=false;shardN++;sfx('shard');buzz(20);toastMsg(`FRAGMENTO DE MEMORIA ${shardN}/${shards.length}`,1.6)}}}
if(K.cl)cam.yaw-=dt*1.8*MS,cam.manual=1.5;if(K.cr)cam.yaw+=dt*1.8*MS,cam.manual=1.5;
cam.manual=Math.max(0,cam.manual-dt);
if(state==='play'&&cam.manual<=0)camDirector(dt);
shake=Math.max(0,shake-dt*1.5);fade=Math.max(0,fade-dt*1.5);toastT-=dt;flashT=Math.max(0,flashT-dt);
audioTick(dt);
K.jP=K.aP=0}

const SC=new Map();function css(id,prop,v){const k=id+prop;if(SC.get(k)===v)return;SC.set(k,v);$(id).style[prop]=v}
const lerpA=(a,b,k)=>{let d=b-a;d=Math.atan2(Math.sin(d),Math.cos(d));return a+d*k};
// Director de cámara: cada zona tiene un encuadre que muestra tu objetivo y el peligro. Si mueves la cámara, respeta tu ángulo unos segundos.
let MARK=true;try{MARK=localStorage.getItem('ceniza-mark')!=='0'}catch(e){}
let CAMG=true;try{CAMG=localStorage.getItem('ceniza-camg')!=='0'}catch(e){}
const zoneDef={x0:-1e9,x1:1e9,yaw:0,pitch:.4,dist:9,poi:null,b:0};
function nearDrone(){let best=null,bd=1e9;for(const d of drones){if(!d.on)continue;const q=Math.hypot(d.p.x-P.x,d.p.z-P.z);if(q<bd){bd=q;best=d}}return best?{x:best.p.x+best.dir.x*best.len,y:0,z:best.p.z+best.dir.z*best.len}:null}
// la cámara choca con suelos, muros grandes y compuertas; los bloques bajos no la empujan
let camCols=null;
const zoneAt=x=>zones.find(z=>x>=z.x0&&x<z.x1)||zoneDef;
function camDirector(dt){if(!camCols)camCols=cols.filter(b=>b.y1-b.y0>=3||b.y1<=0);const z=zoneAt(P.x);const k=Math.min(1,dt*(CAMG?1.1:.6));
if(CAMG){cam.yaw=lerpA(cam.yaw,z.yaw,k);cam.pitch+=(z.pitch-cam.pitch)*k;cam.distT=z.dist}
else{const hs=Math.hypot(P.vx,P.vz);if(hs>2&&!P.grab){const ty=Math.atan2(P.vz,P.vx);let d=ty-cam.yaw;d=Math.atan2(Math.sin(d),Math.cos(d));if(Math.abs(d)<1.8)cam.yaw+=d*Math.min(1,dt*.5)}cam.distT=8.5}}
const objective=()=>{const o=objs.find(q=>P.x>=q.x0&&P.x<q.x1);if(o)return o.f();const c=cps.find(q=>q.x>P.x+2);return c?{x:c.x,y:.8,z:c.z}:{x:EXIT,y:1,z:0}};
function sync(dt){
// foco: jugador + anticipación del movimiento + sesgo hacia el objetivo de la zona; en el aire no sigue cada salto
let fx,fy,fz;if(state==='title'){fx=2+Math.sin(T*.25)*.8;fy=1.3;fz=0;cam.yaw=-.5+Math.sin(T*.15)*.3}
else{const baseY=P.on||P.y<P.gy?P.y:P.gy+(P.y-P.gy)*.35;fx=P.x+P.vx*.32;fz=P.z+P.vz*.32;fy=baseY+1.3;
const z=zoneAt(P.x),pt=CAMG&&cam.manual<=0&&state==='play'&&z.poi?z.poi():null;if(pt){const b=z.b;fx+=(pt.x-fx)*b;fz+=(pt.z-fz)*b;fy+=(Math.min(pt.y+1,fy+2)-fy)*b*.5}}
if(state==='end'&&chest){fx=EXB+8.3;fy=1.5;fz=0;cam.yaw=lerpA(cam.yaw,-.55,Math.min(1,dt*.7));cam.pitch+=(.32-cam.pitch)*Math.min(1,dt*.7)}
const kk=Math.min(1,dt*(state==='caught'?1.2:5));cam.fx+=(fx-cam.fx)*kk;cam.fz+=(fz-cam.fz)*kk;cam.fy+=(fy-cam.fy)*Math.min(1,dt*3.5);
cam.tx=cam.fx;cam.ty=cam.fy;cam.tz=cam.fz;
if(cam.manual>0||state!=='play')cam.distT=cam.dist;
const cp_=Math.cos(cam.pitch),dir={x:-Math.cos(cam.yaw)*cp_,y:Math.sin(cam.pitch),z:-Math.sin(cam.yaw)*cp_};
const o={x:cam.fx,y:cam.fy,z:cam.fz};let want=cam.distT;if(!camCols)camCols=cols.filter(b=>b.y1-b.y0>=3||b.y1<=0);const CL=camCols.concat(gates.map(gateBox));const h=rayHit(o,dir,want,CL);if(h>=0)want=Math.max(1.4,h-.4);
cam.distC+=(want-cam.distC)*Math.min(1,dt*(want<cam.distC?18:2.2));const dist=cam.distC;
const sx=(Math.random()-.5)*shake,sy=(Math.random()-.5)*shake;
camera.position.set(o.x+dir.x*dist+sx,o.y+dir.y*dist+sy,o.z+dir.z*dist);camera.lookAt(o.x,o.y+.15,o.z);
if(MIR){camera.position.z=-camera.position.z;camera.lookAt(o.x,o.y+.15,-o.z)}
{const base=camera.aspect<1?70:55,hsp=Math.hypot(P.vx,P.vz);const tf=base+Math.min(1,hsp/6.5)*3+tension*5;cam.fov+=(tf-cam.fov)*Math.min(1,dt*2.5);if(Math.abs(camera.fov-cam.fov)>.05){camera.fov=cam.fov;camera.updateProjectionMatrix();if(haloPts)haloPts.material.uniforms.uScale.value=renderer.domElement.height/(2*Math.tan(camera.fov*Math.PI/360))}}
// bloques que tapan al personaje se vuelven semitransparentes
{const ox=camera.position.x,oy=camera.position.y,oz=camera.position.z*MS,tx=P.x-ox,ty=P.y+.9-oy,tz=P.z-oz,L=Math.hypot(tx,ty,tz)||1,d={x:tx/L,y:ty/L,z:tz/L};
for(const b of covers){const hit=state!=='title'&&rayHit({x:ox,y:oy,z:oz},d,L-.3,[b])>=0;b.op+=((hit?.22:1)-b.op)*Math.min(1,dt*10);b.mesh.material.opacity=b.op;b.mesh.material.depthWrite=b.op>.95;b.cap.material.opacity=b.op;b.cap.material.depthWrite=b.op>.95}}
// polvo y marcador
for(const d of dusts){if(!d.s.visible)continue;d.t-=dt;if(d.t<=0){d.s.visible=false;continue}d.s.position.x+=d.vx*dt;d.s.position.z+=d.vz*dt;d.s.position.y+=dt*.35;d.vx*=.94;d.vz*=.94;d.s.material.opacity=Math.min(.35,d.t*.6);const sc=.5+(.85-d.t)*1.4;d.s.scale.set(sc,sc,1)}
{const ob=state==='play'&&MARK?objective():null;objMark.visible=!!ob&&Math.hypot(ob.x-P.x,ob.z-P.z)>3.5;if(objMark.visible){objMark.position.set(ob.x,ob.y+Math.sin(T*3)*.15,ob.z);objMark.material.rotation=Math.sin(T*1.5)*.2;objMark.material.opacity=.55+.25*Math.sin(T*4)}}
css('vig','opacity',(.55+tension*.45).toFixed(2));css('vigr','opacity',(tension*.7).toFixed(2));
sunL.position.set(cam.tx+18,34,cam.tz+14);sunL.target.position.set(cam.tx,0,cam.tz);skyDome.position.set(cam.tx,0,cam.tz);
// guardián
const hs=Math.hypot(P.vx,P.vz),run=P.on&&hs>.6,ph=P.t*Math.PI*2.2;
player.position.set(P.x,P.y,P.z);P.yaw=lerpA(P.yaw,P.yawT,Math.min(1,dt*12));player.rotation.y=-P.yaw;
player.visible=!(P.inv>0&&Math.sin(T*30)>0&&state==='play')&&!(state==='end'&&endT>.6&&!chest);
let la=0,lb=0;if(P.climb){la=-.9;lb=.3}else if(!P.on){la=.7;lb=-.5}else if(run){la=Math.sin(ph)*.9*Math.min(1,hs/5);lb=-la}
legs[0].rotation.z+=(la-legs[0].rotation.z)*Math.min(1,dt*20);legs[1].rotation.z+=(lb-legs[1].rotation.z)*Math.min(1,dt*20);
pb.position.y=run?Math.abs(Math.sin(ph))*.05:Math.sin(T*2)*.01;pb.rotation.z=run?-.1*Math.min(1,hs/5):(P.grab||P.push)?-.2:0;
head.rotation.z=run?.06:Math.sin(T*1.3)*.03;
arm.rotation.z=P.climb?2.6:(P.grab||P.push)?1.3:-.25+Math.sin(T*3)*.08-hs/40;lantern.rotation.z=-arm.rotation.z*.9;
const wind=1+hs/3+(P.on?0:1.5);ribbons.forEach((segs,i)=>segs.forEach((g,k)=>{g.rotation.z=(k?.18:-.35-hs*.03)+Math.sin(T*7*wind*.5+k*1.1+i)*(.12+.05*k)*Math.min(2,wind);g.rotation.y=Math.sin(T*4+k+i*2)*.15*(i?1:-1)}));
lampL.intensity=8+Math.sin(T*13)*.6+Math.sin(T*7.3)*.5;eyeMat.emissiveIntensity=(Math.sin(T*.7)>.985?.5:7);
{const r=rayHit({x:P.x,y:P.y+.1,z:P.z},{x:0,y:-1,z:0},20,world(null));blob.visible=r>=0;if(r>=0){blob.position.set(P.x,P.y+.1-r+.02,P.z);const s=Math.max(.3,1-r*.12);blob.scale.set(s,s,s)}}
crates.forEach((c,i)=>crateMeshes[i]&&crateMeshes[i].position.set(c.x,c.y+CS/2,c.z));
for(const m of movers){if(m.ax==='x')m.mesh.position.x=m.x+m.off;else m.mesh.position.z=m.z+m.off}
gates.forEach(g=>{g.mesh.position.y=3+g.open*5.4;g.lamp.material.emissive.setHex(g.open>.5?0xffb84a:0xc0412f)});
for(const pl of plates){pl.mesh.material.emissiveIntensity=pl.down?2.5:0;pl.mesh.position.y=pl.down?.02:.06}
for(const lv of levers){const sh=lv.shrine;sh.face.material.emissive.setHex(lv.on?0xffb84a:0xff5030);sh.face.material.emissiveIntensity=lv.on?3:1+.6*Math.sin(T*5);sh.h.material.color.setHex(lv.on?0xffb84a:0xff5030);sh.h.material.opacity=lv.on?.8:.35}
for(const s of shrines)if(s){if(s.on>0)s.on=Math.min(1,s.on+dt*1.5);s.face.material.emissiveIntensity=.25+s.on*3.2;s.h.material.opacity=s.on*.8}
for(const k of kennels)k.doorMesh.position.y=k.door*2.2;
if(chest){const c=chest;if(state==='end'){const k=Math.min(1,Math.max(0,(endT-.45)/.9));c.lid.rotation.z=-1.95*(1-(1-k)**3);c.glow.material.opacity=k*.95;c.glow.scale.setScalar(4+k*3+Math.sin(T*6)*.3);
if(endT>.85&&!c.burst){c.burst=true;sfx('shard');buzz([30,40,60]);shake=.3;c.c.forEach((q,i)=>{q.x=c.X+(Math.random()-.5)*.8;q.y=1.35;q.z=(Math.random()-.5)*.6;q.vx=-(.6+Math.random()*3.2);q.vy=5+Math.random()*5;q.vz=(Math.random()-.5)*5;q.r=Math.random()*6;q.w=(Math.random()-.5)*24;q.t=-i*.012})}
if(c.burst){const m=new THREE.Matrix4(),qq=new THREE.Quaternion(),e=new THREE.Euler(),one=new THREE.Vector3(1,1,1),pp=new THREE.Vector3();let snd=0;
c.c.forEach((q,i)=>{q.t+=dt;if(q.t<0){c.coins.setMatrixAt(i,m.makeScale(0,0,0));return}q.vy-=14*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;q.r+=q.w*dt;const fl=Math.abs(q.x-c.X)<1.4&&Math.abs(q.z)<1.15?.45:.03;
if(q.y<fl){q.y=fl;if(q.vy<-1.5){q.vy*=-.32;if(snd++<1&&Math.random()<.25)sfx('step')}else q.vy=0;q.vx*=.7;q.vz*=.7;q.w*=.8}
e.set(q.r,q.r*.6,q.vy>0?q.r:Math.PI/2*(q.y<=fl+.001?1:0));qq.setFromEuler(e);c.coins.setMatrixAt(i,m.compose(pp.set(q.x,q.y,q.z),qq,one))});c.coins.instanceMatrix.needsUpdate=true}}
else c.lid.rotation.z=Math.max(-.05,Math.sin(T*3.1)*.03-.01)}
banners.forEach(b=>{b.b.rotation.x=Math.sin(T*1.3+b.ph)*.06;b.piv.rotation.z=Math.sin(T*.9+b.ph)*.03});
// perros
for(const h of hounds){const m=h.m;m.g.position.set(h.x,h.y,h.z);m.g.rotation.y=-h.yaw;m.al.visible=h.alert>0&&Math.sin(T*16)>-.6;
if(h.state==='sleep'||h.state==='wake'){const w=h.state==='wake';m.b.position.y=w?-.08:-.36+Math.sin(T*1.6+m.ph)*.015;m.lg.forEach(q=>{q.L.rotation.z=w?0:(q.f?1.2:-1.2);q.kn.rotation.z=w?0:(q.f?-1.6:1.6)});m.hd.rotation.z=w?.25:-.3;m.jaw.rotation.z=w?-.45:0;m.tail.rotation.z=-.1;continue}
const r=h.state==='out'?1:Math.min(1,h.run+(h.on?0:.5));m.ph+=dt*(4+r*14);
m.b.position.y=h.on?Math.abs(Math.sin(m.ph))*.07*r:.05;m.b.rotation.z=h.on?Math.sin(m.ph)*.08*r:h.vy/40;
m.lg.forEach((q,i)=>{const off=i%2?.4:0,a=m.ph+(q.f?0:Math.PI)+off;if(h.on){q.L.rotation.z=Math.sin(a)*.75*r;q.kn.rotation.z=(q.f?-1:1)*Math.max(0,Math.cos(a))*.7*r}else{q.L.rotation.z=q.f?-1:1;q.kn.rotation.z=q.f?-.5:.5}});
m.hd.rotation.z=h.blocked?.3+Math.sin(T*8)*.05:.05;m.jaw.rotation.z=-(h.barkT>0||h.lunge>0?.6:.1);m.tail.rotation.z=.4+Math.sin(T*12)*.25;m.t2.rotation.z=Math.sin(T*12+1)*.3}
// murciélagos
for(const b of bats){const m=b.m;m.g.position.set(b.x,b.y,b.z);const fly=b.state!=='roost'&&b.state!=='stun';
if(fly&&Math.hypot(b.vx,b.vz)>.4)b.yaw=lerpA(b.yaw,Math.atan2(b.vz,b.vx),Math.min(1,dt*8));if(b.state==='windup')b.yaw=lerpA(b.yaw,Math.atan2(P.z-b.z,P.x-b.x),Math.min(1,dt*12));
m.g.rotation.set(0,-b.yaw,0);m.b.rotation.z=b.state==='roost'?Math.PI+Math.sin(T*1.2+m.ph)*.05:b.state==='stun'?(b.y>batGround(b.x,b.z)+.2?T*14:Math.PI*.5):b.state==='dive'?-.45:Math.max(-.4,Math.min(.4,b.vy*.06));
m.b.position.y=b.state==='roost'?-.12:0;
const sp=b.state==='dive'?0:b.state==='windup'?24:b.state==='roost'?0:16;b.flap+=dt*sp;
for(const w of m.wings){if(b.state==='roost'){w.root.rotation.x=w.sd*1.35;w.tip.rotation.x=w.sd*1.9}else if(b.state==='dive'){w.root.rotation.x=w.sd*.55;w.tip.rotation.x=w.sd*.5}else if(b.state==='stun'){w.root.rotation.x=w.sd*(.3+Math.sin(T*30)*.3);w.tip.rotation.x=w.sd*.9}else{const a=Math.sin(b.flap);w.root.rotation.x=-w.sd*a*.85;w.tip.rotation.x=-w.sd*Math.sin(b.flap-.6)*.6}}
const hot=b.state==='windup'||b.state==='dive';mBatEye.emissiveIntensity=5;m.hal.material.opacity=hot?.9:b.state==='roost'?0:.25;m.hal.scale.setScalar(hot?1.1:.5)}
if(flashFx.t>0){const k=1-flashFx.t/.6;flashFx.m.visible=flashFx.r.visible=true;flashFx.m.position.set(P.x,P.y+1,P.z);flashFx.m.scale.setScalar(.5+k*5.5);flashFx.m.material.opacity=(1-k)*.35;flashFx.r.position.set(P.x,P.y+.05,P.z);flashFx.r.scale.setScalar(.5+k*6);flashFx.r.material.opacity=(1-k)*.8;flashFx.t-=dt;lampL.intensity=8+(1-k)*60}else flashFx.m.visible=flashFx.r.visible=false;
for(const q of shards)if(!q.got){q.g.rotation.y=T*1.6;q.g.position.y=q.y+Math.sin(T*2.2+q.x)*.12}
{const key=HP*100+shardN;if(key!==hpKey){hpKey=key;$('hp').innerHTML=[0,1,2].map(i=>`<i class="${i<HP?'on':''}"></i>`).join('')+`<span>◆ ${shardN}/${shards.length}</span>`}}
css('flb','width',Math.round(100-flashCd/FCD*100)+'%');css('hpw','opacity',state==='play'?'1':'0');css('hurt','opacity',(hurtT*1.6).toFixed(2));
// drones
const vis=drones.filter(d=>d.on).sort((a,b)=>Math.hypot(a.p.x-P.x,a.p.z-P.z)-Math.hypot(b.p.x-P.x,b.p.z-P.z));
spots.forEach((s,i)=>{const d=vis[i];if(!d){s.intensity=0;return}s.intensity=140+(d.lit?sus*120:0)+(d.mode!=='patrol'?200:0);s.position.copy(d.p);s.position.y-=.3;s.target.position.set(d.p.x+d.dir.x*d.len,d.p.y+d.dir.y*d.len,d.p.z+d.dir.z*d.len)});
for(const d of drones){const m=d.m;m.g.visible=m.beam.visible=m.spot.visible=d.on;if(!d.on){m.laser.visible=false;continue}
m.g.position.copy(d.p);m.g.rotation.set(d.dir.z*.4,d.type==='ex7'?-Math.atan2(d.dir.z,d.dir.x):T*.3,-d.dir.x*.4);m.rot.forEach((r,i)=>r.rotation.y+=dt*40*(i%2?1:-1));
m.beam.position.copy(d.p);m.beam.position.y-=.3;m.beam.quaternion.setFromUnitVectors(tmpV.set(0,-1,0),d.dir);m.beam.scale.setScalar(d.len/BL);
const al=state==='caught'&&lock===d?1:d.mode==='lock'?1:d.lit*sus;m.bm.uniforms.uK.value=d.mode==='fire'?0:.45+al*1.1;
m.spot.position.set(d.p.x+d.dir.x*d.len,Math.max(.08,d.p.y+d.dir.y*d.len),d.p.z+d.dir.z*d.len);const sc=Math.tan(BA)*d.len*2.6;m.spot.scale.set(sc,sc,1);m.spot.material.opacity=d.mode==='fire'?0:.45+al*.4;
m.laser.visible=d.mode==='fire'||(state==='caught'&&lock===d&&caughtT<.35);if(m.laser.visible){const L=Math.hypot(P.x-d.p.x,P.y+.8-d.p.y,P.z-d.p.z);m.laser.position.copy(d.p);m.laser.position.y-=.4;m.laser.quaternion.setFromUnitVectors(tmpV.set(0,-1,0),d.dir);m.laser.scale.set(1+Math.sin(T*60)*.25,L,1+Math.sin(T*60)*.25)}}
reticle.visible=!!lock&&lock.mode==='lock'&&state==='play';if(reticle.visible){const q=1-lock.mt/LOCKT;reticle.position.set(P.x,P.y+.9,P.z);const s=1+q*1.4;reticle.scale.set(s,s,1);reticle.material.rotation=q*1.5}
flash.material.opacity=flashT*1.6;flash.position.set(P.x,P.y+.8,P.z);flash.scale.setScalar(3+(.5-flashT)*10);
if(state==='caught'&&caughtT>.5)lock=null;

const a=ashG.attributes.position.array;for(let i=0;i<ashN;i++){let x=a[i*3],y=a[i*3+1];y+=CF.ashV*dt*(.5+(i%7)*.12);if(y>14)y-=14;x+=Math.sin(T*.7+i)*.01-dt*.3;if(y<0)y+=14;if(x<cam.tx-20)x+=40;if(x>cam.tx+20)x-=40;a[i*3]=x;a[i*3+1]=y}ashG.attributes.position.needsUpdate=true;
// HUD
const hh=state==='play'?hints.find(q=>P.x>=q[0]&&P.x<q[1]&&(!q[3]||q[3]())):null;
if(hh){const tx=GP.active?padText(hh[2]):hh[2];if(tx!==hintTxt){hintTxt=tx;$('hint').textContent=tx}}css('hint','opacity',hh?'1':'0');
css('det','opacity',(sus>0||lock)&&state==='play'?'1':'0');css('detbar','width',Math.round(lock?100:sus*100)+'%');{const t=lock?'¡Objetivo fijado!':'Te están viendo';if($('dett').textContent!==t)$('dett').textContent=t}
css('toast','opacity',toastT>0?'1':'0');
let f=fade;if(state==='caught')f=Math.max(f,Math.min(1,Math.max(0,caughtT-.25)/.9)*.95);if(state==='end')f=0;css('fade','opacity',f.toFixed(2))}

let last=performance.now(),acc=0,autoQ=false,perfT=0,perfN=0,perfAcc=0,perfHold=3;const STEP=1/60;
function loop(now){requestAnimationFrame(loop);const raw=(now-last)/1000;if(raw<1/64)return;last=now;
const fdt=Math.min(.1,raw);pollPad(fdt);let steps=0;
if(!paused){const sc=state==='caught'&&caughtT<.55?.35:1;acc+=fdt*sc;while(acc>=STEP&&steps<3){update(STEP);acc-=STEP;steps++}if(steps===3)acc=0}else K.jP=K.aP=0;
sync(paused?0:fdt*(state==='caught'&&caughtT<.55?.35:1));composer.render();
if(state==='play'&&!paused&&!autoQ){perfHold-=raw;if(perfHold<=0){perfAcc+=raw;perfN++;if(perfN>=120){const avg=perfAcc/perfN;perfAcc=0;perfN=0;if(avg>1/42&&QL>0){setQ(QL-1);toastMsg(QN[QL].toUpperCase(),1.6);perfHold=4}}}}}

/* ================= CAMPAÑAS: final, mapa y cambio de campaña ================= */
const fmT=v=>`${Math.floor(v/60)}:${String(Math.floor(v%60)).padStart(2,'0')}`;
function showEnd(){PROG=loadProg();const best=PROG.best[CAMP]||0,rec=!best||runT<best;if(rec)PROG.best[CAMP]=runT;
PROG.shards[CAMP]=Math.max(PROG.shards[CAMP]||0,shardN);PROG.stot=PROG.stot||{};PROG.stot[CAMP]=shards.length;PROG.done[CAMP]=true;PROG.unl=Math.max(PROG.unl,Math.min(8,CAMP+1));
const gold=100+CAMP*50+shardN*20+(deaths===0?150:0);let treasure=0;if(CAMP===8&&!PROG.treasure){treasure=5000;PROG.treasure=true}
PROG.coins+=gold+treasure;saveProg(PROG);
$('eh').textContent=CAMP===8?'¡EL TESORO ES TUYO!':`CAMPAÑA ${CAMP} SUPERADA`;
$('etxt').textContent=`${CF.n} · Tiempo ${fmT(runT)} · Veces atrapado ${deaths} · Fragmentos ${shardN}/${shards.length}`;
$('erec').textContent=rec?'¡Nuevo récord en esta campaña!':`Mejor tiempo ${fmT(best)}`;
$('ecoin').innerHTML=`🪙 +${gold} monedas de oro${deaths===0?' · sin caer ni una vez':''}${treasure?`<br><b>CAJA DEL TESORO: +${treasure.toLocaleString('es-PE')} monedas de oro</b>`:''}<br>Total acumulado: ${PROG.coins.toLocaleString('es-PE')}`;
$('next').hidden=CAMP>=8;$('end').classList.toggle('gold',!!chest);endLabels();$('end').style.display='grid'}
function endLabels(){const p=GP.active;$('next').textContent=(p?'✕  ':'')+(CAMP<8?`Campaña ${CAMP+1}: ${CAMPS[CAMP].n}`:'');$('again').textContent=(p?(CAMP>=8?'✕  ':'△  '):'')+'Repetir';$('emap').textContent=(p?'○  ':'')+'Mapa de campañas'}
function endPrimary(){if(CAMP<8)goCamp(CAMP+1);else restartAll()}
function goCamp(n){PROG=loadProg();if(n>PROG.unl){buzz([20,30,20]);return}
if(n===CAMP){closeMap(true);$('end').style.display='none';restartAll();return}
try{localStorage.setItem('ceniza-cur',n);sessionStorage.setItem('ceniza-intro','1')}catch(e){}
$('loadc').textContent=`CAMPAÑA ${n} · ${CAMPS[n-1].n.toUpperCase()}`;$('loadc').style.display='grid';setTimeout(()=>location.reload(),80)}
let mapOpen=false,mapSel=0;
function openMap(){PROG=loadProg();mapOpen=true;mapSel=Math.min(PROG.unl,CAMP)-1;renderMap();$('camp').style.display='grid';$('end').style.display='none'}
function closeMap(silent){mapOpen=false;$('camp').style.display='none';if(!silent&&state==='end'&&endT>1)$('end').style.display='grid'}
function mapMove(d){const n=Math.max(0,Math.min(7,mapSel+d));if(n===mapSel)return;mapSel=n;renderMap();sfx('step')}
function mapPlay(){goCamp(mapSel+1)}
function renderMap(){const c=$('cgrid');c.innerHTML=CAMPS.map((k,i)=>{const n=i+1,lock=n>PROG.unl,done=PROG.done[n];
return `<button type="button" class="cb${lock?' lock':''}${done?' done':''}${i===mapSel?' sel':''}${n===8?' fin':''}" data-n="${n}"><b>${lock?'🔒':n===8?'🏆 8':n}</b><span>${k.n}</span><small>${lock?'Bloqueada':done?`✓ ${fmT(PROG.best[n]||0)} · ◆ ${PROG.shards[n]||0}/${(PROG.stot&&PROG.stot[n])||'?'}`:'Disponible'}</small></button>`}).join('');
c.querySelectorAll('.cb').forEach(b=>b.addEventListener('click',()=>{const n=+b.dataset.n;mapSel=n-1;if(n>PROG.unl){renderMap();buzz([20,30,20]);return}goCamp(n)}));
$('ccoins').textContent=`🪙 ${PROG.coins.toLocaleString('es-PE')} monedas de oro${PROG.treasure?' · 🏆 Tesoro del templo conseguido':''}`;
$('cdesc').textContent=(mapSel+1>PROG.unl?'Supera la campaña anterior para desbloquearla. ':'')+CAMPS[mapSel].t}

/* ================= ENTRADA ================= */
function start(){try{buzz(12)}catch(e){}try{audio();if(AC&&AC.state!=='running')wakeAC()}catch(e){}if(mapOpen)return;if(state==='title'&&!introMode){openMap();return}introMode=false;if(state==='title'||state==='end'){try{restartAll()}catch(e){showErr(e);$('menu').style.display='none';state='play'}}}
const km={KeyW:'f',ArrowUp:'f',KeyS:'b',ArrowDown:'b',KeyA:'l',ArrowLeft:'l',KeyD:'r',ArrowRight:'r',Space:'j',KeyE:'a',ShiftLeft:'a',ShiftRight:'a',KeyX:'a',KeyQ:'cl',KeyC:'cr'};
addEventListener('keydown',e=>{if(mapOpen){const c=e.code;if(c==='ArrowLeft'||c==='KeyA')mapMove(-1);else if(c==='ArrowRight'||c==='KeyD')mapMove(1);else if(c==='ArrowUp'||c==='KeyW')mapMove(-4);else if(c==='ArrowDown'||c==='KeyS')mapMove(4);else if(c==='Enter'||c==='Space')mapPlay();else if(c==='Escape')closeMap();e.preventDefault();return}
if(state==='title'&&!$('go').hidden){if(e.code==='Space'||e.code==='Enter'){start();e.preventDefault()}return}
if(state==='end'){if($('end').style.display==='grid'){if(e.code==='Space'||e.code==='Enter'){endPrimary();e.preventDefault()}else if(e.code==='KeyR')restartAll();else if(e.code==='KeyM'||e.code==='Escape')openMap()}return}
if(e.code==='Escape'&&state==='play'){setPause(!paused);return}
if(paused)return;
if(e.code==='KeyP'&&state==='play'){respawn();fade=.6;return}
const k=km[e.code];if(!k)return;e.preventDefault();if(e.repeat)return;K[k]=1;if(k==='j')K.jP=1;if(k==='a')K.aP=1});
addEventListener('keyup',e=>{const k=km[e.code];if(k)K[k]=0});
$('go').addEventListener('click',start);$('menu').addEventListener('click',e=>{if(!$('go').hidden&&e.target.id!=='go')start()});$('again').addEventListener('click',start);$('next').addEventListener('click',()=>goCamp(CAMP+1));$('emap').addEventListener('click',openMap);$('cback').addEventListener('click',()=>closeMap());
let drag=null;
cv.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')return;drag={x:e.clientX,y:e.clientY,id:e.pointerId};try{cv.setPointerCapture(e.pointerId)}catch(_){}});
cv.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;cam.yaw+=(e.clientX-drag.x)*.006*MS;cam.pitch=Math.max(.06,Math.min(1.1,cam.pitch+(e.clientY-drag.y)*.004));drag.x=e.clientX;drag.y=e.clientY;cam.manual=2.5});
cv.addEventListener('pointerup',()=>drag=null);cv.addEventListener('pointercancel',()=>drag=null);
cv.addEventListener('wheel',e=>{cam.dist=Math.max(4,Math.min(13,cam.dist+e.deltaY*.01));e.preventDefault()},{passive:false});
const tz=$('touch'),joyEl=$('joy'),knob=$('knob');let jp=null,cpnt=null;
addEventListener('pointerdown',e=>{if(e.pointerType==='touch'&&GP.active)setPadUI(false)},{capture:true,passive:true});
tz.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;e.preventDefault();const r=tz.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
if(x<r.width*.45&&!jp){jp={id:e.pointerId,ox:x,oy:y};joyEl.style.display='block';joyEl.style.left=x-60+'px';joyEl.style.top=y-60+'px';knob.style.transform='';$('joyhint').style.display='none'}
else if(!cpnt)cpnt={id:e.pointerId,x:e.clientX,y:e.clientY};try{tz.setPointerCapture(e.pointerId)}catch(_){}});
tz.addEventListener('pointermove',e=>{const r=tz.getBoundingClientRect();
if(jp&&e.pointerId===jp.id){let dx=e.clientX-r.left-jp.ox,dy=e.clientY-r.top-jp.oy;const m=Math.hypot(dx,dy);if(m>50){dx*=50/m;dy*=50/m}knob.style.transform=`translate(${dx}px,${dy}px)`;joy.x=dx/50;joy.y=dy/50;if(Math.hypot(joy.x,joy.y)<.15)joy.x=joy.y=0}
if(cpnt&&e.pointerId===cpnt.id){cam.yaw+=(e.clientX-cpnt.x)*.008*MS;cam.pitch=Math.max(.06,Math.min(1.1,cam.pitch+(e.clientY-cpnt.y)*.005));cpnt.x=e.clientX;cpnt.y=e.clientY;cam.manual=2.5}});
const tend=e=>{if(jp&&e.pointerId===jp.id){jp=null;joy.x=joy.y=0;joyEl.style.display='none'}if(cpnt&&e.pointerId===cpnt.id)cpnt=null};
tz.addEventListener('pointerup',tend);tz.addEventListener('pointercancel',tend);tz.addEventListener('lostpointercapture',tend);
for(const b of document.querySelectorAll('#btns button')){const k=b.dataset.k;
b.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(state!=='play')return;try{b.setPointerCapture(e.pointerId)}catch(_){}K[k]=1;if(k==='j')K.jP=1;if(k==='a')K.aP=1;b.classList.add('on');buzz(10)});
const off=()=>{K[k]=0;b.classList.remove('on')};b.addEventListener('pointerup',off);b.addEventListener('pointercancel',off);b.addEventListener('lostpointercapture',off);b.addEventListener('contextmenu',e=>e.preventDefault())}
$('vib').textContent=VIB?'Vibración: sí':'Vibración: no';
$('vib').addEventListener('click',e=>{e.currentTarget.blur();VIB=!VIB;try{localStorage.setItem('ceniza-vib',VIB?'1':'0')}catch(_){}e.currentTarget.textContent=VIB?'Vibración: sí':'Vibración: no';buzz(15)});
$('rst').addEventListener('click',e=>{e.currentTarget.blur();buzz(12);if(state==='play'){respawn();fade=.6}});
$('q').addEventListener('click',e=>{e.currentTarget.blur();buzz(12);autoQ=true;setQ((QL+2)%3)});
addEventListener('blur',()=>{for(const k in K)K[k]=0;joy.x=joy.y=0});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='play')setPause(true)});
$('resume').addEventListener('click',()=>setPause(false));
const camLbl=()=>CAMG?'Cámara: guiada':'Cámara: libre',markLbl=()=>MARK?'Marcador de objetivo: sí':'Marcador de objetivo: no';
$('camg').textContent=camLbl();$('mark').textContent=markLbl();
$('camg').addEventListener('click',e=>{CAMG=!CAMG;try{localStorage.setItem('ceniza-camg',CAMG?'1':'0')}catch(_){}e.currentTarget.textContent=camLbl();buzz(12)});
$('mark').addEventListener('click',e=>{MARK=!MARK;try{localStorage.setItem('ceniza-mark',MARK?'1':'0')}catch(_){}e.currentTarget.textContent=markLbl();buzz(12)});
$('pbtn').addEventListener('click',e=>{e.currentTarget.blur();buzz(12);if(state==='play')setPause(!paused)});

crates=crate0.map(([x,y,z])=>({x,y,z,hw:CS/2,h:CS,vy:0,on:true}));syncCrateMeshes();saveSnap();
// --- Fusión: une las mallas que no se mueven por material y por tramo de 32 m, y pasa los halos fijos a un solo sistema de puntos.
function mergeStatic(){scene.updateMatrixWorld(true);
const dyn=new Set([...(chest?[chest.lid,chest.glow,chest.coins]:[]),player,blob,skyDome,...kennels.map(k=>k.doorMesh),...plates.map(q=>q.mesh),...movers.map(m=>m.mesh),objMark,flashFx.m,flashFx.r,flash,reticle,ash,...levers.map(l=>l.shrine.h),...crateMeshes,...gates.map(g=>g.mesh),...covers.map(c=>c.mesh),...covers.map(c=>c.cap),...banners.map(b=>b.piv),...shards.map(q=>q.g),...shrines.filter(Boolean).map(q=>q.h),...hounds.map(h=>h.m.g),...bats.map(b=>b.m.g),...dusts.map(d=>d.s),...drones.flatMap(d=>[d.m.g,d.m.beam,d.m.laser,d.m.spot])]);
const isDyn=o=>{for(let q=o;q&&q!==scene;q=q.parent)if(dyn.has(q))return true;return false};
const groups=new Map(),drop=[],hal=[],box=new THREE.Box3(),ctr=new THREE.Vector3();
scene.traverse(o=>{if(isDyn(o))return;
if(o.isSprite&&o.material.map===glowTex&&o.material.blending===THREE.AdditiveBlending){hal.push(o);return}
if(!o.isMesh||Array.isArray(o.material)||o.material.isShaderMaterial||o.material.isPointsMaterial)return;
box.setFromObject(o).getCenter(ctr);const ch=Math.floor(ctr.x/32);const key=o.material.uuid+'|'+o.castShadow+'|'+o.receiveShadow+'|'+ch;
let g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(o.matrixWorld);
for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal'&&k!=='uv')g.deleteAttribute(k);
if(!g.attributes.normal)g.computeVertexNormals();if(!g.attributes.uv)g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
g.morphAttributes={};let e=groups.get(key);if(!e){e={mat:o.material,cast:o.castShadow,recv:o.receiveShadow,geos:[]};groups.set(key,e)}e.geos.push(g);drop.push(o)});
for(const o of drop)o.parent.remove(o);
for(const e of groups.values()){const g=mergeGeometries(e.geos,false);if(!g)continue;const m=new THREE.Mesh(g,e.mat);m.castShadow=e.cast;m.receiveShadow=e.recv;m.matrixAutoUpdate=false;m.updateMatrix();scene.add(m);e.geos.forEach(x=>x.dispose())}
// halos fijos → un solo Points con tamaño y color por punto
if(hal.length){const n=hal.length,pos=new Float32Array(n*3),col=new Float32Array(n*3),siz=new Float32Array(n),wp=new THREE.Vector3(),ws=new THREE.Vector3();
hal.forEach((h,i)=>{h.getWorldPosition(wp);h.getWorldScale(ws);pos.set([wp.x,wp.y,wp.z],i*3);const c=h.material.color;const a=h.material.opacity;col.set([c.r*a,c.g*a,c.b*a],i*3);siz[i]=ws.x});
for(const h of hal)h.parent.remove(h);
const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setAttribute('size',new THREE.BufferAttribute(siz,1));
const mat=new THREE.ShaderMaterial({uniforms:{map:{value:glowTex},uScale:{value:400}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
vertexShader:'attribute float size;attribute vec3 color;varying vec3 vC;uniform float uScale;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);float d=-mv.z;gl_PointSize=min(512.,size*uScale/d);vC=color*clamp(exp(-pow(d*.022,2.)),.12,1.);gl_Position=projectionMatrix*mv;}',
fragmentShader:'uniform sampler2D map;varying vec3 vC;void main(){float a=texture2D(map,gl_PointCoord).a;gl_FragColor=vec4(vC*a,1.);}'});
haloPts=new THREE.Points(g,mat);haloPts.frustumCulled=false;scene.add(haloPts)}}
// une las piezas rígidas de un mismo grupo (no toca subgrupos animados)
function mergeLocal(grp,skip){const by=new Map(),rm=[];for(const o of grp.children){if(!o.isMesh||(skip&&skip.has(o))||Array.isArray(o.material))continue;o.updateMatrix();
let g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(o.matrix);for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal'&&k!=='uv')g.deleteAttribute(k);
if(!g.attributes.uv)g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2));const key=o.material.uuid+'|'+o.castShadow;let e=by.get(key);if(!e){e={mat:o.material,cast:o.castShadow,geos:[]};by.set(key,e)}e.geos.push(g);rm.push(o)}
for(const e of by.values()){if(e.geos.length<2){e.geos.forEach(x=>x.dispose());continue}const m=new THREE.Mesh(mergeGeometries(e.geos,false),e.mat);m.castShadow=e.cast;grp.add(m);e.geos.forEach(x=>x.dispose());for(const o of rm)if(o.material===e.mat&&o.castShadow===e.cast)grp.remove(o)}}
try{for(const b of bats)b.m.g.traverse(o=>{if(o.isMesh)o.castShadow=false});for(const d of drones)d.m.g.traverse(o=>{if(o.isMesh)o.castShadow=false});
for(const b of bats){mergeLocal(b.m.b);mergeLocal(b.m.hd);b.m.wings.forEach(w=>{mergeLocal(w.root);mergeLocal(w.tip)})}
for(const h of hounds){mergeLocal(h.m.b);mergeLocal(h.m.hd);mergeLocal(h.m.jaw)}
for(const d of drones)mergeLocal(d.m.g,new Set(d.m.rot));mergeLocal(pb);mergeLocal(head);mergeLocal(lantern)}catch(e){console.error(e);if(window.showErr)showErr(e)}
try{mergeStatic()}catch(e){console.error(e);if(window.showErr)showErr(e)}
// --- Precompilación: muestra un instante todo lo que aparece después (láser, destello, retícula, polvo) para preparar sus sombreadores ahora y no a mitad de partida.
{const hid=[];const show=o=>{if(o&&!o.visible){o.visible=true;hid.push(o)}};
drones.forEach(d=>show(d.m.laser));show(flashFx.m);show(flashFx.r);show(reticle);show(objMark);dusts.forEach(d=>show(d.s));hounds.forEach(h=>show(h.m.al));
const restore=()=>{hid.forEach(o=>o.visible=false)};
try{(renderer.compileAsync?renderer.compileAsync(scene,camera):Promise.resolve(renderer.compile(scene,camera))).then(()=>{try{composer.render()}catch(e){}restore()}).catch(restore)}catch(e){restore()}}
setQ(QL);
let introMode=false;try{introMode=sessionStorage.getItem('ceniza-intro')==='1';sessionStorage.removeItem('ceniza-intro')}catch(e){}
if(introMode){$('mh').textContent=`CAMPAÑA ${CAMP}`;$('msub').textContent=CF.n.toUpperCase();$('mtxt').textContent=CF.t;$('go').textContent='Comenzar'}
else{$('mtxt').textContent='Guía al Espíritu Guardián por 8 campañas: escapa de los perros, esquiva a los drones y llega a la caja de monedas de oro del Santuario.';$('go').textContent='Campañas'}
$('go').hidden=false;fade=0;
window.__ceniza={CAMP,CF,MIR,get chest(){return chest},openMap,goCamp,showEnd,get mapOpen(){return mapOpen},get endT(){return endT},set st(v){state=v},renderer,scene,bats,shards,tryFlash,get HP(){return HP},get shardN(){return shardN},sfx,get tension(){return tension},zoneAt,objective,inF,pollPad,get paused(){return paused},GP,gjoy,camera,update,sync,composer,K,P,cam,joy,hounds,drones,plates,levers,gates,movers,kennels,cps,get EXIT(){return EXIT},LEND,LAY,restartAll,get crates(){return crates},get st(){return state},get cp(){return cp},get sus(){return sus},get lock(){return lock}};
requestAnimationFrame(loop);
if('serviceWorker' in navigator&&!window.Capacitor)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
