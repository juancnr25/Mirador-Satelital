// Escenario: el paseo sobre el abismo, columnas, arcadas en capas, torres, estatuas y detalles.
// Todo lo fijo se fusiona por material y por tramo para que cueste pocas llamadas de dibujo.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {boxUV,worldPatch} from './gfx.js';
import {makeSky,makeAbyss,makeFires,makeGrass,makePools,makeWeather,time} from './fx.js';

class Batch{
constructor(scene){this.scene=scene;this.map=new Map();this.meshes=[]}
add(geo,mat,x,y,z,o={}){
const g=geo.index?geo.toNonIndexed():geo.clone();
const e=new THREE.Euler(o.rx||0,o.ry||0,o.rz||0),m=new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(e),new THREE.Vector3(o.s||o.sx||1,o.s||o.sy||1,o.s||o.sz||1));
g.applyMatrix4(m);for(const k of Object.keys(g.attributes))if(k!=='position'&&k!=='normal')g.deleteAttribute(k);if(!g.attributes.normal)g.computeVertexNormals();boxUV(g,0,0,0,o.uv||3);
const span=o.span||48,ch=Math.floor(x/span),key=mat.uuid+'|'+!!o.cast+'|'+span+'|'+ch+'|'+!!o.keep;let en=this.map.get(key);
if(!en){en={mat,cast:!!o.cast,recv:o.recv!==false,cx:(ch+.5)*span,keep:!!o.keep,geos:[]};this.map.set(key,en)}en.geos.push(g)}
build(){for(const e of this.map.values()){const g=mergeGeometries(e.geos,false);e.geos.forEach(x=>x.dispose());if(!g)continue;g.computeBoundingSphere();
const m=new THREE.Mesh(g,e.mat);m.castShadow=e.cast;m.receiveShadow=e.recv;m.matrixAutoUpdate=false;m.userData={nomerge:true,cx:e.cx,keep:e.keep};this.scene.add(m);this.meshes.push(m)}this.map.clear()}}

function archShape(w,h,p,spring){const s=new THREE.Shape();s.moveTo(0,0);s.lineTo(p,0);s.lineTo(p,spring);
const r=(w-2*p)/2;s.absarc(w/2,spring,r,Math.PI,0,true);s.lineTo(w-p,0);s.lineTo(w,0);s.lineTo(w,h);s.lineTo(0,h);s.lineTo(0,0);return s}
const arches=new Map();
function arch(w,h,p,spring,depth,seg){const k=[w,h,p,spring,depth,seg].join();let g=arches.get(k);if(!g){g=new THREE.ExtrudeGeometry(archShape(w,h,p,spring),{depth,bevelEnabled:false,curveSegments:seg}).translate(-w/2,0,-depth/2);arches.set(k,g)}return g}
const boxes=new Map();
function box(w,h,d,r){const k=[w,h,d,r].join();let g=boxes.get(k);if(!g){g=r?new RoundedBoxGeometry(w,h,d,1,r):new THREE.BoxGeometry(w,h,d);boxes.set(k,g)}return g}
function rock(r,rnd){const g=new THREE.IcosahedronGeometry(r,0),p=g.attributes.position,seen=new Map();
for(let i=0;i<p.count;i++){const k=p.getX(i).toFixed(3)+','+p.getY(i).toFixed(3)+','+p.getZ(i).toFixed(3);let s=seen.get(k);if(!s){s=[.65+rnd()*.6,.5+rnd()*.45,.65+rnd()*.6];seen.set(k,s)}p.setXYZ(i,p.getX(i)*s[0],p.getY(i)*s[1],p.getZ(i)*s[2])}
g.computeVertexNormals();return g}
function brokenShaft(r,h,rnd){const g=new THREE.CylinderGeometry(r*.94,r,h,10,1,false),p=g.attributes.position;
for(let i=0;i<p.count;i++)if(p.getY(i)>h/2-.01){const a=Math.atan2(p.getZ(i),p.getX(i));p.setY(i,p.getY(i)+Math.sin(a*2+r*9+h)*.45+Math.sin(a*5+h)*.2)}g.computeVertexNormals();return g.translate(0,h/2,0)}

