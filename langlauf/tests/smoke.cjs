const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1366,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 const dates=Array.from({length:7},(_,i)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Vienna',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()+i*86400000)));
 const forecast={daily_units:{snowfall_sum:'cm'},daily:{time:dates,weather_code:[0,3,71,2,61],temperature_2m_max:[2,0,-2,3,5],temperature_2m_min:[-4,-6,-8,-3,1],snowfall_sum:[0,3,8,0,0,0,2],sunshine_duration:[18000,0,0,10800,0],precipitation_sum:[0,2,4,0,8],wind_speed_10m_max:[10,15,20,8,35]},hourly:{time:dates.map(d=>d+'T12:00'),snow_depth:[0.1,0.12,0.2,0.18,0.09]}};
 await page.route('https://api.open-meteo.com/**',r=>{const n=new URL(r.request().url()).searchParams.get('latitude').split(',').length;return r.fulfill({json:n>1?Array.from({length:n},()=>forecast):forecast,headers:{'access-control-allow-origin':'*'}})});
 await page.route('https://raw.githubusercontent.com/bernd8741/Apps/main/langlauf/data/reports.json*',r=>r.fulfill({json:{schema_version:1,updated_at:'2026-12-11T19:49:15Z',areas:[{id:'teichalm',sources:[{source:'operator',fields:{snow_cm:10},fetch_status:'ok'}]},{id:'ramsau',sources:[{source:'operator',fields:{open_count:4,total_count:25,status:'partial'},fetch_status:'ok'}]},{id:'niederthai',sources:[{source:'operator',fields:{combined_km:8.5,combined_total_km:14.3,status:'partial'},fetch_status:'ok'}]},{id:'seefeld',sources:[{source:'operator',fields:{snow_valley_cm:6,snow_mountain_cm:65},fetch_status:'ok'}]},{id:'badmitterndorf',sources:[{source:'operator',url:'https://sdds4.intermaps.com/skigebietsmanager_template/Default.aspx?lang=de&region_id=1011',fields:{open_count:0,total_count:10,count_kind:'listed_entries'},fetch_status:'ok'}]}]},headers:{'access-control-allow-origin':'*'}}));
 await page.route('**/langlauf/data/reports.json*',r=>r.fulfill({json:{schema_version:1,updated_at:'2026-12-11T19:49:15Z',areas:[{id:'teichalm',sources:[{source:'operator',fields:{snow_cm:10},fetch_status:'ok'}]},{id:'ramsau',sources:[{source:'operator',fields:{open_count:4,total_count:25,status:'partial'},fetch_status:'ok'}]},{id:'niederthai',sources:[{source:'operator',fields:{combined_km:8.5,combined_total_km:14.3,status:'partial'},fetch_status:'ok'}]},{id:'seefeld',sources:[{source:'operator',fields:{snow_valley_cm:6,snow_mountain_cm:65},fetch_status:'ok'}]},{id:'badmitterndorf',sources:[{source:'operator',url:'https://sdds4.intermaps.com/skigebietsmanager_template/Default.aspx?lang=de&region_id=1011',fields:{open_count:0,total_count:10,count_kind:'listed_entries'},fetch_status:'ok'}]}]},headers:{'access-control-allow-origin':'*'}}));
 await page.route('https://nominatim.openstreetmap.org/**',r=>r.fulfill({json:[{lat:'47.07',lon:'15.43',display_name:'Graz, Österreich'}],headers:{'access-control-allow-origin':'*'}}));
 await page.route('https://router.project-osrm.org/**',r=>r.fulfill({json:{code:'Ok',durations:[Array.from({length:36},(_,i)=>(i+1)*600)],distances:[Array.from({length:36},(_,i)=>(i+1)*10000)]},headers:{'access-control-allow-origin':'*'}}));
 // Both the raw and Pages research feeds must use the same test data as the operator fixtures.
 await page.route('**/langlauf/data/research.json*', route => route.fulfill({
  json:{schema_version:1,updated_at:new Date().toISOString(),areas:[]},
  headers:{'access-control-allow-origin':'*'}
 }));
 // Make the fallback deterministic even if an external CDN is down.
 await page.route('https://unpkg.com/**',r=>r.abort());
 await page.goto('http://127.0.0.1:8765/langlauf/');
 await page.waitForFunction(()=>document.querySelector('header .brand-icon')?.naturalWidth===512);
 const branding=await page.evaluate(async()=>{
  const link=document.querySelector('link[rel="manifest"]'), m=await (await fetch(link.href,{cache:'no-store'})).json();
  const dims=await Promise.all(m.icons.map(i=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve([img.naturalWidth,img.naturalHeight]);img.onerror=reject;img.src=new URL(i.src,link.href).href})));
  const reg=await Promise.race([navigator.serviceWorker.ready,new Promise(resolve=>setTimeout(()=>resolve(null),10000))]);
  return {name:m.name,display:m.display,start:m.start_url,scope:m.scope,dims,active:!!reg?.active,workerScope:reg?.scope,touch:!!document.querySelector('link[rel="apple-touch-icon"]'),favicon:!!document.querySelector('link[rel="icon"]')};
 });
 assert.equal(branding.name,'Loipenradar');assert.equal(branding.display,'standalone');assert.equal(branding.start,'./');assert.equal(branding.scope,'./');assert.deepEqual(branding.dims,[[192,192],[512,512]]);assert.ok(branding.active&&branding.workerScope.endsWith('/langlauf/'));assert.ok(branding.touch&&branding.favicon);
 console.log('PASS: Berg & Loipe logo, both icon files, standalone manifest, scoped service worker and favicon/touch icon.');

 await page.waitForSelector('.weathercard',{state:'attached'});
 await page.waitForFunction(()=>document.querySelector('#reportFeed').textContent.includes('Importversuch'));
 const nav=async view=>page.locator('#appNav [data-view="'+view+'"]').click();
 const select=async id=>{await nav('rank');await page.locator('#rank [data-id="'+id+'"]').click();await page.locator('#sheetExpand').click();};
 const sources=async()=>page.locator('#detailTabs [data-detail-tab="sources"]').click();
 assert.equal(await page.locator('#sheet').isVisible(),false);assert.equal(await page.locator('#appNav button').count(),4);await nav('weather');assert.equal(await page.locator('.weathercard').first().isVisible(),true);await nav('map');
 await page.locator('#map [data-id="teichalm"]').click();assert.equal(await page.locator('#sheet').getAttribute('data-snap'),'compact');assert.equal(await page.locator('#sheetTitle').innerText(),'Teichalm');assert.equal(await page.locator('#sheetSummary .quick-weather').isVisible(),true);await page.locator('#sheetExpand').click();assert.equal(await page.locator('#sheet').getAttribute('data-snap'),'full');await page.locator('#sheetClose').click();assert.equal(await page.locator('#sheet').isVisible(),false);
 console.log('PASS: map-first start, four navigation tabs, actual fallback map click, preview and full sheet and close.');
 assert.equal(await page.locator('#rank .area').count(),29);
 assert.equal(await page.locator('#topFilters select').count(),2);
 assert.equal(await page.locator('#topFilters input[type=checkbox]').count(),2);
 assert.ok(await page.isChecked('#onlyFavorites'));
 await page.uncheck('#onlyFavorites');
 assert.equal(await page.locator('#rank .area').count(),36);
 await page.check('#hideClosed');
 assert.equal(await page.locator('#rank [data-id="modriach"]').count(),0);
 await nav('settings');
 await page.click('#openFav');
 assert.equal(await page.locator('#favList input').count(),36);
 assert.equal(await page.locator('#favList input:checked').count(),29);
 assert.ok(await page.locator('#favList input[value=modriach]').isVisible());
 await page.fill('#favSearch','Tirol');
 assert.equal(await page.locator('#favList label:visible').count(),9);
 assert.ok(await page.locator('#favList input[value=leutasch]').isVisible());
 await page.check('#favList input[value=tannheim]');
 await page.uncheck('#favList input[value=seefeld]');
 await page.click('#favDialog button');
 await page.check('#onlyFavorites');
 await page.uncheck('#hideClosed');
 await page.reload();await page.waitForSelector('#appNav');
 assert.equal(await page.locator('#map [data-id=tannheim]').count(),1);
 assert.equal(await page.locator('#map [data-id=seefeld]').count(),0);
 await nav('rank');await page.click('#rank [data-star=tannheim]');
 assert.equal(await page.locator('#rank .area').count(),28);
 await page.uncheck('#onlyFavorites');
 await page.click('#rank [data-id=seefeld]');
 await page.click('#starArea');
 await page.check('#onlyFavorites');
 await nav('map');
 await page.click('#openWeek');await page.waitForSelector('#weekDays .peak');
 assert.match(await page.innerText('#snowBrief'),/8 cm/);
 assert.equal(await page.locator('#snowPhases li').count(),3);
 assert.equal(await page.locator('#snowBrief .snowWind').count(),0);
 assert.match(await page.innerText('#weekFavorite'),/Stunden Sonne/);
 const cases=await page.evaluate(()=>{
  const now=new Date('2026-12-30T13:00:00+01:00');
  const units={snowfall:'cm',wind_direction_700hPa:'°',wind_speed_700hPa:'km/h'};
  const time=Array.from({length:25},(_,i)=>'2026-12-'+(i===24?'31':'30')+'T'+String(i%24).padStart(2,'0')+':00');
  const hours=snowHoursFor({hourly_units:units,hourly:{time,snowfall:time.map((_,i)=>i===9?8:i===19?3:0)}},'2026-12-30');
  const cached=get('snowWeekV2').rows;
  const make=(from,to,wind)=>{
   const days=weekDaysFrom(cached,now);
   for(const d of days){
    d.points.forEach((p,i)=>{
     p.cm=(d.index===1&&p.zone===from?6:d.index===2&&p.zone===to?12:0);
     p.hours=[{cm:p.cm,dir:wind(i),speed:30,hour:15}];
    });
    d.points.sort((a,b)=>b.cm-a.cm);d.peak=d.points[0];
   }
   return days;
  };
  const flow=make(0,1,i=>i%2?359:1);
  const none=make(10,11,()=>0);
  const south=make(2,2,()=>180);
  const broken=weekDaysFrom(cached.map((r,i)=>i<4?{}:r),now);
  return {clock:snowClock(now),remaining:hours.filter(h=>h.hour>=snowClock(now)).reduce((n,h)=>n+h.cm,0),
   flow:snowStory(flow),south:snowStory(south),variable:snowStory(make(2,1,i=>i%2?90:270)),
   dry:snowStory(none),missing:snowStory(broken),count:hours.length};
 });
 assert.equal(cases.clock,13);assert.equal(cases.count,24);assert.equal(cases.remaining,3);
 assert.equal(cases.flow.flow,'Norden');assert.match(cases.flow.title,/im Westen.*Nordalpen/);
 assert.equal(cases.south.flow,'Süden');assert.match(cases.south.body,/Nachmittag/);
 assert.equal(cases.variable.flow,null);
 assert.match(cases.dry.title,/Kein Neuschnee/);assert.match(cases.missing.title,/lückenhaft/);
 await page.setViewportSize({width:360,height:800});
 assert.ok(await page.locator('#week').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await page.click('#weekFavorite');
 assert.equal(await page.isVisible('#weatherPane'),true);
 assert.equal(await page.inputValue('#day'),dates[2]);
 await nav('map');
 await page.click('#openWeek');await page.waitForSelector('#weekDays .peak');
 console.log('PASS: snow direction, timing, dry weather, gaps, shift, mobile layout and favorites.');
 await page.setViewportSize({width:1366,height:900});
 assert.equal(await page.locator('#weekDays button').count(),7);
 await page.click('#weekDays .peak');
 assert.equal(await page.inputValue('#layer'),'snowfall_sum');
 assert.equal(await page.inputValue('#day'),dates[2]);
 await page.selectOption('#day',dates[0]);await page.selectOption('#layer','status');
 console.log('PASS: independent filters, all 36 areas in manager, search, persistence, stars, seven-day snow map.');
 const sunValues=await page.evaluate(()=>[0,60,1800,3600,null,-1].map(x=>weatherAmount([[],[],[x]],'sunlight',0)));
 assert.deepEqual(sunValues,[0,1,30,60,-1,-1]);
 const grid=await page.evaluate(()=>{
  const g=snowGeo,points=snowPoints(),values=points.map(pt=>pt.lat*2+pt.lon);
  const a=snowSample(values,0,0),b=snowSample(values,g.nx-1,g.ny-1);
  const mid=snowSample(values,.5,.5);
  values[0]=-1;
  return {count:points.length,a,b,mid,noData:snowSample(values,.5,.5),out:snowSample(values,-1,0),
    url:snowUrl(points.slice(0,45)),checkbox:$('hideClosed').type};
 });
 assert.equal(grid.count,405);assert.equal(grid.a,107.8);assert.ok(Math.abs(grid.b-108.5)<.001);
 assert.ok(Math.abs(grid.mid-107.675)<.001);assert.equal(grid.noData,null);assert.equal(grid.out,null);
 assert.equal(grid.checkbox,'checkbox');assert.ok(new URL(grid.url).searchParams.get('hourly')==='snowfall,snow_depth,sunshine_duration');
 console.log('PASS: country grid, margins, interpolation and missing values.');
 const regional = await page.evaluate(() => {
  const saved=state.reports,local=state.localReports;
  const source=(status,age=0)=>({source:'operator',fields:{status},fetch_status:'ok',retrieved_at:new Date(Date.now()-age*3600000).toISOString()});
  try {
   state.localReports={};
   state.reports={gaal:{sources:[source('closed')]},obdach:{sources:[source('closed',48)]},
    hinterwildalpen:{sources:[source('partial')]},hebalm:{sources:[{...source('closed'),fields:{local_status:'closed',local_scope:'Kluglifte'}}]}};
   $('hideClosed').click();
   const ids=selector=>Array.from(document.querySelectorAll(selector),el=>el.dataset.id).sort();
   const rank=ids('#rank .area'),markers=ids('#map [data-id]');
   const html='<h1>Loipenbericht Hebalm</h1><p>Loipenbericht</p><p>Heute, 00:00</p><p>Loipen klassisch</p><p>1,6 km gespurt</p><p>Loipen Skating</p><p>1,6 km gespurt</p><table>'+
    routePlans.hebalm.routes.map(([name,km],i)=>'<tr><td>'+(i<3?'<span title="geschlossen"></span>':'')+name+'</td><td>'+([3,5].includes(i)?km+' von '+km+' km Klassisch '+km+' von '+km+' km Skating sehr gut':'-')+'</td></tr>').reverse().join('')+'</table>';
   const a=areas.find(x=>x.id==='hebalm'),now=Date.now();
   const parsed=readHebalm(html,now);
   const probe={source:'bergfex',url:bfUrl(a),fetch_status:'private_only',attempted_at:new Date(now).toISOString()};
   const ready=hebalmReady([probe],now,0),blocked=hebalmReady([{...probe,host_retry_at:new Date(now+60000).toISOString()}],now,0);
   state.localReports.hebalm={sources:[{source:'bergfex',fields:parsed.fields,report_at:parsed.stamp}]};
   return {rank,markers,ready,blocked,km:report(a).km,counts:trailCounts(routeRows(a,report(a))),
    invalid:readHebalm(html.replace('Grenzloipe','See Runde'),now),n:areas.filter(a=>a.region).length};
  }finally{state.reports=saved;state.localReports=local;$('hideClosed').checked=false;render()}
 });
 assert.equal(regional.n,22);assert.equal(regional.rank.length,27);
 assert.deepEqual(regional.rank,regional.markers);
 for(const id of ['gaal','modriach'])assert.ok(!regional.rank.includes(id));
 for(const id of ['hebalm','obdach','hinterwildalpen','poels'])assert.ok(regional.rank.includes(id));
 assert.equal(regional.km,1.6);assert.deepEqual(regional.counts,{open:2,partial:0,closed:3,unknown:1});
 assert.equal(regional.invalid,null);assert.ok(regional.ready&&!regional.blocked);
 console.log('PASS: regional coverage, status filter, private Hebalm table and host cooldown.');
 const snap=()=>page.locator('#sheet').getAttribute('data-snap');
 const settled=()=>page.locator('#sheet').evaluate(el=>Promise.all(el.getAnimations().map(anim=>anim.finished.catch(()=>{}))).then(()=>true));
 const dragSheet=async (target,delta)=>{
  await settled();
  const box=await page.locator(target).boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y+delta,{steps:10});await page.mouse.up();
 };
 await nav('rank');await page.locator('#rank [data-id="joglland"]').click();
 await page.waitForSelector('#sheetSummary .wx-strip');
 assert.match(await page.locator('#sheetSummary').innerText(),/Wind max\.[\s\S]*10 km\/h/);
 await dragSheet('#sheetHandle',-90);assert.equal(await snap(),'full');
 await page.locator('#detailTabs [data-detail-tab="trails"]').click();
 assert.equal(await page.locator('#detailTrails tbody tr').count(),8);
 assert.match(await page.locator('#detailTrails').innerText(),/Teichrunde/);
 await dragSheet('#sheetHandle',100);assert.equal(await snap(),'compact');
 await page.locator('#sheetExpand').click();assert.equal(await snap(),'full');
 await page.locator('#sheetExpand').click();assert.equal(await snap(),'compact');
 await page.setViewportSize({width:375,height:812});
 await page.waitForFunction(()=>document.querySelector('#sheetBody').scrollHeight<=document.querySelector('#sheetBody').clientHeight+1);
 await dragSheet('#sheetSummary',-80);assert.equal(await snap(),'full');
 await dragSheet('#sheetHandle',90);assert.equal(await snap(),'compact');
 const mobile=await page.context().newCDPSession(page);
 await mobile.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
 const swipe=async delta=>{
  await settled();
  const box=await page.locator('#sheetSummary .wx-head').boundingBox();
  const x=box.x+box.width/2,y=box.y+box.height/2;
  const touch=(type,dy)=>mobile.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:y+dy}]});
  await touch('touchStart',0);
  for(let n=1;n<=8;n++)await touch('touchMove',delta*n/8);
  await touch('touchEnd',delta);
 };
 await swipe(-120);await page.waitForSelector('#sheet[data-snap="full"]',{timeout:3000});
 await swipe(110);await page.waitForSelector('#sheet[data-snap="compact"]',{timeout:3000});
 await mobile.send('Emulation.setTouchEmulationEnabled',{enabled:false});
 await mobile.detach();
 console.log('PASS: touch swipe on weather preview opens details and returns to compact.');
 await settled();
 await page.locator('#sheetClose').click();
 await page.setViewportSize({width:1366,height:900});
 console.log('PASS: desktop and phone drag, single toggle, wind and route matching.');
 // Touch the actual summary in the preview and in the ranking. No network data required.
 await page.setViewportSize({width:375,height:812});
 await page.evaluate(()=>{
  const a=areas.find(x=>x.id==='ramsau');
  window.restoreTrailReports=state.reports[a.id];
  state.reports[a.id]={id:a.id,sources:[{source:'operator',url:'https://example.org/report',
   fetch_status:'ok',report_at:new Date().toISOString(),fields:{status:'partial',open_count:2,total_count:3,
    trail_entries:[{name:'West',status:'geschlossen',open_km:0},{name:'Ost',status:'teilgeöffnet',open_km:1.75,total_km:3},{name:'Tal',status:'offen',open_km:2}]}}]};
  render();
 });
 await nav('rank');
 const ranked=page.locator('#rank [data-trails="ramsau"]');
 await ranked.locator('summary').click();
 assert.equal(await ranked.locator('tr:visible').count(),3);
 assert.equal(await ranked.locator('tr').first().getAttribute('data-kind'),'open');
 assert.match(await ranked.innerText(),/1,75 km von 3 km/);
 await ranked.locator('input').check();
 assert.equal(await ranked.locator('tr:visible').count(),2);
 assert.equal(await ranked.locator('[data-kind="closed"]:visible').count(),0);
 await ranked.locator('summary').click();
 await page.locator('#rank .area[data-id="ramsau"]').click();
 const preview=page.locator('#previewTrails');
 await preview.locator('summary').click();
 assert.equal(await snap(),'compact');
 assert.equal(await preview.locator('tr:visible').count(),3);
 await preview.locator('input').check();
 assert.equal(await preview.locator('tr:visible').count(),2);
 await page.evaluate(()=>render());
 assert.equal(await preview.locator('tr:visible').count(),2);
 await preview.locator('summary').click();
 assert.equal(await preview.locator('tr:visible').count(),0);
 assert.equal(await page.evaluate(()=>{
  const a=areas.find(x=>x.id==='ramsau');
  state.reports[a.id].sources[0].report_at='2001-01-01';
  const stale=routeRows(a,report(a));
  state.reports[a.id]=window.restoreTrailReports;
  delete window.restoreTrailReports;
  render();
  return stale.every(t=>t.status==='Unbestätigt' && t.open_km===null);
 }),true);
 await page.locator('#sheetClose').click();
 await page.setViewportSize({width:1366,height:900});
 console.log('PASS: trail disclosures in preview and ranking, partial distances, filter persistence, expiry.');
 const amp=await page.evaluate(()=>{const now=Date.parse('2026-12-12T15:00:00+01:00'),stamp='2026-12-12T10:00:00+01:00',s=(fields,extra={})=>({source:'operator',fetch_status:'ok',report_at:stamp,fields,...extra}),k=(sources,id='x',permanent=false)=>mapStatusFor(id,sources,permanent,now).kind;return [k([s({open_count:3})]),k([s({status:'partial'})]),k([s({status:'closed'})]),k([s({snow_cm:10})]),k([s({local_status:'closed',local_scope:'one trail'})]),k([s({open_count:0,total_count:10})]),k([s({status:'open'},{source:'bergfex_snapshot'})]),k([s({status:'closed'},{report_at:'2026-11-27'})]),k([s({status:'closed'}),s({status:'open'})]),k([], 'modriach',true),k([s({status:'open'},{report_at:null,retrieved_at:stamp})]),k([s({status:'open'},{fetch_status:'error'})]),k([s({open_count:0,total_count:2,trail_entries:[{status:'geschlossen'},{status:'geschlossen'}]})],'dachstein')]});
 assert.deepEqual(amp,['open','open','closed','unknown','unknown','unknown','unknown','unknown','unknown','closed','open','unknown','closed']);
 assert.match(await page.locator('#legend').innerText(),/Mind. eine Loipe offen/);
 assert.equal(await page.evaluate(()=>color(areas.find(a=>a.id==='modriach'))),'#ad4848');
 const coverageChecks = await page.evaluate(()=>{
  const now=Date.parse('2026-12-13T10:00:00Z');
  const batch={source:'operator',fields:{status:'closed',confirmed_by:'2026-12-11T07:30:00+01:00'},fetch_status:'ok',retrieved_at:'2026-12-13T09:00:00Z'};
  const recent = mapStatusFor('trofaiach',[batch],false,now).kind;
  batch.fields.confirmed_by='2026-12-01T10:00:00Z';
  const old = mapStatusFor('trofaiach',[batch],false,now).kind;
  const [row]=researchRows({schema_version:1,areas:[{id:'hebalm',sources:[{url:'https://www.br.de/',fields:{local_scope:'Teilgebiet',local_groomed_km:1.6},report_at:'2026-12-12T20:14:00+01:00',retrieved_at:batch.retrieved_at}]}]},now);
  const local=mapStatusFor('hebalm',row.sources,false,now);
  const city=mapStatusFor('thal',[{...batch,url:'https://www.graz.at/',report_at:'2026-11-27',fields:{status:'closed'}}],false,now);
  return [recent,old,local.kind,!!local.distance,city.kind,city.label.includes('Stadt Graz')];
 });
 assert.deepEqual(coverageChecks,['closed','unknown','unknown',false,'unknown',true]);
 const historyChecks = await page.evaluate(() => {
  const hour = 3600000;
  const now = Date.parse('2026-12-13T10:00:00+01:00');
  const reported = (hours,status) => ({source:'operator',fields:{status},report_at:new Date(now-hours*hour).toISOString()});
  const kind = (...records) => mapStatusFor('joglland',records,false,now).kind;
  const stale = reported(72,'open');
  const area = areas.find(a => a.id === 'teichalm');
  const saved = state.reports[area.id];
  try {
   state.reports[area.id]={sources:[{...stale,report_at:new Date(Date.now()-72*hour).toISOString()}]};
   const marker = color(area);
   document.getElementById('hideClosed').checked=true;
   const passes = visibleArea(area,0);
   return {marker,passes,label:mapStatusFor('joglland',[stale],false,now).label,
    kinds:[kind(reported(48,'open')),kind(stale),kind(reported(168,'open')),kind(reported(169,'open')),
     kind(stale,reported(49,'closed')),kind(stale,reported(1,'closed')),kind(stale,reported(72,'closed')),
     kind({source:'operator',fetch_status:'ok',fields:{status:'open'},retrieved_at:stale.report_at})]};
  } finally {
   document.getElementById('hideClosed').checked=false;
   state.reports[area.id]=saved;
  }
 });
 assert.deepEqual(historyChecks.kinds,['open','stale','stale','unknown','unknown','closed','unknown','unknown']);
 assert.match(historyChecks.label,/10\.12\.2026/);
 assert.equal(historyChecks.passes,true);
 assert.equal(historyChecks.marker,'#e9ae19');
 console.log('PASS: dated yellow markers, stale areas stay visible, expiry and conflicting reports.');

 // Fresh distances and stale area totals must stay distinct when filters are combined.
 await page.setViewportSize({width:375,height:812});
 await nav('rank');
 const filterResults = await page.evaluate(() => {
  const saved = {reports:state.reports,routes:state.routes,weather:state.weather};
  const now = new Date();
  const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Vienna',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  const source = (fields,age=0) => ({source:'operator',fields,report_at:new Date(now-age).toISOString()});
  const tomorrow=document.getElementById('day').options[1].value;
  const weather = hours => ({daily:{time:[today,tomorrow],sunshine_duration:[hours*3600,(8-hours)*3600],weather_code:[3,0]}});
  const change = (id,value) => {
   const input = document.getElementById(id);
   if (input.type==='checkbox') input.checked=value;
   else input.value=value;
   input.dispatchEvent(new Event('change'));
  };
  const ids = selector => Array.from(document.querySelectorAll(selector),node=>node.dataset.id);
  const rows = () => ids('#rank .area');
  try {
   state.reports = {
    teichalm:{sources:[source({combined_km:10})]},
    hebalm:{sources:[source({classic_km:7,skating_km:8})]},
    seefeld:{sources:[source({combined_km:20})]},
    ramsau:{sources:[source({combined_km:25},72*3600000),source({open_count:1,trail_entries:[{status:'offen',open_km:6}]})]},
    eisenerz:{sources:[source({combined_km:15})]},
    niederthai:{sources:[source({open_count:2})]}
   };
   state.routes = {teichalm:{min:60},seefeld:{min:59},hebalm:{min:61}};
   state.weather = {teichalm:weather(6),seefeld:weather(3)};
   change('limit','60');
   change('hideClosed',true);
   change('sort','sun');
   const combined=rows();
   change('day',tomorrow);
   const area=areas.find(a=>a.id==='teichalm');
   return {combined,tomorrowRows:rows(),tomorrowPreview:quickWeather(area),
    days:document.getElementById('day').options.length,
    missing:selectedWeatherIndex({daily:{time:[today]}}),markers:ids('#map [data-id]').sort(),
    summary:document.getElementById('rankFilterSummary').textContent,
    fits:document.documentElement.scrollWidth<=innerWidth+2};
  } finally {
   Object.assign(state,saved);
   change('day',today);
   change('limit','0');
   change('hideClosed',false);
   change('sort','km');
  }
 });
 assert.deepEqual(filterResults.combined,['teichalm','seefeld']);
 assert.equal(filterResults.days,7);
 assert.equal(filterResults.missing,-1);
 assert.deepEqual(filterResults.tomorrowRows,['seefeld','teichalm']);
 assert.match(filterResults.tomorrowPreview,/Morgen.*Sonnig/);
 assert.deepEqual(filterResults.markers,['seefeld','teichalm']);
 assert.match(filterResults.summary,/60 min.*Nur Favoriten.*Geschlossene ausblenden.*2 von 36/);
 assert.ok(filterResults.fits);
 assert.equal(await page.locator('#rank .area').count(),29);
 await nav('map');
 await page.setViewportSize({width:1366,height:900});
 console.log('PASS: drive time, favorites, combined filters and sunshine order.');
 assert.equal(await page.locator('.weathercard').count(),7);
 // Map popup uses the Vienna calendar day and doesn't display stale data as today.
 const result=await page.evaluate(()=>{
   const a=areas.find(x=>x.id==='teichalm'),old=state.weather[a.id],today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Vienna',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   const codes=[0,2,3,45,71,61,95],out=[];
   for(const c of codes){state.weather[a.id]={daily:{time:[today],weather_code:[c],temperature_2m_max:[2],temperature_2m_min:[-4],snowfall_sum:[3],sunshine_duration:[7200]}};const d=new DOMParser().parseFromString(quickInfo(a),'text/html');out.push([d.querySelector('.quick-weather').dataset.weatherCode,d.querySelector('.quick-weather-icon').textContent,d.querySelector('.quick-weather').textContent]);}
   state.weather[a.id]={daily:{time:['2000-01-01'],weather_code:[0]}};const stale=quickWeather(a);state.weather[a.id]=old;return {out,stale};
 });
 assert.deepEqual(result.out.map(x=>x[1]),['☀️','🌤️','☁️','🌫️','🌨️','🌧️','⛈️']);
 assert.ok(result.out.every(x=>x[2].includes('2 °C')&&x[2].includes('-4 °C')&&x[2].includes('Neuschnee')));
 assert.match(result.stale,/Wetterdaten fehlen/);
 console.log('PASS: map weather popup for seven weather types, today date guard and missing data.');

 assert.equal(await page.locator('#map svg').count(),1);
 assert.match(await page.locator('#weatherContent').textContent(),/Temperaturtrend/);
 assert.match(await page.locator('#weatherContent').textContent(),/20 cm/);
 await select('teichalm');
 await page.waitForFunction(()=>document.querySelector('#detail').textContent.includes('10 cm'));
 await select('ramsau');
 assert.match(await page.locator('#detail').textContent(),/4\/25 Loipen/);
 await select('niederthai');
 assert.match(await page.locator('#detail').textContent(),/8.5 km.*geöffnet insgesamt/);
 assert.equal(await page.evaluate(()=>report(areas.find(a=>a.id==='niederthai')).km),8.5);
 assert.ok(await page.locator('#detail a[href="https://www.snow-online.de/loipenberichte/oesterreich"]').count());
 await select('seefeld');
 assert.match(await page.locator('#detail').textContent(),/6 cm/);
 assert.match(await page.locator('#detail').textContent(),/65 cm Berg/);
 assert.ok(await page.locator('#detail a[href*="langlauf-urlaub.com/langlaufen/region-detail/loipenbericht/region-seefeld"]').count());
 console.log('PASS: aggregate distance is not assigned to a technique; both official snow elevations and alternative portal links are visible.');
 await select('badmitterndorf');
 assert.match(await page.locator('#detail').textContent(),/0\/10 Loipeneinträge laut Betreiberbericht/);
 assert.match(await page.locator('#detail').textContent(),/kein Rückschluss auf das gesamte Loipennetz/);
 assert.equal(await page.evaluate(()=>report(areas.find(a=>a.id==='badmitterndorf')).km),null);
 assert.ok(await page.locator('#detail a[href*="sdds4.intermaps.com"]').count());
 console.log('PASS: Tauplitz provider-specific count, zero preserved, no fabricated kilometres or region-wide closure.');
 await select('joglland');
 await sources();await page.locator('#manual summary').click();
 await page.locator('#bfPaste').fill('Loipen klassisch\n27,2 km gespurt (sehr gut)\nLoipen Skating\n19,7 km gespurt (sehr gut)');
 await page.locator('#parseReport').click();
 assert.equal(await page.locator('#mk').inputValue(),'19.7');
 await page.locator('#md').fill(new Date().toISOString().slice(0,10));
 await page.locator('#manualForm button[type=submit]').click();
 assert.match(await page.locator('#detail').textContent(),/19.7 km/);
 assert.equal(await page.locator('#classic').isVisible(),false);
 assert.equal(await page.evaluate(()=>report(areas.find(a=>a.id==='joglland')).km),27.2);
 assert.equal(await page.evaluate(()=>report(areas.find(a=>a.id==='joglland')).kmLower),true);
 assert.match(await page.locator('#detail').textContent(),/27.2 km/);
 await nav('settings');await page.locator('[data-use="0"]').click();await page.locator('#address').fill('Graz');
 await page.locator('#search').click();
 await page.locator('#results button').click();
 await page.waitForFunction(()=>document.querySelector('#detail').textContent.includes('30 min'));
 await page.locator('#limit').selectOption('60');
 assert.equal(await page.locator('#rank .area').count(),6);await nav('map');await page.locator('#homeBtn').click();assert.equal(await page.evaluate(()=>state.origin.label),'Graz, Österreich');assert.equal(await page.locator('#sheet').isVisible(),false);
 await page.locator('#limit').selectOption('0');
 await select('modriach');
 assert.match(await page.locator('#detail').textContent(),/Betrieb eingestellt/);
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),true);
 await nav('settings');
 for(const i of [1,2]){
  await page.click('[data-use="'+i+'"]');
  await page.evaluate(i=>setOrigin(47+i/10,14,'Test '+i),i);
 }
 await page.click('[data-use="1"]');
 assert.equal(await page.evaluate(()=>state.origin.label),'Test 1');
 await page.evaluate(()=>setOrigin(47,12,'Einmalig'));
 assert.equal(await page.evaluate(()=>state.origin.label),'Einmalig');
 await page.reload();await page.waitForSelector('.weathercard',{state:'attached'});
 assert.deepEqual(await page.evaluate(()=>places.map(p=>p.label)),['Graz, Österreich','Test 1','Test 2']);
 assert.match(await page.locator('#address').inputValue(),/Graz/);
 await select('joglland');
 assert.match(await page.locator('#detail').textContent(),/19.7 km/);
 await page.evaluate(()=>{state.localReports={};put("localReports",{})});
 // Private Bergfex parser and import, with synthetic fixtures only.
 const parsed=await page.evaluate(()=>parseBergfexText('Loipenbericht\nGestern, 06:58\nBetrieb\ntäglich\nLoipen klassisch\n27,2 km gespurt (sehr gut)\nLoipen Skating\n19,7 km gespurt (sehr gut)','2026-12-11T20:00:00Z'));
 assert.equal(parsed.fields.skating_km,19.7);assert.equal(parsed.stamp,'2026-12-10');
 const missing=await page.evaluate(()=>parseBergfexText('Loipen Skating\n0 km gespurt (keine Meldung)'));
 assert.equal(missing.fields.skating_km,undefined);
 await page.route('https://www.bergfex.at/**',route=>route.fulfill({contentType:'text/html',headers:{'access-control-allow-origin':'*'},body:'<!doctype html><html><body><dl><dt>Loipenbericht</dt><dd>11.12.2026</dd><dt>Betrieb</dt><dd>täglich</dd><dt>Loipen klassisch</dt><dd>6 km gespurt (gut)</dd><dt>Loipen Skating</dt><dd>7 km gespurt (gut)</dd></dl><table><thead><tr><th>Loipe</th><th>Zustand</th><th>km</th></tr></thead><tbody><tr><td><a href="/loipen/123/">Testloipe</a></td><td>gut</td><td>2 von 3 km Skating</td></tr></tbody></table></body></html>'}));
 await nav('settings');await page.locator('#bfDirect').click();await page.waitForFunction(()=>!document.querySelector('#bfDirect').disabled);
 assert.match(await page.locator('#bfProgress').innerText(),/12 übernommen/);
 await select('joglland');assert.match(await page.locator('#detail').textContent(),/7 km/);assert.match(await page.locator('#detail').textContent(),/1\/1 Loipen/);
 console.log('PASS: private Bergfex direct import and local data parsing (mocked network), missing-value guard.');
 await nav('rank');assert.equal(await page.locator('#rank').isVisible(),true);await nav('weather');assert.equal(await page.locator('#weatherArea').isVisible(),true);await page.locator('#weatherArea').selectOption('seefeld');assert.match(await page.locator('#weatherContent h3').innerText(),/Seefeld/);await nav('map');assert.equal(await page.locator('#sheet').isVisible(),false);assert.equal(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+2),true);assert.deepEqual(errors,[]);
 console.log('PASS: 36 areas, fallback map, forecast cards/chart, snow, real-report schema, paste parser, local persistence, style switch, address search, route matrix, filtering, mobile layout (network fixtures).');
 await nav('settings');
 const bfPattern='https://www.bergfex.at/**';
 let count=0;
 await page.route(bfPattern,route=>{
  count++;
  if(count===1)return route.fulfill({status:403,headers:{'access-control-allow-origin':'*'}});
  return route.fallback();
 });
 await page.click('#bfDirect');await page.waitForFunction(()=>!document.querySelector('#bfDirect').disabled);
 assert.equal(count,12);assert.match(await page.locator('#bfProgress').innerText(),/11 übernommen/);
 assert.equal(await page.evaluate(()=>state.localReports.teichalm.sources[0].fields.classic_km),6);
 await page.route(bfPattern,route=>route.fulfill({status:429,headers:{'access-control-allow-origin':'*'}}));
 await page.click('#bfDirect');await page.waitForFunction(()=>!document.querySelector('#bfDirect').disabled);
 assert.match(await page.locator('#bfProgress').innerText(),/11 nicht versucht/);
 await page.evaluate(()=>{
  const data=[{id:'teichalm',date:'2026-12-12T10:35:00+01:00',classic_km:8},
    {id:'hebalm',date:'2026-12-12',status:'closed',classic_km:15},
    {id:'joglland',date:'2026-12-10',classic_km:3}];
  history.replaceState(null,'','#bfBatch='+encodeURIComponent(JSON.stringify(data)));
  handleBatchBf();
 });
 assert.equal(await page.evaluate(()=>location.hash),'');
 assert.match(await page.locator('#localOffer').textContent(),/1 Bergfex-Meldung privat/);
 await page.click('#acceptBatch');
 assert.equal(await page.evaluate(()=>get('localReports').teichalm.sources[0].report_at),'2026-12-12T10:35:00+01:00');
 assert.deepEqual(errors,[]);
 console.log('PASS: isolated 403, rate limit, dated private batch and stale overwrite protection.');
 // Synthetic, not an actual trail report. Exercise the same-tab import and local confirmation.
 const privateReport={id:'hebalm',date:new Date(Date.now()-60000).toISOString().replace(/\.\d+Z$/,'Z'),
  skating_km:3,classic_km:3,hebalmV1:'cgccuc'};
 await page.evaluate(()=>{delete state.localReports.hebalm;state.reports.hebalm={sources:[]};});
 const offer=async data=>page.evaluate(x=>{location.hash='bfBatch='+encodeURIComponent(JSON.stringify([x]))},data);
 await offer(privateReport);
 await page.waitForSelector('#acceptBatch');
 assert.equal(await page.locator('#localOffer tr').count(),6);
 assert.equal(await page.evaluate(()=>!!state.localReports.hebalm),false);
 await page.click('#acceptBatch');
 await page.getByRole('button',{name:'Loipen anzeigen',exact:true}).click();
 const list=page.locator('#previewTrails details[open][data-trails="hebalm"]');
 await list.waitFor();
 assert.equal(await list.locator('tr').count(),6);
 assert.match(await list.locator('[data-kind="open"]').textContent(),/Kampelekogel Runde.*sehr gut/);
 assert.equal(await list.locator('[data-kind="closed"]').count(),4);
 assert.match(await list.locator('[data-kind="unknown"]').textContent(),/Lärchenschuss/);
 assert.equal(await page.evaluate(()=>report(areas.find(a=>a.id==='hebalm')).km),3);
 assert.equal(await page.evaluate(()=>get('localReports').teichalm.sources[0].fields.classic_km),8);
 for(const invalid of [{open_count:2},{hebalmV1:'xxxxxx'},{hebalmV1:'cccccc'},{classic_km:9}]){
  await offer({...privateReport,...invalid});
  await page.waitForFunction(()=>!location.hash);
  assert.match(await page.locator('#localOffer').textContent(),/Keine gültigen/);
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: private Hebalm preview, six distinct trails, unknown preserved and invalid input rejected.');
 await page.goto('http://127.0.0.1:8765/langlauf/?gebiet=leutasch');
 await page.waitForSelector('#sheetTitle');
 await page.waitForFunction(()=>document.querySelector('#reportFeed').textContent.includes('Importversuch'));
 assert.equal(await page.innerText('#sheetTitle'),'Leutasch');
 assert.equal(await page.isChecked('#onlyFavorites'),false);
 assert.equal(await page.evaluate(()=>get('onlyFavorites')),true);
 assert.equal(await page.evaluate(()=>favorites.has('leutasch')),false);
 assert.equal(await page.evaluate(()=>routeRows(areas.find(a=>a.id==='leutasch'),report(areas.find(a=>a.id==='leutasch'))).some(t=>t.name.includes('Alpenbad'))),true);
 await page.evaluate(()=>{
  const fields={town:'Leutasch',open_count:2,total_count:3,status:'partial',trail_entries:[
   {name:'A6 - Alpenbad',status:'offen',open_km:5},
   {name:'B4 - Skatingzentrum',status:'teilweise geöffnet',condition:'Nur Skatingspur geöffnet',open_km:1.2},
   {name:'A4 - Muggenmoos',status:'geschlossen',open_km:0}]};
  state.reports.leutasch={sources:[{source:'operator',fields,fetch_status:'ok',retrieved_at:new Date().toISOString()}]};
  render();
 });
 assert.match(await page.innerText('#previewTrails summary'),/1 offen · 1 teilweise offen · 1 geschlossen/);
 await page.click('#sheetExpand');
 assert.match(await page.innerText('#sheetSummary'),/1 offen · 1 eingeschränkt · 3 gesamt/);
 assert.equal(await page.evaluate(()=>report(areas.find(a=>a.id==='leutasch')).km),5);
 assert.equal(await page.evaluate(()=>report(areas.find(a=>a.id==='leutasch')).kmLower),true);
 await page.reload();await page.waitForSelector('#appNav');
 assert.ok(await page.isChecked('#onlyFavorites'));
 console.log('PASS: Leutasch link, fallback trails and unchanged favorite filter.');
 const originalPrefs=await page.evaluate(()=>JSON.stringify([get('favorites'),get('placesV1'),get('onlyFavorites')]));
 await page.setViewportSize({width:360,height:800});
 await page.click('#sports a[data-sport=rodeln]');
 await page.waitForSelector('#sledTools');
 await page.click('#appNav [data-view=rank]');
 assert.equal(await page.locator('#rank button.area').count(),81);
 assert.ok(await page.evaluate(()=>areas.every(a=>a.baseRoute.min<=70&&a.baseRoute.km>0)&&state.origin===baseInnsbruck));
 assert.ok(await page.evaluate(()=>document.querySelector('header').scrollWidth<=innerWidth+1&&$('sledTools').scrollWidth<=innerWidth+1));
 await page.evaluate(()=>{sledConditions={244:{value:'Gut',day:viennaDate()}}});
 await page.selectOption('#sort','feedback');
 assert.equal(await page.locator('#rank button.area').first().getAttribute('data-id'),'rodel-244');
 await page.click('[data-filter=lift]');
 await page.click('[data-filter=light]');
 assert.ok(await page.evaluate(()=>$('rank').querySelectorAll('button.area').length===areas.filter(a=>a.lift&&a.light).length));
 await page.click('#rank [data-id=rodel-156]');
 await page.click('#starArea');
 await page.click('#sheetExpand');
 assert.match(await page.innerText('#detailOverview'),/Innsbruck Hauptbahnhof/);
 assert.ok((await page.getAttribute('#detailOverview a:last-child','href')).includes('destination=47.'));
 await page.click('[data-detail-tab=trails]');
 assert.match(await page.innerText('#detailTrails'),/Mit Lift/);
 await page.click('#sheetClose');
 await page.check('#onlyFavorites');
 await page.reload();await page.waitForSelector('#sledTools');
 assert.equal(await page.locator('#rank button.area').count(),1);
 assert.ok(await page.evaluate(()=>favorites.has('rodel-156')));
 assert.equal(await page.evaluate(()=>JSON.stringify([get('favorites'),get('placesV1'),get('onlyFavorites')])),originalPrefs);
 await page.evaluate(()=>{
  sledReports={156:{status:'closed',at:new Date().toISOString()}};
  sledConditions={156:{value:'Gut',day:viennaDate()}};render();
 });
 assert.match(await page.textContent('#rank'),/Gesperrt/);
 assert.match(await page.textContent('#rank'),/Community/);
 await page.check('#hideClosed');
 assert.equal(await page.locator('#rank button.area').count(),0);
 await page.selectOption('#sledRegion','graz');
 await page.waitForURL(/region=graz/);await page.waitForSelector('#sledTools');
 assert.equal(await page.locator('#rank button.area').count(),20);
 assert.ok(await page.evaluate(()=>areas.every(a=>a.baseRoute.min<=90&&a.baseRoute.km>0&&a.op.startsWith('https:')&&a.phone)&&state.origin.label==='Graz Hauptbahnhof'));
 assert.ok(await page.evaluate(()=>get('sled:favorites').includes('rodel-156')&&favorites.size===0));
 for(const width of [320,360,412]){
  await page.setViewportSize({width,height:800});
  const layout=await page.evaluate(()=>({w:$('sledTools').scrollWidth,region:$('sledRegion').value,viewport:innerWidth,caption:$('sledRegion').selectedOptions[0].textContent}));
  console.log('Sled layout',layout);
  assert.ok(layout.w<=layout.viewport+1&&layout.region==='graz'&&layout.caption.includes('Graz'));
 }
 await page.click('#appNav [data-view=rank]');
 await page.click('#rank [data-id=rodel-301]');await page.click('#sheetExpand');
 assert.match(await page.innerText('#detailOverview'),/Graz Hauptbahnhof/);
 assert.equal(await page.getAttribute('.sledCall','href'),'tel:+4331412160');
 assert.match(await page.innerText('#detailOverview'),/Rodelhütte/);
 await page.click('[data-detail-tab=sources]');
 assert.match(await page.innerText('#detailSources'),/LiftRadar/);
 await page.click('#sheetClose');await page.click('#appNav [data-view=rank]');
 await page.evaluate(()=>{
  const day=viennaDate(),at=new Date().toISOString();
  useSledReports({sledding:{radar:{reports:{
    315:{day,at,status:'closed',provider:'liftradar'},317:{at,day:'2025-01-02',status:'open',provider:'liftradar'},
    320:{day,at,status:'open',provider:'liftradar'}
  }}}});
 });
 assert.match(await page.textContent('#rank [data-id=rodel-315]'),/Gesperrt/);
 assert.doesNotMatch(await page.textContent('#rank [data-id=rodel-317]'),/Geöffnet/);
 assert.doesNotMatch(await page.textContent('#rank [data-id=rodel-304]'),/0 km Abfahrt/);
 await page.selectOption('#sort','open');
 assert.equal(await page.locator('#rank button.area').first().getAttribute('data-id'),'rodel-320');
 await page.check('#hideClosed');
 assert.equal(await page.locator('#rank button.area').count(),19);
 await page.selectOption('#sledRegion','innsbruck');await page.waitForURL(/region=innsbruck/);await page.waitForSelector('#sledTools');
 assert.ok(await page.evaluate(()=>favorites.has('rodel-156')&&areas.length===81&&state.origin===baseInnsbruck));
 console.log('PASS: Graz routes, source dates, status filter, calls and region switching at 320–412 px.');
 await page.click('#sports a[data-sport=loipen]');await page.waitForSelector('#appNav');
 assert.equal(await page.evaluate(()=>areas.length),36);
 assert.deepEqual(errors,[]);
 console.log('PASS: 81 sled runs, parking, mobile filters, separated favorites, source status and route links.');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
