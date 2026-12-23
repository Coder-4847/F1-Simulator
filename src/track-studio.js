import {makeTrack,buildTrack,defaultState,clamp,PRESETS,KERBS} from './core.js';
import {trackProblem,insertionIndex,TEMPLATES,LIMITS,shareCode,readCode} from './track-editor.js';
import {PROPS,THEMES,themeOf,sceneryClear} from './scenery.js';
import {fitCanvas,drawRace,pixelLayer} from './render.js';
import {createRace} from './race.js';
import {esc,select,range,field} from './ui.js';

const TOOLS=[['move','Move'],['add','Add node'],['remove','Remove'],['prop','Scenery']];
const COLORS={stand:'#71a7ff',tree:'#58b368',tent:'#f3efe0',tower:'#ff9b4a',flag:'#e16bff'};
export const studio={editor:null,mode:'move',selected:-1,prop:'stand',history:[],view:{zoom:1,x:.5,y:.5},problem:null,preview:false};
const blank=()=>({id:'custom-'+Date.now(),name:'Untitled Circuit',location:'CUSTOM BUILT',theme:'verdant',scenery:'auto',props:[],points:PRESETS[2].points.map(p=>p.slice(0,2)),width:13});
export function editTrack(track){studio.editor={props:[],scenery:'auto',...structuredClone(track)};studio.history=[];studio.selected=-1;studio.view={zoom:1,x:.5,y:.5};studio.preview=false;check();}
export const newTrack=()=>editTrack(blank());
const snapshot=()=>JSON.stringify([studio.editor.points,studio.editor.props]);
function remember(){studio.history.push(snapshot());if(studio.history.length>60)studio.history.shift();}
export function undo(){if(!studio.history.length)return false;[studio.editor.points,studio.editor.props]=JSON.parse(studio.history.pop());studio.selected=-1;check();return true;}
function check(){const e=studio.editor;studio.problem=trackProblem(e.points,e.width);return studio.problem;}
let timer;const checkSoon=done=>{clearTimeout(timer);timer=setTimeout(()=>{check();done();},90);};

