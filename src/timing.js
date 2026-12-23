// Live timing from recorded samples ({t: lap time, d: distance}), so it stays right after a rewind.
function timeAt(samples,d){
  if(!samples?.length||samples.at(-1).d<d)return;let lo=0,hi=samples.length-1;while(lo<hi){const mid=(lo+hi)>>1;if(samples[mid].d<d)lo=mid+1;else hi=mid;}
  const b=samples[lo],a=samples[Math.max(0,lo-1)],k=b.d>a.d?(d-a.d)/(b.d-a.d):0;return a.t+(b.t-a.t)*Math.min(1,Math.max(0,k));
}
// Finished sectors only, as [first, second, third].
export function sectorTimes(samples,length){
  const out=[];let last=0;for(let i=1;i<=3;i++){const t=timeAt(samples,length*i/3-.01);if(t===undefined)break;out.push(t-last);last=t;}return out;
}
// Seconds behind (+) or ahead (-) of the best lap at the same place, or null.
export function lapDelta(samples,best){
  const now=samples?.at(-1);if(!now||now.d<30)return null;const t=timeAt(best,now.d);return t===undefined?null:now.t-t;
}
