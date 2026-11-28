export function chunkKey(x,z){return x*64+z}
export function visibleChunks(x,z,radius,lodRadius){const cx=Math.floor(x/32),cz=Math.floor(z/32),out=[];for(let dx=-radius;dx<=radius;dx++)for(let dz=-radius;dz<=radius;dz++){let a=cx+dx,b=cz+dz;if(a<0||b<0||a>=64||b>=64)continue;let d=Math.max(Math.abs(dx),Math.abs(dz));out.push({key:chunkKey(a,b),x:a,z:b,lod:d<=lodRadius?0:1,d});}return out.sort((a,b)=>a.d-b.d)}
export function summarize(samples){const a=samples.filter(v=>Number.isFinite(v)&&v>0).sort((a,b)=>a-b);if(!a.length)return null;const mean=a.reduce((s,v)=>s+v,0)/a.length;return {frames:a.length,meanMs:mean,fps:1000/mean,p95Ms:a[Math.min(a.length-1,Math.ceil(a.length*.95)-1)],p99Ms:a[Math.min(a.length-1,Math.ceil(a.length*.99)-1)]}}
export function tileAt(point){return [Math.max(0,Math.min(511,Math.floor(point.x/4))),Math.max(0,Math.min(511,Math.floor(point.z/4)))]}
/** Original XCity distance/altitude hysteresis, conservative frustum test. Far global mesh is separate. */
export function planChunks(eye,target,quality,previous,planes=[]){
 const out=[],scale=[1,1,1.25,1.6][quality]??1,span=32,range=278;
 let minX=Math.max(0,Math.floor((eye.x-range)/span)),maxX=Math.min(63,Math.floor((eye.x+range)/span)),minZ=Math.max(0,Math.floor((eye.z-range)/span)),maxZ=Math.min(63,Math.floor((eye.z+range)/span));
 const tx=Math.floor(target.x/span),tz=Math.floor(target.z/span);
 for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++){
 const k=chunkKey(x,z),old=previous.get(k),pad=6.4;const min={x:x*span-pad,y:-8,z:z*span-pad},max={x:(x+1)*span+pad,y:80,z:(z+1)*span+pad};
 const around=Math.abs(x-tx)<=1&&Math.abs(z-tz)<=1;
 if(!around&&planes.some(p=>p.x*(p.x>=0?max.x:min.x)+p.y*(p.y>=0?max.y:min.y)+p.z*(p.z>=0?max.z:min.z)+p.d<0))continue;
 const d2=(v,a,b)=>v<a?(a-v)**2:v>b?(v-b)**2:0;
 let dist2=d2(eye.x,x*span,(x+1)*span)+d2(eye.z,z*span,(z+1)*span)+d2(eye.y,0,30);
 const full=eye.y<(old?.lod===0?57:49)*scale&&dist2<((old?.lod===0?64:54)*scale)**2;
 const overview=eye.y<(old?195:165)&&dist2<(old?240:210)**2;
 if(!full&&!overview&&!around)continue;
 let priority=(x+.5-target.x/span)**2+(z+.5-target.z/span)**2;
 out.push({key:k,x,z,lod:full?0:1,d:priority});
 }
 return out.sort((a,b)=>a.d-b.d);
}
export function unityCamera(yaw,pitch){return {alpha:(-90-yaw)*Math.PI/180,beta:(90-pitch)*Math.PI/180}}

// Preserve original vertex attributes while avoiding per-element callbacks and multiple scans.
export function splitMeshAttributes(source,surfaces,n){
 if(source.length!==n*4||(surfaces?.length&&surfaces.length!==n*2))throw Error('Mesh attribute count mismatch');
 const colors=new Float32Array(source),alpha=new Float32Array(n),surface=new Float32Array(n);
 for(let i=0;i<n;i++){const j=i*4;alpha[i]=colors[j+3];colors[j+3]=1;if(surfaces?.length)surface[i]=surfaces[i*2];}
 return {colors,alpha,surface};
}