export function studioMarkup(tracks){
  const e=studio.editor;
  return `<div class="studio"><section class="panel studio-map"><div class="toolbar">${TOOLS.map(([id,label])=>`<button class="small ${studio.mode===id?'selected':''}" data-editor-mode="${id}">${label}</button>`).join('')}<i class="gap"></i><button class="small" data-studio="zoom-out" aria-label="Zoom out">−</button><button class="small" data-studio="zoom-in" aria-label="Zoom in">+</button><button class="small" data-studio="fit">Fit</button><button class="small" data-action="undo-track">Undo</button><button class="small ${studio.preview?'selected':''}" data-studio="preview">3D view</button></div>
    ${studio.mode==='prop'?`<div class="toolbar props">${Object.entries(PROPS).map(([k,v])=>`<button class="small ${studio.prop===k?'selected':''}" data-prop-kind="${k}"><i class="swatch" style="--team:${COLORS[k]}"></i>${v.label}</button>`).join('')}</div>`:''}
    <div class="studio-stage"><canvas id="editor" class="editor-canvas" aria-label="Track map. Drag nodes to reshape the circuit."></canvas>${studio.preview?'<canvas id="track-preview" class="track-preview" aria-label="3D flight over your circuit"></canvas>':''}<div class="studio-status" id="studio-status" role="status"></div></div>
    <p class="hint">${{move:'Drag a node to move it, or its blue handles to shape the curve. Drag empty ground to pan, scroll or pinch to zoom.',add:'Click the map to add a node to the nearest part of the road.',remove:'Click a node or a scenery object to remove it.',prop:'Click beside the road to place the object. Drag it to move it.'}[studio.mode]}</p></section>
  <div class="stack studio-side"><section class="panel" id="node-panel"></section>
    <section class="panel"><h2>Circuit</h2>${field('Name','track-name',e.name,'text','maxlength="48"')}${range('Road width','width',e.width,10,20,' m','editor')}<div class="inline-fields">${select('Landscape','track-theme',Object.keys(THEMES).map(k=>({value:k,label:{verdant:'Green hills',coastal:'Coast',alpine:'Mountains',neon:'Neon city'}[k]})),Object.keys(THEMES).find(k=>THEMES[k]===themeOf(e)))}${select('Automatic scenery','track-scenery',[{value:'auto',label:'On'},{value:'none',label:'Only mine'}],e.scenery||'auto')}</div><div class="toolbar"><button class="primary" data-action="test-track">Save and drive</button><button data-action="save-track">Save</button></div></section>
    <section class="panel"><h2>Start from</h2><div class="template-list">${TEMPLATES.map((t,i)=>`<button class="template" data-template="${i}"><canvas data-template-map="${i}"></canvas>${t.name}</button>`).join('')}</div></section>
    <section class="panel"><h2>Share</h2><p class="hint">Send your circuit as a code, or paste one from a friend.</p><div class="share-row"><input type="text" id="share-code" placeholder="APEX-…" aria-label="Circuit code" autocomplete="off"><button class="small" data-studio="load-code">Load</button></div><button class="small" data-studio="copy-code">Copy my circuit code</button></section>
    <section class="panel"><h2>Your circuits <span class="badge">${tracks.length}</span></h2><div class="circuit-list">${tracks.map(t=>`<div class="circuit-row"><div><strong>${esc(t.name)}</strong><small>${(makeTrack(t.points,t.width).length/1000).toFixed(2)} km</small></div><button class="small ${e.id===t.id?'selected':''}" data-edit-track="${esc(t.id)}">Edit</button>${PRESETS.some(p=>p.id===t.id)?'':`<button class="small danger" data-delete-track="${esc(t.id)}" aria-label="Delete ${esc(t.name)}">×</button>`}</div>`).join('')}</div></section></div></div>`;
}
// Map scale is uniform, so corners look the way they drive.
function projection(w,h){const {zoom,x,y}=studio.view,s=Math.min(w,h)*.98*zoom;return {s,to:(u,v)=>[w/2+(u-x)*s,h/2-(v-y)*s],from:(px,py)=>[(px-w/2)/s+x,-(py-h/2)/s+y]};}
const handles=i=>{const p=studio.editor.points,n=p.length,q=p[i],a=p[(i+n-1)%n],b=p[(i+1)%n],t=q[3]!=null?[q[3],q[4]]:[(b[0]-a[0])/2,(b[1]-a[1])/2];return t.map(v=>v/3);};
export function drawStudio(){
  const canvas=document.querySelector('#editor');if(!canvas)return;const {ctx,w,h}=fitCanvas(canvas),e=studio.editor,m=projection(w,h);canvas.dataset.view=JSON.stringify([m.s,...m.to(0,0)]);
  ctx.fillStyle='#14122a';ctx.fillRect(0,0,w,h);const [x0,y1]=m.to(0,0),[x1,y0]=m.to(1,1);ctx.fillStyle='#1f4d3a';ctx.fillRect(x0,y0,x1-x0,y1-y0);
  ctx.strokeStyle='#2b6b48';ctx.lineWidth=1;const step=m.s/(studio.view.zoom>2.4?25:12.5);ctx.beginPath();for(let x=x0;x<=x1+1;x+=step){ctx.moveTo(x,y0);ctx.lineTo(x,y1);}for(let y=y0;y<=y1+1;y+=step){ctx.moveTo(x0,y);ctx.lineTo(x1,y);}ctx.stroke();
  const t=makeTrack(e.points,e.width),k=m.s/1250,at=p=>m.to(p.x/1250+.5,p.z/1250+.5),path=c=>{c.beginPath();t.samples.forEach((p,i)=>i?c.lineTo(...at(p)):c.moveTo(...at(p)));c.closePath();},cell=3,px=draw=>pixelLayer(ctx,w,h,cell,draw),square=(x,y,r,color)=>{ctx.fillStyle=color;ctx.fillRect(Math.round(x-r),Math.round(y-r),r*2,r*2);};
  for(const [width,color,least] of [[e.width+17,'#c9a66b',15],[e.width+3,'#ffffff',10],[e.width,'#4a4a63',5]])px(c=>{path(c);c.lineWidth=Math.max(least,width*k);c.strokeStyle=color;c.stroke();});
  // Height is shown as color along the center of the road.
  const top=Math.max(8,...t.samples.map(p=>p.y));if(t.hilly)px(c=>{c.lineWidth=Math.max(5,e.width*k*.34);c.lineCap='square';for(let i=0;i<t.samples.length;i++){const p=t.samples[i],q=t.samples[(i+1)%t.samples.length];c.strokeStyle=['#4fe0ff','#5dff8f','#ffc72e','#ff8a2e','#ff4038'][Math.min(4,Math.floor(clamp(p.y/top,0,1)*5))];c.beginPath();c.moveTo(...at(p));c.lineTo(...at(q));c.stroke();}});
  // Painted kerbs.
  if(t.samples.some(p=>p.kerb===1))px(ctx=>t.samples.forEach((p,i)=>{if(p.kerb!==1||i%2)return;const q=t.samples[(i+1)%t.samples.length];ctx.strokeStyle='#e8322f';ctx.lineWidth=Math.max(4,1.6*k);for(const s of [-1,1]){const o=s*(e.width/2+.6);ctx.beginPath();for(const [j,v] of [p,q].entries()){const c=at({x:v.x+Math.cos(v.yaw)*o,z:v.z-Math.sin(v.yaw)*o});j?ctx.lineTo(...c):ctx.moveTo(...c);}ctx.stroke();}}));
  // Start line and direction.
  const s0=t.samples[0],[sx,sy]=at(s0);px(ctx=>{ctx.save();ctx.translate(sx,sy);ctx.rotate(s0.yaw);ctx.fillStyle='#fff';ctx.fillRect(-e.width*k/2,-1.5,e.width*k,3);ctx.fillStyle='#ffc72e';ctx.beginPath();ctx.moveTo(0,-26);ctx.lineTo(-6,-14);ctx.lineTo(6,-14);ctx.fill();ctx.restore();});
  for(const [kind,u,v] of e.props){const [x,y]=m.to(u,v),r=Math.max(5,PROPS[kind].radius*k*(kind==='stand'?.6:1));ctx.fillStyle=COLORS[kind];ctx.globalAlpha=.85;ctx.beginPath();kind==='stand'||kind==='tent'?ctx.rect(x-r,y-r*.6,r*2,r*1.2):ctx.rect(x-r*.8,y-r*.8,r*1.6,r*1.6);ctx.fill();ctx.globalAlpha=1;ctx.strokeStyle='#0c0a1c';ctx.lineWidth=2;ctx.stroke();}
  if(studio.selected>=0&&studio.mode==='move'){const p=e.points[studio.selected],[a,b]=handles(studio.selected),c=m.to(p[0],p[1]);for(const s of [-1,1]){const q=m.to(p[0]+a*s,p[1]+b*s);px(l=>{l.strokeStyle='#4fe0ff';l.lineWidth=3;l.beginPath();l.moveTo(...c);l.lineTo(...q);l.stroke();});square(...q,8,'#0c0a1c');square(...q,5,'#4fe0ff');}}
  e.points.forEach((p,i)=>{const [x,y]=m.to(p[0],p[1]),on=i===studio.selected;const r=on?12:9;square(x,y,r,'#0c0a1c');square(x,y,r-3,on?'#ffffff':i===0?'#e8322f':'#ffc72e');ctx.font='20px "Jersey 10",Arial';const label=(i+1)+(p[2]>0?`  ${Math.round(p[2])} m`:'');const lx=x+13+ctx.measureText(label).width>w-4?x-13-ctx.measureText(label).width:x+13;ctx.lineJoin='miter';ctx.miterLimit=2;ctx.strokeStyle='#0c0a1c';ctx.lineWidth=5;ctx.strokeText(label,lx,y-11);ctx.fillStyle='#ffffff';ctx.fillText(label,lx,y-11);});
  for(const p of studio.problem?.at||[]){const [x,y]=at(p);ctx.strokeStyle='#ff4d3d';ctx.lineWidth=4;ctx.strokeRect(Math.round(x)-20,Math.round(y)-20,40,40);ctx.fillStyle='#ff4d3d33';ctx.fillRect(Math.round(x)-20,Math.round(y)-20,40,40);}
  const status=document.querySelector('#studio-status');status.className='studio-status '+(studio.problem?'bad':'good');status.innerHTML=studio.problem?`<b>${esc(studio.problem.message)}</b>`:`<span id="editor-stats">${(t.length/1000).toFixed(2)} km · ${e.points.length} nodes · ${e.width} m wide${t.hilly?` · ${Math.round(Math.max(...t.samples.map(p=>p.y))-Math.min(...t.samples.map(p=>p.y)))} m climb`:''}</span>`;
}
function nodePanel(refresh){
  const el=document.querySelector('#node-panel');if(!el)return;const i=studio.selected,p=studio.editor.points[i];
  if(!p){el.innerHTML='<h2>Node</h2><p class="hint">Select a node to set its height, curve and kerbs. Node 1 is the start line.</p>';return;}
  el.innerHTML=`<h2>Node ${i+1}</h2>${range('Height','height',Math.round(p[2]||0),0,LIMITS.height,' m','node')}${select('Kerbs from here to the next node','node-kerb',KERBS.map((label,value)=>({value,label})),p[5]||0)}<button class="small" id="node-smooth" ${p[3]==null?'disabled':''}>Reset curve handles</button>`;
  const full=()=>{while(p.length<6)p.push(p.length===2||p.length===5?0:null);};
  const slider=el.querySelector('#node-height');slider.onpointerdown=slider.onkeydown=()=>remember();slider.oninput=()=>{full();p[2]=Number(slider.value);refresh();};
  el.querySelector('#node-kerb').onchange=v=>{remember();full();p[5]=Number(v.target.value);refresh();};
  el.querySelector('#node-smooth').onclick=()=>{remember();p[3]=p[4]=null;refresh();nodePanel(refresh);};
}
export function bindStudio({toast,rerender}){
  const canvas=document.querySelector('#editor'),e=studio.editor,refresh=()=>{drawStudio();checkSoon(drawStudio);restartPreview();};let drag=null;const fingers=new Map();
  const local=v=>{const r=canvas.getBoundingClientRect();return [v.clientX-r.left,v.clientY-r.top];},map=()=>projection(canvas.clientWidth,canvas.clientHeight),inside=([u,v])=>[clamp(u,.03,.97),clamp(v,.03,.97)];
  const zoomAt=(px,py,f)=>{const before=map().from(px,py);studio.view.zoom=clamp(studio.view.zoom*f,.8,9);const after=map().from(px,py);studio.view.x=clamp(studio.view.x+before[0]-after[0],-.1,1.1);studio.view.y=clamp(studio.view.y+before[1]-after[1],-.1,1.1);drawStudio();};
  const nodeAt=(px,py)=>{const m=map();let best=-1,reach=20;e.points.forEach((p,i)=>{const [x,y]=m.to(p[0],p[1]),d=Math.hypot(x-px,y-py);if(d<reach){reach=d;best=i;}});return best;};
  const propAt=(px,py)=>{const m=map();return e.props.findIndex(([k,u,v])=>{const [x,y]=m.to(u,v);return Math.hypot(x-px,y-py)<Math.max(14,PROPS[k].radius*m.s/1250);});};
  const canPlace=(kind,u,v)=>sceneryClear(makeTrack(e.points,e.width),(u-.5)*1250,(v-.5)*1250,PROPS[kind].radius);
  canvas.onpointerdown=v=>{
    if(v.button!==0)return;const [px,py]=local(v),at=inside(map().from(px,py));fingers.set(v.pointerId,[px,py]);
    if(fingers.size===2){if(drag?.saved)studio.history.pop(),drag.restore();drag={kind:'pinch',span:null};return;}
    try{canvas.setPointerCapture(v.pointerId);}catch{}const node=nodeAt(px,py),object=propAt(px,py);
    if(studio.mode==='remove'){
      if(node>=0){if(e.points.length<=4){toast('A circuit needs at least four nodes.');return;}remember();e.points.splice(node,1);studio.selected=-1;nodePanel(refresh);}
      else if(object>=0){remember();e.props.splice(object,1);}else drag={kind:'pan',px,py,x:studio.view.x,y:studio.view.y};
      refresh();return;
    }
    if(studio.mode==='add'){
      if(e.points.length>=LIMITS.nodes){toast('Maximum 60 control points.');return;}if(node>=0){toast('Choose a spot away from an existing node.');return;}
      remember();const k=insertionIndex(e.points,e.width,at),n=e.points.length,h=((e.points[(k-1+n)%n][2]||0)+(e.points[k%n][2]||0))/2;e.points.splice(k,0,h?[...at,h]:at);studio.selected=k;nodePanel(refresh);refresh();return;
    }
    if(studio.mode==='prop'&&object<0&&node<0){
      if(e.props.length>=LIMITS.props){toast('Maximum '+LIMITS.props+' objects.');return;}const spot=map().from(px,py);if(!canPlace(studio.prop,...spot)){toast('Place it farther from the road.');return;}
      remember();e.props.push([studio.prop,...spot]);refresh();return;
    }
    const before=snapshot(),restore=()=>{[e.points,e.props]=JSON.parse(before);refresh();};
    if(studio.mode==='move'&&studio.selected>=0){const p=e.points[studio.selected],[a,b]=handles(studio.selected),m=map();for(const s of [-1,1]){const [x,y]=m.to(p[0]+a*s,p[1]+b*s);if(Math.hypot(x-px,y-py)<14){remember();drag={kind:'handle',s,saved:true,before,restore};return;}}}
    if(node>=0&&studio.mode==='move'){remember();studio.selected=node;drag={kind:'node',node,saved:true,before,restore};nodePanel(refresh);drawStudio();}
    else if(object>=0){remember();drag={kind:'prop',object,from:e.props[object].slice(),saved:true,before,restore};}
    else drag={kind:'pan',px,py,x:studio.view.x,y:studio.view.y,tap:true};
  };
  canvas.onpointermove=v=>{
    const [px,py]=local(v);if(fingers.has(v.pointerId))fingers.set(v.pointerId,[px,py]);if(!drag)return;
    if(drag.kind==='pinch'){const [a,b]=[...fingers.values()];if(!b)return;const span=Math.hypot(a[0]-b[0],a[1]-b[1]),mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];if(drag.span){const s=map().s;studio.view.x-=(mid[0]-drag.mid[0])/s;studio.view.y+=(mid[1]-drag.mid[1])/s;zoomAt(...mid,span/drag.span);}drag.span=span;drag.mid=mid;return;}
    const at=map().from(px,py);
    if(drag.kind==='node'){const p=e.points[drag.node];[p[0],p[1]]=inside(at);}
    else if(drag.kind==='handle'){const p=e.points[studio.selected];while(p.length<5)p.push(p.length===2?0:null);[p[3],p[4]]=[0,1].map(k=>clamp((at[k]-p[k])*drag.s*3,-LIMITS.handle,LIMITS.handle));}
    else if(drag.kind==='prop'){e.props[drag.object][1]=at[0];e.props[drag.object][2]=at[1];}
    else{const s=map().s;if(Math.hypot(px-drag.px,py-drag.py)>4)drag.tap=false;studio.view.x=clamp(drag.x-(px-drag.px)/s,-.1,1.1);studio.view.y=clamp(drag.y+(py-drag.py)/s,-.1,1.1);drawStudio();return;}
    refresh();
  };
  const finish=(v,cancel)=>{
    fingers.delete(v.pointerId);if(!drag)return;const d=drag;if(d.kind==='pinch'){if(fingers.size<2)drag=null;return;}drag=null;
    if(d.saved&&cancel){studio.history.pop();d.restore();return;}
    if(d.kind==='prop'&&!canPlace(...e.props[d.object])){e.props[d.object]=d.from;toast('Place it farther from the road.');refresh();}
    if(d.saved&&snapshot()===d.before)studio.history.pop();
    if(d.tap&&studio.selected>=0){studio.selected=-1;nodePanel(refresh);drawStudio();}if(d.kind==='handle')nodePanel(refresh);
  };
  canvas.onpointerup=v=>finish(v,false);canvas.onpointercancel=v=>finish(v,true);
  canvas.onwheel=v=>{v.preventDefault();zoomAt(...local(v),Math.exp(-clamp(v.deltaY,-120,120)*.0022));};
  document.querySelector('#track-name').oninput=v=>e.name=v.target.value;
  document.querySelector('#track-theme').onchange=v=>{e.theme=v.target.value;refresh();};document.querySelector('#track-scenery').onchange=v=>{e.scenery=v.target.value;refresh();};
  document.querySelector('#editor-width').addEventListener('input',()=>setTimeout(refresh));
  document.querySelectorAll('[data-prop-kind]').forEach(b=>b.onclick=()=>{studio.prop=b.dataset.propKind;rerender();});
  document.querySelectorAll('[data-template]').forEach(b=>b.onclick=()=>{const t=TEMPLATES[Number(b.dataset.template)];remember();e.points=structuredClone(t.points);e.props=[];e.width=t.width;if(t.theme)e.theme=t.theme;studio.selected=-1;studio.view={zoom:1,x:.5,y:.5};check();rerender();});
  document.querySelectorAll('[data-template-map]').forEach(c=>{const {ctx,w,h}=fitCanvas(c),t=makeTrack(TEMPLATES[Number(c.dataset.templateMap)].points,12),s=Math.min(w,h)/1000;pixelLayer(ctx,w,h,3,ctx=>{ctx.strokeStyle='#ffc72e';ctx.lineWidth=4;ctx.beginPath();t.samples.forEach((p,i)=>i?ctx.lineTo(w/2+p.x*s,h/2-p.z*s):ctx.moveTo(w/2+p.x*s,h/2-p.z*s));ctx.closePath();ctx.stroke();});});
  const code=document.querySelector('#share-code'),actions={
    'zoom-in':()=>zoomAt(canvas.clientWidth/2,canvas.clientHeight/2,1.4),'zoom-out':()=>zoomAt(canvas.clientWidth/2,canvas.clientHeight/2,1/1.4),fit(){studio.view={zoom:1,x:.5,y:.5};drawStudio();},
    preview(){if(!studio.preview&&check()){drawStudio();toast('Fix the marked problem to see your circuit in 3D.');return;}studio.preview=!studio.preview;rerender();},
    async 'copy-code'(){if(check()){drawStudio();toast(studio.problem.message);return;}code.value=shareCode(e);code.select();try{await navigator.clipboard.writeText(code.value);toast('Circuit code copied.');}catch{toast('Press Ctrl+C to copy the selected code.');}},
    'load-code'(){try{const t=readCode(code.value);editTrack({...blank(),...t});rerender();toast('Circuit loaded. Save it to keep it.');}catch(error){toast(error.message);}}
  };
  document.querySelectorAll('[data-studio]').forEach(b=>b.onclick=()=>actions[b.dataset.studio]());
  nodePanel(refresh);drawStudio();startPreview();
}
let flight=0,scene=null,again;
function startPreview(){
  cancelAnimationFrame(flight);const canvas=document.querySelector('#track-preview');if(!canvas)return;canvas.dataset.camera='fly';let last=performance.now();
  const build=()=>{const s=defaultState();scene=createRace(s,buildTrack(structuredClone(studio.editor)),'test');scene.countdown=0;};build();
  const draw=now=>{if(!canvas.isConnected)return;try{drawRace(canvas,scene,Math.min(.05,(now-last)/1000));}catch(error){console.warn('3D view unavailable',error);return;}last=now;flight=requestAnimationFrame(draw);};flight=requestAnimationFrame(draw);
  startPreview.rebuild=build;
}
function restartPreview(){if(!studio.preview)return;clearTimeout(again);again=setTimeout(()=>{if(!check())startPreview.rebuild?.();},450);}
