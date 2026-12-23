import * as T from '../vendor/three.js';
import {TIRES} from './core.js';
import {liveryTexture,sidewall} from './textures.js';
// The V26: meters, Y up, +Z forward. Geometry is built once and shared by every car.
const WHEELS=[{x:.8,z:1.72,w:.3,r:.355,front:true},{x:-.8,z:1.72,w:.3,r:.355,front:true},{x:.785,z:-1.62,w:.4,r:.365},{x:-.785,z:-1.62,w:.4,r:.365}];
export const EYE=[0,.95,-.12];
function catmull(a,b,c,d,t){return .5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t);}
// Superellipse cross-sections joined into a smooth hull. Sections run tail to nose. "taper" makes the
// top wider than the bottom, and "open" cuts a cockpit of that half-width out of the top.
let detail=1;
const keys=['z','x','y','w','h','n','taper'];
function rowsOf(sections,sub){
  const full=sections.map(s=>({x:0,n:2.4,taper:0,...s})),rows=[];
  for(let i=0;i<full.length-1;i++)for(let k=0;k<(i===full.length-2?sub+1:sub);k++){
    const a=full[Math.max(0,i-1)],b=full[i],c=full[i+1],d=full[Math.min(full.length-1,i+2)],row={};
    for(const key of keys)row[key]=catmull(a[key],b[key],c[key],d[key],k/sub);row.w=Math.max(.004,row.w);row.h=Math.max(.004,row.h);rows.push(row);
  }return rows;
}
const hullPoint=(s,a)=>{const c=Math.cos(a),q=Math.sin(a),e=2/s.n,v=Math.sign(q)*Math.abs(q)**e;return [s.x+s.w*(1+s.taper*v)*Math.sign(c)*Math.abs(c)**e,s.y+s.h*v,s.z];};
const lipAngle=(s,o)=>o>0?Math.acos(Math.min(1,(o/(s.w*(1+s.taper)))**(s.n/2))):Math.PI/2;
function loft(sections,{ring=40,sub=8,u0=0,u1=1,z0=-2.4,z1=2.85,open=()=>0}={}){
  ring=Math.max(12,Math.round(ring*detail/2)*2);sub=Math.max(2,Math.round(sub*detail));
  const rows=rowsOf(sections,sub),pos=[],uv=[],index=[],m=ring/2,n=ring+2;
  for(const s of rows){
    const lip=lipAngle(s,open(s.z));
    for(let j=0;j<n;j++){const a=j<=m?-Math.PI/2+(lip+Math.PI/2)*j/m:Math.PI-lip+(lip+Math.PI/2)*(j-m-1)/m;pos.push(...hullPoint(s,a));uv.push(u0+(u1-u0)*(a+Math.PI/2)/(Math.PI*2),(s.z-z0)/(z1-z0));}
  }
  for(let i=0;i<rows.length-1;i++)for(let j=0;j<n-1;j++){if(j===m)continue;const a=i*n+j,b=a+1,c=a+n,d=c+1;index.push(a,b,c,b,d,c);}
  for(let j=1;j<n-1;j++){index.push(0,j+1,j);const e=(rows.length-1)*n;index.push(e,e+j,e+j+1);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();
  // Weld shading along the belly seam and, where the hull is closed, along the spine.
  const no=g.attributes.normal;for(let i=0;i<rows.length;i++)for(const [p,q] of [[0,n-1],...(open(rows[i].z)>0?[]:[[m,m+1]])]){const a=i*n+p,b=i*n+q,v=[0,1,2].map(k=>no.array[a*3+k]+no.array[b*3+k]),l=Math.hypot(...v)||1;for(const w of [a,b])no.setXYZ(w,v[0]/l,v[1]/l,v[2]/l);}
  return g;
}
// The inside of the cockpit, from lip to lip.
function tubOf(sections,open,depth){
  const rows=rowsOf(sections,Math.max(3,Math.round(8*detail))).filter(s=>open(s.z)>0),pos=[],index=[],rim=[[],[]];
  for(const s of rows){const o=open(s.z),[x,y]=hullPoint(s,lipAngle(s,o));rim[0].push(new T.Vector3(x,y,s.z));rim[1].unshift(new T.Vector3(-x,y,s.z));for(const [a,b] of [[1,0],[.96,.4],[.8,.9],[0,1],[-.8,.9],[-.96,.4],[-1,0]])pos.push(x*a,y-(y-depth)*b*Math.min(1,o*9),s.z);}
  for(let i=0;i<rows.length-1;i++)for(let j=0;j<6;j++){const a=i*7+j,b=a+1,c=a+7,d=c+1;index.push(a,b,c,b,d,c);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(index);g.computeVertexNormals();
  return merge([g,new T.TubeGeometry(new T.CatmullRomCurve3([...rim[0],...rim[1]],true),Math.round(56*detail),.017,6,true)]);
}
const box=(x,y,z,w,h,l,rx=0,ry=0,rz=0)=>{const g=new T.BoxGeometry(w,h,l);g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);return g;};
function rod(a,b,r=.014,flat=1,sides=8){
  const p=new T.Vector3(...a),q=new T.Vector3(...b),d=q.clone().sub(p),g=new T.CylinderGeometry(r,r,d.length(),Math.max(5,Math.round(sides*detail)));
  g.scale(1,1,flat);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));g.translate((p.x+q.x)/2,(p.y+q.y)/2,(p.z+q.z)/2);return g;
}
const ball=(x,y,z,r,sx=1,sy=1,sz=1)=>{const g=new T.SphereGeometry(r,Math.max(8,Math.round(18*detail)),Math.max(6,Math.round(13*detail)));g.scale(sx,sy,sz);g.translate(x,y,z);return g;};
// A cambered wing section swept from x0 to x1.
function wing(x0,x1,shape,segments=18){
  segments=Math.max(2,Math.round(segments*detail));
  const pos=[],index=[],profile=[[0,.012],[.06,.04],[.22,.062],[.5,.058],[.8,.03],[1,.006],[1,0],[.6,.01],[.25,.004],[.06,-.004]],half=Math.max(Math.abs(x0),Math.abs(x1));
  for(let i=0;i<=segments;i++){
    const x=x0+(x1-x0)*i/segments,s=shape(Math.abs(x)/half),c=Math.cos(s.a),q=Math.sin(s.a);
    for(const [t,h] of profile){const bow=-.09*Math.sin(t*Math.PI)*s.c,l=t*s.c,k=h*s.c*1.5+bow;pos.push(x,s.y+l*q+k*c,s.z-l*c+k*q);}
  }
  const n=profile.length;
  for(let i=0;i<segments;i++)for(let j=0;j<n;j++){const a=i*n+j,b=i*n+(j+1)%n,c=a+n,d=b+n;index.push(a,b,c,b,d,c);}
  for(let j=1;j<n-1;j++){index.push(0,j+1,j);const e=segments*n;index.push(e,e+j,e+j+1);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(index);g.computeVertexNormals();return g;
}
// A flat plate with rounded corners, standing upright along the car.
function plate(points,x,thick,round=.35){
  const s=new T.Shape(),v=points.map(([z,y])=>new T.Vector2(z,y)),n=v.length;
  v.forEach((p,i)=>{const a=p.clone().lerp(v[(i+n-1)%n],round),b=p.clone().lerp(v[(i+1)%n],round);i?s.lineTo(a.x,a.y):s.moveTo(a.x,a.y);s.quadraticCurveTo(p.x,p.y,b.x,b.y);});s.closePath();
  const g=new T.ExtrudeGeometry(s,{depth:thick,bevelEnabled:false,curveSegments:Math.round(8*detail)});g.rotateY(-Math.PI/2);g.translate(x+thick/2,0,0);return g;
}
// A curved strip around the wheel axis.
function arc(r,w,from,to,x,steps=14){const pos=[],index=[];for(let i=0;i<=steps;i++){const a=from+(to-from)*i/steps;for(const s of [-1,1])pos.push(x+s*w/2,Math.sin(a)*r,Math.cos(a)*r);if(i)index.push(i*2-2,i*2-1,i*2,i*2-1,i*2+1,i*2);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(index);g.computeVertexNormals();return g;}
const lathe=(profile,segments,x=0)=>{const g=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),Math.round(segments*detail));g.rotateZ(Math.PI/2);g.translate(x,0,0);return g;};
function merge(list){
  return T.mergeGeometries(list.map(g=>{const f=g.index?g.toNonIndexed():g.clone();for(const k of Object.keys(f.attributes))if(!['position','normal','uv'].includes(k))f.deleteAttribute(k);
    if(!f.attributes.uv)f.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(f.attributes.position.count*2),2));return f;}));
}
const HULL=[{z:-2.3,y:.36,w:.045,h:.06},{z:-2,y:.39,w:.1,h:.13},{z:-1.4,y:.42,w:.17,h:.22},{z:-.9,y:.45,w:.26,h:.29},{z:-.5,y:.46,w:.345,h:.31,n:2.9},{z:0,y:.455,w:.365,h:.305,n:3.2,taper:.02},{z:.5,y:.45,w:.35,h:.29,n:3.2,taper:.05},{z:1,y:.44,w:.29,h:.235,n:3,taper:.08},{z:1.6,y:.41,w:.21,h:.165,n:2.8,taper:.08},{z:2.15,y:.345,w:.155,h:.105,n:2.7},{z:2.55,y:.265,w:.125,h:.062,n:2.7},{z:2.78,y:.2,w:.09,h:.03,n:2.6}];
const opening=z=>{const t=(z-.08)/.57;return Math.abs(t)<1?.232*(1-Math.abs(t)**2.8)**.5*(z>.08?1-.18*t*t:1):0;};
const POD=[{z:-1.98,x:.23,y:.2,w:.05,h:.045},{z:-1.6,x:.29,y:.25,w:.11,h:.09},{z:-1.1,x:.39,y:.33,w:.18,h:.15,taper:.12},{z:-.55,x:.48,y:.405,w:.225,h:.195,n:2.9,taper:.24},{z:-.05,x:.515,y:.455,w:.23,h:.195,n:3.1,taper:.3},{z:.28,x:.52,y:.505,w:.215,h:.15,n:3.4,taper:.24},{z:.5,x:.52,y:.55,w:.2,h:.09,n:3.8,taper:.05}];
const sets=new Map();
// level 1 is full detail; lower levels are for cars far away.
export function carGeometry(level=1){
  if(sets.has(level))return sets.get(level);detail=level;
  const mirror=f=>[-1,1].flatMap(f),fine=level===1;
  const pod=s=>POD.map(p=>({...p,x:p.x*s}));
  const body=merge([
    loft(HULL,{ring:48,u1:.36,open:opening}),
    loft([{z:-2.2,y:.56,w:.01,h:.16},{z:-1.8,y:.58,w:.018,h:.24},{z:-1.25,y:.64,w:.06,h:.27,taper:-.2},{z:-.8,y:.72,w:.12,h:.26,taper:-.25},{z:-.5,y:.8,w:.15,h:.22,n:2.7,taper:-.2},{z:-.4,y:.84,w:.15,h:.185,n:2.8,taper:-.15}],{u0:.36,u1:.56}),
    ...mirror(s=>loft(pod(s),{u0:.56,u1:1,ring:36}))
  ]);
  const tub=tubOf(HULL,opening,.34);
  const edge=[[.3,1.12],[.5,.86],[.7,.62],[.8,.3],[.79,-.5],[.76,-1.02],[.56,-1.2],[.5,-1.55]],floor=new T.Shape([...edge,...edge.map(([x,z])=>[-x,z]).reverse()].map(p=>new T.Vector2(...p)));
  const slab=new T.ExtrudeGeometry(floor,{depth:.026,bevelEnabled:fine,bevelSize:.008,bevelThickness:.008,bevelSegments:1});slab.rotateX(Math.PI/2);slab.translate(0,.11,0);
  // The diffuser ramps up behind the rear axle.
  const ramp=new T.PlaneGeometry(1,1,1,6),rp=ramp.attributes.position;for(let i=0;i<rp.count;i++){const t=.5-rp.getY(i);rp.setXYZ(i,rp.getX(i)*(.98+t*.08),.085+t**1.6*.24,-1.5-t*.88);}ramp.computeVertexNormals();
  const halo=new T.TubeGeometry(new T.CatmullRomCurve3([[-.3,.7,-.44],[-.335,.86,-.3],[-.335,.97,-.02],[-.29,1.02,.3],[-.17,1.04,.5],[0,1.045,.57],[.17,1.04,.5],[.29,1.02,.3],[.335,.97,-.02],[.335,.86,-.3],[.3,.7,-.44]].map(p=>new T.Vector3(...p))),Math.round(56*level),.027,Math.round(12*level));
  const pylon=loft([{z:.5,y:1.01,w:.013,h:.03},{z:.62,y:.94,w:.013,h:.055},{z:.76,y:.83,w:.013,h:.06},{z:.86,y:.72,w:.014,h:.05}],{ring:12,sub:3});
  const arms=mirror(s=>[[1.72,.64],[-1.62,.58]].flatMap(([z,x])=>{const f=z>0,i=f?.13:.15;return [
    rod([s*i,f?.44:.46,z+(f?.2:.27)],[s*x,.53,z+.03],.011,2.4),rod([s*i,f?.5:.45,z-.3],[s*x,.53,z-.03],.011,2.4),rod([s*i*.9,.24,z+.28],[s*x,.21,z+.03],.011,2.4),rod([s*i*.9,.24,z-.34],[s*x,.21,z-.03],.011,2.4),rod([s*i,f?.46:.5,z+.02],[s*x,.23,z],.012,1.4),rod([s*i,.36,z+(f?-.2:.2)],[s*x,.36,z+(f?-.14:.14)],.009,1.6)];}));
  const fences=fine?mirror(s=>[0,1,2].map(k=>{const g=plate([[1.12-k*.12,.1],[.62,.1],[.6,.24],[.9-k*.1,.3-k*.03]],0,.008);g.rotateY(-s*(.12+k*.1));g.translate(s*(.36+k*.13),0,.03);return g;})):[];
  const strakes=mirror(s=>[.17,.33,.5].map(x=>plate([[-1.6,.075],[-2.34,.2],[-2.36,.31],[-1.95,.18]],s*x,.008,.1)));
  const swan=mirror(s=>new T.TubeGeometry(new T.CatmullRomCurve3([[s*.07,.42,-1.95],[s*.075,.7,-1.98],[s*.08,.93,-2.02],[s*.08,.965,-2.1],[s*.08,.92,-2.17]].map(p=>new T.Vector3(...p))),Math.round(14*level),.012,6));
  const carbon=merge([slab,ramp,...arms,...fences,...strakes,...swan,box(0,.075,.05,.26,.03,2.7),...mirror(s=>[box(s*.83,.125,-.35,.045,.01,1.25),box(s*.83,.108,-.35,.006,.045,1.25)]),
    ...mirror(s=>[rod([s*.33,.7,.44],[s*.5,.79,.53],.008,2),rod([s*.5,.62,.4],[s*.54,.76,.52],.007,1.6)]),wing(-.56,.56,()=>({y:.37,z:-2.06,c:.17,a:.35}),4),wing(-.56,.56,()=>({y:.47,z:-2.14,c:.15,a:.55}),4),rod([0,.44,-2.02],[0,.47,-2.42],.055),
    box(0,1.07,-.42,.045,.045,.13),box(0,1.03,-.42,.02,.06,.05),...mirror(s=>rod([s*.12,.62,.98],[s*.12,.74,.97],.003))]);
  const secondary=merge([halo,pylon,...mirror(s=>loft([{z:.44,x:s*.545,y:.8,w:.085,h:.03,n:3.4},{z:.5,x:s*.545,y:.8,w:.098,h:.042,n:3.4},{z:.58,x:s*.55,y:.8,w:.07,h:.028,n:2.6},{z:.62,x:s*.55,y:.8,w:.02,h:.01}],{ring:20,sub:3}))]);
  const inlet=(s,x,y,w,h,z)=>{const g=new T.CircleGeometry(1,Math.round(26*level)),p=g.attributes.position;for(let i=1;i<p.count;i++){const a=Math.atan2(p.getY(i),p.getX(i)),c=Math.cos(a),q=Math.sin(a);p.setXYZ(i,Math.sign(c)*Math.abs(c)**.55,Math.sign(q)*Math.abs(q)**.55,0);}g.scale(w,h,1);g.translate(s*x,y,z);return g;};
  const dark=merge([inlet(1,0,.845,.112,.135,-.396),...mirror(s=>inlet(s,.52,.55,.178,.072,.504)),rod([0,.44,-2.41],[0,.471,-2.424],.044)]);
  const mirrors=merge(mirror(s=>box(s*.545,.8,.437,.155,.05,.006)));
  // Padded headrest around the driver.
  const pad=new T.TubeGeometry(new T.CatmullRomCurve3([[-.19,.75,.16],[-.2,.775,-.1],[-.17,.79,-.3],[0,.8,-.38],[.17,.79,-.3],[.2,.775,-.1],[.19,.75,.16]].map(p=>new T.Vector3(...p))),Math.round(30*level),.042,Math.round(9*level));
  const frontMain=merge([wing(-.93,.93,t=>({y:.07+.045*t**3,z:2.9-.2*t**1.6,c:.25,a:.06}),26),wing(-.93,.93,t=>({y:.112+.05*t**3,z:2.71-.17*t**1.6,c:.16,a:.2}),26),...mirror(s=>box(s*.945,.05,2.5,.1,.012,.5))]);
  const flap=(y,z,c,a)=>mirror(s=>wing(s*.14,s*.93,t=>({y:y+.05*t**3-.02*(1-t),z:z-.14*t**1.6,c:c*(.72+.28*t),a}),14));
  const frontFlaps=merge([...flap(.158,2.585,.145,.36),...flap(.212,2.47,.13,.54)]);
  const frontPlates=merge(mirror(s=>{const g=plate([[2.74,.045],[2.24,.045],[2.2,.36],[2.42,.38],[2.68,.2]],0,.014);g.rotateY(s*.07);g.translate(s*(.945-.17),0,.02);return g;}));
  const rearMain=wing(-.59,.59,t=>({y:.905-.1*t**7,z:-2.06,c:.29,a:.17}),24);
  const rearFlap=wing(-.585,.585,t=>({y:.985-.03*t**8,z:-2.3,c:.17,a:.66}),16);
  const rearPlates=merge([...mirror(s=>plate([[-1.98,1.0],[-2.0,.66],[-2.14,.36],[-2.42,.36],[-2.4,.62],[-2.5,.8],[-2.52,1.12],[-2.1,1.12]],s*.6,.016,.3)),rod([0,.99,-2.2],[0,1.06,-2.32],.018)]);
  const lamp=merge([box(0,.36,-2.44,.07,.13,.02),...mirror(s=>box(s*.603,.72,-2.475,.02,.3,.012))]);
  const helmet=ball(0,.875,-.07,.13,1,1.05,1.16);
  const visor=new T.SphereGeometry(.1335,Math.round(24*level),Math.max(4,Math.round(8*level)),Math.PI*.13,Math.PI*.74,Math.PI*.37,Math.PI*.17);visor.scale(1,1.05,1.16);visor.translate(0,.875,-.07);
  const suit=merge([ball(0,.6,-.14,.2,1.02,.62,.72),rod([-.1,.71,-.1],[.1,.71,-.1],.055),ball(0,.735,-.12,.085,1.3,.6,1)]);
  const sleeves=merge(mirror(s=>[rod([s*.17,.62,-.08],[s*.185,.6,.18],.046,1,10),ball(s*.185,.6,.18,.046),rod([s*.185,.6,.18],[s*.142,.72,.38],.038,1,10)]));
  const wheel=merge([box(0,0,0,.2,.1,.02),box(0,.055,0,.26,.02,.022),...mirror(s=>[rod([s*.13,-.06,0],[s*.135,.06,0],.016),box(s*.105,-.045,0,.05,.02,.018)]),...mirror(s=>[-.02,.02].map(y=>rod([s*.085,y-.03,-.012],[s*.085,y-.03,-.02],.007)))]);
  const gloves=merge(mirror(s=>[ball(s*.137,.002,-.004,.034,.85,1.3,1),...(fine?[0,1,2].map(k=>ball(s*.128,.024-k*.02,-.028,.013,1.7,.8,.9)):[])]));
  const dash=new T.PlaneGeometry(.15,.075);dash.rotateY(Math.PI);dash.translate(0,.01,-.0115);
  const wheels=WHEELS.map(w=>{
    const h=w.w/2,out=Math.sign(w.x),side=[[.232,.9],[.25,.99],[.29,1],[w.r-.045,.97],[w.r-.018,.9],[w.r-.005,.8],[w.r,.62]];
    const tire=lathe([...side.map(([r,x])=>[r,-h*x]),[w.r+.002,0],...side.reverse().map(([r,x])=>[r,h*x])],44);
    const band=merge([-1,1].map(s=>{const n=Math.round(44*level),g=new T.BufferGeometry(),pos=[],uv=[],ix=[];for(let i=0;i<=n;i++){const a=i/n*Math.PI*2;for(const [r,v] of [[.252,0],[w.r-.045,1]]){pos.push(s*(h*(v?.97:.99)+.0035),Math.cos(a)*r,Math.sin(a)*r);uv.push(s*i/n*2,v);}if(i)ix.push(i*2-2,i*2-1,i*2,i*2-1,i*2+1,i*2);}g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();return g;}));
    const stripe=merge([-1,1].map(s=>{const g=new T.TorusGeometry(w.r-.06,.009,5,28);g.scale(1,1,.35);g.rotateY(Math.PI/2);g.translate(s*h*.985,0,0);return g;}));
    // Ten twin blades, a stepped lip and a center nut on the outer face.
    const blades=Array.from({length:fine?20:10},(_,i)=>{const g=new T.BoxGeometry(.03,.165,.016);g.rotateX((i%2?.13:-.13)*(fine?1:0));g.rotateY(out*.35);g.translate(out*h*.66,.13,0);g.rotateX(Math.floor(i/(fine?2:1))/10*Math.PI*2);return g;});
    const lip=lathe([[.236,-.03],[.236,.012],[.226,.018],[.212,.008],[.2,-.05]].map(([r,x])=>[r,out*-(h*.86+x)]),40);
    const rim=merge([...blades,lip,lathe([[.001,.03],[.045,.028],[.066,0],[.07,-.05]].map(([r,x])=>[r,-out*(h*.68+x)]),18)]);
    const nut=lathe([[.001,.035],[.022,.035],[.028,.02],[.028,0]].map(([r,x])=>[r,-out*(h*.72+x)]),10);
    const barrel=merge([lathe([[.232,-h*.9],[.228,-h*.5],[.228,h*.5],[.232,h*.9]],32),(()=>{const g=new T.CircleGeometry(.228,Math.round(28*level));g.rotateY(Math.PI/2);g.translate(-out*h*.62,0,0);return g;})()]);
    const disc=lathe([[.07,-.014],[.165,-.014],[.165,.014],[.07,.014]].map(([r,x])=>[r,x-out*h*.25]),28);
    const duct=merge([lathe([[.05,-.02],[.205,-.02],[.215,.05],[.19,.06]].map(([r,x])=>[r,out*(h*.98+x)]),24),...(w.front?[arc(w.r+.028,.1,.5,2.2,-out*h*.55),box(-out*(h*.98),w.r*.62,0,.012,w.r*.85,.09)]:[])]);
    return {tire,band,stripe,rim,nut,barrel,disc,duct};
  });
  const set={body,tub,mirrors,pad,secondary,carbon,dark,frontMain,frontFlaps,frontPlates,rearMain,rearFlap,rearPlates,lamp,helmet,visor,suit,sleeves,wheel,gloves,dash,wheels};sets.set(level,set);detail=1;return set;
}
const colors=car=>({primary:car.primary||'#d8ff36',secondary:car.secondary||'#222b25',accent:car.accent||'#f4f6e9',rim:car.rim||'#9ca394'});
const FINISH={Matte:{roughness:.82,metalness:.02},Metallic:{roughness:.3,metalness:.62},Chrome:{roughness:.1,metalness:1}};
const CARBON='#15181b';
const LAYOUT=[['secondary','secondary'],['carbon','carbon'],['dark','dark'],['frontMain','carbon','front'],['frontFlaps','primary','front'],['frontPlates','secondary','front'],['rearMain','carbon','rear'],['rearFlap','primary','rear'],['rearPlates','secondary','rear'],['lamp','lamp']];

