import * as T from '../vendor/three.js';
// Every texture is painted at load time, so the game ships no image files.
const cache=new Map(),FONT='"Jersey 10","Arial Narrow",Arial,sans-serif';
export function canvasOf(w,h=w){const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')];}
function rng(seed){return ()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646;};}
function wrap(canvas){
  const t=new T.CanvasTexture(canvas);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.NearestFilter;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=4;t.colorSpace=T.SRGBColorSpace;return t;
}
function build(name,make){if(!cache.has(name))cache.set(name,make());return cache.get(name);}
// Ground textures are 64 pixels wide with a handful of tones, laid out in clumps.
function pixels(name,seed,tones,{clump=4,mix=.5,flecks=[]}={}){
  return build(name,()=>{
    const [c,x]=canvasOf(64),r=rng(seed),n=64/clump,cells=Float32Array.from({length:n*n},r);
    for(let j=0;j<64;j++)for(let i=0;i<64;i++){const v=cells[Math.floor(j/clump)*n+Math.floor(i/clump)]*mix+r()*(1-mix);x.fillStyle=tones[Math.min(tones.length-1,Math.floor(v*tones.length))];x.fillRect(i,j,1,1);}
    for(const [color,count,w,h] of flecks)for(let k=0;k<count;k++){x.fillStyle=color;x.fillRect(Math.floor(r()*64),Math.floor(r()*64),w,h);}
    return {map:wrap(c)};
  });
}
export const asphalt=()=>pixels('asphalt',71,['#6b6b76','#72727d','#777783','#7d7d88'],{clump:8,mix:.45,flecks:[['#8b8b96',26,1,1],['#5f5f6a',30,2,1]]});
export const grass=()=>pixels('grass',19,['#4f9440','#59a046','#63aa49','#6db44e'],{clump:8,mix:.6,flecks:[['#86c75a',40,1,2],['#468638',46,1,2]]});
export const gravel=()=>pixels('gravel',43,['#d8b77c','#e0c088','#e6c994','#ecd2a0'],{clump:4,mix:.4,flecks:[['#c4a068',50,1,1],['#f6e2b8',36,1,1]]});
export const water=()=>pixels('water',57,['#ffffff','#f4f8fa','#e6eef4','#f8fbfd'],{clump:16,mix:.8,flecks:[['#d2e2ec',26,7,1],['#ffffff',16,5,1]]});
export const ADS=['APEX','VOLTA','NORDIK','KESTREL','LUMEN','ORBITAL','SOLSTICE','AETHER'];
export const adBoards=()=>build('ads',()=>{
  const [c,x]=canvasOf(1024,64),colors=[['#2a1f5c','#ffd23f'],['#fff6df','#e23d3d'],['#1f5fd0','#ffffff'],['#ffc72e','#2a1f3c'],['#ffffff','#16906a'],['#8a35c4','#ffffff'],['#26202e','#ff8a34'],['#18a5cf','#ffffff']];
  ADS.forEach((name,i)=>{x.fillStyle=colors[i][0];x.fillRect(i*128,0,128,64);x.fillStyle=colors[i][1];x.font=`52px ${FONT}`;x.textAlign='center';x.textBaseline='middle';x.fillText(name,i*128+64,30,116);x.fillRect(i*128+8,54,112,4);x.fillStyle='#00000050';x.fillRect(i*128,0,2,64);});
  return wrap(c);
});
export const nameBoard=(text,back,ink)=>build('name'+text+back,()=>{const [c,x]=canvasOf(192,32);x.fillStyle=back;x.fillRect(0,0,192,32);x.fillStyle=ink;x.font=`30px ${FONT}`;x.textAlign='center';x.textBaseline='middle';x.fillText(text,96,16,184);return wrap(c);});
export const crashBlocks=()=>build('blocks',()=>{const [c,x]=canvasOf(64,16);for(let i=0;i<4;i++){x.fillStyle=i%2?'#fff6e6':'#e0392f';x.fillRect(i*16,0,16,16);x.fillStyle='#00000040';x.fillRect(i*16,0,1,16);}x.fillStyle='#0003';x.fillRect(0,8,64,1);return wrap(c);});
export const armco=()=>build('armco',()=>{const [c,x]=canvasOf(32,16);['#dfe5ea','#f4f7f9','#c3ccd4','#98a4b0','#cfd7de','#eef2f5','#b4bfc9','#8a96a3'].forEach((v,i)=>{x.fillStyle=v;x.fillRect(0,i*2,32,2);});x.fillStyle='#5c6772';x.fillRect(0,0,2,16);return wrap(c);});
export const fence=()=>build('fence',()=>{const [c,x]=canvasOf(16);x.fillStyle='#c6d0d8';for(let i=0;i<16;i++){x.fillRect(i,i,1,1);x.fillRect(15-i,i,1,1);}return wrap(c);});
export const checker=()=>build('checker',()=>{const [c,x]=canvasOf(16,4);for(let i=0;i<8;i++)for(let j=0;j<2;j++){x.fillStyle=(i+j)%2?'#1c1a26':'#ffffff';x.fillRect(i*2,j*2,2,2);}return wrap(c);});
// Lit office windows for the night skyline.
export const windows=()=>build('windows',()=>{const [c,x]=canvasOf(32,64),r=rng(23);x.fillStyle='#1a1438';x.fillRect(0,0,32,64);for(let j=2;j<62;j+=8)for(let i=2;i<30;i+=8){if(r()<.5)continue;x.fillStyle=['#ffd76a','#ff7ad9','#6ae4ff','#fff1c0'][Math.floor(r()*4)];x.fillRect(i,j,4,5);}const t=wrap(c);t.anisotropy=1;return t;});
// Particles are small stepped discs rather than soft blobs.
export const softDot=()=>build('dot',()=>{const [c,x]=canvasOf(8);x.fillStyle='#fff';for(const [a,b,w,h] of [[2,0,4,8],[0,2,8,4],[1,1,6,6]])x.fillRect(a,b,w,h);const t=wrap(c);t.wrapS=t.wrapT=T.ClampToEdgeWrapping;return t;});

