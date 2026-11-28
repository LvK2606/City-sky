(function(){
'use strict';
const $=id=>document.getElementById(id), started=Date.now();
let loaded=0,requested=0,last='',failed=false;
const diagnostics={stage:'html',resources:[],userAgent:navigator.userAgent,viewport:[innerWidth,innerHeight]};
window.xcityBootDiagnostics=diagnostics;
function stage(name,detail){diagnostics.stage=name;$('bootMessage').textContent=name;if(detail)$('bootDetail').textContent=detail;}
window.xcityBootStage=stage;
function fail(error){if(window.xcityReady||failed)return;failed=true;let msg=String(error?.message||error||'Lỗi không xác định');window.xcityError=msg;diagnostics.error=msg;stage('Không khởi động được game',msg);$('bootProgress').removeAttribute('value');$('bootRetry').hidden=false;$('bootSafe').hidden=false;$('bootCopy').hidden=false;}
window.xcityBootFail=fail;
window.xcityBootDone=function(){failed=false;diagnostics.stage='ready';diagnostics.elapsedMs=Date.now()-started;document.body.classList.remove('booting');$('bootPanel').hidden=true;};
$('bootRetry').onclick=()=>location.reload();
$('bootSafe').onclick=()=>{const url=new URL(location.href);url.searchParams.set('quality','safe');location.replace(url);};
$('bootCopy').onclick=async()=>{const value=JSON.stringify(diagnostics,null,2);try{await navigator.clipboard.writeText(value);$('bootDetail').textContent='Đã sao chép thông tin lỗi.';}catch{prompt('Sao chép thông tin lỗi:',value);}};
window.addEventListener('error',e=>{if(!window.xcityReady)fail(e.error||e.message||('Không tải được '+(e.target?.src||'tài nguyên')));});
window.addEventListener('unhandledrejection',e=>{if(!window.xcityReady)fail(e.reason);});
function script(src,autostart){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;if(autostart===false)s.setAttribute('autostart','false');s.onload=resolve;s.onerror=()=>reject(new Error('Không tải được '+src));document.head.append(s);});}
async function fetchResource(type,name,uri,integrity){
 if(type==='dotnetjs')return null;
 requested++;last=name;
 for(let attempt=0;attempt<3;attempt++){
  try{
   const opts={credentials:'same-origin',cache:attempt?'reload':'default'};if(integrity)opts.integrity=integrity;
   const response=await fetch(uri,opts);
   if(!response.ok)throw Error('HTTP '+response.status+' — '+name);
   if((response.headers.get('content-type')||'').includes('text/html')&&!name.endsWith('.html'))throw Error('Máy chủ trả trang đăng nhập hoặc HTML thay cho '+name);
   loaded++;stage('Đang tải lõi mô phỏng…',loaded+'/'+requested+' tài nguyên · '+name);
   diagnostics.loaded=loaded;diagnostics.requested=requested;return response;
  }catch(e){if(attempt===2){diagnostics.resources.push({name,error:String(e)});throw e;}await new Promise(r=>setTimeout(r,400*(attempt+1)));}
 }
}
(async()=>{try{
 if(typeof WebAssembly==='undefined')throw Error('Trình duyệt không hỗ trợ WebAssembly. Hãy mở bằng Chrome Android.');
 stage('Đang tải engine 3D…','Kết nối máy chủ và tải Babylon.js.');
 await script('game.js');
 stage('Đang tải .NET WebAssembly…','Đang tải tài nguyên mô phỏng.');
 await script('_framework/blazor.webassembly.js',false);
 if(!window.Blazor)throw Error('Không tải được Blazor.');
 await Blazor.start({loadBootResource:(type,name,uri,integrity)=>type==='dotnetjs'?null:fetchResource(type,name,uri,integrity)});
 }catch(e){fail(e);}})();
setInterval(()=>{if(window.xcityReady||failed)return;if(Date.now()-started>20000){$('bootRetry').hidden=false;$('bootSafe').hidden=false;if(!loaded)$('bootDetail').textContent='Mạng chậm hoặc tài nguyên chưa tải xong. Có thể thử tải lại hoặc mở Chrome.';}},4000);
})();
