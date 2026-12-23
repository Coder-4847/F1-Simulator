// CrazyGames SDK v3 wrapper. The script tag exists only in the CrazyGames build, so the plain
// website never contacts them. Every call is safe when the SDK is missing or an ad blocker is on.
const listeners=new Set();
export const platform={sdk:null,adPlaying:false,muted:false,ready:false};
const attempt=f=>{try{return f();}catch(e){console.info('Platform call skipped',e?.message||e);}};
const notify=()=>{for(const f of listeners)f(platform);};
export const onPlatformChange=f=>listeners.add(f);
export async function initPlatform(){
  const sdk=globalThis.window?.CrazyGames?.SDK;platform.ready=true;if(!sdk)return;
  try{await Promise.race([sdk.init(),new Promise((_,no)=>setTimeout(()=>no(Error('timeout')),4000))]);if(sdk.environment==='disabled')return;platform.sdk=sdk;}catch(e){console.info('Running without the platform SDK',e?.message||e);return;}
  attempt(()=>sdk.game.loadingStart());
  const apply=s=>{platform.muted=Boolean(s?.muteAudio);notify();};attempt(()=>apply(sdk.game.settings));attempt(()=>sdk.game.addSettingsChangeListener(apply));
}
export const loadingDone=()=>attempt(()=>platform.sdk?.game.loadingStop());
let playing=false;
export function gameplay(on){if(on===playing)return;playing=on;attempt(()=>on?platform.sdk?.game.gameplayStart():platform.sdk?.game.gameplayStop());}
export const happyTime=()=>attempt(()=>platform.sdk?.game.happytime());
// Resolves true only when the ad finished. The game always continues either way.
export function showAd(type='midgame'){
  if(!platform.sdk||platform.adPlaying)return Promise.resolve(false);
  return new Promise(resolve=>{
    let settled=false;const end=ok=>{if(settled)return;settled=true;clearTimeout(guard);platform.adPlaying=false;notify();resolve(ok);},guard=setTimeout(()=>{if(!platform.adPlaying)end(false);},8000);
    const ok=attempt(()=>{platform.sdk.ad.requestAd(type,{adStarted(){platform.adPlaying=true;notify();},adFinished(){end(true);},adError(){end(false);}});return true;});if(!ok)end(false);
  });
}
// Progress follows a signed-in CrazyGames player between devices; everyone else uses this browser.
export function readSave(key){const cloud=platform.sdk&&attempt(()=>platform.sdk.data.getItem(key));if(cloud)return cloud;try{return localStorage.getItem(key);}catch{return null;}}
export function writeSave(key,text){
  if(platform.sdk&&text.length<900000)attempt(()=>platform.sdk.data.setItem(key,text));
  try{localStorage.setItem(key,text);return true;}catch{return Boolean(platform.sdk);}
}
