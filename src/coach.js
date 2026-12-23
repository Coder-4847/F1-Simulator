// Teaches the controls during the first race, one short prompt at a time.
import {icon} from './icons.js';
const STEPS=[
  {keys:`Hold <kbd>W</kbd> or <kbd>${icon('up')}</kbd> to accelerate`,touch:'Hold <b>GAS</b> to accelerate',done:(r,c)=>c.speed>22},
  {keys:`Steer with <kbd>A</kbd> <kbd>D</kbd> or <kbd>${icon('left')}</kbd> <kbd>${icon('right')}</kbd>. Follow the arrows.`,touch:'Drag the left pad to steer. Follow the arrows.',done:(r,c,m)=>c.distance-m.from>150&&m.steered},
  {keys:'Red arrows: brake with <kbd>S</kbd>. Green: full speed.',touch:'Red arrows: hold <b>BRAKE</b>. Green: full speed.',done:(r,c,m)=>m.braked&&c.distance-m.from>60},
  {keys:'Hold <kbd>Shift</kbd> on a straight to use your boost',touch:'Hold <b>BOOST</b> on a straight for extra power',done:(r,c,m)=>m.boosted||c.distance-m.from>600},
  {keys:'Made a mistake? Press <kbd>F</kbd> to rewind time',touch:'Made a mistake? Tap <b>REWIND</b> to turn back time',done:(r,c,m)=>r.rewinds<3||c.distance-m.from>380}
];
export function createCoach(){return {step:0,from:0,wait:0};}
export function coachText(m,race,touch,dt,onDone){
  const c=race.cars[0];if(race.countdown>1.2||race.paused)return '';
  if(c.surface==='gravel'&&Math.abs(c.speed)<9&&race.elapsed>5)return touch?'Stuck? Tap <b>RESET</b> to get back on track':'Stuck? Press <kbd>R</kbd> to get back on track';
  if(m.step>=STEPS.length)return '';
  if(Math.abs(race.steer)>.3)m.steered=true;if(c.braking>.3)m.braked=true;if(c.boosting)m.boosted=true;
  const s=STEPS[m.step];m.wait+=dt;
  if(m.wait>1.2&&s.done(race,c,m)){Object.assign(m,{step:m.step+1,from:c.distance,wait:0,steered:false,braked:false,camera:false});if(m.step>=STEPS.length)onDone();return '';}
  return touch?s.touch:s.keys;
}
