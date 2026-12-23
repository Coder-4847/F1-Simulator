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
const FONT='"Barlow Condensed","Arial Narrow",Arial,sans-serif';
// Tire lettering and compound stripes, tinted by the tire color.
export const sidewall=()=>build('sidewall',()=>{
  const [c,x]=canvasOf(1024,96);x.fillStyle='#fff';x.fillRect(0,0,1024,96);x.globalCompositeOperation='destination-out';x.fillRect(0,0,1024,96);x.globalCompositeOperation='source-over';
  x.font=`italic 800 78px ${FONT}`;x.textAlign='center';x.textBaseline='middle';x.fillText('VOLTA',190,50,230);x.fillText('APEX',700,50,190);
  for(const [a,w] of [[330,240],[825,170]]){x.fillRect(a,18,w,14);x.fillRect(a,64,w,14);}
  return wrap(c);
});
// Three zones around the car: chassis (0-.36), engine cover (.36-.56) and sidepods (.56-1). Canvas y runs nose to tail.
export function liveryTexture(car,size=1024){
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
  const text=(s,px,py,high,rot,color,long,max)=>{x.save();x.translate(px,py);x.rotate(rot);x.scale(long,1);x.fillStyle=color;x.font=`italic 800 ${high}px ${FONT}`;x.textAlign='center';x.textBaseline='middle';x.fillText(s,0,0,max);x.restore();};
  x.fillStyle='#f6f7f2';x.beginPath();x.ellipse(185,Y(1.42),44,46,0,0,7);x.fill();text(String(number),185,Y(1.42)+3,70,Math.PI,'#111411',.95,76);
  for(const s of [-1,1]){
    text('LUMEN',185+s*82,Y(.98),40,-s*Math.PI/2,INK(pattern==='Split'?secondary:primary),.8);
    text(String(number),470+s*46,Y(-1.16),78,-s*Math.PI/2,INK(primary),.8,110);
    text('VOLTA',797+s*103,Y(-.28),100,-s*Math.PI/2,INK(primary),.62);
    text('APEX',797+s*42,Y(-.3),50,-s*Math.PI/2,INK(primary),.7);
  }
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
}
// Leaf atlas, four 256 px columns: broad leaves, pine branch, palm frond, solid white for trunks.
export const foliage=()=>build('foliage',()=>{
  const [c,x]=canvasOf(1024,256),r=rng(91),tone=(h,s,l)=>`hsl(${h},${s}%,${l}%)`;
  const leaf=(px,py,a,l,w,color)=>{x.save();x.translate(px,py);x.rotate(a);x.fillStyle=color;x.beginPath();x.moveTo(0,0);x.quadraticCurveTo(l*.45,-w,l,0);x.quadraticCurveTo(l*.45,w,0,0);x.fill();x.restore();};
  for(let i=0;i<430;i++){const a=r()*7,d=Math.sqrt(r())*102,px=128+Math.cos(a)*d,py=128+Math.sin(a)*d;leaf(px,py,a+(r()-.5)*2.4,17+r()*12,6+r()*4,tone(84+r()*26,38+r()*18,24+(i/430)*20+r()*8));}
  x.strokeStyle='#4a3826';x.lineWidth=5;x.beginPath();x.moveTo(384,254);x.lineTo(384,26);x.stroke();
  for(let i=0;i<11;i++){const y=240-i*20,l=(1-i/12)*112+10;for(const s of [-1,1]){const ex=384+s*l,ey=y-l*.42;x.lineWidth=2.5;x.strokeStyle='#4a3826';x.beginPath();x.moveTo(384,y);x.lineTo(ex,ey);x.stroke();for(let k=0;k<26;k++){const t=(k+r()*.6)/26,px=384+(ex-384)*t,py=y+(ey-y)*t;for(const q of [-1,1])leaf(px,py,Math.atan2(ey-y,ex-384)+q*(.75+r()*.3),19+r()*7,2.6,tone(118+r()*28,30+r()*14,21+t*13+r()*8));}}}
  x.strokeStyle='#8a8a45';x.lineWidth=5;x.beginPath();x.moveTo(640,254);x.lineTo(640,8);x.stroke();
  for(let i=0;i<58;i++){const t=i/58,y=248-t*238,l=112*Math.sin(Math.min(1,t*1.5+.32)*Math.PI*.62)*(1-t*.45);for(const s of [-1,1])leaf(640,y,s>0?-.62-r()*.16:Math.PI+.62+r()*.16,l,5.2,tone(78+r()*22,36+r()*16,27+r()*15));}
  x.fillStyle='#fff';x.fillRect(768,0,256,256);
  // Fill transparent pixels with leaf color so distant mipmaps do not get dark edges.
  const d=x.getImageData(0,0,1024,256);for(let i=0;i<d.data.length;i+=4)if(d.data[i+3]<8){d.data[i]=70;d.data[i+1]=92;d.data[i+2]=42;d.data[i+3]=1;}x.putImageData(d,0,0);
  const t=wrap(c);t.wrapS=t.wrapT=T.ClampToEdgeWrapping;return t;
});
