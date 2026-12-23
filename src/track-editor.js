import {makeTrack,clamp} from './core.js';
import {THEMES,PROPS} from './scenery.js';
export function segmentDistance(a,b,c,d){
  const cross=(p,q,r)=>(q.x-p.x)*(r.z-p.z)-(q.z-p.z)*(r.x-p.x);
  const x=cross(a,b,c),y=cross(a,b,d),u=cross(c,d,a),v=cross(c,d,b);
  if(x*y<0&&u*v<0)return 0;
  const point=(p,a,b)=>{const dx=b.x-a.x,dz=b.z-a.z,t=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);return Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t);};
  return Math.min(point(a,c,d),point(b,c,d),point(c,a,b),point(d,a,b));
}
export const LIMITS={nodes:60,height:40,handle:.45,props:80,grade:.14};
export function validPoint(p){
  return Array.isArray(p)&&p.length>=2&&p.length<=6&&p.slice(0,2).every(n=>Number.isFinite(n)&&n>=0&&n<=1)&&(p[2]==null||Number.isFinite(p[2])&&p[2]>=0&&p[2]<=LIMITS.height)
    &&(p[3]==null)===(p[4]==null)&&[p[3],p[4]].every(n=>n==null||Number.isFinite(n)&&Math.abs(n)<=LIMITS.handle)&&(p[5]==null||[0,1,2].includes(p[5]));
}
// The first problem with a layout, and where it is on the map, or null when it can be raced.
export function trackProblem(points,width){
  const fail=(message,...at)=>({message,at});
  if(!Array.isArray(points)||points.length<4||points.length>LIMITS.nodes||!points.every(validPoint))return fail('Use 4–60 valid control points inside the editor.');
  if(!Number.isFinite(width)||width<10||width>20)return fail('Track width must be between 10 and 20 meters.');
  const place=p=>({x:(p[0]-.5)*1250,z:(p[1]-.5)*1250});
  for(let i=0;i<points.length;i++){const q=points[(i+1)%points.length];if(Math.hypot(points[i][0]-q[0],points[i][1]-q[1])*1250<12)return fail('Move neighboring nodes at least 12 meters apart.',place(points[i]));}
  const track=makeTrack(points,width),a=track.samples,n=a.length;
  if(!Number.isFinite(track.length)||track.length<500)return fail('Make your circuit at least 500 meters long.');
  for(const p of a)if(Math.abs(p.x)>625||Math.abs(p.z)>625)return fail('The road leaves the map. Move this bend inward.',p);
  // Compare against bounding circles first; only nearby pairs need the exact distance.
  const reach=width+17;
  for(let i=0;i<n;i++)for(let j=i+2;j<n;j++){
    if(i===0&&j===n-1)continue;
    const gap=Math.hypot(a[i].x-a[j].x,a[i].z-a[j].z)-a[i].seg-a[j].seg;if(gap>reach){j+=Math.max(0,Math.floor((gap-reach)/45)-1);continue;}
    const distance=segmentDistance(a[i],a[(i+1)%n],a[j],a[(j+1)%n]);
    if(distance<.01)return fail('The circuit crosses itself. Move the crossing nodes before saving.',a[i],a[j]);
    const arc=Math.min(a[j].s-a[i].s,track.length-(a[j].s-a[i].s));
    if(arc>(width+16)*2&&distance<reach)return fail('Track sections are too close: leave room for both roads and barriers.',a[i],a[j]);
  }
  const steep=a.find(p=>Math.abs(p.slope)>LIMITS.grade);if(steep)return fail('This hill is too steep. Lower it or spread the climb over more road.',steep);
  return null;
}
export const validateTrack=(points,width)=>trackProblem(points,width)?.message||'';
export const TEMPLATES=[
  {name:'Speedway oval',width:16,points:[[.2,.32],[.38,.25],[.62,.25],[.8,.32],[.88,.5],[.8,.68],[.62,.75],[.38,.75],[.2,.68],[.12,.5]]},
  {name:'Twisty park',width:11,points:[[.2,.7,0],[.2,.42,0],[.3,.25,0],[.45,.32,0],[.47,.5,0],[.58,.55,0],[.64,.36,0],[.8,.3,0],[.84,.55,0],[.72,.74,0],[.45,.72,0]]},
  {name:'Mountain pass',width:12,theme:'alpine',points:[[.12,.62,0],[.14,.3,6],[.34,.16,16],[.55,.28,24],[.76,.14,32],[.9,.36,26],[.74,.52,17],[.88,.76,9],[.62,.86,4],[.46,.66,2],[.28,.82,0]]},
  {name:'Harbor sprint',width:13,theme:'coastal',points:[[.15,.75],[.15,.3],[.27,.17],[.5,.2],[.55,.4],[.72,.42],[.75,.2],[.88,.24],[.88,.66],[.76,.8],[.5,.66],[.32,.82]]}
];
// Compact text form of a circuit. Import checks everything, because codes come from other people.
const round=(n,k)=>Math.round(n*k)/k;
export function shareCode(t){
  const data=[1,t.name,t.width,t.theme||'',t.scenery==='none'?1:0,t.points.map(p=>{const q=p.map((v,i)=>v==null?null:i===2?round(v,10):round(v,1e4));while(q.length>2&&!q.at(-1))q.pop();return q;}),(t.props||[]).map(([k,x,z])=>[k,round(x,1e4),round(z,1e4)])];
  return 'APEX-'+btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(data)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
export function readCode(text){
  const code=String(text).trim().replace(/^.*APEX-/s,'');if(!code||code.length>20000)throw Error('Paste a full circuit code. It starts with APEX-');
  let data;try{data=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))));}catch{throw Error('This circuit code is incomplete or damaged.');}
  const [version,name,width,theme,bare,points,props]=Array.isArray(data)?data:[];
  if(version!==1||typeof name!=='string'||!Array.isArray(points)||!Array.isArray(props))throw Error('This circuit code is not supported.');
  const track=cleanTrack({name:name.slice(0,48)||'Shared circuit',width,theme,scenery:bare?'none':'auto',points,props});
  const problem=validateTrack(track.points,track.width);if(problem)throw Error(problem);return track;
}
// Keeps only known fields with safe values.
export function cleanTrack(t){
  return {...t,theme:Object.hasOwn(THEMES,t.theme||'')?t.theme:undefined,scenery:t.scenery==='none'?'none':'auto',props:(Array.isArray(t.props)?t.props:[]).filter(p=>Array.isArray(p)&&Object.hasOwn(PROPS,p[0])&&Number.isFinite(p[1])&&Number.isFinite(p[2])&&p[1]>=-.2&&p[1]<=1.2&&p[2]>=-.2&&p[2]<=1.2).slice(0,LIMITS.props).map(p=>p.slice(0,3))};
}
export function insertionIndex(points,width,point){
  const a=makeTrack(points,width).samples,p={x:(point[0]-.5)*1250,z:(point[1]-.5)*1250};let best=Infinity,index=0;
  a.forEach((v,i)=>{const d=segmentDistance(p,p,v,a[(i+1)%a.length]);if(d<best){best=d;index=Math.floor(i/32)+1;}});return index;
}
