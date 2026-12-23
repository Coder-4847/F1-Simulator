import * as T from '../vendor/three.js';
import {angleDiff,atTrack,clamp,mod} from './core.js';
import {RUNOFF} from './world.js';
import {PIT,boxAt} from './pit-lane.js';

export const CAMERAS=[['chase','Chase'],['far','Far chase'],['tcam','Roll hoop'],['nose','Nose'],['tv','TV']];
export const onboard=mode=>mode==='tcam'||mode==='nose';
// Saved settings may name a camera that no longer exists.
export const validCamera=mode=>CAMERAS.some(c=>c[0]===mode)?mode:'chase';
// Pit visits have their own camera work, whichever camera the player drives with.
export function pitView(car){const p=car.pit;return !p?'':p.phase==='box'?'box':p.phase==='entry'&&car.distance-p.line>PIT.wallFrom+6?'arrive':'';}
const eye=new T.Vector3(),aim=new T.Vector3(),local=new T.Vector3();
export function nextCamera(mode){return CAMERAS[(CAMERAS.findIndex(c=>c[0]===mode)+1)%CAMERAS.length][0];}
const nearestTower=(track,distance)=>Math.round((distance-45)/190)*190+45;

// state persists between frames; pose is the car's rendered position and heading in simulation axes.
export function updateCamera(camera,state,race,car,rig,dt,lookBack=false){
  const mode=state.mode,x=-car.world.x,z=car.world.z,heading=car.heading,ground=car.y||0,speed=Math.abs(car.speed),fast=clamp(speed/90,0,1);
  const fresh=state.car!==car||state.last!==mode||!state.yaw&&state.yaw!==0||Math.hypot(x-state.x,z-state.z)>25;
  if(fresh){state.yaw=car.travelHeading??heading;state.tower=null;state.sway=0;state.pull=0;}
  state.car=car;state.last=mode;state.x=x;state.z=z;state.time=(state.time||0)+dt;
  const t=state.time,rough=car.surface&&car.surface!=='asphalt'?(car.surface==='curb'?.6:1):0;
  const shake=(fast**3*.012+rough*Math.min(1,speed/25)*.035)*(onboard(mode)?.55:1);
  const jx=(Math.sin(t*61)+Math.sin(t*37.3))*.5*shake,jy=(Math.sin(t*53.7)+Math.sin(t*41.1))*.5*shake;
  let fov=60,near=.3,roll=0;
  if(onboard(mode)){
    // Parented to the sprung chassis so pitch, roll and bumps come through.
    local.set(...(mode==='tcam'?[0,1.5,-.72]:[0,.72,2.05]));state.sway+=(clamp((car.latAccel||0)*.0016,-.05,.05)-state.sway)*(1-Math.exp(-dt*6));
    rig.chassis.updateWorldMatrix(true,false);eye.copy(local).applyMatrix4(rig.chassis.matrixWorld);
    local.set(clamp(-(car.yawRate||0)*3.2,-2.6,2.6),mode==='tcam'?.15:.42,lookBack?-12:14);aim.copy(local).applyMatrix4(rig.chassis.matrixWorld);
    fov=62+fast*14;near=.12;roll=-state.sway*.5;
  }else if(mode==='arrive'||mode==='box'){
    // From above the pit wall: the car swings into its box, then the crew goes to work.
    const side=PIT.side*(race.track.width/2+1.5),box=car.pit.line+boxAt(car.id),turn=mode==='box'?clamp(car.pit.time/3.4,0,1):0,put=(v,d,o,y)=>{const p=atTrack(race.track,d,o);v.set(-p.x,p.y+y,p.z);};
    put(eye,box+(mode==='box'?5.4-turn*4.4:8),side,mode==='box'?2.7+turn*.7:2.3);
    if(mode==='box')put(aim,box-.2,car.offset,.35);else aim.set(x,ground+.5,z);
    if(state.shot&&!fresh)aim.copy(state.shot.lerp(aim,1-Math.exp(-dt*9)));else state.shot=aim.clone();fov=mode==='box'?56:clamp(2*Math.atan(3.6/eye.distanceTo(aim))*180/Math.PI,16,56);
  }else if(mode==='fly'){
    // Low flight along the circuit for the track builder preview.
    const d=(state.fly=(state.fly||0)+dt*52),a=atTrack(race.track,d-26),b=atTrack(race.track,d+34);
    eye.set(-a.x,a.y+13+Math.sin(d*.004)*5,a.z);aim.set(-b.x,b.y+1,b.z);if(fresh)state.soft=null;
    state.soft?state.soft.lerp(eye,1-Math.exp(-dt*3)):state.soft=eye.clone();eye.copy(state.soft);state.look?state.look.lerp(aim,1-Math.exp(-dt*3.5)):state.look=aim.clone();aim.copy(state.look);fov=62;
  }else if(mode==='intro'){
    // Sweep down the grid, then drop in behind the player's car.
    const t=race.introLength-race.intro,cut=race.introLength*.52,ease=k=>k*k*(3-2*k),put=(v,d,o,y)=>{const p=atTrack(race.track,d,o);v.set(-p.x,p.y+y,p.z);};
    if(t<cut){const k=t/cut;put(eye,15-k*58,-race.track.width*.36+k*1.2,.75+k*1.1);put(aim,-4-k*58,k*1.5,.55);fov=50;}
    else{const k=ease(clamp((t-cut)/(race.introLength-cut),0,1)),d=car.distance;put(eye,d+9-k*15.6,car.offset+(1-k)*5.5,5.5-k*3.15);put(aim,d+k*5,car.offset,.75-k*.45);fov=48+k*8;}
  }else if(mode==='podium'){
    const p=atTrack(race.track,race.podiumAt),a=p.yaw+Math.sin(t*.22)*.42,range=7.6+Math.sin(t*.17)*.6;eye.set(-(p.x+Math.sin(a)*range),p.y+1.95,p.z+Math.cos(a)*range);aim.set(-p.x,p.y+1.45,p.z);
    // Leave space for the results panel on wide screens.
    if(camera.aspect>1.25){const side=Math.min(2.6,range*.27);aim.x+=Math.cos(a)*side;aim.z+=Math.sin(a)*side;}fov=46;
  }else if(mode==='tv'){
    const track=race.track,limit=track.width/2+RUNOFF.wall+4;
    if(state.tower===null||Math.abs(car.distance-state.tower)>120||Math.abs(car.distance-state.tower)>105&&car.distance>state.tower)state.tower=nearestTower(track,car.distance+(speed>5?70:0));
    const spot=atTrack(track,mod(state.tower,track.length)),side=Math.round((state.tower-45)/190)%2?-1:1,offset=side*limit,height=3.2+Math.abs(Math.round((state.tower-45)/190)%3)*1.6;
    eye.set(-(spot.x+Math.cos(spot.yaw)*offset),spot.y+height,spot.z-Math.sin(spot.yaw)*offset);aim.set(x,ground+.7,z);
    const range=eye.distanceTo(aim);fov=clamp(2*Math.atan(5.2/range)*180/Math.PI,9,48);
    fov=state.fov=fresh?fov:(state.fov??fov)+(fov-(state.fov??fov))*(1-Math.exp(-dt*3));near=.5;
  }else{
    const far=mode==='far',follow=car.travelHeading??heading,target=heading+angleDiff(follow,heading)*.55;
    state.yaw+=angleDiff(target,state.yaw)*(1-Math.exp(-dt*(5.5+fast*4)));
    state.pull+=(clamp((car.accel||0)*.022,-.7,.45)-state.pull)*(1-Math.exp(-dt*3));
    const yaw=state.yaw+(lookBack?Math.PI:0),back=(far?8.6:6.1)+state.pull+fast*.5,height=far?3.6:2.35;
    const behind=race.track.hilly?atTrack(race.track,car.distance-back*Math.cos(yaw-(car.trackYaw??yaw))).y:0;state.lift=fresh?ground:state.lift+(ground-state.lift)*(1-Math.exp(-dt*12));
    eye.set(x+Math.sin(yaw)*back,Math.max(state.lift,behind,ground-.6)+height,z-Math.cos(yaw)*back);aim.set(x-Math.sin(yaw)*5,state.lift+(car.slope||0)*4+(far?.2:.3),z+Math.cos(yaw)*5);
    state.kick=(state.kick||0)+((car.boosting?9:0)-(state.kick||0))*(1-Math.exp(-dt*5));fov=(far?52:57)+fast*17+state.kick;roll=clamp((car.yawRate||0)*speed*.0006,-.03,.03);
  }
  camera.position.copy(eye);camera.position.x+=jx;camera.position.y+=jy;camera.up.set(0,1,0);camera.lookAt(aim.x+jy,aim.y+jx,aim.z);if(roll)camera.rotateZ(roll);
  if(Math.abs(camera.fov-fov)>.01||camera.near!==near){camera.fov=fov;camera.near=near;camera.updateProjectionMatrix();}
}
