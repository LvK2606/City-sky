import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const origin='https://city-rhiakdths-lekhoa20042606-8477s-projects.vercel.app';
const deploymentCommit='949066e16abf78a114252e002d5f5c57fc60eefa';
const secret=process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
await mkdir('live-evidence',{recursive:true});
const report={origin,deploymentCommit,environment:'Chromium software WebGL; mobile viewport emulation only',started:new Date().toISOString(),authentication:'not tested',scenarios:[],status:'FAIL'};
const redact=s=>secret?String(s).replaceAll(secret,'[REDACTED]'):String(s);
let browser;
try {
 if(!secret){report.authentication='missing GitHub repository secret';throw Error('VERCEL_AUTOMATION_BYPASS_SECRET not configured in GitHub Actions')}
 browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
 for(const config of [{name:'desktop',viewport:{width:1280,height:720}},{name:'mobile-landscape',viewport:{width:800,height:360},deviceScaleFactor:1,isMobile:true,hasTouch:true}]){
  const {name,...options}=config;
  const result={name,errors:[],httpErrors:[],status:'FAIL'};report.scenarios.push(result);
  const context=await browser.newContext({...options,serviceWorkers:'block'});
  // Never forward the bypass credential to another origin, including redirects.
  await context.route('**/*',async route=>{
    const req=route.request();const url=new URL(req.url());
    if(url.origin!==origin)return route.abort();
    return route.continue({headers:{...req.headers(),'x-vercel-protection-bypass':secret}});
  });
  const page=await context.newPage();
  page.on('pageerror',e=>result.errors.push(redact(e.message).slice(0,1000)));
  page.on('console',m=>{if(m.type()==='error')result.errors.push(redact(m.text()).slice(0,1000))});
  page.on('response',r=>{if(r.status()>=400)result.httpErrors.push({path:new URL(r.url()).pathname,status:r.status()})});
  try{
   const nav=await page.goto(origin+'/?qa=1&webgl',{waitUntil:'domcontentloaded',timeout:60000});
   result.httpStatus=nav?.status();result.finalOrigin=new URL(page.url()).origin;result.title=await page.title();
   assert.equal(result.finalOrigin,origin,'Vercel login redirect / wrong origin');
   assert.equal(result.httpStatus,200,'Vercel navigation not 200');
   assert.match(result.title,/City Sky/i,'Wrong application');
   report.authentication='PASS';
   await page.waitForFunction(()=>window.citySkyDiagnostics?.().ready,{},{timeout:120000});
   await page.waitForFunction(()=>{const d=window.citySkyDiagnostics();return d.chunks>=4&&d.waterReady&&d.shaderReady&&d.agents>0},{},{timeout:120000});
   const math=await page.evaluate(()=>window.citySkyQA.mathChecks());assert.ok(math.length>=12&&math.every(x=>x.pass),'Math checks failed');
   const variants=await page.evaluate(()=>window.citySkyQA.shaderVariantChecks());assert.ok(variants.some(v=>v.architecture)&&variants.some(v=>!v.architecture)&&variants.every(v=>v.architecture===v.define),'Shader variants mismatch');
   result.mathChecks=math.length;result.shaderVariants=variants.length;
   result.initial=await page.evaluate(()=>window.citySkyDiagnostics());
   await page.screenshot({path:'live-evidence/'+name+'-day.png',timeout:90000});
   await page.evaluate(()=>window.citySkyQA.resetFrames());await page.waitForTimeout(10000);
   result.steady=await page.evaluate(()=>window.citySkyQA.report());
   await page.locator('#day').click({timeout:30000});await page.locator('#day').click({timeout:30000});await page.waitForTimeout(1000);
   await page.screenshot({path:'live-evidence/'+name+'-night.png',timeout:90000});
   if(name==='desktop'){
    await page.locator('#menu').click({timeout:30000});
    await page.locator('#save').click({timeout:30000});await page.waitForFunction(()=>document.getElementById('notice').textContent==='Đã lưu',{},{timeout:60000});
    await page.locator('#load').click({timeout:30000});await page.waitForFunction(()=>document.getElementById('notice').textContent==='Đã tải',{},{timeout:60000});
    result.saveLoad='PASS';
   }
   assert.ok(!result.errors.some(l=>/shader|compilation error|unable to compile|exception/i.test(l)),'Renderer error');
   assert.ok(!result.httpErrors.some(x=>x.path.startsWith('/_framework/')||x.path.endsWith('.mjs')),'Runtime resource HTTP error');
   result.status='PASS';
  }catch(e){result.failure=redact(e.message).split('\n')[0];throw e}
  finally{await context.close();await writeFile('live-evidence/report.json',JSON.stringify(report,null,2))}
 }
 report.status='PASS';
}catch(e){report.failure=redact(e.message).split('\n')[0];process.exitCode=1}
finally{await browser?.close();report.finished=new Date().toISOString();await writeFile('live-evidence/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));}
