const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({headless:true});
 const p=await b.newPage({viewport:{width:1366,height:900}});
 const errors=[];p.on('pageerror',e=>errors.push(String(e)));
 await p.goto('https://bernd8741.github.io/Apps/langlauf/?check='+Date.now(),{waitUntil:'domcontentloaded',timeout:45000});
 await p.waitForFunction(()=>document.querySelector('header')?.innerText.includes('v1.1'),{},{timeout:20000});
 console.log('PAGES: '+await p.locator('header').innerText());
 await p.waitForFunction(()=>document.querySelector('#reportFeed')?.innerText.includes('Letzter Importversuch'),{},{timeout:25000});
 await p.locator('#rank [data-id="teichalm"]').click();assert.match(await p.locator('#detail').innerText(),/10 cm/);
 await p.locator('#rank [data-id="ramsau"]').click();assert.match(await p.locator('#detail').innerText(),/4\/25 Loipen/);
 console.log('LIVE reports: Teichalm snow and Ramsau trail count visible.');
 await p.waitForSelector('.weathercard',{timeout:35000});
 const n=await p.locator('.weathercard').count();assert.equal(n,5);
 console.log('LIVE weather: '+n+' forecast cards; '+await p.locator('.weathercard').first().innerText());
 const realMap=await p.evaluate(()=>!!window.L&&!!document.querySelector('#map .leaflet-tile-loaded'));
 console.log('LIVE map tiles: '+realMap);
 if(realMap){await p.locator('#layer').selectOption('depth');await p.locator('#gridBtn').click();await p.waitForFunction(()=>document.querySelector('#gridNote').innerText.includes('Grobes 6'),{},{timeout:35000});console.log('LIVE weather grid: visible')}
 await p.locator('#address').fill('Graz, Österreich');await p.locator('#search').click();await p.locator('#results button').first().click({timeout:20000});
 await p.waitForFunction(()=>document.querySelector('#originNote').innerText.includes('Fahrzeiten geschätzt'),{},{timeout:30000});
 console.log('LIVE address and route matrix: completed.');
 assert.deepEqual(errors,[]);
 await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
