import {resolveCarContacts,aiPitNeed,aiServiceTire} from './traffic.js';
import {TEAMS,clamp,formatTime} from './core.js';
import {resetWorld} from './world.js';
import {stepCar} from './car-physics.js';
import {aiControl,gapTo} from './ai.js';
import {linePoint} from './racing-line.js';
import {crewTime,enterPit,pitWindow,stepPit} from './pit-lane.js';
import {remember,stepRewind} from './rewind.js';

// demo: every car is driven by the computer, for the title screen.
export function createRace(state,track,mode='race',round=null,demo=false){
  const config={...state.race,...(round?{laps:round.laps,weather:round.weather,tire:round.tire||state.race.tire,fuel:round.fuel??state.race.fuel}:{} )};
  config.difficulty=clamp(Number.isFinite(Number(config.difficulty))?Number(config.difficulty):70,0,100);
  const grid=mode==='race'?10:1;
  const cars=Array.from({length:grid},(_,id)=>{const team=TEAMS[Math.floor(id/2)];return {id,name:team.drivers[id%2],team:team.name,color:team.color,setup:{...state.car,...(id===0?{}:state.cars[id]||{})},livery:id===0?{...state.car}:{primary:team.color,secondary:team.secondary,accent:'#edf1db',number:id+8,pattern:'Split',...(state.cars[id]||{})},distance:-id*7,offset:id%2?2.4:-2.4,heading:null,speed:0,tire:config.tire,wear:0,fuel:config.fuel,damage:0,wing:0,rearWing:0,engine:0,suspension:0,pitTime:0,pit:null,boost:.5,pitted:[],finished:false,finishTime:0,collisionCooldown:0};});
  cars[0].offset=0;cars[0].distance=0;
  const race={track,cars,mode,config,weather:config.weather,setup:{...state.car},elapsed:0,lapTime:0,lap:1,lastLap:0,best:Infinity,lapStart:0,samples:[{t:0,d:0,o:0,x:track.samples[0].x,z:track.samples[0].z,h:track.samples[0].yaw}],sampleTimer:0,ghost:state.records[track.id]?.ghost||null,paused:false,finished:false,countdown:3,steer:0,message:'',messageUntil:0,pitRequested:false,pitTire:config.pitTire,pitFuel:config.fuel,pitPlan:mode==='race'?(round?structuredClone(round.pits||[]):[{lap:config.pitLap,tire:config.pitTire}]).filter(s=>s.lap>=2):[],finishOrder:[],newRecord:false,offTrackTime:0,rewinds:3,demo};
  if(demo){race.countdown=0;race.pitPlan=[];config.laps=999;cars.forEach((c,i)=>{c.speed=38;c.distance=race.track.length*.2-i*17;});}
  race.splitScreen=mode==='race'&&['side','stacked'].includes(config.splitScreen)?config.splitScreen:null;
  if(race.splitScreen){
    cars[0].name='Player 1';cars[1].name='Player 2';
    race.player2={lap:1,lapStart:0,lapTime:0,lastLap:0,best:Infinity,samples:[],sampleTimer:0,steer:0,offTrackTime:0,penalty:0,pitRequested:false,pitTire:config.pitTire,pitFuel:config.fuel,message:'',messageUntil:0};
  }
  return race;
}
export function playerState(r,id=0){return id===0?r:r.player2;}
export function playerKeys(keys,id=0,split=false){
  if(!split)return keys;
  const mappings=id===0?{w:'w',s:'s',a:'a',d:'d',e:'e',' ':' '}:{ArrowUp:'w',ArrowDown:'s',ArrowLeft:'a',ArrowRight:'d',Enter:' ','.':'e'};
  return new Set(Object.entries(mappings).filter(([key])=>keys.has(key)).map(([,value])=>value));
}
export function requestPit(r,id=0){
  const driver=playerState(r,id),car=r.cars[id];
  if(!driver||r.paused||r.finished||car.finished||car.retired)return;
  driver.pitRequested=true;playerMessage(r,id,'Pit stop at the end of this lap');
}
function playerMessage(r,id,text,seconds=3){const driver=playerState(r,id);if(driver){driver.message=text;driver.messageUntil=r.elapsed+seconds;}}

