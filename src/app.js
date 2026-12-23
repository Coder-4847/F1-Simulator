import {validateTrack,validPoint,cleanTrack} from './track-editor.js';
import {studio,studioMarkup,bindStudio,drawStudio,editTrack,newTrack,undo} from './track-studio.js';
import {splitMarkup,drawSplit,updateSplitHUD,splitPause,splitResults} from './split-screen.js';
import {damageDiagram} from './handling.js';
import {TEAMS,TIRES,WEATHER,PRESETS,PHYSICS_VERSION,defaultState,makeTrack,buildTrack,formatTime,scoreSeason,clamp} from './core.js';
import {drawGarage,drawMap,drawRace} from './render.js';
import {CAMERAS,nextCamera,onboard,validCamera} from './cameras.js';
import {QUALITY,PIXELS} from './quality.js';
import {tapPit} from './pit-lane.js';
import {canRewind,startRewind} from './rewind.js';
import {createRadio,stepRadio} from './radio.js';
import {lapDelta,sectorTimes} from './timing.js';
import {setViewSettings} from './scene.js';
import {carMesh,carFiles} from './car-model.js';
import {createRace,stepRace,message,standings,recover,requestPit} from './race.js';
import {icon,esc,opts,field,select,range,checkbox,capital,toast} from './ui.js';
import {keys,touch,isTouch,clearInput,pollGamepads,bindTouch} from './input.js';
import {configureAudio,blockAudio,unlockAudio,raceAudio,stopRace,playMusic,sound,engineNote} from './audio.js';
import {platform,onPlatformChange,initPlatform,loadingDone,gameplay,happyTime,showAd,readSave,writeSave} from './platform.js';
import {PATTERNS,FINISHES,UNLOCKS,levelOf,raceReward,grant,dayKey,dailyChallenge,completeDaily} from './progress.js';
import {createCoach,coachText} from './coach.js';

const root=document.querySelector('#app');
const storageKey=new URLSearchParams(location.search).has('test')?'apex-formula-test':'apex-formula-v1';
onPlatformChange(p=>{blockAudio(p.muted||p.adPlaying);if(p.adPlaying&&race&&!race.paused&&!race.finished)pause();});
await initPlatform();
// Liveries and signs are painted with these fonts, so wait briefly for them.
await Promise.race([Promise.all(['20px "Jersey 10"','500 20px "Pixelify Sans"','700 40px "Pixelify Sans"'].map(f=>document.fonts.load(f))).catch(()=>{}),new Promise(done=>setTimeout(done,2500))]);

let state=defaultState();try{const saved=JSON.parse(readSave(storageKey));if(saved?.version===1&&saved.tracks?.length)state={...state,...saved,physics:saved.physics};}catch{}
// Times set under older physics are not comparable, so they are cleared once. Preset layouts follow the game.
function migrate(){
  const base=defaultState(),older=state.physics!==PHYSICS_VERSION;if(older){state.records={};state.physics=PHYSICS_VERSION;}
  for(const k of ['view','audio','profile','race'])state[k]={...base[k],...state[k]};
  state.profile.daily={...base.profile.daily,...state.profile.daily};for(const k of ['xp','races','wins','podiums'])state.profile[k]=Math.max(0,Math.floor(Number(state.profile[k])||0));
  state.tracks=state.tracks.map(t=>{const preset=PRESETS.find(p=>p.id===t.id);return preset&&t.points.every(p=>p.length===2)&&JSON.stringify(t.points)===JSON.stringify(preset.points.map(p=>p.slice(0,2)))?{...t,points:structuredClone(preset.points)}:cleanTrack(t);});
  // Preset layouts can gain points in an update, and new presets join older saves.
  if(older)state.tracks=state.tracks.map(t=>{const preset=PRESETS.find(p=>p.id===t.id);return preset&&t.points.every(p=>preset.points.some(q=>q[0]===p[0]&&q[1]===p[1]))?{...t,points:structuredClone(preset.points)}:t;});
  for(const [i,p] of PRESETS.entries())if(older&&!state.tracks.some(t=>t.id===p.id))state.tracks.splice(i,0,structuredClone(p));
  if(older&&state.car.primary==='#d8ff36'&&state.car.secondary==='#222b25')Object.assign(state.car,{primary:base.car.primary,secondary:base.car.secondary,accent:base.car.accent,rim:base.car.rim});
  state.view.camera=validCamera(state.view.camera);setViewSettings(state.view);configureAudio(state.audio);
}
migrate();
let page='dashboard',mode='race',race=null,frame=0,lastFrame=0,garageRotation=-.68,garageId=0,seasonRound=null,coach=null,replay=null,radio=null,demo=null,bestSectors=[];
const trackOptions=()=>state.tracks.map(t=>({value:t.id,label:t.name}));
const selectedTrack=()=>state.tracks.find(t=>t.id===state.selectedTrack)||state.tracks[0];
function save(){if(!writeSave(storageKey,JSON.stringify(state)))toast('Storage is full. Export your data to keep a backup.');}
function heading(title,subtitle,actions=''){return `<div class="page-heading"><div><h1>${title}</h1><p>${subtitle}</p></div><div class="heading-actions">${actions}</div></div>`;}
const NAV=[['dashboard','home','Play'],['garage','car','Garage'],['tracks','track','Track builder'],['season','cup','Championship'],['records','clock','Records'],['settings','gear','Settings']];
const soundButton=()=>`<button class="icon-button" data-action="mute" aria-label="${state.audio.muted?'Turn sound on':'Turn sound off'}" title="Sound (M)">${icon(state.audio.muted?'mute':'sound')}</button>`;
function levelChip(){const l=levelOf(state.profile.xp);return `<div class="level-chip" title="${l.into} of ${l.need} XP to the next level"><b>${l.level}</b><span><small>LEVEL</small><i><u style="width:${l.into/l.need*100}%"></u></i></span></div>`;}
function layout(content,kind=''){root.innerHTML=`<div class="shell ${kind}"><header class="topbar"><button class="brand" data-nav="dashboard" aria-label="APEX Formula home"><span class="brand-mark"><i></i><i></i><i></i></span>APEX</button><nav class="nav" aria-label="Main navigation">${NAV.map(([id,ic,name])=>`<button data-nav="${id}" class="${page===id?'active':''}" ${page===id?'aria-current="page"':''}>${icon(ic)}<span>${name}</span></button>`).join('')}</nav>${levelChip()}${soundButton()}</header><main class="content">${content}</main></div>`;}
function go(next){cancelAnimationFrame(frame);race=demo=null;clearInput();stopRace();gameplay(false);page=next;playMusic('menu');render();window.scrollTo(0,0);}
function render(){({dashboard,tracks:tracksPage,garage:garagePage,setup:setupPage,season:seasonPage,records:recordsPage,settings:settingsPage})[page]();}

