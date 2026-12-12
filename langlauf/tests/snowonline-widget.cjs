const {chromium}=require('playwright');const assert=require('node:assert/strict');
const ids=['teichalm','badmitterndorf','ramsau','hebalm','seefeld','joglland','hohentauern','tragoess'];
(async()=>{const b=await chromium.launch({headless:true});const p=await b.newPage({viewport:{width:1366,height:900}});
const errors=[];p.on('pageerror',e=>errors.push(String(e)));
await p.goto('https://bernd8741.github.io/Apps/langlauf/?widgetcheck='+Date.now(),{waitUntil:'domcontentloaded',timeout:45000});
await p.waitForFunction(()=>document.querySelector('header')?.innerText.includes('v1.9'),{},{timeout:75000});
await p.waitForFunction(()=>Object.keys(officialWidgets).length===8,{},{timeout:45000});
console.log('PAGES VERSION '+await p.locator('header').innerText());
for(const id of ids){
 await p.locator('#rank [data-id="'+id+'"]').click();
 const frame=p.locator('#snowOnlineEmbed iframe');await frame.waitFor({state:'visible',timeout:15000});
 const url=await frame.getAttribute('src');assert.ok(url.includes('/widget/langlauf/'));assert.equal(await p.locator('#snowOnlineEmbed iframe').count(),1);
 assert.match(await p.locator('#snowOnlineEmbed a').innerText(),/SnowOnline/);
 const body=frame.contentFrame().locator('body');await body.waitFor({state:'visible',timeout:20000});
 await body.getByText(/Schneehöhe|Schnee|Loipen|gespurt/i).first().waitFor({state:'visible',timeout:15000});
 console.log('LIVE WIDGET '+id+' loaded with snow/trail content and attribution');
}
await p.locator('#rank [data-id="modriach"]').click();assert.equal(await p.locator('#snowOnlinePanel').isVisible(),false);assert.equal(await p.locator('#snowOnlineEmbed iframe').count(),0);
await p.setViewportSize({width:390,height:844});await p.locator('#rank [data-id="badmitterndorf"]').click();await p.locator('#snowOnlineEmbed iframe').waitFor({state:'visible'});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),true);assert.deepEqual(errors,[]);
console.log('PASS 8 live embedded widgets, source attribution, area switching, missing-area fallback and mobile layout');
 await p.waitForFunction(()=>document.querySelector('#reportFeed')?.innerText.includes('Gebiete mit Berichtsdaten'),{},{timeout:25000});
 await p.waitForFunction(()=>state.reports.hohentauern?.sources?.some(s=>s.fields?.local_status)&&state.reports.badmitterndorf?.sources?.some(s=>s.url?.includes('Loipenbericht-Ausseerland')&&s.fields?.trail_entries?.length),{},{timeout:20000});
 const feed=await p.evaluate(()=>state.reports);let checked=0;
 for(const id of ['ramsau','seefeld','dachstein','niederthai','badmitterndorf']){
   const source=feed[id]?.sources?.find(s=>s.fields?.trail_entries?.length);
   assert.ok(source,'No actual trail entries for '+id);
   await p.locator('#rank [data-id="'+id+'"]').click();
   assert.match(await p.locator('#detail').innerText(),/Einzelne Loipen/);
   for(const style of ['skating','classic']){
     await p.locator('#'+style).click();
     const rows=source.fields.trail_entries.filter(t=>t[style]===true||t[style]==null);
     const table=p.locator('#detail table');
     assert.equal(await table.locator('tbody tr').count(),rows.length);
     for(const row of rows.filter(x=>x.open_km==null))assert.match(await table.innerText(),/—/);
   }
   assert.equal(await p.evaluate(id=>report(areas.find(a=>a.id===id)).km,id),null);
   checked+=source.fields.trail_entries.length;
   console.log('LIVE TRAILS '+id+' '+source.fields.open_count+'/'+source.fields.total_count+' rows; no fabricated aggregate');
 }
 await p.setViewportSize({width:1366,height:900});await p.locator('#skating').click();await p.waitForFunction(()=>!!document.querySelector('#sort option[value=longest]'),{},{timeout:20000});await p.locator('#sort').selectOption('longest');
 const expected=await p.evaluate(()=>areas.filter(a=>!a.closedPermanent&&Number.isFinite(report(a).longest)).sort((a,b)=>report(b).longest-report(a).longest)[0]?.id);assert.ok(expected);assert.equal(await p.locator('#rank .area').first().getAttribute('data-id'),expected);
 await p.waitForFunction(()=>!!window.L&&!!map&&!!state.weather.teichalm?.daily?.time,{},{timeout:35000});
 await p.evaluate(()=>{map.setView([47.34985,15.46138],15,{animate:false});draw()});
 // Select the real marker by its exact title; collision-free labels can be hidden.
 const marker=p.locator('#map .leaflet-marker-icon[title="Teichalm"]');
 await marker.waitFor({state:'visible',timeout:15000});
 await marker.click();
 await p.waitForSelector('.map-quick .quick-weather');
 const weather=await p.evaluate(()=>{const a=areas.find(x=>x.id==='teichalm'),i=todayWeatherIndex(a),c=i>=0?wx(a,'weather_code',i):null;return {c,icon:iconWeather(c)[0]}});
 assert.notEqual(weather.c,null);
 assert.equal(await p.locator('.map-quick .quick-weather-icon').innerText(),weather.icon);
 assert.equal(await p.locator('.map-quick .quick-weather').getAttribute('data-weather-code'),String(weather.c));
 assert.match(await p.locator('.map-quick').innerText(),/Heute · Prognose/);
 console.log('PASS LIVE MAP WEATHER: '+weather.c+' '+weather.icon+' in actual Teichalm marker popup');
 await p.locator('#fullMap').click();
 await p.evaluate(()=>{map.setView([47.34985,15.46138],15,{animate:false});draw()});
 await marker.click();
 await p.waitForFunction(()=>document.querySelectorAll('.map-quick .quick-weather-icon').length===1,{},{timeout:10000});
 assert.equal(await p.locator('.map-quick .quick-weather-icon').innerText(),weather.icon);
 console.log('PASS LIVE FULLSCREEN WEATHER POPUP');
 await p.locator('#fullMap').click();
 await p.locator('#rank [data-id="hohentauern"]').click();
 const scope=await p.evaluate(()=>report(areas.find(a=>a.id==='hohentauern')));
 assert.equal(scope.km,null);assert.ok(scope.scoped.length>0);
 assert.match(await p.locator('#detail').innerText(),/einzelne Tour laut steiermark.com, kein Gesamtgebiet/);
 console.log('PASS LIVE Hohentauern scoped tour status, no false overall kilometres');
 await p.locator('#rank [data-id="joglland"]').click();
 assert.match(await p.locator('#detail').innerText(),/Bergfex-Momentaufnahme · nicht live bestätigt/);
 assert.equal(await p.evaluate(()=>report(areas.find(a=>a.id==='joglland')).km),19.7);
 assert.match(await p.locator('#detail').innerText(),/Original-Meldedatum nicht sicher bestimmbar/);
 console.log('PASS LIVE Joglland historical snapshot clearly marked, not live');

 assert.deepEqual(errors,[]);
 console.log('PASS live trail tables: '+checked+' actual source entries; style filtering, unknown distances and longest-route ranking.');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
