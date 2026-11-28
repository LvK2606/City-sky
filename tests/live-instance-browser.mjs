import {chromium} from 'playwright';import {createServer} from 'node:http';import {readFile,mkdir,writeFile} from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';
const remote=process.env.CITY_EXPERIMENT_ORIGIN||null,secret=process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
const root=path.resolve('publish/wwwroot'),types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.json':'application/json','.css':'text/css'};
const server=createServer(async(req,res)=>{try{let p=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!p.startsWith(root+path.sep)&&p!==root)throw Error();if(p===root)p=path.join(root,'index.html');const data=await readFile(p);res.writeHead(200,{'content-type':types[path.extname(p)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end()}});
if(!remote)await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin=remote||'http://127.0.0.1:'+server.address().port;
const redact=x=>secret?String(x).replaceAll(secret,'[REDACTED]'):String(x);await mkdir('instance-evidence',{recursive:true});
const report={status:'FAIL',origin,environment:'Chromium SwiftShader, fixed 30 steps of 0.1s, CPU and GPU path same seed/camera; not hardware FPS',cases:[]};let browser;
try{
 if(remote){assert.ok(secret,'missing automation secret');let ready=false;for(let i=0;i<40;i++){const r=await fetch(origin+'/',{headers:{'x-vercel-protection-bypass':secret},redirect:'manual',signal:AbortSignal.timeout(12000)}).catch(()=>null);if(r?.status===200&&(await r.text()).includes('ALPHA 6.3 EXP3')){ready=true;break}await new Promise(r=>setTimeout(r,5000))}assert.ok(ready,'candidate preview not ready')}
 browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
 for(const mode of [{name:'cpu',query:''},{name:'verify',query:'&instances&vehicleInstances&verifyInstances'},{name:'gpu',query:'&instances&vehicleInstances'}]){
  const context=await browser.newContext({viewport:{width:800,height:360},serviceWorkers:'block'});if(remote)await context.route('**/*',async route=>{const req=route.request();if(new URL(req.url()).origin!==origin)return route.abort();const r=await route.fetch({headers:{...req.headers(),'x-vercel-protection-bypass':secret},maxRedirects:0});await route.fulfill({response:r})});const page=await context.newPage(),errors=[];const r={name:mode.name,errors,status:'FAIL'};report.cases.push(r);
  page.on('pageerror',e=>errors.push(redact(e.message)));page.on('console',m=>{if(m.type()==='error')errors.push(redact(m.text()).slice(0,1000))});
  try{
   const nav=await page.goto(origin+'/?qa=1&manualDynamics'+mode.query);assert.equal(nav.status(),200);assert.equal(new URL(page.url()).origin,origin);
   await page.waitForFunction(()=>window.citySkyDiagnostics?.().ready||window.citySkyBootError,{},{timeout:120000});
   assert.equal(await page.evaluate(()=>window.citySkyBootError??null),null);
   const scene=await page.evaluate(()=>window.citySkyQA.loadFixedScene());assert.ok(scene.chunks>=4,'Missing scene geometry');r.chunks=scene.chunks;await page.evaluate(()=>window.citySkyQA.setDay(0,12.5));const start=Date.now();r.snapshot=await page.evaluate(()=>window.citySkyQA.stepDynamics(30,.1));r.elapsedMs=Date.now()-start;
   const citizen=r.snapshot.groups.groups.find(g=>g.name==='Citizens');assert.ok(citizen,'citizen source missing');
   if(mode.name==='cpu'){assert.ok(citizen.vertices>0);r.vertices=citizen.vertices;r.triangles=citizen.triangles}
   else{
    const source=r.snapshot.source,render=r.snapshot.renderer.citizenInstances;
    assert.ok(source.agents>0&&render.instances>0&&render.vertices===source.sourceVertices);
    r.vertices=source.sourceVertices;r.triangles=source.sourceTriangles;
    if(mode.name==='verify'){assert.ok(source.checkedVertices>0);assert.ok(source.maxPositionError<=.001&&source.maxNormalError<=.0001,JSON.stringify(source))}
    if(mode.name==='gpu')assert.equal(citizen.vertices,0,'CPU citizen mesh still built');
    await page.waitForFunction(()=>window.citySkyDiagnostics().dynamics.citizenInstances.ready,{},{timeout:90000});
   }
   const vehicle=r.snapshot.groups.groups.find(g=>g.name==='Vehicles');assert.ok(vehicle);if(mode.name==='cpu'){r.vehicleVertices=vehicle.vertices;r.vehicleTriangles=vehicle.triangles;assert.ok(vehicle.vertices>0)}else{const source=r.snapshot.vehicleSource,render=r.snapshot.renderer.vehicleInstances;assert.ok(source.agents>0&&render.instances>0&&render.vertices===source.sourceVertices);r.vehicleVertices=source.sourceVertices;r.vehicleTriangles=source.sourceTriangles;if(mode.name==='verify'){assert.ok(source.checkedVertices>0&&source.maxPositionError<=.001&&source.maxNormalError<=.0001&&source.colorMismatch===0,JSON.stringify(source))}if(mode.name==='gpu')assert.equal(vehicle.vertices,0);await page.waitForFunction(()=>window.citySkyDiagnostics().dynamics.vehicleInstances.ready,{},{timeout:90000})}
   const reference=report.cases[0];assert.equal(r.vehicleVertices,reference.vehicleVertices);assert.equal(r.vehicleTriangles,reference.vehicleTriangles);assert.equal(r.vertices,reference.vertices);assert.equal(r.triangles,reference.triangles);
   await page.waitForFunction(()=>window.citySkyDiagnostics().shaderReady&&window.citySkyDiagnostics().waterReady,{},{timeout:90000});const frame=await page.evaluate(()=>window.citySkyDiagnostics().dynamics.gate.frame);await page.waitForFunction(f=>window.citySkyDiagnostics().dynamics.gate.frame>=f+2,frame,{timeout:90000});await page.screenshot({path:'instance-evidence/'+mode.name+'.png',timeout:90000});assert.equal(errors.length,0,errors.join('\n'));r.status='PASS';
  }catch(e){r.failure=redact(e.message);throw e}finally{await context.close();await writeFile('instance-evidence/report.json',JSON.stringify(report,null,2))}
 }
 // Exercise the independent live clock separately from the fixed-workload comparison.
 if(remote){
  const ctx=await browser.newContext({viewport:{width:800,height:360},serviceWorkers:'block'});
  await ctx.route('**/*',async route=>{const req=route.request();if(new URL(req.url()).origin!==origin)return route.abort();const r=await route.fetch({headers:{...req.headers(),'x-vercel-protection-bypass':secret},maxRedirects:0});await route.fulfill({response:r})});
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(redact(e.message)));page.on('console',m=>{if(m.type()==='error')errors.push(redact(m.text()).slice(0,1000))});
  const r={name:'scheduled-live',status:'FAIL',errors};report.scheduled=r;
  try{const nav=await page.goto(origin+'/?qa=1&instances&vehicleInstances&fixedSimulation');assert.equal(nav.status(),200);await page.waitForFunction(()=>window.citySkyDiagnostics?.().ready||window.citySkyBootError,{},{timeout:120000});assert.equal(await page.evaluate(()=>window.citySkyBootError??null),null);await page.waitForFunction(()=>{const d=window.citySkyDiagnostics();return d.chunks>=50&&d.dynamics.fixedClock.stepsTotal>=30&&d.dynamics.citizenInstances.instances>0&&d.dynamics.vehicleInstances.instances>0&&d.shaderReady&&d.waterReady},{},{timeout:180000});r.before=await page.evaluate(()=>window.citySkyQA.report());await page.evaluate(()=>window.citySkyQA.resetFrames());await page.waitForTimeout(20000);r.after=await page.evaluate(()=>window.citySkyQA.report());assert.ok(r.after.dynamics.fixedClock.stepsTotal>r.before.dynamics.fixedClock.stepsTotal);assert.ok(r.after.frames?.frames>0,'No rendered frame samples');assert.equal(errors.length,0,errors.join('\n'));await page.screenshot({path:'instance-evidence/scheduled-live.png',timeout:90000});r.status='PASS'}catch(e){r.failure=redact(e.message);throw e}finally{await ctx.close()}
 }
 report.status='PASS';
}catch(e){report.failure=redact(e.message);process.exitCode=1}
finally{await browser?.close();if(!remote)server.close();await writeFile('instance-evidence/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report))}
