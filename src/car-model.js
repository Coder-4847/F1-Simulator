import * as T from '../vendor/three.js';
import {TIRES} from './core.js';
import {liveryTexture} from './textures.js';
// The V26: meters, Y up, +Z forward. Geometry is built once and shared by every car.
const WHEELS=[{x:.8,z:1.72,w:.3,r:.355,front:true},{x:-.8,z:1.72,w:.3,r:.355,front:true},{x:.785,z:-1.62,w:.4,r:.365},{x:-.785,z:-1.62,w:.4,r:.365}];
export const EYE=[0,.95,-.12];
function catmull(a,b,c,d,t){return .5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t);}
// Superellipse cross-sections joined into a smooth hull. Sections run tail to nose.
function loft(sections,{ring=28,sub=5,u0=0,u1=1,z0=-2.4,z1=2.85}={}){
  const keys=['z','x','y','w','h','n'],full=sections.map(s=>({x:0,n:2.4,...s})),rows=[];
  for(let i=0;i<full.length-1;i++)for(let k=0;k<(i===full.length-2?sub+1:sub);k++){
    const a=full[Math.max(0,i-1)],b=full[i],c=full[i+1],d=full[Math.min(full.length-1,i+2)],row={};
    for(const key of keys)row[key]=catmull(a[key],b[key],c[key],d[key],k/sub);rows.push(row);
  }
  const pos=[],uv=[],index=[];
  for(const s of rows)for(let j=0;j<=ring;j++){
    const a=-Math.PI/2+j/ring*Math.PI*2,c=Math.cos(a),q=Math.sin(a),e=2/s.n;
    pos.push(s.x+Math.max(.004,s.w)*Math.sign(c)*Math.abs(c)**e,s.y+Math.max(.004,s.h)*Math.sign(q)*Math.abs(q)**e,s.z);
    uv.push(u0+(u1-u0)*j/ring,(s.z-z0)/(z1-z0));
  }
  const n=ring+1;
  for(let i=0;i<rows.length-1;i++)for(let j=0;j<ring;j++){const a=i*n+j,b=a+1,c=a+n,d=c+1;index.push(a,b,c,b,d,c);}
  for(let j=1;j<ring-1;j++){index.push(0,j+1,j);const e=(rows.length-1)*n;index.push(e,e+j,e+j+1);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();
  // Weld shading across the ring seam.
  const no=g.attributes.normal;for(let i=0;i<rows.length;i++){const a=i*n,b=a+ring,v=[0,1,2].map(k=>no.array[a*3+k]+no.array[b*3+k]),l=Math.hypot(...v)||1;for(const m of [a,b])no.setXYZ(m,v[0]/l,v[1]/l,v[2]/l);}
  return g;
}
const box=(x,y,z,w,h,l,rx=0,ry=0,rz=0)=>{const g=new T.BoxGeometry(w,h,l);g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);return g;};
function rod(a,b,r=.014,flat=1){
  const p=new T.Vector3(...a),q=new T.Vector3(...b),d=q.clone().sub(p),g=new T.CylinderGeometry(r,r,d.length(),6);
  g.scale(flat,1,1);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));g.translate((p.x+q.x)/2,(p.y+q.y)/2,(p.z+q.z)/2);return g;
}
// A cambered wing section swept across the span.
function wing(half,shape,segments=18){
  const pos=[],index=[],profile=[[0,0],[.25,.045],[.6,.05],[1,.012],[1,0],[.6,.018],[.25,.008]];
  for(let i=0;i<=segments;i++){
    const x=-half+2*half*i/segments,s=shape(Math.abs(x)/half),c=Math.cos(s.a),q=Math.sin(s.a);
    for(const [t,h] of profile){const l=t*s.c,k=h*s.c*1.6;pos.push(x,s.y+l*q+k*c,s.z-l*c+k*q);}
  }
  const n=profile.length;
  for(let i=0;i<segments;i++)for(let j=0;j<n;j++){const a=i*n+j,b=i*n+(j+1)%n,c=a+n,d=b+n;index.push(a,b,c,b,d,c);}
  for(let j=1;j<n-1;j++){index.push(0,j+1,j);const e=segments*n;index.push(e,e+j,e+j+1);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(index);const flat=g.toNonIndexed();flat.computeVertexNormals();return flat;
}
function plate(points,x,thick){const s=new T.Shape(points.map(([z,y])=>new T.Vector2(z,y))),g=new T.ExtrudeGeometry(s,{depth:thick,bevelEnabled:false});g.rotateY(-Math.PI/2);g.translate(x+thick/2,0,0);return g;}
function merge(list){
  return T.mergeGeometries(list.map(g=>{const f=g.index?g.toNonIndexed():g.clone();for(const k of Object.keys(f.attributes))if(!['position','normal','uv'].includes(k))f.deleteAttribute(k);
    if(!f.attributes.uv)f.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(f.attributes.position.count*2),2));return f;}));
}
let shared;
export function carGeometry(){
  if(shared)return shared;
  const mirror=f=>[-1,1].flatMap(f);
  const body=merge([
    loft([{z:-2.32,y:.42,w:.06,h:.07},{z:-2,y:.43,w:.12,h:.15},{z:-1.4,y:.47,w:.2,h:.25},{z:-.9,y:.5,w:.29,h:.31},{z:-.45,y:.5,w:.36,h:.31,n:2.8},{z:0,y:.48,w:.38,h:.29,n:3},{z:.5,y:.47,w:.36,h:.27,n:3},{z:1,y:.45,w:.3,h:.215,n:2.8},{z:1.6,y:.4,w:.215,h:.15,n:2.6},{z:2.2,y:.33,w:.15,h:.098},{z:2.62,y:.265,w:.112,h:.062},{z:2.8,y:.235,w:.07,h:.03}],{u1:.5}),
    loft([{z:-2.15,y:.62,w:.012,h:.2},{z:-1.8,y:.62,w:.02,h:.27},{z:-1.2,y:.68,w:.075,h:.29},{z:-.75,y:.76,w:.14,h:.27},{z:-.44,y:.82,w:.155,h:.225,n:2.8}],{u1:.5}),
    ...mirror(s=>loft([{z:-1.95,x:s*.26,y:.2,w:.05,h:.05},{z:-1.55,x:s*.33,y:.27,w:.12,h:.11},{z:-1,x:s*.44,y:.36,w:.2,h:.17},{z:-.4,x:s*.52,y:.42,w:.245,h:.2,n:2.9},{z:.1,x:s*.53,y:.45,w:.24,h:.185,n:3.2},{z:.34,x:s*.52,y:.47,w:.21,h:.15,n:3.4}],{u0:.5,u1:1,ring:22}))
  ]);
  const floor=new T.Shape([[.3,1.05],[.52,.75],[.76,.45],[.79,-1.05],[.6,-1.75],[.46,-2.1],[-.46,-2.1],[-.6,-1.75],[-.79,-1.05],[-.76,.45],[-.52,.75],[-.3,1.05]].map(p=>new T.Vector2(...p)));
  const slab=new T.ExtrudeGeometry(floor,{depth:.035,bevelEnabled:false});slab.rotateX(Math.PI/2);slab.translate(0,.115,0);
  const halo=new T.TubeGeometry(new T.CatmullRomCurve3([[-.33,.72,-.42],[-.345,.9,-.22],[-.33,.99,.1],[-.22,1.03,.42],[0,1.035,.56],[.22,1.03,.42],[.33,.99,.1],[.345,.9,-.22],[.33,.72,-.42]].map(p=>new T.Vector3(...p))),40,.027,8);
  const arms=mirror(s=>[[1.72,.66],[-1.62,.6]].flatMap(([z,x])=>[
    rod([s*.17,.5,z+.22],[s*x,.52,z],.013,1.8),rod([s*.17,.5,z-.24],[s*x,.52,z],.013,1.8),rod([s*.16,.25,z+.24],[s*x,.24,z],.013,1.8),rod([s*.16,.25,z-.26],[s*x,.24,z],.013,1.8),rod([s*.2,.55,z+.05],[s*x,.25,z],.012)]));
  const secondary=merge([slab,halo,rod([0,1.03,.56],[0,.7,.84],.017,1.1),...arms,
    ...mirror(s=>[box(s*.5,.79,.52,.18,.075,.05),rod([s*.34,.68,.5],[s*.48,.76,.52],.01),box(s*.78,.15,-.35,.02,.06,1.5)]),
    box(0,.62,-2.05,.03,.62,.16,.12),wing(.6,()=>({y:.4,z:-2.02,c:.2,a:.3}),4),box(0,.09,.1,.28,.03,2.6),box(0,1.075,-.52,.05,.05,.12)]);
  const dark=merge([(()=>{const g=new T.CircleGeometry(.13,18);g.scale(1,1.4,1);g.translate(0,.83,-.432);return g;})(),
    ...mirror(s=>{const g=new T.PlaneGeometry(.36,.23);g.translate(s*.52,.475,.352);return g;}),
  ]);
  const mirrors=merge(mirror(s=>box(s*.5,.79,.492,.155,.055,.008)));
  const cockpit=new T.SphereGeometry(.27,20,10);cockpit.scale(.8,.12,1.15);cockpit.translate(0,.768,-.04);
  const frontMain=merge([wing(.94,t=>({y:.075+.03*t*t,z:2.86-.16*t,c:.24,a:.05+.03*t})),wing(.94,t=>({y:.115+.05*t*t,z:2.68-.13*t,c:.16,a:.2}))]);
  const frontFlaps=merge([wing(.94,t=>({y:.15+.07*t*t,z:2.56-.1*t,c:.15,a:.38})),wing(.94,t=>({y:.2+.08*t*t,z:2.45-.07*t,c:.13,a:.52}))]);
  const frontPlates=merge(mirror(s=>plate([[2.78,.05],[2.3,.05],[2.27,.32],[2.42,.35],[2.72,.2]],s*.945,.016)));
  const rearMain=merge([wing(.6,t=>({y:.88-.05*t**4,z:-2.05,c:.3,a:.16}),12)]);
  const rearFlap=wing(.59,()=>({y:.96,z:-2.3,c:.19,a:.62}),8);
  const rearPlates=merge(mirror(s=>plate([[-1.98,.98],[-2.02,.62],[-2.2,.42],[-2.44,.42],[-2.5,1.1],[-2.1,1.1]],s*.605,.018)));
  const lamp=box(0,.37,-2.36,.09,.14,.03);
  const helmet=new T.SphereGeometry(.135,22,16);helmet.scale(1,1.04,1.12);helmet.translate(0,.875,-.06);
  const visor=new T.SphereGeometry(.139,20,8,Math.PI*.13,Math.PI*.74,Math.PI*.36,Math.PI*.2);visor.scale(1,1.04,1.12);visor.translate(0,.875,-.06);
  const wheel=merge([box(0,0,0,.27,.13,.022),...mirror(s=>rod([s*.135,-.075,0],[s*.135,.075,0],.017)),...mirror(s=>{const g=new T.SphereGeometry(.034,10,8);g.scale(.9,1.25,1.1);g.translate(s*.135,0,-.012);return g;})]);
  const dash=new T.PlaneGeometry(.15,.075);dash.rotateY(Math.PI);dash.translate(0,.02,-.013);
  const wheels=WHEELS.map(w=>{
    const h=w.w/2,profile=[[.215,-h*.92],[.29,-h],[w.r-.025,-h*.93],[w.r-.004,-h*.76],[w.r,-h*.4],[w.r,h*.4],[w.r-.004,h*.76],[w.r-.025,h*.93],[.29,h],[.215,h*.92]];
    const tire=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),36);tire.rotateZ(Math.PI/2);
    const bands=[-1,1].flatMap(s=>[0,1].map(k=>{const g=new T.TorusGeometry(w.r-.07,.011,5,22,Math.PI*.72);g.scale(1,1,.35);g.rotateZ(k*Math.PI+.4);g.rotateY(Math.PI/2);g.translate(s*(h*.985),0,0);return g;}));
    const spokes=[-1,1].flatMap(s=>Array.from({length:9},(_,i)=>{const g=new T.BoxGeometry(.016,.17,.034);g.translate(0,.125,0);g.rotateX(i/9*Math.PI*2);g.translate(s*(h*.8),0,0);return g;}));
    const barrel=new T.CylinderGeometry(.218,.218,w.w*.9,28,1,true);barrel.rotateZ(Math.PI/2);
    const hub=new T.CylinderGeometry(.052,.052,w.w*.86,14);hub.rotateZ(Math.PI/2);
    return {tire,band:merge(bands),rim:merge([...spokes,hub]),barrel:merge([barrel])};
  });
  shared={body,mirrors,cockpit,secondary,dark,frontMain,frontFlaps,frontPlates,rearMain,rearFlap,rearPlates,lamp,helmet,visor,wheel,dash,wheels};return shared;
}
const colors=car=>({primary:car.primary||'#d8ff36',secondary:car.secondary||'#222b25',accent:car.accent||'#f4f6e9',rim:car.rim||'#9ca394'});
const LAYOUT=[['secondary','secondary'],['dark','dark'],['frontMain','secondary','front'],['frontFlaps','primary','front'],['frontPlates','accent','front'],['rearMain','primary','rear'],['rearFlap','accent','rear'],['rearPlates','secondary','rear'],['lamp','lamp']];

