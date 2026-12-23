import * as T from '../vendor/three.js';
import {hash} from './puddles.js';
import {foliage} from './textures.js';
// Trees are clusters of leaf cards around a solid core. Normals point out of the crown, so light wraps softly.
const CELL={leaf:0,pine:.25,palm:.5,solid:.875};
class Cards{
  constructor(){this.p=[];this.n=[];this.uv=[];this.c=[];}
  put(points,normals,uvs,shade){for(const i of [0,1,2,1,3,2]){this.p.push(...points[i]);this.n.push(...normals[i]);this.uv.push(...uvs[i]);this.c.push(...(Array.isArray(shade)?shade:[shade,shade,shade]));}}
  solid(g,color,shade=()=>1){const f=g.index?g.toNonIndexed():g,p=f.attributes.position,n=f.attributes.normal,c=new T.Color(color);for(let i=0;i<p.count;i++){const s=shade(p.getX(i),p.getY(i),p.getZ(i));this.p.push(p.getX(i),p.getY(i),p.getZ(i));this.n.push(n.getX(i),n.getY(i),n.getZ(i));this.uv.push(CELL.solid,.5);this.c.push(c.r*s,c.g*s,c.b*s);}}
  geometry(){const g=new T.BufferGeometry();for(const [k,a,n] of [['position',this.p,3],['normal',this.n,3],['uv',this.uv,2],['color',this.c,3]])g.setAttribute(k,new T.Float32BufferAttribute(a,n));return g;}
}
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(k=>k/l);},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function bark(points,radii,sides=7){const out=[];for(let i=0;i<points.length-1;i++){const a=new T.Vector3(...points[i]),b=new T.Vector3(...points[i+1]),d=b.clone().sub(a),g=new T.CylinderGeometry(radii[i+1],radii[i],d.length(),sides,1,true);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));g.translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);out.push(g);}return out;}
function broadleaf(seed,lobes,cards){
  const t=new Cards(),center=[0,4.4,0];
  for(const g of [...bark([[0,-.6,0],[.06,1.2,.04],[.02,2.7,0],[.1,3.9,.05]],[.34,.24,.2,.12]),...lobes.slice(0,4).flatMap(l=>bark([[.03,2.1,0],[l[0]*.8,l[1]-.2,l[2]*.8]],[.13,.05],5))])t.solid(g,'#5a4634');
  lobes.forEach((l,k)=>{const g=new T.IcosahedronGeometry(l[3]*.74,1);g.scale(1,.85,1);g.translate(l[0],l[1],l[2]);t.solid(g,'#26391a',(x,y)=>.55+.3*(y-2.4)/3.6);
    for(let i=0;i<cards;i++){
      const h=n=>hash(seed*91+k*37+i*5.3+n*13.7),y=1-2*(i+.5)/cards,a=i*2.39996+k,r=Math.sqrt(1-y*y),d=[Math.cos(a)*r,y,Math.sin(a)*r],at=[l[0]+d[0]*l[3]*.78,l[1]+d[1]*l[3]*.7,l[2]+d[2]*l[3]*.78];
      // Cards lean outward with a random tilt so no direction looks flat.
      const face=unit([d[0]+(h(1)-.5)*1.3,d[1]+(h(2)-.5)*1.3,d[2]+(h(3)-.5)*1.3]),u=unit(cross(face,[.13,1,.21])),v=cross(face,u),s=l[3]*(.62+h(4)*.22),spin=h(5)*6.3,cu=Math.cos(spin),su=Math.sin(spin);
      const corner=(p,q)=>{const e=p*cu-q*su,f=p*su+q*cu;return at.map((w,j)=>w+(u[j]*e+v[j]*f)*s);},pts=[corner(-1,-1),corner(1,-1),corner(-1,1),corner(1,1)];
      const shade=.72+.42*Math.min(1,Math.max(0,(at[1]-2.4)/3.8))+h(6)*.14;
      t.put(pts,pts.map(p=>unit([p[0]-center[0],(p[1]-center[1])*1.1+.7,p[2]-center[2]])),[[.006,.02],[.244,.02],[.006,.98],[.244,.98]],shade);
    }});
  return t.geometry();
}
function conifer(){
  const t=new Cards();for(const g of bark([[0,-.6,0],[0,8.6,0]],[.24,.03]))t.solid(g,'#4b3828');
  const core=new T.ConeGeometry(1.15,6.6,8,1,true);core.translate(0,4.7,0);t.solid(core,'#142417',(x,y)=>.6+y*.07);
  for(let k=0;k<11;k++){const f=k/11,y=1.25+k*.68,l=2.35*(1-f)**.85+.35,n=k<7?9:7;
    for(let i=0;i<n;i++){const a=(i+(k%2)*.5+hash(k*9+i)*.35)/n*Math.PI*2,c=Math.cos(a),s=Math.sin(a),w=l*.44,drop=l*(.36-f*.2),lift=.22;
      const p=(q,r)=>[c*r*l-s*q*w,y+lift*(1-r)-drop*r*r-Math.abs(q)*.1*l*r,s*r*l+c*q*w],pts=[p(-1,.05),p(1,.05),p(-1,1),p(1,1)];
      t.put(pts,pts.map(v=>unit([v[0],.9+f,v[2]])),[[.258,.02],[.492,.02],[.258,.98],[.492,.98]],.78+f*.4+hash(i+k*3)*.16);}}
  return t.geometry();
}
function palm(){
  const t=new Cards(),stem=[[0,-.6,0],[.12,1.4,0],[.34,3.2,.05],[.68,5,.08],[1.05,6.6,.1]];for(const g of bark(stem,[.26,.19,.17,.15,.15],8))t.solid(g,'#8a7556',(x,y)=>.8+.25*Math.abs(Math.sin(y*7)));
  const top=stem[4];for(let i=0;i<4;i++){const g=new T.SphereGeometry(.14,7,5);g.translate(top[0]+Math.cos(i*1.6)*.2,top[1]-.15,top[2]+Math.sin(i*1.6)*.2);t.solid(g,'#5b4526');}
  for(let i=0;i<17;i++){const ring=i%3,a=i*2.39996,c=Math.cos(a),s=Math.sin(a),l=2.9+hash(i)*.7,rise=[1.5,.85,.15][ring],fall=[1.6,2.4,2.9][ring],bend=r=>[c*r*l,rise*Math.sin(r*2.2)-fall*r*r*.72+.1,s*r*l];
    for(let k=0;k<4;k++){const r=[k/4,(k+1)/4],pts=[],nor=[],uv=[];for(const e of [0,1])for(const q of [-1,1]){const b=bend(r[e]),w=.62;pts.push([top[0]+b[0]-s*q*w,top[1]+b[1]-.16*(1-r[e]*.5),top[2]+b[2]+c*q*w]);nor.push(unit([c*.5-s*q*.4,1,s*.5+c*q*.4]));uv.push([q<0?.506:.744,.01+r[e]*.97]);}t.put(pts,nor,uv,.86+hash(i*3+k)*.2+(ring===0?.12:0));}}
  return t.geometry();
}
let shapes;
export function treeShapes(){
  return shapes||(shapes={oak:broadleaf(1,[[0,4.5,0,1.65],[1.25,3.8,.55,1.25],[-1.15,3.95,-.6,1.3],[.2,3.7,-1.3,1.1],[-.35,3.75,1.25,1.1],[.15,5.7,.15,1.15]],17),pine:conifer(),palm:palm()});
}
export function treeMaterial(uniforms,damp){
  const m=new T.MeshStandardMaterial({map:foliage(),vertexColors:true,alphaTest:.42,side:T.DoubleSide,roughness:.95,color:new T.Color(1.25*damp,1.25*damp,1.2*damp)});
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,{uTime:uniforms.uTime});
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float uTime;').replace('#include <begin_vertex>','#include <begin_vertex>\n{float reach=max(0.,position.y-2.)*.012,w=uTime*1.4+instanceMatrix[3][0]*.13+instanceMatrix[3][2]*.09;transformed.x+=(sin(w)+sin(w*2.7+position.z*1.6)*.35)*reach;transformed.z+=cos(w*.8+position.x)*reach*.6;}');
    // Leaves are lit the same from both sides, and never vanish in the distance.
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);nonPerturbedNormal=normal;')
      .replace('#include <alphatest_fragment>','{vec2 px=vMapUv*vec2(1024.,256.);float lod=max(0.,.5*log2(max(dot(dFdx(px),dFdx(px)),dot(dFdy(px),dFdy(px)))));diffuseColor.a*=1.+lod*.28;}\n#include <alphatest_fragment>');};
  return m;
}
