import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';

const $=id=>document.getElementById(id);
let VIB=true;try{VIB=localStorage.getItem('ceniza-vib')!=='0'}catch(e){}
const buzz=p=>{if(VIB&&navigator.vibrate)try{navigator.vibrate(p)}catch(e){}};
const cv=$('cv'),area=$('area');
let seed=11;const rnd=()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};

/* ================= ESCENA BASE ================= */
const renderer=new THREE.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
const scene=new THREE.Scene();const FOG=0x7f6c53;scene.background=new THREE.Color(FOG);scene.fog=new THREE.FogExp2(FOG,.034);
const camera=new THREE.PerspectiveCamera(55,16/9,.1,400);
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));
const bloom=new UnrealBloomPass(new THREE.Vector2(512,256),.7,.5,.82);composer.addPass(bloom);composer.addPass(new OutputPass());
let HQ=true;

function canvasTex(w,h,fn){const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t}
const glowTex=canvasTex(128,128,(g,w)=>{const r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.25,'rgba(255,255,255,.45)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,w,w)});
const shaftTex=canvasTex(64,256,(g,w,h)=>{const a=g.createLinearGradient(0,0,0,h);a.addColorStop(0,'rgba(255,235,200,.9)');a.addColorStop(1,'rgba(255,235,200,0)');g.fillStyle=a;g.fillRect(0,0,w,h);g.globalCompositeOperation='destination-in';const b=g.createLinearGradient(0,0,w,0);b.addColorStop(0,'rgba(0,0,0,0)');b.addColorStop(.5,'rgba(0,0,0,1)');b.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=b;g.fillRect(0,0,w,h)});
const crateTex=canvasTex(128,128,(g,w)=>{g.fillStyle='#6b5640';g.fillRect(0,0,w,w);g.strokeStyle='#3b2e22';g.lineWidth=10;g.strokeRect(5,5,w-10,w-10);g.lineWidth=8;g.beginPath();g.moveTo(10,10);g.lineTo(w-10,w-10);g.moveTo(w-10,10);g.lineTo(10,w-10);g.stroke();g.globalAlpha=.15;for(let i=0;i<300;i++){g.fillStyle=rnd()<.5?'#000':'#fff';g.fillRect(rnd()*w,rnd()*w,2,rnd()*8)}});
const gateTex=canvasTex(256,128,(g,w,h)=>{g.fillStyle='#3a3129';g.fillRect(0,0,w,h);g.fillStyle='#241d17';for(let y=0;y<h;y+=12)g.fillRect(0,y,w,3);g.fillStyle='#c9a227';g.fillRect(0,h-16,w,10);g.fillStyle='#1b1510';for(let x=-20;x<w;x+=16){g.beginPath();g.moveTo(x,h-16);g.lineTo(x+8,h-16);g.lineTo(x+16,h-6);g.lineTo(x+8,h-6);g.fill()}});
gateTex.wrapS=THREE.RepeatWrapping;gateTex.repeat.set(4,1);
const concTex=canvasTex(256,256,(g,w)=>{g.fillStyle='#808080';g.fillRect(0,0,w,w);for(let i=0;i<2500;i++){const v=105+rnd()*45|0;g.fillStyle=`rgb(${v},${v},${v})`;g.fillRect(rnd()*w,rnd()*w,1+rnd()*3,1+rnd()*3)}g.strokeStyle='rgba(55,55,55,.5)';for(let i=0;i<6;i++){g.beginPath();let x=rnd()*w,y=rnd()*w;g.moveTo(x,y);for(let k=0;k<6;k++){x+=rnd()*30-15;y+=rnd()*30;g.lineTo(x,y)}g.stroke()}});
concTex.wrapS=concTex.wrapT=THREE.RepeatWrapping;
const floorTex=canvasTex(256,256,(g,w)=>{g.fillStyle='#7a7a7a';g.fillRect(0,0,w,w);for(let i=0;i<3000;i++){const v=95+rnd()*50|0;g.fillStyle=`rgb(${v},${v},${v})`;g.fillRect(rnd()*w,rnd()*w,1+rnd()*2,1+rnd()*2)}g.strokeStyle='rgba(40,40,40,.55)';g.lineWidth=2;g.strokeRect(0,0,w,w);g.beginPath();g.moveTo(w/2,0);g.lineTo(w/2,w);g.moveTo(0,w/2);g.lineTo(w,w/2);g.stroke()});
floorTex.wrapS=floorTex.wrapT=THREE.RepeatWrapping;

const M=(c,o)=>new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:.92,metalness:0},o||{}));
const mConc=M(0x6e5f50,{map:concTex}),mDark=M(0x3b3129,{map:concTex}),mFloor=M(0x5f5246,{map:floorTex}),mMetal=M(0x2c2722,{roughness:.55,metalness:.6}),mRust=M(0x5a3e2a,{roughness:.8,metalness:.3});
function add(geo,mat,x,y,z,cast=true,recv=true,parent=scene){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=cast;m.receiveShadow=recv;parent.add(m);return m}

/* ================= NIVEL ================= */
// Cada caja: x0,y0,z0,x1,y1,z1. El recorrido avanza en +x; el pasillo va de z=-8.5 a z=8.5.
const cols=[];
function B(x0,y0,z0,x1,y1,z1,mat,o={}){const b={x0,y0,z0,x1,y1,z1,low:o.low,cover:o.cover};if(!o.nocol)cols.push(b);
if(mat){const w=x1-x0,h=y1-y0,d=z1-z0,m=add(new THREE.BoxGeometry(w,h,d),mat,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,o.cast!==false,true);
const uv=m.geometry.attributes.uv,nr=m.geometry.attributes.normal;for(let i=0;i<uv.count;i++){const ax=Math.abs(nr.getX(i)),ay=Math.abs(nr.getY(i));const su=ax>.5?d:w,sv=ay>.5?d:h;uv.setXY(i,uv.getX(i)*su/3,uv.getY(i)*sv/3)}b.mesh=m}return b}
const ZW=8.5;
// suelos (con fosos en x 18-21 y x 181-184)
B(-6,-3,-ZW,18,0,ZW,mFloor,{cast:false});B(21,-3,-ZW,181,0,ZW,mFloor,{cast:false});B(184,-3,-ZW,204,0,ZW,mFloor,{cast:false});
// paredes invisibles del pasillo
B(-8,0,ZW,206,14,ZW+2,null);B(-8,0,-ZW-2,206,14,-ZW,null);B(-8,0,-ZW,-6,14,ZW,mDark);B(204,0,-ZW,206,14,ZW,mDark);
// zona A
B(10,0,-ZW,10.8,1,3,mConc,{low:1});
// zona B: perrera y muros bajos
B(33,0,-ZW,33.8,1,-2,mConc,{low:1});B(38,0,1,38.8,1,ZW,mConc,{low:1});B(42.5,0,-4,43.3,1,2.5,mConc,{low:1});
B(46,0,-ZW,58,2.4,ZW,mConc);
// zona C: muros de cobertura
const cover=(x,z0,z1)=>B(x-.4,0,z0,x+.4,2.6,z1,mDark,{cover:1});
cover(65,-3,.5);cover(71,2,5.5);cover(79,-5.5,-1.5);cover(87,1,4.5);cover(93,-4,-.5);
// zona D: cubierta alta
B(100,0,-ZW,120,3.6,ZW,mConc);
// zona F/G
cover(150,-5,-1.5);cover(159,1,4.5);cover(172,-2,1.5);cover(177,3,6.5);cover(188,-6,-2.5);cover(193,0,3.5);
// barriles con colisión
const barrels=[[30,-7],[31.2,-6.8],[52,-7],[68,7],[84,-7.2],[114,7],[146,7],[168,-7],[197,7]];
for(const [x,z] of barrels){B(x-.5,0,z-.5,x+.5,1.3,z+.5,null);add(new THREE.CylinderGeometry(.5,.5,1.3,14),rnd()<.5?mRust:mMetal,x,.65,z)}
// fondos de fosos
add(new THREE.BoxGeometry(3,1,17),M(0x15110d),19.5,-6,0,false,true);add(new THREE.BoxGeometry(3,1,17),M(0x15110d),182.5,-6,0,false,true);

