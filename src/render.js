import {renderScene,renderPortrait} from './scene.js';
import {atTrack} from './core.js';

export function fitCanvas(canvas) {
  const dpr=Math.min(window.devicePixelRatio||1,2), w=canvas.clientWidth,h=canvas.clientHeight;
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
  const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);return {ctx,w,h};
}
// Draws one flat color as hard blocks: the shape is drawn small, its soft edges are cut, then it is enlarged.
let layer=null;
export function pixelLayer(ctx,w,h,cell,draw){
  layer||=document.createElement('canvas');const W=layer.width=Math.max(1,Math.ceil(w/cell)),H=layer.height=Math.max(1,Math.ceil(h/cell)),c=layer.getContext('2d',{willReadFrequently:true});
  c.setTransform(1/cell,0,0,1/cell,0,0);draw(c);const image=c.getImageData(0,0,W,H),d=image.data;for(let i=3;i<d.length;i+=4)d[i]=d[i]>110?255:0;c.putImageData(image,0,0);
  ctx.imageSmoothingEnabled=false;ctx.drawImage(layer,0,0,W*cell,H*cell);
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
  const small=Math.min(w,h)<170,cell=small?2:4;
  for(const [width,color] of small?[[8,'#0f0d22'],[4,options.color||'#ffffff']]:[[20,'#0f0d22'],[12,options.color||'#ffffff']])pixelLayer(ctx,w,h,cell,c=>{c.strokeStyle=color;c.lineWidth=width;c.beginPath();a.forEach((p,i)=>{const v=proj(p);i?c.lineTo(v.x,v.y):c.moveTo(v.x,v.y);});c.closePath();c.stroke();});
  const s=proj(a[0]);ctx.fillStyle='#e8322f';const k0=small?8:20;ctx.fillRect(Math.round((s.x-k0/2)/cell)*cell,Math.round((s.y-k0/2)/cell)*cell,k0,k0);
  for(const c of options.cars||[]){const p=proj(atTrack(track,c.distance,c.offset));const k=c.id===0?9:6,x=Math.round(p.x-k/2),y=Math.round(p.y-k/2);ctx.fillStyle='#0f0d22';ctx.fillRect(x-1.5,y-1.5,k+3,k+3);ctx.fillStyle=c.id===0?'#ffc72e':c.color||'#fff';ctx.fillRect(x,y,k,k);}
}
export function drawRace(canvas,race,dt=1/60){renderScene(canvas,race,dt);}
