import {clamp} from './core.js';
import {Music} from './music.js';
// All sound is synthesized with Web Audio, so there are no audio files to download or license.
let ctx=null,master,bus,noise,rig=null,music=null,tune=null,quietMusic=false,settings={muted:false,volume:.8,music:.5},blocked=false;
const param=(p,v,t=.05)=>p.setTargetAtTime(v,ctx.currentTime,t);
const gain=(v,to)=>{const g=ctx.createGain();g.gain.value=v;g.connect(to);return g;};
const filter=(type,f,q,to)=>{const n=ctx.createBiquadFilter();n.type=type;n.frequency.value=f;n.Q.value=q;n.connect(to);return n;};
function level(){if(!ctx)return;param(master.gain,settings.muted||blocked?0:settings.volume*.9,.03);param(music.out.gain,(settings.music??.5)*(tune==='race'?.62:.9)*(quietMusic?.3:1),.12);}
// Chooses the background tune: 'menu', 'race' or null.
export function playMusic(name,quiet=false){if(tune===name&&quiet===quietMusic)return;tune=name;quietMusic=quiet;if(ctx){music.play(name);level();}}
export function configureAudio(next){settings={...settings,...next};level();}
// Silences everything for ads or a muted platform without changing the player's own setting.
export function blockAudio(on){blocked=on;level();}
export function unlockAudio(){
  if(!ctx){
    const Context=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Context)return;
    try{ctx=new Context({latencyHint:'interactive'});}catch{return;}
    const limit=ctx.createDynamicsCompressor();limit.threshold.value=-14;limit.ratio.value=6;limit.connect(ctx.destination);master=gain(0,limit);bus=gain(1,master);
    noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);const d=noise.getChannelData(0);let low=0;for(let i=0;i<d.length;i++){const w=Math.random()*2-1;low=low*.6+w*.4;d[i]=w*.6+low*.6;}
    music=new Music(ctx,gain(0,master),noise);music.play(tune);
    level();
  }
  if(ctx.state==='suspended')ctx.resume().catch(()=>{});
}
const hiss=(to,rate=1)=>{const s=ctx.createBufferSource();s.buffer=noise;s.loop=true;s.playbackRate.value=rate;s.connect(to);s.start(0,Math.random()*2);return s;};
function tone(freq,length,{type='sine',volume=.2,to=null,slide=1,delay=0}={}){
  const t=ctx.currentTime+delay,o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);if(slide!==1)o.frequency.exponentialRampToValueAtTime(freq*slide,t+length);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(volume,t+.006);g.gain.exponentialRampToValueAtTime(.0008,t+length);o.connect(g);g.connect(to||bus);o.start(t);o.stop(t+length+.02);
}
function burst(length,{freq=800,q=.7,volume=.4,type='lowpass',delay=0,rate=1}={}){
  const t=ctx.currentTime+delay,s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=noise;s.playbackRate.value=rate;g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.0008,t+length);g.connect(bus);s.connect(filter(type,freq,q,g));s.start(t,Math.random()*2);s.stop(t+length+.02);
}
export function sound(name){
  if(!ctx||settings.muted||blocked)return;
  switch(name){
    case'click':tone(620,.05,{type:'triangle',volume:.1,slide:.7});break;
    case'light':tone(440,.22,{type:'square',volume:.09});break;
    case'go':tone(880,.55,{type:'square',volume:.11});break;
    case'lap':[660,880].forEach((f,i)=>tone(f,.2,{type:'triangle',volume:.15,delay:i*.09}));break;
    case'record':[523,659,784,1047].forEach((f,i)=>tone(f,.32,{type:'triangle',volume:.16,delay:i*.1}));break;
    case'unlock':[392,523,659,784,1047].forEach((f,i)=>tone(f,.45,{type:'triangle',volume:.13,delay:i*.08}));break;
    case'gun':for(let i=0;i<9;i++)tone(150+i*4,.03,{type:'sawtooth',volume:.1,delay:i*.034});break;
    case'radio':tone(1250,.05,{type:'square',volume:.05});tone(1650,.06,{type:'square',volume:.05,delay:.06});burst(.16,{freq:2400,q:1.5,volume:.05,type:'bandpass',delay:.1});break;
    case'perfect':[784,988,1175,1568].forEach((f,i)=>tone(f,.16,{type:'square',volume:.08,delay:i*.06}));break;
    case'good':[659,880].forEach((f,i)=>tone(f,.16,{type:'square',volume:.08,delay:i*.08}));break;
    case'slow':[330,247].forEach((f,i)=>tone(f,.25,{type:'square',volume:.08,delay:i*.12}));break;
    case'sector':tone(1047,.08,{type:'square',volume:.05});break;
    case'rewind':tone(1400,1.6,{type:'sawtooth',volume:.05,slide:.18});burst(1.7,{freq:1800,q:2,volume:.12,type:'bandpass',rate:1.8});break;
    case'boost':burst(.7,{freq:900,q:1,volume:.3,type:'bandpass'});tone(190,.6,{type:'sawtooth',volume:.09,slide:2.6});break;
    case'horn':[311,392].forEach(f=>tone(f,.75,{type:'sawtooth',volume:.05}));break;
  }
}
// The combustion note: a pulse wave with strong odd harmonics, driven through soft clipping.
function engineVoice(to,rich){
  const real=new Float32Array(24),imag=new Float32Array(24);for(let n=1;n<24;n++)imag[n]=(n%2?1:.55)*Math.pow(n,-.85)*(n%3===0?1.35:1);
  const out=gain(0,to),tone=filter('lowpass',900,.8,out),drive=ctx.createWaveShaper(),curve=new Float32Array(257);for(let i=0;i<257;i++)curve[i]=Math.tanh((i/128-1)*2.6);drive.curve=curve;drive.connect(tone);
  const wave=ctx.createPeriodicWave(real,imag),oscs=(rich?[[1,.5],[.5,.42],[1.006,.28],[2.01,.12]]:[[1,.55],[.5,.4]]).map(([k,v])=>{const o=ctx.createOscillator();o.setPeriodicWave(wave);o.connect(gain(v,drive));o.start();return [o,k];});
  let stops=oscs.map(([o])=>o),breath=null;if(rich){breath=gain(0,out);stops.push(hiss(filter('bandpass',1900,.9,breath)));}
  return {set(hz,volume,bright,throttle){for(const [o,k] of oscs)param(o.frequency,hz*k,.022);param(out.gain,volume,.05);param(tone.frequency,bright,.05);if(breath)param(breath.gain,.05+throttle*.22,.06);},stop(){for(const s of stops)s.stop();out.disconnect();}};
}
export const engineNote=speed=>{const v=Math.abs(speed),gear=Math.min(8,Math.floor(v/12)+1),floor=gear===1?.32:.6;return {gear,revs:clamp(floor+(1-floor)*(v-(gear-1)*12)/(gear===8?22:12),.3,1.04)};};
function startRig(){
  const out=gain(1,bus),loop=(type,f,q,rate=1)=>{const g=gain(0,out),n=filter(type,f,q,g),s=hiss(n,rate);return {g,n,s};};
  const crowd=gain(0,out),voices=[[420,1.1,.8],[900,1.4,1],[1500,1.6,.7],[2600,1.2,.35]].map(([f,q,v],i)=>{const g=gain(v,crowd),s=hiss(filter('bandpass',f,q,g),.8+i*.13),o=ctx.createOscillator(),d=gain(v*.35,g.gain);o.frequency.value=.7+i*.63;o.connect(d);o.start();return [s,o];}).flat();
  const rivals=[0,1,2].map(()=>{const pan=ctx.createStereoPanner?ctx.createStereoPanner():gain(1,out);if(pan.pan)pan.connect(out);return {pan,voice:engineVoice(pan,false),id:null,range:0};});
  return {out,engine:engineVoice(out,true),rivals,crowd,voices,squeal:loop('bandpass',1150,7),slide:loop('bandpass',620,1.6),wind:loop('highpass',900,.4,.7),ground:loop('lowpass',240,.8,.6),rain:loop('highpass',2600,.3),revs:.3,count:4,gear:1};
}
export function stopRace(){if(!rig)return;const r=rig;rig=null;param(r.out.gain,0,.06);setTimeout(()=>{r.engine.stop();for(const v of r.rivals)v.voice.stop();for(const s of [...r.voices,r.squeal.s,r.slide.s,r.wind.s,r.ground.s,r.rain.s])s.stop();r.out.disconnect();},350);}
export function raceAudio(race,dt,onboard=false){
  if(!ctx||ctx.state!=='running')return;rig||=startRig();
  const r=rig,c=race.cars[0],v=Math.abs(c.speed),quiet=race.paused||race.podium?0:1,gas=c.throttle||0;
  param(r.out.gain,race.paused?0:1,.05);
  if(!race.paused){const n=Math.ceil(race.countdown);if(race.intro<=0||!race.intro){if(race.countdown>0&&n<r.count)sound('light');if(race.countdown<=0&&r.count>0&&race.elapsed<1)sound('go');r.count=race.countdown>0?n:0;}}
  // Revs chase the wheel speed; on the grid the driver holds the throttle.
  const note=engineNote(v),want=race.countdown>0?.42+(race.throttleHeld?.28:0)+Math.sin(race.countdown*9)*.02:c.pit?.phase==='box'?.32:note.revs+(c.wheelspin||0)*.12;
  if(note.gear!==r.gear){if(note.gear>r.gear&&gas>.5)burst(.07,{freq:1500,volume:.16});r.gear=note.gear;}
  r.revs+=(want-r.revs)*(1-Math.exp(-dt*16));const hz=78+r.revs*r.revs*330;
  r.engine.set(hz,quiet*(c.finished?.05:(onboard?.2:.15)*(.55+gas*.45)),600+r.revs*1500+gas*(onboard?2600:1700),gas);
  const near=race.cars.filter(o=>o!==c&&o.world&&!o.retired).map(o=>({o,range:Math.hypot(o.world.x-c.world.x,o.world.z-c.world.z)})).sort((a,b)=>a.range-b.range).slice(0,3);
  r.rivals.forEach((slot,i)=>{const n=near[i];if(!n||n.range>150){slot.voice.set(120,0,500,0);slot.id=null;return;}
    const closing=slot.id===n.o.id&&dt>0?clamp((slot.range-n.range)/dt,-90,90):0;slot.id=n.o.id;slot.range=n.range;const e=engineNote(n.o.speed).revs,dx=n.o.world.x-c.world.x,dz=n.o.world.z-c.world.z;
    if(slot.pan.pan)param(slot.pan.pan,clamp((dx*Math.cos(c.heading)-dz*Math.sin(c.heading))/16,-.85,.85));slot.voice.set((74+e*e*320)*(1+closing/340),quiet*.17/(1+n.range*.16),500+2300/(1+n.range*.05),1);});
  const paved=!c.surface||c.surface==='asphalt'||c.surface==='curb',rain=race.weather==='Heavy rain'?1:race.weather==='Light rain'?.5:0,slip=clamp((Math.abs(c.slip||0)-.07)*4+(c.lockup||0)+(c.wheelspin||0)*.5,0,1)*(v>5&&paved?1:0)*(1-rain*.75);
  param(r.squeal.g.gain,quiet*slip*.14);param(r.squeal.n.frequency,950+v*5);param(r.slide.g.gain,quiet*slip*.12);
  param(r.wind.g.gain,quiet*clamp(v/95,0,1)**2*(onboard?.12:.07));
  param(r.ground.g.gain,quiet*(c.surface==='gravel'?.6:c.surface==='grass'?.35:c.surface==='curb'?.5:0)*clamp(v/18,0,1));param(r.ground.n.frequency,c.surface==='curb'?90+v*2.2:300);
  param(r.rain.g.gain,quiet*rain*.085);
  // The crowd swells near a grandstand, on overtakes, and at the start and finish.
  const cheer=race.cheer||0;param(r.crowd.gain,race.paused?0:(.012+cheer*cheer*.2)*clamp(1.15-(race.standRange??200)/260,.12,1)*(race.podium?1.6:1),.25);
  if(cheer>.7&&(r.horn=(r.horn||0)-dt)<0){r.horn=2.5+Math.random()*6;if(Math.random()<.6)sound('horn');}
  if(c.thud){const k=clamp(c.thud/18,.12,1);burst(.28,{freq:320+k*500,volume:k*.9});tone(74,.22,{volume:k*.5,slide:.5});c.thud=0;}
  if(c.boosting&&!r.boosting)sound('boost');r.boosting=c.boosting;
  if(c.pit?.phase==='box'&&c.pit.time<2.2){r.gun=(r.gun||0)-dt;if(r.gun<0){sound('gun');r.gun=.85;}}else r.gun=0;
}
