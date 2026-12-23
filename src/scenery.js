import {atTrack,clamp} from './core.js';
import {RUNOFF,edgePoint} from './world.js';
import {hash} from './puddles.js';
import {linePoint} from './racing-line.js';
// Check the complete circuit, including the closing segment and other nearby bends.
export function sceneryClear(track,x,z,radius){
  const clearance=track.width/2+RUNOFF.wall+radius+1;
  return track.samples.every((p,i)=>{const q=track.samples[(i+1)%track.samples.length],dx=q.x-p.x,dz=q.z-p.z,t=clamp(((x-p.x)*dx+(z-p.z)*dz)/(dx*dx+dz*dz||1),0,1);return Math.hypot(x-p.x-dx*t,z-p.z-dz*t)>clearance;});
}
export const THEMES={
  verdant:{tree:['oak','oak','pine'],grass:'#ffffff',hill:'#4f7a45',peak:'#5d8450',height:120},
  coastal:{tree:['palm','palm','oak'],grass:'#f1e3ab',hill:'#a39a6a',peak:'#b9ad83',height:75},
  alpine:{tree:['pine','pine','pine'],grass:'#d6ecc8',hill:'#4c6650',peak:'#eef3f7',height:330}
};
export const themeOf=track=>THEMES[track.id]||THEMES.verdant;
const layouts=new WeakMap();
export function sceneryLayout(track){
  if(layouts.has(track))return layouts.get(track);
  const objects=[],solid=[],half=track.width/2,theme=themeOf(track);
  const add=(kind,p,index,side,offset,radius,extra={})=>{
    const [x,,z]=edgePoint(p,side*offset);
    if(solid.some(o=>Math.hypot(o.x-x,o.z-z)<o.radius+radius)||!sceneryClear(track,x,z,radius))return false;
    const object={kind,x,z,radius,index,side,yaw:p.yaw,seed:hash(index*3.7+offset+side),...extra};objects.push(object);
    if(radius>1.5&&kind!=='tree')solid.push(object);return true;
  };
  // Pit buildings and the main grandstands frame the start line, then stands at corners.
  for(let k=-2;k<=5;k++)add('pit',atTrack(track,k*17+8),k+2,-1,half+20.5,8.6);
  for(let k=-1;k<=3;k++)add('stand',atTrack(track,k*27),k+1,1,half+24,13.4,{main:true});
  track.samples.forEach((p,i)=>{
    const bend=linePoint(track,p.s).curvature;
    if(i%16===8&&Math.abs(bend)>.004)add('stand',p,i,bend>0?-1:1,half+25,13.4);
    if(i%48===12)add('stand',p,i,i%96===12?1:-1,half+25,13.4);
    if(i%64===32)add('tent',p,i,1,half+22,8);
    if(i%40===20)add('tower',p,i,-1,half+15,3);
  });
  track.samples.forEach((p,i)=>{
    for(const side of [-1,1]){
      if(i%2===0)for(let layer=0;layer<5;layer++){
        const h=hash(i*7.3+layer*31+side*5);if(h<.15)continue;
        const size=.75+hash(i+layer*9+side)*.65;
        add('tree',p,i,side,half+15+layer*15+h*12,2.6*size,{layer,size,tree:theme.tree[Math.floor(hash(i*1.9+layer)*3)]});
      }
      if(i%24===0)add('flag',p,i,side,half+11.5,1);
    }
  });
  layouts.set(track,objects);return objects;
}
