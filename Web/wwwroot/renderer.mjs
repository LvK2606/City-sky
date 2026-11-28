// Stable WebGL default. WebGPU is experimental and explicitly opted in.
// A canvas that acquired a WebGPU context cannot subsequently acquire WebGL.
export async function selectRenderer({B,canvas,gpu,search='',replaceCanvas}){
 const query=new URLSearchParams(search),requested=query.has('webgpu')&&!query.has('webgl')?'webgpu':'webgl';
 const info={requested,selected:null,fallback:null,cleanupError:null};let candidate;
 if(requested==='webgpu'&&gpu&&typeof B.WebGPUEngine==='function'){
  try{
   candidate=new B.WebGPUEngine(canvas,{antialias:true});
   await candidate.initAsync();
   info.selected='webgpu';return {engine:candidate,canvas,info};
  }catch(e){
   info.fallback=String(e);try{candidate?.dispose?.()}catch(cleanup){info.cleanupError=String(cleanup)}
   canvas=replaceCanvas(canvas);
  }
 }else if(requested==='webgpu'){info.fallback='WebGPU unavailable'}
 const engine=new B.Engine(canvas,true,{preserveDrawingBuffer:false,stencil:true},true);info.selected='webgl';return {engine,canvas,info};
}
