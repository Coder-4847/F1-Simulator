import * as T from '../vendor/three.js';
import {clamp} from './core.js';
import {softDot} from './textures.js';

// Pooled soft sprites: spray, dust, tire smoke, sparks and debris share one draw call per blend mode.
class Sprites{
  constructor(scene,size,additive){
    this.size=size;this.next=0;this.data=Array.from({length:size},()=>({life:0}));
    this.position=new Float32Array(size*3);this.look=new Float32Array(size*4);this.scale=new Float32Array(size);
    const g=this.geometry=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(this.position,3));g.setAttribute('look',new T.BufferAttribute(this.look,4));g.setAttribute('scale',new T.BufferAttribute(this.scale,1));
    this.material=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:additive?T.AdditiveBlending:T.NormalBlending,uniforms:{dot:{value:softDot()},view:{value:600},fogColor:{value:new T.Color()},fogRange:{value:new T.Vector2(100,1000)}},
      vertexShader:`attribute vec4 look;attribute float scale;uniform float view;varying vec4 tint;varying float depth;void main(){tint=look;vec4 p=modelViewMatrix*vec4(position,1.);depth=-p.z;gl_Position=projectionMatrix*p;gl_PointSize=min(420.,scale*view/max(.4,depth));if(look.a<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader:`uniform sampler2D dot;uniform vec3 fogColor;uniform vec2 fogRange;varying vec4 tint;varying float depth;void main(){float a=texture2D(dot,gl_PointCoord).a*tint.a*smoothstep(.5,3.,depth);if(a<.004)discard;gl_FragColor=vec4(mix(tint.rgb,fogColor,smoothstep(fogRange.x,fogRange.y,depth)*${additive?'0.':'.8'}),a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
    this.points=new T.Points(g,this.material);this.points.frustumCulled=false;this.points.renderOrder=5;scene.add(this.points);
  }
  add(x,y,z,vx,vy,vz,{life=1,from=.3,to=1.5,color=[1,1,1],alpha=.3,gravity=0,drag=1.5}){
    const p=this.data[this.next];p.floor=this.floor||0;this.next=(this.next+1)%this.size;Object.assign(p,{x,y,z,vx,vy,vz,life,age:0,from,to,color,alpha,gravity,drag});
  }
  step(dt){
    this.data.forEach((p,i)=>{
      if(p.life<=0){this.look[i*4+3]=0;return;}
      p.age+=dt;if(p.age>=p.life){p.life=0;this.look[i*4+3]=0;return;}
      const f=Math.exp(-p.drag*dt),t=p.age/p.life;p.vx*=f;p.vz*=f;p.vy=p.vy*f-p.gravity*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;if(p.y<p.floor+.03){p.y=p.floor+.03;p.vy*=-.3;}
      this.position.set([p.x,p.y,p.z],i*3);this.look.set([...p.color,p.alpha*Math.min(1,t*9)*(1-t)],i*4);this.scale[i]=p.from+(p.to-p.from)*Math.sqrt(t);
    });
    for(const a of Object.values(this.geometry.attributes))a.needsUpdate=true;
  }
  dispose(){this.geometry.dispose();this.material.dispose();this.points.removeFromParent();}
}
const MARKS=1400;
class SkidMarks{
  constructor(scene){
    this.next=0;this.last=new Map();this.position=new Float32Array(MARKS*12);this.fade=new Float32Array(MARKS*4);const index=[];for(let i=0;i<MARKS;i++)index.push(i*4,i*4+1,i*4+2,i*4+1,i*4+3,i*4+2);
    const g=this.geometry=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(this.position,3));g.setAttribute('fade',new T.BufferAttribute(this.fade,1));g.setIndex(index);
    this.material=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4,vertexShader:'attribute float fade;varying float a;void main(){a=fade;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying float a;void main(){gl_FragColor=vec4(.012,.012,.014,a);}'});
    this.mesh=new T.Mesh(g,this.material);this.mesh.frustumCulled=false;this.mesh.renderOrder=1;scene.add(this.mesh);
  }
  lay(key,x,y,z,yaw,width,alpha){y+=.011;
    const sx=Math.cos(yaw)*width/2,sz=Math.sin(yaw)*width/2,edge=[x-sx,y,z-sz,x+sx,y,z+sz],old=this.last.get(key);
    if(old&&Math.hypot(old.x-x,old.z-z)<.35)return;
    if(old&&Math.hypot(old.x-x,old.z-z)<4){const i=this.next;this.next=(i+1)%MARKS;this.position.set([...old.edge,...edge],i*12);this.fade.set([old.alpha,old.alpha,alpha,alpha],i*4);this.geometry.attributes.position.needsUpdate=this.geometry.attributes.fade.needsUpdate=true;}
    this.last.set(key,{x,z,edge,alpha});
  }
  lift(key){this.last.delete(key);}
  dispose(){this.geometry.dispose();this.material.dispose();this.mesh.removeFromParent();}
}
// Falling rain fills a box that wraps around the camera; drops stretch along their apparent motion.
class Rain{
  constructor(scene,heavy,count){
    const quad=new T.PlaneGeometry(1,1),g=this.geometry=new T.InstancedBufferGeometry();g.index=quad.index;g.setAttribute('position',quad.attributes.position);
    g.setAttribute('seed',new T.InstancedBufferAttribute(Float32Array.from({length:count*4},()=>Math.random()),4));g.instanceCount=count;
    this.material=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{time:{value:0},center:{value:new T.Vector3()},motion:{value:new T.Vector3()},drift:{value:new T.Vector3()},alpha:{value:heavy?.34:.2},ground:{value:0}},
      vertexShader:`attribute vec4 seed;uniform float time;uniform float ground;uniform vec3 center,motion,drift;varying float a;varying vec2 q;
        void main(){vec3 box=vec3(34.,17.,34.);vec3 p=mod(seed.xyz*box+drift*(.85+seed.w*.3)-center,box)-box*.5+center;p.y=max(p.y,ground+.02);
          vec3 streak=motion*(.016+seed.w*.008),to=p-cameraPosition,wide=normalize(cross(streak,to))*(.0035+.0011*length(to)*.35);
          vec3 w=p+streak*position.y+wide*position.x*2.;q=position.xy;a=smoothstep(.6,2.5,length(to))*smoothstep(18.,9.,length(to));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader:`varying float a;varying vec2 q;uniform float alpha;void main(){gl_FragColor=vec4(.78,.85,.9,alpha*a*(1.-abs(q.x)*2.)*(1.-abs(q.y)*1.6));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
    this.fall=new T.Vector3(1.6,heavy?-15:-11,.8);this.drift=new T.Vector3();this.mesh=new T.Mesh(g,this.material);this.mesh.frustumCulled=false;this.mesh.renderOrder=6;scene.add(this.mesh);
  }
  step(dt,camera,velocity,ground){this.material.uniforms.ground.value=ground;this.drift.addScaledVector(this.fall,dt);const u=this.material.uniforms;u.drift.value.copy(this.drift);u.center.value.copy(camera.position);u.motion.value.copy(this.fall).sub(velocity);}
  dispose(){this.geometry.dispose();this.material.dispose();this.mesh.removeFromParent();}
}
const DUST=[.62,.52,.37],GRASS=[.3,.33,.16],SMOKE=[.8,.82,.84],WATER=[.72,.78,.82];
export class Effects{
  constructor(scene,weather,quality,look){
    this.rainy=weather.includes('rain');this.heavy=weather==='Heavy rain';this.density=quality.particles;
    this.soft=new Sprites(scene,Math.round(900*quality.particles)+150,false);this.hot=new Sprites(scene,220,true);this.skids=new SkidMarks(scene);
    this.soft.material.uniforms.fogColor.value.set(look.fog);this.soft.material.uniforms.fogRange.value.set(look.near,look.far);
    if(this.rainy)this.rain=new Rain(scene,this.heavy,Math.round((this.heavy?4200:1900)*quality.particles));
    this.bank=new Map();this.dim=this.heavy?.6:this.rainy?.8:1;
  }
  // Emission is rate-based, so the look does not depend on frame rate.
  emit(key,rate,dt,spawn){const n=(this.bank.get(key)||0)+rate*this.density*dt,k=Math.min(6,Math.floor(n));this.bank.set(key,n-Math.floor(n));for(let i=0;i<k;i++)spawn(i/Math.max(1,k));}
  car(c,near,dt,elapsed){
    const y=c.y||0;this.soft.floor=this.hot.floor=y;
    const x=-c.world.x,z=c.world.z,fx=-Math.sin(c.heading),fz=Math.cos(c.heading),rx=Math.cos(c.heading),rz=Math.sin(c.heading),v=Math.abs(c.speed),r=Math.random,vx=-Math.sin(c.travelHeading??c.heading)*c.speed,vz=Math.cos(c.travelHeading??c.heading)*c.speed;
    const wheel=(front,side)=>[x+fx*(front?1.72:-1.62)+rx*side*.79,z+fz*(front?1.72:-1.62)+rz*side*.79],tint=c4=>c4.map(k=>k*this.dim);
    if(near>130||c.pitTime>0){for(const s of [-1,1])this.skids.lift(c.id+'r'+s);return;}
    const loose=c.surface==='gravel'||c.surface==='grass',slide=Math.abs(c.slip||0);
    if(loose&&v>3)this.emit(c.id+'d',clamp(v*2.6,8,75),dt,()=>{const s=r()<.5?-1:1,[px,pz]=wheel(r()<.35,s);this.soft.add(px,y+.15,pz,vx*.25+(r()-.5)*3,1.2+r()*2.4,vz*.25+(r()-.5)*3,{life:.7+r()*.9,from:.5,to:2.8,color:tint(c.surface==='gravel'?DUST:GRASS),alpha:this.rainy?.16:.32,gravity:1.5});});
    if(this.rainy&&v>9&&!loose)this.emit(c.id+'w',clamp(v*(this.heavy?1.5:.8)*(1+(c.puddle||0)*2),0,190),dt,()=>{
      const s=r()<.5?-1:1,[px,pz]=wheel(r()<.25,s),k=v/70;this.soft.add(px,y+.2+r()*.3,pz,vx*.42+(r()-.5)*4*k+rx*s*2*k,1+r()*3.6*k,vz*.42+(r()-.5)*4*k+rz*s*2*k,{life:.5+r()*.75,from:.45,to:2+2.6*k,color:tint(WATER),alpha:(this.heavy?.17:.1)*clamp(k*1.6,.25,1),gravity:1.2});});
    const smoke=(c.lockup||0)*.8+(c.wheelspin>.25?c.wheelspin*.5:0)+(slide>.13&&v>14?.7:0);
    if(!this.rainy&&!loose&&smoke>.12)this.emit(c.id+'s',46*smoke,dt,()=>{const [px,pz]=wheel(c.lockup>0&&r()<.8,r()<.5?-1:1);this.soft.add(px,y+.15,pz,vx*.2+(r()-.5)*1.5,.5+r()*1.1,vz*.2+(r()-.5)*1.5,{life:.9+r()*.8,from:.35,to:2.4,color:SMOKE,alpha:.24,gravity:-.25});});
    const mark=loose?.38:Math.min(.55,(c.lockup||0)*.7+(c.wheelspin>.3?.3:0)+(slide>.1&&v>10?.4:0));
    for(const s of [-1,1]){const key=c.id+'r'+s;if(mark>.1&&v>2&&!(this.rainy&&!loose)){const [px,pz]=wheel(false,s);this.skids.lay(key,px,y-1.62*(c.slope||0),pz,c.heading,.34,mark);}else this.skids.lift(key);}
    const sparks=(n,px,py,pz)=>{for(let i=0;i<n;i++)this.hot.add(px,y+py,pz,vx*.65+(r()-.5)*7,r()*3.6,vz*.65+(r()-.5)*7,{life:.25+r()*.5,from:.09,to:.03,color:[3.2,1.5,.45],alpha:1,gravity:9,drag:.8});};
    if(!this.rainy&&v>72&&c.surface!=='gravel')this.emit(c.id+'k',c.surface==='curb'?55:5,dt,()=>sparks(1,x-fx*1.6,.06,z-fz*1.6));
    if(c.wallHit){if(elapsed-(c.lastSparks||-1)>.05){sparks(Math.round(clamp(c.wallHit*1.3,3,26)),x+(r()-.5),.3,z+(r()-.5));c.lastSparks=elapsed;}c.wallHit=0;}
    const lost=c.wing>85;if(lost&&!this.bank.get(c.id+'x')){for(let i=0;i<18;i++)this.soft.add(x+fx*2.4,y+.3,z+fz*2.4,vx*.6+(r()-.5)*9,1+r()*5,vz*.6+(r()-.5)*9,{life:1.6,from:.22,to:.1,color:[.03,.03,.035],alpha:.95,gravity:9,drag:.6});}
    this.bank.set(c.id+'x',lost?1:0);
    if(c.damage>65&&v>1)this.emit(c.id+'f',22,dt,()=>this.soft.add(x-fx*1.4,y+.8,z-fz*1.4,vx*.3,1.6,vz*.3,{life:1.4,from:.5,to:2.6,color:[.16,.16,.17],alpha:.3,gravity:-.6}));
  }
  confetti(at,dt){const r=Math.random,colors=[[.85,1,.1],[.95,.12,.08],[.1,.5,1],[1,.75,.1],[.9,.9,.9]];this.soft.floor=at.y;this.emit('party',42/this.density,dt,()=>this.soft.add(at.x+(r()-.5)*9,at.y+4.6+r()*1.5,at.z+(r()-.5)*7,(r()-.5)*1.6,-.6,(r()-.5)*1.6,{life:3.6,from:.13,to:.12,color:colors[Math.floor(r()*5)],alpha:1.2,gravity:.75,drag:.9}));}
  step(dt,camera,velocity,height,ground=0){const scale=height/(2*Math.tan(camera.fov*Math.PI/360));this.soft.material.uniforms.view.value=this.hot.material.uniforms.view.value=scale;this.soft.step(dt);this.hot.step(dt);this.rain?.step(dt,camera,velocity,ground);}
  dispose(){this.soft.dispose();this.hot.dispose();this.skids.dispose();this.rain?.dispose();}
}
// Final image pass: rain on the lens, speed blur, vignette and a light grade.
export const lensShader={
  uniforms:{tDiffuse:{value:null},uTime:{value:0},uDrops:{value:0},uSpeed:{value:0},uAspect:{value:1.6}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 vUv;uniform sampler2D tDiffuse;uniform float uTime,uDrops,uSpeed,uAspect;
    vec3 h3(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
    vec2 beads(vec2 uv,float size,float rate){vec2 p=uv*size;vec2 id=floor(p),f=fract(p)-.5;vec3 n=h3(id);float life=fract(uTime*rate*(.5+n.z)+n.x*7.);vec2 o=(n.xy-.5)*.55;o.y-=life*life*.18*n.z;float r=(.10+.22*n.z)*(1.-life*.55),d=length((f-o)*vec2(1.,.82));return step(n.y,.5)*(f-o)*smoothstep(r,0.,d)*smoothstep(0.,.05,life)*(1.-life);}
    void main(){
      vec2 uv=vUv,centered=uv-.5;
      if(uDrops>0.){vec2 w=vec2(uv.x*uAspect,uv.y);uv-=(beads(w,8.,.16)*.2+beads(w+3.7,15.,.24)*.13)*uDrops;}
      vec3 c=texture2D(tDiffuse,uv).rgb;
      if(uSpeed>.02){float edge=smoothstep(.16,.72,length(centered*vec2(1.,.85)));vec2 s=centered*edge*uSpeed*.028;for(int i=1;i<5;i++)c+=texture2D(tDiffuse,uv-s*float(i)*.5).rgb;c/=5.;}
      float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.09);c*=1.-smoothstep(.45,.95,length(centered*vec2(1.05,1.)))*.34;
      gl_FragColor=vec4(c,1.);}`
};
