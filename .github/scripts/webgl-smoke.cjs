const { chromium } = require('playwright');
const fs = require('node:fs');
(async () => {
  fs.mkdirSync('webgl-evidence', { recursive: true });
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const errors = [], messages = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { messages.push(m.type()+': '+m.text()); if (m.type()==='error') errors.push(m.text()); });
  page.on('requestfailed', r => errors.push(r.url()+': '+r.failure()?.errorText));
  try {
    await page.goto('http://127.0.0.1:8765/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.xcityReady || window.xcityError, null, { timeout: 240000 });
    const state = await page.evaluate(() => ({ready: window.xcityReady === true, error: window.xcityError || null, width: document.querySelector('canvas').width, height: document.querySelector('canvas').height}));
    await page.waitForTimeout(8000);
    await page.screenshot({path:'webgl-evidence/desktop.png'});
    await page.setViewportSize({width: 844,height:390});
    await page.waitForTimeout(3000);
    await page.screenshot({path:'webgl-evidence/landscape.png'});
    fs.writeFileSync('webgl-evidence/state.json', JSON.stringify({state,errors,messages}, null, 2));
    if (!state.ready || state.error || !state.width || !state.height || errors.length) throw Error(JSON.stringify({state,errors}));
  } finally {
    await page.screenshot({path:'webgl-evidence/final.png'}).catch(()=>{});
    fs.writeFileSync('webgl-evidence/console.json', JSON.stringify({errors,messages},null,2));
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
