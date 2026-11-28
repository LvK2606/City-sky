import {createFixedClock} from './fixed-clock.mjs';
import {createCitizenRenderer,decodeCombined} from './citizen-instances.mjs';
// Versioned binary geometry: position/normal, color and index updates are independent.
const B=globalThis.BABYLON;
function aligned(raw){return raw.byteOffset%4===0?raw:raw.slice()}
export function decodeChunk(raw){const b=aligned(raw),v=new DataView(b.buffer,b.byteOffset,b.byteLength);if(b.byteLength<12||v.getUint32(0,true)!==0x43534d31)throw Error('Invalid mesh packet');let n=v.getUint32(4,true),k=v.getUint32(8,true),p=12;if(12+4*(n*12+k)!==b.byteLength)throw Error('Mesh packet length mismatch');const f=l=>{let a=new Float32Array(b.buffer,b.byteOffset+p,l);p+=l*4;return a};return {positions:f(n*3),normals:f(n*3),colors:f(n*4),surfaces:f(n*2),indices:new Uint32Array(b.buffer,b.byteOffset+p,k)}}
export function decodeLayers(raw){const b=aligned(raw),v=new DataView(b.buffer,b.byteOffset,b.byteLength);if(b.byteLength<4||v.getUint32(0,true)!==0x43534c31)throw Error('Layer packet invalid');let p=4,out=[];for(let i=0;i<3;i++){if(p+4>b.byteLength)throw Error('Layer header truncated');const n=v.getUint32(p,true);p+=4;if(p+n>b.byteLength)throw Error('Layer truncated');out.push(decodeChunk(b.subarray(p,p+n)));p+=n}if(p!==b.byteLength)throw Error('Layer packet length mismatch');return out}
export function decodeDynamic(raw){let b=aligned(raw),v=new DataView(b.buffer,b.byteOffset,b.byteLength);if(b.byteLength<8||v.getUint32(0,true)!==0x43535932)throw Error('Dynamic packet invalid');let groups=v.getUint32(4,true),p=8,out=[];if(groups>32)throw Error('Too many dynamic groups');for(let j=0;j<groups;j++){if(p+16>b.byteLength)throw Error('Dynamic header truncated');let id=v.getUint32(p,true),n=v.getUint32(p+4,true),k=v.getUint32(p+8,true),flags=v.getUint32(p+12,true);p+=16;if(flags>7||(!n&&(k||flags)))throw Error('Invalid group flags');let size=((flags&1)?n*24:0)+((flags&2)?n*4:0)+((flags&4)?k*4:0);if(p+size>b.byteLength)throw Error('Dynamic data truncated');const group={id,n,k,flags};if(flags&1){group.pos=new Float32Array(b.buffer,b.byteOffset+p,n*3);p+=n*12;group.normal=new Float32Array(b.buffer,b.byteOffset+p,n*3);p+=n*12}if(flags&2){group.rgba=new Uint8Array(b.buffer,b.byteOffset+p,n*4);p+=n*4}if(flags&4){group.indices=new Uint32Array(b.buffer,b.byteOffset+p,k);p+=k*4}out.push(group)}if(p!==b.byteLength)throw Error('Dynamic packet length mismatch');return out}
// Accumulate deltas until the next render. Never discard a pending color or index
// change when a newer packet contains positions only. A zero-sized group resets state.
export function mergeDynamic(pending,groups){
 for(const g of groups){
  const old=pending.get(g.id);
  if(!g.n){pending.set(g.id,g);continue}
  if(old&&old.n&&old.n===g.n&&old.k===g.k){
   pending.set(g.id,{...old,...g,flags:old.flags|g.flags});
  }else{
   if(old&&g.flags!==7)throw Error('Topology change without full packet');
   pending.set(g.id,g);
  }
 }
 return pending;
}
// At most one dynamic simulation/mesh production per presented render opportunity.
// Keep the existing 100ms safety clamp, rather than running a catch-up storm.
export function createFrameGate(){
 let frame=0,claimed=-1,last=null,skipped=0,steps=0,simSeconds=0;
 return {rendered(){frame++},claim(now,playing,speed){
  if(claimed===frame){skipped++;return null}
  claimed=frame;const elapsed=last===null?.05:Math.min(.1,Math.max(0,(now-last)/1000));last=now;
  const dt=playing?Math.min(.1,elapsed*speed):0;steps++;simSeconds+=dt;return dt;
 },reset(){frame=0;claimed=-1;last=null;skipped=steps=simSeconds=0},diagnostics(){return {frame,skipped,steps,simSeconds}}};
}
export function createDynamics(scene,mat,makeMesh,call,instances=false,vehicleInstances=false,scheduled=false){
 const citizens=instances?createCitizenRenderer(B,scene,mat):null,vehicles=vehicleInstances?createCitizenRenderer(B,scene,mat,-1,'vehicle'):null;
 const live=new Map(),colorBuffers=new Map(),pending=new Map(),gate=createFrameGate(),fixedClock=createFixedClock();
 let busy=false,preview=false,count=0,bytesLast=0,uploadMs=0,bridgeMs=0,packets=0,flushes=0,coalesced=0,pendingPackets=0,uploadedBytes=0,lastUploadedBytes=0;
 function consume(groups){
  for(const g of groups){
   let m=live.get(g.id);
   if(!g.n){if(m?.isEnabled())m.setEnabled(false);continue}
   const fresh=!m||m.getTotalVertices()!==g.n||m.getTotalIndices()!==g.k;
   if(fresh){
    if(g.flags!==7)throw Error('Missing initial mesh data');
    m?.dispose();m=new B.Mesh('dynamic-'+g.id,scene);m.material=mat;m.renderingGroupId=1;m.isPickable=false;m.hasVertexAlpha=false;
    // Source systems already choose groups near the view. Keep group active;
    // do not scan all animated vertices for new CPU bounding extents each upload.
    m.alwaysSelectAsActiveMesh=true;
    m.setVerticesData('citySurface',new Float32Array(g.n),false,1);live.set(g.id,m);
   }
   if(g.flags&1){
    if(fresh){m.setVerticesData(B.VertexBuffer.PositionKind,g.pos,true);m.setVerticesData(B.VertexBuffer.NormalKind,g.normal,true)}
    else{m.updateVerticesData(B.VertexBuffer.PositionKind,g.pos,false);m.updateVerticesData(B.VertexBuffer.NormalKind,g.normal,false)}
    lastUploadedBytes+=g.n*24;
   }
   if(g.flags&2){
    let buf=colorBuffers.get(g.id);if(!buf||buf.alpha.length!==g.n){buf={colors:new Float32Array(g.n*4),alpha:new Float32Array(g.n)};colorBuffers.set(g.id,buf)}
    const {colors,alpha}=buf;
    for(let i=0;i<g.n;i++){colors[i*4]=g.rgba[i*4]/255;colors[i*4+1]=g.rgba[i*4+1]/255;colors[i*4+2]=g.rgba[i*4+2]/255;colors[i*4+3]=1;alpha[i]=g.rgba[i*4+3]/255}
    if(fresh){m.setVerticesData(B.VertexBuffer.ColorKind,colors,true);m.setVerticesData('cityAlpha',alpha,true,1)}
    else{m.updateVerticesData(B.VertexBuffer.ColorKind,colors,false);m.updateVerticesData('cityAlpha',alpha,false)}
    lastUploadedBytes+=g.n*20;
   }
   if(g.flags&4){if(fresh)m.setIndices(g.indices,null,true);else m.updateIndices(g.indices);lastUploadedBytes+=g.k*4}
   if(!m.isEnabled())m.setEnabled(true);
  }
  count=[...live.values()].filter(m=>m.isEnabled()).length;
 }
 return {
  setPreview(v){preview=v},
  async refresh(camera,quality,playing,speed,fixedDt=null){
   if(busy)return;const now=performance.now(),useSchedule=scheduled&&fixedDt===null;const dt=fixedDt??gate.claim(now,playing,speed);if(!useSchedule&&dt===null)return;busy=true;
   try{
    const draw=camera.position.y<64,a=performance.now();
    const x=Math.floor(camera.target.x/4),z=Math.floor(camera.target.z/4);const steps=useSchedule?fixedClock.advance(now,playing,speed,!document.hidden):0;
    const raw=useSchedule?await call('DynamicFrameScheduled',x,z,1/30,steps,draw,preview,dt!==null):await call(citizens||vehicles?'DynamicFrameCombined':'DynamicFrame',x,z,dt,draw,preview);
    if(!raw.length){bridgeMs=performance.now()-a;return}
    const [bytes,c,v]=citizens||vehicles?decodeCombined(raw):[raw];bridgeMs=performance.now()-a;bytesLast=raw.length;
    if(bytes.length){mergeDynamic(pending,decodeDynamic(bytes));packets++;pendingPackets++}
    if(citizens)citizens.stage(c);if(vehicles)vehicles.stage(v);
   }finally{busy=false}
  },
  rendered(){gate.rendered()},
  flush(){
   citizens?.flush();vehicles?.flush();
   if(!pending.size)return;
   const start=performance.now();lastUploadedBytes=0;consume(pending.values());pending.clear();uploadMs=performance.now()-start;
   flushes++;coalesced+=Math.max(0,pendingPackets-1);pendingPackets=0;uploadedBytes+=lastUploadedBytes;
  },
  reset(){citizens?.reset();vehicles?.reset();for(const m of live.values())m.dispose();live.clear();colorBuffers.clear();pending.clear();count=0;gate.reset();fixedClock.reset();packets=flushes=coalesced=pendingPackets=uploadedBytes=lastUploadedBytes=bytesLast=0;uploadMs=bridgeMs=0},
  count(){return count},
  diagnostics(){return {citizenInstances:citizens?.diagnostics()??null,vehicleInstances:vehicles?.diagnostics()??null,groups:count,bytesLast,bridgeMs,uploadMs,gate:gate.diagnostics(),fixedClock:scheduled?fixedClock.diagnostics():null,packets,flushes,coalesced,pendingPackets,uploadedBytes,lastUploadedBytes,vertices:[...live.values()].filter(m=>m.isEnabled()).reduce((s,m)=>s+m.getTotalVertices(),0)}}
 };
}