const INK=hex=>{const v=parseInt(hex.slice(1),16);return ((v>>16&255)*.299+(v>>8&255)*.587+(v&255)*.114)>140?'#111411':'#f6f7f2';};

// Three zones around the car: chassis (0-.36), engine cover (.36-.56) and sidepods (.56-1). Canvas y runs nose to tail.
export function liveryTexture(car,size=256){
  const [c,x]=canvasOf(size),{primary,secondary,accent,number=1,pattern='Split'}=car,Y=z=>(2.85-z)/5.25*1024;x.scale(size/1024,size/1024);
  x.fillStyle=primary;x.fillRect(0,0,1024,1024);
  const zone=(a,b,draw)=>{x.save();x.beginPath();x.rect(a,0,b-a,1024);x.clip();x.translate((a+b)/2,0);draw((b-a)/2);x.restore();};
  const area=(color,...p)=>{x.fillStyle=color;x.beginPath();p.forEach((q,i)=>q.length===2?(i?x.lineTo(...q):x.moveTo(...q)):x.quadraticCurveTo(...q));x.fill();};
  const both=f=>{f(1);f(-1);};
  // Unlockable patterns cover the whole car and are drawn under the panel edges.
  const cells=(size,draw)=>{for(let j=0;j*size<1080;j++)for(let i=0;i*size<1080;i++)draw(i*size,j*size,i,j);};
  if(pattern==='Checker')cells(46,(a,b,i,j)=>{if((i+j)%2&&b>420){x.fillStyle=accent;x.globalAlpha=Math.min(1,(b-420)/420);x.fillRect(a,b,46,46);}});x.globalAlpha=1;
  if(pattern==='Waves')for(let k=0;k<9;k++){x.strokeStyle=k%2?accent:secondary;x.lineWidth=20;x.beginPath();for(let a=0;a<=1024;a+=16){const y=170+k*104+Math.sin(a/1024*Math.PI*10)*30;a?x.lineTo(a,y):x.moveTo(a,y);}x.stroke();}
  if(pattern==='Camo'){const r=rng(37+Number(number));for(let k=0;k<150;k++){x.fillStyle=k%3===0?accent:secondary;const a=r()*1024,b=r()*1024;x.beginPath();for(let q=0;q<9;q++){const t=q/9*Math.PI*2,d=24+r()*46;q?x.lineTo(a+Math.cos(t)*d,b+Math.sin(t)*d*.7):x.moveTo(a+Math.cos(t)*d,b+Math.sin(t)*d*.7);}x.fill();}}
  if(pattern==='Hex')cells(58,(a,b,i,j)=>{const p=a+(j%2)*29,f=b/1024;x.beginPath();for(let q=0;q<6;q++){const t=(q+.5)/6*Math.PI*2;x.lineTo(p+Math.cos(t)*30*f,b+Math.sin(t)*30*f);}x.fillStyle=(i*7+j*3)%5===0?accent:secondary;x.fill();});
  if(pattern==='Bolt')for(const a of [185,470,797])for(const s of [-1,1])area(s>0?accent:secondary,[a+s*20,60],[a+s*92,330],[a+s*50,350],[a+s*120,640],[a+s*70,660],[a+s*128,1010],[a+s*14,600],[a+s*52,580],[a+s*4,300],[a+s*40,290]);
  zone(0,370,h=>{
    if(pattern==='Split'){both(s=>area(accent,[0,0],[s*h,0],[s*h,Y(1.9)],[s*70,Y(1.5),s*34,Y(.62)],[0,Y(.62)]));both(s=>area(secondary,[s*h,0],[s*h,1024],[s*112,1024],[s*108,Y(.6),s*h,Y(1.75)]));}
    else both(s=>area(secondary,[s*h,Y(2.3)],[s*h,1024],[s*118,1024],[s*118,Y(1),s*h,Y(2.3)]));
    if(pattern==='Stripes')both(s=>{x.fillStyle=accent;x.fillRect(s*24-9,0,18,Y(.6));});
    if(pattern==='Chevron')for(let i=0;i<4;i++){const y=60+i*105;both(s=>area(i%2?secondary:accent,[0,y],[s*h,y+90],[s*h,y+130],[0,y+40]));}
    if(pattern==='Solid'){x.fillStyle=accent;x.fillRect(-h,0,h*2,30);}
  });
  zone(370,570,h=>{
    if(pattern==='Split'){both(s=>area(accent,[0,Y(-.4)],[s*h,Y(-.4)],[s*h,Y(-.6)],[s*40,Y(-.8),0,Y(-1.05)]));both(s=>area(secondary,[0,Y(-1.75)],[s*h,Y(-1.45)],[s*h,1024],[0,1024]));}
    if(pattern==='Stripes'){x.fillStyle=accent;x.fillRect(-13,0,26,1024);}
    if(pattern==='Chevron')for(let i=0;i<2;i++){const y=Y(-1.15)+i*90;both(s=>area(i%2?accent:secondary,[0,y],[s*h,y+60],[s*h,y+95],[0,y+35]));}
    if(pattern==='Solid'){x.fillStyle=accent;x.fillRect(-h,Y(-2.02),h*2,18);}
  });
  zone(570,1024,h=>{
    both(s=>area(secondary,[s*h,0],[s*h,1024],[s*165,1024],[s*165,0]));
    if(pattern==='Split'){both(s=>area(accent,[s*h,Y(-.62)],[s*60,Y(-.85),0,Y(-.95)],[0,1024],[s*h,1024]));both(s=>area(secondary,[s*h,Y(-1.02)],[s*60,Y(-1.2),0,Y(-1.3)],[0,1024],[s*h,1024]));}
    if(pattern==='Stripes')both(s=>{x.fillStyle=accent;x.fillRect(s*44-12,0,24,1024);});
    if(pattern==='Chevron')for(let i=0;i<2;i++){const y=Y(-.75)+i*110;both(s=>area(i%2?accent:secondary,[0,y],[s*h,y+80],[s*h,y+130],[0,y+50]));}
    if(pattern==='Solid')both(s=>area(accent,[s*h,Y(-1.25)],[0,Y(-1.4)],[0,Y(-1.46)],[s*h,Y(-1.31)]));
  });
  const text=(s,px,py,high,rot,color,long,max)=>{x.save();x.translate(px,py);x.rotate(rot);x.scale(long,1);x.fillStyle=color;x.font=`${high*1.25}px ${FONT}`;x.textAlign='center';x.textBaseline='middle';x.fillText(s,0,0,max);x.restore();};
  x.fillStyle='#f6f7f2';x.beginPath();x.ellipse(185,Y(1.42),44,46,0,0,7);x.fill();text(String(number),185,Y(1.42)+3,70,Math.PI,'#111411',.95,76);
  for(const s of [-1,1]){
    if(size>256)text('LUMEN',185+s*82,Y(.98),40,-s*Math.PI/2,INK(pattern==='Split'?secondary:primary),.8);
    text(String(number),470+s*46,Y(-1.16),78,-s*Math.PI/2,INK(primary),.8,110);
    text('VOLTA',797+s*103,Y(-.28),100,-s*Math.PI/2,INK(primary),.62);
    text('APEX',797+s*42,Y(-.3),50,-s*Math.PI/2,INK(primary),.7);
  }
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.magFilter=T.NearestFilter;t.anisotropy=4;return t;
}
