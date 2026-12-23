import {PRESETS,TIRES} from './core.js';
import {hash} from './puddles.js';
// Experience, unlockable liveries and one shared challenge per UTC day.
export const PATTERNS=[['Split',1],['Stripes',1],['Chevron',1],['Solid',1],['Checker',2],['Waves',4],['Camo',5],['Hex',7],['Bolt',9]];
export const FINISHES=[['Gloss',1],['Matte',3],['Metallic',6],['Chrome',11]];
export const UNLOCKS=[...PATTERNS.map(([name,level])=>({name:name+' livery',level})),...FINISHES.map(([name,level])=>({name:name+' paint',level}))].filter(u=>u.level>1).sort((a,b)=>a.level-b.level);
const need=level=>100+(level-1)*60;
export function levelOf(xp){let level=1,left=Math.max(0,xp);while(left>=need(level)){left-=need(level);level++;}return {level,into:left,need:need(level)};}
const PLACE=[100,82,70,60,50,42,35,28,22,18];
export function raceReward({mode,place,laps,difficulty,record,dnf,challenge}){
  if(dnf)return 8;const base=mode==='race'?PLACE[place-1]*(.6+difficulty/125)*Math.min(2.2,.6+laps*.2):Math.min(60,laps*12);
  return Math.round(base+(record?40:0)+(challenge?150:0));
}
export function grant(profile,xp){const before=levelOf(profile.xp).level;profile.xp+=xp;const after=levelOf(profile.xp).level;return UNLOCKS.filter(u=>u.level>before&&u.level<=after);}
export const dayKey=(date=new Date())=>date.toISOString().slice(0,10);
export function dailyChallenge(day=dayKey()){
  const n=[...day].reduce((s,c)=>s*31%99991+c.charCodeAt(0),7),pick=(list,k)=>list[Math.floor(hash(n+k*17.3)*list.length)];
  const weather=pick(['Clear','Clear','Overcast','Light rain','Heavy rain'],1),tire=weather==='Heavy rain'?'wet':weather==='Light rain'?'intermediate':pick(['soft','medium','hard'],2),track=pick(PRESETS,3),place=pick([1,2,3],4),difficulty=place===1?40:place===2?55:65;
  return {day,track:track.id,trackName:track.name,weather,tire,laps:pick([2,3],5),place,difficulty,fuel:30,pits:[],goal:place===1?'Win the race':`Finish in the top ${place}`,color:TIRES[tire].color};
}
export function completeDaily(profile,day=dayKey()){
  if(profile.daily.last===day)return false;const y=new Date(day+'T00:00:00Z');y.setUTCDate(y.getUTCDate()-1);
  profile.daily.streak=profile.daily.last===dayKey(y)?profile.daily.streak+1:1;profile.daily.last=day;return true;
}