function dashboard(){
  const t=selectedTrack(),daily=dailyChallenge(),done=state.profile.daily.last===daily.day,rookie=!state.profile.races,wet=WEATHER.indexOf(state.race.weather)>1;
  layout(`<section class="hero"><canvas id="hero-race" aria-label="A race in progress"></canvas><div class="hero-copy"><h1>APEX<br>FORMULA</h1><p>${rookie?'Ten cars. Two laps. Lights out!':`${esc(t.name)}, ${state.race.weather.toLowerCase()}, ${state.race.laps} ${state.race.laps===1?'lap':'laps'}`}</p><button class="play" data-action="quick-race">${rookie?'Play':'Race'}</button>${rookie?'':`<button class="link" data-mode="race">Change circuit and settings</button>`}</div></section>
  <section class="modes" aria-label="Game modes"><button class="mode daily ${done?'done':''}" data-action="daily"><span class="mode-icon">${icon(done?'cup':'star')}</span><span><b>Daily challenge</b><small>${done?`Done. ${state.profile.daily.streak}-day streak.`:`${daily.goal}, ${daily.weather.toLowerCase()}. +150 XP`}</small></span></button>
  <button class="mode" data-mode="race"><span class="mode-icon">${icon('flag')}</span><span><b>Grand Prix</b><small>Nine rivals or two players</small></span></button><button class="mode" data-mode="ghost"><span class="mode-icon">${icon('ghost')}</span><span><b>Time trial</b><small>Beat your own ghost</small></span></button><button class="mode" data-mode="test"><span class="mode-icon">${icon('wrench')}</span><span><b>Practice</b><small>Empty track, no limits</small></span></button></section>`,'home');
  startDemo(t);
}
// The title screen shows a live race between computer drivers, with your car in it.
function startDemo(t){
  cancelAnimationFrame(frame);const canvas=document.querySelector('#hero-race'),still=matchMedia('(prefers-reduced-motion:reduce)').matches;
  demo=createRace({...state,race:{...state.race,weather:state.race.weather,laps:3,damage:false,splitScreen:'solo'}},buildTrack(t),'race',null,true);for(let i=0;i<40;i++)stepRace(demo,new Set(),.05);
  let last=performance.now();const draw=now=>{if(!demo||!canvas.isConnected)return;const dt=Math.min(.1,(now-last)/1000);last=now;try{for(let left=dt;left>1e-6;left-=.05)stepRace(demo,new Set(),Math.min(left,.05));drawRace(canvas,demo,dt||1/60);}catch(error){console.warn('Title race unavailable',error);demo=null;return;}if(!still)frame=requestAnimationFrame(draw);};draw(last);
}
function tracksPage(){
  if(!studio.editor)editTrack(selectedTrack());
  layout(heading('Track builder','Draw it, shape the hills, dress it up, then drive it.','<button data-action="new-track">New circuit</button>')+studioMarkup(state.tracks),'wide');bindStudio({toast,rerender:tracksPage});
}
function saveTrack(){
  const editor=studio.editor;if(!editor.name.trim()){toast('Give your circuit a name.');return false;}const error=validateTrack(editor.points,editor.width);if(error){toast(error);return false;}
  const shape=t=>JSON.stringify([t.width,t.points]),old=state.tracks.find(t=>t.id===editor.id);if(old&&shape(old)!==shape(editor))delete state.records[editor.id];
  if(old)Object.assign(old,structuredClone(editor));else state.tracks.push(structuredClone(editor));state.selectedTrack=editor.id;save();toast('Circuit saved.');return true;
}

function currentCar(){if(garageId===0)return state.car;const t=TEAMS[Math.floor(garageId/2)];return state.cars[garageId]||{...state.car,primary:t.color,secondary:t.secondary,number:garageId+8};}
function updateCar(key,value){if(garageId===0)state.car[key]=value;else state.cars[garageId]={...currentCar(),[key]:value};save();}
function garagePage(){
  const car=currentCar(),level=levelOf(state.profile.xp).level,lockable=list=>list.map(([name,need])=>({value:name,label:need>level?`${name} (level ${need})`:name,disabled:need>level}));
  layout(heading('Garage','Paint it, number it, tune it.','<button data-mode="test">Test drive</button>')+`<div class="garage"><section class="panel garage-view"><canvas id="garage-preview" class="garage-canvas" aria-label="Your car in 3D. Drag to rotate."></canvas>${select('Car','garage-car',TEAMS.flatMap((t,i)=>t.drivers.map((d,j)=>({value:i*2+j,label:`${t.name}, ${d}`}))),garageId)}</section>
  <div class="stack"><section class="panel"><h2>Livery</h2><div class="color-grid">${[['primary','Main'],['secondary','Trim'],['accent','Accent'],['rim','Wheels']].map(([k,n])=>`<div class="field"><label for="paint-${k}">${n}</label><input type="color" id="paint-${k}" value="${esc(car[k]||'#c5ccbf')}" data-paint="${k}"></div>`).join('')}</div><div class="inline-fields three">${select('Pattern','car-pattern',lockable(PATTERNS),car.pattern)}${select('Paint','car-finish',lockable(FINISHES),car.finish||'Gloss')}${field('Number','car-number',car.number,'number','min="1" max="99"')}</div>
  <div class="unlocks">${UNLOCKS.filter(u=>u.level>level).slice(0,3).map(u=>`<span>${icon('lock')}<b>Level ${u.level}</b> ${u.name}</span>`).join('')||'<span>Every livery is unlocked.</span>'}</div></section>
  <section class="panel"><h2>Setup</h2>${range('Top speed','topSpeed',car.topSpeed,220,380,' km/h')}${range('Downforce','downforce',car.downforce,10,100,'%')}${range('Brake power','brakes',car.brakes,20,100,'%')}${range('Suspension stiffness','suspension',car.suspension,10,100,'%')}<p class="hint">More downforce means faster corners and slower straights. Soft suspension is calmer over kerbs.</p><div class="stats-strip"><div><strong id="stat-speed">${car.topSpeed}</strong><small>km/h</small></div><div><strong id="stat-downforce">${car.downforce}%</strong><small>downforce</small></div></div><div class="toolbar"><button data-action="reset-setup">Reset setup</button><button data-action="export-car">Export 3D model</button></div></section></div></div>`,'wide');
  const canvas=document.querySelector('#garage-preview'),draw=()=>drawGarage(canvas,currentCar(),garageRotation);draw();let x=null;canvas.onpointerdown=e=>{x=e.clientX;canvas.setPointerCapture(e.pointerId);};canvas.onpointermove=e=>{if(x!==null){garageRotation+=(e.clientX-x)*.009;x=e.clientX;draw();}};canvas.onpointerup=canvas.onpointercancel=()=>x=null;
  document.querySelector('#garage-car').onchange=e=>{garageId=Number(e.target.value);garagePage();};for(const key of ['pattern','finish'])document.querySelector('#car-'+key).onchange=e=>{updateCar(key,e.target.value);draw();};document.querySelector('#car-number').onchange=e=>{updateCar('number',clamp(Number(e.target.value)||1,1,99));e.target.value=currentCar().number;draw();};
}

