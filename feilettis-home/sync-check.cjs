// Run with node sync-check.cjs. Synthetic spreadsheet and OAuth responses only.
const {readFileSync}=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const storage=new Map(),logins=[],list={dataset:{object:'H002'}},status={},actions={},banner={hidden:true};
const config={client:'test-client',sheet:'fake'},key='fh-visit-draft-v1:fake';
const visits=[['Check_ID','Objekt_ID','Prüfpunkt_ID','Erledigt','Einheit','Zeitpunkt_UTC','Vorgänger_ID']];
const prices=[['Vergleich_ID','Bereich','Feld','Wert','Einheit','Zeitpunkt_UTC','Vorgänger_ID']];
const tick=()=>new Promise(resolve=>setTimeout(resolve,20));
const localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
const google={accounts:{oauth2:{hasGrantedAllScopes:r=>r.scopeOK!==false,
  initTokenClient:opts=>({requestAccessToken:args=>logins.push({...opts,...args})})}}};
let writes=0,lost=false,now=Date.now();
const c=vm.createContext({crypto,AbortController,config,google,localStorage,visits:{refresh(){}},
  Date:class extends Date{static now(){return now}},tables:[visits,prices],setInterval(){},
  setTimeout:(f,n)=>n<1000?setTimeout(f,0):0,clearTimeout,
  window:{google,addEventListener(){}},
  document:{querySelectorAll:s=>s==='.visit-actions'?[actions]:s==='[data-visit-status]'?[status]:[],
    getElementById:k=>k==='visit-list'?list:k==='check-notice'?banner:null,addEventListener(){}},
  fetch:async(url,opts)=>{
    const rows=url.includes('Besichtigungschecks')?visits:prices;
    if(opts.method==='POST'){
      writes++;rows.push(...JSON.parse(opts.body).values);
      if(lost){lost=false;throw new Error('offline')}
    }
    return Response.json({values:rows});
  }});
const run=code=>vm.runInContext(code,c);
for(const f of ['write-access','price-sync','ratings'])run(readFileSync(__dirname+'/'+f+'.js','utf8'));
const grant=(token='write_test')=>logins.shift().callback({access_token:token,expires_in:3600});
(async()=>{
  storage.set(key,JSON.stringify([[JSON.stringify(['H001','v1']),{v:true,base:'–',id:'local'}]]));
  run("let checks=visitSync.bind(config,tables,'google',()=>{},()=>tables[0]);priceSync.bind(config,tables,'google',()=>{});ratings.bind(config,tables,'google')");
  assert.doesNotMatch(status.textContent,/Entwurf/);assert.doesNotMatch(actions.innerHTML,/Jetzt synchronisieren/);
  assert(banner.hidden);assert(!readFileSync(__dirname+'/index.html','utf8').includes('check-notice'));
  run("checks.objects.H002={v2:true};visitSync.change(checks);checks.objects.H002.v2=false;visitSync.change(checks)");
  assert.equal(JSON.parse(storage.get(key)).length,1);assert.doesNotMatch(status.textContent,/Entwurf/);
  list.dataset.object='H001';run('visitSync.paint()');
  assert.match(actions.innerHTML,/Jetzt synchronisieren/);assert.match(status.textContent,/Entwurf/);
  assert.equal(writes,0);assert.equal(logins.length,0);
  run('visitSync.connect()');logins.shift().error_callback({type:'popup_closed_by_user'});
  assert(storage.has(key));assert.equal(writes,0);
  console.log('OK: restored draft, correct object, no global banner, no auto-login, cancellation preserves edits');
  run('priceSync.connect();ratings.connect()');assert.equal(logins.length,1);grant();await tick();
  assert.equal(writes,1);assert.equal(visits[1][1],'H001');assert(!storage.has(key));
  assert(run('visitSync.editable()&&priceSync.editable()'));
  run("let received='';sheetWrite.authorize(config,{callback:r=>received=r.access_token})");
  assert.equal(run('received'),'write_test');assert.equal(logins.length,0);
  assert(!run("sheetWrite.current({...config,sheet:'other'})"));
  assert(!run("sheetWrite.current({...config,client:'other'})"));
  console.log('OK: one grant across modules, automatic synchronization and confirmation, sheet & client isolation');
  lost=true;run("checks.objects.H001.v1=false;visitSync.change(checks)");await tick();
  assert(storage.has(key));assert.equal(writes,2);
  assert.match(actions.innerHTML,/Jetzt synchronisieren/);
  run('visitSync.connect()');await tick();
  assert.equal(writes,2);assert(!storage.has(key));assert.equal(logins.length,0);
  console.log('OK: lost reply, no duplicate append');
  run("sheetWrite.check({status:403},'write_test')");
  assert(!run("visitSync.editable()||priceSync.editable()"));
  run('visitSync.connect()');assert.equal(logins[0].prompt,'select_account');
  const late=logins.shift();run('sheetWrite.clear()');late.callback({access_token:'late',expires_in:3600});
  assert(!run('sheetWrite.current(config)'));
  run('visitSync.connect()');grant('temporary');await tick();assert(run('visitSync.editable()'));
  now+=3571000;assert(!run('visitSync.editable()'));
  run('visitSync.connect()');logins.shift().callback({access_token:'bad',scopeOK:false,expires_in:3000});
  assert(!run('sheetWrite.current(config)'));assert(!JSON.stringify([...storage]).includes('write_test'));
  console.log('OK: 403, logout, late response, expiry, missing scope');
})().catch(err=>{console.error(err);process.exitCode=1});