export function message(r,text,seconds=3){r.message=text;r.messageUntil=r.elapsed+seconds;}
export function stepRace(r,keys,dt,onLap=()=>{}){
  if(r.rewinding){if(!r.paused)stepRewind(r,Math.min(dt,.05));return;}
  if(dt>1/120){const count=Math.ceil(Math.min(dt,.05)*120);for(let i=0;i<count;i++)stepRace(r,keys,Math.min(dt,.05)/count,onLap);return;}
  if(r.paused||r.finished)return;
  dt=clamp(dt,0,.05);
  if(r.countdown>0){r.countdown-=dt;return;}
  r.elapsed+=dt;remember(r,dt);

  for(const c of r.cars){
    if(c.retired)continue;
    const driver=r.demo?null:c.id===0?r:r.splitScreen&&c.id===1?r.player2:null;
    // AI cars take a slow-down lap after the flag instead of stopping dead on the line.
    if(c.finished&&(driver||!c.aiFinished))continue;
    c.collisionCooldown=Math.max(0,c.collisionCooldown-dt);
    const input=driver?playerKeys(keys,c.id,Boolean(r.splitScreen)):new Set();
    const pad=driver?keys.analog?.[c.id]:null;
    if(driver){const steerInput=pad&&Math.abs(pad.steer)>.02?pad.steer:(input.has('ArrowRight')||input.has('d')?1:0)-(input.has('ArrowLeft')||input.has('a')?1:0);driver.steer+=(steerInput-driver.steer)*(1-Math.exp(-dt*(steerInput?(pad&&Math.abs(pad.steer)>.02?13:6.5):11)));if(Math.abs(driver.steer)<1e-4&&!steerInput)driver.steer=0;}
    const setup=c.setup;
    const lap=Math.max(1,Math.floor(c.distance/r.track.length)+1),next=lap+1;
    if(!driver&&!c.finished&&r.mode==='race')c.aiPitRequested ||= aiPitNeed(r,c);
    const plan=r.pitPlan.find(s=>s.lap===next&&!c.pitted.includes(s.lap));
    if(!c.finished&&c.speed>=0&&c.lastPitLap!==next&&c.distance>0&&(r.mode!=='race'||next<=r.config.laps)&&pitWindow(r.track,c.distance)&&(plan||(driver&&driver.pitRequested)||c.aiPitRequested)&&!c.pitTime){
      const adaptive=!driver&&Boolean(c.aiPitRequested);
      if(!c.world)resetWorld(r.track,c);enterPit(r,c,next,{length:driver?3.3:crewTime(r,c)});c.nextTire=driver&&driver.pitRequested?driver.pitTire:adaptive?aiServiceTire(r,c):plan?.tire||r.config.pitTire;
      c.aiPitRequested='';
      if(driver){driver.pitRequested=false;playerMessage(r,c.id,'Into the pits',2.5);}
    }
    if(c.pit){
      const press=Boolean(driver)&&(input.has('w')||input.has('ArrowUp')||input.has(' ')||(pad?.throttle||0)>.4);
      stepPit(r,c,dt,press,()=>{c.tire=c.nextTire;c.wear=0;c.damage*=.3;c.wing=0;c.rearWing=0;c.suspension*=driver?.5:.15;c.engine*=driver?.7:.25;c.fuel=driver?driver.pitFuel:clamp(Math.max(r.config.fuel,Math.min(r.track.length*r.config.laps-c.distance,r.track.length*3)*.0021+2),5,100);if(driver)playerMessage(r,c.id,'Go, go, go!',1.5);});continue;}
    if(!c.world)resetWorld(r.track,c);
    c.travelHeading??=c.heading;
    let control;
    if(driver){
      const hard=input.has('ArrowDown')||input.has('s')||input.has(' '),brake=hard?1:pad?.brake||0,gas=input.has('ArrowUp')||input.has('w')?1:Math.max(pad?.throttle||0,r.autoGas&&!brake?1:0),throttle=gas>.05;
      control={boost:input.has('Shift')||input.has('e')||Boolean(pad?.boost),steer:driver.steer,throttle:brake?0:gas,brake,forward:throttle,reverse:(input.has('s')||input.has('ArrowDown')||(pad?.brake||0)>.5)&&!throttle&&!input.has(' ')};
    }else{
      control=aiControl(r,c,dt);
      if(c.stuck>2.5)rejoin(r,c);
    }
    c.steerInput=control.steer;
    stepCar(r,c,control,dt,impact);
    if(c.fuel<=0&&driver){playerMessage(r,c.id,'Out of fuel. Press '+(c.id===0?'R':'Backspace'),1);}
    if(!driver&&!c.finished&&r.mode==='race'&&c.distance>=r.track.length*r.config.laps){c.finished=true;c.aiFinished=true;c.finishTime=r.elapsed;r.finishOrder.push(c.id);}
  }
  if(r.mode==='race')resolveCarContacts(r,dt,impact);
  if(r.demo)return;
  for(const id of r.splitScreen?[0,1]:[0]){
    const p=r.cars[id],driver=playerState(r,id),clock=r.elapsed+(driver.penalty||0);
    if(p.finished||p.retired)continue;
    driver.lapTime=clock-driver.lapStart;
  driver.sampleTimer+=dt;if(driver.sampleTimer>=.12){driver.samples.push({t:driver.lapTime,d:p.distance-(driver.lap-1)*r.track.length,o:p.offset,x:p.world?.x,z:p.world?.z,h:p.heading});driver.sampleTimer=0;}
  if(p.distance>=driver.lap*r.track.length){
    const lapTime=clock-driver.lapStart;driver.lastLap=lapTime;driver.samples.push({t:lapTime,d:r.track.length,o:p.offset,x:p.world?.x,z:p.world?.z,h:p.heading});
    const record={time:lapTime,weather:r.weather,tire:p.tire,date:new Date().toISOString(),ghost:{time:lapTime,samples:driver.samples}};
    r.history=[];if(!driver.invalidLap){driver.best=Math.min(driver.best,lapTime);onLap(record,id);}driver.invalidLap=false;driver.lap++;driver.lapStart=clock;driver.lapTime=0;driver.samples=[{t:0,d:0,o:p.offset,x:p.world?.x,z:p.world?.z,h:p.heading}];playerMessage(r,id,'Lap '+(driver.lap-1)+': '+formatTime(lapTime));
    if(r.mode==='race'&&driver.lap>r.config.laps){p.finished=true;p.finishTime=clock;r.finishOrder.push(id);if(!r.splitScreen)r.finished=true;}
  }
  }
  for(const c of r.cars)if(c.damage>=100){c.retired=true;c.speed=0;}
  if(r.cars[0].retired){r.dnf=true;if(!r.splitScreen)r.finished=true;}
  if(r.splitScreen)r.finished=[r.cars[0],r.cars[1]].every(c=>c.finished||c.retired);
}

