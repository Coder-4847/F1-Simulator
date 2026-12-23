import test from 'node:test';
import assert from 'node:assert/strict';
import {PRESETS,defaultState,makeTrack,buildTrack,atTrack} from '../src/core.js';
import {validateTrack,trackProblem,shareCode,readCode,cleanTrack,TEMPLATES} from '../src/track-editor.js';
import {createRace,stepRace} from '../src/race.js';
import {resetWorld} from '../src/world.js';
import {levelOf,grant,raceReward,dailyChallenge,completeDaily,dayKey,UNLOCKS} from '../src/progress.js';
import {platform,initPlatform,showAd,gameplay,loadingDone} from '../src/platform.js';
import {createCoach,coachText} from '../src/coach.js';
const alpine=PRESETS.find(p=>p.id==='alpine')||PRESETS[2];
const solo=(points,width=13)=>{const r=createRace(defaultState(),{...makeTrack(points,width),id:'x'},'test');r.countdown=0;r.pitPlan=[];return r;};

test('hills are smooth around the lap and height one node changes only the vertical shape',()=>{
  const t=makeTrack(alpine.points,13);assert.ok(t.hilly);
  t.samples.forEach((p,i)=>{const q=t.samples[(i+1)%t.samples.length];assert.ok(Math.abs(q.slope-p.slope)<.05);assert.ok(Number.isFinite(p.y)&&p.y>=-2);});
  const flat=makeTrack(alpine.points.map(p=>p.slice(0,2)),13);assert.ok(Math.abs(flat.length-t.length)/t.length<.01);assert.ok(flat.samples.every(p=>p.y===0));
});
test('climbing costs speed and descending adds it',()=>{
  const run=up=>{const r=solo(alpine.points),p=r.cars[0],s=[...r.track.samples].sort((a,b)=>up?b.slope-a.slope:a.slope-b.slope)[0];p.distance=s.s;p.offset=0;resetWorld(r.track,p);p.speed=40;for(let i=0;i<20;i++)stepRace(r,new Set(),.02);return p.speed;};
  assert.ok(run(true)<run(false)-.05);
});
test('curve handles bend the road without moving the node',()=>{
  const points=structuredClone(PRESETS[1].points).map(p=>p.slice(0,2)),before=makeTrack(points,13);points[2]=[points[2][0],points[2][1],0,.12,.02];const after=makeTrack(points,13);
  assert.notEqual(before.length.toFixed(1),after.length.toFixed(1));const near=Math.min(...after.samples.map(p=>Math.hypot(p.x-(points[2][0]-.5)*1250,p.z-(points[2][1]-.5)*1250)));assert.ok(near<12);
});
test('validator accepts extended points, rejects damaged ones and reports where a problem is',()=>{
  for(const t of [...PRESETS,...TEMPLATES])assert.equal(validateTrack(t.points,t.width),'',t.name);
  for(const bad of [[.1,.7,-4],[.1,.7,99],[.1,.7,0,.1],[.1,.7,0,9,9],[.1,.7,0,null,null,7],[.1,.7,'5']])assert.ok(validateTrack([bad,...alpine.points.slice(1)],13),JSON.stringify(bad));
  const steep=structuredClone(TEMPLATES[0].points);steep[3]=[...steep[3].slice(0,2),40];assert.match(validateTrack(steep,14),/steep/);
  const crossing=trackProblem([[.1,.1],[.9,.9],[.1,.9],[.9,.1]],13);assert.ok(crossing.at.length===2&&crossing.at.every(p=>Number.isFinite(p.x)));
});
test('share codes keep the whole circuit and reject damaged or hostile input',()=>{
  const track={...structuredClone(alpine),name:'Ünïcode <b>Pass</b>',props:[['stand',.05,.05]],scenery:'none'},copy=readCode(' look: '+shareCode(track));
  assert.equal(copy.name,track.name);assert.equal(copy.scenery,'none');assert.deepEqual(copy.props,track.props);assert.ok(Math.abs(makeTrack(copy.points,copy.width).length-makeTrack(track.points,track.width).length)<1);
  for(const code of ['','APEX-','APEX-!!!!',shareCode(track).slice(0,40),'APEX-'+btoa('[1,"x",13,"",0,[[0,0],[1,1]],[]]'),'APEX-'+btoa('null'),'APEX-'+btoa('{"a":1}')])assert.throws(()=>readCode(code),Error);
  const cleaned=cleanTrack({points:[],theme:'constructor',props:[['constructor',.5,.5],['tree',NaN,0],['tree',.5,.5,'x']]});assert.equal(cleaned.theme,undefined);assert.deepEqual(cleaned.props,[['tree',.5,.5]]);
});
test('experience unlocks each reward exactly once',()=>{
  const p={xp:0},won=[];for(let i=0;i<200;i++)won.push(...grant(p,40));assert.equal(won.length,UNLOCKS.length);assert.equal(new Set(won.map(u=>u.name)).size,UNLOCKS.length);
  assert.deepEqual(levelOf(0),{level:1,into:0,need:100});const r=o=>raceReward({mode:'race',place:1,laps:3,difficulty:50,...o});assert.ok(r({})>r({place:5}));assert.ok(r({})>r({dnf:true}));assert.ok(r({challenge:true})>r({}));
});
test('daily challenge is the same for everyone, always valid, and pays once a day',()=>{
  for(let i=0;i<400;i++){const day=dayKey(new Date(Date.UTC(2026,0,1+i))),d=dailyChallenge(day);assert.deepEqual(d,dailyChallenge(day));assert.ok(PRESETS.some(p=>p.id===d.track));assert.ok(d.place>=1&&d.place<=3&&[2,3].includes(d.laps));if(d.weather==='Heavy rain')assert.equal(d.tire,'wet');}
  const p={daily:{last:'',streak:0}};assert.equal(completeDaily(p,'2026-12-31'),true);assert.equal(completeDaily(p,'2026-12-31'),false);completeDaily(p,'2027-01-01');assert.equal(p.daily.streak,2);completeDaily(p,'2027-01-05');assert.equal(p.daily.streak,1);
});
test('analog input is proportional and never outranks the keyboard brake',()=>{
  const drive=(a,held=[])=>{const r=solo(PRESETS[0].points),keys=new Set(held);keys.analog=[a,null];for(let i=0;i<60;i++)stepRace(r,keys,.02);return r.cars[0].speed;};
  const half=drive({steer:0,throttle:.5,brake:0}),full=drive({steer:0,throttle:1,brake:0});assert.ok(half>1&&full>half+1);assert.ok(drive({steer:0,throttle:1,brake:0},['s'])<=0.5);
});
test('platform calls are safe without the SDK, and ads always hand control back',async()=>{
  await initPlatform();loadingDone();gameplay(true);gameplay(false);assert.equal(await showAd(),false);
  const calls=[];let mode='finish';globalThis.window={CrazyGames:{SDK:{init:async()=>{},environment:'local',game:{loadingStart(){},loadingStop(){},gameplayStart:()=>calls.push('start'),gameplayStop:()=>calls.push('stop'),settings:{muteAudio:true},addSettingsChangeListener(){}},ad:{requestAd(t,h){if(mode==='throw')throw Error('x');if(mode==='error')return h.adError({code:'unfilled'});h.adStarted();assert.ok(platform.adPlaying);h.adFinished();}}}}};
  await initPlatform();assert.ok(platform.sdk&&platform.muted);gameplay(true);gameplay(true);gameplay(false);assert.deepEqual(calls,['start','stop']);
  assert.equal(await showAd('rewarded'),true);mode='error';assert.equal(await showAd(),false);mode='throw';assert.equal(await showAd(),false);assert.equal(platform.adPlaying,false);platform.sdk=null;delete globalThis.window;
});
test('coach teaches throttle first and finishes',()=>{
  const m=createCoach(),r=solo(PRESETS[0].points),c=r.cars[0];let done=0;assert.match(coachText(m,r,false,.1,()=>done++),/accelerate/);
  for(let i=0;i<400&&!done;i++){c.speed=60;c.distance+=30;c.braking=1;r.steer=1;coachText(m,r,true,.5,()=>done++);}assert.equal(done,1);assert.equal(coachText(m,r,true,.5,()=>done++),'');
});
test('placed scenery and landscape reach the circuit',()=>{const t=buildTrack({...PRESETS[1],theme:'alpine',props:[['tree',.02,.02]]});assert.equal(t.theme,'alpine');assert.equal(t.props.length,1);assert.ok(Number.isFinite(atTrack(t,100).y));});
