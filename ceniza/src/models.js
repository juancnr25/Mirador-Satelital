// Modelos del Guardián de la Ceniza y del Perro Electrónico Carroñero, según las láminas de arte.
import * as THREE from 'three';
import {ConvexGeometry} from 'three/addons/geometries/ConvexGeometry.js';
import {rim} from './gfx.js';

const std=(color,o)=>new THREE.MeshStandardMaterial(Object.assign({color,roughness:.85,metalness:0},o||{}));
const glow=(color,i)=>new THREE.MeshStandardMaterial({color:0,emissive:color,emissiveIntensity:i});
function mesh(parent,geo,mat,x=0,y=0,z=0,cast=false){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=cast;m.receiveShadow=false;parent.add(m);return m}
const group=(parent,x=0,y=0,z=0)=>{const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);return g};
// Sólido anguloso a partir de puntos; los que llevan z distinta de cero se reflejan.
function hull(pts){const v=[];for(const [x,y,z] of pts){v.push(new THREE.Vector3(x,y,z));if(z)v.push(new THREE.Vector3(x,y,-z))}return new ConvexGeometry(v)}

/* ---------- Guardián ---------- */
export function makeGuardian(scene,halo,diamondMesh){
const sway={value:0},clock={value:0};
const body=std(0x4a6e36,{side:THREE.DoubleSide,roughness:.8});
body.onBeforeCompile=sh=>{sh.uniforms.uSway=sway;sh.uniforms.uClock=clock;
sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uSway,uClock;').replace('#include <begin_vertex>',`#include <begin_vertex>
{float k=clamp((1.05-position.y)/0.7,0.0,1.0);transformed.x-=uSway*k*k*0.2;transformed.y+=uSway*k*k*0.05;transformed.z+=sin(uClock*9.0+position.x*11.0+position.y*5.0)*(0.008+uSway*0.035)*k;transformed.x+=sin(uClock*7.0+position.z*12.0)*(0.006+uSway*0.025)*k;}`);
sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
totalEmissiveRadiance+=vec3(0.55,0.42,0.12)*pow(1.0-saturate(dot(normalize(vViewPosition),normal)),2.8)*0.6+diffuseColor.rgb*0.07;`)};
body.customProgramCacheKey=()=>'cloak';
const hoodM=rim(std(0x537a38,{side:THREE.DoubleSide,roughness:.8,emissive:0x081005}),'#d8c060',.6,2.6),
dark=rim(std(0x3c5c2a,{side:THREE.DoubleSide,roughness:.9,emissive:0x081006}),'#a89040',.5,2.6),
trim=std(0xe8ac40,{roughness:.35,metalness:.55,emissive:0x8a5a14,emissiveIntensity:.75,side:THREE.DoubleSide}),
scarf=std(0xf0b838,{roughness:.7,side:THREE.DoubleSide,emissive:0x6a4408,emissiveIntensity:.6}),
face=std(0x0c0805,{roughness:1}),leg=rim(std(0x2a2018),'#c89040',.35,2);
const player=group(scene),pb=group(player);pb.scale.setScalar(1.16);
const legs=[0,1].map(i=>{const L=group(pb,0,.42,i?.11:-.11);mesh(L,new THREE.CylinderGeometry(.065,.05,.4,7),leg,0,-.2,0,true);mesh(L,new THREE.SphereGeometry(.085,10,6,0,Math.PI*2,0,Math.PI/2).scale(1.35,.9,1),leg,.035,-.42,0,true);return L});
const lathe=(pts,seg)=>new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(...p)),seg);
{const g=lathe([[.49,.34],[.44,.45],[.33,.66],[.25,.86],[.19,1.03],[.13,1.16],[.09,1.2]],24),p=g.attributes.position;
for(let i=0;i<p.count;i++)if(p.getY(i)<.4){const a=Math.atan2(p.getZ(i),p.getX(i));p.setY(i,p.getY(i)+(Math.cos(a*8)>0?0:.055))}g.computeVertexNormals();mesh(pb,g,body,0,0,0,true)}
mesh(pb,lathe([[.5,.385],[.475,.44]],24),trim);
// capelina, ribetes del frente, emblema y cinturón
mesh(pb,lathe([[.31,.9],[.25,1.04],[.17,1.16]],20),dark,0,0,0,true);
mesh(pb,new THREE.TorusGeometry(.308,.017,5,28).rotateX(Math.PI/2),trim,0,.905,0);
for(const s of [-1,1]){const t=mesh(pb,new THREE.BoxGeometry(.018,.5,.026),trim,.352,.64,s*.052);t.rotation.z=.4}
const emb=diamondMesh(.085,.028,glow(0xffc04a,3));emb.rotation.y=Math.PI/2;emb.position.set(.315,.93,0);pb.add(emb);
const back=diamondMesh(.11,.026,trim);back.rotation.y=-Math.PI/2;back.position.set(-.338,.7,0);pb.add(back);
const backC=diamondMesh(.045,.02,glow(0xffc04a,2.2));backC.rotation.y=-Math.PI/2;backC.position.set(-.34,.7,0);pb.add(backC);
// capucha abierta al frente y con punta hacia atrás
const head=group(pb,0,1.4,0);
{const g=new THREE.SphereGeometry(.37,28,20,0,Math.PI*2,.74,Math.PI-.74).rotateZ(-Math.PI/2),p=g.attributes.position,d=new THREE.Vector3(-.62,.78,0),v=new THREE.Vector3();
for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const k=Math.pow(Math.max(0,v.dot(d)/.37),5);v.x-=.17*k;v.y+=.2*k;v.z*=1-.5*k;p.setXYZ(i,v.x,v.y,v.z)}g.computeVertexNormals();mesh(head,g,hoodM,0,0,0,true)}
mesh(head,new THREE.TorusGeometry(.249,.026,7,30).rotateY(Math.PI/2),trim,.274,0,0);
mesh(head,new THREE.SphereGeometry(.315,20,16),face,-.005,-.01,0);
const eyeMat=glow(0xffc848,6.5);
for(const s of [-1,1]){const e=mesh(head,new THREE.SphereGeometry(.052,12,10).scale(.55,1.45,1),eyeMat,.302,0,s*.098);e.rotation.x=s*.12}
mesh(pb,new THREE.TorusGeometry(.2,.075,8,22).rotateX(Math.PI/2),scarf,0,1.14,0,true);
// bufanda al viento
const ribbons=[0,1].map(i=>{const root=group(pb,-.19,1.14,i?.09:-.09),segs=[];let parent=root;
for(let k=0;k<5;k++){const g=group(parent,k?-.15:0,0,0),w=.14-k*.017;mesh(g,new THREE.BoxGeometry(.165,.014,w),scarf,-.078,0,0,true);if(k===4){const t=mesh(g,new THREE.BoxGeometry(.1,.016,.1),trim,-.2,0,0);t.rotation.y=Math.PI/4}segs.push(g);parent=g}return segs});
// brazos y relicario de luz
const offArm=group(pb,.02,1.02,-.25);mesh(offArm,new THREE.CylinderGeometry(.05,.075,.36,8),dark,0,-.17,0,true);mesh(offArm,new THREE.SphereGeometry(.052,8,6),face,0,-.36,0);offArm.rotation.x=.28;
const arm=group(pb,.08,1.03,.27);mesh(arm,new THREE.CylinderGeometry(.05,.075,.38,8),dark,0,-.18,0,true);mesh(arm,new THREE.SphereGeometry(.052,8,6),face,0,-.38,0);arm.rotation.x=-.22;
const lantern=group(arm,0,-.42,0);
mesh(lantern,new THREE.TorusGeometry(.055,.014,5,12),trim,0,-.02,0);
mesh(lantern,new THREE.ConeGeometry(.17,.11,4).rotateY(Math.PI/4),trim,0,-.11,0);
mesh(lantern,new THREE.BoxGeometry(.23,.045,.23),trim,0,-.385,0);
for(const [x,z] of [[-.095,-.095],[.095,-.095],[-.095,.095],[.095,.095]])mesh(lantern,new THREE.BoxGeometry(.026,.22,.026),trim,x,-.265,z);
mesh(lantern,new THREE.BoxGeometry(.13,.19,.13),glow(0xffb040,4),0,-.265,0);
const lampL=new THREE.PointLight(0xffac48,5.2,11,1.6);lampL.position.set(0,-.25,.16);lantern.add(lampL);
halo(0xffb860,1.3,.42,lantern,0,-.26,0);
return {player,pb,legs,head,arm,offArm,lantern,ribbons,lampL,eyeMat,sway,clock}}

