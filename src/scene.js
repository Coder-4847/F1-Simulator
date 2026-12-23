import * as T from '../vendor/three.js';
import {atTrack,clamp} from './core.js';
import {edgePoint,ghostPose} from './world.js';
import {linePoint,guideSpeed} from './racing-line.js';
import {createEnvironment} from './environment.js';
import {createCircuit} from './circuit-scene.js';
import {createCrew,createPodium} from './people.js';
import {createCar} from './car-model.js';
import {softDot} from './textures.js';
import {Effects,lensShader} from './effects.js';
import {updateCamera,onboard} from './cameras.js';
import {TIERS,Governor,chooseTier,softwareOnly} from './quality.js';

// Seven floats per vertex: simulation-space position, color and fade. Colors use the
// same grip model as the car, with a small turn-in margin.
export function buildRacingLine(race){
  const data=[],p=race.cars[race.viewPlayer||0],track=race.track,start=Math.floor(p.distance/5)*5;
  for(let d=start;d<p.distance+230;d+=5){
    const target=guideSpeed(race,d),color=p.speed>target+2?[1,.06,.05]:p.speed>target-3?[1,.62,.03]:[.09,.9,.16],ahead=d-p.distance;
    const fade=clamp((ahead-4)/8,0,1)*clamp((230-ahead)/90,0,1),a=linePoint(track,d),m=linePoint(track,d+1.5),b=linePoint(track,d+3);
    // Chevrons point in the driving direction.
    for(const s of [-1,1]){const q=[edgePoint(a,0,.02),edgePoint(a,s*.46,.02),edgePoint(m,0,.02),edgePoint(m,s*.46,.02)];q[0]=edgePoint(m,0,.02);q[2]=edgePoint(b,0,.02);
      for(const i of [0,1,2,1,3,2])data.push(...q[i],...color,fade);}
  }
  return new Float32Array(data);
}
// Live display on the steering wheel, seen from the halo camera.
function dashScreen(rig){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=128;const x=canvas.getContext('2d'),map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;rig.materials.dash.map=map;rig.materials.dash.color.set('#ffffff');rig.materials.dash.needsUpdate=true;
  return (kmh,gear,fuel,tire)=>{
    x.fillStyle='#07090a';x.fillRect(0,0,256,128);const revs=clamp((kmh%43)/43*.6+.4,0,1);for(let i=0;i<12;i++){x.fillStyle=i/12<revs?(i<5?'#39e05b':i<9?'#ff4438':'#5a7dff'):'#1c2222';x.fillRect(8+i*20,6,16,14);}
    x.textAlign='center';x.fillStyle='#f4f7f2';x.font='bold 82px Arial';x.fillText(gear,128,102);x.font='bold 32px Arial';x.fillText(Math.round(kmh),46,68);x.fillStyle='#d8ff36';x.fillText(fuel.toFixed(1),210,68);x.font='15px Arial';x.fillStyle='#8f9a90';x.fillText('KM/H',46,90);x.fillText('FUEL KG',210,90);x.fillStyle='#2c3330';x.fillRect(8,114,240,8);x.fillStyle=tire>.4?'#39e05b':'#ff9b38';x.fillRect(8,114,240*clamp(tire,0,1),8);map.needsUpdate=true;
  };
}
const views=new Map();let sharedSettings={camera:'chase',quality:'auto'};
export function setViewSettings(settings){sharedSettings=settings;}
export function setCamera(canvas,mode){canvas.dataset.camera=mode;}
function release(canvas,v){for(const c of v.crews||[])c.dispose();v.world?.dispose();v.effects?.dispose();v.environment?.dispose();for(const r of v.rigs.values())r.dispose();v.composer?.dispose();v.mirror?.dispose();v.renderer.dispose();v.renderer.forceContextLoss();views.delete(canvas);}
function createView(canvas){
  for(const [old,v] of views)if(!old.isConnected)release(old,v);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.toneMapping=T.NeutralToneMapping;renderer.shadowMap.type=T.PCFShadowMap;renderer.info.autoReset=false;
  const blank=new T.DataTexture(new Uint8Array([90,100,108,255]),1,1);blank.needsUpdate=true;
  return {renderer,blank,camera:new T.PerspectiveCamera(60,1.6,.3,3200),eye:{},rigs:new Map(),frames:0,uniforms:{uTime:{value:0},uWet:{value:0},uReflect:{value:0},uReflection:{value:blank},uMirror:{value:new T.Matrix4()}}};
}
function buildStage(v,race,tier){
  v.world?.dispose();v.effects?.dispose();v.environment?.dispose();for(const r of v.rigs.values())r.dispose();v.rigs.clear();v.composer?.dispose();v.composer=null;v.mirror?.dispose();v.mirror=null;
  const q=v.quality=TIERS[tier],scene=v.scene=new T.Scene();v.tier=tier;v.track=race.track;v.weather=race.weather;v.race=race;v.eye={};
  v.renderer.shadowMap.enabled=q.shadow>0;v.renderer.shadowMap.autoUpdate=true;
  const env=v.environment=createEnvironment(v.renderer,scene,race.weather);env.sun.castShadow=q.shadow>0;if(q.shadow)env.sun.shadow.mapSize.set(q.shadow,q.shadow);
  const rainy=race.weather.includes('rain');v.uniforms.uWet.value=rainy?1:0;v.uniforms.uReflect.value=rainy&&q.mirror?1:0;v.uniforms.uReflection.value=v.blank;
  v.world=createCircuit(scene,race.track,race.weather,q,v.uniforms);v.effects=new Effects(scene,race.weather,q,env.look);
  if(rainy&&q.mirror){v.mirror=new T.WebGLRenderTarget(16,16,{type:T.HalfFloatType});v.mirrorCamera=new T.PerspectiveCamera();v.uniforms.uReflection.value=v.mirror.texture;}
  const line=v.line=new T.BufferGeometry();v.lineMesh=new T.Mesh(line,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6,vertexShader:'attribute vec4 tint;varying vec4 c;void main(){c=tint;gl_Position=projectionMatrix*modelViewMatrix*vec4(-position.x,position.y,position.z,1.);}',fragmentShader:'varying vec4 c;void main(){gl_FragColor=vec4(c.rgb,c.a*.62);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'}));v.lineMesh.frustumCulled=false;v.lineMesh.renderOrder=2;scene.add(v.lineMesh);
  for(const c of v.crews||[])c.dispose();v.crews=[0,1].map(i=>{const c=createCrew(['#e9ede6','#cfd6d8'][i]);c.group.visible=false;scene.add(c.group);return c;});
  if(q.post){
    const target=new T.WebGLRenderTarget(16,16,{type:T.HalfFloatType,samples:4});v.composer=new T.EffectComposer(v.renderer,target);
    v.composer.addPass(new T.RenderPass(scene,v.camera));v.bloom=new T.UnrealBloomPass(new T.Vector2(16,16),rainy?.22:.26,.5,1.05);v.composer.addPass(v.bloom);v.composer.addPass(new T.OutputPass());
    v.lens=new T.ShaderPass(lensShader);v.composer.addPass(v.lens);
  }
  v.size='';v.podium=v.podiumOf=null;
}
function resize(v,canvas){
  const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight),ratio=Math.min(window.devicePixelRatio||1,v.quality.ratio)*v.governor.scale,size=w+'x'+h+'@'+ratio;
  if(v.size===size)return;v.size=size;v.renderer.setPixelRatio(ratio);v.renderer.setSize(w,h,false);v.composer?.setPixelRatio(ratio);v.composer?.setSize(w,h);v.mirror?.setSize(Math.max(1,Math.round(w*ratio*.5)),Math.max(1,Math.round(h*ratio*.5)));
  v.camera.aspect=w/h;v.camera.updateProjectionMatrix();v.height=h*ratio;
}
function poseCar(rig,c,dt,time,race,rainy){
  const s=rig.state||(rig.state={pitch:0,roll:0,heave:0,spin:0,steer:0}),speed=c.speed||0,v=Math.abs(speed),ease=k=>1-Math.exp(-dt*k),stiff=1.35-(c.setup?.suspension??55)*.006;
  s.pitch+=(clamp((c.accel||0)*-.00075,-.02,.034)*stiff-s.pitch)*ease(9);s.roll+=(clamp((c.latAccel||0)*.0011,-.045,.045)*stiff-s.roll)*ease(8);
  const rough={curb:.014,grass:.03,gravel:.035}[c.surface]||.0022,k=c.distance||0,bump=(Math.sin(k*2.9)+Math.sin(k*1.7+2))*.5*rough*Math.min(1,v/14);
  s.heave+=(bump-Math.min(.018,v*v*2.4e-6)-s.heave)*ease(26);s.steer+=((c.steerInput||0)*Math.min(.36,3.2/Math.max(v,5))-s.steer)*ease(14);
  const lift=c.pitTime>0?Math.min(1,(c.pitTime)*3,(5.2-c.pitTime)*4+.2)*.11:0;
  s.slope=(s.slope??(c.slope||0))+((c.slope||0)-(s.slope??0))*ease(14);rig.group.position.set(-c.world.x,(c.y||0)+Math.max(0,lift),c.world.z);rig.group.rotation.order='YXZ';rig.group.rotation.x=-Math.atan(s.slope);rig.group.rotation.y=-(c.heading??atTrack(race.track,c.distance).yaw);
  rig.chassis.position.y=s.heave;rig.chassis.rotation.x=s.pitch;rig.chassis.rotation.z=s.roll;
  const locked=c.lockup>.35,step=speed*dt;
  rig.parts.wheels.forEach((w,i)=>{w.spin.rotation.x+=(w.front&&locked?.12:1)*(w.front?1:1+(c.wheelspin||0)*.7)*step/w.r;w.steer.rotation.y=w.front?-s.steer:0;w.steer.position.y=w.r+(c.surface&&c.surface!=='asphalt'?Math.abs(Math.sin(k*2.3+i*1.9))*rough*.8*Math.min(1,v/12):0)-lift*.35;});
  rig.parts.steering.rotation.z=s.steer*2.6;rig.parts.driver.rotation.z=-clamp((c.latAccel||0)*.004,-.14,.14);
  rig.parts.front.visible=!((c.wing||0)>85);rig.materials.disc.emissiveIntensity=s.glow=(s.glow||0)+(clamp((c.braking||0)*(v-12)/45,0,1)*2.4-(s.glow||0))*ease(c.braking>.3?2.2:1.1);rig.materials.lamp.emissiveIntensity=(rainy&&Math.sin(time*22)>0||c.braking>.5&&Math.sin(time*40)>0)?7:0;
  if(rig.screen&&(rig.tick=(rig.tick||0)+dt)>.1){rig.tick=0;rig.screen(v*3.6,speed<-.05?'R':v<1?'N':Math.min(8,Math.floor(v/12)+1),c.fuel,1-c.wear/100);}
  const tire=c.pitTime>0&&c.pitTime<2.4?c.nextTire:c.tire;if(rig.tire!==tire){rig.tire=tire;rig.setTire(tire);}
}
function excitement(v,race,c,dt){
  // Fans react to the car in front of them, passes, the start and the finish.
  const place=race.cars.filter(o=>o!==c&&o.distance>c.distance).length;if(v.place!==undefined&&place!==v.place)v.thrill=1;v.place=place;
  v.thrill=Math.max(0,(v.thrill||0)-dt*.22);
  const near=v.world.stands.reduce((m,s)=>Math.min(m,Math.hypot(s.x-c.world.x,s.z-c.world.z)),999);
  const want=clamp(Math.max(clamp((95-near)/70,0,1)*.55,v.thrill*.95,race.podium?1:0,race.countdown>0||race.elapsed<6?.8:0,race.finished||c.finished?1:0)+.08,0,1),u=v.world.cheer.uCheer;u.value+=(want-u.value)*(1-Math.exp(-dt*2.2));const base=race.viewPlayer!==undefined?Object.getPrototypeOf(race):race;base.cheer=u.value;base.standRange=race.podium?20:near;
}
function reflect(v,car){
  const c=v.camera,m=v.mirrorCamera,hidden=[v.lineMesh,v.effects.rain?.mesh,v.effects.soft.points,v.effects.skids.mesh].filter(Boolean);
  // Camera mirrored through the road plane: same eye, flipped vertically.
  m.projectionMatrix.copy(c.projectionMatrix);m.projectionMatrixInverse.copy(c.projectionMatrixInverse);m.matrixAutoUpdate=false;c.updateMatrixWorld();
  const s=car.slope||0,k=1/Math.hypot(1,s),nx=Math.sin(car.heading)*s*k,ny=k,nz=-Math.cos(car.heading)*s*k,d=2*(-car.world.x*nx+(car.y||0)*ny+car.world.z*nz);
  m.matrixWorld.set(1-2*nx*nx,-2*nx*ny,-2*nx*nz,d*nx,-2*nx*ny,1-2*ny*ny,-2*ny*nz,d*ny,-2*nx*nz,-2*ny*nz,1-2*nz*nz,d*nz,0,0,0,1).multiply(c.matrixWorld);m.matrixWorld.multiply(v.flip||(v.flip=new T.Matrix4().makeScale(1,-1,1)));m.matrix.copy(m.matrixWorld);m.matrixWorldAutoUpdate=false;m.matrixWorldInverse.copy(m.matrixWorld).invert();
  v.uniforms.uMirror.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
  // This pass draws the shadow map; the main pass right after it reuses the result.
  v.renderer.shadowMap.autoUpdate=true;v.uniforms.uReflect.value=0;v.uniforms.uReflection.value=v.blank;for(const o of hidden)o.visible=false;
  // Flipping Y twice keeps triangle winding, so upward surfaces are culled from below.
  v.renderer.setRenderTarget(v.mirror);v.renderer.clear();v.renderer.render(v.scene,m);v.renderer.setRenderTarget(null);
  for(const o of hidden)o.visible=true;v.uniforms.uReflect.value=1;v.uniforms.uReflection.value=v.mirror.texture;v.renderer.shadowMap.autoUpdate=false;
}
const velocity=new T.Vector3();
export function renderScene(canvas,race,dt){
  let v=views.get(canvas);if(!v){v=createView(canvas);views.set(canvas,v);}
  const now=performance.now(),step=race.paused?0:dt,setting=canvas.dataset.quality||new URLSearchParams(location.search).get('quality')||sharedSettings.quality||'auto';
  if(v.setting!==setting){v.setting=setting;v.governor=new Governor(chooseTier(setting,v.renderer.getContext(),race.splitScreen),setting==='auto',softwareOnly()?.5:1);v.want=v.governor.tier;}
  const change=race.paused?null:v.governor.frame(now-(v.stamp||now));v.stamp=now;if(change?.tier)v.want=change.tier;
  const base=race.viewPlayer!==undefined?Object.getPrototypeOf(race):race;
  if(v.track!==race.track||v.weather!==race.weather||v.tier!==v.want||v.base!==base&&v.base?.cars!==race.cars){buildStage(v,race,v.want);v.base=base;}
  resize(v,canvas);
  const c=race.cars[race.viewPlayer||0],rainy=race.weather.includes('rain'),time=v.uniforms.uTime.value=(v.uniforms.uTime.value+step)%3600;
  const mode=canvas.dataset.camera||sharedSettings.camera||'chase';v.eye.mode=race.podium?'podium':race.intro>0?'intro':mode;
  if(race.podium&&v.podiumOf!==race.podium){v.podium?.dispose();const p=atTrack(race.track,race.podiumAt);v.podium=createPodium(race.podium.map(id=>race.cars[id]));v.podium.group.position.set(-p.x,p.y,p.z);v.podium.group.rotation.y=-p.yaw;v.scene.add(v.podium.group);v.podiumOf=race.podium;}
  else if(!race.podium&&v.podium){v.podium.dispose();v.podium=v.podiumOf=null;}
  v.podium?.pose(time);
  const wanted=new Set();let crew=0;for(const m of v.crews)m.group.visible=false;
  const camera=v.camera.position;v.podiumOf||=null;
  for(const car of race.cars){
    if(!car.world){const p=atTrack(race.track,car.distance,car.offset);car.world={x:p.x,z:p.z};car.heading??=p.yaw;}
    const range=Math.hypot(-car.world.x-camera.x,car.world.z-camera.z),key='car'+car.id;wanted.add(key);
    let rig=v.rigs.get(key);if(!rig){rig=createCar({...car.livery,tire:car.tire},{glossy:v.quality.glossy&&car===c});v.scene.add(rig.group);v.rigs.set(key,rig);}
    rig.group.visible=race.podium?false:v.eye.mode==='intro'||car===c||range<900&&(range>3.2||onboard(v.eye.mode));rig.setDetail(range<38||car===c);poseCar(rig,car,step,time,race,rainy);
    if(car===c&&!rig.screen)rig.screen=dashScreen(rig);
    rig.parts.driver.visible=!(car===c&&v.eye.mode==='halo');
    if(step&&car.world&&!race.podium)v.effects.car(car,range,step,race.elapsed);
    if(car.pitTime>0&&crew<2&&range<200){const m=v.crews[crew++];m.group.visible=true;m.group.position.set(-car.world.x,car.y||0,car.world.z);m.group.rotation.y=-car.heading;m.pose(car.pitTime,time,car.livery?.primary);}
  }
  if(race.mode==='ghost'){
    const g=ghostPose(race.ghost,race.lapTime,race.track);
    if(g){wanted.add('ghost');let rig=v.rigs.get('ghost');if(!rig){rig=createCar({},{ghost:true});v.scene.add(rig.group);v.rigs.set('ghost',rig);}const gap=Math.hypot(g.x-c.world.x,g.z-c.world.z);rig.group.visible=gap>2.2||!onboard(v.eye.mode);const at=atTrack(race.track,g.distance);poseCar(rig,{...g,world:g,y:at.y,slope:at.slope,speed:40},step,time,race,false);rig.materials.body.opacity=.12+.22*clamp(gap/9,0,1);}
  }
  for(const [key,rig] of v.rigs)if(!wanted.has(key))rig.group.visible=false;
  const lit=race.countdown>0?clamp(Math.floor((3-race.countdown)/.52)+1,0,5):0;v.world.lights.forEach((m,i)=>m.emissiveIntensity=i<lit?2.2:0);
  excitement(v,race,c,step);
  updateCamera(v.camera,v.eye,race,c,v.rigs.get('car'+c.id),step||1e-4,race.lookBack?.[c.id]);
  if(v.quality.shadow)v.environment.follow(c.world.x*-1-Math.sin(c.heading)*v.quality.reach*.45,c.y||0,c.world.z+Math.cos(c.heading)*v.quality.reach*.45,v.quality.reach,v.quality.shadow);
  velocity.set(-Math.sin(c.travelHeading??c.heading)*c.speed,0,Math.cos(c.travelHeading??c.heading)*c.speed);if(!['chase','far','halo','nose'].includes(v.eye.mode))velocity.set(0,0,0);
  v.effects.step(step,v.camera,velocity,v.height,race.podium?v.podium.group.position.y:c.y||0);
  const guide=buildRacingLine(race),count=guide.length/7;
  if(!v.linePosition||v.linePosition.count<count){v.line.setAttribute('position',v.linePosition=new T.BufferAttribute(new Float32Array(count*3+900),3));v.line.setAttribute('tint',v.lineTint=new T.BufferAttribute(new Float32Array(count*4+1200),4));}
  else if(v.line.attributes.position!==v.linePosition){v.line.setAttribute('position',v.linePosition);v.line.setAttribute('tint',v.lineTint);}
  for(let i=0;i<count;i++){v.linePosition.array.set(guide.subarray(i*7,i*7+3),i*3);v.lineTint.array.set(guide.subarray(i*7+3,i*7+7),i*4);}
  v.linePosition.needsUpdate=v.lineTint.needsUpdate=true;v.line.setDrawRange(0,count);v.lineMesh.visible=sharedSettings.line!==false&&!['tv','fly','intro','podium'].includes(v.eye.mode);
  if(race.podium&&step)v.effects.confetti(v.podium.group.position,step);
  canvas.dataset.racingLine='dynamic';v.renderer.info.reset();
  if(v.mirror)reflect(v,c);
  if(v.composer){
    const u=v.lens.uniforms;u.uTime.value=time;u.uAspect.value=v.camera.aspect;u.uSpeed.value=race.podium||['tv','fly','intro'].includes(v.eye.mode)?0:clamp((Math.abs(c.speed)-45)/45,0,1);u.uDrops.value=!rainy||v.eye.mode==='tv'?0:(onboard(v.eye.mode)?1:.35)*(v.weather==='Heavy rain'?1:.55);
    v.composer.render(step);
  }else v.renderer.render(v.scene,v.camera);
  // Reading the error state stalls the GPU, so only sample it.
  if(v.frames<4||v.frames%240===0)canvas.dataset.drawError=String(v.renderer.getContext().getError());
  v.frames++;canvas.dataset.renderer='webgl';canvas.dataset.tier=v.tier;canvas.dataset.calls=v.renderer.info.render.calls;canvas.dataset.triangles=v.renderer.info.render.triangles;
}
// Garage portraits share one offscreen renderer and are copied to ordinary canvases.
let studio;
export function renderPortrait(canvas,car,rotation){
  if(!studio){
    const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true}),scene=new T.Scene();renderer.toneMapping=T.NeutralToneMapping;renderer.toneMappingExposure=1.05;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
    renderer.domElement.addEventListener('webglcontextlost',e=>e.preventDefault());
    // Softbox lighting: a dark room with bright strips to reflect in the paint.
    const room=new T.Scene();room.background=new T.Color('#191d17');for(const [x,y,z,w,h,k] of [[0,6,0,3,9,16],[-6,3,2,1,7,7],[6,3,-2,1,7,7],[0,2.5,8,8,1.2,4]]){const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(k*.62,k*.62,k*.6),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);room.add(m);}
    const pmrem=new T.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(room,.03).texture;pmrem.dispose();
    const key=new T.DirectionalLight('#fff6e4',2);key.position.set(4,7,5);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.bias=-.0005;key.shadow.normalBias=.02;Object.assign(key.shadow.camera,{left:-4,right:4,top:4,bottom:-4});scene.add(key);
    const floor=new T.Mesh(new T.PlaneGeometry(9.5,9.5),new T.MeshStandardMaterial({color:'#59684b',map:softDot(),roughness:.4,metalness:.1,transparent:true,depthWrite:false}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
    studio={renderer,scene,camera:new T.PerspectiveCamera(26,2,.1,60)};
  }
  const dpr=Math.min(window.devicePixelRatio||1,2),w=Math.max(2,Math.round(canvas.clientWidth*dpr)),h=Math.max(2,Math.round(canvas.clientHeight*dpr)),look=JSON.stringify(car);
  if(studio.look!==look){if(studio.rig){studio.scene.remove(studio.rig.group);studio.rig.dispose();}studio.rig=createCar(car,{glossy:true});studio.scene.add(studio.rig.group);studio.look=look;}
  studio.rig.group.rotation.y=rotation+.2;studio.rig.parts.wheels.forEach(p=>{if(p.front)p.steer.rotation.y=.18;});
  const {renderer,camera}=studio;renderer.setPixelRatio(1);renderer.setSize(w,h,false);camera.aspect=w/h;const far=Math.max(9.2,14.5/Math.max(.6,camera.aspect));camera.position.set(0,far*.27,far);camera.lookAt(0,.42,0);camera.updateProjectionMatrix();renderer.render(studio.scene,camera);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}const ctx=canvas.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);ctx.drawImage(renderer.domElement,0,0);
}
