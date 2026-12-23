import test from 'node:test';
import assert from 'node:assert/strict';
import {TIRES,WEATHER,defaultState,makeTrack,angleDiff,tireGrip} from '../src/core.js';
import {createRace,stepRace} from '../src/race.js';
import {resolveCarContacts} from '../src/traffic.js';
import {resetWorld} from '../src/world.js';
import {linePoint,guideSpeed} from '../src/racing-line.js';
import {puddles,puddleAt} from '../src/puddles.js';

function session({weather='Clear',tire='medium',mode='test',preset=0,...race}={}){
  const s=defaultState();Object.assign(s.race,{weather,tire,pitLap:0,damage:false,fuel:60,...race});const p=s.tracks[preset];
  const r=createRace(s,{...makeTrack(p.points,p.width),id:p.id},mode);r.countdown=0;return r;
}
// A keyboard-only driver that follows the on-screen racing line.
function lap(options){
  const r=session(options),c=r.cars[0];let time;resetWorld(r.track,c);
  for(let i=0;i<14000&&!time;i++){
    const p=linePoint(r.track,c.distance+8+c.speed*.35),e=angleDiff(Math.atan2(p.x-c.world.x,p.z-c.world.z),c.heading),keys=new Set([c.speed>guideSpeed(r,c.distance)?'s':'w']);
    if(e>.015)keys.add('d');if(e<-.015)keys.add('a');stepRace(r,keys,1/60,v=>time=v.time);
  }return time;
}
test('no tire ever has more grip in the rain than in the dry',()=>{
  const best=w=>Math.max(...Object.keys(TIRES).map(t=>tireGrip(t,w)));
  assert.ok(best('Clear')>best('Light rain')&&best('Light rain')>best('Heavy rain'));
  for(const t of Object.keys(TIRES))assert.ok(tireGrip(t,'Clear')>tireGrip(t,'Light rain')&&tireGrip(t,'Light rain')>tireGrip(t,'Heavy rain'),t);
  assert.equal(Object.keys(TIRES).sort((a,b)=>tireGrip(b,'Light rain')-tireGrip(a,'Light rain'))[0],'intermediate');
});
for(const tire of Object.keys(TIRES))test(`full laps on ${tire} tires get slower as rain increases`,()=>{
  const [dry,light,heavy]=['Clear','Light rain','Heavy rain'].map(weather=>lap({weather,tire}));
  assert.ok(dry<light-1,`${dry} vs ${light}`);assert.ok(tire==='wet'?heavy>light:heavy>light+5,`${light} vs ${heavy}`);
});
test('standing water exists only in rain and cuts braking grip',()=>{
  const r=session({weather:'Heavy rain',tire:'wet'}),pool=puddles(r.track,'Heavy rain').find(p=>Math.abs(p.offset)>p.radius*1.3);
  assert.equal(puddles(r.track,'Clear').length,0);assert.ok(puddles(r.track,'Light rain').length<puddles(r.track,'Heavy rain').length);
  assert.equal(puddleAt(r.track,'Clear',pool.distance,pool.offset),0);assert.ok(puddleAt(r.track,'Heavy rain',pool.distance,pool.offset)>.9);
  const brake=offset=>{const q=session({weather:'Heavy rain',tire:'intermediate'}),c=q.cars[0];c.distance=pool.distance;c.offset=offset;resetWorld(q.track,c);c.speed=60;stepRace(q,new Set(['s']),1/120);return 60-c.speed;};
  assert.ok(brake(pool.offset)<brake(-pool.offset)*.9);
});
test('following closely gives a slipstream advantage',()=>{
  const run=gap=>{const r=session({mode:'race'}),[a,b]=r.cars;r.cars=[a,b];a.distance=100;b.distance=100+gap;for(const c of r.cars){c.offset=0;resetWorld(r.track,c);c.speed=70;c.aiPlan=null;}const h=a.heading;b.heading=b.travelHeading=h;b.world={x:a.world.x+Math.sin(h)*gap,z:a.world.z+Math.cos(h)*gap};stepRace(r,new Set(['w']),1/120);return a.speed;};
  assert.ok(run(12)>run(120));
});
test('hitting a parked car does not launch it',()=>{
  const r=session({mode:'race'}),[a,b]=r.cars;r.cars=[a,b];resetWorld(r.track,a);resetWorld(r.track,b);const h=a.heading;b.heading=b.travelHeading=h;
  b.world={x:a.world.x+Math.sin(h)*4.8,z:a.world.z+Math.cos(h)*4.8};a.speed=70;b.speed=0;resolveCarContacts(r,1/120,()=>{});
  assert.ok(b.speed>0&&b.speed<12,String(b.speed));assert.ok(a.speed<50);
});
test('scraping a wall redirects the car along it instead of stopping it dead',()=>{
  const r=session(),c=r.cars[0];c.distance=300;c.offset=r.track.width/2+6.4;resetWorld(r.track,c);c.speed=40;c.heading+=.25;c.travelHeading=c.heading;
  for(let i=0;i<30;i++)stepRace(r,new Set(),1/60);assert.ok(c.speed>15&&Number.isFinite(c.world.x));
});
for(const [weather,tire,preset,difficulty] of [['Clear','medium',0,70],['Heavy rain','wet',1,100],['Light rain','intermediate',2,20]])test(`AI field races cleanly: ${weather}, circuit ${preset}, difficulty ${difficulty}`,()=>{
  const r=session({mode:'race',weather,tire,preset,difficulty,damage:true,laps:2});r.cars[0].finished=true;r.cars[0].distance=-900;resetWorld(r.track,r.cars[0]);
  let off=0,samples=0,changes=0,last='';
  for(let i=0;i<60*330&&!r.cars.slice(1).every(c=>c.finished);i++){stepRace(r,new Set(),1/60);
    if(i%30===0){for(const c of r.cars.slice(1)){samples++;if(c.surface==='gravel')off++;}const order=[...r.cars.slice(1)].sort((a,b)=>b.distance-a.distance).map(c=>c.id).join();if(order!==last)changes++;last=order;}}
  assert.ok(r.cars.slice(1).every(c=>c.finished&&!c.retired));assert.ok(off/samples<.02,'off track '+off/samples);assert.ok(changes>4,'overtakes '+changes);
});
test('AI drives around a car parked on the racing line',()=>{
  const r=session({mode:'race',damage:true,laps:2}),p=r.cars[0];p.distance=600;p.offset=linePoint(r.track,600).offset;resetWorld(r.track,p);
  for(let i=0;i<60*45;i++)stepRace(r,new Set(),1/60);
  assert.ok(r.cars.slice(1).every(c=>c.distance>700&&!c.retired));assert.ok(p.damage<40,String(p.damage));
});
test('every forecast is known to the tire model',()=>{for(const w of WEATHER)for(const t of Object.keys(TIRES))assert.ok(tireGrip(t,w)>.3);});
