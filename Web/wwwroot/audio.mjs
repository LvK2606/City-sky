// Synthesized audio based on pinned XCityAudioSystem formulas; gesture unlock.
const rate=22050,pi=Math.PI;let ctx,master,ambient,muted=false,buffers={};
function rng(seed){let s=seed;return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return(s&65535)/32768-1}}
function make(seconds,fn){const n=Math.round(rate*seconds),a=ctx.createBuffer(1,n,rate),d=a.getChannelData(0);for(let i=0;i<n;i++)d[i]=fn(i,n);return a}
function tone(a,b,d,g){let p=0;return make(d,(i,n)=>{let t=i/n;p+=(a+(b-a)*t)*2*pi/rate;return Math.sin(p)*Math.sin(t*pi)*(1-t*.4)*g})}
function play(buf,g,loop=false){let src=ctx.createBufferSource(),gain=ctx.createGain();src.buffer=buf;src.loop=loop;gain.gain.value=g;src.connect(gain).connect(master);src.start();return src}
export async function unlock(){if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;ctx=new AC();master=ctx.createGain();master.gain.value=muted?0:1;master.connect(ctx.destination);let r=rng(13579),s=0;ambient=play(make(4,(i,n)=>{s=s*.96+r()*.04;return s*(.55+.45*Math.sin(i*2*pi/n*2))*.7}),.06,true);buffers.build=tone(540,760,.11,.32);buffers.bridge=tone(320,480,.18,.36);buffers.undo=tone(620,410,.12,.28);let w=rng(24680),lp=0;buffers.bulldoze=make(.14,(i,n)=>{lp=lp*.82+w()*.18;return lp*(1-i/n)*.38});let p=0;buffers.alert=make(.34,(i,n)=>{let t=i/n,sub=t*2%1;p+=(t<.5?660:880)*2*pi/rate;return Math.sin(p)*Math.sin(sub*pi)*(1-sub*.35)*.28})}if(ctx.state==='suspended')await ctx.resume()}
export function effect(name){if(ctx&&buffers[name]&&!muted)play(buffers[name],.35)}
export function mute(){muted=!muted;if(master)master.gain.value=muted?0:1;return muted}
