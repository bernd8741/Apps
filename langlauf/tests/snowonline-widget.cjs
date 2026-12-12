const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const areas=[['teichalm','Teichalm','teichalm'],['badmitterndorf','Bad Mitterndorf','tauplitz-bad-mitterndorf'],['ramsau','Ramsau am Dachstein','ramsau-am-dachstein'],['hebalm','Hebalm','hebalm'],['seefeld','Seefeld','olympiaregion-seefeld'],['joglland','Joglland','skiregion-joglland-hauereck'],['hohentauern','Hohentauern','hohentauern'],['eisenerz','Eisenerz','eisenerz'],['niederthai','Niederthai','niederthai'],['thal','Thal','graz-thal'],['tragoess','Tragöß','tragoess']];
(async()=>{const b=await chromium.launch({headless:true});const p=await b.newPage();await p.goto('https://www.snow-online.de/widget-configure/',{waitUntil:'domcontentloaded',timeout:45000});await p.getByText('Nur notwendige akzeptieren',{exact:true}).first().click({timeout:4000}).catch(()=>{});
for(const [id,query,slug] of areas){try{
const input=p.locator('#widgetSearch');await input.fill(query);await input.press('End');
const target=p.locator('#JS_filterResultsWidget a[data-target-url="/langlauf/'+slug+'.html"]');
await target.waitFor({state:'visible',timeout:5000});await target.click();
await p.waitForFunction(slug=>document.querySelector('#codeContainer')?.value.includes('/widget/langlauf/'+slug),slug,{timeout:5000});
for(const selector of ['#radioWidgetFormatMedium','#checkboxSnowHeight','#checkboxSlopeStatus']){let el=p.locator(selector);if(await el.isVisible()&&!(await el.isChecked())){await el.check({force:true}).catch(async()=>{await p.locator('label[for="'+selector.slice(1)+'"]').click()});}}
await p.waitForTimeout(500);
const code=await p.locator('#codeContainer').inputValue();assert.ok(code.includes('/widget/langlauf/'+slug));assert.ok(code.includes('Daten: SnowOnline'));console.log('WIDGET '+JSON.stringify({id,code}));
const src=code.match(/<iframe[^>]+src="([^"]+)"/)?.[1];assert.ok(src);const response=await p.request.get(src,{timeout:15000});console.log('CHECK '+id+' HTTP '+response.status());
}catch(e){console.log('SKIP '+id+' '+String(e).slice(0,200));console.log('CANDIDATES '+id+' '+JSON.stringify(await p.locator('#JS_filterResultsWidget a[data-target-url*="/langlauf/"]').evaluateAll(es=>es.map(e=>({path:e.getAttribute('data-target-url'),name:e.innerText})))));}}
await b.close()})().catch(e=>{console.error(e);process.exit(1)});
