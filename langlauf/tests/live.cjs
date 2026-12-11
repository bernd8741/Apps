const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({headless:true});
 const p=await b.newPage({viewport:{width:1366,height:900}});
 const errors=[];p.on('pageerror',e=>errors.push(String(e)));
 await p.goto('https://bernd8741.github.io/Apps/langlauf/?check='+Date.now(),{waitUntil:'domcontentloaded',timeout:45000});
 await p.waitForFunction(()=>document.querySelector('header')?.innerText.includes('v1.3'),{},{timeout:20000});
 console.log('PAGES: '+await p.locator('header').innerText());
 await p.locator('#bfDirect').click();
 await p.waitForFunction(()=>!document.querySelector('#bfDirect')?.disabled,{},{timeout:110000});
 console.log('LIVE private Bergfex direct import: '+await p.locator('#bfProgress').innerText());
 
 await p.waitForFunction(()=>document.querySelector('#reportFeed')?.innerText.includes('Letzter Importversuch'),{},{timeout:25000});
 const feed=await p.evaluate(()=>state.reports);let found=0;
 for(const [id,d] of Object.entries(feed)){let fields=d.sources?.find(x=>x.source==='operator')?.fields||{};if(typeof fields.snow_cm==='number'){await p.locator('#rank [data-id="'+id+'"]').click();assert.ok((await p.locator('#detail').innerText()).includes(fields.snow_cm+' cm'));found++}if(typeof fields.open_count==='number'&&typeof fields.total_count==='number'){await p.locator('#rank [data-id="'+id+'"]').click();assert.ok((await p.locator('#detail').innerText()).includes(fields.open_count+'/'+fields.total_count+' Loipen'));found++}}
 assert.ok(found>0,'No actual operator values');console.log('LIVE reports: '+found+' real operator metrics visible.');
 await p.waitForSelector('.weathercard',{timeout:35000});
 const n=await p.locator('.weathercard').count();assert.equal(n,5);
 console.log('LIVE weather: '+n+' forecast cards; '+await p.locator('.weathercard').first().innerText());
 const realMap=await p.evaluate(()=>!!window.L&&!!document.querySelector('#map .leaflet-tile-loaded'));
 console.log('LIVE map tiles: '+realMap); if(realMap){const sizes=await p.locator('#map .leaflet-control-attribution svg').evaluateAll(nodes=>nodes.map(n=>({w:n.getBoundingClientRect().width,h:n.getBoundingClientRect().height})));assert.ok(sizes.every(x=>x.w<=20&&x.h<=20),'Oversized attribution SVG'); await p.evaluate(()=>map.setView([47.3,15.2],7));await p.waitForSelector('.map-cluster');assert.equal(await p.locator('.map-label').count(),0);await p.locator('#fullMap').click();assert.ok(await p.locator('#mapShell').evaluate(e=>e.classList.contains('fullmap')));await p.evaluate(()=>map.setView([47.34985,15.46138],13));await p.waitForSelector('.map-label');await p.locator('.map-marker').filter({hasText:'Teichalm'}).click();await p.waitForSelector('.map-quick');assert.match(await p.locator('.map-quick').innerText(),/Teichalm/);assert.match(await p.locator('.weatherbox h3').innerText(),/Teichalm/);await p.keyboard.press('Escape');if(await p.locator('#mapShell').evaluate(e=>e.classList.contains('fullmap')))await p.locator('#fullMap').click();console.log('LIVE map clustering, attribution size, zoom labels, fullscreen popup and named weather verified.');}
 if(realMap){await p.locator('#layer').selectOption('depth');await p.locator('#gridBtn').click();await p.waitForFunction(()=>document.querySelector('#gridNote').innerText.includes('Grobes 6'),{},{timeout:35000});console.log('LIVE weather grid: visible')}
 await p.locator('#address').fill('Graz, Österreich');await p.locator('#search').click();await p.locator('#results button').first().click({timeout:20000});
 await p.waitForFunction(()=>document.querySelector('#originNote').innerText.includes('Fahrzeiten geschätzt'),{},{timeout:30000});
 console.log('LIVE address and route matrix: completed.');
 assert.deepEqual(errors,[]);
 await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