/* ---------- Perro Electrónico Carroñero ---------- */
let HM=null;
function houndMats(){return HM||(HM={
a:rim(std(0x574434,{roughness:.38,metalness:.72,flatShading:true,emissive:0x0e0805}),'#ff8a40',.34,2.8),
b:rim(std(0x8a6a4a,{roughness:.45,metalness:.65,flatShading:true}),'#ffa050',.28,3),
j:std(0x241a14,{roughness:.6,metalness:.6,flatShading:true}),
red:glow(0xff2a14,3.2),tooth:std(0xe8dcc0,{roughness:.5,metalness:.3,flatShading:true})})}
export function makeHound(scene,halo,alertTex){
const M=houndMats(),g=new THREE.Group(),b=group(g);
mesh(b,hull([[.52,.96,.13],[.6,.72,.1],[.42,.5,.09],[.12,.97,.2],[.04,.62,.11],[.27,1.07,.05]]),M.a);
mesh(b,hull([[.56,.92,.08],[.64,.74,.06],[.5,.62,.07],[.44,.92,.1]]),M.b);
mesh(b,hull([[.14,.88,.08],[.1,.7,.06],[-.3,.86,.07],[-.3,.73,.05]]),M.j);
for(let i=0;i<4;i++)mesh(b,new THREE.TorusGeometry(.085,.018,4,8).rotateY(Math.PI/2),M.b,.06-i*.1,.79,0);
mesh(b,hull([[-.22,.94,.15],[-.6,.86,.09],[-.55,.62,.08],[-.24,.66,.13],[-.42,1.01,.03]]),M.a);
for(const s of [-1,1]){for(let k=0;k<3;k++){const st=mesh(b,new THREE.BoxGeometry(.035,.2,.016),M.red,.18+k*.085,.8,s*.193);st.rotation.z=-.5;st.rotation.x=-s*.1}
mesh(b,new THREE.CylinderGeometry(.05,.05,.04,8).rotateX(Math.PI/2),M.red,-.42,.8,s*.14)}
for(let i=0;i<4;i++){const p=mesh(b,new THREE.ConeGeometry(.055,.17-i*.02,4),M.j,.22-i*.2,1.06-i*.035,0);p.rotation.z=.75}
mesh(b,hull([[.42,.96,.08],[.5,.72,.07],[.66,1,.07],[.68,.86,.07]]),M.j);
const hd=group(b,.66,.96,0);
mesh(hd,hull([[-.14,.11,.14],[-.16,-.08,.11],[.1,.14,.12],[.12,-.05,.13],[.44,.0,.05],[.42,-.085,.055],[-.03,.19,.06]]),M.a);
mesh(hd,hull([[.0,.165,.07],[.12,.15,.06],[.43,.02,.025],[.2,.05,.07]]),M.b);
const jaw=group(hd,.04,-.1,0);
mesh(jaw,hull([[0,.01,.1],[0,-.07,.07],[.35,-.015,.04],[.33,-.065,.035]]),M.b);
for(const z of [-.038,.038]){mesh(jaw,new THREE.ConeGeometry(.018,.085,4),M.tooth,.3,.02,z);mesh(jaw,new THREE.ConeGeometry(.014,.06,4),M.tooth,.2,.01,z*1.6);mesh(hd,new THREE.ConeGeometry(.018,.085,4).rotateX(Math.PI),M.tooth,.35,-.11,z);mesh(hd,new THREE.ConeGeometry(.014,.06,4).rotateX(Math.PI),M.tooth,.24,-.095,z*1.8)}
mesh(jaw,new THREE.BoxGeometry(.24,.02,.07),M.red,.15,.012,0);
for(const s of [-1,1]){mesh(hd,new ConvexGeometry([[-.12,.12,.08],[.01,.13,.09],[-.09,.09,.16],[-.23,.44,.135]].map(([x,y,z])=>new THREE.Vector3(x,y,z*s))),M.a);
const ey=mesh(hd,new THREE.BoxGeometry(.13,.035,.02),M.red,.13,.06,s*.125);ey.rotation.z=-.32;ey.rotation.y=s*.18}
const lg=[];for(const [x,z,f] of [[.36,.15,1],[.36,-.15,1],[-.44,.14,0],[-.44,-.14,0]]){const L=group(b,x,.66,z),s=z>0?1:-1;
mesh(L,f?hull([[.07,.08,.055],[-.09,.06,.055],[.03,-.33,.035],[-.04,-.33,.035]]):hull([[.11,.08,.06],[-.12,.05,.06],[.05,-.33,.035],[-.03,-.33,.035]]),M.b);
mesh(L,new THREE.CylinderGeometry(.072,.072,.05,10).rotateX(Math.PI/2),M.j,0,.01,s*.05);
const kn=group(L,0,-.32,0);mesh(kn,new THREE.SphereGeometry(.042,8,6),M.red,0,0,s*.035);
mesh(kn,hull([[.035,0,.035],[-.035,0,.035],[.025,-.29,.022],[-.02,-.29,.022]]),M.a);
mesh(kn,new THREE.CylinderGeometry(.012,.012,.24,5),M.j,-.055,-.13,0).rotation.z=-.16;
mesh(kn,hull([[-.05,-.27,.04],[.12,-.33,.055],[-.06,-.34,.045],[.03,-.25,.035]]),M.b);lg.push({L,kn,f})}
const tail=group(b,-.56,.82,0);mesh(tail,hull([[0,.035,.03],[0,-.035,.03],[-.26,.015,.015],[-.26,-.015,.015]]),M.a);
const t2=group(tail,-.26,0,0);mesh(t2,hull([[0,.02,.018],[0,-.02,.018],[-.24,0,.008]]),M.b);const tip=mesh(t2,new THREE.ConeGeometry(.035,.14,4),M.red,-.28,0,0);tip.rotation.z=Math.PI/2;tail.rotation.z=.4;
halo(0xff3020,.55,.36,hd,.18,.05,0);halo(0xff3020,.8,.16,b,.28,.8,0);
const al=new THREE.Sprite(new THREE.SpriteMaterial({map:alertTex,transparent:true,depthTest:false}));al.scale.set(.6,.6,1);al.position.set(.4,1.7,0);al.visible=false;g.add(al);
g.scale.setScalar(1.08);scene.add(g);return {g,b,hd,jaw,lg,tail,t2,al,ph:Math.random()*6}}