// cajas, compuertas, placa, palanca
const crate0=[[75,0,-5.5],[95,0,4],[112,3.6,0]];const CS=1.6;
let crates=[];
const gates=[{x:140,open:0,kind:'plate'},{x:165,open:0,kind:'lever'}];
const plate={x:130,z:0,s:2.4,down:false};
const lever={x:155,z:-7.4,on:false,ang:-.6};
const EXIT=199.5;
const KEN={x0:24,x1:28.5,z0:-ZW,z1:-5,trig:30};
B(KEN.x0,0,KEN.z0,KEN.x1,2.3,KEN.z1,null);
const cps=[{x:2,z:0},{x:22.5,z:4},{x:60,z:0},{x:97,z:-6},{x:141.5,z:0},{x:166.5,z:0}];
const hints=[[-6,9,'Muévete con el joystick o WASD. Arrastra para girar la cámara'],[9,16,'Camina contra el muro bajo para treparlo, o rodéalo'],[16,21,'Salta el foso'],
[21,30,'Algo respira dentro de esa jaula. Sigue avanzando'],[30,46,'¡Corre! Súbete a la plataforma alta, los sabuesos no trepan'],[46,58,'Aquí arriba no te alcanzan. Baja por el otro lado'],
[58,64,'Evita los conos de luz roja de los vigías. Escóndete detrás de los muros'],[72,80,'Puedes empujar las cajas y usarlas como escudo'],
[90,100,'Empuja la caja contra el muro alto, súbete y salta para agarrarte. Mantén ACCIÓN para arrastrarla'],[100,121,'Empuja la caja por el borde'],
[121,140,'Arrastra la caja hasta la placa con ACCIÓN. La compuerta solo se abre con peso encima'],[146,165,'Usa la palanca con ACCIÓN cuando la luz se aleje'],[166,180,'Último tramo. Cuidado con el foso']];

/* ---------- Decorado ---------- */
// columnata con arcos a ambos lados
function archShape(span,h,spring){const s=new THREE.Shape();s.moveTo(0,0);s.lineTo(span,0);s.lineTo(span,h);s.lineTo(0,h);s.lineTo(0,0);
const hole=new THREE.Path();const p=1.3;hole.moveTo(p,0);hole.lineTo(span-p,0);hole.lineTo(span-p,spring);hole.absarc(span/2,spring,(span-2*p)/2,0,Math.PI,false);hole.lineTo(p,0);s.holes.push(hole);return s}
const archGeo=new THREE.ExtrudeGeometry(archShape(8,14,6.5),{depth:1.4,bevelEnabled:false});
const mArch=M(0x6d5e4d,{map:concTex});
for(let x=-6;x<204;x+=8){add(archGeo,mArch,x,0,ZW,true,true);add(archGeo,mArch,x,0,-ZW-1.4,true,true)}
for(let x=-6;x<204;x+=8){add(new THREE.BoxGeometry(6.6,1.1,.25),mMetal,x+4,1,ZW+.3,false,true);add(new THREE.BoxGeometry(6.6,1.1,.25),mMetal,x+4,1,-ZW-.3,false,true)}
// vigas sobre el pasillo
for(let x=-2;x<204;x+=16){add(new THREE.BoxGeometry(.7,.9,ZW*2+2),mMetal,x,13.2,0,true,false)}
for(let x=-6;x<204;x+=24){const c=new THREE.CatmullRomCurve3([new THREE.Vector3(x,11.5,-ZW),new THREE.Vector3(x+3,9.5,0),new THREE.Vector3(x+6,11.5,ZW)]);add(new THREE.TubeGeometry(c,18,.06,5),mMetal,0,0,0,true,false)}
add(new THREE.CylinderGeometry(.45,.45,210,12).rotateZ(Math.PI/2),mRust,99,11,-ZW+1.2,true,false);
add(new THREE.CylinderGeometry(.3,.3,210,10).rotateZ(Math.PI/2),mMetal,99,10.2,-ZW+.6,true,false);
// exterior: suelo, torres y chimeneas
add(new THREE.PlaneGeometry(700,700).rotateX(-Math.PI/2),M(0x56493c),100,-.6,0,false,true);
const smokes=[];
for(const side of [-1,1])for(let x=-60;x<280;x+=16+rnd()*24){const tower=rnd()<.3,z=side*(40+rnd()*50);
if(tower){const pts=[];for(let i=0;i<=10;i++){const t=i/10;pts.push(new THREE.Vector2(7-3.6*Math.sin(t*Math.PI*.8)+t*1.4,t*28))}add(new THREE.LatheGeometry(pts,24),M(0x8b7a63),x,-1,z,false,false)}
else{const h=22+rnd()*35;add(new THREE.CylinderGeometry(1,1.4,h,10),M(0x7e6d58),x,h/2-1,z,false,false);if(rnd()<.6)smokes.push({x,y:h,z,p:rnd()})}}
const smokeMat=new THREE.SpriteMaterial({map:glowTex,color:0x9c8b74,transparent:true,opacity:.3,depthWrite:false});
const smokeSpr=[];for(const s of smokes)for(let i=0;i<4;i++){const sp=new THREE.Sprite(smokeMat);sp.userData={s,i};scene.add(sp);smokeSpr.push(sp)}
// haces de luz entre los arcos
const shaftMat=new THREE.MeshBasicMaterial({map:shaftTex,transparent:true,opacity:.2,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,side:THREE.DoubleSide});
for(let x=-2;x<204;x+=16){const m=new THREE.Mesh(new THREE.PlaneGeometry(4,22),shaftMat);m.position.set(x+4,6,-ZW+3);m.rotation.set(0,0,0);m.rotation.x=-.55;scene.add(m)}
// cielo
const skyTex=canvasTex(8,256,(g,w,h)=>{const a=g.createLinearGradient(0,0,0,h);a.addColorStop(0,'#3a3129');a.addColorStop(.6,'#7a6650');a.addColorStop(1,'#8f7c62');g.fillStyle=a;g.fillRect(0,0,w,h)});
const skyDome=new THREE.Mesh(new THREE.SphereGeometry(300,24,12),new THREE.MeshBasicMaterial({map:skyTex,side:THREE.BackSide,fog:false,depthWrite:false}));scene.add(skyDome);
// ceniza
const ashN=900,ashG=new THREE.BufferGeometry(),ashP=new Float32Array(ashN*3);for(let i=0;i<ashN;i++){ashP[i*3]=rnd()*40-20;ashP[i*3+1]=rnd()*14;ashP[i*3+2]=rnd()*17-8.5}
ashG.setAttribute('position',new THREE.BufferAttribute(ashP,3));const ash=new THREE.Points(ashG,new THREE.PointsMaterial({color:0xefe4cf,size:.06,transparent:true,opacity:.8,depthWrite:false}));ash.frustumCulled=false;scene.add(ash);

// luces
scene.add(new THREE.HemisphereLight(0xffe2bc,0x2a2119,.6));
const sunL=new THREE.DirectionalLight(0xffd29a,1.6);sunL.castShadow=true;sunL.shadow.mapSize.set(2048,2048);
Object.assign(sunL.shadow.camera,{left:-22,right:22,top:22,bottom:-22,near:1,far:90});sunL.shadow.bias=-.0006;sunL.shadow.normalBias=.03;scene.add(sunL,sunL.target);

