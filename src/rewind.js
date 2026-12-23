// Rewind: keeps the last few seconds of the race and plays them backwards on request.
const STEP=.1,KEEP=64,FIELDS=['elapsed','lapTime','lapStart','lastLap','best','sampleTimer','steer','pitRequested','invalidLap','offTrackTime'];
const copyCar=c=>({...c,world:c.world&&{...c.world},pitted:[...c.pitted],pit:c.pit&&{...c.pit}});
export const canRewind=r=>!r.splitScreen&&r.mode!=='ghost'&&r.rewinds>0&&!r.rewinding&&!r.finished&&!r.paused&&(r.history?.length||0)>8;
export function remember(r,dt){
  if(r.splitScreen||r.mode==='ghost'||r.demo||!(r.rewinds>0))return;
  r.historyTimer=(r.historyTimer||0)+dt;if(r.historyTimer<STEP)return;r.historyTimer=0;
  const snap={cars:r.cars.map(copyCar),samples:r.samples.length,order:[...r.finishOrder]};for(const k of FIELDS)snap[k]=r[k];
  (r.history||=[]).push(snap);if(r.history.length>KEEP)r.history.shift();
}
export function startRewind(r){if(!canRewind(r))return false;r.rewinds--;r.rewinding={at:r.history.length-1};return true;}
function restore(r,snap){
  r.cars.forEach((c,i)=>{const old=copyCar(snap.cars[i]);for(const k of Object.keys(c))if(!(k in old))delete c[k];Object.assign(c,old);});
  for(const k of FIELDS)r[k]=snap[k];r.samples.length=Math.min(r.samples.length,snap.samples);r.finishOrder=[...snap.order];
}
export function stepRewind(r,dt){
  r.rewinding.at-=dt/STEP*3.4;const i=Math.max(0,Math.floor(r.rewinding.at));restore(r,r.history[i]);
  if(r.rewinding.at<=0){r.rewinding=null;r.history=[];r.invalidLap=true;r.slowmo=1.1;}
}
