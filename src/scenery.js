import {atTrack,clamp} from './core.js';
import {RUNOFF,edgePoint} from './world.js';
import {hash} from './puddles.js';
import {linePoint} from './racing-line.js';
import {terrainHeight} from './terrain.js';
import {boxAt} from './pit-lane.js';
// Check the complete circuit, including the closing segment and other nearby bends.
export function sceneryClear(track,x,z,radius){
  const clearance=track.width/2+RUNOFF.wall+radius+1;
  return track.samples.every((p,i)=>{const q=track.samples[(i+1)%track.samples.length],dx=q.x-p.x,dz=q.z-p.z,t=clamp(((x-p.x)*dx+(z-p.z)*dz)/(dx*dx+dz*dz||1),0,1);return Math.hypot(x-p.x-dx*t,z-p.z-dz*t)>clearance;});
}
export const THEMES={
  verdant:{tree:['oak','oak','autumn','pine'],grass:'#ffffff',hill:'#3f9a5a',peak:'#7cc86a',height:110},
  coastal:{tree:['palm','palm','palm','oak'],grass:'#ffe9a0',hill:'#7a4d8e',peak:'#e27a78',height:80,sea:'#2f8fc4'},
  alpine:{tree:['pine','snowpine','pine'],grass:'#d8f4e0',hill:'#3f6d8c',peak:'#ffffff',height:330},
  neon:{tree:['palm','palm','palm'],grass:'#6a5fa8',hill:'#2a1650',peak:'#3d1f6e',height:60,city:true}
};
export const themeOf=track=>THEMES[track.theme]||THEMES[track.id]||THEMES.verdant;
export const PROPS={stand:{label:'Grandstand',radius:13.4},tree:{label:'Tree',radius:2.6},tent:{label:'Tent',radius:8},tower:{label:'Marshal tower',radius:3},flag:{label:'Flag',radius:1}};
const layouts=new WeakMap();
export function sceneryLayout(track){
  if(layouts.has(track))return layouts.get(track);
  const objects=[],solid=[],half=track.width/2,theme=themeOf(track);
  const place=(kind,x,z,p,index,side,radius,extra)=>{
    if(solid.some(o=>Math.hypot(o.x-x,o.z-z)<o.radius+radius)||!sceneryClear(track,x,z,radius))return false;
    const object={kind,x,z,radius,index,side,y:terrainHeight(track,x,z),yaw:p.yaw,seed:hash(index*3.7+x*.31+side),...extra};objects.push(object);
    if(radius>1.5&&kind!=='tree')solid.push(object);return true;
  };
  const add=(kind,p,index,side,offset,radius,extra={})=>{const [x,,z]=edgePoint(p,side*offset);return place(kind,x,z,p,index,side,radius,extra);};
  // Objects placed in the track builder come first, so automatic scenery makes room for them.
  for(const [kind,u,v] of track.props||[]){
    const x=(u-.5)*1250,z=(v-.5)*1250,index=track.samples.reduce((m,p,i)=>Math.hypot(p.x-x,p.z-z)<Math.hypot(track.samples[m].x-x,track.samples[m].z-z)?i:m,0),p=track.samples[index],side=(x-p.x)*Math.cos(p.yaw)-(z-p.z)*Math.sin(p.yaw)>0?1:-1;
    if(PROPS[kind])place(kind,x,z,p,index,side,PROPS[kind].radius,{placed:true,...(kind==='tree'?{size:1+hash(x)*.4,layer:0,tree:theme.tree[Math.floor(hash(x*1.9+z)*3)]}:{})});
  }
  // Pit buildings and the main grandstands frame the start line, then stands at corners.
  // One garage block per team, lined up with its two pit boxes, then the race offices.
  for(let k=0;k<6;k++)add('pit',atTrack(track,boxAt(k*2+.5)),k,-1,half+20.5,9.9);
  for(let k=-1;k<=3;k++)add('stand',atTrack(track,k*27),k+1,1,half+24,13.4,{main:true});
  if(track.scenery!=='none')track.samples.forEach((p,i)=>{
    const bend=linePoint(track,p.s).curvature;
    if(i%16===8&&Math.abs(bend)>.004)add('stand',p,i,bend>0?-1:1,half+25,13.4);
    if(i%48===12)add('stand',p,i,i%96===12?1:-1,half+25,13.4);
    if(i%64===32)add('tent',p,i,1,half+22,8);
    if(i%40===20)add('tower',p,i,-1,half+15,3);
  });
  if(track.scenery!=='none')track.samples.forEach((p,i)=>{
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