// cajas
const crateGeo=new THREE.BoxGeometry(CS,CS,CS),crateMat=M(0xffffff,{map:crateTex,roughness:.85});let crateMeshes=[];
function syncCrateMeshes(){crateMeshes.forEach(m=>scene.remove(m));crateMeshes=crates.map(()=>add(crateGeo,crateMat,0,0,0))}
// compuertas
const gateMat=M(0xffffff,{map:gateTex,roughness:.7,metalness:.3});
gates.forEach(g=>{g.mesh=add(new THREE.BoxGeometry(.6,6,ZW*2),gateMat,g.x+.3,3,0);add(new THREE.BoxGeometry(1.4,.7,ZW*2),mMetal,g.x+.3,11.6,0,true,false);
g.lamp=add(new THREE.SphereGeometry(.16,10,8),new THREE.MeshStandardMaterial({color:0x000,emissive:0xc0412f,emissiveIntensity:4}),g.x-.2,6.6,0,false,false)});
const gateBox=g=>({x0:g.x,y0:g.open*5.4,z0:-ZW,x1:g.x+.6,y1:6+g.open*5.4,z1:ZW});
// placa
const plateMesh=add(new THREE.BoxGeometry(plate.s,.12,plate.s),new THREE.MeshStandardMaterial({color:0x3c3127,emissive:0x3fa7ae,emissiveIntensity:0}),plate.x,.06,plate.z,false,true);
// palanca
add(new THREE.BoxGeometry(.8,.5,.8),mMetal,lever.x,.25,lever.z);
const leverPiv=new THREE.Group();leverPiv.position.set(lever.x,.45,lever.z);scene.add(leverPiv);
add(new THREE.CylinderGeometry(.05,.05,1.1),mRust,0,.55,0,true,false,leverPiv);
const leverKnob=add(new THREE.SphereGeometry(.14,12,10),new THREE.MeshStandardMaterial({color:0x000,emissive:0xc0412f,emissiveIntensity:3}),0,1.12,0,true,false,leverPiv);
const leverHalo=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xff5030,transparent:true,opacity:.5,blending:THREE.AdditiveBlending,depthWrite:false}));leverHalo.scale.set(1.6,1.6,1);leverHalo.position.set(lever.x,1.6,lever.z);scene.add(leverHalo);
// perrera
const kennel=new THREE.Group();scene.add(kennel);
{const W=KEN.x1-KEN.x0,D=KEN.z1-KEN.z0,H=2.3;kennel.position.set(KEN.x0,0,KEN.z0);
add(new THREE.BoxGeometry(W+.3,.2,D+.3),mMetal,W/2,H,D/2,true,false,kennel);
for(let i=0;i<=14;i++)add(new THREE.CylinderGeometry(.035,.035,H),mMetal,i*W/14,H/2,.05,true,false,kennel);
for(let i=0;i<=8;i++){add(new THREE.CylinderGeometry(.035,.035,H),mMetal,0,H/2,i*D/8,true,false,kennel);add(new THREE.CylinderGeometry(.035,.035,H),mMetal,W,H/2,i*D/8,true,false,kennel)}}
const kDoor=new THREE.Group();kDoor.position.set(KEN.x0,0,KEN.z1);scene.add(kDoor);
for(let i=0;i<=14;i++)add(new THREE.CylinderGeometry(.035,.035,2.3),mMetal,i*(KEN.x1-KEN.x0)/14,1.15,0,true,false,kDoor);
add(new THREE.BoxGeometry(KEN.x1-KEN.x0,.08,.08),mMetal,(KEN.x1-KEN.x0)/2,.15,0,true,false,kDoor);
const kLamp=new THREE.PointLight(0xff3a20,3,7,1.6);kLamp.position.set(26,2.8,-6);scene.add(kLamp);
// salida
add(new THREE.BoxGeometry(1,8,6),mDark,203.5,4,0);
const exitPlane=add(new THREE.PlaneGeometry(4.6,6.5).rotateY(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xfff1d6,fog:false}),202.95,3.25,0,false,false);
const exitL=new THREE.PointLight(0xffd8a0,120,26,1.5);exitL.position.set(200,3.5,0);scene.add(exitL);
const exitGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xffe0b0,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));exitGlow.scale.set(14,14,1);exitGlow.position.set(202.5,3.4,0);scene.add(exitGlow);

/* ---------- Personajes ---------- */
const mCloak=M(0x2e8a91,{roughness:.85,side:THREE.DoubleSide}),mCloakD=M(0x1f5e63,{roughness:.9,side:THREE.DoubleSide}),mSkin=M(0xd8b892),mBoot=M(0x1d1712);
const player=new THREE.Group();scene.add(player);const pb=new THREE.Group();player.add(pb);
const legs=[0,1].map(i=>{const L=new THREE.Group();L.position.set(0,.6,i?.1:-.1);add(new THREE.BoxGeometry(.12,.6,.12),mBoot,0,-.3,0,true,false,L);pb.add(L);return L});
add(new THREE.ConeGeometry(.38,1,12,1,true),mCloak,0,.98,0,true,false,pb);
add(new THREE.SphereGeometry(.19,12,10),mCloak,0,1.42,0,true,false,pb);
const head=new THREE.Group();head.position.set(0,1.56,0);pb.add(head);
add(new THREE.SphereGeometry(.17,14,12),mSkin,.05,0,0,true,false,head);
add(new THREE.SphereGeometry(.23,16,12,Math.PI+.95,Math.PI*2-1.9,0,Math.PI*.78),mCloakD,0,.02,0,true,false,head);
add(new THREE.ConeGeometry(.12,.3,8).rotateZ(1.9),mCloakD,-.22,-.02,0,true,false,head);
const arm=new THREE.Group();arm.position.set(.05,1.32,.24);pb.add(arm);add(new THREE.BoxGeometry(.09,.48,.09),mCloakD,0,-.24,0,true,false,arm);
const lantern=new THREE.Group();lantern.position.set(0,-.5,0);arm.add(lantern);
add(new THREE.BoxGeometry(.18,.24,.18),mMetal,0,-.14,0,true,false,lantern);
add(new THREE.BoxGeometry(.12,.16,.2),new THREE.MeshStandardMaterial({color:0x000,emissive:0xffb648,emissiveIntensity:6}),0,-.14,0,false,false,lantern);
const lampL=new THREE.PointLight(0xffb04a,7,10,1.6);lampL.position.set(0,-.14,.15);lantern.add(lampL);
const lampHalo=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xffc070,transparent:true,opacity:.5,blending:THREE.AdditiveBlending,depthWrite:false}));lampHalo.scale.set(1.6,1.6,1);lampHalo.position.set(0,-.14,0);lantern.add(lampHalo);
const blob=new THREE.Mesh(new THREE.CircleGeometry(.4,16).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0,transparent:true,opacity:.35,depthWrite:false}));scene.add(blob);

const mHound=M(0x2b2520,{roughness:.45,metalness:.65}),mHound2=M(0x473b31,{roughness:.6,metalness:.5}),mEye=new THREE.MeshStandardMaterial({color:0x000,emissive:0xff3020,emissiveIntensity:7});
function makeHound(){const g=new THREE.Group(),b=new THREE.Group();g.add(b);
add(new THREE.BoxGeometry(.95,.32,.34),mHound,-.05,.66,0,true,false,b);
add(new THREE.BoxGeometry(.42,.46,.42),mHound2,.36,.72,0,true,false,b);
for(let i=0;i<4;i++)add(new THREE.BoxGeometry(.06,.18,.36),mHound2,-.38+i*.14,.86,0,true,false,b);
const hd=new THREE.Group();hd.position.set(.62,.9,0);b.add(hd);
add(new THREE.BoxGeometry(.3,.24,.26),mHound,0,0,0,true,false,hd);
const jaw=new THREE.Group();jaw.position.set(.12,-.06,0);hd.add(jaw);add(new THREE.BoxGeometry(.28,.08,.16),mHound2,.12,-.03,0,true,false,jaw);
add(new THREE.BoxGeometry(.28,.1,.17),mHound,.24,0,0,true,false,hd);
for(const z of [-.08,.08]){add(new THREE.ConeGeometry(.05,.16,4),mHound,-.08,.18,z,true,false,hd);add(new THREE.SphereGeometry(.035,8,6),mEye,.14,.05,z*1.3,false,false,hd)}
const lg=[];for(const [x,z] of [[.36,.13],[.36,-.13],[-.42,.13],[-.42,-.13]]){const L=new THREE.Group();L.position.set(x,.62,z);add(new THREE.BoxGeometry(.08,.6,.08),mHound2,0,-.3,0,true,false,L);b.add(L);lg.push(L)}
const tail=new THREE.Group();tail.position.set(-.52,.74,0);add(new THREE.BoxGeometry(.4,.05,.05),mHound,-.2,0,0,true,false,tail);tail.rotation.z=.5;b.add(tail);
const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xff3020,transparent:true,opacity:.35,blending:THREE.AdditiveBlending,depthWrite:false}));halo.scale.set(.7,.7,1);halo.position.set(.76,.95,0);b.add(halo);
scene.add(g);return {g,b,hd,jaw,lg,tail,ph:rnd()*6}}

