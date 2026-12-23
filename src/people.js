import * as T from '../vendor/three.js';
import {hash} from './puddles.js';
import {clamp} from './core.js';
import {adBoards} from './textures.js';
// Spectators are light and instanced; pit crew are detailed and posed around the car.
function paint(g,color,code=0,limb=0){
  const f=g.index?g.toNonIndexed():g,n=f.attributes.position.count,c=new T.Color(color),a=new Float32Array(n*3);for(let i=0;i<n;i++)a.set([c.r,c.g,c.b],i*3);
  f.deleteAttribute('uv');f.setAttribute('color',new T.Float32BufferAttribute(a,3));f.setAttribute('tint',new T.Float32BufferAttribute(new Float32Array(n).fill(code),1));f.setAttribute('limb',new T.Float32BufferAttribute(new Float32Array(n).fill(limb),1));return f;
}
function limb(a,b,r0,r1,sides=6,open=true){
  const p=new T.Vector3(...a),q=new T.Vector3(...b),d=q.clone().sub(p),g=new T.CylinderGeometry(r1,r0,d.length(),Math.min(6,sides),1,open);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));g.translate((p.x+q.x)/2,(p.y+q.y)/2,(p.z+q.z)/2);return g;
}
const ball=(x,y,z,r,w=8,h=6,sx=1,sy=1,sz=1)=>{const g=new T.IcosahedronGeometry(r*1.08,Math.min(1,w>10?1:0));g.scale(sx,sy,sz);g.translate(x,y,z);return g;};
// Tint codes: 0 as painted, 1 shirt, 2 skin, 3 hair or cap, 4 trousers. Limb codes: 1 left arm, 5 right arm.
export function personGeometry(){
  const cube=(x,y,z,w,h,d)=>{const g=new T.BoxGeometry(w,h,d);g.translate(x,y,z);return g;};
  return T.mergeGeometries([paint(cube(0,1.55,0,.24,.26,.24),'#ffffff',2),paint(cube(0,1.68,-.01,.27,.12,.28),'#ffffff',3),paint(cube(0,1.14,0,.42,.56,.24),'#ffffff',1),paint(cube(0,.45,0,.34,.86,.22),'#ffffff',4),
    ...[-1,1].flatMap(s=>[paint(cube(s*.27,1.2,0,.13,.4,.15),'#ffffff',1,s*2+3),paint(cube(s*.27,.92,.02,.11,.2,.12),'#ffffff',2,s*2+3)])]);
}
// People sway when idle, then jump, clap and wave as excitement goes up.
export function crowdMaterial(uniforms){
  const m=new T.MeshLambertMaterial({vertexColors:true});
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,uniforms);
    s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
      attribute float tint;attribute float limb;attribute float phase;attribute vec3 shirt;uniform float uTime,uCheer;`)
    .replace('#include <color_vertex>',`#include <color_vertex>
      {float a=fract(phase*17.3),b=fract(phase*41.7);
      vec3 skin=a<.3?vec3(.74,.48,.34):a<.55?vec3(.55,.32,.2):a<.8?vec3(.3,.15,.085):vec3(.12,.055,.03);
      vec3 hat=b<.35?vec3(.02,.014,.01):b<.55?vec3(.12,.055,.02):b<.65?vec3(.45,.27,.09):b<.85?shirt:vec3(.75);
      vec3 cloth=b<.5?vec3(.03,.045,.09):b<.75?vec3(.05):vec3(.32,.27,.18);
      if(tint>3.5)vColor.rgb=cloth;else if(tint>2.5)vColor.rgb=hat;else if(tint>1.5)vColor.rgb=skin;else if(tint>.5)vColor.rgb=shirt;}`)
    .replace('#include <begin_vertex>',`#include <begin_vertex>
      float keen=clamp(uCheer*1.5-fract(phase*7.31)*.7+.06,0.,1.),beat=uTime*(5.+fract(phase*3.7)*3.)+phase*40.;
      if(limb>.5){float side=limb>3.?1.:-1.,style=fract(phase*23.1),wave=sin(beat*1.3)*.45,lift=(style<.7?2.45+wave:side>0.?2.7+wave:.3)*keen+sin(uTime*1.7+phase*30.)*.1;vec2 pivot=vec2(side*.2,1.37),q=transformed.xy-pivot;float a=side*lift;transformed.xy=pivot+vec2(q.x*cos(a)-q.y*sin(a),q.x*sin(a)+q.y*cos(a));}
      transformed.y+=abs(sin(beat))*.26*keen;transformed.x+=sin(uTime*.9+phase*25.)*.03*transformed.y;`);
  };return m;
}
const SHIRTS=['#d8ff36','#f05243','#71caff','#b19aff','#ffad4e','#f3f3ee','#25405f','#d23c74','#2c8f6b','#e7d34a','#8b9096','#3a3f45'];
export function peopleMesh(geometry,material,places){
  const g=geometry.clone(),mesh=new T.InstancedMesh(g,material,places.length),phase=new Float32Array(places.length),shirt=new Float32Array(places.length*3),m=new T.Matrix4(),q=new T.Quaternion(),c=new T.Color();
  places.forEach((p,i)=>{const s=.9+hash(i*1.7)*.17;m.compose(new T.Vector3(p.x,p.y,p.z),q.setFromAxisAngle(new T.Vector3(0,1,0),p.yaw),new T.Vector3(s,s,s));mesh.setMatrixAt(i,m);phase[i]=hash(i*2.3+p.x);c.set(p.color||SHIRTS[Math.floor(hash(i*5.1+p.z)*SHIRTS.length)]);shirt.set([c.r,c.g,c.b],i*3);});
  g.setAttribute('phase',new T.InstancedBufferAttribute(phase,1));g.setAttribute('shirt',new T.InstancedBufferAttribute(shirt,3));mesh.computeBoundingSphere();return mesh;
}
// A helmeted mechanic from joint positions: suit parts and gear are separate so suits take team colors.
function figure({hip,chest,head,hands,elbows,knees,feet}){
  const suit=[ball(...hip,.135,12,9,1.12,.95,.85),limb(hip,chest,.125,.175,12,false),ball(...chest,.178,12,9,1.12,.72,.75)],gear=[],top=[chest[0],chest[1]+.02,chest[2]];
  for(const i of [0,1]){
    const s=i?1:-1,sh=[chest[0]+s*.185,chest[1]+.03,chest[2]],h=[hip[0]+s*.08,hip[1]-.03,hip[2]];
    suit.push(ball(...sh,.068,10,7),limb(sh,elbows[i],.062,.05,9),ball(...elbows[i],.05,9,6),limb(elbows[i],hands[i],.05,.038,9),limb(h,knees[i],.092,.066,10),ball(...knees[i],.068,9,6),limb(knees[i],[feet[i][0],feet[i][1]+.08,feet[i][2]],.066,.05,9));
    gear.push(paint(ball(...hands[i],.05,9,7),'#17191b'),paint(ball(feet[i][0],feet[i][1]+.045,feet[i][2]+.05,.06,9,6,.85,.72,1.9),'#17191b'));
  }
  suit.push(limb(top,head,.06,.055,8));gear.push(paint(ball(...head,.14,14,11,.95,1.06,1.08),'#eef0ec'),paint(ball(head[0],head[1]+.005,head[2]+.045,.118,12,8,1,.55,1),'#101418'));
  return {suit,gear};
}
const tire=(x,y,z)=>{const g=new T.TorusGeometry(.27,.12,4,10);g.scale(1,1,1.35);g.rotateY(Math.PI/2);g.translate(x,y,z);return paint(g,'#141517');},hub=(x,y,z)=>{const g=new T.CylinderGeometry(.18,.18,.2,8);g.rotateZ(Math.PI/2);g.translate(x,y,z);return paint(g,'#8f979c');};
const POSES={
  gun:{hip:[0,.42,-.08],chest:[0,.86,.08],head:[0,1.14,.15],hands:[[-.05,.45,.5],[.07,.47,.46]],elbows:[[-.27,.62,.27],[.27,.62,.25]],knees:[[-.15,.09,.2],[.17,.5,.3]],feet:[[-.14,0,-.25],[.17,0,.3]]},
  carry:{hip:[0,.86,0],chest:[0,1.3,.02],head:[0,1.6,.05],hands:[[-.22,.86,.36],[.22,.86,.36]],elbows:[[-.3,1.05,.12],[.3,1.05,.12]],knees:[[-.12,.47,.08],[.13,.45,.02]],feet:[[-.13,0,.02],[.14,0,-.08]]},
  jack:{hip:[0,.76,-.12],chest:[0,1.13,.12],head:[0,1.4,.23],hands:[[-.1,.85,.48],[.1,.85,.48]],elbows:[[-.26,.92,.25],[.26,.92,.25]],knees:[[-.15,.45,.1],[.16,.4,-.05]],feet:[[-.16,0,.05],[.17,0,-.25]]}
};
Object.assign(POSES,{lollipop:{hip:[0,.88,0],chest:[0,1.32,0],head:[0,1.62,.03],hands:[[-.05,1.25,.42],[.12,1.1,.38]],elbows:[[-.27,1.1,.2],[.28,1.05,.16]],knees:[[-.13,.46,.03],[.13,.46,.03]],feet:[[-.15,0,0],[.15,0,.03]]}});
const CHEER=[
  {hip:[0,.9,0],chest:[0,1.33,.01],head:[0,1.63,.04],hands:[[-.42,1.95,.05],[.42,1.95,.05]],elbows:[[-.34,1.62,.02],[.34,1.62,.02]],knees:[[-.13,.48,.05],[.13,.48,.05]],feet:[[-.15,0,0],[.15,0,0]]},
  {hip:[0,.9,0],chest:[0,1.33,.01],head:[0,1.63,.04],hands:[[-.3,.98,.12],[.36,1.98,.08]],elbows:[[-.36,1.14,-.06],[.3,1.62,.03]],knees:[[-.12,.48,.04],[.14,.47,.06]],feet:[[-.13,0,0],[.17,0,.05]]},
  {hip:[0,.9,0],chest:[0,1.33,.01],head:[0,1.63,.04],hands:[[-.1,1.18,.33],[.1,1.18,.33]],elbows:[[-.33,1.12,.12],[.33,1.12,.12]],knees:[[-.12,.48,.04],[.13,.48,.04]],feet:[[-.14,0,0],[.14,0,.03]]}
];
// Three drivers on steps, facing +Z.
export function createPodium(drivers){
  const group=new T.Group(),steps=[[0,1.15],[-1.75,.8],[1.75,.55]],own=[];
  const use=(g,m,cast=true)=>{own.push(g,m);const mesh=new T.Mesh(g,m);mesh.castShadow=cast;mesh.receiveShadow=true;return mesh;};
  const people=drivers.slice(0,3).map((d,i)=>{
    const [x,h]=steps[i],block=use(new T.BoxGeometry(1.7,h,1.5),new T.MeshStandardMaterial({color:'#e9ecea',roughness:.5}));block.position.set(x,h/2,0);group.add(block);
    const strip=use(new T.BoxGeometry(1.72,.1,1.52),new T.MeshStandardMaterial({color:['#e8b923','#b9c2c8','#b8733a'][i],roughness:.3,metalness:.6}));strip.position.set(x,h-.05,0);group.add(strip);
    const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle='#e9ecea';g.fillRect(0,0,128,128);g.fillStyle='#14181a';g.font='130px "Jersey 10",Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(i+1,60,70);const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.magFilter=T.NearestFilter;own.push(map);
    const label=use(new T.PlaneGeometry(.62,.42),new T.MeshStandardMaterial({map,roughness:.5}),false);label.position.set(x,h*.45,.752);group.add(label);
    const {suit,gear}=figure(CHEER[i]),man=new T.Group();man.add(use(T.mergeGeometries(suit.map(g=>paint(g,'#ffffff'))),new T.MeshStandardMaterial({color:d.color,roughness:.8})),use(T.mergeGeometries(gear),new T.MeshStandardMaterial({vertexColors:true,roughness:.4})));man.position.set(x,h,0);group.add(man);return {man,h};
  });
  const wall=use(new T.BoxGeometry(7.4,3.3,.16),new T.MeshStandardMaterial({color:'#121a14',roughness:.7}));wall.position.set(0,1.65,-1.35);group.add(wall);
  const sign=use(new T.PlaneGeometry(7,.9),new T.MeshStandardMaterial({map:adBoards(),roughness:.6}),false),uv=sign.geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)*.5);sign.position.set(0,2.75,-1.26);group.add(sign);
  return {group,pose(time){people.forEach(({man,h},i)=>{man.position.y=h+Math.max(0,Math.sin(time*(6.2-i*.9)+i*2))*[.17,.07,.02][i];man.rotation.y=Math.sin(time*1.1+i*2)*.22;});},dispose(){group.removeFromParent();for(const o of own)o.dispose();}};
}
let crewParts;
function crewGeometry(){
  if(crewParts)return crewParts;crewParts={};
  for(const [name,pose] of Object.entries(POSES)){
    const {suit,gear}=figure(pose);
    if(name==='gun'){gear.push(paint(limb([0,.44,.4],[0,.42,.68],.05,.035,10,false),'#d3372c'),paint(limb([0,.44,.44],[.02,.3,.4],.022,.022,8,false),'#17191b'));}
    if(name==='carry')gear.push(tire(0,.72,.42),hub(0,.72,.42));
    if(name==='jack')gear.push(paint(limb([0,.86,.48],[0,.12,.95],.02,.02,8,false),'#c7ced1'),paint(limb([-.14,.86,.48],[.14,.86,.48],.018,.018,8,false),'#17191b'),paint(new T.BoxGeometry(.34,.08,.3).translate(0,.1,1.02),'#d3372c'));
    if(name==='lollipop')gear.push(paint(limb([.03,1.05,.4],[-.02,1.95,.62],.025,.025,5,false),'#e8edf0'),paint(new T.CylinderGeometry(.24,.24,.05,8).rotateX(1.3).translate(-.03,2.1,.66),'#e23d3d'));
    crewParts[name]={suit:T.mergeGeometries(suit.map(g=>paint(g,'#ffffff'))),gear:T.mergeGeometries(gear)};
  }return crewParts;
}
const DUSK=new T.Color('#20262a');
const STATIONS=[{pose:'lollipop',x:1.5,z:2.9,yaw:-2.6},...[[1,1.72],[-1,1.72],[1,-1.62],[-1,-1.62]].flatMap(([s,z])=>[{pose:'gun',x:s*1.52,z,face:-s},{pose:'carry',x:s*1.62,z:z+(z>0?.72:-.72),face:-s}]),{pose:'jack',x:0,z:3.95,yaw:Math.PI},{pose:'jack',x:0,z:-3.55,yaw:0}];
export function createCrew(color){
  const parts=crewGeometry(),group=new T.Group(),suit=new T.MeshStandardMaterial({color,roughness:.85}),gear=new T.MeshStandardMaterial({vertexColors:true,roughness:.6});
  const people=STATIONS.map(at=>{const g=new T.Group();for(const [k,m] of [['suit',suit],['gear',gear]]){const mesh=new T.Mesh(parts[at.pose][k],m);mesh.castShadow=mesh.receiveShadow=true;g.add(mesh);}g.rotation.y=at.yaw??at.face*Math.PI/2;group.add(g);return {g,at};});
  return {group,
    // time in the box and time left: step in, change wheels, step away. Outside the box the crew waits.
    pose(inside,left,time,team){if(team)suit.color.set(team).lerp(DUSK,.2);const inn=clamp(inside*4.5,0,1),out=clamp((.4-left)*3,0,1),away=(1-inn)+out;
      people.forEach(({g,at},i)=>{const side=Math.sign(at.x),fit=at.pose==='carry'?inside>0?clamp(1-Math.abs(inside-.9)*1.5,0,1):0:0,work=at.pose==='gun'?Math.sin(time*38+i)*.008*(1-away):0;
        g.position.set(at.x+(at.pose==='lollipop'?0:side*away*.75)-side*fit*.35+work,at.pose==='jack'?0:Math.abs(Math.sin(time*9+i))*.04*away,at.z+(at.x?0:Math.sign(at.z)*away*1.1)-(at.pose==='carry'?Math.sign(at.z)*fit*.5:0));
        g.rotation.x=at.pose==='jack'?.08*(1-away):0;});},
    dispose(){suit.dispose();gear.dispose();}};
}
