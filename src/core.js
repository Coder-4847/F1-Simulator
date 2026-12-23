export const TEAMS = [
  { name: 'Vantage Racing', short: 'VAN', color: '#ffc72e', secondary: '#24306b', drivers: ['You', 'Luca Moretti'] },
  { name: 'Corsa Rossa', short: 'COR', color: '#e8322f', secondary: '#ffffff', drivers: ['Enzo Ricci', 'Mateo Cruz'] },
  { name: 'Aether Motorsport', short: 'AET', color: '#2f9bff', secondary: '#f4f4ff', drivers: ['Noah Blake', 'Kai Tanaka'] },
  { name: 'Orion GP', short: 'ORI', color: '#8a4fe0', secondary: '#ffd23f', drivers: ['Alex Laurent', 'Oscar Berg'] },
  { name: 'Solstice Formula', short: 'SOL', color: '#1fae74', secondary: '#ffffff', drivers: ['Leo Fischer', 'Sam Okafor'] }
];
// Grip by condition. Every compound loses grip as the track gets wetter; the order
// between compounds changes, so tire choice matters but rain is never faster than dry.
export const TIRES = {
  soft: { color: '#ef615e', grip: 1.12, damp: .64, wet: .40, wear: 1.6 },
  medium: { color: '#f2cb55', grip: 1.04, damp: .66, wet: .44, wear: 1 },
  hard: { color: '#e8eee9', grip: .97, damp: .65, wet: .46, wear: .65 },
  intermediate: { color: '#79d17b', grip: .88, damp: .83, wet: .64, wear: 1.05 },
  wet: { color: '#7aaeff', grip: .82, damp: .76, wet: .75, wear: 1.2 }
};
export const WEATHER = ['Clear', 'Overcast', 'Light rain', 'Heavy rain'];
export const DEFAULT_POINTS = [[.18,.73,0],[.12,.51,0],[.18,.22,1],[.38,.13,5],[.57,.20,9],[.72,.13,8],[.88,.25,4],[.88,.48,1],[.73,.55,3],[.78,.75,7],[.61,.86,6],[.48,.73,2],[.34,.85,0]];
export const PRESETS = [
  { id: 'verdant', name: 'Verdant International', location: 'THE LAKE DISTRICT', points: DEFAULT_POINTS, width: 13 },
  { id: 'coastal', name: 'Costa Azure Circuit', location: 'THE MEDITERRANEAN COAST', points: [[.13,.48],[.13,.28],[.26,.15],[.75,.15],[.89,.29],[.75,.40],[.88,.65],[.74,.85],[.47,.72],[.29,.85],[.35,.54],[.13,.72]], width: 14 },
  { id: 'alpine', name: 'Alpine Ring', location: 'THE NORTHERN HIGHLANDS', points: [[.17,.46,1],[.2,.24,2],[.47,.13,16],[.8,.19,24],[.87,.47,15],[.65,.6,6],[.78,.82,12],[.48,.82,5],[.38,.52,0],[.15,.7,0]], width: 12 },
  { id: 'neon', name: 'Neon Bay Street Circuit', location: 'THE CITY AFTER DARK', points: [[.14,.72],[.14,.26],[.24,.13],[.46,.14],[.52,.28],[.66,.30],[.72,.15],[.86,.18],[.88,.44],[.72,.50],[.70,.66],[.87,.72],[.80,.87],[.52,.84],[.42,.68],[.32,.86],[.20,.86]], width: 13 }
];
export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
// Always below m: a tiny negative n would otherwise round up to m itself.
export const mod = (n, m) => { const r = ((n % m) + m) % m; return r >= m ? 0 : r; };
export function formatTime(t) { if (!Number.isFinite(t) || t <= 0) return '—:——.———'; return `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`; }
// A point is [x, z, height in meters, handle x, handle z, kerbs]. Everything after z is optional.
// Without a handle, the curve runs smoothly toward its neighbors.
export const KERBS=['Automatic','Both sides','None'];
export function makeTrack(points, width = 13, extra = {}) {
  const samples = [], count = points.length;
  const tangent=i=>{const p=points[mod(i,count)],a=points[mod(i-1,count)],b=points[mod(i+1,count)],own=Number.isFinite(p[3])&&Number.isFinite(p[4]);return [own?p[3]:(b[0]-a[0])/2,own?p[4]:(b[1]-a[1])/2,((b[2]||0)-(a[2]||0))/2];};
  for (let i = 0; i < count; i++) {
    const p=points[i],q=points[(i+1)%count],a=[p[0],p[1],p[2]||0],b=[q[0],q[1],q[2]||0],m=tangent(i),n=tangent(i+1);
    for(let j=0;j<32;j++) {
      const t=j/32,t2=t*t,t3=t2*t,v=[0,1,2].map(k=>(2*t3-3*t2+1)*a[k]+(t3-2*t2+t)*m[k]+(3*t2-2*t3)*b[k]+(t3-t2)*n[k]);
      samples.push({x:(v[0]-.5)*1250,z:(v[1]-.5)*1250,y:v[2],kerb:p[5]||0});
    }
  }
  let length=0;const total=samples.length;
  samples.forEach((p,i)=>{ const next=samples[(i+1)%total]; p.s=length; p.seg=Math.hypot(next.x-p.x,next.z-p.z); length+=p.seg; p.yaw=Math.atan2(next.x-p.x,next.z-p.z); });
  // Slope is rise over run; crest is how fast it changes (negative over a hilltop).
  samples.forEach((p,i)=>{const a=samples[mod(i-1,total)],b=samples[(i+1)%total];p.slope=(b.y-a.y)/Math.max(.1,a.seg+p.seg);});
  samples.forEach((p,i)=>{const a=samples[mod(i-3,total)],b=samples[(i+3)%total];p.crest=(b.slope-a.slope)/Math.max(1,mod(b.s-a.s,length));});
  return { samples, length, width, hilly:samples.some(p=>Math.abs(p.y)>.05), ...extra };
}
// The playable form of a saved circuit.
export const buildTrack=t=>makeTrack(t.points,t.width,{id:t.id,name:t.name,theme:t.theme,props:t.props||[],scenery:t.scenery});
export function atTrack(track, distance, offset=0) {
  const d=mod(distance,track.length), a=track.samples;
  let lo=0,hi=a.length-1;
  while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(a[mid].s<=d)lo=mid;else hi=mid-1;}
  const p=a[lo],q=a[(lo+1)%a.length],t=(d-p.s)/(p.seg||1);
  // Interpolate the tangent as well as the position. Using p.yaw for a whole
  // sample used to make the car and chase camera snap 32 times per spline.
  const yaw=p.yaw+angleDiff(q.yaw,p.yaw)*t;
  return {x:p.x+(q.x-p.x)*t+Math.cos(yaw)*offset,z:p.z+(q.z-p.z)*t-Math.sin(yaw)*offset,y:p.y+(q.y-p.y)*t,slope:p.slope+(q.slope-p.slope)*t,crest:p.crest,yaw,index:lo};
}
export function angleDiff(a,b){return Math.atan2(Math.sin(a-b),Math.cos(a-b));}
export function tireGrip(type, weather, wear=0){
  const t=TIRES[type]||TIRES.medium,base=weather==='Heavy rain'?t.wet:weather==='Light rain'?t.damp:t.grip;
  return base*(1-clamp(wear,0,100)*.004);
}
export function scoreSeason(results) { const pts=[25,18,15,12,10,8,6,4,2,1];const totals=Array(10).fill(0);results.forEach(r=>r.forEach((id,i)=>{if(id>=0&&id<10)totals[id]+=pts[i]||0;}));return totals; }
// Lap times are only comparable within one physics model.
export const PHYSICS_VERSION=4;
export function defaultState(){return {version:1,physics:PHYSICS_VERSION,view:{camera:'chase',quality:'auto',pixels:'classic',intro:true,line:true,autoGas:false},audio:{muted:false,volume:.8,music:.5},profile:{xp:0,races:0,wins:0,podiums:0,coached:false,daily:{last:'',streak:0}},tracks:structuredClone(PRESETS),selectedTrack:'verdant',car:{primary:'#ffc72e',secondary:'#24306b',accent:'#ffffff',number:27,pattern:'Split',rim:'#e8dcc0',finish:'Gloss',topSpeed:335,downforce:65,brakes:70,suspension:55},cars:{},race:{laps:3,weather:'Clear',tire:'medium',fuel:30,difficulty:50,damage:true,pitLap:0,pitTire:'hard'},season:{name:'2026 World Series',rounds:[{track:'verdant',weather:'Clear',laps:3,pits:[{lap:2,tire:'hard'}]},{track:'coastal',weather:'Light rain',laps:3,pits:[{lap:2,tire:'intermediate'}]},{track:'alpine',weather:'Overcast',laps:3,pits:[{lap:2,tire:'hard'}]}],results:[]},records:{}};}
