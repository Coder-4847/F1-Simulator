// The picture is always drawn at a low resolution, so tiers only change how much is in it.
export const TIERS={
  low:{shadow:0,reach:0,mirror:false,crowd:.4,trees:.6,particles:.5},
  medium:{shadow:1024,reach:42,mirror:false,crowd:.75,trees:.9,particles:.8},
  high:{shadow:2048,reach:66,mirror:true,crowd:1,trees:1,particles:1}
};
export const QUALITY=[['auto','Automatic'],['low','Low'],['medium','Medium'],['high','High']];
// Lines of vertical resolution.
export const PIXELS=[['chunky','Chunky'],['classic','Classic'],['fine','Fine']];
const LINES={chunky:180,classic:260,fine:380};
export function pixelSize(height,setting){return Math.max(1,Math.round(height/(LINES[setting]||LINES.classic)));}
const ORDER=['low','medium','high'];
let learned=null;
export function chooseTier(setting,gl,split){
  const cap=t=>split&&t==='high'?'medium':t;
  if(TIERS[setting])return cap(setting);if(learned)return cap(learned);
  const info=gl.getExtension('WEBGL_debug_renderer_info'),name=String(gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER));
  learned=/swiftshader|llvmpipe|software|basic render/i.test(name)?'low':matchMedia('(pointer:coarse)').matches||/intel.*(hd|uhd)|mali|adreno [2-6]|powervr/i.test(name)?'medium':'high';return cap(learned);
}
// Watches real frame times and returns a cheaper tier when frames stay slow.
export class Governor{
  constructor(tier,automatic){this.tier=tier;this.automatic=automatic;this.reset();}
  reset(){this.total=0;this.count=0;this.wait=45;}
  frame(ms){
    if(!this.automatic||ms>400)return null;if(this.wait>0){this.wait--;return null;}
    this.total+=ms;if(++this.count<75)return null;const mean=this.total/this.count,k=ORDER.indexOf(this.tier);this.reset();if(mean<21||k<=0)return null;this.tier=learned=ORDER[k-1];return {tier:this.tier};
  }
}
