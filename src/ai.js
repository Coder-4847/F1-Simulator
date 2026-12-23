import {angleDiff,atTrack,clamp,mod} from './core.js';
import {brakingLimit,steeringRate} from './handling.js';
import {linePoint,plannedSpeed} from './racing-line.js';
import {hash} from './puddles.js';

// pace: raw speed, attack/defend: racecraft, calm: resistance to mistakes, wet: rain skill.
export const DRIVERS=[
  {pace:0,attack:.5,defend:.5,calm:.8,wet:0},{pace:.2,attack:.55,defend:.6,calm:.9,wet:.1},
  {pace:.9,attack:.9,defend:.8,calm:.5,wet:-.3},{pace:.3,attack:.95,defend:.5,calm:.35,wet:.2},
  {pace:.8,attack:.6,defend:.7,calm:.95,wet:.4},{pace:.4,attack:.5,defend:.4,calm:.8,wet:.9},
  {pace:.1,attack:.7,defend:.9,calm:.6,wet:0},{pace:-.3,attack:.4,defend:.7,calm:.9,wet:.3},
  {pace:-.1,attack:.8,defend:.4,calm:.45,wet:-.2},{pace:-.5,attack:.6,defend:.6,calm:.7,wet:.5}
];
const LENGTH=5.6,CLEAR=2.55;
export function gapTo(track,from,to){return mod(to.distance-from.distance+track.length/2,track.length)-track.length/2;}

