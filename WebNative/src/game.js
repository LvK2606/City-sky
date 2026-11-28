import {Engine,Scene,ArcRotateCamera,Vector3,Color3,Color4,HemisphericLight,DirectionalLight,ShadowGenerator,Mesh,VertexData,StandardMaterial,DefaultRenderingPipeline,PointerEventTypes} from '@babylonjs/core';
const $=id=>document.getElementById(id);
const say=s=>{$('notice').textContent=s;};
const db=()=>new Promise((ok,no)=>{const r=indexedDB.open('xcity-native',1);r.onupgradeneeded=()=>r.result.createObjectStore('cities');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
async function store(slot,value){const d=await db();return new Promise((ok,no)=>{const tx=d.transaction('cities',value===undefined?'readonly':'readwrite');const s=tx.objectStore('cities');const q=value===undefined?s.get(slot):s.put(value,slot);tx.oncomplete=()=>{d.close();ok(q.result);};tx.onerror=tx.onabort=()=>{d.close();no(tx.error);};});}
window.xcityBoot=async function(dotnet){
try{
const call=(name,...args)=>dotnet.invokeMethodAsync(name,...args);
const canvas=$('world'),engine=new Engine(canvas,true,{preserveDrawingBuffer:true,stencil:true});
const scene=new Scene(engine);scene.clearColor=new Color4(.50,.69,.79,1);
const camera=new ArcRotateCamera('camera',-Math.PI/2,1.0,105,new Vector3(0,0,0),scene);
camera.lowerRadiusLimit=12;camera.upperRadiusLimit=145;camera.upperBetaLimit=1.45;camera.lowerBetaLimit=.25;camera.wheelDeltaPercentage=.025;camera.panningSensibility=70;camera.attachControl(canvas,true);
const ambient=new HemisphericLight('ambient',new Vector3(.2,1,.1),scene);ambient.intensity=.65;
const sun=new DirectionalLight('sun',new Vector3(-.45,-1,-.5),scene);sun.intensity=1.05;
const shadows=new ShadowGenerator(1024,sun);shadows.usePercentageCloserFiltering=true;shadows.bias=.001;
const pipeline=new DefaultRenderingPipeline('post',true,scene,[camera]);pipeline.samples=2;pipeline.fxaaEnabled=true;
const material=new StandardMaterial('original vertex colors',scene);material.diffuseColor=Color3.White();material.specularColor=new Color3(.07,.07,.07);material.backFaceCulling=false;
const chunks=new Map();let tool=null,roadStart=null,paused=false,busy=false,stats=null,lastAnchor='',timer;
function dispose(key){let pair=chunks.get(key);if(pair){pair.forEach(m=>{shadows.removeShadowCaster(m);m.dispose();});chunks.delete(key);}}
function clear(){for(const k of [...chunks.keys()])dispose(k);lastAnchor='';}
function make(name,d,object){if(!d.indices.length)return null;const mesh=new Mesh(name,scene);const v=new VertexData();v.positions=d.positions;v.normals=d.normals;v.colors=d.colors;v.indices=d.indices;if(d.surface.length)v.uvs2=d.surface;v.applyToMesh(mesh);mesh.material=material;mesh.hasVertexAlpha=false;mesh.receiveShadows=true;mesh.isPickable=!object;if(object)shadows.addShadowCaster(mesh);return mesh;}
function show(s){stats=s;$('money').textContent='₫ '+s.money.toLocaleString('vi-VN');$('pop').textContent='Dân '+s.population;$('tick').textContent='Tick '+s.tick;$('demand').textContent='R/C/I '+[s.residential,s.commercial,s.industrial].join('/');}
async function frame(force=false){const x=Math.max(0,Math.min(511,Math.floor(camera.target.x/4))),z=Math.max(0,Math.min(511,Math.floor(camera.target.z/4)));const key=Math.floor(x/8)+':'+Math.floor(z/8);if(!force&&key===lastAnchor)return;const f=await call('View',x,z,2);for(const k of f.removed)dispose(k);for(const c of f.changed){dispose(c.key);chunks.set(c.key,[make('ground:'+c.key,c.ground,false),make('objects:'+c.key,c.objects,true)].filter(Boolean));}show(f.stats);lastAnchor=key;}
async function center(){const [x,z]=await call('Start');camera.setTarget(new Vector3(x*4+2,0,z*4+2));await frame(true);}
async function serial(fn){if(busy)return false;busy=true;try{return await fn();}catch(e){console.error(e);say(String(e));return false;}finally{busy=false;}}
function select(t,button){tool=t;roadStart=null;for(const b of document.querySelectorAll('footer button'))b.classList.remove('active');button.classList.add('active');say(t?t.name:'Camera: kéo để xoay, chuột phải để di chuyển, cuộn để zoom.');}
$('pan').onclick=()=>select(null,$('pan'));
for(const t of await call('Catalog')){const b=document.createElement('button');b.textContent=t.name;b.title='Giá '+t.cost+' · mở khóa '+t.unlock+' dân';b.dataset.type=t.type;b.dataset.model=t.model;b.onclick=()=>select(t,b);$('tools').append(b);}
scene.onPointerObservable.add(e=>{if(!tool||!e.pickInfo?.hit||!e.pickInfo.pickedPoint)return;const p=e.pickInfo.pickedPoint,x=Math.floor(p.x/4),z=Math.floor(p.z/4);if(e.type!==PointerEventTypes.POINTERTAP)return;serial(async()=>{let ok;if(tool.type===1){if(!roadStart){roadStart=[x,z];say('Chọn điểm kết thúc đường');return;}ok=await call('BuildRoad',...roadStart,x,z);roadStart=null;}else ok=await call('Build',x,z,tool.type,tool.model);say(ok?'Đã xây dựng':'Không thể xây tại vị trí này');await frame(true);});},PointerEventTypes.POINTERTAP);
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Tiếp tục':'Tạm dừng';};
$('undo').onclick=()=>serial(async()=>{await call('Undo');await frame(true);});
$('new').onclick=()=>serial(async()=>{if(!confirm('Tạo thành phố mới? Hãy lưu thành phố hiện tại trước.'))return;await call('NewCity',Number($('map').value),Number($('seed').value)||1);clear();await center();});
$('save').onclick=()=>serial(async()=>{await store($('slot').value,await call('Save'));say('Đã lưu vào IndexedDB');});
$('load').onclick=()=>serial(async()=>{const s=await store($('slot').value);if(!s||!await call('Load',s)){say('Ô lưu trống hoặc dữ liệu không hợp lệ');return;}clear();await center();say('Đã tải thành phố');});
$('loan').onclick=()=>serial(async()=>{say(await call('Loan')?'Đã vay':'Không thể vay');await frame(true);});
$('tax').onchange=()=>serial(()=>call('Tax',0,Number($('tax').value)));
await center();$('status').textContent='';window.xcityReady=true;
engine.runRenderLoop(()=>scene.render());window.addEventListener('resize',()=>engine.resize());
timer=setInterval(()=>serial(async()=>{if(!paused){show(await call('Tick'));await frame(true);}else await frame();}),1500);
// Diagnostic API uses exactly the same C# bridge and renderer as UI.
window.xcity={stats:()=>stats,geometry:()=>({chunks:chunks.size,vertices:scene.meshes.reduce((n,m)=>n+m.getTotalVertices(),0)}),start:()=>call('Start'),build:(...args)=>serial(async()=>{const ok=await call('Build',...args);await frame(true);return ok;}),pause:()=>{paused=true;},save:()=>call('Save')};
}catch(e){window.xcityError=String(e);$('status').textContent='Lỗi khởi động: '+e;console.error(e);}
};
