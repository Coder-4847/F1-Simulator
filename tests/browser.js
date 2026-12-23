import {defaultState,makeTrack,atTrack,angleDiff} from '../src/core.js';
import {createRace,stepRace} from '../src/race.js';
import {resetWorld,ghostPose} from '../src/world.js';
import {drawRace} from '../src/render.js';
const frame=document.querySelector('#app'),out=document.querySelector('#results'),key='apex-formula-test';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let checks=0,errors=[],record;
const assert=(value,name)=>{if(!value)throw Error(name);checks++;out.textContent+='\nPASS '+name;};
const doc=()=>frame.contentDocument;
const click=s=>{const el=doc().querySelector(s);if(!el)throw Error('Missing '+s);el.click();};
const set=(s,value,type='change')=>{const el=doc().querySelector(s);el.value=value;el.dispatchEvent(new frame.contentWindow.Event(type,{bubbles:true}));};
const saved=()=>JSON.parse(localStorage.getItem(key));
async function load(){await new Promise(resolve=>{frame.onload=resolve;frame.src='/?test=1&run='+Date.now();});await sleep(100);}
function benchmark(){
  const state=defaultState(),track={...makeTrack(state.tracks[0].points),id:'verdant'},r=createRace(state,track,'test');r.countdown=0;r.config.damage=false;r.pitPlan=[];
  for(let i=0;i<30000&&!record;i++){
    const p=r.cars[0],road=atTrack(track,p.distance+10),error=angleDiff(road.yaw-Math.atan(p.offset*.12),p.heading??road.yaw);
    const keys=new Set([p.speed>35?'s':'w']);if(error>.012)keys.add('d');if(error<-.012)keys.add('a');
    stepRace(r,keys,.02,v=>record=v);
  }
  if(!record)throw Error('Full lap benchmark failed');return record;
}
document.querySelector('#run').onclick=async()=>{
  checks=0;errors=[];out.textContent='Running...';frame.hidden=false;document.querySelector('.stage').hidden=true;
  try{
    const state=defaultState();state.view.intro=false;state.records.verdant=benchmark();localStorage.setItem(key,JSON.stringify(state));await load();
    frame.contentWindow.addEventListener('error',e=>errors.push(e.message));
    await sleep(400);assert(doc().querySelector('#hero-race')?.dataset.drawError==='0','Title screen shows a live race without WebGL errors');
    assert(getComputedStyle(doc().querySelector('#hero-race')).imageRendering==='pixelated'&&doc().querySelector('#hero-race').height<420,'The picture is drawn small and scaled with hard pixels');
    click('[data-nav="tracks"]');click('[data-action="new-track"]');set('#track-name','Regression Circuit','input');
    const before=doc().querySelector('#editor-stats').textContent;
    click('[data-editor-mode="add"]');
    const spot=(c,[u,v])=>{const r=c.getBoundingClientRect(),[s,x,y]=JSON.parse(c.dataset.view);return {clientX:r.left+x+u*s,clientY:r.top+y-v*s};},canvas=doc().querySelector('#editor');
    canvas.dispatchEvent(new frame.contentWindow.PointerEvent('pointerdown',{...spot(canvas,[.32,.19]),bubbles:true}));
    assert(doc().querySelector('#editor-stats').textContent!==before,'Track builder inserts a node');
    click('[data-action="undo-track"]');assert(doc().querySelector('#editor-stats').textContent===before,'Track builder undo restores geometry');
    click('[data-editor-mode="move"]');
    // Switching tools rebuilds the canvas: use fresh references for each gesture.
    const gesture=(from,to,cancel=false)=>{const c=doc().querySelector('#editor');const old=c.setPointerCapture;c.setPointerCapture=()=>{};for(const [type,p]of [['pointerdown',from],['pointermove',to],[cancel?'pointercancel':'pointerup',to]])c.dispatchEvent(new frame.contentWindow.PointerEvent(type,{pointerId:1,button:0,...spot(c,p),bubbles:true}));c.setPointerCapture=old;};
    gesture([.15,.7],[.2,.72]);click('[data-action="save-track"]');
    assert(Math.abs(saved().tracks.at(-1).points.at(-1)[0]-.2)<.001,'Dragging a track node persists its new position');
    click('[data-action="undo-track"]');click('[data-action="save-track"]');assert(Math.abs(saved().tracks.at(-1).points.at(-1)[0]-.15)<.001,'Undo restores dragged geometry');
    gesture([.15,.7],[.22,.76],true);click('[data-action="save-track"]');assert(Math.abs(saved().tracks.at(-1).points.at(-1)[0]-.15)<.001,'Canceled drag leaves saved geometry unchanged');
    click('[data-editor-mode="remove"]');gesture([.15,.7],[.15,.7]);click('[data-action="save-track"]');assert(saved().tracks.at(-1).points.length===9,'Removing a node persists');
    click('[data-action="undo-track"]');click('[data-action="save-track"]');assert(saved().tracks.at(-1).points.length===10,'Undo restores removed node');
    click('[data-editor-mode="move"]');gesture([.15,.7],[.17,.46]);click('[data-action="save-track"]');
    assert(doc().querySelector('#toast').textContent.includes('apart')&&Math.abs(saved().tracks.at(-1).points.at(-1)[0]-.15)<.001,'Invalid duplicate nodes cannot overwrite a saved circuit');
    click('[data-action="undo-track"]');
    click('[data-studio="copy-code"]');const code=doc().querySelector('#share-code').value,length=doc().querySelector('#editor-stats').textContent;
    click('[data-template="0"]');assert(doc().querySelector('#editor-stats').textContent!==length,'Templates replace the layout');
    set('#share-code',code,'input');click('[data-studio="load-code"]');assert(doc().querySelector('#editor-stats').textContent===length&&doc().querySelector('#track-name').value==='Regression Circuit','A share code restores the same circuit');
    gesture([.15,.7],[.15,.7]);set('#node-height',9,'input');assert(doc().querySelector('#editor-stats').textContent.includes('climb'),'Node height creates a hill');
    click('[data-studio="preview"]');await sleep(900);assert(doc().querySelector('#track-preview').dataset.drawError==='0','3D preview renders without WebGL errors');click('[data-studio="preview"]');
    set('#editor-width',18,'input');click('[data-action="save-track"]');

    assert(saved().tracks.at(-1).name==='Regression Circuit'&&saved().tracks.at(-1).width===18,'Custom circuit and width persist');
    click('[data-action="test-track"]');assert(doc().querySelector('#race-track').value===saved().selectedTrack,'Save and test selects the custom circuit');
    click('[data-action="start-race"]');await sleep(300);assert(doc().querySelector('#race-canvas').dataset.drawError==='0','Custom circuit renders with no WebGL error');
    const press=(type,key)=>doc().body.dispatchEvent(new frame.contentWindow.KeyboardEvent(type,{key,bubbles:true}));
    press('keydown','w');await sleep(4200);press('keyup','w');
    const speed=Number(doc().querySelector('#hud-speed').textContent);assert(speed>10,'Browser keyboard throttle drives the car');
    press('keydown','s');await sleep(900);press('keyup','s');
    assert(Number(doc().querySelector('#hud-speed').textContent)<speed,'Browser keyboard brake slows the car');
    press('keydown','r');press('keyup','r');press('keydown','w');await sleep(500);press('keyup','w');
    assert(Number(doc().querySelector('#hud-speed').textContent)>0,'Recovery permits immediate driving');
    assert(doc().querySelector('#race-canvas').dataset.racingLine==='dynamic','Dynamic racing line renders');
    assert(doc().querySelectorAll('#damage-diagram [data-component]').length===5,'Car damage diagram shows five distinct components');
    assert([...doc().querySelectorAll('#damage-diagram [data-component]')].every(el=>el.getAttribute('fill')==='#54dc83'),'Undamaged car components are green');
    for(const mode of ['far','tcam','nose','tv','chase']){press('keydown','c');press('keyup','c');await sleep(120);assert(saved().view.camera===mode&&doc().querySelector('#race-canvas').dataset.drawError==='0','C switches to the '+mode+' camera');}
    press('keydown','s');await sleep(1800);press('keyup','s');assert(doc().querySelector('#hud-gear').textContent==='R','Holding S brakes then selects reverse');
    press('keydown','w');await sleep(1400);press('keyup','w');assert(doc().querySelector('#hud-gear').textContent!=='R'&&Number(doc().querySelector('#hud-speed').textContent)>0,'W stops reversing and drives forward');
    press('keydown','w');await sleep(1200);const charge=()=>parseFloat(doc().querySelector('#boost-bar').style.width),full=charge();press('keydown','e');await sleep(900);press('keyup','e');press('keyup','w');assert(charge()<full,'Boost spends the battery');
    press('keydown','f');press('keyup','f');await sleep(150);assert(doc().querySelector('#rewind-left').textContent==='x2'&&doc().querySelector('#race-screen-root').classList.contains('rewinding'),'F rewinds and uses one of three rewinds');
    for(let i=0;i<80&&doc().querySelector('#race-screen-root').classList.contains('rewinding');i++)await sleep(100);assert(!doc().querySelector('#race-screen-root').classList.contains('rewinding'),'Rewind ends and hands back control');
    click('[data-action="pause"]');assert(doc().querySelector('#live-pit-tire'),'Pause exposes live tire and fuel strategy');
    set('#live-pit-tire','wet');set('#live-pit-fuel',47);click('[data-action="end-session"]');click('[data-nav="dashboard"]');
    click('[data-action="mute"]');assert(saved().audio.muted===true,'Mute is saved');click('[data-action="mute"]');
    click('[data-nav="garage"]');
    assert([...doc().querySelectorAll('#car-pattern option')].some(o=>o.disabled),'Unearned liveries are locked');
    for(let i=0;i<10;i++){set('#garage-car',i);set('#car-topSpeed',250+i,'input');set('#paint-primary','#35aaff','input');set('#car-pattern','Stripes');set('#car-number',30+i);}
    assert(saved().car.topSpeed===250&&saved().cars[9].topSpeed===259,'All ten cars keep independent performance setups');
    assert(saved().cars[9].primary==='#35aaff'&&saved().cars[9].number===39,'Livery, pattern and race number persist');
    assert(doc().querySelector('#stat-speed').textContent==='259','Garage performance readout updates immediately');
    const downloads=[],anchor=frame.contentWindow.HTMLAnchorElement.prototype,originalClick=anchor.click;
    anchor.click=function(){downloads.push({name:this.download,text:fetch(this.href).then(r=>r.text())});};
    click('[data-action="export-car"]');await sleep(400);
    const model=downloads.find(d=>d.name.endsWith('.obj')),material=downloads.find(d=>d.name.endsWith('.mtl'));
    assert(model&&material&&(await model.text).includes('mtllib apex-v26.mtl')&&(await material.text).includes('newmtl'),'Car export produces matching OBJ and material files');
    click('[data-nav="season"]');click('[data-action="new-season"]');set('#season-name','Regression Season','input');
    set('[data-round="0"][data-prop="weather"]','Heavy rain');set('[data-round="0"][data-prop="laps"]',5);
    set('[data-round="0"][data-prop="tire"]','wet');set('[data-round="0"][data-prop="fuel"]',52);
    click('[data-add-pit="0"]');set('[data-pit-round="0"][data-pit="1"][data-prop="tire"]','intermediate');
    click('[data-action="add-round"]');assert(saved().season.rounds.length===2&&saved().season.rounds[0].pits.length===2,'Season calendar supports custom tracks and multiple tire stops');
    const custom=saved().seasonId;set('#season-switch','series-2026');set('#season-switch',custom);
    assert(doc().querySelector('#season-name').value==='Regression Season','Multiple seasons survive switching');
    set('#race-difficulty',0,'input');assert(saved().race.difficulty===0,'Championship difficulty saves easy endpoint');
    click('[data-action="season-race"]');await sleep(250);
    assert(doc().querySelector('.weather-badge').textContent.includes('Heavy rain')&&doc().querySelector('#tire-label').textContent==='WET','Round weather and starting tires reach the race');
    assert(doc().querySelectorAll('.leader-row').length===10&&doc().querySelector('#hud-fuel').textContent.includes('52.0'),'Ten-car grid and round fuel reach the HUD');
    click('[data-action="pause"]');assert(doc().querySelector('#live-difficulty').value==='0','Championship difficulty reaches race');set('#live-difficulty',93);assert(saved().race.difficulty===93,'Live AI difficulty persists');click('[data-action="end-session"]');click('[data-nav="season"]');
    assert(saved().season.results.length===0,'Abandoned round does not award championship points');
    click('[data-action="random-weather"]');assert(saved().season.rounds.every(r=>['Clear','Overcast','Light rain','Heavy rain'].includes(r.weather)),'Random forecasts stay valid');
    click('[data-action="export-data"]');const backup=await downloads.find(d=>d.name==='apex-paddock.json').text;
    assert(JSON.parse(backup).season.name==='Regression Season','Paddock export includes the customized season');
    const transfer=new frame.contentWindow.DataTransfer();
    transfer.items.add(new frame.contentWindow.File([backup],'backup.json',{type:'application/json'}));
    doc().querySelector('#import-file').files=transfer.files;
    doc().querySelector('#import-file').dispatchEvent(new frame.contentWindow.Event('change',{bubbles:true}));await sleep(50);
    assert(doc().querySelector('#toast').textContent==='Paddock imported.'&&saved().cars[9].topSpeed===259,'Paddock import restores tracks, car setups and season strategies');
    anchor.click=originalClick;
    click('[data-nav="records"]');click('[data-ghost-track="verdant"]');
    assert(doc().body.textContent.includes('Ghost loaded'),'Completed lap is loaded from saved records');
    click('[data-action="start-race"]');await sleep(350);
    assert(doc().querySelector('#leaderboard').textContent.includes('Ghost'),'Time trial displays the saved ghost');
    assert(doc().querySelector('#race-canvas').dataset.drawError==='0','Ghost and opaque world render without WebGL errors');
    click('[data-action="pause"]');click('[data-action="end-session"]');click('[data-nav="dashboard"]');
    await load();click('[data-nav="tracks"]');assert(doc().body.textContent.includes('Regression Circuit'),'Custom circuit survives page reload');
    click('[data-nav="dashboard"]');click('[data-mode="race"]');set('#race-screen','side');set('#race-pitLap',0);
    assert(saved().race.splitScreen==='side','Split layout saves from Grand Prix setup');
    click('[data-action="start-race"]');await sleep(300);
    assert(doc().querySelectorAll('.split-pane').length===2,'Split screen creates two player views');
    assert([0,1].every(id=>doc().querySelector(`#split-canvas-${id}`).dataset.drawError==='0'),'Both player cameras render without WebGL errors');
    const panes=()=>[...doc().querySelectorAll('.split-pane')].map(el=>el.getBoundingClientRect());
    let bounds=panes();assert(bounds[1].left>bounds[0].left&&Math.abs(bounds[1].top-bounds[0].top)<2,'Side-by-side layout places players left and right');
    // Sample soon after lights-out, before AI traffic can push the stationary P1.
    press('keydown','ArrowUp');await sleep(3100);press('keyup','ArrowUp');
    assert(Number(doc().querySelector('#split-speed-1').textContent)>0&&Number(doc().querySelector('#split-speed-0').textContent)===0,'Arrow throttle moves P2 without moving P1 (speeds '+[0,1].map(id=>doc().querySelector('#split-speed-'+id).textContent).join(',')+')');
    press('keydown','w');press('keydown','ArrowUp');await sleep(500);press('keyup','w');press('keyup','ArrowUp');
    assert([0,1].every(id=>Number(doc().querySelector(`#split-speed-${id}`).textContent)>0),'Both players drive simultaneously');
    press('keydown','p');press('keyup','p');await sleep(150);
    assert(doc().querySelector('#split-pit-1').textContent==='PIT REQUESTED'&&doc().querySelector('#split-pit-0').textContent==='NO PLANNED STOP','P requests a pit stop for P2 only');
    press('keydown','b');press('keyup','b');await sleep(150);assert(doc().querySelector('#split-pit-0').textContent==='PIT REQUESTED','B requests P1 pit stop');
    press('keydown','Backspace');press('keyup','Backspace');await sleep(150);
    assert(doc().querySelector('#split-timing-1').textContent.includes('+5s')&&doc().querySelector('#split-timing-0').textContent.includes('+0s'),'P2 recovery penalty is independent');
    click('[data-action="pause"]');
    assert(!doc().querySelector('[data-action="request-pit"]')&&doc().querySelector('#split-tire-1'),'Split pause has separate strategies and no pit request button');
    const times=[0,1].map(id=>doc().querySelector(`#split-timing-${id}`).textContent);await sleep(200);
    assert([0,1].every(id=>doc().querySelector(`#split-timing-${id}`).textContent===times[id]),'Pause freezes both players');
    set('#split-tire-0','hard');set('#split-tire-1','wet');set('#split-fuel-1',44);set('#split-layout','stacked');
    bounds=panes();assert(bounds[1].top>bounds[0].top&&Math.abs(bounds[1].left-bounds[0].left)<2,'Top/bottom layout places players above and below');
    click('[data-action="pause"]');press('keydown','Backspace');press('keyup','Backspace');await sleep(150);
    assert(doc().querySelector('#split-status-1').textContent.includes('44.0 kg · wet')&&!doc().querySelector('#split-status-0').textContent.includes('wet'),'P2 service settings do not change P1');
    assert([0,1].every(id=>doc().querySelector(`#split-canvas-${id}`).dataset.drawError==='0'),'Both cameras resize cleanly after layout change');
    click('[data-action="pause"]');click('[data-action="end-session"]');
    assert(doc().querySelector('#race-overlay').textContent.includes('Player 2'),'Split results include both players');
    click('[data-action="race-again"]');await sleep(250);assert(doc().querySelector('#split-screen').classList.contains('stacked'),'Replay retains selected split layout');
    click('[data-action="pause"]');click('[data-action="end-session"]');click('[data-nav="dashboard"]');click('[data-mode="race"]');set('#race-screen','solo');click('[data-action="start-race"]');await sleep(200);click('[data-action="pause"]');
    assert(doc().querySelector('#race-canvas')&&doc().querySelector('[data-action="request-pit"]'),'Returning to solo restores its camera and pit-request pause button');
    click('[data-action="end-session"]');
    assert(errors.length===0,'No application exceptions during UI checks');
    out.textContent+='\n\n'+checks+' UI checks passed. Engine regression suite: npm test.';
  }catch(e){out.textContent+='\nFAIL '+e.stack;}
};
let sceneRace,sector=0,showGhost=false,animation=0;
function scene(){
  cancelAnimationFrame(animation);frame.hidden=true;document.querySelector('.stage').hidden=false;
  const s=defaultState(),t=s.tracks[+document.querySelector('#track').value],track={...makeTrack(t.points,t.width),id:t.id};
  s.race.weather=document.querySelector('#weather').value;sceneRace=createRace(s,track,showGhost?'ghost':'race');
  sceneRace.cars.forEach((c,i)=>{c.distance=track.length*sector/8-i*10;resetWorld(track,c);});
  if(showGhost){const p=sceneRace.cars[0],q=atTrack(track,p.distance+12,2);sceneRace.ghost={time:10,samples:[{t:0,d:p.distance+12,o:2,x:q.x,z:q.z,h:q.yaw},{t:10,d:p.distance+12,o:2,x:q.x,z:q.z,h:q.yaw}]};}
  const canvas=document.querySelector('#view');
  function render(){drawRace(canvas,sceneRace,1/60);out.textContent='Visual inspection: '+t.name+' / sector '+sector+' / '+sceneRace.weather+' / WebGL error '+canvas.dataset.drawError;animation=requestAnimationFrame(render);}render();
}
document.querySelector('#scene').onclick=scene;
document.querySelector('#corner').onclick=()=>{sector=(sector+1)%8;scene();};
document.querySelector('#ghost').onclick=()=>{showGhost=!showGhost;scene();};
document.querySelector('#weather').onchange=scene;document.querySelector('#track').onchange=scene;