// Scene graph for one car, with named parts for animation.
export function createCar(car={},{ghost=false,glossy=false}={}){
  const g=carGeometry(),c=colors(car),group=new T.Group(),chassis=new T.Group(),parts={},materials={};
  group.add(chassis);
  const make=(color,roughness,metalness)=>ghost?new T.MeshBasicMaterial({color:'#8fe9ff',transparent:true,opacity:.3,depthWrite:false}):new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide});
  const Paint=glossy?T.MeshPhysicalMaterial:T.MeshStandardMaterial,gloss=glossy?{clearcoat:1,clearcoatRoughness:.08}:{};
  materials.body=ghost?make():new Paint({map:liveryTexture({...car,...c}),roughness:.34,metalness:.12,...gloss});
  materials.primary=ghost?materials.body:new Paint({color:c.primary,roughness:.34,metalness:.12,side:T.DoubleSide,...gloss});
  materials.secondary=ghost?materials.body:make(c.secondary,.42,.35);materials.accent=ghost?materials.body:new Paint({color:c.accent,roughness:.34,metalness:.1,side:T.DoubleSide,...gloss});
  materials.dark=ghost?materials.body:make('#0b0d0c',.75,0);materials.tire=ghost?materials.body:make('#17181a',.88,0);materials.rim=ghost?materials.body:make(c.rim,.3,.85);
  materials.band=ghost?materials.body:make(TIRES[car.tire]?.color||TIRES.medium.color,.7,0);
  materials.lamp=ghost?materials.body:new T.MeshStandardMaterial({color:'#3a0606',emissive:'#ff1408',emissiveIntensity:0});
  materials.visor=ghost?materials.body:make('#10151c',.12,.7);materials.dash=ghost?materials.body:new T.MeshBasicMaterial({color:'#9dff57'});
  const add=(parent,geometry,material)=>{const m=new T.Mesh(geometry,material);m.castShadow=!ghost;m.receiveShadow=!ghost;parent.add(m);return m;};
  add(chassis,g.body,materials.body);
  for(const [name,material,assembly] of LAYOUT){let parent=chassis;if(assembly){if(!parts[assembly]){parts[assembly]=new T.Group();chassis.add(parts[assembly]);}parent=parts[assembly];}add(parent,g[name],materials[material]);}
  add(chassis,g.mirrors,materials.visor);parts.cockpit=add(chassis,g.cockpit,materials.dark);
  parts.driver=new T.Group();chassis.add(parts.driver);add(parts.driver,g.helmet,materials.accent);add(parts.driver,g.visor,materials.visor);
  parts.steering=new T.Group();parts.steering.position.set(0,.775,.44);parts.steering.rotation.x=.35;chassis.add(parts.steering);add(parts.steering,g.wheel,materials.dark);add(parts.steering,g.dash,materials.dash);
  parts.wheels=WHEELS.map((w,i)=>{
    const steer=new T.Group(),spin=new T.Group();steer.position.set(w.x,w.r,w.z);group.add(steer);steer.add(spin);
    add(spin,g.wheels[i].tire,materials.tire);add(spin,g.wheels[i].band,materials.band).castShadow=false;add(spin,g.wheels[i].rim,materials.rim).castShadow=false;add(spin,g.wheels[i].barrel,materials.dark).castShadow=false;
    return {steer,spin,...w};
  });
  return {group,chassis,parts,materials,setTire(tire){if(!ghost)materials.band.color.set(TIRES[tire]?.color||TIRES.medium.color);},
    dispose(){materials.body.map?.dispose();materials.dash.map?.dispose();for(const m of new Set(Object.values(materials)))m.dispose();}};
}
// Flat list of colored triangles for the OBJ export and geometry checks.
export function carMesh(car={},tire='medium',damage=0){
  const g=carGeometry(),c={...colors(car),dark:'#0b0d0c',lamp:'#8c1410'},faces=[];
  const put=(geometry,color,[ox,oy,oz]=[0,0,0])=>{
    const p=geometry.attributes.position,index=geometry.index,n=index?index.count:p.count;
    for(let i=0;i<n;i+=3)faces.push({c:color,p:[0,1,2].map(k=>{const v=index?index.getX(i+k):i+k;return [p.getX(v)+ox,p.getY(v)+oy,p.getZ(v)+oz];})});
  };
  put(g.body,c.primary);for(const [name,color,assembly] of LAYOUT)if(assembly!=='front'||damage<85)put(g[name],c[color]);
  put(g.cockpit,c.dark);put(g.mirrors,'#10151c');put(g.helmet,c.accent);put(g.visor,'#10151c');
  WHEELS.forEach((w,i)=>{const at=[w.x,w.r,w.z],m=g.wheels[i];put(m.tire,'#17181a',at);put(m.band,TIRES[tire]?.color||'#f2cb55',at);put(m.rim,c.rim,at);put(m.barrel,'#0b0d0c',at);});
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