const mDrone=M(0x231d18,{roughness:.4,metalness:.7}),mDroneEye=new THREE.MeshStandardMaterial({color:0x000,emissive:0xff2a1a,emissiveIntensity:8});
const beamVS=`uniform float uLen;varying float vH;varying vec3 vN;varying vec3 vV;void main(){vH=-position.y/uLen;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`;
const beamFS=`uniform vec3 uCol;uniform float uK;varying float vH;varying vec3 vN;varying vec3 vV;void main(){float e=pow(abs(dot(vN,vV)),1.4);float a=(1.-vH*.75)*e*uK;gl_FragColor=vec4(uCol*a,1.);}`;
const BL=10,BA=.26;
const beamGeo=new THREE.ConeGeometry(Math.tan(BA)*BL,BL,32,1,true).translate(0,-BL/2,0);
function makeDrone(){const g=new THREE.Group();add(new THREE.CylinderGeometry(.5,.38,.34,6),mDrone,0,0,0,true,false,g);
add(new THREE.BoxGeometry(2,.06,.1),mDrone,0,.15,0,true,false,g);add(new THREE.BoxGeometry(.1,.06,2),mDrone,0,.15,0,true,false,g);
const rot=[];for(const [x,z] of [[1,0],[-1,0],[0,1],[0,-1]])rot.push(add(new THREE.CylinderGeometry(.34,.34,.02,16),new THREE.MeshStandardMaterial({color:0x3a3029,transparent:true,opacity:.55}),x,.22,z,false,false,g));
add(new THREE.SphereGeometry(.15,12,10),mDroneEye,0,-.2,0,false,false,g);
const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xff4030,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false}));halo.scale.set(1.6,1.6,1);halo.position.set(0,-.25,0);g.add(halo);
scene.add(g);
const bm=new THREE.ShaderMaterial({uniforms:{uLen:{value:BL},uCol:{value:new THREE.Color(1,.24,.14)},uK:{value:.5}},vertexShader:beamVS,fragmentShader:beamFS,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
const beam=new THREE.Mesh(beamGeo,bm);beam.frustumCulled=false;scene.add(beam);
const spot=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xff3a22,transparent:true,opacity:.55,blending:THREE.AdditiveBlending,depthWrite:false}));scene.add(spot);
return {g,rot,beam,bm,spot}}
const drones=[
{bx:69,bz:-1,ax:5,az:4.5,sp:.3,ph:0},{bx:86,bz:2,ax:6,az:4,sp:.27,ph:2},
{bx:155,bz:-2.5,ax:5,az:3.5,sp:.33,ph:1},{bx:174,bz:0,ax:5,az:5,sp:.3,ph:3},{bx:191,bz:1,ax:5,az:5,sp:.36,ph:.6}];
drones.forEach(d=>{d.p=new THREE.Vector3(d.bx,7,d.bz);d.dir=new THREE.Vector3(0,-1,0);d.lit=0;d.on=true;d.len=7;d.m=makeDrone()});
const spots=[0,1].map(()=>{const s=new THREE.SpotLight(0xff3a26,140,22,BA,.35,1.1);s.castShadow=true;s.shadow.mapSize.set(512,512);s.shadow.bias=-.002;scene.add(s,s.target);return s});

/* ================= ESTADO Y FÍSICA ================= */
const P={x:2,y:0,z:0,hw:.3,h:1.5,vx:0,vy:0,vz:0,on:false,yaw:0,yawT:0,t:0,climb:null,coy:0,buf:0,inv:0,grab:null,push:0,step:0};
const hounds=[{sx:25.2,sz:-7},{sx:27.2,sz:-6.6}].map(h=>Object.assign(h,{x:h.sx,y:0,z:h.sz,hw:.42,h:.95,vx:0,vy:0,vz:0,on:true,state:'sleep',yaw:Math.PI/2,lunge:0,lcd:0,bk:0,barkT:0,ot:0,blocked:0,run:0}));
hounds.forEach(h=>h.m=makeHound());
const K={f:0,b:0,l:0,r:0,j:0,a:0,jP:0,aP:0,cl:0,cr:0};
const joy={x:0,y:0};
const cam={yaw:0,pitch:.34,dist:8.5,tx:2,ty:1.3,tz:0,manual:0};
let state='title',T=0,sus=0,caughtT=0,fade=1,cp=0,snap=null,deaths=0,runT=0,endT=0,shake=0,released=false,door=0;

const boxOf=e=>({x0:e.x-e.hw,y0:e.y,z0:e.z-e.hw,x1:e.x+e.hw,y1:e.y+e.h,z1:e.z+e.hw});
const ov=(a,b)=>a.x0<b.x1&&a.x1>b.x0&&a.y0<b.y1&&a.y1>b.y0&&a.z0<b.z1&&a.z1>b.z0;
function world(ex){const a=cols.slice();for(const g of gates)a.push(gateBox(g));for(const c of crates)if(c!==ex){const b=boxOf(c);b.crate=c;a.push(b)}return a}
function moveE(e,ax,d,L){if(!d)return null;const b0=boxOf(e);e[ax]+=d;let hit=null;
for(const s of L){if(ov(b0,s))continue;const b=boxOf(e);if(!ov(b,s))continue;hit=s;
if(ax==='x')e.x=d>0?s.x0-e.hw:s.x1+e.hw;else if(ax==='z')e.z=d>0?s.z0-e.hw:s.z1+e.hw;else e.y=d>0?s.y0-e.h:s.y1}return hit}
function freeAt(e,x,y,z,L){const b={x0:x-e.hw,y0:y,z0:z-e.hw,x1:x+e.hw,y1:y+e.h,z1:z+e.hw};for(const s of L)if(ov(b,s))return false;return true}
function rayHit(o,d,maxT,L){for(const b of L){let t0=0,t1=maxT;for(const [a,a0,a1] of [['x','x0','x1'],['y','y0','y1'],['z','z0','z1']]){const dd=d[a],oo=o[a];
if(Math.abs(dd)<1e-8){if(oo<b[a0]||oo>b[a1]){t0=2;t1=1;break}continue}let ta=(b[a0]-oo)/dd,tb=(b[a1]-oo)/dd;if(ta>tb)[ta,tb]=[tb,ta];if(ta>t0)t0=ta;if(tb<t1)t1=tb;if(t0>t1)break}
if(t0<=t1&&t0<maxT)return t0}return -1}

function saveSnap(){snap={cp,crates:crates.map(c=>[c.x,c.y,c.z]),lever:lever.on}}
function resetHounds(){if(cp<=1){released=false;door=0;hounds.forEach(h=>{h.state='sleep';h.x=h.sx;h.z=h.sz;h.y=0;h.vx=h.vz=h.vy=0;h.yaw=Math.PI/2})}
else hounds.forEach((h,i)=>{h.state='chase';h.x=43;h.z=-3+i*5;h.y=0;h.vx=h.vz=h.vy=0})}
function respawn(){const c=cps[snap.cp];P.x=c.x;P.z=c.z;P.y=snap.cp===3?0:0;P.vx=P.vy=P.vz=0;P.climb=null;P.grab=null;P.inv=1.3;P.on=true;P.yaw=P.yawT=0;
crates.forEach((c,i)=>{[c.x,c.y,c.z]=snap.crates[i];c.vy=0});lever.on=snap.lever;sus=0;resetHounds();updGates(0,true);cam.yaw=0;cam.tx=P.x;cam.tz=P.z;cam.ty=P.y+1.3}
function restartAll(){crates=crate0.map(([x,y,z])=>({x,y,z,hw:CS/2,h:CS,vy:0,on:true}));syncCrateMeshes();lever.on=false;cp=0;saveSnap();deaths=0;runT=0;respawn();P.inv=0;fade=1;state='play';$('end').style.display='none';$('menu').style.display='none'}

