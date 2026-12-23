import {clamp} from './core.js';
// Keyboard state is a Set of keys. Touch and gamepads add analog values per player in keys.analog.
export const keys=new Set();keys.analog=[null,null];
export const touch={steer:0,gas:0,brake:0,boost:false,used:false};
export const isTouch=()=>touch.used||Boolean(globalThis.matchMedia?.('(pointer:coarse)').matches);
export function clearInput(){keys.clear();touch.steer=touch.gas=touch.brake=0;touch.boost=false;keys.analog=[null,null];}
const dead=v=>Math.abs(v)<.1?0:Math.sign(v)*((Math.abs(v)-.1)/.9)**1.4;
const held=new Map();
export function pollGamepads(split,onButton){
  const pads=[...(globalThis.navigator?.getGamepads?.()||[])].filter(p=>p?.connected&&p.axes.length>1);
  keys.analog[0]=touch.used?{steer:touch.steer,throttle:touch.gas,brake:touch.brake,boost:touch.boost}:null;keys.analog[1]=null;
  pads.slice(0,2).forEach((p,i)=>{
    const player=split&&pads.length===1?1:i;if(player===1&&!split)return;
    const b=n=>p.buttons[n]?.value||0,pressed=n=>Boolean(p.buttons[n]?.pressed),steer=pressed(14)?-1:pressed(15)?1:dead(p.axes[0]||0);
    const a={steer,throttle:Math.max(b(7),b(0)),brake:Math.max(b(6),b(2)),look:pressed(4),boost:pressed(5)},old=keys.analog[player];
    keys.analog[player]=old?{steer:Math.abs(old.steer)>Math.abs(a.steer)?old.steer:a.steer,throttle:Math.max(old.throttle,a.throttle),brake:Math.max(old.brake,a.brake),look:a.look,boost:a.boost||old.boost}:a;
    for(const [n,name] of [[3,'camera'],[1,'pit'],[12,'rewind'],[8,'recover'],[9,'pause']]){const id=p.index+':'+n,now=pressed(n);if(now&&!held.get(id))onButton(name,player);held.set(id,now);}
  });
  return pads.length;
}
// The left half of the screen steers by dragging; pedals sit under the right thumb.
export function bindTouch(root){
  const pad=root.querySelector('#touch-steer'),knob=root.querySelector('#touch-knob');if(!pad)return;let start=null;
  const move=e=>{if(start===null)return;touch.steer=clamp((e.clientX-start)/62,-1,1);knob.style.transform=`translateX(${touch.steer*52}px)`;};
  pad.onpointerdown=e=>{e.preventDefault();touch.used=true;start=e.clientX;pad.setPointerCapture(e.pointerId);const r=pad.getBoundingClientRect();if(Math.abs(start-r.left-r.width/2)<r.width*.32)start=r.left+r.width/2;move(e);};
  pad.onpointermove=move;pad.onpointerup=pad.onpointercancel=()=>{start=null;touch.steer=0;knob.style.transform='';};
  for(const [id,key] of [['#touch-gas','gas'],['#touch-brake','brake'],['#touch-boost','boost']]){const b=root.querySelector(id);b.onpointerdown=e=>{e.preventDefault();touch.used=true;touch[key]=1;b.classList.add('held');b.setPointerCapture(e.pointerId);};b.onpointerup=b.onpointercancel=()=>{touch[key]=0;b.classList.remove('held');};}
}
