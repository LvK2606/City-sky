import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const sites=[
 {name:'baseline',origin:'https://city-6bz3nixkh-lekhoa20042606-8477s-projects.vercel.app',commit:'544be5adc242a9b33de0f6aa0cf3f669672677df',label:'ALPHA 6.2.1'},
 {name:'candidate',origin:'https://city-ocwdldv2u-lekhoa20042606-8477s-projects.vercel.app',commit:'62a7257b3cbe2ceedc8c117544fceaa354a37470',label:'ALPHA 6.2.2'}
];
const secret=process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
await mkdir('comparison',{recursive:true});
const report={status:'FAIL',environment:'same CI runner; software SwiftShader WebGL; mobile emulation, not a physical GPU',measurementMs:20000,scenarios:[]};
const redact=s=>secret?String(s).replaceAll(secret,'[REDACTED]'):String(s);
let browser;
try{
 if(!secret)throw Error('Automation credential missing');
 for(const site of sites){
  let ok=false;
  for(let attempt=0;attempt<30;attempt++){
   const r=await fetch(site.origin+'/',{headers:{'x-vercel-protection-bypass':secret},redirect:'manual',signal:AbortSignal.timeout(15000)}).catch(()=>null);
   if(r?.status===200&&(await r.text()).includes(site.label)){ok=true;break}await sleep(5000);
  }
  assert.ok(ok,site.name+' deployment not ready or authentication failed');
 }
 browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
 for(const config of [{name:'desktop',viewport:{width:1280,height:720}},{name:'mobile',viewport:{width:800,height:360},deviceScaleFactor:1,isMobile:true,hasTouch:true}]){
  for(const site of sites){
   const {name,...options}=config;
   const result={site:site.name,commit:site.commit,viewport:name,errors:[],pageErrors:[],httpErrors:[],status:'FAIL'};
   report.scenarios.push(result);
   const context=await browser.newContext({...options,serviceWorkers:'block'});
   await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==site.origin)return route.abort();
    // A manual redirect response prevents forwarding the credential to any other origin.
    const response=await route.fetch({headers:{...req.headers(),'x-vercel-protection-bypass':secret},maxRedirects:0});
    await route.fulfill({response});
   });
   const page=await context.newPage();
   page.on('pageerror',e=>result.pageErrors.push(redact(e.message)));
   page.on('console',m=>{if(m.type()==='error')result.errors.push(redact(m.text()).slice(0,1000))});
   page.on('response',r=>{if(r.status()>=400)result.httpErrors.push({path:new URL(r.url()).pathname,status:r.status()})});
   try{
    const nav=await page.goto(site.origin+'/?qa=1',{waitUntil:'domcontentloaded',timeout:90000});
    assert.equal(nav?.status(),200);assert.equal(new URL(page.url()).origin,site.origin);
    await page.waitForFunction(()=>window.citySkyDiagnostics?.().ready,{},{timeout:120000});
    await page.waitForFunction(()=>{const d=window.citySkyDiagnostics();return d.chunks>=50&&d.shaderReady&&d.waterReady&&d.agents>0},{},{timeout:180000});
    const math=await page.evaluate(()=>window.citySkyQA.mathChecks());assert.ok(math.length>=12&&math.every(v=>v.pass));
    const variants=await page.evaluate(()=>window.citySkyQA.shaderVariantChecks());assert.ok(variants.some(v=>v.architecture)&&variants.some(v=>!v.architecture)&&variants.every(v=>v.architecture===v.define));
    result.menuReachable=await page.locator('#menu').evaluate(e=>{const r=e.getBoundingClientRect(),el=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&e.contains(el)});
    if(site.name==='candidate')assert.ok(result.menuReachable,'Menu is clipped');
    await page.evaluate(()=>{window.citySkyQA.setDay(0,12.5);window.citySkyQA.setPlaying(true);window.citySkyQA.resetFrames()});
    result.before=await page.evaluate(()=>window.citySkyQA.report());await page.waitForTimeout(20000);
    result.steady=await page.evaluate(()=>window.citySkyQA.report());
    assert.ok(result.steady.frames?.frames>0,'No frame samples');
    if(site.name==='candidate'){
     const d=result.steady.dynamics;assert.ok(d.gate.steps<=d.gate.frame+1,'Frame gate exceeded');assert.ok(d.flushes>0&&d.packets===d.flushes+d.coalesced+d.pendingPackets,'Dynamic packet accounting');
    }
    await page.evaluate(()=>{window.citySkyQA.setPlaying(false);window.citySkyQA.setDay(0,12.5)});
    await page.waitForTimeout(1500);
    const prefix='comparison/'+site.name+'-'+name;
    await page.screenshot({path:prefix+'-day.png',timeout:90000});
    await page.evaluate(()=>window.citySkyQA.setDay(2,12.5));await page.waitForTimeout(1500);
    await page.screenshot({path:prefix+'-night.png',timeout:90000});
    if(site.name==='candidate'){
     await page.locator('#menu').click({timeout:30000});assert.ok(await page.locator('#panel').isVisible());
     await page.locator('#save').click({timeout:30000});await page.waitForFunction(()=>document.getElementById('notice').textContent==='Đã lưu',{},{timeout:60000});
     await page.locator('#load').click({timeout:30000});await page.waitForFunction(()=>document.getElementById('notice').textContent==='Đã tải',{},{timeout:60000});
     result.saveLoad='PASS';
    }
    assert.equal(result.pageErrors.length,0,'Page errors');assert.ok(!result.errors.some(l=>/shader|compilation error|unable to compile|exception/i.test(l)),'Renderer errors');
    assert.ok(!result.httpErrors.some(x=>x.path.startsWith('/_framework/')||x.path.endsWith('.mjs')),'Resource errors');result.status='PASS';
   }catch(e){result.failure=redact(e.message).split('\n')[0];throw e}
   finally{await context.close();await writeFile('comparison/report.json',JSON.stringify(report,null,2))}
  }
 }
 report.status='PASS';
 report.performance=report.scenarios.filter(x=>x.site==='candidate').map(c=>{const b=report.scenarios.find(x=>x.site==='baseline'&&x.viewport===c.viewport);return {viewport:c.viewport,baselineFPS:b.steady.frames.fps,candidateFPS:c.steady.frames.fps,baselineVertices:b.steady.dynamics.vertices,candidateVertices:c.steady.dynamics.vertices,baselinePackets:b.steady.dynamics.packets-b.before.dynamics.packets,candidatePackets:c.steady.dynamics.packets-c.before.dynamics.packets,candidateSimSeconds:c.steady.dynamics.gate.simSeconds-c.before.dynamics.gate.simSeconds,comparableWorkload:false,physicalParity:'UNVERIFIED'}});
}catch(e){report.failure=redact(e.message).split('\n')[0];process.exitCode=1}
finally{await browser?.close();await writeFile('comparison/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));}