function setupPage(){
  const t=selectedTrack(),track=buildTrack(t),isRace=mode==='race',split=isRace&&['side','stacked'].includes(state.race.splitScreen);
  layout(heading(isRace?'Grand Prix':mode==='test'?'Practice':'Time trial',isRace?'Pick a circuit and a forecast, then go.':mode==='test'?'Learn the circuit with nobody in the way.':state.records[t.id]?`Ghost loaded. Beat ${formatTime(state.records[t.id].time)}.`:'Set a lap, then race its ghost.')+`<div class="setup"><section class="panel setup-track">${select('Circuit','race-track',trackOptions(),t.id)}<canvas class="big-track" id="setup-map" aria-label="Map of ${esc(t.name)}"></canvas><div class="stats-strip"><div><strong>${(track.length/1000).toFixed(2)}</strong><small>km</small></div><div><strong>${Math.round(Math.max(...track.samples.map(p=>p.y))-Math.min(...track.samples.map(p=>p.y)))}</strong><small>m climb</small></div><div><strong>${state.records[t.id]?formatTime(state.records[t.id].time):'None'}</strong><small>your best</small></div></div></section>
  <section class="panel"><div class="field"><label>Forecast</label><div class="weather-options">${WEATHER.map((v,i)=>`<button data-weather="${v}" class="${v===state.race.weather?'selected':''}">${icon(i===0?'sun':i===1?'cloud':'rain')}${v}</button>`).join('')}</div></div>
  <div class="field"><label>Starting tires</label><div class="tire-options" id="race-tire">${Object.entries(TIRES).map(([k,v])=>`<button data-tire="${k}" class="${k===state.race.tire?'selected':''}"><i style="border-color:${v.color}"></i>${capital(k)}</button>`).join('')}</div></div>${tireAdvice()}
  <div class="inline-fields">${isRace?field('Laps','race-laps',state.race.laps,'number','min="1" max="50"'):''}${isRace?select('Players','race-screen',[{value:'solo',label:'One player'},{value:'side',label:'Two, side by side'},{value:'stacked',label:'Two, top and bottom'}],state.race.splitScreen||'solo'):''}</div>${split?'<p class="hint">Player 1 uses W A S D. Player 2 uses the arrow keys. A gamepad works for either.</p>':''}
  ${isRace?range('Rival skill','difficulty',state.race.difficulty,0,100,'%','race'):''}
  <details class="more" ${setupPage.open?'open':''}><summary>Fuel, damage and pit stops</summary>${range('Starting fuel','fuel',state.race.fuel,5,100,' kg','race')}<p class="hint">${isRace?`${state.race.laps} laps need about ${(track.length*state.race.laps*.0021).toFixed(0)} kg. `:''}Less fuel is faster.</p>${checkbox('Damage from crashes','race-damage',state.race.damage)}${isRace?`<div class="inline-fields">${field('Pit on lap (0 for none)','race-pitLap',state.race.pitLap,'number','min="0" max="50"')}${select('Tires at the stop','race-pitTire',Object.keys(TIRES).map(k=>({value:k,label:capital(k)})),state.race.pitTire)}</div>`:''}${viewFields()}</details>
  <button class="primary race-launch" data-action="start-race">${isRace?'Start race':mode==='test'?'Start practice':'Start time trial'}</button></section></div>`,'wide');
  drawMap(document.querySelector('#setup-map'),track);document.querySelector('#race-track').onchange=e=>{state.selectedTrack=e.target.value;save();setupPage();};document.querySelector('.more').ontoggle=e=>setupPage.open=e.target.open;
  bindView();const screen=document.querySelector('#race-screen');if(screen)screen.onchange=e=>{state.race.splitScreen=e.target.value;save();setupPage();};
  for(const key of ['laps','damage','pitLap','pitTire']){const el=document.querySelector(`#race-${key}`);if(el)el.onchange=e=>{state.race[key]=e.target.type==='checkbox'?e.target.checked:e.target.type==='number'?clamp(Math.floor(Number(e.target.value)||0),key==='laps'?1:0,50):e.target.value;if(key==='pitLap'&&state.race.pitLap===1)state.race.pitLap=2;save();setupPage();};}
}
const bestTire=weather=>weather==='Heavy rain'?'wet':weather==='Light rain'?'intermediate':null;
function tireAdvice(){const best=bestTire(state.race.weather),t=state.race.tire,slick=['soft','medium','hard'].includes(t);if(best?t!==best:!slick)return `<p class="hint warn">${best?`${capital(best)} tires suit ${state.race.weather.toLowerCase()}. ${capital(t)} tires will be much slower.`:`${capital(t)} tires are slow on a dry track.`} <button class="link" data-tire="${best||'medium'}">Switch to ${best||'medium'}</button></p>`;return '';}
const viewFields=()=>`<div class="inline-fields">${select('Camera','view-camera',CAMERAS.map(([value,label])=>({value,label})),state.view.camera)}${select('Pixels','view-pixels',PIXELS.map(([value,label])=>({value,label})),state.view.pixels)}</div>${select('Detail','view-quality',QUALITY.map(([value,label])=>({value,label})),state.view.quality)}`;
function bindView(){for(const key of ['camera','quality','pixels'])document.querySelector('#view-'+key).onchange=e=>{state.view[key]=e.target.value;save();};}
const optionFields=()=>`${viewFields()}<div class="field"><label for="audio-volume">Volume<output>${Math.round(state.audio.volume*100)}%</output></label><input id="audio-volume" type="range" min="0" max="100" value="${Math.round(state.audio.volume*100)}"></div><div class="field"><label for="audio-music">Music<output>${Math.round(state.audio.music*100)}%</output></label><input id="audio-music" type="range" min="0" max="100" value="${Math.round(state.audio.music*100)}"></div>${checkbox('Racing line arrows','view-line',state.view.line!==false)}${checkbox('Accelerate automatically','view-autoGas',state.view.autoGas)}${checkbox('Grid flyover before a race','view-intro',state.view.intro)}`;
function bindOptions(){bindView();for(const key of ['volume','music'])document.querySelector('#audio-'+key).oninput=e=>{state.audio[key]=e.target.value/100;state.audio.muted=false;e.target.closest('.field').querySelector('output').textContent=e.target.value+'%';configureAudio(state.audio);save();};for(const key of ['line','autoGas','intro'])document.querySelector('#view-'+key).onchange=e=>{state.view[key]=e.target.checked;if(race)race.autoGas=state.view.autoGas;save();};}
const CONTROLS=[['Accelerate','W or ↑','Right trigger'],['Brake, then reverse','S or ↓','Left trigger'],['Steer','A D or ← →','Left stick'],['Camera','C','Y'],['Boost (hold)','Shift or E','Right bumper'],['Rewind','F','D-pad up'],['Look back (hold)','Q','Left bumper'],['Request a pit stop','B','B'],['Back to the track (+5 s)','R','View'],['Pause','Esc','Menu'],['Sound','M','']];
const controlTable=()=>`<table class="table controls"><thead><tr><th>Control</th><th>Keyboard</th><th>Gamepad</th></tr></thead><tbody>${CONTROLS.map(c=>`<tr>${c.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
function settingsPage(){layout(heading('Settings','')+`<div class="grid2"><section class="panel"><h2>Game</h2>${optionFields()}<button data-action="replay-coach">Show the driving lesson again</button></section><section class="panel"><h2>Controls</h2>${controlTable()}</section></div>`,'wide');bindOptions();}

function seasonPage(){const s=state.season,points=scoreSeason(s.results);state.seasonId ||= 'series-2026';state.seasonLibrary ||= {};const seriesOptions=Object.entries({...state.seasonLibrary,[state.seasonId]:s}).map(([id,v])=>({value:id,label:v.name}));layout(heading('Championship','Your calendar, your forecast, your title fight.',`<button data-action="new-season">New season</button><button data-action="random-weather">Random forecast</button><button class="primary" data-action="season-race" ${s.results.length>=s.rounds.length?'disabled':''}>Race round ${Math.min(s.results.length+1,s.rounds.length)}</button>`)+`<div class="grid2"><div class="stack"><section class="panel">${select('Active championship','season-switch',seriesOptions,state.seasonId)}${field('Championship name','season-name',s.name,'text','maxlength="48"')}<div class="panel-title"><h2>Race calendar</h2><button data-action="add-round">+ Add round</button></div><p class="hint">Set each circuit, forecast and lap count. Completed rounds are locked until you reset the championship.</p>${s.rounds.map((r,i)=>`<div class="round"><span class="round-number">${String(i+1).padStart(2,'0')}</span><div><label>Circuit</label><select aria-label="Round ${i+1} circuit" data-round="${i}" data-prop="track" ${i<s.results.length?'disabled':''}>${opts(trackOptions(),r.track)}</select></div><div><label>Forecast</label><select aria-label="Round ${i+1} weather" data-round="${i}" data-prop="weather" ${i<s.results.length?'disabled':''}>${opts(WEATHER,r.weather)}</select></div><div><label>Laps</label><input aria-label="Round ${i+1} laps" type="number" min="1" max="50" value="${r.laps}" data-round="${i}" data-prop="laps" ${i<s.results.length?'disabled':''}></div><button class="small ${i<s.results.length?'':'danger'}" data-delete-round="${i}" ${i<s.results.length||s.rounds.length===1?'disabled':''}>${i<s.results.length?'Done ✓':'Remove'}</button></div>`).join('')}</section><section class="panel"><h2>Race strategy</h2>${range('AI difficulty','difficulty',state.race.difficulty,0,100,'%','race')}<p class="hint">Set tires, fuel and pit stops for each round.</p>${select('Starting tire compound','season-tire',Object.keys(TIRES),state.race.tire)}${range('Starting & pit refuel target','fuel',state.race.fuel,5,100,' kg','race')}${s.rounds.map((r,i)=>`<div class="round-detail"><div class="panel-title"><h3>R${i+1} · ${esc(state.tracks.find(t=>t.id===r.track)?.name||'Circuit')}</h3><button data-add-pit="${i}" ${i<s.results.length?'disabled':''}>+ Pit stop</button></div><div class="inline-fields"><div><label class="field-label">Starting tires</label><select aria-label="Round ${i+1} starting tires" data-round="${i}" data-prop="tire" ${i<s.results.length?'disabled':''}>${opts(Object.keys(TIRES),r.tire||state.race.tire)}</select></div><div><label class="field-label">Fuel / refuel target · kg</label><input aria-label="Round ${i+1} fuel" type="number" min="5" max="100" value="${r.fuel||state.race.fuel}" data-round="${i}" data-prop="fuel" ${i<s.results.length?'disabled':''}></div></div>${r.pits.length?r.pits.map((p,j)=>`<div class="pit-row"><div><label class="field-label">On lap (2 onward)</label><input aria-label="Round ${i+1} stop ${j+1} lap" type="number" min="2" max="${r.laps}" value="${p.lap}" data-pit-round="${i}" data-pit="${j}" data-prop="lap" ${i<s.results.length?'disabled':''}></div><div><label class="field-label">Tire compound</label><select aria-label="Round ${i+1} stop ${j+1} tires" data-pit-round="${i}" data-pit="${j}" data-prop="tire" ${i<s.results.length?'disabled':''}>${opts(Object.keys(TIRES),p.tire)}</select></div><button class="small danger" data-remove-pit="${i},${j}" ${i<s.results.length?'disabled':''}>×</button></div>`).join(''):'<span class="hint">No planned stops. Stay out and manage your tires.</span>'}</div>`).join('')}</section></div><div class="stack"><section class="panel"><div class="panel-title"><h2>Driver standings</h2><span class="badge">${s.results.length} / ${s.rounds.length} ROUNDS</span></div><table class="table"><thead><tr><th>Pos</th><th>Driver / team</th><th>Points</th></tr></thead><tbody>${Array.from({length:10},(_,id)=>id).sort((a,b)=>points[b]-points[a]).map((id,i)=>{const t=TEAMS[Math.floor(id/2)];return `<tr class="${id===0?'player':''}"><td>${i+1}</td><td><span class="swatch" style="--team:${t.color}"></span>${t.drivers[id%2]}<div class="hint">${t.name}</div></td><td>${points[id]}</td></tr>`;}).join('')}</tbody></table><p class="hint">Points: 25, 18, 15, 12, 10, 8, 6, 4, 2, 1.</p></section><section class="panel"><h2>Championship controls</h2><p class="hint">Your calendar and results save on this browser. Export a backup to carry your paddock to another device.</p><div class="toolbar"><button data-action="export-data">Export data</button><button data-action="import-data">Import data</button></div><input type="file" id="import-file" accept="application/json" hidden><button class="ghost danger" data-action="reset-season">Reset championship results</button></section></div></div>`);
  document.querySelector('#season-switch').onchange=e=>{state.seasonLibrary[state.seasonId]=structuredClone(state.season);state.seasonId=e.target.value;state.season=structuredClone(state.seasonLibrary[state.seasonId]);save();seasonPage();};document.querySelector('#season-name').oninput=e=>{s.name=e.target.value.trim()||'World Series';save();};document.querySelector('#season-tire').onchange=e=>{state.race.tire=e.target.value;save();};document.querySelector('#import-file').onchange=importData;
}

function recordsPage(){const rows=state.tracks.filter(t=>state.records[t.id]);layout(heading('Lap records','Your fastest lap on every circuit, each with a ghost to chase.',`<button class="primary" data-mode="ghost">Start a time trial</button>`)+`<section class="panel"><table class="table"><thead><tr><th>Circuit</th><th>Best lap</th><th>Weather</th><th>Tires</th><th>Recorded</th><th></th></tr></thead><tbody>${rows.map(t=>{const r=state.records[t.id];return `<tr><td>${esc(t.name)}</td><td style="color:var(--accent)">${formatTime(r.time)}</td><td>${esc(r.weather)}</td><td>${esc(r.tire)}</td><td>${new Date(r.date).toLocaleDateString()}</td><td><button class="small" data-ghost-track="${t.id}">Race ghost</button></td></tr>`;}).join('')}</tbody></table>${!rows.length?'<div class="empty">No laps yet. Finish a lap in any mode to set your first record.</div>':''}<p class="hint">Changing a circuit's layout clears its record.</p></section>`);}

function download(name,data,type='application/json'){const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function exportCar(){const {obj,mtl}=carFiles(carMesh(currentCar()));download('apex-v26.obj',obj,'text/plain');setTimeout(()=>download('apex-v26.mtl',mtl,'text/plain'),300);toast('Exported V26 model and material file. Keep both files together.');}
async function importData(e){try{const data=JSON.parse(await e.target.files[0].text());if(data.version!==1||!Array.isArray(data.tracks)||!data.tracks.length||data.tracks.length>100||!data.car||!data.race||!data.season||!data.records)throw Error();for(const t of data.tracks){if(typeof t.id!=='string'||!(/^[a-zA-Z0-9_-]{1,80}$/).test(t.id)||typeof t.name!=='string'||!Array.isArray(t.points)||t.points.length<4||t.points.length>60||!t.points.every(validPoint)||!(t.width>=10&&t.width<=20))throw Error();}if(!Array.isArray(data.season.rounds)||!data.season.rounds.every(r=>data.tracks.some(t=>t.id===r.track)&&WEATHER.includes(r.weather)&&r.laps>=1&&r.laps<=50&&Array.isArray(r.pits)))throw Error();state={...defaultState(),...data,physics:data.physics};migrate();save();studio.editor=null;seasonPage();toast('Paddock imported.');}catch{toast('This is not a valid APEX paddock export.');}}

const ROOKIE={laps:2,weather:'Clear',tire:'medium',fuel:20,difficulty:22,damage:false,pitLap:0,splitScreen:'solo'};
// options: {round, config, daily, rookie}. Kept so "Race again" repeats exactly the same event.
function startRace(options={}){
  cancelAnimationFrame(frame);unlockAudio();stopRace();const {round=null,config={},daily=null,rookie=false}=options,id=round?.track||(rookie?'verdant':state.selectedTrack),t=(daily||rookie?PRESETS.find(t=>t.id===id):null)||state.tracks.find(t=>t.id===id)||(round&&!daily?null:selectedTrack());if(!t){toast('Choose an available circuit.');return;}
  demo=null;playMusic('race');replay=options;const settings={...state.race,...config};if(seasonRound!==null||daily)settings.splitScreen='solo';
  race=createRace({...state,race:settings},buildTrack(t),mode,round);race.autoGas=state.view.autoGas;race.daily=daily;clearInput();page='racing';lastFrame=performance.now();hudTick=1;
  if(race.splitScreen){root.innerHTML=splitMarkup(race);frame=requestAnimationFrame(loop);return;}
  radio=createRadio();bestSectors=sectorTimes(state.records[t.id]?.ghost?.samples,race.track.length);coach=state.profile.coached?null:createCoach();race.introLength=4.8;race.intro=state.view.intro&&mode==='race'&&!rookie?race.introLength:0;
  root.innerHTML=`<div class="race-screen ${isTouch()?'touch':''}" id="race-screen-root"><canvas id="race-canvas" aria-label="Race view"></canvas>
  <div class="hud"><div class="hud-left"><div class="hud-box place"><strong id="hud-place"></strong><div><span id="hud-lap"></span><small class="weather-badge">${esc(race.weather)}</small></div></div><div class="hud-box leaderboard" id="leaderboard"></div></div>
  <div class="hud-box timing"><strong id="hud-time">0:00.000</strong><div><span>Best <b id="hud-best"></b></span><span>Last <b id="hud-last"></b></span></div><div class="sectors"><i></i><i></i><i></i><b id="hud-delta"></b></div></div>
  <div class="hud-right"><div class="hud-buttons"><button class="icon-button" data-action="camera" aria-label="Change camera" title="Camera (C)">${icon('car')}</button>${soundButton()}<button class="icon-button" data-action="pause" aria-label="Pause" title="Pause (Esc)">${icon('pause')}</button></div><div class="hud-box map-box"><canvas id="minimap" class="minimap" aria-label="Circuit map"></canvas></div></div>
  <div class="hud-box status"><div id="damage-diagram" class="damage-diagram"></div><div class="status-lines"><div><span id="tire-label"></span><b id="wear-label"></b></div><div class="bar"><i id="wear-bar"></i></div><div><span>Fuel</span><b id="hud-fuel"></b></div><div><span id="hud-pit"></span></div><small id="hud-surface">asphalt</small></div></div>
  <div class="hud-box speedometer"><div class="rpm">${'<i></i>'.repeat(15)}</div><div class="speed-row"><div class="gear" id="hud-gear">N</div><div><div class="speed" id="hud-speed">0</div><small>km/h</small></div></div><div class="boost"><span>BOOST</span><i><u id="boost-bar"></u></i></div></div>
  <button class="hud-box rewind" id="rewind" data-action="rewind" title="Rewind (F)">${icon('film')}<b>Rewind</b><span id="rewind-left"></span></button>
  <div class="hud-box radio" id="radio" hidden>${icon('radio')}<div><b>RADIO</b><p></p></div></div></div>
  <div class="pit-game" id="pit-game" hidden><b></b><div class="pit-meter"><i class="ok"></i><i class="best"></i><u></u></div></div>
  <div class="race-message" id="race-message" role="status"></div><div class="coach" id="coach" hidden></div><div class="countdown" id="countdown"></div><button class="skip" id="skip" data-action="skip-intro" ${race.intro>0?'':'hidden'}>Skip</button>
  <div class="touch-controls"><div id="touch-steer" class="touch-steer" aria-label="Drag to steer"><i id="touch-knob"></i></div><div class="touch-small"><button data-action="recover">RESET</button><button data-action="touch-pit">PIT</button><button data-action="camera">CAM</button></div><div class="touch-extra"><button id="touch-boost">BOOST</button><button data-action="rewind">REWIND</button></div><div class="touch-pedals"><button id="touch-brake">BRAKE</button><button id="touch-gas">GAS</button></div></div><p class="rotate-hint">Turn your phone sideways for a better view.</p><div id="race-overlay"></div></div>`;
  bindTouch(root);document.querySelector('#race-canvas').addEventListener('pointerdown',e=>{if(race?.intro>0)skipIntro();if(e.pointerType==='touch')useTouch();});frame=requestAnimationFrame(loop);
}
function useTouch(){touch.used=true;document.querySelector('#race-screen-root')?.classList.add('touch');}
function skipIntro(){if(race?.intro>0){race.intro=0;document.querySelector('#skip').hidden=true;}}
let hudTick=0;
function onLap(record){
  if(race.splitScreen)return;const old=state.records[race.track.id];sound('lap');
  if(!old||record.time<old.time){state.records[race.track.id]=record;race.newRecord=true;if(old)sound('record');if(mode==='ghost')race.ghost=record.ghost;save();}
}
function loop(now){
  if(!race)return;const dt=Math.min(.2,(now-lastFrame)/1000);lastFrame=now;pollGamepads(race.splitScreen,padButton);
  race.lookBack=[keys.has('q')||keys.analog[0]?.look,race.splitScreen&&(keys.has('k')||keys.analog[1]?.look)];race.throttleHeld=keys.has('w')||keys.has('ArrowUp')||keys.analog[0]?.throttle>.2;
  if(race.intro>0){if(!race.paused){race.intro=Math.max(0,race.intro-dt);if(!race.intro)document.querySelector('#skip').hidden=true;}}
  // Slow devices take several simulation steps per frame instead of running in slow motion.
  else for(let left=dt;left>1e-6;left-=.05)stepRace(race,keys,Math.min(left,.05),onLap);
  if(race.splitScreen)drawSplit(race,dt);else drawRace(document.querySelector('#race-canvas'),race,dt);
  pitGame();radioStep(dt);
  raceAudio(race,dt,onboard(state.view.camera)&&!race.splitScreen);gameplay(!race.paused&&!race.finished&&!(race.intro>0));
  playMusic(race.paused||race.finished?'menu':'race');hudTick+=dt;if(hudTick>.08){updateHUD(hudTick);hudTick=0;}
  if(race.finished&&!race.resultsShown){race.resultsShown=true;showResults();}frame=requestAnimationFrame(loop);
}
let pitResult='';
function pitGame(){
  const p=race.cars[0].pit,el=document.querySelector('#pit-game');if(!el)return;const on=p&&(p.phase==='box'||p.phase==='entry'&&p.line+45-race.cars[0].distance<220);el.hidden=!on||race.paused;if(!on){pitResult='';return;}
  const box=p.phase==='box',touching=document.querySelector('#race-screen-root').classList.contains('touch'),text=!box?'Pit limiter on. Get ready.':p.result?{perfect:'PERFECT STOP!',good:'Good stop',slow:'Slow stop'}[p.result]:p.ready?`Hit ${touching?'GAS':'W or Space'} in the green!`:'Let go of the gas...';
  el.className='pit-game '+(p.result||'');const label=el.querySelector('b');if(label.textContent!==text)label.textContent=text;el.querySelector('u').style.left=p.marker*100+'%';if(p.result&&p.result!==pitResult){pitResult=p.result;sound(p.result);}
}
function radioStep(dt){
  if(!radio||race.splitScreen||!document.querySelector('#radio'))return;stepRadio(radio,race,dt);const el=document.querySelector('#radio');el.hidden=!radio.text||race.intro>0;if(radio.fresh){radio.fresh=false;el.querySelector('p').textContent=radio.text;sound('radio');}
}
function rewind(){if(race&&startRewind(race))sound('rewind');}
function padButton(name,player){
  if(race.intro>0){skipIntro();return;}if(name==='pause'){pause();return;}if(race.paused||race.finished)return;
  if(name==='camera')cycleCamera(player);if(name==='pit')requestPit(race,player);if(name==='rewind')rewind();if(name==='recover')recover(race,player);
}
function cycleCamera(id=0){
  if(race.splitScreen){const canvas=document.querySelector('#split-canvas-'+id);canvas.dataset.camera=nextCamera(canvas.dataset.camera||state.view.camera);return;}
  state.view.camera=nextCamera(state.view.camera);if(coach)coach.camera=true;save();message(race,CAMERAS.find(c=>c[0]===state.view.camera)[1]+' camera',1.2);
}
function updateHUD(dt=0){
  if(!race)return;if(race.splitScreen){updateSplitHUD(race);return;}
  const p=race.cars[0],order=standings(race),place=order.findIndex(c=>c.id===0),at=id=>document.querySelector(id),text=(id,v)=>{const el=at(id);if(el.textContent!==String(v))el.textContent=v;},racing=mode==='race';
  at('#race-screen-root').classList.toggle('intro',race.intro>0);at('#race-screen-root').classList.toggle('over',Boolean(race.resultsShown));
  at('#hud-place').innerHTML=racing?`${place+1}<small>/${race.cars.length}</small>`:icon(mode==='ghost'?'ghost':'wrench');text('#hud-lap',racing?`Lap ${Math.min(race.lap,race.config.laps)}/${race.config.laps}`:`Lap ${race.lap}`);
  text('#hud-time',formatTime(Math.max(.001,race.lapTime)));text('#hud-best',formatTime(state.records[race.track.id]?.time));text('#hud-last',formatTime(race.lastLap));
  text('#hud-speed',Math.round(Math.abs(p.speed)*3.6));const note=engineNote(p.speed);text('#hud-gear',p.speed<-.05?'R':p.speed<1?'N':note.gear);document.querySelectorAll('.rpm i').forEach((el,i)=>el.className=p.speed>1&&i/15<(note.revs-.5)*2?'on':'');
  const stop=race.pitPlan.find(s=>s.lap>=race.lap&&!p.pitted.includes(s.lap));text('#hud-fuel',p.fuel.toFixed(1)+' kg');text('#hud-pit',p.pit?'In the pits':race.pitRequested?'Pit this lap':stop?`Pit on lap ${stop.lap}`:'');text('#hud-surface',p.surface||'asphalt');
  at('#boost-bar').style.width=(p.boost??0)*100+'%';at('.boost').className='boost'+(p.boosting?' on':'')+(p.boost>.95?' full':'');at('#rewind').disabled=!canRewind(race);text('#rewind-left','x'+race.rewinds);at('#race-screen-root').classList.toggle('rewinding',Boolean(race.rewinding));at('#race-screen-root').classList.toggle('pitting',Boolean(p.pit));
  const done=sectorTimes(race.samples,race.track.length);document.querySelectorAll('.sectors i').forEach((el,i)=>el.className=done[i]===undefined?'':bestSectors[i]===undefined||done[i]<bestSectors[i]?'fast':'slow');const delta=lapDelta(race.samples,state.records[race.track.id]?.ghost?.samples);text('#hud-delta',delta===null?'':(delta<0?'-':'+')+Math.abs(delta).toFixed(2));at('#hud-delta').className=delta<0?'fast':'slow';
  text('#tire-label',p.tire.toUpperCase());at('#tire-label').style.color=TIRES[p.tire].color;text('#wear-label',Math.round(100-p.wear)+'%');at('#wear-bar').style.width=(100-p.wear)+'%';at('#wear-bar').style.background=p.wear>65?'#ff5a4d':p.wear>40?'#ffc72e':'';at('#damage-diagram').innerHTML=damageDiagram(p);
  at('#leaderboard').innerHTML=order.map((c,i)=>`<div class="leader-row ${c.id===0?'you':''} ${i===0||Math.abs(i-place)<2?'near':''}"><span>${i+1}</span><i style="background:${c.color}"></i><span>${c.name}</span><small>${c.retired?'Out':c.pit?'Pit':c.finished?'Done':i===0?'':'+'+((order[0].distance-c.distance)/Math.max(15,c.speed)).toFixed(1)}</small></div>`).join('')+(mode==='ghost'&&race.ghost?`<p class="hint">Ghost ${formatTime(race.ghost.time)}</p>`:'');
  text('#countdown',race.intro>0?'':race.rewinding?'REWIND':race.countdown>0?Math.ceil(race.countdown):race.elapsed<.8?'GO':'');text('#race-message',race.elapsed<race.messageUntil&&!race.finished?race.message:'');
  const tip=coach&&!race.finished?coachText(coach,race,touch.used||at('#race-screen-root').classList.contains('touch'),dt,()=>{state.profile.coached=true;save();}):'',el=at('#coach');el.hidden=!tip;if(tip&&el.dataset.tip!==tip){el.dataset.tip=tip;el.innerHTML=tip;}
  drawMap(at('#minimap'),race.track,{cars:race.cars});
}
function pause(){
  if(!race||race.finished)return;if(race.paused&&platform.adPlaying)return;race.paused=!race.paused;clearInput();updateHUD();const el=document.querySelector('#race-overlay');if(!race.paused){el.innerHTML='';return;}
  if(race.splitScreen){splitPause(race,(key,value)=>{state.race[key]=value;save();});return;}
  el.innerHTML=`<div class="overlay"><div class="modal" role="dialog" aria-label="Paused"><h2>Paused</h2><div class="modal-actions"><button class="primary" data-action="pause">Resume</button><button data-action="restart">Restart</button><button data-action="end-session">End session</button></div>
  <details class="more" open><summary>Next pit stop</summary><div class="inline-fields">${select('Tires','live-pit-tire',Object.keys(TIRES).map(k=>({value:k,label:capital(k)})),race.pitTire)}${field('Fuel (kg)','live-pit-fuel',race.pitFuel,'number','min="5" max="100"')}</div><p class="hint">You drive in at the end of the lap. A stop also repairs damage. Hit the gas in the green zone for a faster stop.</p><button data-action="request-pit">Request pit stop</button></details>
  <details class="more"><summary>Settings</summary>${race.mode==='race'?field('Rival skill (0 to 100)','live-difficulty',race.config.difficulty,'number','min="0" max="100"'):''}${optionFields()}</details><details class="more"><summary>Controls</summary>${controlTable()}</details></div></div>`;
  bindOptions();const difficulty=document.querySelector('#live-difficulty');if(difficulty)difficulty.onchange=e=>{race.config.difficulty=clamp(Number(e.target.value)||0,0,100);if(!race.daily)state.race.difficulty=race.config.difficulty;save();};document.querySelector('#live-pit-tire').onchange=e=>race.pitTire=e.target.value;document.querySelector('#live-pit-fuel').onchange=e=>race.pitFuel=clamp(Number(e.target.value)||5,5,100);
}
function showResults(){
  gameplay(false);if(race.splitScreen){document.querySelector('#race-overlay').innerHTML=splitResults(race);return;}
  const order=standings(race),place=order.findIndex(c=>c.id===0)+1,complete=mode==='race'&&!race.aborted&&!race.dnf,laps=Math.max(0,race.lap-1),profile=state.profile;
  if(seasonRound!==null&&!race.aborted&&(race.cars[0].finished||race.dnf)&&!race.seasonRecorded){state.season.results.push(order.map(c=>c.retired||(race.dnf&&c.id===0)?-1:c.id));race.seasonRecorded=true;}
  let xp=0,unlocked=[],daily=false;
  if(complete||race.dnf||laps>0&&mode!=='race'){
    daily=Boolean(complete&&race.daily&&place<=race.daily.place&&completeDaily(profile,race.daily.day));xp=race.xp=raceReward({mode,place,laps:race.config.laps*(mode==='race')||laps,difficulty:race.config.difficulty,record:race.newRecord,dnf:race.dnf,challenge:daily});
    unlocked=grant(profile,xp);if(mode==='race'){profile.races++;if(complete&&place===1)profile.wins++;if(complete&&place<=3)profile.podiums++;}
  }
  save();if(complete){race.podium=order.slice(0,3).map(c=>c.id);race.podiumAt=26;if(place===1||daily)happyTime();}if(unlocked.length)setTimeout(()=>sound('unlock'),700);
  const l=levelOf(profile.xp),title=race.aborted?'Session ended':race.dnf?'Out of the race':mode==='race'?['Winner!','Second place','Third place'][place-1]||`You finished ${place}th`:'Session complete';
  document.querySelector('#race-overlay').innerHTML=`<div class="overlay results ${complete?'podium':''}"><div class="modal" role="dialog" aria-label="Results"><h2>${title}</h2>${race.daily?`<p class="${daily?'good':''}">${daily?`Daily challenge complete. ${profile.daily.streak}-day streak.`:race.aborted?'Daily challenge not finished.':complete&&place<=race.daily.place?'You already completed this challenge today.':`Goal: ${race.daily.goal.toLowerCase()}. Try again any time today.`}</p>`:''}${race.newRecord?'<p class="good">New lap record on this circuit.</p>':''}
  <div class="stats-strip"><div><strong>${formatTime(race.best)}</strong><small>best lap</small></div><div><strong>${laps}</strong><small>${laps===1?'lap':'laps'}</small></div><div><strong>+${xp}</strong><small>XP</small></div></div>
  <div class="xp"><b>Level ${l.level}</b><i><u style="width:${l.into/l.need*100}%"></u></i><span>${l.into}/${l.need}</span></div>${unlocked.map(u=>`<p class="unlock">${icon('star')} Unlocked: ${u.name}</p>`).join('')}
  <div class="modal-actions"><button class="primary" data-action="race-again">${seasonRound!==null?'Race again (no points)':'Race again'}</button>${platform.sdk&&xp>8?'<button data-action="double-xp">Watch an ad for double XP</button>':''}<button data-nav="${seasonRound!==null?'season':'dashboard'}">${seasonRound!==null?'Championship':'Home'}</button></div>
  ${mode==='race'?`<ol class="finish-list">${order.map(c=>`<li class="${c.id===0?'player':''}"><i style="background:${c.color}"></i><span>${c.name}</span><small>${c.retired||(race.dnf&&c.id===0)?'Out':c.finished&&c.finishTime?formatTime(c.finishTime):'On track'}</small></li>`).join('')}</ol>`:''}</div></div>`;
  updateHUD();
}
// Ads only ever run between races, never during one.
async function afterRace(next){if(race?.resultsShown&&!race.aborted&&state.profile.races>1)await showAd('midgame');next();}

function toggleMute(){state.audio.muted=!state.audio.muted;configureAudio(state.audio);save();document.querySelectorAll('[data-action="mute"]').forEach(b=>b.outerHTML=soundButton());}
const ACTIONS={
  'quick-race'(){mode='race';seasonRound=null;state.profile.races?startRace():startRace({rookie:true,config:ROOKIE});},
  daily(){const d=dailyChallenge();mode='race';seasonRound=null;startRace({round:d,daily:d,config:{difficulty:d.difficulty,damage:true,pitLap:0}});},
  'start-race':()=>startRace(),mute:toggleMute,camera:()=>cycleCamera(),pause,'skip-intro':skipIntro,recover:()=>recover(race),'touch-pit':()=>requestPit(race,0),rewind,
  restart(){race.finished=true;startRace(replay);},
  'request-pit'(){if(race.splitScreen)return;requestPit(race,0);if(race.paused)pause();},
  'end-session'(){race.aborted=true;race.finished=true;race.resultsShown=true;showResults();},
  'race-again':()=>afterRace(()=>{seasonRound=null;startRace(replay);}),
  async 'double-xp'(){const button=document.querySelector('[data-action="double-xp"]'),xp=race.xp;button.disabled=true;if(await showAd('rewarded')){const won=grant(state.profile,xp);save();sound('unlock');button.textContent=`+${xp} XP added`;for(const u of won)toast('Unlocked: '+u.name);}else{button.disabled=false;toast('No ad is available right now.');}},
  'replay-coach'(){state.profile.coached=false;save();toast('The lesson starts with your next race.');},
  'new-track'(){newTrack();tracksPage();},'undo-track'(){if(undo())tracksPage();},'save-track'(){if(saveTrack())tracksPage();},'test-track'(){if(saveTrack()){mode='test';seasonRound=null;go('setup');}},
  'reset-setup'(){for(const [key,value] of Object.entries({topSpeed:335,downforce:65,brakes:70,suspension:55}))updateCar(key,value);garagePage();},'export-car':()=>exportCar(),
  'new-season'(){state.seasonLibrary||={};state.seasonLibrary[state.seasonId||'series-2026']=structuredClone(state.season);state.seasonId='series-'+Date.now();state.season={name:'Custom Series '+(Object.keys(state.seasonLibrary).length+1),rounds:[freshRound()],results:[]};save();seasonPage();},
  'add-round'(){if(state.season.rounds.length>=24){toast('Maximum 24 rounds per championship.');return;}state.season.rounds.push(freshRound());save();seasonPage();},
  'random-weather'(){state.season.rounds.forEach((r,i)=>{if(i>=state.season.results.length)r.weather=WEATHER[Math.floor(Math.random()*4)];});save();seasonPage();toast('New forecast for the remaining rounds.');},
  'season-race'(){seasonRound=state.season.results.length;mode='race';startRace({round:structuredClone(state.season.rounds[seasonRound])});},
  'reset-season'(){if(confirm('Reset all championship results? Your calendar and strategies will be kept.')){state.season.results=[];save();seasonPage();}},
  'export-data':()=>download('apex-paddock.json',JSON.stringify(state,null,2)),'import-data':()=>document.querySelector('#import-file').click()
};
const freshRound=()=>({track:state.selectedTrack,weather:'Clear',laps:3,pits:[{lap:2,tire:'hard'}]});
root.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;const d=b.dataset;unlockAudio();sound('click');
  if(d.nav){const leave=()=>{seasonRound=null;go(d.nav);};race?.resultsShown?afterRace(leave):leave();return;}if(d.mode){mode=d.mode;seasonRound=null;go('setup');return;}
  if(d.editorMode){studio.mode=d.editorMode;tracksPage();return;}if(d.editTrack){editTrack(state.tracks.find(t=>t.id===d.editTrack));tracksPage();return;}
  if(d.deleteTrack){const t=state.tracks.find(t=>t.id===d.deleteTrack);if(state.season.rounds.some(r=>r.track===t.id)){toast('This circuit is on your championship calendar. Remove that round first.');return;}if(confirm(`Delete ${t.name}? This cannot be undone.`)){state.tracks=state.tracks.filter(v=>v!==t);delete state.records[t.id];if(state.selectedTrack===t.id)state.selectedTrack=state.tracks[0].id;if(studio.editor?.id===t.id)editTrack(selectedTrack());save();tracksPage();}return;}
  if(d.weather){const slick=['soft','medium','hard'].includes(state.race.tire);state.race.weather=d.weather;const best=bestTire(d.weather);if(best)state.race.tire=best;else if(!slick)state.race.tire='medium';save();setupPage();return;}if(d.tire){state.race.tire=d.tire;save();setupPage();return;}
  if(d.ghostTrack){state.selectedTrack=d.ghostTrack;mode='ghost';go('setup');return;}
  if(d.deleteRound!==undefined){state.season.rounds.splice(Number(d.deleteRound),1);save();seasonPage();return;}
  if(d.addPit!==undefined){const r=state.season.rounds[Number(d.addPit)],lap=Array.from({length:Math.max(0,r.laps-1)},(_,i)=>i+2).find(n=>!r.pits.some(p=>p.lap===n));if(!lap){toast('No free pit laps. Stops start from lap 2.');return;}r.pits.push({lap,tire:'medium'});save();seasonPage();return;}
  if(d.removePit){const [i,j]=d.removePit.split(',').map(Number);state.season.rounds[i].pits.splice(j,1);save();seasonPage();return;}
  ACTIONS[d.action]?.();
});
root.addEventListener('input',e=>{const el=e.target,d=el.dataset;if(d.paint){updateCar(d.paint,el.value);drawGarage(document.querySelector('#garage-preview'),currentCar(),garageRotation);}if(d.group){const v=Number(el.value);el.closest('.field').querySelector('output').textContent=v+(d.unit||'');if(d.group==='editor')studio.editor[d.key]=v;else if(d.group==='car'){updateCar(d.key,v);document.querySelector('#stat-speed').textContent=currentCar().topSpeed;document.querySelector('#stat-downforce').textContent=currentCar().downforce+'%';}else if(state[d.group]){state[d.group][d.key]=v;save();}}});
root.addEventListener('change',e=>{const el=e.target,d=el.dataset;if(d.round!==undefined){const r=state.season.rounds[Number(d.round)];r[d.prop]=d.prop==='laps'?clamp(Math.floor(Number(el.value)||1),1,50):d.prop==='fuel'?clamp(Number(el.value)||5,5,100):el.value;r.pits=r.pits.filter(p=>p.lap<=r.laps);save();seasonPage();}if(d.pitRound!==undefined){const r=state.season.rounds[Number(d.pitRound)],p=r.pits[Number(d.pit)];if(d.prop==='lap'){const n=clamp(Math.floor(Number(el.value)||2),2,r.laps);if(r.pits.some((v,i)=>i!==Number(d.pit)&&v.lap===n)){toast('Only one pit stop per lap.');seasonPage();return;}p.lap=n;}else p.tire=el.value;save();seasonPage();}});
window.addEventListener('keydown',e=>{
  if(e.target.matches?.('input,select,textarea'))return;const key=e.key.length===1?e.key.toLowerCase():e.key;unlockAudio();if(key==='m'&&!e.repeat)toggleMute();
  if(page!=='racing'||race?.finished)return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ',...(race.splitScreen?['Enter','Backspace']:[])].includes(e.key))e.preventDefault();
  if(race.intro>0&&!e.repeat&&key!=='m'&&key!=='Escape'){skipIntro();keys.add(key);return;}
  if(key==='Escape'&&!e.repeat)pause();
  if(!e.repeat&&!race.paused){if(key==='w'||key===' '||key==='ArrowUp')tapPit(race.cars[race.splitScreen&&key==='ArrowUp'?1:0]);if(key==='b')requestPit(race,0);if(key==='c')cycleCamera(0);if(key==='f')rewind();if(key==='r')recover(race);if(race.splitScreen){if(key==='l')cycleCamera(1);if(key==='p')requestPit(race,1);if(key==='Backspace')recover(race,1);}}
  keys.add(key);
});
window.addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key));
window.addEventListener('pointerdown',e=>{unlockAudio();if(e.target.id==='touch-gas'&&race&&!race.paused)tapPit(race.cars[0]);},true);
const leave=()=>{clearInput();if(race&&!race.paused&&!race.finished)pause();};
window.addEventListener('blur',leave);document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
window.addEventListener('contextmenu',e=>{if(page==='racing')e.preventDefault();});
window.addEventListener('resize',()=>{if(page==='tracks')drawStudio();if(page==='garage')drawGarage(document.querySelector('#garage-preview'),currentCar(),garageRotation);if(page==='setup')drawMap(document.querySelector('#setup-map'),buildTrack(selectedTrack()));});
playMusic('menu');render();document.querySelector('#loading')?.remove();loadingDone();