function updGates(dt,now){
const onPlate=e=>Math.abs(e.x-plate.x)<plate.s/2+e.hw-.3&&Math.abs(e.z-plate.z)<plate.s/2+e.hw-.3&&Math.abs(e.y)<.05;
plate.down=crates.some(onPlate)||(P.on&&onPlate(P));
for(const g of gates){const tgt=g.kind==='plate'?(plate.down?1:0):(lever.on?1:0);if(now){g.open=tgt;continue}
let n=g.open+Math.sign(tgt-g.open)*Math.min(Math.abs(tgt-g.open),dt*(tgt>g.open?1.4:2.2));
if(n<g.open&&ov(gateBox({x:g.x,open:n}),boxOf(P)))n=g.open;g.open=n}}

function inputVec(){let f=(K.f?1:0)-(K.b?1:0)-joy.y,r=(K.r?1:0)-(K.l?1:0)+joy.x;const m=Math.hypot(f,r);if(m>1){f/=m;r/=m}
const cy=Math.cos(cam.yaw),sy=Math.sin(cam.yaw);return {x:cy*f-sy*r,z:sy*f+cy*r,m:Math.min(1,m)}}

function updPlayer(dt){
const iv=inputVec();
if(P.climb){const c=P.climb;c.t+=dt/c.d;const k=Math.min(1,c.t),ky=Math.min(1,k/.55),kx=Math.max(0,(k-.55)/.45);
P.y=c.y0+(c.y1-c.y0+.02)*(1-(1-ky)**2);P.x=c.x0+(c.x1-c.x0)*kx;P.z=c.z0+(c.z1-c.z0)*kx;if(k>=1){P.climb=null;P.on=true;P.vy=0;P.vx=P.vz=0}return}
let L=world(null);
if(K.aP&&P.on&&!P.grab){let best=null,bd=1.4;for(const c of crates){if(Math.abs(c.y-P.y)>.3)continue;const d=Math.max(Math.abs(c.x-P.x)-c.hw,Math.abs(c.z-P.z)-c.hw);if(d<bd&&d<.55){bd=d;best=c}}if(best){P.grab=best;P.gx=best.x-P.x;P.gz=best.z-P.z}}
if(!K.a||!P.on)P.grab=null;
const sp=P.grab?2.6:6.5,acc=P.on?14:5;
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
P.coy=P.on?.1:P.coy-dt;P.buf=K.jP?.14:P.buf-dt;
if(P.buf>0&&P.coy>0){P.vy=9.8;P.on=false;P.coy=0;P.buf=0;P.grab=null;sfx('jump')}
if(!K.j&&P.vy>4)P.vy=4;
P.vy=Math.max(P.vy-30*dt,-30);
const was=P.on;P.on=false;const s=moveE(P,'y',P.vy*dt,L);
if(s){if(P.vy<0){P.on=true;if(!was&&P.vy<-12)sfx('land')}P.vy=0}
if(!P.on&&iv.m>.35){for(const [ax,sg] of [['x',Math.sign(iv.x)],['z',Math.sign(iv.z)]]){if(Math.abs(ax==='x'?iv.x:iv.z)<.35)continue;const pr=Object.assign({},P);pr[ax]+=sg*.08;const b=boxOf(pr);const w=L.find(q=>ov(b,q));if(w){tryMantle(w,ax,sg,L);if(P.climb)break}}}
const hs=Math.hypot(P.vx,P.vz);
if(P.on&&hs>.6){P.t+=dt*hs/6.5;const st=Math.floor(P.t*2.2);if(st!==P.step){P.step=st;sfx('step')}}else if(P.on)P.t=0;
if(P.y<-6)caught('fall')}
function tryMantle(s,ax,sg,L){if(s.crate&&P.on)return;const top=s.y1,dh=top-P.y;
const ok=P.on?(dh>.42&&dh<=1.1):(dh>.15&&dh<=1.35);if(!ok)return;
let nx=P.x,nz=P.z;if(ax==='x')nx=sg>0?s.x0+P.hw+.06:s.x1-P.hw-.06;else nz=sg>0?s.z0+P.hw+.06:s.z1-P.hw-.06;
if(ax==='x'&&(s.x1-s.x0)<P.hw*2+.12)nx=(s.x0+s.x1)/2;if(ax==='z'&&(s.z1-s.z0)<P.hw*2+.12)nz=(s.z0+s.z1)/2;
if(!freeAt(P,nx,top+.01,nz,L)||!freeAt(P,P.x,top+.01,P.z,L.filter(q=>q!==s)))return;
P.climb={t:0,d:P.on?.3:.36,x0:P.x,y0:P.y,z0:P.z,x1:nx,y1:top,z1:nz};P.vx=P.vz=P.vy=0;P.buf=0;P.coy=0;P.grab=null;sfx('climb')}
function updCrates(dt){for(const c of crates){c.vy=Math.max(c.vy-30*dt,-30);const L=world(c);if(!P.climb&&c.y>=P.y+P.h-.2)L.push(boxOf(P));const was=c.on;c.on=false;
const s=moveE(c,'y',c.vy*dt,L);if(s){if(c.vy<0){c.on=true;if(!was&&c.vy<-8){sfx('thud');shake=Math.max(shake,.25)}}c.vy=0}
if(c.y<-8){const i=crates.indexOf(c);[c.x,c.y,c.z]=crate0[i];c.vy=0}}}

function updHounds(dt){
if(!released&&state==='play'&&P.x>KEN.trig){released=true;hounds.forEach((h,i)=>{h.state='wake';h.ot=-i*.2});sfx('growl');toastMsg('¡CORRE!',1.6)}
if(released)door=Math.min(1,door+dt*2.5);
const L=world(null);
for(const h of hounds){
if(h.state==='sleep')continue;
if(h.state==='wake'){h.ot+=dt;if(h.ot>.3){h.state='out';h.ot=0}continue}
if(h.state==='out'){h.ot+=dt;h.z+=dt*6;h.yaw=Math.PI/2;h.run=1;if(h.z>-3.8){h.state='chase'}continue}
const dxp=P.x-h.x,dzp=P.z-h.z,dist=Math.hypot(dxp,dzp);
h.lunge=Math.max(0,h.lunge-dt);h.lcd-=dt;
const spd=h.lunge>0?11.5:9.2,want=dist>.5?1:0;
const tvx=dxp/(dist||1)*spd*want,tvz=dzp/(dist||1)*spd*want;
const acc=h.on?7:1.5;h.vx+=(tvx-h.vx)*Math.min(1,dt*acc);h.vz+=(tvz-h.vz)*Math.min(1,dt*acc);
let bl=0;for(const [ax,d] of [['x',h.vx*dt],['z',h.vz*dt]]){const s=moveE(h,ax,d,L);if(s){if(h.on&&s.y1-h.y<=1.25){h.vy=8.8;h.on=false}else{bl++;if(ax==='x')h.vx*=.2;else h.vz*=.2}}}
h.blocked=bl>0&&Math.hypot(h.vx,h.vz)<2;
if(Math.hypot(h.vx,h.vz)>.5)h.yaw=Math.atan2(h.vz,h.vx);
if(h.on&&dist<3.2&&Math.abs(P.y-h.y)<.6&&h.lcd<=0){h.vy=6.5;h.on=false;h.lunge=.4;h.lcd=1.1;sfx('bark');h.barkT=.2}
h.vy=Math.max(h.vy-30*dt,-30);h.on=false;const sy=moveE(h,'y',h.vy*dt,L);if(sy){if(h.vy<0)h.on=true;h.vy=0}
if(h.y<-6){h.x=43;h.z=0;h.y=0;h.vy=0}
h.run=Math.min(1,Math.hypot(h.vx,h.vz)/9.2);h.bk-=dt;h.barkT=Math.max(0,h.barkT-dt);
if(dist<22&&h.bk<=0){h.bk=(h.blocked?.5:.9)+Math.random()*.6;h.barkT=.2;sfx('bark')}
if(state==='play'&&P.inv<=0&&!P.climb&&dist<.95&&P.y-h.y<.9&&h.y-P.y<.9)caught('hound')}}