function rejoin(r,c){
  c.stuck=0;const d=c.distance+4;
  if(r.cars.some(o=>o!==c&&Math.abs(gapTo(r.track,c,o)-4)<9&&!o.pitTime))return;
  c.distance=d;c.offset=linePoint(r.track,d).offset;c.speed=0;c.aiShift=0;c.aiPlan=null;resetWorld(r.track,c);
}
export function impact(r,c,strength,nx=0,nz=0){
  if(!r.config.damage)return;
  const facing=Math.sin(c.heading||0)*nx+Math.cos(c.heading||0)*nz;
  const part=facing<-.45?'wing':facing>.45?'rearWing':'suspension';
  c.damage=clamp(c.damage+strength*.55,0,100);
  c[part]=clamp((c[part]||0)+strength*1.5,0,100);
  if(part==='rearWing')c.engine=clamp(c.engine+strength*.8,0,100);
  if(strength>20)c.suspension=clamp(c.suspension+strength*.3,0,100);
  if(c.id===0||(r.splitScreen&&c.id===1))playerMessage(r,c.id,({wing:'Front wing',rearWing:'Rear wing and engine',suspension:'Suspension'}[part])+' damaged');
}
export function standings(r){return [...r.cars].sort((a,b)=>Boolean(a.retired||(r.dnf&&a.id===0))-Boolean(b.retired||(r.dnf&&b.id===0))||(a.finished&&b.finished?a.finishTime-b.finishTime:a.finished?-1:b.finished?1:b.distance-a.distance));}
export function recover(r,id=0){
  const p=r.cars[id],driver=playerState(r,id);if(!driver||p.finished||p.retired||r.finished||r.paused||p.pit||r.rewinding)return;
  p.offset=0;resetWorld(r.track,p);driver.invalidLap=true;p.speed=0;p.contactVX=0;p.contactVZ=0;p.yawSlip=0;driver.steer=0;p.pitTime=0;driver.pitRequested=false;
  const lap=Math.max(1,Math.floor(p.distance/r.track.length)+1);
  if(r.pitPlan.some(stop=>stop.lap===lap)&&!p.pitted.includes(lap))p.pitted.push(lap);
  p.tire=driver.pitTire;p.wear=0;p.wing=0;p.rearWing=0;p.damage*=.3;p.suspension*=.5;p.engine*=.7;p.fuel=driver.pitFuel;
  if(r.splitScreen)driver.penalty=(driver.penalty||0)+5;else r.elapsed+=5;
  driver.lapTime=r.elapsed+(driver.penalty||0)-driver.lapStart;playerMessage(r,id,'Back on track, +5 seconds',3);
}