// Scene graph for one car, with named parts for animation.
export function createCar(car={},{ghost=false,glossy=false}={}){
  const g=carGeometry(),low=carGeometry(.4),c=colors(car),group=new T.Group(),chassis=new T.Group(),parts={},materials={},swaps=[];
  group.add(chassis);
  const make=(color,roughness,metalness,extra)=>ghost?new T.MeshBasicMaterial({color:'#8fe9ff',transparent:true,opacity:.3,depthWrite:false}):new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide,...extra});
  const Paint=glossy?T.MeshPhysicalMaterial:T.MeshStandardMaterial,gloss=glossy?{clearcoat:1,clearcoatRoughness:.06}:{},paint=color=>new Paint({color,roughness:.36,metalness:.15,side:T.DoubleSide,...gloss,...finish,...(glossy&&car.finish==='Matte'?{clearcoat:0}:{})}),only=f=>ghost?materials.body:f(),finish=FINISH[car.finish]||{};
  materials.body=ghost?make():new Paint({map:liveryTexture({...car,...c},glossy?2048:1024),roughness:.34,metalness:.12,...gloss,...finish,...(glossy&&car.finish==='Matte'?{clearcoat:0}:{})});
  materials.primary=only(()=>paint(c.primary));materials.secondary=only(()=>paint(c.secondary));materials.accent=only(()=>paint(c.accent));
  materials.carbon=only(()=>make(CARBON,.48,.3));materials.dark=only(()=>make('#08090a',.85,0));materials.tire=only(()=>make('#141517',.9,0));materials.rim=only(()=>make(c.rim,.32,.8));materials.nut=only(()=>make('#d3372c',.35,.6));
  materials.band=only(()=>make(TIRES[car.tire]?.color||TIRES.medium.color,.75,0,{map:sidewall(),alphaTest:.35}));
  materials.lamp=only(()=>new T.MeshStandardMaterial({color:'#3a0606',emissive:'#ff1408',emissiveIntensity:0}));materials.disc=only(()=>new T.MeshStandardMaterial({color:'#2b2c2e',roughness:.6,emissive:'#ff4a10',emissiveIntensity:0,side:T.DoubleSide}));
  materials.visor=only(()=>make('#0c1218',.1,.75));materials.glass=only(()=>make('#8ea3b0',.08,.95));materials.suit=only(()=>make(c.secondary,.9,0));materials.dash=only(()=>new T.MeshBasicMaterial({color:'#9dff57'}));
  const add=(parent,name,material,index)=>{const pick=set=>index===undefined?set[name]:set.wheels[index][name],m=new T.Mesh(pick(g),material);swaps.push([m,pick(g),pick(low)]);m.castShadow=!ghost;m.receiveShadow=!ghost;parent.add(m);return m;};
  add(chassis,'body',materials.body);add(chassis,'tub',materials.dark);add(chassis,'pad',materials.dark);
  for(const [name,material,assembly] of LAYOUT){let parent=chassis;if(assembly){if(!parts[assembly]){parts[assembly]=new T.Group();chassis.add(parts[assembly]);}parent=parts[assembly];}add(parent,name,materials[material]);}
  add(chassis,'mirrors',materials.glass);add(chassis,'sleeves',materials.suit).castShadow=false;
  parts.driver=new T.Group();chassis.add(parts.driver);add(parts.driver,'helmet',materials.accent);add(parts.driver,'visor',materials.visor);add(parts.driver,'suit',materials.suit);
  parts.steering=new T.Group();parts.steering.position.set(0,.755,.4);parts.steering.rotation.x=.35;chassis.add(parts.steering);add(parts.steering,'wheel',materials.carbon);add(parts.steering,'gloves',materials.accent);add(parts.steering,'dash',materials.dash);
  parts.wheels=WHEELS.map((w,i)=>{
    const steer=new T.Group(),spin=new T.Group();steer.position.set(w.x,w.r,w.z);group.add(steer);steer.add(spin);
    add(spin,'tire',materials.tire,i);for(const name of ['band','rim','nut','disc'])add(spin,name,materials[name],i).castShadow=false;add(spin,'barrel',materials.dark,i).castShadow=false;add(steer,'duct',materials.carbon,i).castShadow=false;
    return {steer,spin,...w};
  });
  let near=true;
  return {group,chassis,parts,materials,setTire(tire){if(!ghost)materials.band.color.set(TIRES[tire]?.color||TIRES.medium.color);},
    setDetail(full){if(full===near)return;near=full;for(const [m,a,b] of swaps)m.geometry=full?a:b;},
    dispose(){materials.body.map?.dispose();materials.dash.map?.dispose();for(const m of new Set(Object.values(materials)))m.dispose();}};
}
// Flat list of colored triangles for the OBJ export and geometry checks.
export function carMesh(car={},tire='medium',damage=0){
  const g=carGeometry(),c={...colors(car),carbon:CARBON,dark:'#08090a',lamp:'#8c1410'},faces=[];
  const put=(geometry,color,[ox,oy,oz]=[0,0,0])=>{
    const p=geometry.attributes.position,index=geometry.index,n=index?index.count:p.count;
    for(let i=0;i<n;i+=3)faces.push({c:color,p:[0,1,2].map(k=>{const v=index?index.getX(i+k):i+k;return [p.getX(v)+ox,p.getY(v)+oy,p.getZ(v)+oz];})});
  };
  put(g.body,c.primary);for(const [name,color,assembly] of LAYOUT)if(assembly!=='front'||damage<85)put(g[name],c[color]);
  for(const n of ['tub','pad'])put(g[n],c.dark);put(g.mirrors,'#8ea3b0');put(g.suit,c.secondary);put(g.sleeves,c.secondary);put(g.wheel,CARBON,[0,.755,.4]);put(g.gloves,c.accent,[0,.755,.4]);put(g.helmet,c.accent);put(g.visor,'#10151c');
  WHEELS.forEach((w,i)=>{const at=[w.x,w.r,w.z],m=g.wheels[i];put(m.tire,'#17181a',at);put(m.disc,'#2b2c2e',at);put(m.duct,CARBON,at);put(m.nut,'#d3372c',at);put(m.stripe,TIRES[tire]?.color||'#f2cb55',at);put(m.rim,c.rim,at);put(m.barrel,'#08090a',at);});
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