export function buildDecor(c){
const {scene,look,CF,LEND,ZW,walk,rnd,groundAt,cols,halo,roosts,tex,glowTex,shaftTex,bannerTex,campaign}=c;
const B=new Batch(scene);
const surf=(color,map,o)=>new THREE.MeshStandardMaterial(Object.assign({color,map:map.map,normalMap:map.normalMap,roughness:.9,metalness:0},o||{}));
const scale=new THREE.Vector2(1.15,1.15);
const stone=worldPatch(surf(CF.arch,tex.wall,{normalScale:scale}),{key:'arch',dust:look.dust,acc:look.acc*.8});
const trimS=worldPatch(surf(CF.stone,tex.wall,{normalScale:scale}),{key:'trim',dust:look.dust,acc:look.acc*.7,wet:look.wet*.6});
const iron=surf(0x3a302a,tex.metal,{roughness:.5,metalness:.7});
const bronze=surf(0xb8862e,tex.metal,{roughness:.35,metalness:.85,emissive:0x3a2408});
const mid=new THREE.MeshLambertMaterial({color:new THREE.Color(CF.arch).multiplyScalar(1.05),map:tex.wall.map});
const far=new THREE.MeshLambertMaterial({color:CF.far,map:tex.wall.map});
const void_=new THREE.MeshLambertMaterial({color:0x100a06});
const lit=new THREE.MeshBasicMaterial({color:new THREE.Color(look.glow).multiplyScalar(1.9)});
const fires=[],pools=[],grass=[],banners=[];
const onWalk=(x,pad=0)=>walk.some(([a,b])=>x>a+pad&&x<b-pad);

/* --- el paseo: borde de sillería, baranda de hierro y pilares que lo sostienen --- */
for(const [a,b] of walk)for(const s of [1,-1]){
for(let x=a;x<b-.01;x+=4){const w=Math.min(4,b-x),cx=x+w/2;
B.add(box(w,.42,.86,.07),trimS,cx,-.04,s*8.93,{cast:false});
B.add(box(w,2.5,.5,0),stone,cx,-1.5,s*8.72);
B.add(box(w,.3,.7,.06),trimS,cx,-2.85,s*8.85)}
for(let x=a+.3;x<b-.1;x+=1.9){const broken=rnd()<.07;
B.add(box(.17,1.14,.17,.03),iron,x,broken?.45:.72,s*9.02,{rz:broken?(rnd()-.5)*.9:0});
if(broken)continue;B.add(new THREE.OctahedronGeometry(.13,0),bronze,x,1.4,s*9.02,{sy:1.5});
const w=Math.min(1.9,b-x-.1);if(w>.5&&rnd()>.06){B.add(box(w,.08,.08,0),iron,x+w/2,1.18,s*9.02);B.add(box(w,.06,.06,0),iron,x+w/2,.52,s*9.02);
B.add(box(.05,.66,.05,0),iron,x+w*.33,.85,s*9.02);B.add(box(.05,.66,.05,0),iron,x+w*.66,.85,s*9.02)}}}
for(const [a,b] of walk)for(let x=a+1.2;x<b-.6;x+=12){for(const z of [6.4,-6.4])B.add(box(1.5,21,1.5,.12),stone,x,-13.4,z);
B.add(arch(11,5,.7,.6,1.2,8),stone,x+6<b?x+6:x,-7.6,6.4);B.add(arch(11,5,.7,.6,1.2,8),stone,x+6<b?x+6:x,-7.6,-6.4)}

/* --- columnas junto al paseo: unas enteras con capitel, otras partidas --- */
const column=(x,z,h,broken)=>{
B.add(box(1.9,.9,1.9,.12),trimS,x,-.35,z);B.add(new THREE.CylinderGeometry(.7,.82,23,10),stone,x,-12.3,z);
if(broken){B.add(brokenShaft(.66,h,rnd),stone,x,0,z,{cast:true});B.add(new THREE.CylinderGeometry(.64,.66,1.1,10),stone,x+1.6,.25,z+(z>0?.3:-.3),{rx:Math.PI/2,ry:rnd()*3});return}
B.add(new THREE.CylinderGeometry(.6,.68,h,10),stone,x,h/2,z,{cast:true});
B.add(new THREE.TorusGeometry(.67,.1,5,14),trimS,x,.55,z,{rx:Math.PI/2});B.add(new THREE.TorusGeometry(.63,.09,5,14),trimS,x,h-.45,z,{rx:Math.PI/2});
B.add(box(1.5,.32,1.5,.07),trimS,x,h+.12,z);B.add(box(1.9,.4,1.9,.09),trimS,x,h+.46,z)};
for(let i=0,x=-6;x<LEND+4;x+=8,i++)for(const s of [1,-1]){
const bannerHere=x>=2&&(x-2)%16===0&&((((x-2)/16)+(s>0?0:1))%2===0);
const bx=bannerHere?x:x,broken=!bannerHere&&rnd()<.42,h=bannerHere?11.4:broken?1.8+rnd()*4.5:7+rnd()*5.5;
column(bx,s*10.5,h,broken);
if(!broken&&rnd()<.38)B.add(arch(8,3.4,.55,.2,1.1,10),stone,bx+4,h+.66,s*10.5);
if(bannerHere)banners.push({x:bx,z:s*9.7,s})}
// cornisas y vigas donde anidan los murciélagos
const beamX=[...new Set(roosts.map(r=>Math.round(r[0])))];
for(const x of beamX){B.add(box(.8,.7,ZW*2+5,.08),iron,x,13.05,0,{cast:false});for(const s of [1,-1]){B.add(new THREE.CylinderGeometry(.55,.7,36,9),stone,x,-5,s*11.2);B.add(box(1.6,.5,1.6,.08),trimS,x,13.2,s*11.2)}}

/* --- puentes que cruzan por arriba, con cadenas --- */
const link=new THREE.TorusGeometry(.17,.045,4,8);
const chain=(x,y,z,n)=>{for(let i=0;i<n;i++)B.add(link,iron,x,y-i*.27,z,{ry:i%2?Math.PI/2:0,sy:1.25,recv:false})};
for(let x=30;x<LEND+20;x+=56){B.add(arch(25,5.2,1.1,.3,2.6,16),mid,x,13.8,0,{ry:Math.PI/2});B.add(box(3.4,.5,27,.1),trimS,x,19.2,0);
for(const s of [1,-1])B.add(new THREE.CylinderGeometry(.9,1.15,40,9),stone,x,-5.4,s*13.2);
for(const z of [-9.4,9.6])chain(x,14.6,z,10+(rnd()*14|0))}

/* --- arcadas en capas: media distancia, lejana y torres del horizonte --- */
const win=new THREE.PlaneGeometry(.55,1.15);
const tier=(x,y,z,s,w,h,p,spring,d,mat,seg,span)=>{B.add(arch(w,h,p,spring,d,seg),mat,x,y,z,{span});B.add(box(w+.1,.5,d+.7,0),mat,x,y+h+.22,z,{span});
B.add(box(p*1.5,.35,d+.4,0),mat,x-w/2+.01,y+spring-.1,z,{span})};
for(const s of [1,-1])for(let x=-52;x<LEND+68;x+=8){const z=s*(22+((Math.floor((x+52)/40)%2)?2.5:0));
for(let t=0;t<5;t++){const y=-23+t*8.45;if((t===3&&rnd()<.2)||(t===4&&rnd()<.66)){if(rnd()<.55)B.add(brokenShaft(.75,1+rnd()*3.5,rnd),mid,x-4,y,z,{span:64});continue}
tier(x,y,z,s,8,8,.95,3.9,1.8,mid,8,64);
if(rnd()<.16)B.add(win,lit,x+(rnd()-.5)*3,y+6.9,z-s*.93,{ry:s>0?Math.PI:0,span:64});
if(t<3&&rnd()<.22)B.add(box(5,6.4,.3,0),void_,x,y+3.2,z+s*.5,{span:64})}}
for(const s of [1,-1])for(let x=-70;x<LEND+90;x+=14){const z=s*46;for(let t=0;t<4;t++){const y=-27+t*13.6;if(t===3&&rnd()<.55)continue;tier(x+7,y,z,s,14,13,1.7,6.4,3,far,6,112)}}
for(const s of [1,-1])for(let x=-90;x<LEND+130;x+=15+rnd()*19){const z=s*(72+rnd()*55),w=4+rnd()*5,h=38+rnd()*46;
B.add(box(w,h,w,0),far,x,h/2-25,z,{span:160,keep:true});B.add(box(w*1.28,1.6,w*1.28,0),far,x,h-25,z,{span:160,keep:true});
B.add(new THREE.ConeGeometry(w*.66,6+rnd()*9,4),far,x,h-20,z,{ry:Math.PI/4,span:160,keep:true});
for(let k=0;k<3;k++)if(rnd()<.6)B.add(win,lit,x+(rnd()-.5)*w*.6,h-28-k*5-rnd()*3,z-s*(w/2+.05),{ry:s>0?Math.PI:0,sx:1.6,sy:1.6,span:160,keep:true});
if(rnd()<.35)halo(0xff3a22,3.4,.7,null,x,h-14,z)}
// muros transversales al principio y al final, para que no haya vacío al mirar atrás o adelante
for(const [x0,n] of [[-30,3],[-48,4],[LEND+62,3]])for(let z=-40;z<=40;z+=10)for(let t=0;t<n;t++){if(t===n-1&&rnd()<.5)continue;B.add(arch(10,9,1.2,4.4,2,8),far,x0,-21+t*9.4,z,{ry:Math.PI/2,span:200,keep:true});B.add(box(2.6,.5,10.1,0),far,x0,-11.8+t*9.4,z,{span:200,keep:true})}

/* --- estatuas encapuchadas --- */
const robe=new THREE.LatheGeometry([[0,0],[5.2,0],[4.4,3],[3.3,9],[2.7,13],[3.2,15.2],[2.1,16.4],[0,16.4]].map(p=>new THREE.Vector2(...p)),14);
const hood=new THREE.LatheGeometry([[2.55,0],[2.9,1.6],[2.55,3.4],[1.5,5],[0,6.6]].map(p=>new THREE.Vector2(...p)),14);
const eye=new THREE.MeshBasicMaterial({color:new THREE.Color(0xffd27a).multiplyScalar(3)});
const statue=(x,y,z,face,k)=>{const at=(g,mat,lx,ly,lz,o={})=>{const cs=Math.cos(face),sn=Math.sin(face);B.add(g,mat,x+(lx*cs+lz*sn)*k,y+ly*k,z+(-lx*sn+lz*cs)*k,Object.assign({ry:face+(o.ry||0),span:256,keep:true,s:o.s||k},o.rx?{rx:o.rx}:{},o.sx?{s:0,sx:o.sx*k,sy:o.sy*k,sz:o.sz*k}:{}))};
at(robe,mid,0,0,0);at(hood,mid,0,15,0);at(new THREE.SphereGeometry(2.1,14,12),void_,0,17.2,.95);
for(const e of [-.72,.72])at(new THREE.SphereGeometry(.3,8,6),eye,e,17.4,2.85,{sx:1,sy:1.6,sz:.6});
for(const e of [-1,1])at(box(1.1,1.1,4.4,.2),mid,e*1.8,11,2.4);
at(box(1.7,.4,1.7,.1),bronze,0,12.4,4.6);at(box(1.7,.4,1.7,.1),bronze,0,9.6,4.6);for(const [a,b] of [[-.7,-.7],[.7,-.7],[-.7,.7],[.7,.7]])at(box(.18,2.6,.18,0),bronze,a,11,4.6+b);
at(new THREE.OctahedronGeometry(.75,0),eye,0,11,4.6,{sx:1,sy:1.4,sz:1});
at(new THREE.TorusGeometry(5,.32,6,40),mid,0,18,-1.4);at(new THREE.TorusGeometry(4,.12,5,36),bronze,0,18,-1.2);
for(let i=0;i<12;i++){const a=i/12*Math.PI*2;at(box(.28,1.8,.28,0),mid,Math.cos(a)*6,18+Math.sin(a)*6,-1.4,{rz:0})}
const cs=Math.cos(face),sn=Math.sin(face);halo(0xffcf7a,15*k,.8,null,x+4.9*sn*k,y+11*k,z+4.9*cs*k);halo(0xffc070,26*k,.3,null,x-2*sn*k,y+18*k,z-2*cs*k)};
statue(LEND+38,-22,0,-Math.PI/2,1.75);statue(LEND*.34,-23,-33,0,1.35);statue(LEND*.74,-23,33,Math.PI,1.35);

/* --- fachadas de los extremos del paseo --- */
for(const [x,dir] of [[-6.6,-1],[LEND+1,1]]){for(const z of [-7,0,7])B.add(arch(7,8.6,1,3.6,1.4,12),stone,x,0,z,{ry:Math.PI/2,cast:false});
B.add(box(1.8,.7,22.4,.12),trimS,x,8.95,0);for(const z of [-10.5,10.5]){B.add(box(2,12,1.6,.14),stone,x,6,z);B.add(new THREE.ConeGeometry(1.2,2.4,4),trimS,x,13.2,z,{ry:Math.PI/4})}
B.add(box(1.4,2.6,21,0),stone,x,-1.35,0)}

/* --- braseros --- */
const bowl=new THREE.CylinderGeometry(.5,.24,.34,10,1,false),stand=new THREE.CylinderGeometry(.08,.14,1.15,7);
const hot=campaign===4?'#d8fff0':campaign===7?'#ffd0c0':'#fff0b0',warm=campaign===4?'#20c8a0':campaign===7?'#ff1838':campaign===6?'#e040c0':'#ff6a10';
for(let i=0,x=9;x<LEND-4;x+=14,i++){if(!onWalk(x,.8))continue;const s=i%2?1:-1,z=s*9.32;
B.add(stand,iron,x,.72,z);B.add(bowl,bronze,x,1.45,z);B.add(box(.55,.16,.55,.04),trimS,x,.2,z);
fires.push([x,1.55,z,1.05]);halo(warm,3.6,.5,null,x,1.95,z);pools.push([x,0,s*7.5,5.4,warm,.34])}
for(const x of [LEND-2.4])for(const z of [-5.2,5.2]){B.add(stand,iron,x,.6,z);B.add(bowl,bronze,x,1.33,z);fires.push([x,1.43,z,1.25]);halo(warm,4,.55,null,x,1.9,z);pools.push([x,0,z,5,warm,.4])}

/* --- cascotes, guijarros y hierba en las orillas --- */
const rocks=[rock(.3,rnd),rock(.22,rnd),rock(.4,rnd)];
for(const [a,b] of walk)for(let x=a+1;x<b-1;x+=2.6)for(const s of [1,-1])if(rnd()<.3)B.add(rocks[rnd()*3|0],trimS,x+rnd()*2,.1,s*(9.55+rnd()*.3),{ry:rnd()*6,s:.6+rnd()*.7});
const free=(x,z)=>{const g=groundAt(x,z,7);return g!==null&&Math.abs(g)<.05};
const pebbles=[];for(const [a,b] of walk)for(let x=a+.5;x<b-.5;x+=.75)for(const s of [1,-1]){if(rnd()<.5){const z=s*(8.35-rnd()*rnd()*2.6);if(free(x,z))pebbles.push([x+rnd()*.7,z,.03+rnd()*rnd()*.11,rnd()*6])}
if(look.grass&&rnd()<.3){const z=s*(8.42-rnd()*rnd()*1.9),n=1+(rnd()*4|0);for(let k=0;k<n;k++){const gx=x+rnd()*.9,gz=z-s*rnd()*.5;if(free(gx,gz))grass.push([gx,0,gz,.45+rnd()*.75,rnd()*3])}}}
{const im=new THREE.InstancedMesh(rock(1,rnd),trimS,Math.max(1,pebbles.length)),m=new THREE.Matrix4(),q=new THREE.Quaternion(),up=new THREE.Vector3(0,1,0),v=new THREE.Vector3(),sc=new THREE.Vector3();
pebbles.forEach(([x,z,s,r],i)=>im.setMatrixAt(i,m.compose(v.set(x,s*.3,z),q.setFromAxisAngle(up,r),sc.set(s,s*.8,s))));im.count=pebbles.length;im.receiveShadow=true;scene.add(im)}
if(look.grass&&grass.length)scene.add(makeGrass(grass,look.grass));

/* --- faroles rojos: charco de luz --- */
for(const [x,y,z] of c.lamps)pools.push([x,y,z,3.6,'#ff3018',.34]);
B.build();
if(fires.length)scene.add(makeFires(fires,hot,warm));
scene.add(makePools(pools,glowTex));

/* --- haces de luz fuera del paseo --- */
const shaftMat=new THREE.MeshBasicMaterial({map:shaftTex,color:look.glow,transparent:true,opacity:.13,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,side:THREE.DoubleSide});
const sg=new THREE.PlaneGeometry(4.6,34),sm=new THREE.InstancedMesh(sg,shaftMat,Math.ceil((LEND+40)/19)),mm=new THREE.Matrix4(),sq=new THREE.Quaternion().setFromEuler(new THREE.Euler(-.5,.3,-.5));
let ns=0;for(let x=-6;x<LEND+30&&ns<sm.count;x+=19)sm.setMatrixAt(ns++,mm.compose(new THREE.Vector3(x+rnd()*6,7,(ns%2?-1:1)*(14+rnd()*4)),sq,new THREE.Vector3(.6+rnd()*.8,1,1)));sm.count=ns;sm.frustumCulled=false;scene.add(sm);

/* --- cielo, abismo y clima --- */
const sky=makeSky(look);scene.add(sky);
const abyss=makeAbyss(LEND,look.fog,campaign===4?'#1ac0a0':campaign===5?'#80b0ff':campaign===7?'#ff1830':campaign===6?'#d040a0':'#ff6010');scene.add(abyss);
const weather=makeWeather(look.weather);for(const w of weather)scene.add(w);

/* --- estandartes: una sola malla por tramo, se mecen en el sombreador --- */
const banMat=new THREE.MeshStandardMaterial({map:bannerTex,transparent:false,alphaTest:.5,side:THREE.DoubleSide,roughness:.9,emissive:0x220804});
banMat.onBeforeCompile=sh=>{sh.uniforms.uTime=time;sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uTime;').replace('#include <begin_vertex>',`#include <begin_vertex>
{float k=max(0.0,10.4-position.y);transformed.z+=(sin(uTime*1.3+position.x*.8)*.07+sin(uTime*2.3+position.y*1.7+position.x)*.025)*k;transformed.x+=sin(uTime*.9+position.z+position.x*.3)*.02*k;}`)};
banMat.customProgramCacheKey=()=>'banner';
{const banGeo=new THREE.PlaneGeometry(1.5,3.75,1,8).translate(0,-1.875,0),byChunk=new Map();
for(const q of banners){const g=banGeo.clone().translate(0,0,.06);if(q.s>0)g.rotateY(Math.PI);g.translate(q.x,10.4,q.z);const k=Math.floor(q.x/64);if(!byChunk.has(k))byChunk.set(k,[]);byChunk.get(k).push(g);
const rod=new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,1.8).rotateZ(Math.PI/2),bronze);rod.position.set(q.x,10.4,q.z);scene.add(rod)}
for(const [k,list] of byChunk){const m=new THREE.Mesh(mergeGeometries(list,false),banMat);m.userData={nomerge:true,cx:k*64+32,keep:false};scene.add(m);B.meshes.push(m)}}
const flags=[];

return {meshes:B.meshes,flags,sky,weather,stone,trimS,iron,bronze}}
