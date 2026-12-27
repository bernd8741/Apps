// Run with node scout-check.cjs. No network or third-party packages required.
const {readFileSync}=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const db={
  Suchtreffer:[['Treffer_ID','Titel','Status','Objekt_ID','Inseratslink']],
  Suchfeedback:[['Feedback_ID','Treffer_ID','Person','Gruende_JSON','Notiz']],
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
  const on=(k,f)=>handlers[k]=f;
  const c=vm.createContext({crypto,URL,URLSearchParams,AbortController,TypeError,clearTimeout,
    setInterval(){},setTimeout:(fn,delay)=>delay<5000?setTimeout(fn,0):0,
    fetch:mock,navigator:{onLine:true},data:[],names:['A','B'],page:'Suchagent',app,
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
  assert.equal(a.app.innerHTML.match(/data-scout="star" data-key="TEST/g).length,5);
  a.click('more');assert.equal(a.auth.length,1);a.grant();await tick();assert.equal(won,2);
  console.log('OK: resume, online, retry 503, zero, five cards, 401 and reauthorization');
  for(const [i,value] of ['star','reject','promote'].entries()){
    a.handlers.submit({preventDefault(){},submitter:{value},target:{id:'scout-feedback-form',dataset:{previous:'',key:'TEST'+i}}});
    await tick();
    assert.equal(db.Suchtreffer.at(i-5)[2],['Vorgemerkt','Aussortiert','Übernommen'][i]);
    assert.match(JSON.stringify(db.Suchfeedback.at(-1)),/Garten 6\/10/);
  }
  assert.equal(a.auth.length,0);
  console.log('OK: shared scores, save, reject, promote without extra prompts');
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