function plan(r,c,driver,skill){
  const {track}=r,limit=track.width/2-1.35,speed=Math.max(0,c.speed),here=linePoint(track,c.distance),ahead=linePoint(track,c.distance+8+speed*.5);
  const others=[];
  for(const o of r.cars){
    if(o===c||o.pitTime>0||(o.finished&&o.id<2&&!o.aiFinished))continue;
    const gap=gapTo(track,c,o);if(gap>-25&&gap<25+speed*1.8)others.push({o,gap,closing:c.speed-o.speed});
  }
  let pace=.82+skill*.15+driver.pace*.018+(r.weather.includes('rain')?driver.wet*.018:0),brakeUse=.62+skill*.2;
  if(r.weather.includes('rain')){pace*=.95;brakeUse*=.86;}
  // Repeatable errors: same race, same corner, same driver. Calm drivers and high skill make fewer.
  const zone=Math.floor(c.distance/160);
  if(zone!==c.aiZone){c.aiZone=zone;c.mistake=r.elapsed>8&&hash(c.id*97+zone*13)<(1-driver.calm)*(.09-skill*.055);}
  if(c.mistake){pace*=1.07;brakeUse*=1.3;}
  if(c.finished){pace*=.62;}
  let target=plannedSpeed(track,c,r.weather,c.distance+speed*.06,{pace,brakeUse});
  let lane=ahead.offset;

  const front=others.filter(v=>v.gap>1&&Math.abs(v.o.offset-c.offset)<CLEAR+.2&&v.gap<14+Math.max(0,v.closing)*2.6+speed*.12).sort((a,b)=>a.gap-b.gap)[0];
  if(front){
    if(!(c.passUntil>r.elapsed)||c.passing!==front.o.id){
      let best=null;
      for(const side of [-1,1]){
        const offset=front.o.offset+side*(CLEAR+.45);if(Math.abs(offset)>limit)continue;
        const busy=others.some(v=>v!==front&&v.gap>-9&&v.gap<front.gap+9&&Math.abs(v.o.offset-offset)<CLEAR);
        // Prefer the short way, then the inside of the next corner.
        const cost=Math.abs(offset-c.offset)-Math.sign(ahead.curvature)*side*1.4*driver.attack+(busy?9:0);
        if(cost<8&&(!best||cost<best.cost))best={offset,cost};
      }
      const willing=front.closing>.4||front.gap<9+driver.attack*10||front.o.speed<8;
      c.passing=front.o.id;c.passOffset=best&&willing?best.offset:null;c.passUntil=r.elapsed+(best?1.6:.4);
    }
    if(c.passOffset!==null)lane=c.passOffset;
    // Never plan to arrive faster than the gap allows, including behind a parked car.
    const overlap=Math.abs(front.o.offset-c.offset)<2.2;
    if(overlap){const room=Math.max(0,front.gap-LENGTH-1.2);target=Math.min(target,Math.sqrt(Math.max(0,front.o.speed)**2+1.3*brakingLimit(c,r.weather,front.o.speed)*room));}
  }else if(c.passUntil>r.elapsed&&c.passOffset!==null&&c.passOffset!==undefined)lane=c.passOffset;
  else{
    // One defensive move to the inside when a faster car is right behind before a corner.
    const chaser=others.find(v=>v.gap<-4&&v.gap>-15&&v.closing<-.4);
    const corner=linePoint(track,c.distance+30+speed*1.5).curvature;
    if(chaser&&driver.defend*(.4+skill)>.55&&Math.abs(here.curvature)<.003&&Math.abs(corner)>.006){lane=Math.sign(corner)*limit*.5;}
  }
  // Leave room for anyone alongside.
  for(const v of others)if(Math.abs(v.gap)<LENGTH+1.4){
    const side=Math.sign(c.offset-v.o.offset)||1,edge=v.o.offset+side*CLEAR;
    lane=side>0?Math.max(lane,edge):Math.min(lane,edge);
  }
  lane=clamp(lane,-limit,limit);
  target*=1-Math.min(.08,Math.abs(lane-ahead.offset)*Math.abs(ahead.curvature)*.9);
  const racing=front&&front.gap<26||others.some(v=>v.gap<0&&v.gap>-18);
  c.aiPlan={boost:skill>.25&&racing&&speed>32&&Math.abs(ahead.curvature)<.004&&c.boost>(c.boosting?.02:.5-driver.attack*.2)&&target>speed+4,target,lane:lane-ahead.offset,until:r.elapsed+.07+c.id*.002};
}
// Returns pedal and steering inputs for the same car model the player drives.
export function aiControl(r,c,dt){
  const driver=DRIVERS[c.id%DRIVERS.length],skill=r.config.difficulty/100,{track}=r;
  if(!c.aiPlan||r.elapsed>=c.aiPlan.until)plan(r,c,driver,skill);
  c.aiShift=(c.aiShift??c.offset-linePoint(track,c.distance).offset);
  c.aiShift+=clamp(c.aiPlan.lane-c.aiShift,-dt*(2.2+driver.attack*1.6),dt*(2.2+driver.attack*1.6));
  const speed=Math.max(0,c.speed),look=6.5+speed*.3,point=linePoint(track,c.distance+look);
  const limit=track.width/2-1.2,center=atTrack(track,c.distance+look),shift=clamp(point.offset+c.aiShift,-limit,limit);
  const x=center.x+Math.cos(center.yaw)*shift,z=center.z-Math.sin(center.yaw)*shift;
  const dx=x-c.world.x,dz=z-c.world.z,angle=angleDiff(Math.atan2(dx,dz),c.travelHeading??c.heading);
  const wanted=2*Math.sin(angle)/Math.max(3,Math.hypot(dx,dz))*speed*1.12;
  const steer=clamp(wanted/Math.max(.02,steeringRate(c,r.weather)),-1,1);
  const over=speed-c.aiPlan.target,cap=(.74+skill*.26)*(c.finished?.6:1);
  const throttle=over<-.6?cap:over<.4?cap*.45:0,brake=over>.8?clamp(over*.3,.12,1):0;
  const wet=r.weather.includes('rain');
  // Beached or spun cars rejoin instead of blocking the circuit for the rest of the race.
  c.stuck=speed<2.2&&r.elapsed>3?(c.stuck||0)+dt:0;
  return {steer:Math.abs(angle)>1.6?Math.sign(angle):steer,throttle:Math.abs(angle)>1.6?.4:wet?Math.min(throttle,.79-Math.abs(steer)*.25):throttle,brake,reverse:false,forward:true,boost:c.aiPlan.boost};
}
