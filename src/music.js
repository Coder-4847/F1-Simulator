// Two original chiptune loops, played live by four simple voices: lead, arpeggio, bass and drums.
const A2=110,semi=n=>A2*2**(n/12);
// Roots and chord shapes in semitones above A.
const CHORDS={Am:[0,3,7],F:[-4,0,3],C:[3,7,10],G:[-2,2,5],Dm:[5,8,12],E:[-5,-1,2],Em:[-5,-2,2]};
const parse=text=>text.trim().split(/\s+/).map(v=>v==='.'?null:v==='-'?'-':Number(v));
const TUNES={
  menu:{bpm:112,chords:['Am','F','C','G','Am','F','Dm','E'],lead:[
    parse('12 . 15 . 19 - . 17 15 . 12 . 10 - - .'),parse('8 . 12 . 15 - . 17 15 . 12 . 8 - - .'),parse('7 . 10 . 15 - . 19 22 . 19 . 15 - - .'),parse('10 . 14 . 17 - . 19 17 . 14 . 10 - - .'),
    parse('24 - . 22 19 - . 17 15 . 17 . 19 - - .'),parse('20 - . 19 15 - . 12 15 . 17 . 15 - - .'),parse('17 . 20 . 24 - . 20 17 . 15 . 12 - - .'),parse('11 . 14 . 19 - . 23 26 - - - 23 - - .')]},
  race:{bpm:152,chords:['Am','Am','F','G','Am','Am','F','E','C','G','Dm','Am','F','G','E','E'],lead:[
    parse('12 . 12 15 . 12 19 . 17 . 15 . 12 . 10 .'),parse('12 . 12 15 . 19 24 . 22 . 19 . 17 . 15 .'),parse('15 . 15 20 . 15 24 . 22 . 20 . 15 . 12 .'),parse('14 . 14 17 . 14 22 . 19 . 17 . 14 . 10 .'),
    parse('12 . 12 15 . 12 19 . 17 . 15 . 12 . 10 .'),parse('24 . 24 27 . 24 22 . 19 . 22 . 24 - - .'),parse('20 . 20 24 . 20 27 . 24 . 20 . 15 . 12 .'),parse('19 . 23 . 26 . 23 . 19 . 14 . 11 - - .'),
    parse('27 - - . 22 - . 19 27 - 26 - 22 - - .'),parse('26 - - . 22 - . 17 26 - 24 - 22 - - .'),parse('24 - - . 20 - . 17 24 - 22 - 20 - - .'),parse('19 - 22 - 24 - - - 19 - 15 - 12 - - .'),
    parse('20 - - . 15 - . 12 20 - 22 - 24 - - .'),parse('22 - - . 17 - . 14 22 - 24 - 26 - - .'),parse('28 . 26 . 23 . 26 . 28 . 31 . 28 . 26 .'),parse('23 . 26 . 28 . 31 . 35 - - - . . . .')]}
};
export class Music{
  constructor(ctx,out,noise){this.ctx=ctx;this.out=out;this.noise=noise;this.pulse=[.25,.125].map(duty=>{const n=32,re=new Float32Array(n),im=new Float32Array(n);for(let k=1;k<n;k++){re[k]=2/(k*Math.PI)*Math.sin(2*Math.PI*k*duty)*.5;im[k]=2/(k*Math.PI)*(1-Math.cos(2*Math.PI*k*duty))*.5;}return ctx.createPeriodicWave(re,im);});}
  play(name){if(this.name===name)return;this.stop();this.name=name;if(!name)return;this.step=0;this.at=this.ctx.currentTime+.08;this.timer=setInterval(()=>this.fill(),60);this.fill();}
  stop(){clearInterval(this.timer);this.name=null;}
  // Schedules a little ahead of the clock so busy frames never cause gaps.
  fill(){
    if(this.ctx.state!=='running')return;const tune=TUNES[this.name];if(!tune)return;const length=60/tune.bpm/4;if(this.at<this.ctx.currentTime)this.at=this.ctx.currentTime+.05;
    while(this.at<this.ctx.currentTime+.25){this.beat(tune,this.step,this.at,length);this.step=(this.step+1)%(tune.chords.length*16);this.at+=length;}
  }
  note(freq,t,length,volume,wave,slide=0){const o=this.ctx.createOscillator(),g=this.ctx.createGain();if(typeof wave==='string')o.type=wave;else o.setPeriodicWave(wave);o.frequency.setValueAtTime(freq,t);if(slide)o.frequency.exponentialRampToValueAtTime(freq*slide,t+length);g.gain.setValueAtTime(volume,t);g.gain.setValueAtTime(volume*.7,t+length*.55);g.gain.linearRampToValueAtTime(0,t+length);o.connect(g);g.connect(this.out);o.start(t);o.stop(t+length+.02);}
  hit(t,length,volume,rate){const s=this.ctx.createBufferSource(),g=this.ctx.createGain();s.buffer=this.noise;s.playbackRate.value=rate;g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.001,t+length);s.connect(g);g.connect(this.out);s.start(t,Math.random()*2);s.stop(t+length+.01);}
  beat(tune,step,t,length){
    const bar=Math.floor(step/16),i=step%16,chord=CHORDS[tune.chords[bar]],line=tune.lead[bar],fast=tune.bpm>130;
    const n=line[i];if(typeof n==='number'){let hold=1;while(line[i+hold]==='-')hold++;this.note(semi(n+12),t,length*hold*.95,.13,this.pulse[0]);}
    this.note(semi(chord[i%3]+24+(i%6>2?12:0)),t,length*.8,.045,this.pulse[1]);
    if(fast?i%2===0:i%4===0||i%8===6)this.note(semi(chord[0]-(i%4===2?0:12)),t,length*(fast?1.6:2.4),.24,'triangle');
    if(i%8===0||fast&&i===10)this.note(150,t,.12,.32,'triangle',.28);if(i%8===4)this.hit(t,.13,.17,.8);if(i%2===(fast?0:1)||i%4===2)this.hit(t,.035,.06,2.6);
  }
}