const tmpV=new THREE.Vector3();
function updDrones(dt){const L=world(null);let lit=false;
for(const d of drones){d.on=Math.abs(d.bx-P.x)<34;if(!d.on)continue;
const t=T*d.sp+d.ph;d.p.set(d.bx+d.ax*Math.sin(t),7+Math.sin(T*1.7+d.ph)*.15,d.bz+d.az*Math.sin(t*.73+1.3));
const tx=d.p.x+Math.sin(T*.9+d.ph)*2.6,tz=d.p.z+Math.cos(T*1.15+d.ph)*2.6;d.dir.set(tx-d.p.x,-d.p.y,tz-d.p.z).normalize();
d.len=Math.min(16,d.p.y/(-d.dir.y));
d.lit=0;if(P.inv>0||state!=='play')continue;
for(const hh of [.3,.9,1.4]){tmpV.set(P.x-d.p.x,P.y+hh-d.p.y,P.z-d.p.z);const dist=tmpV.length();if(dist>16)continue;tmpV.divideScalar(dist);
if(tmpV.dot(d.dir)<Math.cos(BA))continue;
if(rayHit({x:d.p.x,y:d.p.y,z:d.p.z},{x:tmpV.x,y:tmpV.y,z:tmpV.z},dist-.1,L)<0){d.lit=1;lit=true;break}}}
if(state==='play'){sus=lit?Math.min(1,sus+dt*2.2):Math.max(0,sus-dt*.9);if(sus>=1)caught('seen')}}

function caught(why){if(state!=='play')return;state='caught';caughtT=0;deaths++;shake=why==='fall'?.15:.5;sfx(why==='seen'?'alarm':why==='hound'?'bark':'fall');P.vx=P.vz=0;
buzz([70,40,90]);toastMsg(why==='seen'?'TE VIERON':why==='hound'?'TE ALCANZARON':'CAÍSTE',1.2)}

/* ================= AUDIO ================= */
let AC=null,alarmG=null,master=null,lastBark=0;
function audio(){if(AC)return;try{AC=new (window.AudioContext||window.webkitAudioContext)();master=AC.createGain();master.gain.value=.7;master.connect(AC.destination);
const b=AC.createBuffer(1,AC.sampleRate*3,AC.sampleRate),d=b.getChannelData(0);let l=0;for(let i=0;i<d.length;i++){l=(l+.02*(Math.random()*2-1))/1.02;d[i]=l*3}
const n=AC.createBufferSource();n.buffer=b;n.loop=true;const f=AC.createBiquadFilter();f.type='lowpass';f.frequency.value=380;const g=AC.createGain();g.gain.value=.22;n.connect(f).connect(g).connect(master);n.start();
const hum=AC.createOscillator();hum.type='sawtooth';hum.frequency.value=55;const hf=AC.createBiquadFilter();hf.type='lowpass';hf.frequency.value=120;const hg=AC.createGain();hg.gain.value=.03;hum.connect(hf).connect(hg).connect(master);hum.start();
const o=AC.createOscillator();o.type='square';o.frequency.value=660;alarmG=AC.createGain();alarmG.gain.value=0;o.connect(alarmG).connect(master);o.start()}catch(e){AC=null}}
function noise(len,freq,gain,type){const b=AC.createBuffer(1,AC.sampleRate*len,AC.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length)**2;
const s=AC.createBufferSource();s.buffer=b;const f=AC.createBiquadFilter();f.type=type||'lowpass';f.frequency.value=freq;f.Q.value=type==='bandpass'?4:1;const g=AC.createGain();g.gain.value=gain;s.connect(f).connect(g).connect(master);s.start()}
function sfx(k){if(!AC)return;try{const t=AC.currentTime;
if(k==='step')return noise(.07,900,.25);if(k==='land')return noise(.1,600,.6);if(k==='climb')return noise(.1,700,.4);if(k==='thud')return noise(.25,200,.8);
if(k==='bark'){if(t-lastBark<.18)return;lastBark=t;noise(.12,750,1.4,'bandpass');const o=AC.createOscillator(),g=AC.createGain();o.type='sawtooth';o.frequency.setValueAtTime(260,t);o.frequency.exponentialRampToValueAtTime(140,t+.12);g.gain.setValueAtTime(.09,t);g.gain.exponentialRampToValueAtTime(.001,t+.14);o.connect(g).connect(master);o.start(t);o.stop(t+.15);return}
const o=AC.createOscillator(),g=AC.createGain();o.connect(g).connect(master);
if(k==='growl'){o.type='sawtooth';o.frequency.setValueAtTime(70,t);o.frequency.linearRampToValueAtTime(95,t+.6);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.14,t+.15);g.gain.linearRampToValueAtTime(0,t+.8);o.stop(t+.8)}
if(k==='jump'){o.type='triangle';o.frequency.setValueAtTime(220,t);o.frequency.exponentialRampToValueAtTime(330,t+.08);g.gain.setValueAtTime(.06,t);g.gain.exponentialRampToValueAtTime(.001,t+.12);o.stop(t+.13)}
if(k==='alarm'){o.type='sawtooth';o.frequency.setValueAtTime(900,t);o.frequency.linearRampToValueAtTime(300,t+.9);g.gain.setValueAtTime(.12,t);g.gain.linearRampToValueAtTime(0,t+1);o.stop(t+1)}
if(k==='fall'){o.type='sine';o.frequency.setValueAtTime(300,t);o.frequency.exponentialRampToValueAtTime(60,t+.8);g.gain.setValueAtTime(.12,t);g.gain.linearRampToValueAtTime(0,t+.8);o.stop(t+.8)}
if(k==='click'||k==='cp'){o.type='sine';o.frequency.setValueAtTime(k==='cp'?520:180,t);if(k==='cp')o.frequency.setValueAtTime(780,t+.12);g.gain.setValueAtTime(.08,t);g.gain.exponentialRampToValueAtTime(.001,t+.3);o.stop(t+.3)}
o.start(t)}catch(e){}}

/* ================= TAMAÑO Y CALIDAD ================= */
function fit(){const r=area.getBoundingClientRect();if(!r.width||!r.height)return;
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,HQ?1.5:1));renderer.setSize(r.width,r.height,false);composer.setPixelRatio(renderer.getPixelRatio());composer.setSize(r.width,r.height);bloom.resolution.set(r.width/2,r.height/2);
camera.aspect=r.width/r.height;camera.fov=camera.aspect<1?70:55;camera.updateProjectionMatrix()}
const ro=new ResizeObserver(fit);ro.observe(area);fit();
function setQ(hq){HQ=hq;$('q').textContent=hq?'Calidad alta':'Calidad baja';bloom.enabled=hq;spots.forEach(s=>s.castShadow=hq);sunL.shadow.mapSize.set(hq?2048:1024,hq?2048:1024);if(sunL.shadow.map){sunL.shadow.map.dispose();sunL.shadow.map=null}
scene.traverse(o=>{if(o.material)o.material.needsUpdate=true});fit()}

