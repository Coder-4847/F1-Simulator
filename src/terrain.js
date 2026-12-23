import {clamp} from './core.js';
// Ground height around a hilly circuit, blended from the nearest road and fading to flat in the distance.
const SIZE=1240,CELLS=176,grids=new WeakMap();
export const TERRAIN={size:SIZE,cells:CELLS};
export function terrainGrid(track){
  if(!track.hilly)return null;if(grids.has(track))return grids.get(track);
  const n=CELLS+1,h=new Float32Array(n*n),step=SIZE*2/CELLS,s=track.samples.filter((_,i)=>i%2===0);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=-SIZE+i*step,z=-SIZE+j*step;let sum=0,total=0,near=Infinity;
    for(const p of s){const d=(p.x-x)**2+(p.z-z)**2,w=1/((d+60)*(d+60));sum+=w*p.y;total+=w;if(d<near)near=d;}
    const d=Math.sqrt(near),edge=Math.max(Math.abs(x),Math.abs(z)),fade=clamp((SIZE-60-edge)/260,0,1);
    h[j*n+i]=sum/total*clamp(1.25-d/420,0,1)*fade*fade*(3-2*fade);
  }
  const grid={h,n,step};grids.set(track,grid);return grid;
}
export function terrainHeight(track,x,z){
  const g=terrainGrid(track);if(!g)return 0;
  const u=clamp((x+SIZE)/g.step,0,g.n-1.001),v=clamp((z+SIZE)/g.step,0,g.n-1.001),i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*g.n+i;
  return (g.h[k]*(1-a)+g.h[k+1]*a)*(1-b)+(g.h[k+g.n]*(1-a)+g.h[k+g.n+1]*a)*b;
}
