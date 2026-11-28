// CIN1: static rigid-part templates once, then 16-float instance matrices.
export function decodeInstances(raw){
 const b=raw.byteOffset%4?raw.slice():raw,v=new DataView(b.buffer,b.byteOffset,b.byteLength);let p=0;
 const u=()=>{if(p+4>b.length)throw Error('Instance packet truncated');const x=v.getUint32(p,true);p+=4;return x};
 const take=(Type,n)=>{const size=n*Type.BYTES_PER_ELEMENT;if(!Number.isSafeInteger(size)||p+size>b.length)throw Error('Instance array truncated');const a=new Type(b.buffer,b.byteOffset+p,n);p+=size;return a};
 if(u()!==0x43494e31)throw Error('Instance magic');const count=u(),groups=[];if(count>2048)throw Error('Instance group limit');
 const ids=new Set();
 for(let j=0;j<count;j++){
  const id=u(),kind=u(),fresh=u(),n=u(),k=u(),instances=u();if(ids.has(id)||kind>13||fresh>1||!n||k%3||!instances||instances>90)throw Error('Instance group invalid');ids.add(id);
  const g={id,kind,fresh,n,k,instances};
  if(fresh){g.positions=take(Float32Array,n*3);g.normals=take(Float32Array,n*3);g.rgba=take(Uint8Array,n*4);g.indices=take(Uint32Array,k);if(g.indices.some(i=>i>=n))throw Error('Instance index invalid')}
  g.matrices=take(Float32Array,instances*16);groups.push(g);
 }
 if(p!==b.length)throw Error('Instance trailing data');return groups;
}
export function expandShadow(positions,normals,indices,matrices){
 const n=positions.length/3,count=matrices.length/16,p=new Float32Array(positions.length*count),q=new Float32Array(normals.length*count),ix=new Uint32Array(indices.length*count);
 for(let j=0;j<count;j++){const o=j*16;for(let i=0;i<n;i++){const a=i*3,b=(j*n+i)*3,x=positions[a],y=positions[a+1],z=positions[a+2];p[b]=matrices[o]*x+matrices[o+4]*y+matrices[o+8]*z+matrices[o+12];p[b+1]=matrices[o+1]*x+matrices[o+5]*y+matrices[o+9]*z+matrices[o+13];p[b+2]=matrices[o+2]*x+matrices[o+6]*y+matrices[o+10]*z+matrices[o+14];q.set(normals.subarray(a,a+3),b)}for(let i=0;i<indices.length;i++)ix[j*indices.length+i]=indices[i]+j*n}
 return {positions:p,normals:q,indices:ix};
}
export function createCitizenRenderer(B,scene,mat,shadowKind=6,prefix='citizen'){
 const templates=new Map(),meshes=new Map(),matrixBuffers=new Map();let pending=null,stats={groups:0,instances:0,vertices:0,bytes:0,shadowGroups:0,ready:false};
 function attributes(g,count=1){const colors=new Float32Array(g.n*4*count),alpha=new Float32Array(g.n*count);for(let j=0;j<count;j++)for(let i=0;i<g.n;i++){const a=i*4,b=(j*g.n+i)*4;colors[b]=g.rgba[a]/255;colors[b+1]=g.rgba[a+1]/255;colors[b+2]=g.rgba[a+2]/255;colors[b+3]=1;alpha[j*g.n+i]=g.rgba[a+3]/255}return {colors,alpha}}
 function build(g,count=1,shadow=null){
  const m=new B.Mesh(prefix+'-instance-'+g.id,scene),a=attributes(g,count),v=new B.VertexData();
  v.positions=shadow?.positions??g.positions;v.normals=shadow?.normals??g.normals;v.indices=shadow?.indices??g.indices;v.colors=a.colors;v.applyToMesh(m,!!shadow);
  m.setVerticesData('citySurface',new Float32Array(g.n*count),false,1);m.setVerticesData('cityAlpha',a.alpha,false,1);m.material=mat;m.renderingGroupId=1;m.isPickable=false;m.hasVertexAlpha=false;m.alwaysSelectAsActiveMesh=true;
  return m;
 }
 return {
  stage(raw){const groups=decodeInstances(raw);for(const g of groups){if(g.fresh)templates.set(g.id,g);else if(!templates.has(g.id))throw Error('Instance template missing')}pending=groups;stats.bytes=raw.length},
  flush(){if(!pending)return;const active=new Set();let vertices=0,instances=0,shadowGroups=0;
   for(const g of pending){const tpl=templates.get(g.id);let m=meshes.get(g.id);active.add(g.id);vertices+=g.n*g.instances;instances+=g.instances;
    if(g.kind===shadowKind){shadowGroups++;const d=expandShadow(tpl.positions,tpl.normals,tpl.indices,g.matrices);if(!m||m.getTotalVertices()!==g.n*g.instances){m?.dispose();m=build(tpl,g.instances,d);meshes.set(g.id,m)}else m.updateVerticesData(B.VertexBuffer.PositionKind,d.positions,false);}
    else{if(!m){m=build(tpl);meshes.set(g.id,m)}let buf=matrixBuffers.get(g.id);if(!buf||buf.length<g.matrices.length){buf=new Float32Array(16*2**Math.ceil(Math.log2(g.instances)));buf.set(g.matrices);matrixBuffers.set(g.id,buf);m.thinInstanceSetBuffer('matrix',buf,16,false);m.thinInstanceCount=g.instances}else{buf.set(g.matrices);m.thinInstanceCount=g.instances;m.thinInstanceBufferUpdated('matrix')}}
    if(!m.isEnabled())m.setEnabled(true);
   }
   for(const [id,m] of meshes)if(!active.has(id)&&m.isEnabled())m.setEnabled(false);
   stats={...stats,groups:pending.length,instances,vertices,shadowGroups,ready:false};pending=null;
  },
  reset(){for(const m of meshes.values())m.dispose();meshes.clear();templates.clear();matrixBuffers.clear();pending=null;stats={groups:0,instances:0,vertices:0,bytes:0,shadowGroups:0,ready:false}},
  diagnostics(){return {...stats,templates:templates.size,ready:[...meshes.values()].filter(m=>m.isEnabled()).every(m=>m.material.isReady(m,m.hasThinInstances))}}
 };
}

export function decodeCombined(raw){if(raw.length<16)throw Error('Combined header truncated');const v=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);if(v.getUint32(0,true)!==0x43534931)throw Error('Combined magic');let p=16;const parts=[];for(let i=1;i<=3;i++){const n=v.getUint32(i*4,true);if(p+n>raw.length)throw Error('Combined payload truncated');parts.push(raw.subarray(p,p+n));p+=n}if(p!==raw.length)throw Error('Combined trailing bytes');return parts}
