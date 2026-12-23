import * as T from '../vendor/three.js';
import {atTrack,clamp,mod} from './core.js';
import {RUNOFF,barrierSegments,edgePoint} from './world.js';
import {linePoint} from './racing-line.js';
import {puddles,hash} from './puddles.js';
import {sceneryLayout,themeOf} from './scenery.js';
import {terrainGrid,TERRAIN} from './terrain.js';
import * as Tex from './textures.js';
import {personGeometry,crowdMaterial,peopleMesh} from './people.js';
import {treeShapes,treeMaterial} from './trees.js';
const FLAGS=['#d8ff36','#f05243','#71caff','#b19aff','#ffad4e'];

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
  list.push(track.length);return list.map(d=>{const p=atTrack(track,d===track.length?0:d),line=linePoint(track,d);return {...p,d,line:line.offset,bend:line.curvature,kerb:track.samples[p.index].kerb};});
}
// Side-by-side strips that never overlap, so nothing can flicker through anything else.
export function buildCircuit(track){
  const half=track.width/2,path=stations(track),road=new Builder(),verge=new Builder(),gravel=new Builder(),grass=new Builder(),kerb=new Builder(),lines=new Builder();
  const strip=(b,offsets,{uv,color,normal=(o,p)=>p.slope?[-Math.sin(p.yaw)*p.slope,1,-Math.cos(p.yaw)*p.slope]:UP,height=()=>0})=>{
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
    strip(kerb,()=>profile.map(([o])=>s*(half+o)),{height:o=>profile.find(([k])=>Math.abs(Math.abs(o)-half-k)<1e-6)[1],uv:(o,p)=>[Math.abs(o)-half,p.d/2.4+((p.kerb===1||!p.kerb&&Math.abs(p.bend)>.0022)?0:100000)]});
    strip(verge,()=>order([.85,1.6]).map(o=>s*(half+o)),{uv:(o,p)=>[o/4,p.d/4]});
    strip(gravel,()=>order([1.6,4.8,8.05]).map(o=>s*(half+o)),{uv:(o,p)=>[o/3.2,p.d/3.2]});
    strip(grass,()=>order([8.05,11,17,track.hilly?27:17.5]).map(o=>s*(half+o)),{uv:(o,p)=>[o/6,p.d/6],height:o=>{const e=Math.abs(o)-half-8.05;return e<.1?0:e<4?-.12:e<9.2?-.6:track.hilly?-2.6:-.62;}});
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
      const k=[target.vertex([p[0],p[1]+y0,p[2]],normal,flip?u1:u0,v0),target.vertex([q[0],q[1]+y0,q[2]],normal,flip?u0:u1,v0),target.vertex([p[0],p[1]+y1,p[2]],normal,flip?u1:u0,v1),target.vertex([q[0],q[1]+y1,q[2]],normal,flip?u0:u1,v1)];
      target.quad(...k);
    };
    face(a,b,-.1,h,n,false);
    const a2=[a[0]+back[0],a[1],a[2]+back[2]],b2=[b[0]+back[0],b[1],b[2]+back[2]];face(a2,b2,-.6,h,[-nx,0,-nz],true);
    const top=[target.vertex([a[0],a[1]+h,a[2]],UP,u0,.97),target.vertex([b[0],b[1]+h,b[2]],UP,u1,.97),target.vertex([a2[0],a2[1]+h,a2[2]],UP,u0,1),target.vertex([b2[0],b2[1]+h,b2[2]],UP,u1,1)];target.quad(...top);
  }
  return {ads:ads.geometry(),blocks:blocks.geometry(),plain:plain.geometry()};
}
const colored=(g,color,shade)=>{const f=g.index?g.toNonIndexed():g,n=f.attributes.position.count,c=new T.Color(color),a=new Float32Array(n*3);for(let i=0;i<n;i++){const v=shade?shade(f.attributes.position.getY(i),i):1;a.set([c.r*v,c.g*v,c.b*v],i*3);}f.setAttribute('color',new T.Float32BufferAttribute(a,3));if(!f.attributes.uv)f.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(n*2),2));return f;};
const box=(x,y,z,w,h,d,color)=>{const g=new T.BoxGeometry(w,h,d);g.translate(x,y+h/2,z);return colored(g,color);};
const bar=(a,b,r,color)=>{const p=new T.Vector3(...a),q=new T.Vector3(...b),d=q.clone().sub(p),g=new T.BoxGeometry(r,d.length(),r);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));g.translate((p.x+q.x)/2,(p.y+q.y)/2,(p.z+q.z)/2);return colored(g,color);};
// Foundations reach down so buildings never float on a slope.
const sink=g=>{const p=g.attributes.position;for(let i=0;i<p.count;i++)if(p.getY(i)<-.55)p.setY(i,-5);return g;};
// Local -Z faces the circuit. Structure and glass are separate because they need different materials.
function standGeometry(){
  const parts=[],rows=9,steel='#dfe4e6',dark='#39434a';
  for(let i=0;i<rows;i++){
    const y=1+i*.55,z=-4+i*.95;parts.push(box(0,-.6,z,24,1.6+i*.55,.95,i%2?'#a3a9aa':'#959c9e'));
    // Seats in blocks between the aisles.
    for(const x of [-9.1,-3.05,3.05,9.1]){parts.push(box(x,y+.18,z+.2,5.5,.07,.4,'#2a62a8'));parts.push(box(x,y+.2,z+.42,5.5,.36,.06,i%3===1?'#e9edef':'#2f6cba'));}
  }
  for(const x of [-6.1,0,6.1])for(let i=0;i<rows*2;i++)parts.push(box(x,.95+i*.275,-4.35+i*.475,.55,.14,.45,'#d8c23c'));
  parts.push(box(0,-.6,-4.55,24,2.1,.14,'#e6e9ea'),box(0,-.6,4.75,24.4,9.9,.25,'#68747b'));
  for(let i=0;i<9;i++)parts.push(box(-11.8+i*2.95,-.6,4.92,.16,9.9,.12,'#515c62'));
  for(const s of [-1,1]){
    for(let i=0;i<rows;i++)parts.push(box(s*12.12,-.6,-4+i*.95,.2,2.3+i*.55,.95,'#7b868c'));
    parts.push(bar([s*12.12,2.75,-4.4],[s*12.12,7.15,3.9],.07,steel));
  }
  for(let i=0;i<=16;i++)parts.push(box(-12+i*1.5,1.5,-4.55,.05,.75,.05,steel));parts.push(box(0,2.22,-4.55,24,.06,.06,steel),box(0,1.85,-4.55,24,.04,.04,steel));
  // Cantilever roof on trusses.
  const roof=new T.BoxGeometry(25.4,.14,11.6);roof.rotateX(.09);roof.translate(0,9.95,-.2);parts.push(colored(roof,'#f1f3f2'));
  for(let i=-3;i<=3;i++){const x=i*4.1;parts.push(bar([x,8.6,4.7],[x,9.55,-5.7],.12,dark),bar([x,9.42,4.7],[x,10.35,-5.7],.1,dark),box(x,-.6,4.55,.26,10,.26,dark));for(let k=0;k<5;k++){const z=4.4-k*2,h=8.63+(4.4-z)*.091;parts.push(bar([x,h,z],[x,h+.86,z-1],.07,dark),bar([x,h+.86,z-1],[x,h+.18,z-2],.07,dark));}}
  parts.push(box(0,9.75,-6,25.4,.95,.14,'#14304c'));
  return sink(T.mergeGeometries(parts));
}
const signGeometry=(w,h,y,z,u0,u1)=>{const g=new T.PlaneGeometry(w,h);g.rotateY(Math.PI);g.translate(0,y,z);const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,u0+(u1-u0)*uv.getX(i));return g;};
function pitGeometry(){
  const p=[box(0,-.6,1.4,16.9,5.2,7.2,'#dfe2e0'),box(0,4.6,.4,17,.3,9.8,'#232a29'),box(0,8.05,1,17,.26,9.4,'#eceeed'),box(0,8.31,2,10,.8,4,'#c4cac9'),box(0,3.62,-2.62,16.9,.98,.9,'#1b211f')];
  // Open garages with lit interiors, tool cabinets and tire racks.
  for(let i=0;i<3;i++){const x=-5.6+i*5.6,team=['#d8ff36','#f05243','#71caff'][i];
    p.push(box(x,-.08,-2.23,4.7,3.7,.04,'#3a4245'),box(x,.02,-2.28,4.7,.03,.1,'#8a9296'),box(x,2.2,-2.27,4.5,.7,.04,team),box(x-1.7,-.05,-2.45,.9,1.15,.4,'#c22f27'),box(x-1.7,1.1,-2.45,.9,.06,.44,'#e8eaea'),box(x+1.65,-.05,-2.5,1,.08,.5,'#6a7377'),box(x,3.35,-2.5,4.2,.06,.3,'#fbfdf4'));
    for(let k=0;k<3;k++)for(const s of [0,1]){const g=new T.CylinderGeometry(.34,.34,.3,12);g.translate(x+1.42+s*.5,.1+k*.31+.1,-2.5);p.push(colored(g,k%2?'#1b1c1e':'#232426'));}
    for(const s of [-1,1])p.push(box(x+s*2.55,-.6,-2.5,.42,4.3,.7,'#f3f5f3'));
    p.push(box(x,3.72,-3.1,4.4,.7,.06,team));}
  for(let i=0;i<=10;i++)p.push(box(-8+i*1.6,4.9,-1.75,.1,3.2,.12,'#e4e8e6'));p.push(box(0,4.9,-3.9,16.9,.08,.08,'#cfd5d5'),box(0,5.75,-4.2,16.9,.07,.07,'#e8ecec'));for(let i=0;i<=12;i++)p.push(box(-8.4+i*1.4,4.85,-4.2,.05,.95,.05,'#e8ecec'));
  for(const [x,w] of [[-5,1.6],[4,2.2]])p.push(box(x,8.31,.2,w,.7,1.4,'#a9b1b1'));
  return sink(T.mergeGeometries(p));
}
const pitGlass=()=>{const g=new T.BoxGeometry(16.4,3.1,6.4);g.translate(0,6.46,1.5);return g;};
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
  const ground=new T.PlaneGeometry(6400,6400,1,1);ground.rotateX(-Math.PI/2);ground.translate(0,track.hilly?-3:-.58,0);const uv=ground.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*700,uv.getY(i)*700);
  mesh(ground,new T.MeshStandardMaterial({map:g.map,color:tone(theme.grass,damp),roughness:1}));

  const grid=terrainGrid(track);
  if(grid){
    const land=new T.PlaneGeometry(TERRAIN.size*2,TERRAIN.size*2,TERRAIN.cells,TERRAIN.cells);land.rotateX(-Math.PI/2);const p=land.attributes.position,t=land.attributes.uv;
    for(let i=0;i<p.count;i++){const col=i%grid.n,row=Math.floor(i/grid.n),rim=col===0||row===0||col===grid.n-1||row===grid.n-1;p.setY(i,rim?-3.2:grid.h[row*grid.n+grid.n-1-col]-1.15);t.setXY(i,p.getX(i)/9,p.getZ(i)/9);}
    land.computeVertexNormals();mesh(land,new T.MeshStandardMaterial({map:g.map,color:tone(theme.grass,damp),roughness:1}));
  }
  const at=(d,offset,y=0)=>view(...edgePoint(atTrack(track,d),offset,y));
  // Start line, grid boxes and the lights gantry.
  const paint=new Builder(),patch=(d0,d1,o0,o1,u=1,v=1)=>{const a=atTrack(track,d0),b=atTrack(track,d1),k=[[a,o0,0,0],[a,o1,u,0],[b,o0,0,v],[b,o1,u,v]].map(([p,o,s,t])=>paint.vertex(edgePoint(p,o,.008),UP,s,t));paint.quad(...k);};
  patch(2.9,4.3,-half+.3,half-.3,track.width/2,1);
  mesh(paint.geometry(),new T.MeshStandardMaterial({map:Tex.checker(),roughness:.8,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}));
  const boxes=new Builder();for(let i=0;i<10;i++){const o=i===0?0:i%2?2.4:-2.4,d=-i*7+2.85;for(const [d0,d1,a,b] of [[d,d+.14,-1.15,1.15],[d-1,d,-1.15,-1.03],[d-1,d,1.03,1.15]]){const p=atTrack(track,d0),q=atTrack(track,d1);boxes.quad(...[[p,a],[p,b],[q,a],[q,b]].map(([s,e])=>boxes.vertex(edgePoint(s,o+e,.009),UP,0,0)));}}
  mesh(boxes.geometry(),new T.MeshStandardMaterial({color:'#e9ebe6',roughness:.8,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}));
  const gantry=new T.Group(),pose=atTrack(track,9),span=track.width+17.5;gantry.position.set(...view(pose.x,pose.y,pose.z));gantry.rotation.y=-pose.yaw;group.add(gantry);
  const frame=new T.Mesh(own(T.mergeGeometries([box(-span/2,-.5,0,.5,7.4,.5,'#2b3331'),box(span/2,-.5,0,.5,7.4,.5,'#2b3331'),box(0,6.4,0,span+.5,1.2,.6,'#1b211f'),box(0,5.35,-.05,4.4,.95,.35,'#0b0d0c')])),own(new T.MeshStandardMaterial({vertexColors:true,roughness:.6})));frame.castShadow=true;gantry.add(frame);
  const sign=new T.Mesh(own(new T.PlaneGeometry(span*.7,1)),own(new T.MeshStandardMaterial({map:Tex.adBoards(),roughness:.6})));sign.rotation.y=Math.PI;sign.position.set(0,7,-.32);sign.geometry.attributes.uv.array.forEach((v,i,a)=>{if(i%2===0)a[i]=v*.6;});gantry.add(sign);
  const lights=Array.from({length:5},(_,i)=>{const m=own(new T.MeshStandardMaterial({color:'#2a0705',emissive:'#ff1a0a',emissiveIntensity:0})),l=new T.Mesh(own(new T.CircleGeometry(.3,20)),m);l.rotation.y=Math.PI;l.position.set(1.7-i*.85,5.82,-.24);gantry.add(l);return m;});

  const layout=sceneryLayout(track),matrix=new T.Matrix4(),q=new T.Quaternion(),yAxis=new T.Vector3(0,1,0),tint=new T.Color();
  const instances=(geometry,list,{scale=()=>1,material,keep=false,yaw=o=>-o.yaw+(o.side>0?-Math.PI/2:Math.PI/2),color,flat=false,cast=true}={})=>{
    if(!list.length)return;const m=new T.InstancedMesh(keep?geometry:own(geometry),material||own(new T.MeshStandardMaterial({vertexColors:true,roughness:.9,side:flat?T.DoubleSide:T.FrontSide})),list.length);
    list.forEach((o,i)=>{const s=scale(o);matrix.compose(new T.Vector3(-o.x,o.y-(track.hilly?.5:0),o.z),q.setFromAxisAngle(yAxis,yaw(o)),new T.Vector3(s,s,s));m.setMatrixAt(i,matrix);if(color)m.setColorAt(i,tint.setScalar(color(o)));});
    m.castShadow=cast;m.receiveShadow=true;m.computeBoundingSphere();group.add(m);
  };
  const kinds=k=>layout.filter(o=>o.kind===k),shapes=treeShapes(),leaves=own(treeMaterial(uniforms,damp));
  // Split forests into map tiles so distant ones can be culled.
  for(const name of Object.keys(shapes)){
    const tiles=new Map();for(const o of kinds('tree'))if(o.tree===name&&(quality.trees>=1||o.seed<quality.trees)){const key=Math.floor(o.x/220)+','+Math.floor(o.z/220);if(!tiles.has(key))tiles.set(key,[]);tiles.get(key).push(o);}
    for(const list of tiles.values())instances(shapes[name],list,{scale:o=>o.size*(name==='palm'?1.1:1.2),yaw:o=>o.seed*6.3,color:o=>.8+o.seed*.35,material:leaves,keep:true});
  }
  // Local -Z faces the circuit for stands, garages and towers.
  const inward=o=>{const dir=new T.Vector3(...view(Math.cos(o.yaw)*o.side,0,-Math.sin(o.yaw)*o.side));return Math.atan2(dir.x,dir.z);};
  instances(standGeometry(),kinds('stand'),{yaw:inward});instances(pitGeometry(),kinds('pit'),{yaw:inward});
  instances(pitGlass(),kinds('pit'),{yaw:inward,material:own(new T.MeshStandardMaterial({color:'#4c6878',roughness:.12,metalness:.75}))});
  const board=own(new T.MeshStandardMaterial({map:Tex.adBoards(),roughness:.6}));instances(signGeometry(25,.85,10.22,-6.09,0,1),kinds('stand'),{yaw:inward,material:board});instances(signGeometry(24,1,.7,-4.64,.125,1),kinds('stand'),{yaw:inward,material:board});instances(tentGeometry(),kinds('tent'),{yaw:inward});instances(towerGeometry(),kinds('tower'),{yaw:inward});
  const cheer={uTime:uniforms.uTime,uCheer:{value:.1}},person=own(personGeometry()),fans=own(crowdMaterial(cheer)),stands=[];
  for(const o of kinds('stand')){
    const yaw=inward(o),c=Math.cos(yaw),s=Math.sin(yaw),places=[];
    for(let row=0;row<9;row++)for(let k=0;k<34;k++){if(hash(row*41+k*3.3+o.index)>quality.crowd)continue;const x=-11.4+k*.69+hash(k+row*7)*.2,z=-4+row*.95;places.push({x:-o.x+x*c+z*s,y:o.y-(track.hilly?.5:0)+.98+row*.55,z:o.z-x*s+z*c,yaw:yaw+Math.PI+(hash(k*row)-.5)*.6});}
    if(!places.length)continue;const crowd=peopleMesh(person,fans,places);own(crowd.geometry);crowd.receiveShadow=false;group.add(crowd);stands.push({mesh:crowd,x:o.x,z:o.z});
  }
  const flagWave=own(new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.8}));flagWave.onBeforeCompile=s=>{Object.assign(s.uniforms,{uTime:uniforms.uTime});s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float uTime;').replace('#include <begin_vertex>','#include <begin_vertex>\nfloat reach=max(0.,position.x-.05);transformed.z+=sin(position.x*3.4-uTime*6.5+instanceMatrix[3][0])*.24*reach;transformed.y+=sin(position.x*2.2-uTime*5.)*.07*reach;');};
  const flags=kinds('flag');if(flags.length){const cloth=new T.PlaneGeometry(1.9,1.15,10,1);cloth.translate(1,5.2,0);const geometry=own(T.mergeGeometries([colored(cloth.toNonIndexed(),'#ffffff'),box(0,-.6,0,.09,6.5,.09,'#cfd6d8')])),m=new T.InstancedMesh(geometry,flagWave,flags.length);flags.forEach((o,i)=>{matrix.compose(new T.Vector3(-o.x,o.y-(track.hilly?.5:0),o.z),q.setFromAxisAngle(yAxis,.6),new T.Vector3(1,1,1));m.setMatrixAt(i,matrix);m.setColorAt(i,tint.set(FLAGS[i%5]));});m.castShadow=true;m.computeBoundingSphere();group.add(m);}

  // Catch fencing protects every grandstand.
  const net=new Builder(),posts=[];
  for(const o of [...kinds('stand'),...kinds('pit')]){
    const base=o.main||o.kind==='pit'?atTrack(track,(o.kind==='pit'?(o.index-2)*17+8:(o.index-1)*27)).index:o.index,d0=track.samples[base].s;let last;
    for(let k=-4;k<=4;k++){const p=atTrack(track,d0+k*3.6),e=edgePoint(p,o.side*(half+8.35)),n=[Math.cos(p.yaw),0,-Math.sin(p.yaw)],now=[0,1].map(t=>net.vertex([e[0],e[1]+RUNOFF.wallHeight+t*2.5,e[2]],n,k*3.6/1.1,t*2.3));if(last)net.quad(last[0],now[0],last[1],now[1]);last=now;posts.push(box(-e[0],e[1],e[2],.09,3.95,.09,'#8b9599'));}
  }
  if(posts.length){mesh(net.geometry(),new T.MeshStandardMaterial({map:Tex.fence(),transparent:true,alphaTest:.12,opacity:.75,side:T.DoubleSide,depthWrite:false,roughness:.6,metalness:.4}),{receive:false});mesh(T.mergeGeometries(posts),new T.MeshStandardMaterial({vertexColors:true,roughness:.6}),{cast:true});}
  // Countdown boards before the heavy braking zones.
  const boards=[];for(let d=0;d<track.length;d+=10){const k=Math.abs(linePoint(track,d).curvature),before=Math.max(...[20,60,110].map(b=>Math.abs(linePoint(track,d-b).curvature)));if(k>.013&&before<.007){for(const [i,b] of [50,100,150].entries())boards.push({d:d-b,n:i+1,side:-Math.sign(linePoint(track,d).curvature)});d+=160;}}
  if(boards.length)mesh(T.mergeGeometries(boards.flatMap(b=>{const p=atTrack(track,b.d),[x,y,z]=view(...edgePoint(p,b.side*(half+8.7))),parts=[box(0,1.2,0,1.25,1.5,.08,'#f4f4ef')];for(let i=0;i<b.n;i++){const g=new T.BoxGeometry(.2,1.25,.03);g.rotateZ(.42);g.translate((i-(b.n-1)/2)*.36,1.95,-.06);parts.push(colored(g,'#d4281e'));}for(const g of parts){g.rotateY(-p.yaw);g.translate(x,y,z);}return parts;})),new T.MeshStandardMaterial({vertexColors:true,roughness:.6}),{cast:true});

  // Horizon.
  const hills=new Builder(),N=120,color=new T.Color(theme.hill),peak=new T.Color(theme.peak);let before;
  const ridge=(a,s)=>.35+.65*Math.abs(Math.sin(a*3+s)*.5+Math.sin(a*7.3+s*2)*.3+Math.sin(a*17+s*5)*.14+Math.sin(a*41)*.05);
  for(let i=0;i<=N;i++){const a=i/N*Math.PI*2,row=[0,.35,.7,1,.6].map((t,k)=>{const r=1250+k*190,h=k===4?-20:theme.height*t*ridge(a,k===3?1.7:1.7+k*.12)*(k===0?0:1)-(k===0?4:0),c=color.clone().lerp(peak,clamp((h-theme.height*.42)/(theme.height*.3),0,1)*.95);return hills.vertex([Math.sin(a)*r,h,Math.cos(a)*r],UP,0,0,[c.r,c.g,c.b]);});if(before)for(let k=0;k<4;k++)hills.quad(before[k],before[k+1],row[k],row[k+1]);before=row;}
  const land=hills.geometry();land.computeVertexNormals();mesh(land,new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide}),{receive:false});

  if(rainy){
    const water=new Builder();for(const p of puddles(track,weather)){const a=atTrack(track,p.distance-p.length),b=atTrack(track,p.distance+p.length);water.quad(...[[a,-1,0,0],[a,1,1,0],[b,-1,0,1],[b,1,1,1]].map(([s,o,u,v])=>water.vertex(edgePoint(s,clamp(p.offset+o*p.radius,-half,half),.01),UP,u,v)));}
    const material=new T.MeshStandardMaterial({color:'#14191c',roughness:.06,metalness:0,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});wetSurface(material,uniforms,1.25,true);mesh(water.geometry(),material);
  }
  return {group,lights,cheer,stands,person,at,dispose(){scene.remove(group);group.traverse(o=>{if(o.isInstancedMesh)o.dispose();});for(const d of disposable)d.dispose();}};
}
