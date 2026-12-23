import * as T from '../vendor/three.js';
// Every texture is painted at load time, so the game ships no image files.
const cache=new Map();
export function canvasOf(w,h=w){const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')];}
function rng(seed){return ()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646;};}
function noiseField(size,cells,random){
  const g=Float32Array.from({length:cells*cells},random),out=new Float32Array(size*size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size*cells,v=y/size*cells,i=Math.floor(u),j=Math.floor(v),f=u-i,k=v-j,s=f*f*(3-2*f),t=k*k*(3-2*k);
    const a=g[(j%cells)*cells+i%cells],b=g[(j%cells)*cells+(i+1)%cells],c=g[((j+1)%cells)*cells+i%cells],d=g[((j+1)%cells)*cells+(i+1)%cells];
    out[y*size+x]=(a+(b-a)*s)*(1-t)+(c+(d-c)*s)*t;
  }return out;
}
function wrap(canvas,color=true,anisotropy=8){
  const t=new T.CanvasTexture(canvas);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=anisotropy;if(color)t.colorSpace=T.SRGBColorSpace;return t;
}
function build(name,make){if(!cache.has(name))cache.set(name,make());return cache.get(name);}
// A height function gives the color map and a matching normal map.
function surface(name,size,seed,height,paint,bump){
  return build(name,()=>{
    const random=rng(seed),layers=[4,16,64,128].map(c=>noiseField(size,c,random)),h=new Float32Array(size*size);
    for(let i=0;i<h.length;i++)h[i]=height(layers.map(l=>l[i]),random);
    const [a,ca]=canvasOf(size),[b,cb]=canvasOf(size),color=ca.createImageData(size,size),normal=cb.createImageData(size,size);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=y*size+x,rgb=paint(h[i],layers.map(l=>l[i]),random);
      color.data.set([rgb[0],rgb[1],rgb[2],255],i*4);
      const dx=(h[y*size+(x+1)%size]-h[y*size+(x+size-1)%size])*bump,dy=(h[((y+1)%size)*size+x]-h[((y+size-1)%size)*size+x])*bump;
      const l=Math.hypot(dx,dy,1);normal.data.set([(-dx/l*.5+.5)*255,(dy/l*.5+.5)*255,(1/l*.5+.5)*255,255],i*4);
    }
    ca.putImageData(color,0,0);cb.putImageData(normal,0,0);return {map:wrap(a),normalMap:wrap(b,false)};
  });
}
export const asphalt=()=>surface('asphalt',512,71,(l,r)=>l[3]*.35+l[2]*.25+r()*.5,(h,l,r)=>{const s=r()>.985?38:0,v=92+h*52+(l[0]-.5)*20+s;return [v,v*1.005,v*1.02];},1.6);
export const grass=()=>surface('grass',512,19,(l,r)=>l[1]*.3+l[3]*.5+r()*.45,(h,l)=>{const v=.62+h*.42+(l[0]-.5)*.25;return [92*v+l[1]*22,132*v,48*v];},1.8);
export const gravel=()=>surface('gravel',512,43,(l,r)=>l[3]*.7+r()*.55,(h,l)=>{const v=.62+h*.4+(l[0]-.5)*.12;return [206*v,184*v,146*v];},2.6);
export const ADS=['APEX','VOLTA','NORDIK','KESTREL','LUMEN','ORBITAL','SOLSTICE','AETHER'];
export const adBoards=()=>build('ads',()=>{
  const [c,x]=canvasOf(2048,128),colors=[['#101a14','#d8ff36'],['#f3f5ef','#d6362b'],['#0f3f8c','#ffffff'],['#f0b429','#171717'],['#ffffff','#0d6b4f'],['#5a2a86','#ffffff'],['#141414','#ff8a34'],['#0c93c4','#ffffff']];
  ADS.forEach((name,i)=>{
    x.fillStyle=colors[i][0];x.fillRect(i*256,0,256,128);x.fillStyle=colors[i][1];
    x.font='italic 800 62px "Barlow Condensed","Arial Narrow",Arial,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(name,i*256+128,62,226);
    x.fillRect(i*256+20,104,216,5);x.fillStyle='#00000040';x.fillRect(i*256,0,3,128);
  });
  return wrap(c);
});
export const crashBlocks=()=>build('blocks',()=>{
  const [c,x]=canvasOf(512,128);
  for(let i=0;i<4;i++){x.fillStyle=i%2?'#e9e9e4':'#c8281f';x.fillRect(i*128,0,128,128);const g=x.createLinearGradient(i*128,0,i*128+128,0);g.addColorStop(0,'#0006');g.addColorStop(.12,'#0000');g.addColorStop(.88,'#0000');g.addColorStop(1,'#0006');x.fillStyle=g;x.fillRect(i*128,0,128,128);}
  x.fillStyle='#0003';x.fillRect(0,60,512,6);return wrap(c);
});
export const armco=()=>build('armco',()=>{
  const [c,x]=canvasOf(256,128);
  for(let y=0;y<128;y++){const v=150+Math.sin(y/128*Math.PI*6)*42;x.fillStyle=`rgb(${v},${v+3},${v+6})`;x.fillRect(0,y,256,1);}
  x.fillStyle='#4a4f52';x.fillRect(0,0,9,128);for(let y=12;y<128;y+=26){x.fillStyle='#2d3032';x.beginPath();x.arc(18,y,3,0,7);x.fill();}
  return wrap(c);
});
export const fence=()=>build('fence',()=>{
  const [c,x]=canvasOf(128);x.strokeStyle='#aab2b6';x.lineWidth=2.4;
  for(let i=-128;i<=128;i+=16){x.beginPath();x.moveTo(i,0);x.lineTo(i+128,128);x.moveTo(i+128,0);x.lineTo(i,128);x.stroke();}
  return wrap(c);
});
export const checker=()=>build('checker',()=>{const [c,x]=canvasOf(128,32);for(let i=0;i<8;i++)for(let j=0;j<2;j++){x.fillStyle=(i+j)%2?'#141414':'#f2f2ee';x.fillRect(i*16,j*16,16,16);}return wrap(c);});
export const softDot=()=>build('dot',()=>{const [c,x]=canvasOf(64),g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'#fff');g.addColorStop(.4,'#ffffff90');g.addColorStop(1,'#fff0');x.fillStyle=g;x.fillRect(0,0,64,64);return wrap(c);});