/* ================= BUCLE ================= */
let hintTxt='',toastT=0;
function toastMsg(t,s){$('toast').textContent=t;toastT=s}
function update(dt){T+=dt;
if(state==='play'){runT+=dt;P.inv=Math.max(0,P.inv-dt);for(let i=0;i<2;i++){updPlayer(dt/2);updCrates(dt/2)}
if(K.aP&&P.on&&!lever.on&&Math.hypot(P.x-lever.x,P.z-lever.z)<1.7){lever.on=true;sfx('click');buzz(25);toastMsg('SE ABRE LA COMPUERTA',2)}
updGates(dt);for(let i=cp+1;i<cps.length;i++)if(P.x>cps[i].x+.5){cp=i;saveSnap();toastMsg('PUNTO DE CONTROL',1.6);sfx('cp')}
if(P.x>EXIT){state='end';endT=0}}
if(state==='caught'){caughtT+=dt;updCrates(dt);if(caughtT>1.3){respawn();state='play';fade=1}}
if(state==='end'){endT+=dt;if(endT>1.4&&$('end').style.display!=='grid'){const m=Math.floor(runT/60),s=Math.floor(runT%60);$('etxt').textContent=`Tiempo ${m}:${String(s).padStart(2,'0')} · Veces atrapado ${deaths}`;$('end').style.display='grid'}}
if(state!=='title')updHounds(dt);updDrones(dt);
lever.ang+=((lever.on?.6:-.6)-lever.ang)*Math.min(1,dt*10);
// cámara con teclas
if(K.cl)cam.yaw-=dt*1.8,cam.manual=1.5;if(K.cr)cam.yaw+=dt*1.8,cam.manual=1.5;
cam.manual=Math.max(0,cam.manual-dt);
if(state==='play'&&cam.manual<=0){const hs=Math.hypot(P.vx,P.vz);if(hs>2&&!P.grab){const ty=Math.atan2(P.vz,P.vx);let d=ty-cam.yaw;d=Math.atan2(Math.sin(d),Math.cos(d));if(Math.abs(d)<2.4)cam.yaw+=d*Math.min(1,dt*.7)}}
shake=Math.max(0,shake-dt*1.5);fade=Math.max(0,fade-dt*1.5);toastT-=dt;
if(alarmG)alarmG.gain.setTargetAtTime(sus>0&&state==='play'?.025*(Math.sin(T*30)>0?1:0)*sus:0,AC.currentTime,.01);
K.jP=K.aP=0}

const lerpA=(a,b,k)=>{let d=b-a;d=Math.atan2(Math.sin(d),Math.cos(d));return a+d*k};
const camL=cols;
function sync(dt){
// cámara orbital
const tx=state==='title'?2+Math.sin(T*.25)*.8:P.x,ty=(state==='title'?0:P.y)+1.3,tz=state==='title'?0:P.z;
const k=Math.min(1,dt*(state==='caught'?1.5:7));cam.tx+=(tx-cam.tx)*k;cam.ty+=(ty-cam.ty)*Math.min(1,dt*4);cam.tz+=(tz-cam.tz)*k;
if(state==='title')cam.yaw=-.5+Math.sin(T*.15)*.3;
const cp_=Math.cos(cam.pitch),dir={x:-Math.cos(cam.yaw)*cp_,y:Math.sin(cam.pitch),z:-Math.sin(cam.yaw)*cp_};
let dist=cam.dist;const o={x:cam.tx,y:cam.ty,z:cam.tz};const h=rayHit(o,dir,dist,camL);if(h>=0)dist=Math.max(1.2,h-.35);
const sx=(Math.random()-.5)*shake,sy=(Math.random()-.5)*shake;
camera.position.set(o.x+dir.x*dist+sx,o.y+dir.y*dist+sy,o.z+dir.z*dist);camera.lookAt(o.x,o.y+.2,o.z);
sunL.position.set(cam.tx+18,34,cam.tz+14);sunL.target.position.set(cam.tx,0,cam.tz);skyDome.position.set(cam.tx,0,cam.tz);
// jugador
const hs=Math.hypot(P.vx,P.vz),run=P.on&&hs>.6,ph=P.t*Math.PI*2.2;
player.position.set(P.x,P.y,P.z);P.yaw=lerpA(P.yaw,P.yawT,Math.min(1,dt*12));player.rotation.y=-P.yaw;
player.visible=!(P.inv>0&&Math.sin(T*30)>0&&state==='play')&&!(state==='end'&&endT>.6);
let la=0,lb=0;if(P.climb){la=-.9;lb=.3}else if(!P.on){la=.6;lb=-.5}else if(run){la=Math.sin(ph)*.8*Math.min(1,hs/5);lb=-la}
legs[0].rotation.z+=(la-legs[0].rotation.z)*Math.min(1,dt*20);legs[1].rotation.z+=(lb-legs[1].rotation.z)*Math.min(1,dt*20);
pb.position.y=run?Math.abs(Math.sin(ph))*.06:0;pb.rotation.z=run?-.08*Math.min(1,hs/5):(P.grab||P.push)?-.18:0;
arm.rotation.z=P.climb?2.6:(P.grab||P.push)?1.3:-.2+Math.sin(T*3)*.08-hs/40;lantern.rotation.z=-arm.rotation.z*.9;
lampL.intensity=7+Math.sin(T*13)*.6+Math.sin(T*7.3)*.5;
// sombra circular bajo el jugador
{const r=rayHit({x:P.x,y:P.y+.1,z:P.z},{x:0,y:-1,z:0},20,world(null));blob.visible=r>=0;if(r>=0){blob.position.set(P.x,P.y+.1-r+.02,P.z);const s=Math.max(.3,1-r*.12);blob.scale.set(s,s,s)}}
crates.forEach((c,i)=>crateMeshes[i]&&crateMeshes[i].position.set(c.x,c.y+CS/2,c.z));
gates.forEach(g=>{g.mesh.position.y=3+g.open*5.4;g.lamp.material.emissive.setHex(g.open>.5?0x3fa7ae:0xc0412f)});
plateMesh.material.emissiveIntensity=plate.down?2.5:0;plateMesh.position.y=plate.down?.02:.06;
leverPiv.rotation.z=-lever.ang;leverKnob.material.emissive.setHex(lever.on?0x3fa7ae:0xc0412f);leverHalo.material.color.setHex(lever.on?0x3fa7ae:0xff5030);leverHalo.material.opacity=lever.on?.3:.35+.2*Math.sin(T*5);
kDoor.position.y=door*2.2;
// sabuesos
for(const h of hounds){const m=h.m;m.g.position.set(h.x,h.y,h.z);m.g.rotation.y=-h.yaw;
if(h.state==='sleep'||h.state==='wake'){const w=h.state==='wake';m.b.position.y=w?-.1:-.32+Math.sin(T*1.6+m.ph)*.015;m.lg.forEach((L,i)=>L.rotation.z=w?0:(i<2?1.35:-1.35));m.hd.rotation.z=w?.2:-.35;m.jaw.rotation.z=w?-.4:0;m.tail.rotation.z=-.2;continue}
const r=h.state==='out'?1:Math.min(1,h.run+(h.on?0:.5));m.ph+=dt*(4+r*14);
m.b.position.y=h.on?Math.abs(Math.sin(m.ph))*.07*r:.05;m.b.rotation.z=h.on?Math.sin(m.ph)*.08*r:h.vy/40;
m.lg.forEach((L,i)=>{const front=i<2,off=i%2?.4:0;L.rotation.z=h.on?Math.sin(m.ph+(front?0:Math.PI)+off)*.75*r:(front?-.9:.9)});
m.hd.rotation.z=h.blocked?.3+Math.sin(T*8)*.05:.05;m.jaw.rotation.z=-(h.barkT>0?.55:.08);m.tail.rotation.z=.4+Math.sin(T*12)*.25}
// vigías
const vis=drones.filter(d=>d.on).sort((a,b)=>Math.hypot(a.p.x-P.x,a.p.z-P.z)-Math.hypot(b.p.x-P.x,b.p.z-P.z));
spots.forEach((s,i)=>{const d=vis[i];if(!d){s.intensity=0;return}s.intensity=140+(d.lit?sus*120:0);s.position.copy(d.p);s.position.y-=.3;s.target.position.set(d.p.x+d.dir.x*d.len,0,d.p.z+d.dir.z*d.len)});
for(const d of drones){const m=d.m;m.g.visible=m.beam.visible=m.spot.visible=d.on;if(!d.on)continue;
m.g.position.copy(d.p);m.g.rotation.set(d.dir.z*.5,0,-d.dir.x*.5);m.rot.forEach((r,i)=>r.rotation.y+=dt*40*(i%2?1:-1));
m.beam.position.copy(d.p);m.beam.position.y-=.25;m.beam.quaternion.setFromUnitVectors(tmpV.set(0,-1,0),d.dir);m.beam.scale.setScalar(d.len/BL);
const al=state==='caught'?1:d.lit*sus;m.bm.uniforms.uK.value=.45+al*.9;
m.spot.position.set(d.p.x+d.dir.x*d.len,.08,d.p.z+d.dir.z*d.len);const sc=Math.tan(BA)*d.len*2.6;m.spot.scale.set(sc,sc,1);m.spot.material.opacity=.45+al*.4}
// ambiente
for(const sp of smokeSpr){const {s,i}=sp.userData,q=(T*.04+i/4+s.p)%1;sp.position.set(s.x+q*10,s.y+q*18,s.z);const sc=4+q*14;sp.scale.set(sc,sc,1)}
const a=ashG.attributes.position.array;for(let i=0;i<ashN;i++){let x=a[i*3],y=a[i*3+1];y-=dt*(.5+(i%7)*.12);x+=Math.sin(T*.7+i)*.01-dt*.3;if(y<0)y+=14;if(x<cam.tx-20)x+=40;if(x>cam.tx+20)x-=40;a[i*3]=x;a[i*3+1]=y}ashG.attributes.position.needsUpdate=true;
// HUD
const hh=state==='play'?hints.find(q=>P.x>=q[0]&&P.x<q[1]&&(q[0]!==30||released)&&(q[0]!==21||!released)):null;
if(hh&&hh[2]!==hintTxt){hintTxt=hh[2];$('hint').textContent=hintTxt}$('hint').style.opacity=hh?1:0;
$('det').style.opacity=sus>0&&state==='play'?1:0;$('det').querySelector('i').style.width=sus*100+'%';
$('toast').style.opacity=toastT>0?1:0;
let f=fade;if(state==='caught')f=Math.max(f,Math.min(1,caughtT/1.1)*.95);if(state==='end')f=0;$('fade').style.opacity=f}

