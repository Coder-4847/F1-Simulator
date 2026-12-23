import * as T from '../vendor/three.js';
import {atTrack,clamp,mod} from './core.js';
import {RUNOFF,barrierSegments,edgePoint} from './world.js';
import {linePoint} from './racing-line.js';
import {puddles,hash} from './puddles.js';
import {sceneryLayout,themeOf} from './scenery.js';
import * as Tex from './textures.js';

// The simulation is left-handed (X right, Z forward); Three.js is right-handed, so X flips here.
export const view=(x,y,z)=>[-x,y,z];
class Builder{
  constructor(){this.position=[];this.normal=[];this.uv=[];this.color=[];this.index=[];}
  vertex(p,n,u,v,c=[1,1,1]){this.position.push(-p[0],p[1],p[2]);this.normal.push(-n[0],n[1],n[2]);this.uv.push(u,v);this.color.push(...c);return this.position.length/3-1;}
  quad(a,b,c,d){this.index.push(a,b,c,b,d,c);}
  geometry(){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.position,3));g.setAttribute('normal',new T.Float32BufferAttribute(this.normal,3));g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));g.setAttribute('color',new T.Float32BufferAttribute(this.color,3));g.setIndex(this.index);return g;}
}
const UP=[0,1,0];
export function stations(track,spacing=3.5){
  const list=[];
  track.samples.forEach(p=>{const n=Math.max(1,Math.ceil(p.seg/spacing));for(let k=0;k<n;k++)list.push(p.s+p.seg*k/n);});
  list.push(track.length);return list.map(d=>{const p=atTrack(track,d===track.length?0:d),line=linePoint(track,d);return {...p,d,line:line.offset,bend:line.curvature};});
}
// Side-by-side strips that never overlap, so nothing can flicker through anything else.
export function buildCircuit(track){
  const half=track.width/2,path=stations(track),road=new Builder(),verge=new Builder(),gravel=new Builder(),grass=new Builder(),kerb=new Builder(),lines=new Builder();
  const strip=(b,offsets,{uv,color,normal=()=>UP,height=()=>0})=>{
    let previous;
    for(const p of path){
      const row=offsets(p).map((o,k)=>{const y=height(o,p);return b.vertex(edgePoint(p,o,y),normal(o,p,k),...uv(o,p,k),color?color(o,p):undefined);});
      if(previous)for(let k=0;k<row.length-1;k++)b.quad(previous[k],previous[k+1],row[k],row[k+1]);previous=row;
    }
  };
  const across=Array.from({length:15},(_,i)=>-half+track.width*i/14);
  strip(road,()=>across,{uv:(o,p)=>[o/5,p.d/5],color:(o,p)=>{
    // Rubber builds up where the cars run.
    const groove=Math.exp(-(((o-p.line)/1.7)**2))*(.24+Math.min(.16,Math.abs(p.bend)*12)),edge=Math.max(0,Math.abs(o)/half-.82)*.5,v=1-groove+edge*.35;return [v,v,v];}});
  for(const s of [-1,1]){
    const order=list=>s>0?list:list.slice().reverse();
    // Raised kerb with a sloped back edge.
    const profile=order([[0,0],[.12,.028],[.62,.062],[.85,.004]]);
    strip(kerb,()=>profile.map(([o])=>s*(half+o)),{height:o=>profile.find(([k])=>Math.abs(Math.abs(o)-half-k)<1e-6)[1],uv:(o,p)=>[Math.abs(o)-half,p.d/2.4+(Math.abs(p.bend)>.0022?0:100000)]});
    strip(verge,()=>order([.85,1.6]).map(o=>s*(half+o)),{uv:(o,p)=>[o/4,p.d/4]});
    strip(gravel,()=>order([1.6,4.8,8.05]).map(o=>s*(half+o)),{uv:(o,p)=>[o/3.2,p.d/3.2]});
    strip(grass,()=>order([8.05,11,17]).map(o=>s*(half+o)),{uv:(o,p)=>[o/6,p.d/6],height:o=>{const e=Math.abs(o)-half-8.05;return e<.1?0:e<4?-.12:-.6;}});
    strip(lines,()=>order([-.32,-.16]).map(o=>s*(half+o)),{height:()=>.006,uv:()=>[0,0]});
  }
  return {road:road.geometry(),verge:verge.geometry(),gravel:gravel.geometry(),grass:grass.geometry(),kerb:kerb.geometry(),lines:lines.geometry()};
}
function buildWalls(track){
  const ads=new Builder(),blocks=new Builder(),plain=new Builder(),h=RUNOFF.wallHeight,t=RUNOFF.wallThickness;const runs={'-1':0,1:0};
  for(const wall of barrierSegments(track)){
    const {a,b,nx,nz,length,index,side}=wall,bend=linePoint(track,track.samples[index].s).curvature;
    const outside=Math.abs(bend)>.0065&&Math.sign(bend)!==side,main=Math.floor(index/12)%3!==1;
    const target=outside?blocks:main?ads:plain,scale=outside?2.6:main?30:4;const run=runs[side]+=length;
    const u0=-side*(run-length)/scale,u1=-side*run/scale,n=[nx,0,nz],back=[-nx*t,0,-nz*t];
    const face=(p,q,y0,y1,normal,flip,v0=0,v1=1)=>{
      const k=[target.vertex([p[0],y0,p[2]],normal,flip?u1:u0,v0),target.vertex([q[0],y0,q[2]],normal,flip?u0:u1,v0),target.vertex([p[0],y1,p[2]],normal,flip?u1:u0,v1),target.vertex([q[0],y1,q[2]],normal,flip?u0:u1,v1)];
      target.quad(...k);
    };
    face(a,b,-.1,h,n,false);
    const a2=[a[0]+back[0],0,a[2]+back[2]],b2=[b[0]+back[0],0,b[2]+back[2]];face(a2,b2,-.6,h,[-nx,0,-nz],true);
    const top=[target.vertex([a[0],h,a[2]],UP,u0,.97),target.vertex([b[0],h,b[2]],UP,u1,.97),target.vertex([a2[0],h,a2[2]],UP,u0,1),target.vertex([b2[0],h,b2[2]],UP,u1,1)];target.quad(...top);
  }
  return {ads:ads.geometry(),blocks:blocks.geometry(),plain:plain.geometry()};
}
const colored=(g,color,shade)=>{const f=g.index?g.toNonIndexed():g,n=f.attributes.position.count,c=new T.Color(color),a=new Float32Array(n*3);for(let i=0;i<n;i++){const v=shade?shade(f.attributes.position.getY(i),i):1;a.set([c.r*v,c.g*v,c.b*v],i*3);}f.setAttribute('color',new T.Float32BufferAttribute(a,3));if(!f.attributes.uv)f.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(n*2),2));return f;};
const box=(x,y,z,w,h,d,color)=>{const g=new T.BoxGeometry(w,h,d);g.translate(x,y+h/2,z);return colored(g,color);};
function lump(r,x,y,z,seed,color,flat=.85){
  const g=new T.IcosahedronGeometry(r,1),p=g.attributes.position;
  for(let i=0;i<p.count;i++){const k=.82+hash(Math.round(p.getX(i)*31)+Math.round(p.getY(i)*57)+Math.round(p.getZ(i)*91)+seed)*.36;p.setXYZ(i,p.getX(i)*k,p.getY(i)*k*flat,p.getZ(i)*k);}
  g.computeVertexNormals();g.translate(x,y,z);return colored(g,color,(h)=>.62+clamp((h-y+r)/(2*r),0,1)*.6);
}
const trunk=(h,r,color='#5b4330')=>{const g=new T.CylinderGeometry(r*.6,r,h,6);g.translate(0,h/2-.5,0);return colored(g,color);};
function trees(){
  const cone=(r,h,y,c)=>{const g=new T.ConeGeometry(r,h,9,1),p=g.attributes.position;for(let i=0;i<p.count;i++){const k=.86+hash(i*3.1+y)*.28;if(p.getY(i)<0){p.setX(i,p.getX(i)*k);p.setZ(i,p.getZ(i)*k);p.setY(i,p.getY(i)-hash(i+y)*.35);}}const f=g.toNonIndexed();f.computeVertexNormals();f.translate(0,y,0);return colored(f,c,v=>.6+(v-y+h/2)/h*.62);};
  const palm=[trunk(6.6,.24,'#7d6a4c')];
  for(let i=0;i<9;i++){const g=new T.PlaneGeometry(.75,3.1,1,5),p=g.attributes.position;for(let k=0;k<p.count;k++){const t=(p.getY(k)+1.55)/3.1;p.setXYZ(k,p.getX(k)*(1-t*.75),.7*Math.sin(t*2.4)-t*t*1.7,t*2.9);}g.computeVertexNormals();g.rotateY(i/9*Math.PI*2+.2);g.translate(0,6.1,0);palm.push(colored(g,i%2?'#5f8f3a':'#4a7a33'));}
  return {
    oak:T.mergeGeometries([trunk(3.2,.34),lump(2.1,0,4.3,0,1,'#4d7f33'),lump(1.55,1.25,3.6,.5,2,'#43732d'),lump(1.5,-1.1,3.8,-.6,3,'#578a38'),lump(1.35,.1,5.5,.3,4,'#64983f')]),
    pine:T.mergeGeometries([trunk(2.4,.24),cone(2.15,3.2,2.5,'#2c5a37'),cone(1.7,2.9,4.1,'#336641'),cone(1.2,2.6,5.7,'#3b724a'),cone(.7,1.9,7.1,'#43804f')]),
    palm:T.mergeGeometries(palm)
  };
}
export function personGeometry(){
  const head=new T.SphereGeometry(.115,7,5);head.translate(0,1.47,0);
  const torso=new T.CylinderGeometry(.2,.15,.62,7);torso.scale(1,1,.62);torso.translate(0,1.02,0);
  const parts=[[head,'#d9a883',0],[torso,'#ffffff',2]];
  for(const s of [-1,1]){const leg=new T.BoxGeometry(.13,.74,.15);leg.translate(s*.09,.36,0);parts.push([leg,'#2f3646',0]);const arm=new T.BoxGeometry(.08,.56,.09);arm.translate(0,-.25,0);arm.rotateZ(s*.18);arm.translate(s*.25,1.3,0);parts.push([arm,'#ffffff',s*2+3]);}
  // Codes: 0 fixed color, 2 torso, 1 and 5 left and right arm. Arms can be raised by the shader.
  const list=parts.map(([g,c,k])=>{const f=colored(g,c),n=f.attributes.position.count;f.setAttribute('tint',new T.Float32BufferAttribute(new Float32Array(n).fill(k?1:0),1));f.setAttribute('limb',new T.Float32BufferAttribute(new Float32Array(n).fill(k===1||k===5?k:0),1));return f;});
  return T.mergeGeometries(list);
}
// People sway when idle, then jump and raise their arms as excitement goes up.
export function crowdMaterial(uniforms){
  const m=new T.MeshLambertMaterial({vertexColors:true});
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,uniforms);
    s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
      attribute float tint;attribute float limb;attribute float phase;attribute vec3 shirt;uniform float uTime,uCheer;`)
    .replace('#include <color_vertex>',`#include <color_vertex>
      vColor.rgb=mix(vColor.rgb,shirt,tint);`)
    .replace('#include <begin_vertex>',`#include <begin_vertex>
      float keen=clamp(uCheer*1.5-fract(phase*7.31)*.7+.06,0.,1.),beat=uTime*(5.+fract(phase*3.7)*3.)+phase*40.;
      if(limb>.5){float side=limb>3.?1.:-1.,lift=(2.3+sin(beat*1.3)*.45)*keen+sin(uTime*1.7+phase*30.)*.12;vec2 pivot=vec2(side*.25,1.3),q=transformed.xy-pivot;float a=side*lift;transformed.xy=pivot+vec2(q.x*cos(a)-q.y*sin(a),q.x*sin(a)+q.y*cos(a));}
      transformed.y+=abs(sin(beat))*.28*keen;transformed.x+=sin(uTime*.9+phase*25.)*.03;`);
  };return m;
}
const SHIRTS=['#d8ff36','#f05243','#71caff','#b19aff','#ffad4e','#f3f3ee','#25405f','#d23c74','#2c8f6b','#e7d34a'];
export function peopleMesh(geometry,material,places){
  const g=geometry.clone(),mesh=new T.InstancedMesh(g,material,places.length),phase=new Float32Array(places.length),shirt=new Float32Array(places.length*3),m=new T.Matrix4(),q=new T.Quaternion(),c=new T.Color();
  places.forEach((p,i)=>{const s=.92+hash(i*1.7)*.16;m.compose(new T.Vector3(p.x,p.y,p.z),q.setFromAxisAngle(new T.Vector3(0,1,0),p.yaw),new T.Vector3(s,s,s));mesh.setMatrixAt(i,m);phase[i]=hash(i*2.3+p.x);c.set(p.color||SHIRTS[Math.floor(hash(i*5.1+p.z)*SHIRTS.length)]);shirt.set([c.r,c.g,c.b],i*3);});
  g.setAttribute('phase',new T.InstancedBufferAttribute(phase,1));g.setAttribute('shirt',new T.InstancedBufferAttribute(shirt,3));mesh.computeBoundingSphere();return mesh;
}
function standGeometry(){
  const parts=[],rows=9;
  for(let i=0;i<rows;i++){parts.push(box(0,-.6,-4+i*.95,24,1.6+i*.55,.95,i%2?'#a9afb0':'#9aa1a3'));parts.push(box(0,1+i*.55,-3.75+i*.95,24,.32,.3,i%3===0?'#2d5f9e':'#d9dedf'));}
  parts.push(box(0,-.6,4.75,24.4,9.6,.3,'#59636a'));for(const s of [-1,1])parts.push(box(s*12.2,-.6,.3,.25,6.4,9,'#6d777d'));
  const roof=new T.BoxGeometry(25,.22,11);roof.rotateX(.09);roof.translate(0,9.4,.2);parts.push(colored(roof,'#eef1f1'));
  for(let i=-2;i<=2;i++)parts.push(box(i*5.9,-.6,4.4,.24,10,.24,'#3f484d'));parts.push(box(0,8.6,-5.2,25,.75,.12,'#17324f'));
  return T.mergeGeometries(parts);
}
function pitGeometry(){
  const p=[box(0,-.6,1,16.9,5.2,8,'#d9dddb'),box(0,4.6,.4,17,.35,9.6,'#2b3331'),box(0,4.95,1.6,16,2.7,6,'#6f9bb5'),box(0,7.65,1.2,17,.3,8.4,'#e9ecea'),box(0,3.5,-3.05,16.9,1,.12,'#1c2320')];
  for(let i=0;i<3;i++){p.push(box(-5.6+i*5.6,-.1,-3.03,4.7,3.4,.08,'#191d1c'));p.push(box(-5.6+i*5.6,3.68,-3.13,4.2,.6,.06,['#d8ff36','#f05243','#71caff'][i]));}
  for(let i=0;i<8;i++)p.push(box(-7.9+i*2.25,4.95,-1.45,.12,2.7,.1,'#e4e8e6'));
  return T.mergeGeometries(p);
}
function tentGeometry(){const g=new T.ConeGeometry(4.4,2.6,4);g.rotateY(Math.PI/4);g.translate(0,4.1,0);const s=[colored(g,'#f0ede2'),box(0,2.5,0,6.1,.5,6.1,'#d8483d')];for(const x of [-1,1])for(const z of [-1,1])s.push(box(x*2.9,-.6,z*2.9,.12,3.3,.12,'#dfe3e0'));s.push(box(0,-.5,0,3.4,1.4,.8,'#46565f'));return T.mergeGeometries(s);}
function towerGeometry(){return T.mergeGeometries([...[-1,1].flatMap(x=>[-1,1].map(z=>box(x*.9,-.6,z*.9,.14,6,.14,'#6b757a'))),box(0,5.2,0,2.4,.15,2.4,'#444c50'),box(0,5.35,.9,2.4,1.1,.08,'#e8743a'),box(0,5.35,-.9,2.4,1.1,.08,'#e8743a'),box(0,7.6,0,2.8,.14,2.8,'#e8ebea'),box(0,5.35,0,.1,2.3,.1,'#6b757a')]);}

// Adds mirrored-world reflections and a water film to the road material.
export function wetSurface(material,uniforms,strength,puddle=false){
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,uniforms);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vSpot;varying vec4 vMirror;uniform mat4 uMirror;')
      .replace('#include <project_vertex>','#include <project_vertex>\nvSpot=(modelMatrix*vec4(transformed,1.)).xyz;vMirror=uMirror*vec4(vSpot,1.);');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vSpot;varying vec4 vMirror;uniform sampler2D uReflection;uniform float uWet,uReflect,uTime;
      float wh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float wn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+vec2(1,1)),f.x),f.y);}
      vec2 ripple(vec2 p){vec2 r=vec2(0.);for(int k=0;k<2;k++){vec2 q=p*(3.+float(k)*1.7)+float(k)*9.,c=floor(q),f=fract(q)-.5;float t=fract(uTime*1.3+wh(c)),d=length(f);r+=f/(d+.02)*sin(d*38.-t*22.)*smoothstep(.45*t+.04,.45*t,d)*(1.-t);}return r;}`)
      .replace('#include <opaque_fragment>',`
      {float film=${puddle?'smoothstep(1.,.35,length(vUv2*2.-1.)+(wn(vSpot.xz*1.6)-.5)*.5)':'(.35+.65*smoothstep(.35,.75,wn(vSpot.xz*.35)))'};
      float range=length(vViewPosition),facing=clamp(dot(normalize(vViewPosition),normal),0.,1.),fres=.03+.97*pow(1.-facing,${puddle?'3.2':'4.5'});
      vec2 shake=ripple(vSpot.xz)*uWet*.012*smoothstep(45.,4.,range)+(vec2(wn(vSpot.xz*5.),wn(vSpot.zx*5.+7.))-.5)*${puddle?'.008':'.035'};
      vec3 mirror=texture2D(uReflection,vMirror.xy/vMirror.w+shake).rgb;
      outgoingLight=mix(outgoingLight,mirror,clamp(fres*film*uReflect*${strength.toFixed(2)},0.,.92));
      ${puddle?'diffuseColor.a*=film*.9;':''}}
      #include <opaque_fragment>`);
    if(puddle){s.vertexShader=s.vertexShader.replace('varying vec3 vSpot;','varying vec2 vUv2;varying vec3 vSpot;').replace('#include <begin_vertex>','#include <begin_vertex>\nvUv2=uv;');s.fragmentShader=s.fragmentShader.replace('varying vec3 vSpot;','varying vec2 vUv2;varying vec3 vSpot;');}
  };
}
export function createCircuit(scene,track,weather,quality,uniforms){
  const rainy=weather.includes('rain'),heavy=weather==='Heavy rain',theme=themeOf(track),group=new T.Group(),half=track.width/2,disposable=[];scene.add(group);
  const own=o=>{disposable.push(o);return o;};
  const mesh=(geometry,material,{cast=false,receive=true}={})=>{const m=new T.Mesh(own(geometry),own(material));m.castShadow=cast;m.receiveShadow=receive;m.matrixAutoUpdate=false;group.add(m);return m;};
  const surfaces=buildCircuit(track),damp=rainy?.62:1,tone=(hex,k=1)=>new T.Color(hex).multiplyScalar(k);
  const road=new T.MeshStandardMaterial({...Tex.asphalt(),color:tone('#b9b7b2',rainy?(heavy?.42:.55):1),vertexColors:true,roughness:rainy?(heavy?.3:.42):.93,normalScale:new T.Vector2(rainy?.35:.9,rainy?.35:.9)});
  if(rainy)wetSurface(road,uniforms,heavy?1.05:.75);
  mesh(surfaces.road,road);
  const g=Tex.grass();
  mesh(surfaces.verge,new T.MeshStandardMaterial({...g,color:tone(theme.grass,damp),roughness:rainy?.7:1}));
  mesh(surfaces.grass,new T.MeshStandardMaterial({...g,color:tone(theme.grass,damp),roughness:rainy?.7:1}));
  mesh(surfaces.gravel,new T.MeshStandardMaterial({...Tex.gravel(),color:tone('#ffffff',rainy?.6:1),roughness:rainy?.75:1}));
  const kerbMaterial=new T.MeshStandardMaterial({color:tone('#ffffff',rainy?.75:1),roughness:rainy?.3:.65});
  kerbMaterial.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vKerb;').replace('#include <begin_vertex>','#include <begin_vertex>\nvKerb=uv;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vKerb;').replace('#include <color_fragment>',`#include <color_fragment>
      float calm=step(50000.,vKerb.y),band=step(.5,fract(vKerb.y*.5));vec3 stripe=mix(vec3(.62,.035,.03),vec3(.86,.86,.83),band);
      diffuseColor.rgb*=mix(stripe,vec3(.34,.36,.35),calm)*(vKerb.x>.62?.72:1.);`);};
  mesh(surfaces.kerb,kerbMaterial);
  mesh(surfaces.lines,new T.MeshStandardMaterial({color:'#dfe2dd',roughness:rainy?.3:.8,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
  const walls=buildWalls(track);
  mesh(walls.ads,new T.MeshStandardMaterial({map:Tex.adBoards(),roughness:rainy?.35:.6}),{cast:true});
  mesh(walls.blocks,new T.MeshStandardMaterial({map:Tex.crashBlocks(),roughness:rainy?.35:.7}),{cast:true});
  mesh(walls.plain,new T.MeshStandardMaterial({map:Tex.armco(),roughness:.45,metalness:.55}),{cast:true});
  const ground=new T.PlaneGeometry(6400,6400,1,1);ground.rotateX(-Math.PI/2);ground.translate(0,-.58,0);const uv=ground.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*700,uv.getY(i)*700);
  mesh(ground,new T.MeshStandardMaterial({map:g.map,color:tone(theme.grass,damp),roughness:1}));

  const at=(d,offset,y=0)=>view(...edgePoint(atTrack(track,d),offset,y));
  // Start line, grid boxes and the lights gantry.
  const paint=new Builder(),patch=(d0,d1,o0,o1,u=1,v=1)=>{const a=atTrack(track,d0),b=atTrack(track,d1),k=[[a,o0,0,0],[a,o1,u,0],[b,o0,0,v],[b,o1,u,v]].map(([p,o,s,t])=>paint.vertex(edgePoint(p,o,.008),UP,s,t));paint.quad(...k);};
  patch(2.9,4.3,-half+.3,half-.3,track.width/2,1);
  mesh(paint.geometry(),new T.MeshStandardMaterial({map:Tex.checker(),roughness:.8,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}));
  const boxes=new Builder();for(let i=0;i<10;i++){const o=i===0?0:i%2?2.4:-2.4,d=-i*7+2.85;for(const [d0,d1,a,b] of [[d,d+.14,-1.15,1.15],[d-1,d,-1.15,-1.03],[d-1,d,1.03,1.15]]){const p=atTrack(track,d0),q=atTrack(track,d1);boxes.quad(...[[p,a],[p,b],[q,a],[q,b]].map(([s,e])=>boxes.vertex(edgePoint(s,o+e,.009),UP,0,0)));}}
  mesh(boxes.geometry(),new T.MeshStandardMaterial({color:'#e9ebe6',roughness:.8,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}));
  const gantry=new T.Group(),pose=atTrack(track,9),span=track.width+17.5;gantry.position.set(...view(pose.x,0,pose.z));gantry.rotation.y=-pose.yaw;group.add(gantry);
  const frame=new T.Mesh(own(T.mergeGeometries([box(-span/2,-.5,0,.5,7.4,.5,'#2b3331'),box(span/2,-.5,0,.5,7.4,.5,'#2b3331'),box(0,6.4,0,span+.5,1.2,.6,'#1b211f'),box(0,5.35,-.05,4.4,.95,.35,'#0b0d0c')])),own(new T.MeshStandardMaterial({vertexColors:true,roughness:.6})));frame.castShadow=true;gantry.add(frame);
  const sign=new T.Mesh(own(new T.PlaneGeometry(span*.7,1)),own(new T.MeshStandardMaterial({map:Tex.adBoards(),roughness:.6})));sign.rotation.y=Math.PI;sign.position.set(0,7,-.32);sign.geometry.attributes.uv.array.forEach((v,i,a)=>{if(i%2===0)a[i]=v*.6;});gantry.add(sign);
  const lights=Array.from({length:5},(_,i)=>{const m=own(new T.MeshStandardMaterial({color:'#2a0705',emissive:'#ff1a0a',emissiveIntensity:0})),l=new T.Mesh(own(new T.CircleGeometry(.3,20)),m);l.rotation.y=Math.PI;l.position.set(1.7-i*.85,5.82,-.24);gantry.add(l);return m;});

  const layout=sceneryLayout(track),matrix=new T.Matrix4(),q=new T.Quaternion(),yAxis=new T.Vector3(0,1,0),tint=new T.Color();
  const instances=(geometry,list,{scale=()=>1,yaw=o=>-o.yaw+(o.side>0?-Math.PI/2:Math.PI/2),color,flat=false,cast=true}={})=>{
    if(!list.length)return;const m=new T.InstancedMesh(own(geometry),own(new T.MeshStandardMaterial({vertexColors:true,roughness:.9,side:flat?T.DoubleSide:T.FrontSide})),list.length);
    list.forEach((o,i)=>{const s=scale(o);matrix.compose(new T.Vector3(-o.x,0,o.z),q.setFromAxisAngle(yAxis,yaw(o)),new T.Vector3(s,s,s));m.setMatrixAt(i,matrix);if(color)m.setColorAt(i,tint.setScalar(color(o)));});
    m.castShadow=cast;m.receiveShadow=true;m.computeBoundingSphere();group.add(m);
  };
  const kinds=k=>layout.filter(o=>o.kind===k),shapes=trees();
  // Split forests into map tiles so distant ones can be culled.
  for(const name of Object.keys(shapes)){
    const tiles=new Map();for(const o of kinds('tree'))if(o.tree===name&&(quality.trees>=1||o.seed<quality.trees)){const key=Math.floor(o.x/220)+','+Math.floor(o.z/220);if(!tiles.has(key))tiles.set(key,[]);tiles.get(key).push(o);}
    for(const list of tiles.values())instances(shapes[name],list,{scale:o=>o.size*(name==='palm'?1.1:1.2),yaw:o=>o.seed*6.3,color:o=>.78+o.seed*.4,flat:name==='palm'});
  }
  // Local -Z faces the circuit for stands, garages and towers.
  const inward=o=>{const dir=new T.Vector3(...view(Math.cos(o.yaw)*o.side,0,-Math.sin(o.yaw)*o.side));return Math.atan2(dir.x,dir.z);};
  instances(standGeometry(),kinds('stand'),{yaw:inward});instances(pitGeometry(),kinds('pit'),{yaw:inward});instances(tentGeometry(),kinds('tent'),{yaw:inward});instances(towerGeometry(),kinds('tower'),{yaw:inward});
  const cheer={uTime:uniforms.uTime,uCheer:{value:.1}},person=own(personGeometry()),fans=own(crowdMaterial(cheer)),stands=[];
  for(const o of kinds('stand')){
    const yaw=inward(o),c=Math.cos(yaw),s=Math.sin(yaw),places=[];
    for(let row=0;row<9;row++)for(let k=0;k<34;k++){if(hash(row*41+k*3.3+o.index)>quality.crowd)continue;const x=-11.4+k*.69+hash(k+row*7)*.2,z=-4+row*.95;places.push({x:-o.x+x*c+z*s,y:.98+row*.55,z:o.z-x*s+z*c,yaw:yaw+Math.PI+(hash(k*row)-.5)*.6});}
    if(!places.length)continue;const crowd=peopleMesh(person,fans,places);crowd.receiveShadow=false;group.add(crowd);stands.push({mesh:crowd,x:o.x,z:o.z});
  }
  const flagWave=own(new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.8}));flagWave.onBeforeCompile=s=>{Object.assign(s.uniforms,{uTime:uniforms.uTime});s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float uTime;').replace('#include <begin_vertex>','#include <begin_vertex>\nfloat reach=max(0.,position.x-.05);transformed.z+=sin(position.x*3.4-uTime*6.5+instanceMatrix[3][0])*.24*reach;transformed.y+=sin(position.x*2.2-uTime*5.)*.07*reach;');};
  const flags=kinds('flag');if(flags.length){const cloth=new T.PlaneGeometry(1.9,1.15,10,1);cloth.translate(1,5.2,0);const geometry=own(T.mergeGeometries([colored(cloth.toNonIndexed(),'#ffffff'),box(0,-.6,0,.09,6.5,.09,'#cfd6d8')])),m=new T.InstancedMesh(geometry,flagWave,flags.length);flags.forEach((o,i)=>{matrix.compose(new T.Vector3(-o.x,0,o.z),q.setFromAxisAngle(yAxis,.6),new T.Vector3(1,1,1));m.setMatrixAt(i,matrix);m.setColorAt(i,tint.set(SHIRTS[i%5]));});m.castShadow=true;m.computeBoundingSphere();group.add(m);}

  // Catch fencing protects every grandstand.
  const net=new Builder(),posts=[];
  for(const o of [...kinds('stand'),...kinds('pit')]){
    const base=o.main||o.kind==='pit'?atTrack(track,(o.kind==='pit'?(o.index-2)*17+8:(o.index-1)*27)).index:o.index,d0=track.samples[base].s;let last;
    for(let k=-4;k<=4;k++){const p=atTrack(track,d0+k*3.6),e=edgePoint(p,o.side*(half+8.35)),n=[Math.cos(p.yaw),0,-Math.sin(p.yaw)],now=[0,1].map(t=>net.vertex([e[0],RUNOFF.wallHeight+t*2.5,e[2]],n,k*3.6/1.1,t*2.3));if(last)net.quad(last[0],now[0],last[1],now[1]);last=now;posts.push(box(-e[0],0,e[2],.09,3.95,.09,'#8b9599'));}
  }
  if(posts.length){mesh(net.geometry(),new T.MeshStandardMaterial({map:Tex.fence(),transparent:true,alphaTest:.12,opacity:.75,side:T.DoubleSide,depthWrite:false,roughness:.6,metalness:.4}),{receive:false});mesh(T.mergeGeometries(posts),new T.MeshStandardMaterial({vertexColors:true,roughness:.6}),{cast:true});}
  // Countdown boards before the heavy braking zones.
  const boards=[];for(let d=0;d<track.length;d+=10){const k=Math.abs(linePoint(track,d).curvature),before=Math.max(...[20,60,110].map(b=>Math.abs(linePoint(track,d-b).curvature)));if(k>.013&&before<.007){for(const [i,b] of [50,100,150].entries())boards.push({d:d-b,n:i+1,side:-Math.sign(linePoint(track,d).curvature)});d+=160;}}
  if(boards.length)mesh(T.mergeGeometries(boards.flatMap(b=>{const p=atTrack(track,b.d),[x,,z]=view(...edgePoint(p,b.side*(half+8.7))),parts=[box(0,1.2,0,1.25,1.5,.08,'#f4f4ef')];for(let i=0;i<b.n;i++){const g=new T.BoxGeometry(.2,1.25,.03);g.rotateZ(.42);g.translate((i-(b.n-1)/2)*.36,1.95,-.06);parts.push(colored(g,'#d4281e'));}for(const g of parts){g.rotateY(-p.yaw);g.translate(x,0,z);}return parts;})),new T.MeshStandardMaterial({vertexColors:true,roughness:.6}),{cast:true});

  // Horizon.
  const hills=new Builder(),N=120,color=new T.Color(theme.hill),peak=new T.Color(theme.peak);let before;
  const ridge=(a,s)=>.35+.65*Math.abs(Math.sin(a*3+s)*.5+Math.sin(a*7.3+s*2)*.3+Math.sin(a*17+s*5)*.14+Math.sin(a*41)*.05);
  for(let i=0;i<=N;i++){const a=i/N*Math.PI*2,row=[0,.35,.7,1,.6].map((t,k)=>{const r=1250+k*190,h=k===4?-20:theme.height*t*ridge(a,k===3?1.7:1.7+k*.12)*(k===0?0:1)-(k===0?4:0),c=color.clone().lerp(peak,clamp((h-theme.height*.42)/(theme.height*.3),0,1)*.95);return hills.vertex([Math.sin(a)*r,h,Math.cos(a)*r],UP,0,0,[c.r,c.g,c.b]);});if(before)for(let k=0;k<4;k++)hills.quad(before[k],before[k+1],row[k],row[k+1]);before=row;}
  const land=hills.geometry();land.computeVertexNormals();mesh(land,new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide}),{receive:false});

  if(rainy){
    const water=new Builder();for(const p of puddles(track,weather)){const a=atTrack(track,p.distance-p.length),b=atTrack(track,p.distance+p.length);water.quad(...[[a,-1,0,0],[a,1,1,0],[b,-1,0,1],[b,1,1,1]].map(([s,o,u,v])=>water.vertex(edgePoint(s,clamp(p.offset+o*p.radius,-half,half),.01),UP,u,v)));}
    const material=new T.MeshStandardMaterial({color:'#14191c',roughness:.06,metalness:0,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});wetSurface(material,uniforms,1.25,true);mesh(water.geometry(),material);
  }
  return {group,lights,cheer,stands,person,at,dispose(){scene.remove(group);group.traverse(o=>{if(o.isInstancedMesh){o.geometry.dispose();o.dispose();}});for(const d of disposable)d.dispose();}};
}
