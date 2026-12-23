import {standings} from './race.js';
// The race engineer: short, useful calls with enough silence between them.
export const createRadio=()=>({text:'',until:0,quiet:0,said:new Set()});
export function stepRadio(m,r,dt){
  m.quiet-=dt;if(m.text&&(m.until-=dt)<=0)m.text='';
  const c=r.cars[0],say=(key,text,{urgent=false,again=false}={})=>{if(!again&&m.said.has(key)||m.quiet>0&&!urgent)return false;m.said.add(key);m.text=text;m.until=3.6;m.quiet=9;m.fresh=true;return true;};
  if(r.countdown>0||r.finished||r.paused||r.rewinding)return;
  const lap=r.lap,laps=r.config.laps;
  if(r.pitRequested&&say('box'+lap,'Copy. Box this lap, box this lap.',{urgent:true}))return;
  if(c.pit){if(c.pit.phase==='exit'&&c.pit.result)say('out'+lap,c.pit.result==='perfect'?'Perfect stop! Great work, everyone.':c.pit.result==='good'?'Good stop. Push now.':'Slow stop. We can win it back.',{urgent:true});return;}
  if(c.wing>45&&say('wing','Your front wing is damaged. Press B to box for a new one.',{urgent:true}))return;
  if(r.mode!=='race')return void(r.elapsed>4&&say('hello',r.mode==='ghost'?'Clear track ahead. Chase the ghost.':'Take your time and learn the corners.'));
  const order=standings(r),place=order.indexOf(c)+1,ahead=order[place-2],behind=order[place],gap=o=>Math.abs(o.distance-c.distance)/Math.max(20,c.speed);
  if(lap===laps&&laps>1&&c.distance%r.track.length>40&&say('final','Final lap. Give it everything!',{urgent:true}))return;
  if(place===1&&r.elapsed>12&&say('lead'+lap,'You are leading the race. Keep it clean.'))return;
  if(c.wear>62&&say('tires','Tires are going off. Think about a stop.'))return;
  if(c.fuel<r.track.length*.0021*1.1&&lap<laps&&say('fuel','Fuel is low. We need to box.',{urgent:true}))return;
  if((c.boost||0)>.95&&ahead&&gap(ahead)<1.6&&c.speed>40&&say('boost'+lap,'Boost is full. Use it on the next straight.'))return;
  if(ahead&&gap(ahead)<1&&c.speed>30&&say('ahead'+ahead.id,`${ahead.name.split(' ')[1]} is right ahead. Get in the slipstream.`))return;
  if(behind&&!behind.retired&&gap(behind)<.6&&c.speed>30&&r.elapsed>10)say('behind'+behind.id,`${behind.name.split(' ')[1]} is all over you. Defend the inside.`);
}