let last=performance.now(),fpsAcc=0,fpsN=0,autoQ=false;
function loop(now){const raw=(now-last)/1000;const dt=Math.min(1/30,raw);last=now;update(dt);sync(dt);composer.render();
if(state==='play'&&!autoQ&&HQ){fpsAcc+=raw;fpsN++;if(fpsN===180){autoQ=true;if(fpsAcc/fpsN>1/38){setQ(false);toastMsg('CALIDAD BAJA',2)}}}
requestAnimationFrame(loop)}

/* ================= ENTRADA ================= */
function start(){buzz(12);audio();if(AC&&AC.state==='suspended')AC.resume();if(state==='title'||state==='end')restartAll()}
const km={KeyW:'f',ArrowUp:'f',KeyS:'b',ArrowDown:'b',KeyA:'l',ArrowLeft:'l',KeyD:'r',ArrowRight:'r',Space:'j',KeyE:'a',ShiftLeft:'a',ShiftRight:'a',KeyX:'a',KeyQ:'cl',KeyC:'cr'};
addEventListener('keydown',e=>{if((state==='title'&&!$('go').hidden)||(state==='end'&&endT>1.6)){if(e.code==='Space'||e.code==='Enter'){start();e.preventDefault()}return}
if(e.code==='KeyP'&&state==='play'){respawn();fade=.6;return}
const k=km[e.code];if(!k)return;e.preventDefault();if(e.repeat)return;K[k]=1;if(k==='j')K.jP=1;if(k==='a')K.aP=1});
addEventListener('keyup',e=>{const k=km[e.code];if(k)K[k]=0});
$('go').addEventListener('click',start);$('again').addEventListener('click',start);
// arrastre de cámara con mouse
let drag=null;
cv.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')return;drag={x:e.clientX,y:e.clientY,id:e.pointerId};try{cv.setPointerCapture(e.pointerId)}catch(_){}});
cv.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;cam.yaw+=(e.clientX-drag.x)*.006;cam.pitch=Math.max(.06,Math.min(1.1,cam.pitch+(e.clientY-drag.y)*.004));drag.x=e.clientX;drag.y=e.clientY;cam.manual=1.5});
cv.addEventListener('pointerup',()=>drag=null);cv.addEventListener('pointercancel',()=>drag=null);
cv.addEventListener('wheel',e=>{cam.dist=Math.max(4,Math.min(13,cam.dist+e.deltaY*.01));e.preventDefault()},{passive:false});
// táctil: joystick a la izquierda, cámara a la derecha
const tz=$('touch'),joyEl=$('joy'),knob=$('knob');let jp=null,cpnt=null;
tz.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;e.preventDefault();const r=tz.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
if(x<r.width*.45&&!jp){jp={id:e.pointerId,ox:x,oy:y};joyEl.style.display='block';joyEl.style.left=x-60+'px';joyEl.style.top=y-60+'px';knob.style.transform='';$('joyhint').style.display='none'}
else if(!cpnt)cpnt={id:e.pointerId,x:e.clientX,y:e.clientY};try{tz.setPointerCapture(e.pointerId)}catch(_){}});
tz.addEventListener('pointermove',e=>{const r=tz.getBoundingClientRect();
if(jp&&e.pointerId===jp.id){let dx=e.clientX-r.left-jp.ox,dy=e.clientY-r.top-jp.oy;const m=Math.hypot(dx,dy);if(m>50){dx*=50/m;dy*=50/m}knob.style.transform=`translate(${dx}px,${dy}px)`;joy.x=dx/50;joy.y=dy/50;if(Math.hypot(joy.x,joy.y)<.15)joy.x=joy.y=0}
if(cpnt&&e.pointerId===cpnt.id){cam.yaw+=(e.clientX-cpnt.x)*.008;cam.pitch=Math.max(.06,Math.min(1.1,cam.pitch+(e.clientY-cpnt.y)*.005));cpnt.x=e.clientX;cpnt.y=e.clientY;cam.manual=1.5}});
const tend=e=>{if(jp&&e.pointerId===jp.id){jp=null;joy.x=joy.y=0;joyEl.style.display='none'}if(cpnt&&e.pointerId===cpnt.id)cpnt=null};
tz.addEventListener('pointerup',tend);tz.addEventListener('pointercancel',tend);tz.addEventListener('lostpointercapture',tend);
for(const b of document.querySelectorAll('#btns button')){const k=b.dataset.k;
b.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(state!=='play')return;try{b.setPointerCapture(e.pointerId)}catch(_){}K[k]=1;if(k==='j')K.jP=1;if(k==='a')K.aP=1;b.classList.add('on');buzz(10)});
const off=()=>{K[k]=0;b.classList.remove('on')};b.addEventListener('pointerup',off);b.addEventListener('pointercancel',off);b.addEventListener('lostpointercapture',off);b.addEventListener('contextmenu',e=>e.preventDefault())}
$('vib').textContent=VIB?'Vibración: sí':'Vibración: no';
$('vib').addEventListener('click',e=>{e.currentTarget.blur();VIB=!VIB;try{localStorage.setItem('ceniza-vib',VIB?'1':'0')}catch(_){}e.currentTarget.textContent=VIB?'Vibración: sí':'Vibración: no';buzz(15)});
$('rst').addEventListener('click',e=>{e.currentTarget.blur();buzz(12);if(state==='play'){respawn();fade=.6}});
$('q').addEventListener('click',e=>{e.currentTarget.blur();buzz(12);autoQ=true;setQ(!HQ)});
addEventListener('blur',()=>{for(const k in K)K[k]=0;joy.x=joy.y=0});

crates=crate0.map(([x,y,z])=>({x,y,z,hw:CS/2,h:CS,vy:0,on:true}));syncCrateMeshes();saveSnap();
renderer.compile(scene,camera);
$('mtxt').textContent='Escapa de los sabuesos y cruza la fábrica sin que los vigías te vean';$('go').hidden=false;fade=0;
requestAnimationFrame(loop);
if('serviceWorker' in navigator&&!window.Capacitor)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
