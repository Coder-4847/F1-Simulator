import {mod} from './core.js';
import {linePoint} from './racing-line.js';
// Standing water, shared by the physics and the renderer so what you see is what you hit.
const cache=new WeakMap();
export const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
export function puddles(track,weather){
  if(!weather.includes('rain'))return [];
  if(!cache.has(track)){
    const list=[],edge=track.width/2;
    for(let d=45,i=0;d<track.length-30;d+=34+hash(i)*42,i++){
      const line=linePoint(track,d).offset,side=line>0?-1:1,radius=1.1+hash(i+40)*1.5;
      // Water collects away from the racing line, with an occasional trap across it.
      const offset=hash(i+80)<.16?line:side*(edge-radius*.8-hash(i+120)*edge*.45);
      list.push({distance:d,offset,radius,length:radius*(1.6+hash(i+160)*1.6),light:i%2===0});
    }
    cache.set(track,list);
  }
  const all=cache.get(track);return weather==='Heavy rain'?all:all.filter(p=>p.light);
}
// 0 on a clear road, up to 1 at the center of standing water.
export function puddleAt(track,weather,distance,offset){
  if(!weather.includes('rain'))return 0;
  const d=mod(distance,track.length);let depth=0;
  for(const p of puddles(track,weather)){
    if(Math.abs(p.distance-d)>p.length)continue;
    const q=((p.distance-d)/p.length)**2+((p.offset-offset)/p.radius)**2;
    if(q<1)depth=Math.max(depth,1-q*q);
  }
  return depth;
}
