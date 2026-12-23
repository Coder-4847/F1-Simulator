import {angleDiff,atTrack,clamp} from './core.js';
import {aeroLoad,brakingLimit,handlingGrip,lateralLimit,steeringRate} from './handling.js';
import {SURFACES,surfaceAt,moveWithinBarriers} from './world.js';
import {puddleAt} from './puddles.js';

const DRAG=.00105,ROLLING=.35;
// 0..1 tow from the best car ahead in the same direction.
export function slipstream(r,c){
  if(c.speed<28)return 0;
  const fx=Math.sin(c.heading),fz=Math.cos(c.heading);let tow=0;
  for(const o of r.cars){
    if(o===c||!o.world||o.speed<20||o.pitTime>0)continue;
    const dx=o.world.x-c.world.x,dz=o.world.z-c.world.z,along=dx*fx+dz*fz,side=Math.abs(dx*fz-dz*fx);
    if(along>3&&along<45&&side<2.6)tow=Math.max(tow,(1-along/45)*(1-side/2.6));
  }
  return Math.min(1,tow*1.5);
}
// One car model for humans and AI. input: {steer -1..1, throttle, brake 0..1, reverse, forward}.
export function stepCar(r,c,input,dt,impact){
  const setup=c.setup,v=Math.abs(c.speed),weather=r.weather;
  c.surface=surfaceAt(r.track,c.offset,c.distance);const surface=SURFACES[c.surface];
  c.puddle=c.surface==='asphalt'||c.surface==='curb'?puddleAt(r.track,weather,c.distance,c.offset):0;
  // Aquaplaning grows with speed; treaded tires clear most of the water.
  const treaded=c.tire==='wet'?.35:c.tire==='intermediate'?.6:1;
  const water=c.puddle*clamp((v-12)/45,0,1)*treaded;
  const kerbLoss=c.surface==='curb'?clamp((setup.suspension-40)*.0012,0,.07):0;
  // Hills: gravity along the road, lighter over crests and heavier in dips.
  const road=r.track.hilly?atTrack(r.track,c.distance):null,climb=road?road.slope*Math.cos(c.heading-road.yaw):0,press=road?clamp(1+road.crest*v*v*.05,.9,1.07):1;
  const contact=press*surface.grip*(1-water*.55)*(1-kerbLoss),grip=contact*handlingGrip(c,weather);
  c.tow=slipstream(r,c);

  const top=setup.topSpeed/3.6*(1-c.engine*.005)*(1-c.damage*.0015);
  const mass=1+c.fuel*.0025,dragK=DRAG*(1+(setup.downforce-65)*.003)*(1-c.tow*.3);
  const reverseDrive=Boolean(input.reverse)&&c.speed<=0,direction=reverseDrive||c.speed<0?-1:1;
  const driving=c.fuel<=0?0:direction<0?Number(reverseDrive):input.throttle;
  const braking=direction<0?Number(input.forward&&input.throttle>0||input.brake>0&&!input.reverse):input.brake;
  // Loose ground limits cornering, but the wheels can still dig their way out.
  const traction=(surface.loose?Math.max(grip,.6):grip)*(9.5+aeroLoad(c)*.35*v*v);
  // Boost: extra power from a battery that braking and slipstreaming recharge.
  c.boosting=Boolean(input.boost)&&input.throttle>.3&&direction>0&&(c.boost??0)>(c.boosting?0:.06);
  c.boost=clamp((c.boost??.5)+(c.boosting?-dt/4.5:dt*(v>8?.022+c.tow*.09+input.brake*.13:0)),0,1);
  const power=(DRAG*top**3+ROLLING*top)/Math.max(v,9)*(c.boosting?1.34:1);
  const steering=Math.abs(input.steer);
  const engine=direction<0?5*(1-v/8):Math.min(traction*(1-steering*.3),power);
  const stopping=brakingLimit(c,weather,v,contact);
  const load=clamp(braking>0?braking*.95:driving*engine/Math.max(traction,.1)*.8,0,1);
  const lateral=lateralLimit(c,weather,v,contact)*Math.sqrt(1-.5*load*load);
  c.wheelspin=driving>.8&&direction>0&&power>traction*1.15?clamp((power/traction-1)*.5,0,1)*(v<45?1:0):0;
  c.lockup=braking>.95&&v>14&&(grip<.62||c.mistake)?clamp(1.2-grip,0,1):0;
  const slipLoss=Math.abs(Math.sin(angleDiff(c.heading,c.travelHeading)))*lateral*.55;
  const coast=driving<.05&&braking<.05?.6+v*.018:0;
  const longitudinal=(driving*engine-braking*stopping)/mass-ROLLING-dragK*v*v/mass-surface.drag*v-water*v*.09-slipLoss-coast;
  const gravity=v>.5||driving>.05?-direction*9.81*climb/Math.sqrt(1+climb*climb):0;
  const before=c.speed;
  c.speed=direction*Math.max(0,v+(longitudinal+gravity)*dt);
  if(direction<0)c.speed=Math.max(-8,c.speed);
  c.throttle=driving;c.braking=braking;

  // Yaw follows the front tires; the velocity vector then has to be dragged round by grip.
  const rate=Math.min(steeringRate(c,weather,contact),lateral/Math.max(v,.5));
  const response=(surface.loose===1?5:8.5*(.75+setup.suspension*.0045));
  c.yawRate=v<.05?0:(c.yawRate||0)+(input.steer*rate*Math.sign(c.speed)-(c.yawRate||0))*(1-Math.exp(-dt*response));
  // Power or loose ground lets the rear step out.
  const loose=Math.max(surface.loose,c.wheelspin*(weather.includes('rain')?.7:.3),water*.8);
  c.yawSlip=(c.yawSlip||0)*Math.exp(-dt*3)+input.steer*loose*(.35+.65*driving)*clamp((v-5)/20,0,1)*dt*2.2;
  c.heading+=(c.yawRate+c.yawSlip*Math.sign(c.speed))*dt;
  const slide=angleDiff(c.heading,c.travelHeading),bite=surface.loose===1?2.6:surface.loose?7:16;
  const turn=clamp(slide*(1-Math.exp(-dt*bite)),-lateral*1.1/Math.max(v,1)*dt,lateral*1.1/Math.max(v,1)*dt);
  c.travelHeading+=turn;
  // Beyond the slip peak the car understeers back toward its direction of travel instead of spinning.
  const excess=slide-clamp(slide,-.22,.22);if(excess)c.heading-=excess*(1-Math.exp(-dt*4.5));
  c.slip=angleDiff(c.heading,c.travelHeading);
  c.accel=(c.speed-before)/dt;c.latAccel=turn/dt*c.speed;

  const pushX=c.contactVX||0,pushZ=c.contactVZ||0,fade=Math.exp(-dt*5);
  const vx=Math.sin(c.travelHeading)*c.speed+pushX,vz=Math.cos(c.travelHeading)*c.speed+pushZ;
  c.contactVX=pushX*fade;c.contactVZ=pushZ*fade;
  const hit=moveWithinBarriers(r.track,c,vx*dt,vz*dt,c.heading);
  if(road){const at=atTrack(r.track,c.distance);c.y=at.y;c.slope=at.slope*Math.cos(c.heading-at.yaw);}
  if(hit.hit)scrapeWall(r,c,vx,vz,hit,impact);

  c.fuel=Math.max(0,c.fuel-Math.abs(c.speed)*dt*.0021*(.7+driving*.3));
  const overheating=weather.includes('rain')?1:c.tire==='wet'?2.2:c.tire==='intermediate'?1.8:1;
  const wear={soft:1.6,medium:1,hard:.65,intermediate:1.1,wet:1.2}[c.tire];
  c.wear=clamp(c.wear+Math.abs(c.speed)*dt*.003*wear*surface.wear*overheating*(1+Math.abs(c.slip)*2),0,100);
}
// Keep the speed that runs along the wall, lose the speed that ran into it.
function scrapeWall(r,c,vx,vz,{nx,nz},impact){
  const into=-(vx*nx+vz*nz);if(into<=0)return;
  const tx=vx+nx*into,tz=vz+nz*into,along=Math.hypot(tx,tz),forward=tx*Math.sin(c.heading)+tz*Math.cos(c.heading);
  c.wallHit=into;c.thud=Math.max(c.thud||0,into);c.speed=Math.sign(forward||1)*Math.min(along*(1-clamp(into*.012,0,.5)),Math.abs(c.speed));
  if(along>2){
    const dir=Math.atan2(tx*Math.sign(forward||1),tz*Math.sign(forward||1));
    c.travelHeading=dir;c.heading+=angleDiff(dir,c.heading)*.12;
  }
  c.contactVX=nx*Math.min(into*.18,4);c.contactVZ=nz*Math.min(into*.18,4);
  if(into>3&&c.collisionCooldown===0){impact(r,c,Math.max(3,into*.55),nx,nz);c.collisionCooldown=.6;}
}
