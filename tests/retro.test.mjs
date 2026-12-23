import test from 'node:test';
import assert from 'node:assert/strict';
import {linePoint} from '../src/racing-line.js';
import {mod,PRESETS,atTrack,buildTrack,defaultState} from '../src/core.js';
import {createRace,recover,requestPit,standings,stepRace} from '../src/race.js';
import {footprintClearance,resetWorld,surfaceAt} from '../src/world.js';
import {PIT,boxAt,boxOffset,fromLine,inPitLane,laneOffset,tapPit} from '../src/pit-lane.js';
import {TEMPLATES} from '../src/track-editor.js';
import {canRewind,startRewind} from '../src/rewind.js';
import {lapDelta,sectorTimes} from '../src/timing.js';
import {createRadio,stepRadio} from '../src/radio.js';
import {CAMERAS,pitView,validCamera} from '../src/cameras.js';
const start=(preset=0,mode='race',laps=5)=>{const s=defaultState();Object.assign(s.race,{laps,pitLap:0,damage:false});const r=createRace(s,buildTrack(PRESETS[preset]),mode);r.countdown=0;return r;};
const approach=(r,c,lap=1)=>{c.distance=r.track.length*lap-240;c.offset=0;resetWorld(r.track,c);c.speed=70;};
// Drives one complete stop and reports what happened; press(pit) says whether the gas is held.
function stop(r,press=()=>false){
  const p=r.cars[0],seen=[];r.cars=r.cars.slice(0,1);approach(r,p);requestPit(r,0);let last=null,jump=0,fast=0,time=0,box=0,close=Infinity,result='';
  for(let i=0;i<3000;i++){
    stepRace(r,new Set(p.pit?(press(p.pit)?['w']:[]):['w']),.02);if(!p.pit&&seen.length)break;
    if(p.pit){time+=.02;const at={x:p.world.x,z:p.world.z},s=fromLine(r.track,p.distance);if(seen.at(-1)!==p.pit.phase)seen.push(p.pit.phase);if(last)jump=Math.max(jump,Math.hypot(at.x-last.x,at.z-last.z));last=at;if(s>PIT.wallFrom&&s<PIT.wallTo){fast=Math.max(fast,p.speed);close=Math.min(close,footprintClearance(r.track,p));}if(p.pit.phase==='box')box+=.02;result=p.pit.result||result;}
  }
  return {seen,jump,fast,time,box,close,result,p};
}
test('a pit stop drives through the lane without teleporting, on every circuit',()=>{
  for(let i=0;i<PRESETS.length;i++){
    const r=start(i),{seen,jump,fast,close,p}=stop(r),name=PRESETS[i].id;
    assert.deepEqual(seen,['entry','box','exit'],name);assert.ok(jump<2,`${name} jumped ${jump} m in one step`);assert.ok(fast<=PIT.limit+.6,`${name} lane speed ${fast}`);
    assert.ok(close>-.2,`${name} clips a wall by ${close}`);assert.equal(p.wear<1,true);assert.ok(Math.abs(p.offset)<r.track.width/2,'rejoins on the road');assert.equal(r.lap,2,'the lap counts from the pit lane');
  }
});
test('the pit lane works on every template and at every road width',()=>{
  for(const t of TEMPLATES)for(const width of [10,20]){const s=defaultState();s.race.pitLap=0;const r=createRace(s,buildTrack({...t,width}),'race');r.countdown=0;const {seen,jump}=stop(r);assert.equal(seen.length,3,t.name);assert.ok(jump<2.5,`${t.name} ${jump}`);}
});
test('timing the stop well makes it shorter, and holding the gas on arrival does not count',()=>{
  const perfect=stop(start(),p=>p.ready&&Math.abs(p.marker-.5)<.05),slow=stop(start(),p=>p.ready&&p.marker<.1&&p.time>.4),none=stop(start()),held=stop(start(),()=>true);
  assert.equal(perfect.result,'perfect');assert.equal(slow.result,'slow');assert.equal(none.result,'');assert.equal(held.result,'');
  assert.ok(perfect.box<none.box&&none.box<slow.box,`${perfect.box} ${none.box} ${slow.box}`);
});
test('pit lane geometry: paved lane, separate boxes, wall between lane and circuit',()=>{
  const t=buildTrack(PRESETS[0]);assert.equal(surfaceAt(t,laneOffset(t),t.length-60),'asphalt');assert.equal(surfaceAt(t,laneOffset(t),t.length/2),'gravel');assert.equal(surfaceAt(t,-laneOffset(t),t.length-60),'gravel');
  assert.equal(inPitLane(t,0,0),false);for(let i=1;i<10;i++)assert.ok(boxAt(i)-boxAt(i-1)>6);assert.ok(Math.abs(boxOffset(t))-Math.abs(laneOffset(t))>2);
});
test('rival cars pit together without driving through each other',()=>{
  const r=start(0);r.cars[0].finished=true;r.cars.forEach((c,i)=>{c.distance=r.track.length-250-i*9;c.offset=0;c.wear=80;resetWorld(r.track,c);c.speed=60;});let worst=Infinity,served=new Set();
  for(let i=0;i<2500;i++){stepRace(r,new Set(),.02);const box=r.cars.filter(c=>c.pit?.phase==='box');box.forEach(c=>served.add(c.id));for(const a of box)for(const b of box)if(a!==b)worst=Math.min(worst,Math.hypot(a.world.x-b.world.x,a.world.z-b.world.z));}
  assert.ok(served.size>=6,`${served.size} cars served`);assert.ok(worst>5.5,`boxes ${worst} m apart`);assert.ok(r.cars.every(c=>!c.pit),'everyone leaves');
});
test("a quick tap between two steps still counts as a press",()=>{const r=start(),p=r.cars[0];r.cars.length=1;approach(r,p);requestPit(r,0);let result="";for(let i=0;i<1500;i++){if(p.pit?.phase==="box"&&!result&&p.pit.time>.4&&Math.abs(p.pit.marker-.5)<.05)tapPit(p);stepRace(r,new Set(),.02);result=p.pit?.result||result;}assert.equal(result,"perfect");});
test('reset is ignored in the pits',()=>{const r=start(),p=r.cars[0];r.cars.length=1;approach(r,p);requestPit(r,0);for(let i=0;i<60;i++)stepRace(r,new Set(),.02);assert.ok(p.pit);const d=p.distance;recover(r);assert.equal(p.distance,d);assert.ok(p.pit);});
test('rewind restores position, damage and order, costs one use and voids the lap record',()=>{
  const r=start(0,'race'),p=r.cars[0];r.config.damage=true;for(let i=0;i<300;i++)stepRace(r,new Set(['w']),.02);
  const before=p.distance,clock=r.elapsed;p.wing=70;for(let i=0;i<25;i++)stepRace(r,new Set(['s']),.02);assert.ok(canRewind(r));assert.ok(startRewind(r));assert.equal(r.rewinds,2);
  for(let i=0;i<400&&r.rewinding;i++)stepRace(r,new Set(['w']),.02);assert.equal(r.rewinding,null);assert.ok(p.distance<before);assert.ok(r.elapsed<clock);assert.equal(p.wing,0);assert.equal(r.invalidLap,true);assert.ok(r.samples.at(-1).t<=r.lapTime+.2);
  assert.equal(canRewind(r),false,'needs a few seconds of history again');for(let i=0;i<100;i++)stepRace(r,new Set(['w']),.02);assert.ok(p.distance>0&&Number.isFinite(p.speed)&&canRewind(r));
  r.rewinds=0;assert.equal(startRewind(r),false);r.rewinds=3;r.finished=true;assert.equal(startRewind(r),false);
});
test('boost adds speed, drains, and recharges',()=>{
  const run=boost=>{const r=start(1,'test'),p=r.cars[0];p.speed=62;p.boost=1;p.distance=60;resetWorld(r.track,p);for(let i=0;i<100;i++)stepRace(r,new Set(boost?['w','Shift']:['w']),.02);return p;};
  const on=run(true),off=run(false);assert.ok(on.speed>off.speed+3,`${on.speed} vs ${off.speed}`);assert.ok(on.boost<.65);const low=on.boost,r=start(1,'test'),p=r.cars[0];p.boost=low;p.speed=50;for(let i=0;i<100;i++)stepRace(r,new Set(['s']),.02);assert.ok(p.boost>low);
});
test('sector times and live delta come from lap samples',()=>{
  const lap=k=>Array.from({length:101},(_,i)=>({t:i*k,d:i*30}));const s=sectorTimes(lap(1),3000);assert.equal(s.length,3);assert.ok(Math.abs(s[0]+s[1]+s[2]-100)<.01);
  assert.equal(sectorTimes(lap(1).slice(0,50),3000).length,1);assert.equal(sectorTimes(undefined,3000).length,0);assert.ok(Math.abs(lapDelta(lap(1.1).slice(0,51),lap(1))-5)<.01);assert.equal(lapDelta(lap(1),undefined),null);
});
test('the race engineer speaks rarely and answers pit calls at once',()=>{
  const r=start(),m=createRadio();let lines=0;r.elapsed=20;for(let i=0;i<600;i++){r.elapsed+=.1;stepRadio(m,r,.1);if(m.fresh){m.fresh=false;lines++;}}assert.ok(lines<=7,`${lines} lines in a minute`);
  r.pitRequested=true;stepRadio(m,r,.1);assert.match(m.text,/box this lap/i);
});
test('old camera settings still work and the halo view is gone',()=>{assert.equal(validCamera('halo'),'chase');assert.equal(validCamera('tcam'),'tcam');assert.ok(!CAMERAS.some(c=>c[0]==='halo'));assert.equal(pitView({pit:null}),'');});
test('the title race drives itself',()=>{const s=defaultState(),r=createRace(s,buildTrack(PRESETS[3]),'race',null,true);const from=r.cars.map(c=>c.distance);for(let i=0;i<600;i++)stepRace(r,new Set(),.05);assert.ok(r.cars.every((c,i)=>c.distance>from[i]+600));assert.equal(r.finished,false);assert.equal(standings(r).length,10);});
test('a car exactly on the start line never breaks the lookup',()=>{
  for(const p of PRESETS){const t=buildTrack(p);for(const d of [-4.547473508864641e-13,-1e-300,-1e-9,0,t.length,-t.length,t.length*(1-Number.EPSILON),t.length*3-4e-13,-t.length*2-4e-13]){const m=mod(d,t.length);assert.ok(m>=0&&m<t.length,`${p.id} ${d}`);assert.ok(Number.isFinite(linePoint(t,d).y));assert.ok(Number.isFinite(atTrack(t,d).x));}}
  const r=start(0);r.cars[3].distance=-4.547473508864641e-13;stepRace(r,new Set(['w']),.02);assert.ok(Number.isFinite(r.cars[3].speed));
});
