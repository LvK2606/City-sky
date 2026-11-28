// Bounded rolling frame and interop timing; never equates a software GPU with a physical phone.
export class FrameMetrics {
 constructor(){this.reset();}
 reset(){this.frames=[];this.calls=[];this.chunks=0;}
 frame(ms){if(Number.isFinite(ms)&&ms>0&&ms<10000){this.frames.push(ms);if(this.frames.length>1800)this.frames.shift();}}
 bridge(ms,chunks){this.calls.push(ms);if(this.calls.length>180)this.calls.shift();this.chunks+=chunks;}
 report(){const summary=a=>{const s=[...a].sort((x,y)=>x-y),n=s.length;return n?{n,mean:s.reduce((x,y)=>x+y,0)/n,p50:s[Math.ceil(n*.5)-1],p95:s[Math.ceil(n*.95)-1],p99:s[Math.ceil(n*.99)-1],max:s[n-1]}:{n:0};};const frame=summary(this.frames);return {frame,interop:summary(this.calls),fps:frame.n?1000/frame.mean:0,rebuiltChunks:this.chunks,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,visibility:document.visibilityState};}
}
