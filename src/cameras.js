import * as T from '../vendor/three.js';
import {angleDiff,atTrack,clamp,mod} from './core.js';
import {RUNOFF} from './world.js';
import {EYE} from './car-model.js';

export const CAMERAS=[['chase','Chase'],['far','Far chase'],['halo','Halo'],['nose','Nose'],['tv','TV']];
export const onboard=mode=>mode==='halo'||mode==='nose';
const eye=new T.Vector3(),aim=new T.Vector3(),local=new T.Vector3();
export function nextCamera(mode){return CAMERAS[(CAMERAS.findIndex(c=>c[0]===mode)+1)%CAMERAS.length][0];}
const nearestTower=(track,distance)=>Math.round(distance/190)*190;

// state persists between frames; pose is the car's rendered position and heading in simulation axes.
export function updateCamera(camera,state,race,car,rig,dt,lookBack=false){
  const mode=state.mode,x=-car.world.x,z=car.world.z,heading=car.heading,speed=Math.abs(car.speed),fast=clamp(speed/90,0,1);
  const fresh=state.car!==car||state.last!==mode||!state.yaw&&state.yaw!==0||Math.hypot(x-state.x,z-state.z)>25;
  if(fresh){state.yaw=car.travelHeading??heading;state.tower=null;state.sway=0;state.pull=0;}
  state.car=car;state.last=mode;state.x=x;state.z=z;state.time=(state.time||0)+dt;
  const t=state.time,rough=car.surface&&car.surface!=='asphalt'?(car.surface==='curb'?.6:1):0;
  const shake=(fast**3*.012+rough*Math.min(1,speed/25)*.035)*(onboard(mode)?.55:1);
  const jx=(Math.sin(t*61)+Math.sin(t*37.3))*.5*shake,jy=(Math.sin(t*53.7)+Math.sin(t*41.1))*.5*shake;
  let fov=60,near=.3,roll=0;
  if(onboard(mode)){
    // Parented to the sprung chassis so pitch, roll and bumps come through.
    local.set(...(mode==='halo'?EYE:[0,.62,1.75]));state.sway+=(clamp((car.latAccel||0)*.0016,-.05,.05)-state.sway)*(1-Math.exp(-dt*6));
    if(mode==='halo')local.x+=state.sway;
    rig.chassis.updateWorldMatrix(true,false);eye.copy(local).applyMatrix4(rig.chassis.matrixWorld);
    local.set(clamp(-(car.yawRate||0)*3.2,-2.6,2.6),mode==='halo'?.66:.5,lookBack?-12:14);aim.copy(local).applyMatrix4(rig.chassis.matrixWorld);
    fov=(mode==='halo'?56:60)+fast*12;near=mode==='halo'?.06:.12;roll=-state.sway*.5;
  }else if(mode==='tv'){
    const track=race.track,limit=track.width/2+RUNOFF.wall+4;
    if(state.tower===null||Math.abs(car.distance-state.tower)>120||Math.abs(car.distance-state.tower)>105&&car.distance>state.tower)state.tower=nearestTower(track,car.distance+(speed>5?70:0));
    const spot=atTrack(track,mod(state.tower,track.length)),side=Math.round(state.tower/190)%2?1:-1,offset=side*limit,height=3.2+Math.abs(Math.round(state.tower/190)%3)*1.6;
    eye.set(-(spot.x+Math.cos(spot.yaw)*offset),height,spot.z-Math.sin(spot.yaw)*offset);aim.set(x,.7,z);
    const range=eye.distanceTo(aim);fov=clamp(2*Math.atan(5.2/range)*180/Math.PI,9,48);
    fov=state.fov=fresh?fov:(state.fov??fov)+(fov-(state.fov??fov))*(1-Math.exp(-dt*3));near=.5;
  }else{
    const far=mode==='far',follow=car.travelHeading??heading,target=heading+angleDiff(follow,heading)*.55;
    state.yaw+=angleDiff(target,state.yaw)*(1-Math.exp(-dt*(5.5+fast*4)));
    state.pull+=(clamp((car.accel||0)*.022,-.7,.45)-state.pull)*(1-Math.exp(-dt*3));
    const yaw=state.yaw+(lookBack?Math.PI:0),back=(far?8.6:6.1)+state.pull+fast*.5,height=far?3.6:2.35;
    eye.set(x+Math.sin(yaw)*back,height,z-Math.cos(yaw)*back);aim.set(x-Math.sin(yaw)*5,far?.2:.3,z+Math.cos(yaw)*5);
    fov=(far?52:56)+fast*15;roll=clamp((car.yawRate||0)*speed*.0006,-.03,.03);
  }
  camera.position.copy(eye);camera.position.x+=jx;camera.position.y+=jy;camera.up.set(0,1,0);camera.lookAt(aim.x+jy,aim.y+jx,aim.z);if(roll)camera.rotateZ(roll);
  if(Math.abs(camera.fov-fov)>.01||camera.near!==near){camera.fov=fov;camera.near=near;camera.updateProjectionMatrix();}
}
