import {Engine,Scene,ArcRotateCamera,Vector3,Color3,Color4,HemisphericLight,DirectionalLight,ShadowGenerator,Mesh,VertexData,StandardMaterial,DefaultRenderingPipeline,PointerEventTypes,ShaderMaterial,Effect,RawTexture,Texture,MeshBuilder} from '@babylonjs/core';
import {installSky} from './sky.js';
// Web adaptation of original water; shore texture from original distance algorithm.
// Shore mask is supplied in vertex color; original texture filtering is not yet replicated.
Effect.ShadersStore.xcityWaterVertexShader=`precision highp float;
attribute vec3 position;attribute vec4 color;uniform mat4 worldViewProjection;uniform mat4 world;varying vec3 p;varying float shore;
void main(){p=(world*vec4(position,1.)).xyz;shore=color.r;gl_Position=worldViewProjection*vec4(position,1.);}`;
Effect.ShadersStore.xcityWaterFragmentShader=`precision highp float;
varying vec3 p;varying float shore;uniform vec3 cameraPosition,sunDir,horizon,zenith,deep,shallow;uniform float time,night,quality;uniform sampler2D shoreMap;
void main(){float shore=texture2D(shoreMap,clamp(p.xz/2048.,0.,1.)).r;vec3 view=normalize(cameraPosition-p);float fade=1.-smoothstep(55.,210.,distance(cameraPosition,p));
if(quality<.5){gl_FragColor=vec4(deep,1.);return;}float p1=p.x*.72+p.z*.41+time*1.45,p2=p.x*-.58+p.z*.96-time*1.18,p3=p.x*.31-p.z*1.12+time*1.68;
float dx=cos(p1)*.026-cos(p2)*.020+cos(p3)*.012,dz=cos(p1)*.015+cos(p2)*.032-cos(p3)*.022;
float wave=sin(p1)*.42+sin(p2)*.35+sin(p3)*.23;vec3 n=normalize(vec3(dx*fade,1.,dz*fade));
vec3 albedo=mix(deep,shallow,smoothstep(.08,.88,shore));float foam=smoothstep(.86,.97,shore+wave*.035*fade)*(1.-night*.55);albedo=mix(albedo,vec3(.80,.88,.90),foam*.58);
vec3 lit=albedo*(.55+.75*max(dot(n,sunDir),0.));float fresnel=pow(max(1.-max(dot(n,view),0.),.0001),3.8);
lit=mix(lit,mix(zenith,horizon,.65),fresnel*(.42+.12*fade));lit+=vec3(pow(max(dot(n,normalize(sunDir+view)),.0001),64.)*fade*.26);gl_FragColor=vec4(mix(lit,horizon,smoothstep(110.,420.,distance(cameraPosition,p))),1.);}`;
import {XCitySurfacePlugin} from './surface.js';
import {CityAudio} from './audio.js';
import {FrameMetrics} from './metrics.js';
const $=id=>document.getElementById(id);
const say=s=>{$('notice').textContent=s;};
const db=()=>new Promise((ok,no)=>{const r=indexedDB.open('xcity-native',1);r.onupgradeneeded=()=>r.result.createObjectStore('cities');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
async function store(slot,value){const d=await db();return new Promise((ok,no)=>{const tx=d.transaction('cities',value===undefined?'readonly':'readwrite');const s=tx.objectStore('cities');const q=value===undefined?s.get(slot):value===null?s.delete(slot):s.put(value,slot);tx.oncomplete=()=>{d.close();ok(q.result);};tx.onerror=tx.onabort=()=>{d.close();no(tx.error);};});}
window.xcityBoot=async function(dotnet){
try{
const call=(name,...args)=>dotnet.invokeMethodAsync(name,...args);
window.xcityBootStage?.('Đang khởi tạo đồ họa…','Kiểm tra WebGL trên thiết bị.');
const mode=new URLSearchParams(location.search).get('quality');const mobile=mode==='safe'||(mode!=='high'&&(matchMedia('(pointer:coarse)').matches||innerWidth<600));const safe=mode==='safe';
const canvas=$('world'),engine=new Engine(canvas,!safe,{preserveDrawingBuffer:!mobile,stencil:true,disableWebGL2Support:safe,doNotHandleContextLost:false});
engine.setHardwareScalingLevel(mobile?Math.max(1,devicePixelRatio/1.25):1);canvas.addEventListener('webglcontextlost',()=>{if(!window.xcityReady)window.xcityBootFail?.('GPU bị mất ngữ cảnh WebGL. Thử chế độ tương thích.');else say('GPU mất kết nối, đang chờ khôi phục.');});
const scene=new Scene(engine);scene.clearColor=new Color4(.50,.69,.79,1);
const camera=new ArcRotateCamera('camera',-Math.PI/2,1.0,105,new Vector3(0,0,0),scene);
camera.lowerRadiusLimit=12;camera.upperRadiusLimit=180;camera.upperBetaLimit=1.45;camera.lowerBetaLimit=.25;camera.wheelDeltaPercentage=.025;camera.panningSensibility=70;camera.attachControl(canvas,true);camera.maxZ=2600;camera.minZ=.5;camera.inertia=.72;camera.panningInertia=.70;camera.fov=.82;
const ambient=new HemisphericLight('ambient',new Vector3(.2,1,.1),scene);ambient.intensity=.65;
const sun=new DirectionalLight('sun',new Vector3(-.45,-1,-.5),scene);sun.intensity=1.05;
const shadows=new ShadowGenerator(mobile?512:2048,sun);shadows.usePercentageCloserFiltering=!mobile;shadows.bias=.001;
const pipeline=mobile?null:new DefaultRenderingPipeline('post',true,scene,[camera]);if(pipeline){pipeline.samples=2;pipeline.fxaaEnabled=true;pipeline.bloomEnabled=true;pipeline.bloomThreshold=.85;pipeline.bloomWeight=.15;pipeline.bloomKernel=32;}
const material=new StandardMaterial('original vertex colors',scene);material.diffuseColor=Color3.White();material.specularColor=new Color3(.07,.07,.07);material.backFaceCulling=false;const finish=safe?{night:0,time:0}:new XCitySurfacePlugin(material);
const sky=installSky(scene,MeshBuilder,ShaderMaterial,Effect,safe?0:mobile?1:3);
const waterMat=new ShaderMaterial('water',scene,{vertex:'xcityWater',fragment:'xcityWater'},{attributes:['position','color'],uniforms:['worldViewProjection','world','cameraPosition','time','night','sunDir','horizon','zenith','deep','shallow','quality'],samplers:['shoreMap']});waterMat.backFaceCulling=false;
waterMat.setFloat('quality',safe?0:mobile?1:3);let shoreTex=null;
let atlasMesh=null,atlasTex=null;const atlasMat=new StandardMaterial('far terrain',scene);atlasMat.specularColor=Color3.Black();atlasMat.backFaceCulling=false;
const audio=new CityAudio(), metrics=new FrameMetrics();
$('mute').onclick=async()=>{await audio.toggle();$('mute').textContent=audio.muted?'Bật âm thanh':'Tắt âm thanh';};
const chunks=new Map();let agents=[],templates=[],routeKey='';let tool=null,roadStart=null,paused=false,busy=false,stats=null,lastAnchor='',timer;
function dispose(key){let pair=chunks.get(key);if(pair){pair.forEach(m=>{shadows.removeShadowCaster(m);m.dispose();});chunks.delete(key);}}
async function atlas(){if(shoreTex)shoreTex.dispose();const shore=Uint8Array.from(atob(await call('ShoreAtlas')),c=>c.charCodeAt(0));shoreTex=RawTexture.CreateRGBATexture(shore,512,512,scene,false,false,Texture.BILINEAR_SAMPLINGMODE);shoreTex.wrapU=shoreTex.wrapV=Texture.CLAMP_ADDRESSMODE;waterMat.setTexture('shoreMap',shoreTex);if(atlasMesh)atlasMesh.dispose();if(atlasTex)atlasTex.dispose();const raw=Uint8Array.from(atob(await call('TerrainAtlas')),c=>c.charCodeAt(0));atlasTex=RawTexture.CreateRGBATexture(raw,512,512,scene,false,false,Texture.BILINEAR_SAMPLINGMODE);atlasTex.wrapU=atlasTex.wrapV=Texture.CLAMP_ADDRESSMODE;atlasMat.diffuseTexture=atlasTex;atlasMesh=new Mesh('world atlas',scene);const data=new VertexData();data.positions=[0,-1.35,0,0,-1.35,2048,2048,-1.35,2048,2048,-1.35,0];data.normals=[0,1,0,0,1,0,0,1,0,0,1,0];data.uvs=[0,0,0,1,1,1,1,0];data.indices=[0,1,2,0,2,3];data.applyToMesh(atlasMesh);atlasMesh.material=atlasMat;atlasMesh.isPickable=false;}
function focus(x,z,radius=80){camera.setTarget(new Vector3(x*4+2,0,z*4+2));camera.alpha=-Math.PI*.72;camera.beta=.68;camera.radius=radius;camera.inertialAlphaOffset=camera.inertialBetaOffset=camera.inertialRadiusOffset=0;}
function clear(){for(const k of [...chunks.keys()])dispose(k);for(const a of agents){shadows.removeShadowCaster(a.mesh);a.mesh.dispose();}agents=[];lastAnchor='';routeKey='';}
function make(name,d,object,water=false){if(!d.indices.length)return null;const mesh=new Mesh(name,scene);const v=new VertexData();v.positions=d.positions;v.normals=d.normals;v.colors=d.colors;v.indices=d.indices;if(d.surface.length)v.uvs2=d.surface;v.applyToMesh(mesh);if(!water){const packed=new Float32Array(d.positions.length/3*2);for(let i=0;i<packed.length/2;i++){packed[i*2]=d.surface.length?d.surface[i*2]:-1;packed[i*2+1]=d.colors[i*4+3];}mesh.setVerticesData('xcityData',packed,false,2);}mesh.material=water?waterMat:material;mesh.hasVertexAlpha=false;mesh.receiveShadows=!water;mesh.isPickable=!object;if(object&&!safe)shadows.addShadowCaster(mesh);return mesh;}
const clamp=x=>Math.max(0,Math.min(1,x));const mix=(a,b,t)=>Color3.Lerp(new Color3(...a),new Color3(...b),t);
function atmosphere(){
const mode=$('light').value,t=mode==='day'?.44:mode==='sunset'?.737:mode==='night'?.92:(.43+(stats?.tick||0)*1.5/600)%1;
const elev=-Math.cos(t*Math.PI*2),day=clamp((elev+.08)/.42),band=Math.exp(-Math.pow((elev-.08)/.18,2));
const fog=mix([.06,.10,.18],[.71,.84,.90],day);const horizon=Color3.Lerp(fog,new Color3(.88,.58,.42),band*.82*day);
const zenith=Color3.Lerp(mix([.02,.04,.09],[.24,.50,.82],day),new Color3(.22,.27,.52),band*.8*day);
const pitch=(elev>=-.05?12+52*clamp(elev):26+26*clamp(-elev))*Math.PI/180,yaw=(-34+(t-.5)*110)*Math.PI/180;
sun.direction=new Vector3(Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
sun.diffuse=Color3.Lerp(mix([.42,.54,.82],[1,.96,.88],day),new Color3(1,.58,.32),band*.85*day);sun.intensity=.34+.64*day+band*.08;
ambient.intensity=.25+.4*day;scene.clearColor=new Color4(horizon.r,horizon.g,horizon.b,1);
scene.fogMode=Scene.FOGMODE_LINEAR;scene.fogStart=170;scene.fogEnd=560;scene.fogColor=horizon;
sky.update(horizon,zenith,sun.direction.scale(-1),1-day,band);finish.night=1-day;waterMat.setFloat('night',1-day);waterMat.setColor3('horizon',horizon);waterMat.setColor3('zenith',zenith);waterMat.setColor3('deep',Color3.Lerp(mix([.05,.12,.22],[.14,.34,.48],day),new Color3(.24,.29,.40),band*.55*day));waterMat.setColor3('shallow',Color3.Lerp(mix([.08,.18,.28],[.20,.50,.54],day),new Color3(.36,.40,.46),band*.55*day));waterMat.setVector3('sunDir',sun.direction.scale(-1));
}
function show(s){stats=s;atmosphere();$('money').textContent='₫ '+s.money.toLocaleString('vi-VN');$('pop').textContent='Dân '+s.population;$('tick').textContent='Tick '+s.tick;$('demand').textContent='R/C/I '+[s.residential,s.commercial,s.industrial].join('/');}
async function traffic(x,z,force){
const key=Math.floor(x/8)+':'+Math.floor(z/8);if(!force&&key===routeKey)return;routeKey=key;
const routes=await call('Routes',x,z);for(const a of agents){shadows.removeShadowCaster(a.mesh);a.mesh.dispose();}agents=[];
if(!templates.length)templates=await call('Agents');
for(let i=0;i<routes.length;i++){const t=templates[i%6],m=make('vehicle:'+i,t.geometry,true);if(!m)continue;agents.push({mesh:m,route:routes[i],speed:Math.max(2,t.speed),phase:i*.73,walk:false});if(i<8){const q=templates[6+i%4],n=make('citizen:'+i,q.geometry,true);if(n)agents.push({mesh:n,route:routes[i],speed:Math.max(.7,q.speed),phase:i*.91,walk:true});}}
}
function moveAgents(dt){if(paused)dt=0;for(const a of agents){const cells=a.route.cells,h=a.route.heights;const segments=cells.length-1;a.phase=(a.phase+dt*a.speed/4)%segments;let s=a.phase,idx=Math.min(segments-1,Math.floor(s)),f=s-idx,first=cells[idx],next=cells[idx+1],x0=Math.floor(first/512)*4+2,z0=(first%512)*4+2,x1=Math.floor(next/512)*4+2,z1=(next%512)*4+2;let dx=(x1-x0)/4,dz=(z1-z0)/4,dir=1,offset=a.walk?1.52:.58;a.mesh.position.set(x0+(x1-x0)*f+dz*offset*dir,h[idx]+(h[idx+1]-h[idx])*f+(a.walk?.055:0),z0+(z1-z0)*f-dx*offset*dir);a.mesh.rotation.y=Math.atan2(dx*dir,dz*dir);}}
async function frame(force=false){camera.target.x=Math.max(2,Math.min(2046,camera.target.x));camera.target.z=Math.max(2,Math.min(2046,camera.target.z));const x=Math.max(0,Math.min(511,Math.floor(camera.target.x/4))),z=Math.max(0,Math.min(511,Math.floor(camera.target.z/4)));const radius=mobile?(camera.radius>125?3:2):(camera.radius>125?4:camera.radius>70?3:2);const key=Math.floor(x/8)+':'+Math.floor(z/8)+':'+radius;if(!force&&key===lastAnchor)return;const started=performance.now();const f=await call('View',x,z,radius);metrics.bridge(performance.now()-started,f.changed.length);for(const k of f.removed)dispose(k);for(const c of f.changed){dispose(c.key);chunks.set(c.key,[make('ground:'+c.key,c.ground,false),make('objects:'+c.key,c.objects,true),make('water:'+c.key,c.water,false,true)].filter(Boolean));}show(f.stats);lastAnchor=key;await traffic(x,z,routeKey==='');}
async function center(){const [x,z]=await call('Start');focus(x,z,mobile?58:80);camera.target.y=await call('Elevation',x,z);window.xcityBootStage?.('Đang dựng địa hình…','Tạo bản đồ 3D từ dữ liệu C#.');await atlas();await frame(true);}
async function serial(fn){if(busy)return false;busy=true;try{return await fn();}catch(e){console.error(e);say(String(e));return false;}finally{busy=false;}}
function select(t,button){tool=t;roadStart=null;for(const b of document.querySelectorAll('footer button'))b.classList.remove('active');button.classList.add('active');say(t?t.name:'Camera: kéo để xoay, chuột phải để di chuyển, cuộn để zoom.');}
$('pan').onclick=()=>select(null,$('pan'));$('menuToggle').onclick=()=>{const open=document.body.classList.toggle('menu-open');$('menuToggle').setAttribute('aria-expanded',String(open));};
for(const t of await call('Catalog')){const b=document.createElement('button');b.textContent=t.name;b.title='Giá '+t.cost+' · mở khóa '+t.unlock+' dân';b.dataset.type=t.type;b.dataset.model=t.model;b.onclick=()=>select(t,b);$('tools').append(b);}
scene.onPointerObservable.add(e=>{if(!tool||!e.pickInfo?.hit||!e.pickInfo.pickedPoint)return;const p=e.pickInfo.pickedPoint,x=Math.floor(p.x/4),z=Math.floor(p.z/4);if(e.type!==PointerEventTypes.POINTERTAP)return;serial(async()=>{let ok;if(tool.type===1||tool.type===9){if(!roadStart){roadStart=[x,z];say('Chọn điểm kết thúc đường');return;}ok=await call(tool.type===9?'BridgeTyped':'BuildRoadTyped',...roadStart,x,z,Number($('roadType').value));routeKey='';roadStart=null;}else ok=await call('Build',x,z,tool.type,tool.model);if(ok)audio.play(tool.type===9?'bridge':tool.type===0?'bulldoze':'build');say(ok?'Đã xây dựng':'Không thể xây tại vị trí này');await frame(true);});},PointerEventTypes.POINTERTAP);
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Tiếp tục':'Tạm dừng';};
$('undo').onclick=()=>serial(async()=>{if(await call('Undo'))audio.play('undo');routeKey='';await frame(true);});
$('new').onclick=()=>serial(async()=>{if(!confirm('Tạo thành phố mới? Hãy lưu thành phố hiện tại trước.'))return;await call('NewCity',Number($('map').value),Number($('seed').value)||1);clear();await center();});
$('save').onclick=()=>serial(async()=>{await store($('slot').value,await call('Save'));say('Đã lưu vào IndexedDB');});
$('load').onclick=()=>serial(async()=>{const s=await store($('slot').value);if(!s||!await call('Load',s)){say('Ô lưu trống hoặc dữ liệu không hợp lệ');return;}clear();await center();say('Đã tải thành phố');});
$('loan').onclick=()=>serial(async()=>{say(await call('Loan')?'Đã vay':'Không thể vay');await frame(true);});
$('bridge').onclick=()=>select({type:9,name:'Cầu — chọn hai đầu'},$('bridge'));
$('exportSave').onclick=()=>serial(async()=>{const blob=new Blob([await call('Save')],{type:'application/json'});const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download='xcity-save.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);});
$('importSave').onchange=()=>serial(async()=>{const input=$('importSave'),file=input.files[0];if(!file)return;try{if(file.size>32*1024*1024)throw Error('Tệp lưu vượt 32 MB');if(!await call('Load',await file.text()))throw Error('Save không hợp lệ');clear();await center();say('Đã nhập thành phố');}finally{input.value='';}});
$('delete').onclick=()=>serial(async()=>{if(confirm('Xóa ô lưu '+$('slot').value+'?')){await store($('slot').value,null);say('Đã xóa ô lưu');}});
$('budgetClose').onclick=()=>$('budgetPanel').close();
$('budget').onclick=()=>serial(async()=>{const b=await call('Budget');$('budgetStats').textContent='Thu '+b.income+' · Chi '+b.spending+' · Nợ '+b.loan+' · Việc làm '+b.jobs+' · Hài lòng '+b.happiness+'%';const box=$('budgetSliders');box.replaceChildren();function sliders(names,values,method,min,max){names.forEach((name,i)=>{const l=document.createElement('label'),title=document.createElement('span'),input=document.createElement('input'),out=document.createElement('output');title.textContent=name;input.type='range';input.min=min;input.max=max;input.value=values[i];out.textContent=input.value+'%';input.oninput=()=>out.textContent=input.value+'%';input.onchange=()=>serial(()=>call(method,i,Number(input.value)));l.append(title,input,out);box.append(l);});}sliders(['Thuế dân cư','Thuế thương mại','Thuế công nghiệp'],b.taxes,'Tax',0,20);sliders(['Giáo dục','Y tế','Cảnh sát','Cứu hỏa','Rác'],b.funding,'Funding',50,150);$('budgetPanel').showModal();});
$('light').onchange=atmosphere;let overlay=false;$('overlay').onclick=()=>serial(async()=>{overlay=!overlay;await call('Overlay',overlay);clear();await frame(true);});$('preview').onclick=()=>serial(async()=>{paused=true;const [x,z]=await call('Preview');clear();focus(x,z,100);await atlas();await frame(true);say('Thành phố mẫu gốc XCity — dùng để đối chiếu hình ảnh');});
await center();$('status').textContent='';window.xcityBootStage?.('Đang hiển thị thành phố…','Đang biên dịch shader và tạo khung hình đầu tiên.');
engine.runRenderLoop(()=>{const dt=engine.getDeltaTime();metrics.frame(dt);moveAgents(Math.min(.1,dt/1000));finish.time=performance.now()/1000;sky.time(finish.time);waterMat.setFloat('time',finish.time);waterMat.setVector3('cameraPosition',camera.position);scene.render();});window.addEventListener('resize',()=>engine.resize());
timer=setInterval(()=>serial(async()=>{if(!paused){show(await call('Tick'));await frame(true);}else await frame();}),1500);
// Diagnostic API uses exactly the same C# bridge and renderer as UI.
window.xcity={benchmark:()=>metrics.report(),resetBenchmark:()=>metrics.reset(),profile:()=>({mobile,safe,webgl:engine.webGLVersion,scaling:engine.getHardwareScalingLevel()}),lighting:()=>({night:finish.night,ready:scene.isReady(),fps:engine.getFps()}),camera:()=>({radius:camera.radius,beta:camera.beta,target:[camera.target.x,camera.target.z],atlas:!!atlasMesh,frames:scene.getFrameId()}),focus:async(r)=>serial(async()=>{camera.radius=r;await frame(true);return true;}),stats:()=>stats,agents:()=>agents.length,geometry:()=>({chunks:chunks.size,vertices:scene.meshes.reduce((n,m)=>n+m.getTotalVertices(),0)}),start:()=>call('Start'),schema:()=>call('Schema'),road:(...args)=>serial(async()=>{const ok=await call('BuildRoadTyped',...args);routeKey='';await frame(true);return ok;}),build:(...args)=>serial(async()=>{const ok=await call('Build',...args);routeKey='';await frame(true);return ok;}),pause:()=>{paused=true;},save:()=>call('Save'),preview:()=>serial(async()=>{paused=true;const [x,z]=await call('Preview');clear();focus(x,z,100);await atlas();await frame(true);return {stats,geometry:window.xcity.geometry(),agents:agents.length};})};
await scene.whenReadyAsync();scene.render();window.xcityReady=true;window.xcityBootDone?.();
}catch(e){window.xcityError=String(e);window.xcityBootFail?.(e);$('status').textContent='Lỗi khởi động: '+e;console.error(e);}
};
