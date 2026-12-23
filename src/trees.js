import * as T from '../vendor/three.js';
// Low-poly trees with one shade per face. The wind bends them from the trunk up.
const parts=()=>({p:[],n:[],c:[]});
function solid(t,g,colors,light=1){
  const f=g.index?g.toNonIndexed():g;f.computeVertexNormals();const p=f.attributes.position,n=f.attributes.normal;
  for(let i=0;i<p.count;i+=3){const c=new T.Color(colors[(i/3*7+(i/3>>2))%colors.length]);for(let k=0;k<3;k++){t.p.push(p.getX(i+k),p.getY(i+k),p.getZ(i+k));t.n.push(n.getX(i+k),n.getY(i+k),n.getZ(i+k));t.c.push(c.r*light,c.g*light,c.b*light);}}
}
const done=t=>{const g=new T.BufferGeometry();for(const [k,a] of [['position',t.p],['normal',t.n],['color',t.c]])g.setAttribute(k,new T.Float32BufferAttribute(a,3));return g;};
const trunk=(r0,r1,y0,y1,x=0)=>{const g=new T.CylinderGeometry(r1,r0,y1-y0,5);g.translate(x,(y0+y1)/2,0);return g;};
const blob=(x,y,z,r,sy=.9)=>{const g=new T.IcosahedronGeometry(r,0);g.rotateY(x+z+y);g.scale(1,sy,1);g.translate(x,y,z);return g;};
function oak(colors){const t=parts();solid(t,trunk(.4,.28,-.6,2.6),['#7a4e34','#6a4230']);for(const [b,l] of [[blob(0,3.9,0,2.1),.95],[blob(1.2,3.3,.6,1.35),.82],[blob(-1.2,3.4,-.6,1.4),.86],[blob(.1,5.3,.1,1.45),1.12]])solid(t,b,colors,l);return done(t);}
function pine(colors,snow){const t=parts();solid(t,trunk(.32,.24,-.6,1.5),['#6e4a34']);[[2.3,2.9,2.5],[1.85,2.7,4.3],[1.3,2.6,6]].forEach(([r,h,y],i)=>{const g=new T.ConeGeometry(r,h,6);g.rotateY(i*.5);g.translate(0,y,0);solid(t,g,colors,.86+i*.12);if(snow){const cap=new T.ConeGeometry(r*.56,h*.52,6);cap.rotateY(i*.5);cap.translate(0,y+h*.27,0);solid(t,cap,['#f3f8ff','#dfeafa']);}});return done(t);}
function palm(){
  const t=parts();for(const [y0,y1,x] of [[-.6,2,0],[2,4.2,.22],[4.2,6.2,.55]])solid(t,trunk(.27-y0*.02,.24-y0*.02,y0,y1+.1,x),['#b98a5a','#a5784c']);
  for(let i=0;i<8;i++){const a=i/8*Math.PI*2+(i%2)*.2,c=Math.cos(a),s=Math.sin(a),at=(r,y,w)=>[[.6+c*r-s*w,6.2+y,s*r+c*w],[.6+c*r+s*w,6.2+y,s*r-c*w]],rows=[at(0,.1,.12),at(1.5,.75-(i%2)*.3,.55),at(3,-.55-(i%2)*.5,.1)],pos=[];
    for(let k=0;k<2;k++){const [a0,b0]=rows[k],[a1,b1]=rows[k+1];pos.push(...a0,...b0,...a1,...b0,...b1,...a1);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));solid(t,g,i%2?['#3fa34a','#4db653']:['#58c25a','#47ad50']);}
  for(let i=0;i<3;i++)solid(t,blob(.6+Math.cos(i*2.1)*.25,5.95,Math.sin(i*2.1)*.25,.2,1),['#6b4426']);
  return done(t);
}
let shapes;
export const treeShapes=()=>shapes||(shapes={oak:oak(['#3f9a45','#4bab4c','#5cbb52']),autumn:oak(['#e2832f','#f0a03c','#d9652c']),pine:pine(['#2b7a52','#33895a','#256b4a']),snowpine:pine(['#2f7663','#398570','#286756'],true),palm:palm()});
export function treeMaterial(uniforms,damp){
  const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,color:new T.Color(damp,damp,damp)});
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,{uTime:uniforms.uTime});
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float uTime;').replace('#include <begin_vertex>','#include <begin_vertex>\n{float reach=max(0.,position.y-1.5)*.018,w=uTime*1.5+instanceMatrix[3][0]*.13+instanceMatrix[3][2]*.09;transformed.x+=sin(w)*reach;transformed.z+=cos(w*.8)*reach*.6;}');};
  return m;
}
