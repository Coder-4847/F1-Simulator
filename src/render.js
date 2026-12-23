import {renderScene,renderPortrait} from './scene.js';
import {atTrack} from './core.js';

export function fitCanvas(canvas) {
  const dpr=Math.min(window.devicePixelRatio||1,2), w=canvas.clientWidth,h=canvas.clientHeight;
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
  const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);return {ctx,w,h};
}
export {carMesh} from './car-model.js';
export function drawGarage(canvas,car,rotation=-.65){
  try{renderPortrait(canvas,car,rotation);}catch(error){console.warn('3D preview unavailable',error);canvas.replaceWith(Object.assign(document.createElement('p'),{className:'hint',textContent:'3D preview needs WebGL 2. Turn on hardware acceleration in your browser settings.'}));}
}
// Z points up the page so left and right match the view from the car.
export function drawMap(canvas, track, options={}) {
  const {ctx,w,h}=fitCanvas(canvas);ctx.clearRect(0,0,w,h);const a=track.samples;
  const minX=Math.min(...a.map(p=>p.x)),maxX=Math.max(...a.map(p=>p.x)),minZ=Math.min(...a.map(p=>p.z)),maxZ=Math.max(...a.map(p=>p.z));const sc=Math.min((w-35)/(maxX-minX),(h-30)/(maxZ-minZ));
  const proj=p=>({x:(p.x-(minX+maxX)/2)*sc+w/2,y:h/2-(p.z-(minZ+maxZ)/2)*sc});
  ctx.lineJoin='round';ctx.lineCap='round';
  for(const [width,color] of [[8,'#50603b'],[4,options.color||'#c6d6a4']]){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();a.forEach((p,i)=>{const v=proj(p);i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y);});ctx.closePath();ctx.stroke();}
  const s=proj(a[0]);ctx.fillStyle='#d8ff36';ctx.fillRect(s.x-4,s.y-4,8,8);
  for(const c of options.cars||[]){const p=proj(atTrack(track,c.distance,c.offset));ctx.beginPath();ctx.arc(p.x,p.y,c.id===0?4:2.5,0,7);ctx.fillStyle=c.id===0?'#d8ff36':c.color||'#fff';ctx.fill();}
}
export function drawRace(canvas,race,dt=1/60){renderScene(canvas,race,dt);}
