// Run with node scout-check.cjs. No network or third-party packages required.
const {readFileSync}=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const db={
  Suchtreffer:[['Treffer_ID','Titel','Status','Objekt_ID','Inseratslink']],
  Suchfeedback:[['Feedback_ID','Treffer_ID','Zeitpunkt','Person','Urteil','Gruende_JSON','Notiz','Felder_JSON']],
  Suchprofil:[['Kriterium']],Suchdetails:[['Treffer_ID']],Prüfaufträge:[['Auftrag_ID']],
  Suchlauf:[['Lauf_ID','Zeitpunkt','Quellen','Neue_Treffer','Fehler','Notiz']],
  Suchsteuerung:[['Bereich','Anweisung'],['Nachschub','BEREIT']],
  Objekte:[['Objekt_ID','Anzeigename']],Angaben:[['Angabe_ID']],
  'Preise & Kosten':[['Eintrag_ID']],Quellen:[['Quelle_ID']],Mobilität:[['Route_ID']]
};
const names=Object.keys(db),next=db.Suchsteuerung.at(-1),faults=[];
let writes=0,won=0;
async function mock(url,opts){
  if(opts.method==='POST'){
    writes++;
    for(const action of JSON.parse(opts.body).requests){
      const [kind,p]=Object.entries(action)[0],r=p.range||p.start||p,table=db[names[r.sheetId]];
      if(kind==='findReplace'){
        assert.equal(table[r.startRowIndex],next);
        assert.equal(r.startColumnIndex,1);assert(p.matchEntireCell&&p.matchCase);
        if(next[1]===p.find){next[1]=p.replacement;won++}
      }else{
        const values=p.rows[0].values.map(v=>Object.values(v.userEnteredValue)[0]);
        if(kind==='appendCells')table.push(values);
        else table[r.rowIndex][r.columnIndex]=values[0];
      }
    }
    if(faults[0]==='lost'){faults.shift();throw new TypeError('offline')}
    return Response.json({});
  }
  if(typeof faults[0]==='number')return Response.json({},{status:faults.shift()});
  const ranges=new URL(url).searchParams.getAll('ranges');
  return Response.json(ranges.length?
    {valueRanges:ranges.map(x=>({values:db[x.split("'")[1]]}))}:
    {sheets:names.map((title,sheetId)=>({properties:{title,sheetId}}))});
}
const tick=()=>new Promise(resolve=>setTimeout(resolve,25));
function client(){
  const handlers={},app={},auth=[];
  const on=(k,f)=>{const prev=handlers[k];handlers[k]=(...a)=>{prev?.(...a);f(...a)}};
  const c=vm.createContext({crypto,URL,URLSearchParams,AbortController,TypeError,clearTimeout,
    setInterval(){},setTimeout:(fn,delay)=>delay<5000?setTimeout(fn,0):0,
    dossier:{images:()=>[]},num:String,esc:String,fetch:mock,navigator:{onLine:true},data:[],names:['A','B'],page:'Suchagent',app,
    document:{addEventListener:on,querySelector:()=>null,getElementById:()=>null},
    window:{addEventListener:on,dispatchEvent(){}},Event,
    FormData:class{getAll(){return ['Garten 6/10']}get(){return 'Test'}},
    render:()=>vm.runInContext('scout.renderPage(app)',c)});
  c.google=c.window.google={accounts:{oauth2:{hasGrantedAllScopes:()=>true,
    initTokenClient:opts=>({requestAccessToken:()=>auth.push(opts)})}}};
  for(const name of ['model','session','write-access','scout'])vm.runInContext(readFileSync(__dirname+'/'+name+'.js','utf8'),c);
  vm.runInContext("scout.bind({sheet:'private_test_sheet',client:'client'},'read','google')",c);
  return {app,auth,handlers,click:a=>handlers.click({target:{closest:()=>({dataset:{scout:a}})}}),
    grant:()=>auth.shift().callback({access_token:'write',expires_in:3600})};
}
(async()=>{
  const a=client(),b=client();await tick();
  for(const x of [a,b]){
    assert.match(x.app.innerHTML,/data-scout="more"/);
    x.click('more');x.click('more');assert.equal(x.auth.length,1);
  }
  faults.push('lost');a.grant();b.grant();await tick();
  assert.equal(won,1);assert.equal(writes,2);
  for(const x of [a,b]){
    const link=x.app.innerHTML.match(/href="(https:\/\/chatgpt.com\/\?q=[^"]+)"/)?.[1];
    assert(link&&!link.includes('private_test_sheet'));
    assert(new URL(link).searchParams.get('q').includes(next[1]));
  }
  console.log('OK: double click, two devices, lost reply, same ChatGPT request');
  db.Suchlauf.push(['test','today','','','','Läuft']);a.handlers.visibilitychange();await tick();
  assert.match(a.app.innerHTML,/Suche läuft/);assert.doesNotMatch(a.app.innerHTML,/chatgpt.com/);
  db.Suchlauf.at(-1)[1]='2020-12-27 07:21';
  db.Suchlauf.at(-1)[5]='Läuft · '+new Date().toISOString()+' · Prüfe <b>Quellen</b>';
  a.handlers.visibilitychange();await tick();
  assert.match(a.app.innerHTML,/Prüfe &lt;b&gt;Quellen/);assert.doesNotMatch(a.app.innerHTML,/fortsetzen/);
  db.Suchlauf.at(-1)[5]='Läuft';
  a.handlers.visibilitychange();await tick();
  assert.match(a.app.innerHTML,/30 Minuten/);assert.match(a.app.innerHTML,/In ChatGPT fortsetzen/);
  assert.match(decodeURIComponent(a.app.innerHTML),/derselben Lauf-ID/);
  a.click('more');await tick();assert.equal(won,1);
  db.Suchlauf.at(-1)[5]='Unterbrochen · Prüfen';
  a.handlers.visibilitychange();await tick();assert.match(a.app.innerHTML,/Suche unterbrochen/);
  console.log('OK: timestamp, escaped progress, stale legacy run, interrupted run, no duplicate');
  const completed=next[1].replace('OFFEN','ERLEDIGT');
  next[1]=completed+' 0';db.Suchlauf.at(-1)[5]='Fertig';db.Suchlauf.at(-1)[3]=0;
  faults.push(503);a.handlers.online();await tick();
  assert.match(a.app.innerHTML,/ohne neue/);
  next[1]=completed+' 5';db.Suchlauf.at(-1)[3]=5;
  for(let i=0;i<5;i++)db.Suchtreffer.push(['TEST'+i,'Test '+i,'Zu prüfen','','https://example.org/'+i]);
  faults.push(401);a.click('refresh');await tick();
  assert.match(a.app.innerHTML,/5 neue Immobilien/);
  assert.equal(a.app.innerHTML.match(/data-scout="star"\s+data-key="TEST/g).length,5);
  a.click('more');assert.equal(a.auth.length,1);a.grant();await tick();assert.equal(won,2);
  console.log('OK: resume, online, retry 503, zero, five cards, 401 and reauthorization');
  for(const [i,value] of ['star','reject','promote'].entries()){
    a.handlers.submit({preventDefault(){},submitter:{value},target:{id:'scout-feedback-form',dataset:{decision:'',key:'TEST'+i}}});
    await tick();
    assert.equal(db.Suchtreffer.at(i-5)[2],['Vorgemerkt','Aussortiert','Übernommen'][i]);
    assert.match(JSON.stringify(db.Suchfeedback.at(-1)),/Garten 6\/10/);
  }
  assert.equal(a.auth.length,0);
  console.log('OK: shared scores, save, reject, promote without extra prompts');
  await feedbackTest();
})().catch(err=>{console.error(err);process.exitCode=1});

async function checkLogin(){
  const nodes={},auth=[];
  const getElementById=k=>nodes[k]??={appendChild(){},classList:{toggle(){}}};
  const google={accounts:{oauth2:{initTokenClient:opts=>({requestAccessToken:()=>auth.push(opts)})}}};
  const c={location:{hash:''},localStorage:{getItem:k=>k.includes('config')?'{"sheet":"test_login_123456789012345"}':null},
    document:{getElementById,addEventListener(){},body:{dataset:{}}},google,liveMode:false,
    window:{google,addEventListener(){}},URLSearchParams,art:()=>'',setInterval(){},setTimeout(){},clearTimeout(){}};
  vm.runInNewContext(readFileSync(__dirname+'/write-access.js','utf8')+readFileSync(__dirname+'/sheets.js','utf8'),c);
  const connect=nodes['welcome-connect'].onclick;
  await Promise.all([connect(),connect()]);
  assert.equal(auth.length,1);
  auth[0].error_callback({type:'popup_closed_by_user'});
  await connect();assert.equal(auth.length,2);
  console.log('OK: one read login at a time, retry after closing');
}
checkLogin().catch(err=>{console.error(err);process.exitCode=1});
// UI stub for the shared search feedback. No application internals are exported.
async function feedbackTest(){
  const localA=new Map(),localB=new Map();
  function phone(store){
    const auth=[],handlers={},notice={},label={},app={};
    const localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
    const google={accounts:{oauth2:{hasGrantedAllScopes:()=>true,
      initTokenClient:opts=>({requestAccessToken:()=>auth.push(opts)})}}};
    const on=(k,f)=>{const prev=handlers[k];handlers[k]=(...a)=>{prev?.(...a);f(...a)}};
    let form,note,sliders;
    const dialog={dataset:{},open:false,close(){this.open=false;this.onclose?.()},showModal(){this.open=true},
      querySelector:s=>s==='form'?form:null,
      set innerHTML(html){
        assert.match(html,/data-topic="Weitblick"/);
        note={value:html.match(/<textarea[^>]*>(.*?)<\/textarea>/s)[1]};
        sliders={};
        for(const m of html.matchAll(/data-topic="(.*?)" value="(\d+)"/g)){
          const nodes={'[data-clear]':{},output:{},'[name=reason]':{}};
          sliders[m[1]]={value:m[2],dataset:{topic:m[1]},style:{},nodes,parentElement:{parentElement:{querySelector:s=>nodes[s]}}};
        }
        form={dataset:{},id:'scout-feedback-form',closest:()=>dialog,
          querySelector:s=>s==='textarea'?note:label,querySelectorAll:()=>Object.values(sliders)};
      }};
    const c=vm.createContext({crypto,URL,URLSearchParams,AbortController,TypeError,clearTimeout,
      setInterval(){},setTimeout:(fn,delay)=>delay<1000?setTimeout(fn,delay===600?15:0):0,
      dossier:{images:()=>[]},num:String,esc:String,fetch:mock,navigator:{onLine:true},data:[],names:['A','B'],page:'Suchagent',app,
      localStorage,google,window:{google,addEventListener:on,dispatchEvent(){}},Event,
      document:{addEventListener:on,querySelector:()=>null,getElementById:k=>({'scout-dialog':dialog,'vote-notice':notice,'scout-feedback-form':form})[k]},
      render:()=>vm.runInContext('scout.renderPage(app)',c)});
    for(const name of ['model','session','write-access','scout'])vm.runInContext(readFileSync(__dirname+'/'+name+'.js','utf8'),c);
    vm.runInContext("const cfg={sheet:'test_sheet',client:'client'};sheetWrite.bind(cfg,()=>{});scout.bind(cfg,'read','google')",c);
    const click=scout=>handlers.click({target:{closest:()=>({dataset:{scout,key:'TEST4'},closest:()=>dialog})}});
    return {notice,label,app,click,open:()=>click('feedback'),close:()=>click('close'),
      grant:()=>auth.shift().callback({access_token:'write',expires_in:3600}),
      rate:(k,v)=>{sliders[k].value=String(v);sliders[k].oninput()},reset:k=>sliders[k].nodes['[data-clear]'].onclick(),
      score:k=>Number(sliders[k].value),note:t=>{note.value=t;note.oninput({target:note})},text:()=>note.value};
  }
  const start=db.Suchfeedback.length,rows=JSON.stringify(db.Suchtreffer),objects=JSON.stringify(db.Objekte);
  let a=phone(localA),b=phone(localB);await tick();a.open();b.open();
  a.rate('Weitblick',8);a.note('Freie Sicht');a.close();
  assert.equal(db.Suchfeedback.length,start);assert.match(a.notice.innerHTML,/Google freigeben/);
  a.grant();await tick();assert(a.notice.hidden);assert.equal(localA.size,0);
  assert.match(a.label.innerHTML,/Für beide gespeichert/);
  b.rate('Garten',7);b.grant();await tick();await tick();assert.match(b.label.innerHTML,/Für beide gespeichert/);
  for(const store of [localA,localB]){
    const x=phone(store);await tick();x.open();
    assert.equal(x.score('Weitblick'),8);assert.equal(x.score('Garten'),7);assert.equal(x.text(),'Freie Sicht');
    assert.match(x.app.innerHTML,/Für beide gespeichert/);
  }
  console.log('OK: X before grant, two separate stores, shared sliders and note after reload, stale form merged');
  faults.push(401);a.note('Neuer Blick');a.rate('Weitblick',9);a.close();await tick();
  assert.match(a.notice.innerHTML,/Google freigeben/);assert(localA.size);
  a=phone(localA);await tick();a.open();assert.equal(a.score('Weitblick'),9);assert.equal(a.text(),'Neuer Blick');
  a.click('voteAuth');a.grant();await tick();assert(a.notice.hidden);assert.equal(localA.size,0);
  b=phone(localB);await tick();b.open();assert.equal(b.text(),'Neuer Blick');assert.equal(b.score('Weitblick'),9);
  console.log('OK: expired grant, X, reload, reauthorize, automatic replay and confirmation');
  const before=db.Suchfeedback.length;faults.push('lost');
  b.note('=Test');b.grant();b.close();await tick();assert(localB.size);
  b.click('voteRetry');await tick();assert.equal(db.Suchfeedback.length,before+1);
  assert(!localB.size);b.open();b.note('');b.reset('Weitblick');b.close();await tick();
  a=phone(localA);await tick();a.open();await tick();assert.equal(a.text(),'');assert.equal(a.score('Weitblick'),5);
  assert.equal(a.score('Garten'),7);assert.equal(JSON.stringify(db.Suchtreffer),rows);assert.equal(JSON.stringify(db.Objekte),objects);
  assert(db.Suchfeedback.slice(start).every(x=>x[3]==='Gemeinsam'&&x[4]==='Offen'&&x[0].startsWith('AUTO-')));
  console.log('OK: lost reply, retry without duplication, clear note, reset slider and untouched status');
  a.note('Nach Neustart');a.close();faults.push(401);
  a=phone(localA);await tick();
  assert.match(a.app.innerHTML,/erneut verbinden/);assert(localA.size);
  a.click('voteAuth');a.grant();await tick();await tick();
  assert.equal(localA.size,0);
  b=phone(localB);await tick();b.open();assert.equal(b.text(),'Nach Neustart');
  assert.equal(JSON.stringify(db.Suchtreffer),rows);
  console.log('OK: restored queue with expired read and write sessions');
}
