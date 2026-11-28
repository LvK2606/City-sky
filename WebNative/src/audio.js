// WebAudio adaptation of XCityAudioSystem.cs. Starts only on explicit user gesture.
const RATE=22050;
function pcm(kind){
 let n=Math.round(RATE*({surf:4,build:.11,bridge:.18,bulldoze:.14,undo:.12,alert:.34}[kind]||.11)), data=new Float32Array(n);
 let state=kind==='surf'?13579:24680, smooth=0,phase=0;
 for(let i=0;i<n;i++){
  const t=i/n;state^=state<<13;state^=state>>>17;state^=state<<5;
  const white=(state&65535)/32768-1;
  if(kind==='surf'){smooth=smooth*.96+white*.04;data[i]=smooth*(.55+.45*Math.sin(t*Math.PI*4))*.7;}
  else if(kind==='bulldoze'){smooth=smooth*.82+white*.18;data[i]=smooth*(1-t)*.38;}
  else{const [a,b,g]=({build:[540,760,.32],bridge:[320,480,.36],undo:[620,410,.28],alert:[660,880,.28]})[kind]||[540,760,.32];const sub=kind==='alert'?(t*2)%1:t;
   phase+=(kind==='alert'?(t<.5?a:b):a+(b-a)*t)*Math.PI*2/RATE;data[i]=Math.sin(phase)*Math.sin(sub*Math.PI)*(1-sub*(kind==='alert'?.35:.4))*g;}
 }return data;
}
export class CityAudio{
 constructor(){this.muted=true;this.ctx=null;this.buffers=new Map();}
 async toggle(){try{if(!this.ctx){const C=window.AudioContext||window.webkitAudioContext;if(!C)return;this.ctx=new C();this.master=this.ctx.createGain();this.master.connect(this.ctx.destination);this.master.gain.value=0;const src=this.ctx.createBufferSource(),g=this.ctx.createGain();g.gain.value=.06;src.buffer=this.buffer('surf');src.loop=true;src.connect(g).connect(this.master);src.start();}await this.ctx.resume();this.muted=!this.muted;this.master.gain.setTargetAtTime(this.muted?0:1,this.ctx.currentTime,.03);}catch{this.muted=true;}}
 buffer(k){if(!this.buffers.has(k)){const v=pcm(k),b=this.ctx.createBuffer(1,v.length,RATE);b.copyToChannel(v,0);this.buffers.set(k,b);}return this.buffers.get(k);}
 play(k){if(this.muted||!this.ctx||this.ctx.state!=='running')return;const s=this.ctx.createBufferSource(),g=this.ctx.createGain();g.gain.value=.35;s.buffer=this.buffer(k);s.connect(g).connect(this.master);s.start();s.onended=()=>{s.disconnect();g.disconnect();};}
}
