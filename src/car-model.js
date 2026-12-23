import * as T from '../vendor/three.js';
import {TIRES} from './core.js';
import {liveryTexture} from './textures.js';
// The V26: a low-poly car in the spirit of nineties open-wheelers. Meters, Y up, +Z forward.
const WHEELS=[{x:.86,z:1.72,w:.4,r:.37,front:true},{x:-.86,z:1.72,w:.4,r:.37,front:true},{x:.84,z:-1.6,w:.54,r:.41},{x:-.84,z:-1.6,w:.54,r:.41}];
const flat=g=>{const f=g.index?g.toNonIndexed():g;for(const k of Object.keys(f.attributes))if(!['position','normal','uv'].includes(k))f.deleteAttribute(k);if(!f.attributes.uv)f.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(f.attributes.position.count*2),2));f.computeVertexNormals();return f;};
const merge=list=>T.mergeGeometries(list.map(flat));
const box=(x,y,z,w,h,l,rx=0,ry=0,rz=0)=>{const g=new T.BoxGeometry(w,h,l);g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);return g;};
const mirror=f=>[-1,1].flatMap(f);
// Eight-sided hull through [z, x, y, half width, half height, chamfer] sections, tail to nose.
// UVs unroll around the hull so liveries wrap over it.
function hull(sections,u0,u1){
  const pos=[],uv=[],ring=([z,x,y,w,h,c=.45])=>[[0,-1],[1-c,-1],[1,-1+c],[1,1-c],[1-c,1],[-1+c,1],[-1,1-c],[-1,-1+c],[-1+c,-1],[0,-1]].map(([a,b])=>[x+a*w,y+b*h,z]),turn=[0,.09,.18,.32,.43,.57,.68,.82,.91,1],rows=sections.map(ring);
  const put=(v,k)=>{pos.push(...v);uv.push(u0+(u1-u0)*turn[k],(v[2]+2.4)/5.25);};
  for(let i=0;i<rows.length-1;i++)for(let k=0;k<9;k++){const a=rows[i],b=rows[i+1];for(const [r,j] of [[a,k],[a,k+1],[b,k],[a,k+1],[b,k+1],[b,k]])put(r[j],j);}
  for(const [r,flip] of [[rows[0],true],[rows.at(-1),false]])for(let k=1;k<8;k++)for(const j of flip?[0,k+1,k]:[0,k,k+1])put(r[j],j);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));return g;
}
function bar(a,b,r=.022){const p=new T.Vector3(...a),q=new T.Vector3(...b),d=q.clone().sub(p),g=new T.BoxGeometry(r*2.4,d.length(),r);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));g.translate((p.x+q.x)/2,(p.y+q.y)/2,(p.z+q.z)/2);return g;}
const drum=(r,w,sides,x=0)=>{const g=new T.CylinderGeometry(r,r,w,sides);g.rotateZ(Math.PI/2);g.translate(x,0,0);return g;};
const ringOf=(r0,r1,x,sides,side)=>{const pos=[];for(let i=0;i<sides;i++){const [a,b]=[i,i+1].map(k=>k/sides*Math.PI*2),v=(r,t)=>[x,Math.cos(t)*r,Math.sin(t)*r],q=[v(r0,a),v(r1,a),v(r0,b),v(r1,a),v(r1,b),v(r0,b)];for(const k of side>0?[0,1,2,3,4,5]:[2,1,0,5,4,3])pos.push(...q[k]);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));return g;};
let set;
export function carGeometry(){
  if(set)return set;
  const body=merge([
    hull([[-2.3,0,.42,.07,.09],[-1.5,0,.46,.2,.24],[-.75,0,.49,.36,.31],[.1,0,.49,.38,.29],[.75,0,.49,.34,.25],[1.5,0,.49,.23,.17],[2.25,0,.44,.14,.1],[2.62,0,.4,.09,.05]],0,.36),
    hull([[-1.75,0,.68,.03,.12],[-.95,0,.84,.13,.24],[-.5,0,.93,.17,.23],[-.4,0,.95,.15,.2]],.36,.56),
    ...mirror(s=>hull([[-1.45,s*.36,.34,.12,.14],[-.75,s*.52,.4,.25,.21,.4],[.1,s*.58,.42,.29,.23,.35],[.52,s*.6,.42,.27,.21,.3]],.56,1))
  ]);
  const secondary=merge([...mirror(s=>box(s*.62,.86,.62,.2,.1,.08)),...mirror(s=>box(s*.33,.8,-.05,.07,.12,.9))]);
  const carbon=merge([box(0,.1,-.15,1.5,.05,3),box(0,.16,-1.98,1.1,.05,.8,.22),...[-.4,0,.4].map(x=>box(x,.17,-2.1,.03,.2,.6)),...mirror(s=>[bar([s*.28,.6,1.66],[s*.72,.42,1.74]),bar([s*.26,.4,1.95],[s*.72,.32,1.78]),bar([s*.26,.36,1.4],[s*.72,.32,1.66]),bar([s*.2,.56,-1.55],[s*.66,.46,-1.6]),bar([s*.2,.36,-1.2],[s*.66,.34,-1.5]),bar([s*.4,.74,.5],[s*.6,.84,.6],.014),bar([s*.12,.4,2.5],[s*.16,.16,2.62],.03)]),box(0,.62,-2.1,.06,.55,.24)]);
  const dark=merge([box(0,.79,.14,.5,.03,.86),box(0,.95,-.385,.24,.3,.03),...mirror(s=>box(s*.6,.43,.535,.42,.28,.03)),box(0,.42,-2.32,.14,.14,.06)]);
  const pad=merge([box(0,.9,-.3,.4,.18,.14)]);
  const frontMain=merge([box(0,.12,2.66,1.96,.04,.42)]),frontFlaps=merge(mirror(s=>box(s*.58,.22,2.48,.76,.035,.24,.42))),frontPlates=merge(mirror(s=>box(s*.98,.24,2.56,.04,.3,.66)));
  const rearMain=merge([box(0,1.0,-2.1,1.24,.045,.36,.14)]),rearFlap=merge([box(0,1.13,-2.34,1.24,.045,.26,.5)]),rearPlates=merge(mirror(s=>box(s*.64,.92,-2.2,.04,.58,.62)));
  const lamp=merge([box(0,.42,-2.37,.13,.16,.04)]);
  const helmet=new T.IcosahedronGeometry(.18,1);helmet.scale(.92,1.02,1.1);helmet.translate(0,.98,-.06);
  const head=merge([helmet]),visor=merge([box(0,1,.1,.27,.09,.09)]),stripe=merge([box(0,1.155,-.06,.09,.03,.3)]);
  const suit=merge([box(0,.8,-.08,.46,.14,.26),...mirror(s=>bar([s*.2,.82,-.02],[s*.13,.82,.36],.05))]);
  const wheel=merge([box(0,0,0,.28,.13,.03)]),gloves=merge(mirror(s=>box(s*.15,0,-.02,.08,.11,.09)));
  const wheels=WHEELS.map(w=>{const out=Math.sign(w.x),h=w.w/2;return {
    tire:merge([drum(w.r,w.w,12)]),band:merge([ringOf(w.r*.72,w.r*.86,out*(h+.004),12,out),ringOf(w.r*.72,w.r*.86,-out*(h+.004),12,-out)]),
    rim:merge([ringOf(w.r*.5,w.r*.62,out*(h+.006),12,out),...Array.from({length:5},(_,i)=>{const g=new T.BoxGeometry(.03,w.r*.52,.075);g.translate(out*(h+.004),w.r*.28,0);g.rotateX(i/5*Math.PI*2);return g;})]),
    nut:merge([drum(.05,.05,6,out*(h+.02))]),barrel:merge([ringOf(0,w.r*.6,out*(h+.002),12,out),ringOf(0,w.r*.6,-out*(h+.002),12,-out)]),disc:merge([ringOf(w.r*.2,w.r*.48,out*(h+.003),12,out)])};});
  return set={body,secondary,carbon,dark,pad,frontMain,frontFlaps,frontPlates,rearMain,rearFlap,rearPlates,lamp,helmet:head,visor,stripe,suit,wheel,gloves,wheels};
}
const colors=car=>({primary:car.primary||'#ffc72e',secondary:car.secondary||'#24306b',accent:car.accent||'#ffffff',rim:car.rim||'#e8dcc0'});
const FINISH={Matte:{roughness:1,metalness:0},Metallic:{roughness:.35,metalness:.55},Chrome:{roughness:.12,metalness:1}};
const CARBON='#2b2a38',DARK='#17151f',RUBBER='#24222c';
const LAYOUT=[['secondary','secondary'],['carbon','carbon'],['dark','dark'],['pad','dark'],['frontMain','secondary','front'],['frontFlaps','primary','front'],['frontPlates','accent','front'],['rearMain','secondary','rear'],['rearFlap','primary','rear'],['rearPlates','accent','rear'],['lamp','lamp']];
// Scene graph for one car, with named parts for animation.
export function createCar(car={},{ghost=false}={}){
  const g=carGeometry(),c=colors(car),group=new T.Group(),chassis=new T.Group(),parts={},materials={},finish={roughness:.55,metalness:.08,...FINISH[car.finish]};group.add(chassis);
  const make=(color,extra)=>ghost?materials.body:new T.MeshStandardMaterial({color,roughness:.8,metalness:0,...extra});
  materials.body=ghost?new T.MeshBasicMaterial({color:'#7df3ff',transparent:true,opacity:.4,depthWrite:false}):new T.MeshStandardMaterial({map:liveryTexture({...car,...c},512),...finish});
  for(const k of ['primary','secondary','accent'])materials[k]=make(c[k],finish);materials.carbon=make(CARBON);materials.dark=make(DARK);materials.tire=make(RUBBER,{roughness:1});materials.rim=make(c.rim,{roughness:.5,metalness:.3});materials.nut=make('#e23d3d');
  materials.band=make(TIRES[car.tire]?.color||TIRES.medium.color);materials.lamp=make('#5a1010',{emissive:'#ff2a14',emissiveIntensity:0});materials.disc=make('#4b4754',{emissive:'#ff6a1a',emissiveIntensity:0});materials.visor=make('#1b2c4a',{roughness:.15,metalness:.4});materials.suit=make(c.secondary);
  const add=(parent,geometry,material,cast=true)=>{const m=new T.Mesh(geometry,material);m.castShadow=cast&&!ghost;m.receiveShadow=!ghost;parent.add(m);return m;};
  add(chassis,g.body,materials.body);
  for(const [name,material,assembly] of LAYOUT){let parent=chassis;if(assembly){if(!parts[assembly]){parts[assembly]=new T.Group();chassis.add(parts[assembly]);}parent=parts[assembly];}add(parent,g[name],materials[material]);}
  parts.driver=new T.Group();chassis.add(parts.driver);add(parts.driver,g.helmet,materials.accent);add(parts.driver,g.stripe,materials.primary,false);add(parts.driver,g.visor,materials.visor,false);add(parts.driver,g.suit,materials.suit,false);
  parts.steering=new T.Group();parts.steering.position.set(0,.84,.42);parts.steering.rotation.x=.35;chassis.add(parts.steering);add(parts.steering,g.wheel,materials.dark,false);add(parts.steering,g.gloves,materials.accent,false);
  parts.wheels=WHEELS.map((w,i)=>{const steer=new T.Group(),spin=new T.Group();steer.position.set(w.x,w.r,w.z);group.add(steer);steer.add(spin);add(spin,g.wheels[i].tire,materials.tire);for(const name of ['barrel','band','disc','rim','nut'])add(spin,g.wheels[i][name],materials[name==='barrel'?'dark':name],false);return {steer,spin,...w};});
  return {group,chassis,parts,materials,setTire(tire){if(!ghost)materials.band.color.set(TIRES[tire]?.color||TIRES.medium.color);},
    dispose(){materials.body.map?.dispose();for(const m of new Set(Object.values(materials)))m.dispose();}};
}
// Flat list of colored triangles for the OBJ export and geometry checks.
export function carMesh(car={},tire='medium',damage=0){
  const g=carGeometry(),c={...colors(car),carbon:CARBON,dark:DARK,lamp:'#c22a1c'},faces=[];
  const put=(geometry,color,[ox,oy,oz]=[0,0,0])=>{const p=geometry.attributes.position;for(let i=0;i<p.count;i+=3)faces.push({c:color,p:[0,1,2].map(k=>[p.getX(i+k)+ox,p.getY(i+k)+oy,p.getZ(i+k)+oz])});};
  put(g.body,c.primary);for(const [name,color,assembly] of LAYOUT)if(assembly!=='front'||damage<85)put(g[name],c[color]);
  put(g.suit,c.secondary);put(g.wheel,DARK,[0,.84,.42]);put(g.gloves,c.accent,[0,.84,.42]);put(g.helmet,c.accent);put(g.stripe,c.primary);put(g.visor,'#1b2c4a');
  WHEELS.forEach((w,i)=>{const at=[w.x,w.r,w.z],m=g.wheels[i];put(m.tire,RUBBER,at);put(m.barrel,DARK,at);put(m.disc,'#4b4754',at);put(m.nut,'#e23d3d',at);put(m.band,TIRES[tire]?.color||'#f2cb55',at);put(m.rim,c.rim,at);});
  return faces;
}
export function carFiles(faces){
  const materials=[...new Set(faces.map(f=>f.c))],ids=new Map(),vertices=[],lines=[];let current='';
  const vertex=v=>{const key=v.map(n=>n.toFixed(4)).join(' ');if(!ids.has(key)){vertices.push('v '+key);ids.set(key,vertices.length);}return ids.get(key);};
  for(const f of faces){const m='usemtl material_'+materials.indexOf(f.c);if(m!==current)lines.push(current=m);lines.push('f '+f.p.map(vertex).join(' '));}
  const obj='# APEX V26 Formula car | meters | Y up | +Z forward\nmtllib apex-v26.mtl\no V26\n'+vertices.join('\n')+'\n'+lines.join('\n')+'\n';
  const mtl=materials.map((c,i)=>`newmtl material_${i}\nKd ${c.slice(1).match(/../g).map(v=>(parseInt(v,16)/255).toFixed(4)).join(' ')}\nKa 0.1 0.1 0.1\n`).join('\n');
  return {obj,mtl};
}
