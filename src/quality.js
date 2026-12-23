// Rendering tiers. "auto" starts from a guess about the GPU and only ever steps down.
export const TIERS={
  low:{ratio:.9,shadow:0,reach:0,post:false,mirror:false,crowd:.35,trees:.55,particles:.4,glossy:false},
  medium:{ratio:1.25,shadow:1024,reach:42,post:false,mirror:false,crowd:.7,trees:.85,particles:.75,glossy:false},
  high:{ratio:1.6,shadow:2048,reach:62,post:true,mirror:true,crowd:.95,trees:1,particles:1,glossy:true}
};
export const QUALITY=[['auto','Automatic'],['low','Low'],['medium','Medium'],['high','High']];
const ORDER=['low','medium','high'];
let learned=null,software=false;
export const softwareOnly=()=>software;
export function chooseTier(setting,gl,split){
  const cap=t=>split&&t==='high'?'medium':t;
  if(TIERS[setting])return cap(setting);
  if(learned)return cap(learned);
  const info=gl.getExtension('WEBGL_debug_renderer_info'),name=String(gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER));
  if(/swiftshader|llvmpipe|software|basic render/i.test(name)){software=true;learned='low';}
  else if(matchMedia('(pointer:coarse)').matches||/intel.*(hd|uhd)|mali|adreno [2-6]|powervr/i.test(name))learned='medium';
  else learned='high';
  return cap(learned);
}
// Watches real frame times. Returns a cheaper tier, a smaller resolution scale, or null.
export class Governor{
  constructor(tier,automatic,scale=1){this.tier=tier;this.automatic=automatic;this.scale=scale;this.reset();}
  reset(){this.total=0;this.count=0;this.wait=45;}
  frame(ms){
    if(!this.automatic||ms>400)return null;if(this.wait>0){this.wait--;return null;}
    this.total+=ms;if(++this.count<75)return null;const mean=this.total/this.count;this.reset();this.wait=10;
    if(mean<21)return null;
    if(this.scale>.8||this.tier==='low'&&this.scale>.6){this.scale=Math.max(.6,this.scale*(mean>33?.75:.87));return {scale:this.scale};}
    const k=ORDER.indexOf(this.tier);if(k<=0)return null;this.tier=learned=ORDER[k-1];this.scale=1;return {tier:this.tier};
  }
}
