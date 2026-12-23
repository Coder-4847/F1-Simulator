import * as T from '../vendor/three.js';
import {TEAMS,atTrack,clamp} from './core.js';
import {RUNOFF,barrierSegments,edgePoint} from './world.js';
import {linePoint} from './racing-line.js';
import {puddles,hash} from './puddles.js';
import {sceneryLayout,sceneryClear,themeOf} from './scenery.js';
import {terrainGrid,TERRAIN} from './terrain.js';
import * as Tex from './textures.js';
import {personGeometry,crowdMaterial,peopleMesh} from './people.js';
import {treeShapes,treeMaterial} from './trees.js';
import {PIT,boxAt,boxOffset,fromLine,laneOffset} from './pit-lane.js';
const FLAGS=['#ffc72e','#e8322f','#2f9bff','#8a4fe0','#1fae74'];

// The simulation is left-handed (X right, Z forward); Three.js is right-handed, so X flips here.
export const view=(x,y,z)=>[-x,y,z];
class Builder{
  constructor(){this.position=[];this.normal=[];this.uv=[];this.color=[];this.index=[];}
  vertex(p,n,u,v,c=[1,1,1]){this.position.push(-p[0],p[1],p[2]);this.normal.push(-n[0],n[1],n[2]);this.uv.push(u,v);this.color.push(...c);return this.position.length/3-1;}
  quad(a,b,c,d){this.index.push(a,b,c,b,d,c);}
  geometry(){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.position,3));g.setAttribute('normal',new T.Float32BufferAttribute(this.normal,3));g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));g.setAttribute('color',new T.Float32BufferAttribute(this.color,3));g.setIndex(this.index);return g;}
}
const UP=[0,1,0],APRON=[boxAt(-.5),boxAt(11.5)];
export function stations(track,spacing=3.5){
  const list=[];
  track.samples.forEach(p=>{const n=Math.max(1,Math.ceil(p.seg/spacing));for(let k=0;k<n;k++)list.push(p.s+p.seg*k/n);});
  // Extra stations put clean edges on the pit lane.
  const edges=[PIT.from,PIT.to,PIT.wallFrom,PIT.wallTo,...APRON].map(s=>(s+track.length)%track.length),kept=list.filter(d=>d===0||edges.every(e=>Math.abs(d-e)>.6));
  kept.push(...edges);kept.sort((a,b)=>a-b);kept.push(track.length);return kept.map(d=>{const p=atTrack(track,d===track.length?0:d),line=linePoint(track,d);return {...p,d,line:line.offset,bend:line.curvature,kerb:track.samples[p.index].kerb};});
}
// Side-by-side strips that never overlap, so nothing can flicker through anything else.
export function buildCircuit(track){
  const half=track.width/2,path=stations(track),road=new Builder(),verge=new Builder(),gravel=new Builder(),grass=new Builder(),kerb=new Builder(),lines=new Builder(),pit=new Builder();
  // s is the distance from the start line; the last station closes the lap.
  const inPit=p=>{const s=fromLine(track,p.d+.01);return s>=PIT.from-.02&&s<PIT.to-.02;};
  const onApron=p=>{const s=fromLine(track,p.d+.01);return s>=APRON[0]-.02&&s<APRON[1]-.02;};
  const strip=(b,offsets,{uv,color,skip,normal=(o,p)=>p.slope?[-Math.sin(p.yaw)*p.slope,1,-Math.cos(p.yaw)*p.slope]:UP,height=()=>0})=>{
    let previous;
    for(const p of path){
      const row=offsets(p).map((o,k)=>{const y=height(o,p);return b.vertex(edgePoint(p,o,y),normal(o,p,k),...uv(o,p,k),color?color(o,p):undefined);});
      if(previous&&!skip?.(previous.p))for(let k=0;k<row.length-1;k++)b.quad(previous[k],previous[k+1],row[k],row[k+1]);previous=row;row.p=p;
    }
  };
  const across=Array.from({length:15},(_,i)=>-half+track.width*i/14);
  strip(road,()=>across,{uv:(o,p)=>[o/6,p.d/6],color:(o,p)=>{
    // Rubber builds up where the cars run.
    const groove=Math.exp(-(((o-p.line)/1.7)**2))*(.16+Math.min(.2,Math.abs(p.bend)*14)),v=1-groove;return [v,v,v];}});
  for(const s of [-1,1]){
    const order=list=>s>0?list:list.slice().reverse();
    // Raised kerb with a sloped back edge.
    const profile=order([[0,0],[.12,.035],[.62,.075],[.85,.004]]);
    strip(kerb,()=>profile.map(([o])=>s*(half+o)),{height:o=>profile.find(([k])=>Math.abs(Math.abs(o)-half-k)<1e-6)[1],uv:(o,p)=>[Math.abs(o)-half,p.d/3+((p.kerb===1||!p.kerb&&Math.abs(p.bend)>.0022)?0:100000)]});
    const skip=s===PIT.side?inPit:undefined;
    strip(verge,()=>order([.85,1.6]).map(o=>s*(half+o)),{skip,uv:(o,p)=>[o/4,p.d/4]});
    strip(gravel,()=>order([1.6,4.8,8.05]).map(o=>s*(half+o)),{skip,uv:(o,p)=>[o/3.2,p.d/3.2]});
    strip(grass,()=>order([8.05,11,17,track.hilly?27:17.5]).map(o=>s*(half+o)),{skip:s===PIT.side?onApron:undefined,uv:(o,p)=>[o/6,p.d/6],height:o=>{const e=Math.abs(o)-half-8.05;return e<.1?0:e<4?-.12:e<9.2?-.6:track.hilly?-2.6:-.62;}});
    if(s===PIT.side)strip(pit,()=>order([8.05,12,24]).map(o=>s*(half+o)),{skip:p=>!onApron(p),uv:(o,p)=>[o/6,p.d/6]});
    if(s===PIT.side)strip(pit,()=>order([.85,1.95,5,8.05]).map(o=>s*(half+o)),{skip:p=>!inPit(p),uv:(o,p)=>[o/6,p.d/6]});
    strip(lines,()=>order([-.42,-.16]).map(o=>s*(half+o)),{height:()=>.006,uv:()=>[0,0]});
  }
  return {pit:pit.geometry(),road:road.geometry(),verge:verge.geometry(),gravel:gravel.geometry(),grass:grass.geometry(),kerb:kerb.geometry(),lines:lines.geometry()};
}
function buildWalls(track){
  const ads=new Builder(),blocks=new Builder(),plain=new Builder(),pit=new Builder(),runs={'-1':0,1:0,pit:0};
  for(const wall of barrierSegments(track)){
    const {a,b,nx,nz,length,index,side}=wall,at=fromLine(track,track.samples[index].s),bend=linePoint(track,track.samples[index].s).curvature;
    // The garages stand where the outer wall would be beside the pit boxes.
    if(!wall.pit&&side===PIT.side&&at>APRON[0]-6&&at<APRON[1])continue;
    const h=wall.pit?1.05:RUNOFF.wallHeight,t=RUNOFF.wallThickness*(wall.pit?.6:1),outside=Math.abs(bend)>.0065&&Math.sign(bend)!==side,main=Math.floor(index/12)%3!==1;
    const target=wall.pit?pit:outside?blocks:main?ads:plain,scale=wall.pit?6:outside?5:main?30:3,key=wall.pit?'pit':side,run=runs[key]+=length;
    const u0=-side*(run-length)/scale,u1=-side*run/scale,n=[nx,0,nz],back=[-nx*t,0,-nz*t];
    const face=(p,q,y0,y1,normal,flip,v0=0,v1=1)=>{
      const k=[target.vertex([p[0],p[1]+y0,p[2]],normal,flip?u1:u0,v0),target.vertex([q[0],q[1]+y0,q[2]],normal,flip?u0:u1,v0),target.vertex([p[0],p[1]+y1,p[2]],normal,flip?u1:u0,v1),target.vertex([q[0],q[1]+y1,q[2]],normal,flip?u0:u1,v1)];
      target.quad(...k);
    };
    face(a,b,-.1,h,n,false);
    const a2=[a[0]+back[0],a[1],a[2]+back[2]],b2=[b[0]+back[0],b[1],b[2]+back[2]];face(a2,b2,-.6,h,[-nx,0,-nz],true);
    const top=[target.vertex([a[0],a[1]+h,a[2]],UP,u0,.97),target.vertex([b[0],b[1]+h,b[2]],UP,u1,.97),target.vertex([a2[0],a2[1]+h,a2[2]],UP,u0,1),target.vertex([b2[0],b2[1]+h,b2[2]],UP,u1,1)];target.quad(...top);
  }
  return {ads:ads.geometry(),blocks:blocks.geometry(),plain:plain.geometry(),pit:pit.geometry()};
}
const colored=(g,color,shade)=>{const f=g.index?g.toNonIndexed():g,n=f.attributes.position.count,c=new T.Color(color),a=new Float32Array(n*3);for(let i=0;i<n;i++){const v=shade?shade(f.attributes.position.getY(i),i):1;a.set([c.r*v,c.g*v,c.b*v],i*3);}f.setAttribute('color',new T.Float32BufferAttribute(a,3));if(!f.attributes.uv)f.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(n*2),2));return f;};
const box=(x,y,z,w,h,d,color)=>{const g=new T.BoxGeometry(w,h,d);g.translate(x,y+h/2,z);return colored(g,color);};
const bar=(a,b,r,color)=>{const p=new T.Vector3(...a),q=new T.Vector3(...b),d=q.clone().sub(p),g=new T.BoxGeometry(r,d.length(),r);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));g.translate((p.x+q.x)/2,(p.y+q.y)/2,(p.z+q.z)/2);return colored(g,color);};
// Foundations reach down so buildings never float on a slope.
const sink=g=>{const p=g.attributes.position;for(let i=0;i<p.count;i++)if(p.getY(i)<-.55)p.setY(i,-5);return g;};
// Local -Z faces the circuit. Simple blocks with strong colors read best at low resolution.
function standGeometry(){
  const parts=[],rows=9;
  for(let i=0;i<rows;i++){
    const y=1+i*.55,z=-4+i*.95;parts.push(box(0,-.6,z,24,1.6+i*.55,.95,i%2?'#c9ced8':'#b7bdca'));
    for(const x of [-9.1,-3.05,3.05,9.1])parts.push(box(x,y+.1,z+.36,5.5,.4,.2,i%2?'#e8322f':'#2f6fe0'));
  }
  parts.push(box(0,-.6,-4.55,24,2.1,.16,'#ffffff'),box(0,-.6,4.75,24.4,9.9,.3,'#5b6478'),box(0,2.1,-4.55,24,.12,.12,'#ffffff'));
  for(const s of [-1,1])for(let i=0;i<rows;i++)parts.push(box(s*12.12,-.6,-4+i*.95,.2,2.3+i*.55,.95,'#8a93a6'));
  const roof=new T.BoxGeometry(25.4,.3,11.6);roof.rotateX(.09);roof.translate(0,9.95,-.2);parts.push(colored(roof,'#f6f7ff'));
  for(const x of [-12,-6,0,6,12])parts.push(box(x,-.6,4.4,.4,10.4,.4,'#404a60'),bar([x,8.7,4.6],[x,10.2,-5.6],.22,'#404a60'));
  parts.push(box(0,9.75,-6,25.4,1.1,.2,'#24306b'));
  return sink(T.mergeGeometries(parts));
}
const signGeometry=(w,h,y,z,u0,u1)=>{const g=new T.PlaneGeometry(w,h);g.rotateY(Math.PI);g.translate(0,y,z);const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,u0+(u1-u0)*uv.getX(i));return g;};
// Garages open straight onto the pit boxes, so the block reaches forward of its center.
const FRONT=-9.4,BAY=PIT.spacing;
function pitGeometry(){
  const p=[],white='#f2f3f8',floor='#8d90a0';
  p.push(box(0,4.1,-4,BAY*2,.5,11,white),box(0,-.6,.2,BAY*2,4.7,2.4,'#59607a'),box(0,4.6,-3.2,BAY*2,3,7.6,'#d5d9e6'),box(0,7.6,-3.6,BAY*2+.2,.35,9.2,white),box(0,-.55,-5,BAY*2,.57,9.4,floor));
  for(const s of [-1,0,1])p.push(box(s*BAY,-.6,-5,s?.35:.5,4.7,8.9,'#e3e6f0'));
  for(const s of [-1,1]){const x=s*BAY/2;
    p.push(box(x,3.75,-4.6,5.6,.12,.7,'#fffbe0'),box(x-2.5,.02,-3,1,1.3,2.2,'#e8322f'),box(x-2.5,1.32,-3,1.1,.1,2.3,'#30364a'),box(x+2.4,.02,-2.4,1,2,1,'#30364a'),box(x+2.4,1.2,-2.92,.8,.6,.06,'#7ee8ff'));
    for(let k=0;k<4;k++){const g=new T.CylinderGeometry(.37,.37,.4,8);g.translate(x+2.35,.25+k*.41,-5.4);p.push(colored(g,k%2?'#2a2833':'#3b3847'));}}
  p.push(box(0,4.6,FRONT+1.2,BAY*2,.9,.1,'#aab2c8'));for(let i=0;i<=4;i++)p.push(box((i-2)*BAY/2,4.6,FRONT+1.2,.14,1.1,.14,white));
  return sink(T.mergeGeometries(p));
}
const pitGlass=()=>{const g=new T.BoxGeometry(BAY*2-.8,1.7,.2);g.translate(0,6.1,-7.05);return colored(g,'#ffffff');};
// The parts in team colors: fascia, back wall and a stripe on the apron.
const pitTrim=()=>T.mergeGeometries([box(0,3.35,FRONT,BAY*2,.8,.3,'#ffffff'),box(0,.4,-1.1,BAY*2-.6,2.6,.1,'#ffffff'),box(0,7.95,-3.6,BAY*2,.25,9,'#ffffff')]);
function tentGeometry(){const g=new T.ConeGeometry(4.4,2.6,4);g.rotateY(Math.PI/4);g.translate(0,4.1,0);const s=[colored(g,'#ffffff'),box(0,2.5,0,6.1,.5,6.1,'#ff5a3c')];for(const x of [-1,1])for(const z of [-1,1])s.push(box(x*2.9,-.6,z*2.9,.16,3.3,.16,'#dfe3f0'));s.push(box(0,-.5,0,3.4,1.4,.8,'#2f6fe0'));return T.mergeGeometries(s);}
function towerGeometry(){return T.mergeGeometries([...[-1,1].flatMap(x=>[-1,1].map(z=>box(x*.9,-.6,z*.9,.18,6,.18,'#6b7590'))),box(0,5.2,0,2.4,.15,2.4,'#444c60'),box(0,5.35,.9,2.4,1.1,.1,'#ff8a2e'),box(0,5.35,-.9,2.4,1.1,.1,'#ff8a2e'),box(0,7.6,0,2.8,.2,2.8,'#ffffff'),box(0,5.35,0,.14,2.3,.14,'#6b7590')]);}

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
  const night=Boolean(theme.city)&&weather==='Clear',road=new T.MeshStandardMaterial({...Tex.asphalt(),color:tone(theme.city?'#a79fc8':'#ffffff',rainy?(heavy?.5:.62):1),vertexColors:true,roughness:rainy?(heavy?.3:.42):.95});
  if(rainy)wetSurface(road,uniforms,heavy?1.05:.75);
  mesh(surfaces.road,road);
  const lane=new T.MeshStandardMaterial({...Tex.asphalt(),color:tone(theme.city?'#c3b8e8':'#c8cbe0',rainy?.7:1.25),roughness:rainy?.5:.95});mesh(surfaces.pit,lane);
  const g=Tex.grass();
  mesh(surfaces.verge,new T.MeshStandardMaterial({...g,color:tone(theme.grass,damp),roughness:rainy?.7:1}));
  mesh(surfaces.grass,new T.MeshStandardMaterial({...g,color:tone(theme.grass,damp),roughness:rainy?.7:1}));
  mesh(surfaces.gravel,new T.MeshStandardMaterial({...Tex.gravel(),color:tone('#ffffff',rainy?.6:1),roughness:rainy?.75:1}));
  const kerbMaterial=new T.MeshStandardMaterial({color:tone('#ffffff',rainy?.75:1),roughness:rainy?.3:.65});
  kerbMaterial.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vKerb;').replace('#include <begin_vertex>','#include <begin_vertex>\nvKerb=uv;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vKerb;').replace('#include <color_fragment>',`#include <color_fragment>
      float calm=step(50000.,vKerb.y),band=step(.5,fract(vKerb.y*.5));vec3 stripe=mix(vec3(.82,.03,.05),vec3(1.),band);
      diffuseColor.rgb*=mix(stripe,vec3(.42,.42,.5),calm)*(vKerb.x>.62?.78:1.);`);};
  mesh(surfaces.kerb,kerbMaterial);
  mesh(surfaces.lines,new T.MeshStandardMaterial({color:'#ffffff',roughness:rainy?.3:.8,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
  const walls=buildWalls(track);
  const glow=(map,k)=>night||theme.city?{emissive:'#ffffff',emissiveMap:map,emissiveIntensity:k}:{};
  mesh(walls.ads,new T.MeshStandardMaterial({map:Tex.adBoards(),roughness:rainy?.35:.8,...glow(Tex.adBoards(),.75)}),{cast:true});
  if(walls.pit.index.count)mesh(walls.pit,new T.MeshStandardMaterial({map:Tex.nameBoard('PIT LANE','#ffffff','#e8322f'),roughness:.8}),{cast:true});
  mesh(walls.blocks,new T.MeshStandardMaterial({map:Tex.crashBlocks(),roughness:rainy?.35:.7}),{cast:true});
  mesh(walls.plain,new T.MeshStandardMaterial({map:Tex.armco(),roughness:.7,metalness:.1}),{cast:true});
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
  // Painted markings: grid slots, pit boxes in team colors, speed limit lines.
  const marks=new Builder(),stripe=(d0,d1,a,b,color='#ffffff')=>{const c=new T.Color(color),k=[c.r,c.g,c.b],n=Math.max(1,Math.ceil((d1-d0)/6));for(let i=0;i<n;i++){const p=atTrack(track,d0+(d1-d0)*i/n),q=atTrack(track,d0+(d1-d0)*(i+1)/n),[x,y]=a<b?[a,b]:[b,a];marks.quad(...[[p,x],[p,y],[q,x],[q,y]].map(([s,o])=>marks.vertex(edgePoint(s,o,.014),UP,0,0,k)));}};
  for(let i=0;i<10;i++){const o=i===0?0:i%2?2.4:-2.4,d=-i*7+2.85;stripe(d,d+.22,o-1.2,o+1.2);stripe(d-1.3,d,o-1.2,o-1);stripe(d-1.3,d,o+1,o+1.2);}
  const L=laneOffset(track),B=boxOffset(track),sg=PIT.side;
  stripe(PIT.wallFrom,PIT.wallTo,L-sg*1.25,L-sg*1.1);stripe(boxAt(-.5),boxAt(9.5),L+sg*1.12,L+sg*1.27,'#ffd23f');
  for(const d of [PIT.wallFrom,PIT.wallTo])for(const k of [0,1])stripe(d+k*.9,d+.5+k*.9,L-sg*1.3,L+sg*4.4,k?'#e8322f':'#ffffff');
  for(let d=PIT.from+14;d<PIT.wallFrom-4;d+=7)stripe(d,d+3.4,sg*(half+1.1),sg*(half+1.35));for(let d=PIT.wallTo+6;d<PIT.to-12;d+=7)stripe(d,d+3.4,sg*(half+1.1),sg*(half+1.35));
  for(let id=0;id<10;id++){const d=boxAt(id),c=TEAMS[Math.floor(id/2)].color,near=B-sg*1.05,far=B+sg*1.25;stripe(d-3,d+3,near,near+sg*.22,c);stripe(d-3,d+3,far-sg*.22,far,c);stripe(d+2.75,d+3,near,far,c);stripe(d-3,d-2.75,near,far,c);stripe(d+2.1,d+2.35,near+sg*.3,far-sg*.3);}
  mesh(marks.geometry(),new T.MeshStandardMaterial({vertexColors:true,roughness:.8,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}));
  const gantry=new T.Group(),pose=atTrack(track,9),span=track.width+17.5;gantry.position.set(...view(pose.x,pose.y,pose.z));gantry.rotation.y=-pose.yaw;group.add(gantry);
  const frame=new T.Mesh(own(T.mergeGeometries([box(-span/2,-.5,0,.6,7.4,.6,'#e8322f'),box(span/2,-.5,0,.6,7.4,.6,'#e8322f'),box(0,6.4,0,span+.6,1.4,.7,'#24306b'),box(0,5.15,-.05,5,1.25,.4,'#14121f')])),own(new T.MeshStandardMaterial({vertexColors:true,roughness:.6})));frame.castShadow=true;gantry.add(frame);
  const sign=new T.Mesh(own(new T.PlaneGeometry(span*.7,1)),own(new T.MeshStandardMaterial({map:Tex.adBoards(),roughness:.6})));sign.rotation.y=Math.PI;sign.position.set(0,7.1,-.37);sign.geometry.attributes.uv.array.forEach((v,i,a)=>{if(i%2===0)a[i]=v*.6;});gantry.add(sign);
  const lights=Array.from({length:5},(_,i)=>{const m=own(new T.MeshStandardMaterial({color:'#2a0705',emissive:'#ff1a0a',emissiveIntensity:0})),l=new T.Mesh(own(new T.CircleGeometry(.4,8)),m);l.rotation.y=Math.PI;l.position.set(1.84-i*.92,5.78,-.27);gantry.add(l);return m;});

  const layout=sceneryLayout(track),matrix=new T.Matrix4(),q=new T.Quaternion(),yAxis=new T.Vector3(0,1,0),tint=new T.Color();
  const instances=(geometry,list,{scale=()=>1,material,keep=false,yaw=o=>-o.yaw+(o.side>0?-Math.PI/2:Math.PI/2),color,paint,flat=false,cast=true}={})=>{
    if(!list.length)return;const m=new T.InstancedMesh(keep?geometry:own(geometry),material||own(new T.MeshStandardMaterial({vertexColors:true,roughness:.9,side:flat?T.DoubleSide:T.FrontSide})),list.length);
    list.forEach((o,i)=>{const s=scale(o);matrix.compose(new T.Vector3(-o.x,o.kind==='pit'?atTrack(track,boxAt(o.index*2+.5)).y:o.y-(track.hilly?.5:0),o.z),q.setFromAxisAngle(yAxis,yaw(o)),new T.Vector3(s,s,s));m.setMatrixAt(i,matrix);if(color)m.setColorAt(i,tint.setScalar(color(o)));if(paint)m.setColorAt(i,tint.set(paint(o)));});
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
  instances(pitGlass(),kinds('pit'),{yaw:inward,material:own(new T.MeshStandardMaterial({color:'#59c2f0',roughness:.2,metalness:.3,emissive:'#ffd76a',emissiveIntensity:theme.city?.7:0}))});
  instances(pitTrim(),kinds('pit'),{yaw:inward,paint:o=>TEAMS[o.index]?.color||'#24306b',material:own(new T.MeshStandardMaterial({vertexColors:true,roughness:.8}))});
  const board=own(new T.MeshStandardMaterial({map:Tex.adBoards(),roughness:.8,...glow(Tex.adBoards(),.7)}));instances(signGeometry(25,1,10.3,-6.13,0,.5),kinds('stand'),{yaw:inward,material:board});instances(signGeometry(24,1.1,.72,-4.65,.25,.75),kinds('stand'),{yaw:inward,material:board});instances(tentGeometry(),kinds('tent'),{yaw:inward});instances(towerGeometry(),kinds('tower'),{yaw:inward});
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
  for(const o of kinds('stand')){
    const base=o.main?atTrack(track,(o.index-1)*27).index:o.index,d0=track.samples[base].s;let last;
    for(let k=-4;k<=4;k++){const p=atTrack(track,d0+k*3.6),e=edgePoint(p,o.side*(half+8.35)),n=[Math.cos(p.yaw),0,-Math.sin(p.yaw)],now=[0,1].map(t=>net.vertex([e[0],e[1]+RUNOFF.wallHeight+t*2.5,e[2]],n,k*3.6/1.4,t*1.8));if(last)net.quad(last[0],now[0],last[1],now[1]);last=now;posts.push(box(-e[0],e[1],e[2],.09,3.95,.09,'#8b9599'));}
  }
  if(posts.length){mesh(net.geometry(),new T.MeshStandardMaterial({map:Tex.fence(),transparent:true,alphaTest:.3,side:T.DoubleSide,depthWrite:false,roughness:.6,metalness:.4}),{receive:false});mesh(T.mergeGeometries(posts),new T.MeshStandardMaterial({vertexColors:true,roughness:.6}),{cast:true});}
  // Countdown boards before the heavy braking zones.
  const boards=[];for(let d=0;d<track.length;d+=10){const k=Math.abs(linePoint(track,d).curvature),before=Math.max(...[20,60,110].map(b=>Math.abs(linePoint(track,d-b).curvature)));if(k>.013&&before<.007){for(const [i,b] of [50,100,150].entries())boards.push({d:d-b,n:i+1,side:-Math.sign(linePoint(track,d).curvature)});d+=160;}}
  if(boards.length)mesh(T.mergeGeometries(boards.flatMap(b=>{const p=atTrack(track,b.d),[x,y,z]=view(...edgePoint(p,b.side*(half+8.7))),parts=[box(0,1.2,0,1.25,1.5,.08,'#f4f4ef')];for(let i=0;i<b.n;i++){const g=new T.BoxGeometry(.2,1.25,.03);g.rotateZ(.42);g.translate((i-(b.n-1)/2)*.36,1.95,-.06);parts.push(colored(g,'#d4281e'));}for(const g of parts){g.rotateY(-p.yaw);g.translate(x,y,z);}return parts;})),new T.MeshStandardMaterial({vertexColors:true,roughness:.6}),{cast:true});

  // Tire stacks guard the outside of the tightest corners, and one bridge spans the longest clear stretch.
  const stack=[],bridge={bend:9};for(let d=120;d<track.length-240;d+=30){const k=Math.max(...[-40,-20,0,20,40].map(n=>Math.abs(linePoint(track,d+n).curvature)))+Math.abs(d/track.length-.5)*.002;if(k<bridge.bend)Object.assign(bridge,{bend:k,d});}
  for(const p of track.samples){const k=linePoint(track,p.s).curvature,s=fromLine(track,p.s);if(Math.abs(k)>.012){const side=-Math.sign(k);if(side===PIT.side&&s>PIT.from&&s<PIT.to)continue;for(let q=0;q<p.seg;q+=1.5){const [x,y,z]=at(p.s+q,side*(half+7.45));stack.push({x,y,z,c:Math.floor((p.s+q)/3)%2});}}}
  if(stack.length){const g=own(new T.CylinderGeometry(.5,.5,1.1,8));g.translate(0,.5,0);const m=new T.InstancedMesh(g,own(new T.MeshStandardMaterial({roughness:1})),stack.length);stack.forEach((o,i)=>{m.setMatrixAt(i,matrix.makeTranslation(o.x,o.y,o.z));m.setColorAt(i,tint.set(o.c?'#f4f4ff':'#e8322f'));});m.receiveShadow=true;m.computeBoundingSphere();group.add(m);}
  if(bridge.d&&track.scenery!=='none'){const p=atTrack(track,bridge.d),arch=new T.Group(),w=track.width+20;arch.position.set(...view(p.x,p.y,p.z));arch.rotation.y=-p.yaw;group.add(arch);
    const body=new T.Mesh(own(T.mergeGeometries([box(-w/2,-1.5,0,1.6,9.5,3,'#ffffff'),box(w/2,-1.5,0,1.6,9.5,3,'#ffffff'),box(0,6.6,0,w+1.6,.6,3,'#e8322f'),box(0,9.1,0,w+1.6,.4,3.2,'#e8322f')])),own(new T.MeshStandardMaterial({vertexColors:true,roughness:.9})));body.castShadow=true;arch.add(body);
    const face=own(new T.MeshStandardMaterial({map:Tex.adBoards(),roughness:.8,...glow(Tex.adBoards(),.8)}));for(const f of [0,1]){const g=own(new T.PlaneGeometry(w,2)),uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)*.375+f*.375);const m=new T.Mesh(g,face);m.position.set(0,8.15,f?1.3:-1.3);m.rotation.y=f?0:Math.PI;arch.add(m);}}
  // Horizon: layered ridges with one tone per face.
  const facets=[],ridge=(a,s)=>.35+.65*Math.abs(Math.sin(a*3+s)*.5+Math.sin(a*7.3+s*2)*.3+Math.sin(a*17+s*5)*.2),base=new T.Color(theme.hill),peak=new T.Color(theme.peak);
  for(let layer=0;layer<3;layer++){const N=64,r0=1150+layer*260,spot=i=>{const a=i/N*Math.PI*2,h=theme.height*(.4+layer*.42)*ridge(a,layer*2.1+1.3)*(i%2?1:.62);return {a,h};};
    for(let i=0;i<N;i++){const p=spot(i),q=spot((i+1)%N);q.a=(i+1)/N*Math.PI*2;const v=(a,h,r)=>[Math.sin(a)*r,h,Math.cos(a)*r],A=v(p.a,-12,r0),B=v(q.a,-12,r0),C=v(p.a,p.h,r0+90),D=v(q.a,q.h,r0+90);for(const [tri,k] of [[[A,C,B],.92],[[B,C,D],1.08]]){const high=Math.max(...tri.map(t=>t[1])),c=base.clone().lerp(peak,clamp((high-theme.height*.5)/(theme.height*.45),0,1)).multiplyScalar(k*damp);for(const t of tri)facets.push(t,[c.r,c.g,c.b]);}}}
  {const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(facets.filter((_,i)=>i%2===0).flat(),3));g.setAttribute('color',new T.Float32BufferAttribute(facets.filter((_,i)=>i%2).flat(),3));g.computeVertexNormals();mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),{receive:false});}
  if(theme.sea){const g=new T.PlaneGeometry(5200,1600);g.rotateX(-Math.PI/2);g.translate(0,track.hilly?-2.4:-.4,-1560);mesh(g,new T.MeshStandardMaterial({color:tone(theme.sea,damp),roughness:.35,metalness:.2}),{receive:false});
    const sails=[];for(let i=0;i<9;i++){const x=-900+i*230+hash(i)*120,z=-860-hash(i+5)*320,k=6+hash(i+9)*7,sail=new T.ConeGeometry(k*.5,k*1.6,3);sail.translate(x,k,z);sails.push(colored(sail,i%3?'#ffffff':'#ff6a4d'),box(x,-.6,z,k*1.4,1.6,k*.5,'#5b3a4e'));}mesh(T.mergeGeometries(sails),new T.MeshBasicMaterial({vertexColors:true}),{receive:false});}
  if(theme.city){
    const blocks=[],glass=[],signs=['#ff3f9e','#35e0ff','#ffd23f','#7dff6a'];for(let i=0;i<150;i++){const a=hash(i)*Math.PI*2,r=760+hash(i+300)*430,w=28+hash(i+600)*46,h=40+hash(i+900)**2*230,x=Math.sin(a)*r,z=Math.cos(a)*r;if(!sceneryClear(track,-x,z,w))continue;
      const g=new T.BoxGeometry(w,h,w),uv=g.attributes.uv;g.translate(x,h/2-4,z);for(let k=0;k<uv.count;k++){const roof=k>=8&&k<16;uv.setXY(k,roof?.005:uv.getX(k)*Math.max(1,Math.round(w/34)),roof?.995:uv.getY(k)*Math.max(1,Math.round(h/90)));}glass.push(g);
      if(i%3===0){const m=box(x,h-3,z,w*.8,2.5,w*.8,signs[i%4]);blocks.push(m);}if(i%4===0)blocks.push(box(x*.995-Math.sin(a)*w*.72,h*.35,z*.995-Math.cos(a)*w*.72,3,h*.4,3,signs[(i>>2)%4]));}
    const lit=Tex.windows();mesh(T.mergeGeometries(glass),new T.MeshStandardMaterial({color:'#3a2f66',map:lit,emissive:'#ffffff',emissiveMap:lit,emissiveIntensity:rainy?.7:1.05,roughness:.9}),{receive:false});mesh(T.mergeGeometries(blocks),new T.MeshBasicMaterial({vertexColors:true}),{receive:false});
    // Street lamps with pools of light on the road.
    const lamps=[],pools=new Builder();for(let d=20;d<track.length-10;d+=44){const side=Math.round(d/44)%2?1:-1;if(side===PIT.side&&Math.abs(fromLine(track,d))<190)continue;const [x,y,z]=at(d,side*(half+9)),p=atTrack(track,d),tip=at(d,side*(half+5));lamps.push(box(x,y-.5,z,.25,8.5,.25,'#4b4470'),bar([x,y+8,z],[tip[0],tip[1]+8.3,tip[2]],.2,'#4b4470'),box(tip[0],tip[1]+8,tip[2],1.3,.3,1.3,Math.round(d/44)%4<2?'#ffe9a8':'#ff9ad8'));
      const c=Math.round(d/44)%4<2?[1,.72,.35]:[1,.4,.75];for(let i=0;i<10;i++){const a0=i/10*Math.PI*2,a1=(i+1)/10*Math.PI*2,dot=(k,a,s)=>pools.vertex(edgePoint(atTrack(track,d+Math.cos(a)*7.5*k),side*(half-2.5)+Math.sin(a)*4.5*k,.012),UP,0,0,c.map(v=>v*s)),m=dot(0,0,1),n=dot(1,a0,0),o=dot(1,a1,0);pools.index.push(m,n,o);}void p;}
    mesh(T.mergeGeometries(lamps),new T.MeshBasicMaterial({vertexColors:true}),{receive:false});mesh(pools.geometry(),new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.4,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),{receive:false});
  }
  // Hot-air balloons drift over the countryside.
  const balloons=[];if(!theme.city&&!heavy)for(let i=0;i<5;i++){const g=new T.Group(),a=i*1.31+.4,r=330+i*75,c=[['#e8322f','#ffd23f'],['#2f9bff','#ffffff'],['#8a4fe0','#ffc72e'],['#1fae74','#ffffff'],['#ff8a2e','#24306b']][i],f=new T.IcosahedronGeometry(9,1),n=f.attributes.position.count,k=new Float32Array(n*3);for(let t=0;t<n;t+=3){const y=(f.attributes.position.getY(t)+f.attributes.position.getY(t+1)+f.attributes.position.getY(t+2))/3,x=Math.atan2(f.attributes.position.getX(t),f.attributes.position.getZ(t)),col=new T.Color(c[Math.abs(y)<3?1:Math.floor((x+3.2)*1.3)%2?0:1]);for(let q=0;q<3;q++)k.set([col.r,col.g,col.b],(t+q)*3);}f.setAttribute('color',new T.Float32BufferAttribute(k,3));f.scale(1,1.15,1);f.translate(0,12,0);f.computeVertexNormals();
    g.add(new T.Mesh(own(T.mergeGeometries([f,box(0,-3,0,2.4,2,2.4,'#8a5a34'),bar([-1,-1,0],[-4,4.5,0],.2,'#fff'),bar([1,-1,0],[4,4.5,0],.2,'#fff')])),own(new T.MeshLambertMaterial({vertexColors:true}))));g.position.set(Math.sin(a)*r,75+i*16,Math.cos(a)*r);group.add(g);balloons.push(g);}

  if(rainy){
    const water=new Builder();for(const p of puddles(track,weather)){const a=atTrack(track,p.distance-p.length),b=atTrack(track,p.distance+p.length);water.quad(...[[a,-1,0,0],[a,1,1,0],[b,-1,0,1],[b,1,1,1]].map(([s,o,u,v])=>water.vertex(edgePoint(s,clamp(p.offset+o*p.radius,-half,half),.01),UP,u,v)));}
    const material=new T.MeshStandardMaterial({color:'#3a5672',roughness:.06,metalness:0,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});wetSurface(material,uniforms,1.25,true);mesh(water.geometry(),material);
  }
  return {group,lights,balloons,cheer,stands,person,at,dispose(){scene.remove(group);group.traverse(o=>{if(o.isInstancedMesh)o.dispose();});for(const d of disposable)d.dispose();}};
}
