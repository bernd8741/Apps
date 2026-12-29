// Isolated review workflow. No Google account, network access or real listings.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=file=>fs.readFileSync(__dirname+'/'+file+'.js','utf8');
const rangeNames=new Set();
let lost=true;
const sheet={Objekte:[['Objekt_ID'],['H099']],Prüfaufträge:[]};
function phone(){
  const o={id:'H099',name:'Private name',address:'Testweg 18',extra:{facts:[{Merkmal:'Standortstatus',Wert:'Plausibel ermittelt'}]}};
  const form={dataset:{id:o.id},querySelectorAll:()=>[],querySelector:()=>null};
  const dialog={dataset:{},open:false,close(){this.open=false},showModal(){this.open=true},classList:{add(){}},querySelector:()=>form};
  const c=vm.createContext({crypto,URL,URLSearchParams,AbortController,clearTimeout,setInterval(){},setTimeout,
    sheetWrite:{onChange(){},valid:()=>true},document:{getElementById:()=>dialog,addEventListener(){},querySelector:()=>null},
    window:{addEventListener(){}},esc:String,num:String,names:[],data:[o],navigator:{clipboard:{writeText:s=>c.copy=s}},
    FormData:class{getAll(){return c.chosen}},page:'Suchagent',render(){},chosen:['Grundriss'],
    homeSheets:{async get(url){
      const ranges=new URL(url).searchParams.getAll('ranges');
      return Response.json(ranges.length?{valueRanges:ranges.map(x=>({values:sheet[x.split("'")[1]]}))}:
        {sheets:Object.keys(sheet).map((title,sheetId)=>({properties:{title,sheetId}}))});
    },async scoutData(){return {status:200,tables:[[['Treffer_ID']],[['Feedback_ID']],[['Kriterium']],[['Treffer_ID']],structuredClone(sheet.Prüfaufträge),[['Lauf_ID']],[['Key','Value']]]}}},
    async fetch(url,opts){
      const [guard,action]=JSON.parse(opts.body).requests;
      const name=guard.addNamedRange.namedRange.name;
      if(rangeNames.has(name))return Response.json({},{status:400});
      rangeNames.add(name);
      const r=action.appendCells.rows[0].values.map(x=>x.userEnteredValue.stringValue);
      sheet.Prüfaufträge.push(r);
      if(lost){lost=false;throw new TypeError('network')}
      return Response.json({});
    }});
  const inject="config={sheet:'testPrivateSheet'};mode=loaded=true;writeToken='fake';return {modules,review,queue,load,reviewText,copyStart,urls,highlights,progress,deferred,confirmed,travel};";
  const script=source('scout');
  const end=script.lastIndexOf('})();');
  assert(end>0);
  const api=vm.runInContext(source('model')+script.slice(0,script.lastIndexOf('return {',end))+inject+'})();scout',c);
  return {api,c,dialog,form,o};
}
(async()=>{
  const a=phone(),b=phone(),api=a.api;
  const header=['Auftrag_ID','Objekt_ID','Angefordert_am','Status','Module','Fortschritt','Bericht','Hinweis','Stand',...api.modules];
  const jobs=sheet.Prüfaufträge;jobs.push(header);
  await Promise.all([api.queue(a.form),api.queue(a.form),b.api.queue(b.form)]);
  assert.equal(jobs.length,2);
  const job=jobs[1];
  assert.equal(job[4],'Grundriss');assert.equal(job[header.indexOf('Sonne')],'');
  for(const p of [a,b]){
    const link=p.dialog.innerHTML.match(/href="(https:\/\/chatgpt.com\/\?q=[^"]+)"/)?.[1];
    assert(link.length<2000);assert(link,p.dialog.innerHTML?.slice(0,150));
    const msg=new URL(link).searchParams.get('q');
    assert.match(msg,/\$feilettis-home-kaufpruefung/);assert(msg.includes(job[0]));
    assert.doesNotMatch(msg,/Private name|Testweg|testPrivateSheet|H099/);
    await p.api.copyStart({closest:()=>p.form});assert.equal(p.c.copy,msg);
  }
  assert.equal(api.reviewText('JOB-123 malicious'),'');
  await api.queue(a.form);assert.equal(jobs.length,2);
  job[3]='Läuft';await api.load();api.review(a.o.id);assert.doesNotMatch(a.dialog.innerHTML,/chatgpt.com/);
  job[3]='Fertig';job[6]='https://example.org/report';job[header.indexOf('Grundriss')]='Fertig';
  await api.load();api.review(a.o.id);assert.match(a.dialog.innerHTML,/Bericht öffnen/);
  a.c.chosen=api.modules;await api.queue(a.form);assert.equal(jobs[2][4],'Alle');
  const j=jobs[2];j[3]='Teilweise';j.fill('Fertig',9);
  for(const [name,why] of [['Wohnruhe','Bestätigte Adresse fehlt'],['Naturgefahren','Adressbestätigung vor Prüfung'],['Sonne','Adresse und genaue Freiflächen fehlen']])j[header.indexOf(name)]='Offen | '+why;
  j[header.indexOf('Kosten')]='Teilweise | Kostenvoranschlag fehlt';
  await api.load();api.review(a.o.id);assert.match(a.dialog.innerHTML,/Wartet auf eine bestätigte Adresse/);
  assert(!api.confirmed(a.o));a.o.extra.facts[0].Wert='Exakt bestätigt';
  api.review(a.o.id);assert.match(a.dialog.innerHTML,/Nur Standort nachholen/);
  assert.deepEqual([...a.dialog.innerHTML.matchAll(/name="module" value="([^"]+)" [^>]+ checked/g)].map(m=>m[1]),['Wohnruhe','Naturgefahren','Sonne']);
  const r={detail:{Bilder_JSON:'["https://example.org/f","https://example.org/f","https://example.org/p","javascript:alert()"]',Grundriss_Links_JSON:'["https://example.org/p"]',Staerken_JSON:'["A & B"]',Schwaechen_JSON:'["<script>"]'}};
  assert.deepEqual([...api.urls(r)],['https://example.org/f']);assert.match(api.highlights(r,[]),/A &amp; B/);assert.match(api.highlights(r,[]),/&lt;script&gt;/);
  assert.match(api.travel(r),/Richtwerte/);
  console.log('OK: one and all modules, concurrent requests, double click, lost reply, private start and copy, status and report, address gate, media and text.');
})().catch(err=>{console.error(err);process.exitCode=1});
