const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({headless:true}),p=await b.newPage({viewport:{width:1366,height:900}});
 const errors=[];p.on('pageerror',e=>errors.push(String(e)));
 const html = require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
 const version = html.match(/<header>.*?\b(v\d+\.\d+(?:\.\d+)?)\b/s)?.[1];
 assert.ok(version,'Missing app version in header');
 // Pages may still be serving the previous deployment when CI starts.
 for (let attempt=0;attempt<10;attempt++) {
  await p.goto('https://bernd8741.github.io/Apps/langlauf/?check='+Date.now(),{waitUntil:'domcontentloaded',timeout:45000});
  if ((await p.locator('header').innerText()).split(' · ').includes(version)) break;
  if (attempt===9) throw Error('Pages has not published '+version);
  await p.waitForTimeout(10000);
 }
 await p.waitForSelector('#appNav');
 console.log('PAGES: '+await p.locator('header').innerText());
 await p.waitForFunction(()=>document.querySelector('header .brand-icon')?.naturalWidth===512);
 const branding=await p.evaluate(async()=>{
  const link=document.querySelector('link[rel="manifest"]'), m=await (await fetch(link.href,{cache:'no-store'})).json();
  const dims=await Promise.all(m.icons.map(i=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve([img.naturalWidth,img.naturalHeight]);img.onerror=reject;img.src=new URL(i.src,link.href).href})));
  const reg=await Promise.race([navigator.serviceWorker.ready,new Promise(resolve=>setTimeout(()=>resolve(null),10000))]);
  return {name:m.name,display:m.display,start:m.start_url,scope:m.scope,dims,active:!!reg?.active,workerScope:reg?.scope,touch:!!document.querySelector('link[rel="apple-touch-icon"]'),favicon:!!document.querySelector('link[rel="icon"]')};
 });
 assert.equal(branding.name,'Loipenradar');assert.equal(branding.display,'standalone');assert.equal(branding.start,'./');assert.equal(branding.scope,'./');assert.deepEqual(branding.dims,[[192,192],[512,512]]);assert.ok(branding.active&&branding.workerScope.endsWith('/langlauf/'));assert.ok(branding.touch&&branding.favicon);
 console.log('PASS: Berg & Loipe logo, both icon files, standalone manifest, scoped service worker and favicon/touch icon.');

 const nav=async view=>p.locator('#appNav [data-view="'+view+'"]').click();
 const select=async id=>{await nav('rank');await p.locator('#rank [data-id="'+id+'"]').click();await p.locator('#sheetExpand').click();};
 assert.equal(await p.locator('#sheet').isVisible(),false);assert.equal(await p.locator('#appNav button').count(),4);
 assert.match(await p.locator('#legend').innerText(),/Mind. eine Loipe offen/);
 assert.equal(await p.evaluate(()=>color(areas.find(a=>a.id==='modriach'))),'#ad4848');
 await p.waitForFunction(()=>document.querySelector('#reportFeed')?.textContent.includes('Letzter Importversuch'),{},{timeout:30000});
 const n=await p.evaluate(()=>Object.values(state.reports).filter(x=>x.sources.some(s=>Object.keys(s.fields||{}).length)).length);assert.ok(n>0);
 console.log('LIVE report feed: '+n+' areas with values');
 await nav('rank');
 await p.selectOption('#minKm','10');
 assert.match(await p.locator('#rankFilterSummary').innerText(),/Mind. 10 km offen/);
 assert.ok(await p.evaluate(()=>[...document.querySelectorAll('#rank .area')].every(row=>{
  const area=areas.find(a=>a.id===row.dataset.id);
  return mapStatus(area).kind==='open' && report(area).km>=10;
 })));
 await p.selectOption('#minKm','0');
 assert.equal(await p.locator('#rank .area').count(),14);
 console.log('PASS LIVE minimum distance and filter reset');
 await select('ramsau');assert.equal(await p.locator('#sheet').getAttribute('data-snap'),'full');
 await p.locator('#detailTabs [data-detail-tab="trails"]').click();
 assert.ok(await p.locator('#detailTrails tbody tr').count()>0);
 await p.locator('#detailTabs [data-detail-tab="sources"]').click();assert.ok(await p.locator('#detailSources a[href*="snow-online.de"]').count()>0);
 await nav('weather');await p.waitForSelector('.weathercard',{timeout:35000});assert.equal(await p.locator('.weathercard').count(),5);
 await p.locator('#weatherArea').selectOption('teichalm');assert.match(await p.locator('#weatherContent h3').innerText(),/Teichalm/);
 await nav('map');
 await p.waitForFunction(()=>!!map&&!!document.querySelector('#map .leaflet-tile-loaded'),{},{timeout:30000});
 await p.evaluate(()=>{const a=areas.find(x=>x.id==='teichalm');map.setView([a.lat,a.lon],15,{animate:false});draw()});
 await p.locator('#map .leaflet-marker-icon[title^="Teichalm –"]').click();
 assert.equal(await p.locator('#sheetTitle').innerText(),'Teichalm');assert.equal(await p.locator('#sheet').getAttribute('data-snap'),'compact');
 const w=await p.evaluate(()=>{const a=areas.find(x=>x.id==='teichalm'),i=todayWeatherIndex(a),c=i>=0?wx(a,'weather_code',i):null;return {c,icon:iconWeather(c)[0]}});
 assert.notEqual(w.c,null);assert.equal(await p.locator('#sheetSummary .quick-weather-icon').innerText(),w.icon);
 await p.locator('#sheetExpand').click();assert.equal(await p.locator('#sheet').getAttribute('data-snap'),'full');
 await p.locator('#sheetClose').click();assert.equal(await p.locator('#sheet').isVisible(),false);
 const counts=await p.evaluate(()=>areas.filter(a=>!a.closedPermanent).map(a=>[a.id,routeRows(a,report(a)).length]));
 console.log('LIVE trail rows',JSON.stringify(counts));
 assert.ok(counts.every(([,n])=>n>0));
 console.log('LIVE map tiles, selected marker, weather icon, two-stage sheet and detail tabs verified');
 await nav('settings');await p.locator('#address').fill('Graz, Österreich');await p.locator('#search').click();
 await p.locator('#results button').first().click({timeout:20000});
 await p.waitForFunction(()=>!!state.origin,{},{timeout:20000});
 await p.locator('#homeBtn').click();await p.waitForSelector('#map .home-pin');
 const pos=await p.evaluate(()=>({center:map.getCenter(),origin:state.origin}));
 assert.ok(Math.abs(pos.center.lat-pos.origin.lat)<0.002&&Math.abs(pos.center.lng-pos.origin.lon)<0.002);
 console.log('LIVE address search and home map marker verified');
 await p.setViewportSize({width:390,height:844});await nav('rank');await p.locator('#rank [data-id="teichalm"]').click();
 assert.equal(await p.locator('#sheetSummary').isVisible(),true);assert.equal(await p.locator('#appNav').isVisible(),true);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2&&document.documentElement.scrollHeight<=innerHeight+2));
 await p.locator('#sheetExpand').click();await p.locator('#detailTabs [data-detail-tab="weather"]').click();assert.equal(await p.locator('#weatherPane').isVisible(),true);await nav('map');
 await p.reload();await p.waitForSelector('#appNav');assert.ok(await p.evaluate(()=>!!state.origin));assert.equal(await p.locator('#sheet').isVisible(),false);
 assert.deepEqual(errors,[]);console.log('PASS LIVE '+version+' mobile navigation, saved startpoint, source tabs and no document scrolling');
 await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
