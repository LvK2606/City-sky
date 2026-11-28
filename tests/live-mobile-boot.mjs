import {chromium} from 'playwright';import {mkdir,writeFile} from 'node:fs/promises';import assert from 'node:assert/strict';
const origin='https://city-6bz3nixkh-lekhoa20042606-8477s-projects.vercel.app',secret=process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
const report={origin,commit:'544be5adc242a9b33de0f6aa0cf3f669672677df',environment:'Linux Chromium SwiftShader, Android viewport/user-agent simulation, not actual Android hardware',status:'FAIL',cases:[]};
const redact=x=>secret?String(x).replaceAll(secret,'[REDACTED]'):String(x);
await mkdir('boot-evidence',{recursive:true});let browser;
try{
 assert.ok(secret,'missing CI secret');
 let ready=false;for(let i=0;i<40;i++){const r=await fetch(origin+'/',{headers:{'x-vercel-protection-bypass':secret},redirect:'manual',signal:AbortSignal.timeout(12000)}).catch(()=>null);if(r?.status===200&&(await r.text()).includes('ALPHA 6.2.1')){ready=true;break}await new Promise(r=>setTimeout(r,5000))}assert.ok(ready,'deployment unavailable');
 browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
 for(const c of [{name:'android-portrait-default',viewport:{width:360,height:720},dpr:3,query:'',inject:false},{name:'android-landscape-default',viewport:{width:800,height:360},dpr:3,query:'',inject:false},{name:'webgpu-init-and-dispose-failure',viewport:{width:800,height:360},dpr:1,query:'?webgpu',inject:true}]){
  const entry={name:c.name,status:'FAIL',errors:[],httpErrors:[]};report.cases.push(entry);
  const ctx=await browser.newContext({viewport:c.viewport,deviceScaleFactor:c.dpr,isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (Linux; Android 13; CPH2251) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36',serviceWorkers:'block'});
  await ctx.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());if(url.origin!==origin)return route.abort();
   const r=await route.fetch({headers:{...req.headers(),'x-vercel-protection-bypass':secret},maxRedirects:0});
   if(c.inject&&url.pathname==='/game.mjs'&&r.ok()){
    // Replace only the dependency passed into the live renderer selector.
    // Leave the deployed renderer.mjs logic unchanged; never modify the actual deployment.
    const source=await r.text(),anchor="selectRenderer({B,canvas:$('world'),gpu:navigator.gpu";
    const replacement="selectRenderer({B:{...B,WebGPUEngine:class{constructor(){window.injectedGpu=true}async initAsync(){throw Error('Injected adapter failure')}dispose(){throw TypeError(\"Cannot read properties of undefined (reading 'dispose')\")}}},canvas:$('world'),gpu:{}";
    assert.ok(source.includes(anchor),'fault injection anchor missing');
    const headers={...r.headers()};delete headers['content-length'];delete headers['content-encoding'];delete headers['etag'];
    await route.fulfill({response:r,headers,body:source.replace(anchor,replacement)});return;
   }
   await route.fulfill({response:r});
  });
  const page=await ctx.newPage();page.on('pageerror',e=>entry.errors.push(redact(e.message)));page.on('response',r=>{if(r.status()>=400)entry.httpErrors.push({path:new URL(r.url()).pathname,status:r.status()})});
  try{
   const nav=await page.goto(origin+'/'+c.query,{waitUntil:'domcontentloaded',timeout:90000});assert.equal(nav.status(),200);assert.equal(new URL(page.url()).origin,origin);
   await page.waitForFunction(()=>window.citySkyDiagnostics?.().ready||window.citySkyBootError,{},{timeout:150000});
   const state=await page.evaluate(()=>({error:window.citySkyBootError||null,diagnostics:window.citySkyDiagnostics?.(),injected:window.injectedGpu||false,injectError:window.injectError||null,loading:document.getElementById('loading').hidden}));
   entry.boot=state;assert.equal(state.error,null);assert.ok(state.loading);assert.equal(state.diagnostics.rendererInfo.selected,'webgl');
   if(c.inject){assert.ok(state.injected,'fault injection not executed');assert.match(state.diagnostics.rendererInfo.cleanupError,/dispose/)}
   await page.waitForFunction(()=>{const d=window.citySkyDiagnostics();return d.chunks>=4&&d.waterReady&&d.shaderReady&&d.frames?.frames>0},{},{timeout:150000});
   entry.render=await page.evaluate(()=>window.citySkyDiagnostics());assert.equal(entry.errors.length,0);assert.equal(entry.httpErrors.filter(x=>x.path.startsWith('/_framework/')||x.path.endsWith('.mjs')).length,0);
   await page.screenshot({path:'boot-evidence/'+c.name+'.png',timeout:90000});entry.status='PASS';
  }catch(e){entry.failure=redact(e.message).split('\n')[0];throw e}finally{await ctx.close();await writeFile('boot-evidence/report.json',JSON.stringify(report,null,2))}
 }
 report.status='PASS';
}catch(e){report.failure=redact(e.message).split('\n')[0];process.exitCode=1}
finally{await browser?.close();await writeFile('boot-evidence/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report))}
