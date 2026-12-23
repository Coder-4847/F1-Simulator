import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultState,makeTrack,atTrack,angleDiff} from '../src/core.js';
import {createRace,stepRace} from '../src/race.js';

function fixture(mode='race'){const s=defaultState(),track={...makeTrack(s.tracks[0].points,13),id:'verdant'};const r=createRace(s,track,mode);r.countdown=0;return r;}
function splitFixture(){const s=defaultState();s.race.splitScreen='side';s.race.damage=false;s.race.pitLap=0;const r=createRace(s,makeTrack(s.tracks[0].points));r.countdown=0;return r;}
test('AI completes all presets in dry and wet conditions with finite positions',()=>{
  for(const preset of defaultState().tracks)for(const weather of ['Clear','Heavy rain']){
    const s=defaultState();s.race.weather=weather;s.race.tire=weather==='Clear'?'medium':'wet';s.race.laps=1;s.race.damage=false;
    const r=createRace(s,makeTrack(preset.points,preset.width));r.countdown=0;r.cars[0].finished=true;
    for(let i=0;i<15000&&!r.cars.slice(1).every(c=>c.finished);i++)stepRace(r,new Set(),.04);
    assert.ok(r.cars.slice(1).every(c=>c.finished&&Number.isFinite(c.distance)),preset.id+' '+weather);
  }
});
test('a complete two-lap grand prix remains finite and records both laps',()=>{const r=fixture();r.config.laps=2;r.config.damage=false;let laps=0;for(let i=0;i<60000&&!r.finished;i++){const p=r.cars[0],road=atTrack(r.track,p.distance+10),target=road.yaw-Math.atan(p.offset*.12),keys=new Set(),error=angleDiff(target,p.heading??target);if(p.speed>35)keys.add('s');else keys.add('w');if(error>.012)keys.add('d');if(error<-.012)keys.add('a');stepRace(r,keys,.02,()=>laps++);}assert.equal(r.finished,true);assert.equal(laps,2);assert.equal(r.cars[0].finished,true);assert.ok(r.cars.every(c=>Number.isFinite(c.distance)&&Number.isFinite(c.speed)));assert.ok(r.cars.slice(1).every(c=>c.distance>r.track.length));});
test('difficulty endpoints change AI pace and zero is preserved',()=>{
  const races=[0,100].map(difficulty=>{const s=defaultState();s.race.difficulty=difficulty;const r=createRace(s,makeTrack(s.tracks[0].points));r.countdown=0;r.config.damage=false;r.cars[0].finished=true;return r;});
  for(const r of races)for(let i=0;i<1500;i++)stepRace(r,new Set(),.02);
  assert.equal(races[0].config.difficulty,0);assert.ok(races[1].cars[1].distance>races[0].cars[1].distance*1.15);
});
test('both split players complete a lap with independent timing and input',()=>{
  const r=splitFixture();r.config.laps=1;
  for(let i=0;i<20000&&!r.finished;i++){
    const keys=new Set();
    for(const id of [0,1]){const p=r.cars[id],road=atTrack(r.track,p.distance+10),error=angleDiff(road.yaw-Math.atan(p.offset*.12),p.heading??road.yaw);keys.add(id===0?(p.speed>35?'s':'w'):(p.speed>35?'ArrowDown':'ArrowUp'));if(error>.012)keys.add(id===0?'d':'ArrowRight');if(error<-.012)keys.add(id===0?'a':'ArrowLeft');}
    stepRace(r,keys,.02);
  }
  assert.equal(r.finished,true);assert.ok(r.cars.slice(0,2).every(c=>c.finished));assert.ok(Number.isFinite(r.best)&&Number.isFinite(r.player2.best));assert.equal(new Set(r.finishOrder).size,r.finishOrder.length);
});
test('AI completes a long race with unplanned tire service',()=>{
  const r=fixture();r.config.laps=10;r.config.damage=false;r.config.fuel=100;r.pitPlan=[];r.cars=r.cars.slice(0,2);r.cars[0].finished=true;r.cars[1].fuel=100;
  for(let i=0;i<35000&&!r.cars[1].finished;i++)stepRace(r,new Set(),.04);
  const c=r.cars[1];assert.equal(c.finished,true);assert.ok(c.pitted.length>0);assert.equal(new Set(c.pitted).size,c.pitted.length);assert.ok(c.fuel>0);
});
