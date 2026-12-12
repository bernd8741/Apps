const {chromium}=require('playwright');const assert=require('node:assert/strict');
const ids=['teichalm','badmitterndorf','ramsau','hebalm','seefeld','joglland','hohentauern','tragoess'];
(async()=>{const b=await chromium.launch({headless:true});const p=await b.newPage({viewport:{width:1366,height:900}});
const errors=[];p.on('pageerror',e=>errors.push(String(e)));
await p.goto('https://bernd8741.github.io/Apps/langlauf/?widgetcheck='+Date.now(),{waitUntil:'domcontentloaded',timeout:45000});
await p.waitForFunction(()=>document.querySelector('header')?.innerText.includes('v1.6'),{},{timeout:75000});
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
console.log('PASS 8 live embedded widgets, source attribution, area switching, missing-area fallback and mobile layout');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