const INK=hex=>{const v=parseInt(hex.slice(1),16);return ((v>>16&255)*.299+(v>>8&255)*.587+(v&255)*.114)>140?'#111411':'#f6f7f2';};
// Left half wraps the chassis (u around, v tail to nose), right half wraps a sidepod.
export function liveryTexture(car){
  const [c,x]=canvasOf(1024),{primary,secondary,accent,number=1,pattern='Split'}=car;
  x.fillStyle=primary;x.fillRect(0,0,1024,1024);
  // Canvas y runs nose (0) to tail (1024). Body u=.5 is the spine: x=256.
  const poly=(color,...p)=>{x.fillStyle=color;x.beginPath();p.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.fill();};
  poly(secondary,[0,0],[70,0],[92,1024],[0,1024]);poly(secondary,[512,0],[442,0],[420,1024],[512,1024]);
  if(pattern==='Stripes'){for(const s of [-1,1]){x.fillStyle=accent;x.fillRect(256+s*22-9,0,18,1024);}x.fillStyle=accent;x.fillRect(512,430,512,26);x.fillRect(512,470,512,12);}
  if(pattern==='Split'){poly(accent,[256,0],[420,0],[330,330],[256,470]);poly(accent,[92,1024],[92,720],[256,850],[420,720],[420,1024]);poly(secondary,[92,1024],[92,790],[256,920],[420,790],[420,1024]);poly(accent,[512,1024],[512,470],[768,560],[1024,470],[1024,1024]);poly(secondary,[512,1024],[512,800],[768,890],[1024,800],[1024,1024]);}
  if(pattern==='Chevron')for(let i=0;i<4;i++){const y=110+i*230;poly(i%2?accent:secondary,[92,y+110],[256,y],[420,y+110],[420,y+165],[256,y+55],[92,y+165]);poly(i%2?accent:secondary,[512,y],[768,y+90],[1024,y],[1024,y+50],[768,y+140],[512,y+50]);}
  if(pattern==='Solid'){x.fillStyle=accent;x.fillRect(92,0,328,26);x.fillRect(512,520,512,14);}
  const text=(s,px,py,size,rot,color,max)=>{x.save();x.translate(px,py);x.rotate(rot);x.fillStyle=color;x.font=`italic 800 ${size}px "Barlow Condensed","Arial Narrow",Arial,sans-serif`;x.textAlign='center';x.textBaseline='middle';x.fillText(s,0,0,max);x.restore();};
  x.fillStyle='#f6f7f2';x.beginPath();x.ellipse(256,235,46,58,0,0,7);x.fill();text(String(number),256,238,82,Math.PI,'#111411',80);
  for(const s of [-1,1]){text('APEX',256+s*105,650,62,-s*Math.PI/2,INK(primary),200);text(String(number),256+s*112,890,96,-s*Math.PI/2,INK(pattern==='Split'?secondary:primary),120);}
  for(const s of [-1,1])text('VOLTA',768+s*128,640,84,-s*Math.PI/2,INK(pattern==='Split'?accent:primary),300);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
}
