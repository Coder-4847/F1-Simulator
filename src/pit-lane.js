import {atTrack,clamp,mod} from './core.js';
import {hash} from './puddles.js';
// The pit lane runs along the left of the start straight. Positions are meters from the start line.
export const PIT={trigger:-235,window:42,from:-185,wallFrom:-84,wallTo:78,to:130,firstBox:-62,spacing:10,limit:22.3,side:-1};
export const boxAt=id=>PIT.firstBox+id*PIT.spacing;
export const laneOffset=track=>PIT.side*(track.width/2+3.55);
export const boxOffset=track=>PIT.side*(track.width/2+6.1);
// Signed distance from the nearest start line.
export const fromLine=(track,distance)=>mod(distance+track.length/2,track.length)-track.length/2;
export function inPitLane(track,distance,offset){
  const s=fromLine(track,distance),out=offset*PIT.side-track.width/2;return s>=PIT.from&&s<=PIT.to&&out>1.6;
}
const smooth=k=>{k=clamp(k,0,1);return k*k*(3-2*k);};
const mix=(a,b,k)=>a+(b-a)*k;
export function pitWindow(track,distance){const s=fromLine(track,distance);return s>=PIT.trigger&&s<=PIT.trigger+PIT.window;}
export function enterPit(r,c,lap,service){
  c.pit={phase:'entry',line:(lap-1)*r.track.length,start:c.distance,offset:c.offset,time:0,service,marker:0,result:'',ready:false,length:service.length};
  c.pitTime=20;c.lastPitLap=lap;c.pitted.push(lap);c.contactVX=c.contactVZ=c.yawSlip=c.slip=0;
}
// The whole visit is driven automatically; the only input is the timing press in the box.
export function stepPit(r,c,dt,press,finishService){
  const p=c.pit,track=r.track,box=p.line+boxAt(c.id),lane=laneOffset(track),before=c.speed;
  const path=d=>{
    if(p.phase==='exit'){const s=d-p.line;return s>PIT.wallTo+3?mix(lane,-(track.width/2-2.2),smooth((s-PIT.wallTo-3)/(PIT.to-PIT.wallTo-5))):mix(boxOffset(track),lane,smooth((d-box)/7.5));}
    return d>box-9.5?mix(lane,boxOffset(track),smooth((d-box+9.5)/9)):mix(p.offset,lane,smooth((d-p.start)/72));
  };
  if(p.phase==='box'){
    p.time+=dt;c.speed=0;p.marker=1-Math.abs(2*mod(p.time*.62,1)-1);
    // The driver must let go of the pedal first, so arriving on full throttle does not count as a press.
    if(!press||p.tap)p.ready=true;const pressed=press||p.tap;p.tap=false;
    if(pressed&&!p.ready);else if(pressed&&!p.result&&p.time>.3){const miss=Math.abs(p.marker-.5);p.result=miss<.1?'perfect':miss<.22?'good':'slow';p.length=p.time+{perfect:.55,good:1.3,slow:2.7}[p.result];}
    if(p.time>=p.length){finishService();p.phase='exit';}
  }else{
    const s=c.distance-p.line,entry=p.phase==='entry';
    let target=entry?Math.sqrt(PIT.limit**2+2*36*Math.max(0,PIT.wallFrom-s)):s>PIT.wallTo?90:PIT.limit;
    if(entry)target=Math.min(target,Math.sqrt(2*12*Math.max(0,box-c.distance))+.4);
    for(const o of r.cars)if(o!==c&&o.pit){const gap=o.distance-c.distance;if(gap>0&&gap<11&&Math.abs(o.offset-c.offset)<1.7)target=Math.min(target,Math.max(0,(gap-6)*3));}
    c.speed=c.speed>target?Math.max(target,c.speed-44*dt):Math.min(target,c.speed+13*dt);
    c.distance+=c.speed*dt;
    if(entry&&box-c.distance<.12){c.distance=box;c.speed=0;p.phase='box';p.time=0;}
    c.offset=path(c.distance);
  }
  const at=atTrack(track,c.distance,c.offset),turn=Math.atan(path(c.distance+.5)-path(c.distance-.5));
  c.world={x:at.x,z:at.z};c.y=at.y||0;c.slope=at.slope||0;c.heading=c.travelHeading=at.yaw+(p.phase==='box'?0:turn);c.steerInput=clamp(turn*3,-1,1);
  c.accel=(c.speed-before)/dt;c.latAccel=0;c.yawRate=0;c.throttle=c.accel>0?.6:0;c.braking=c.accel<-2?.6:0;c.surface='asphalt';c.lockup=c.wheelspin=c.puddle=0;c.steering=0;
  const left=p.phase==='box'?p.length-p.time:p.phase==='entry'?p.length:0;
  c.pitTime=Math.max(.05,left+Math.max(0,p.line+PIT.to-c.distance)/26);
  if(p.phase==='exit'&&c.distance>=p.line+PIT.to-1){c.pit=null;c.pitTime=0;c.aiPlan=null;c.aiShift=undefined;}
}
// A fresh key press or tap, kept until the next step so a quick one is never missed.
export function tapPit(c){if(c?.pit?.phase==='box'&&!c.pit.result)c.pit.tap=true;}
export const crewTime=(r,c)=>2.35+hash(c.id*3.1+c.pitted.length)*.9+Math.max(c.suspension,c.engine)*.03;
