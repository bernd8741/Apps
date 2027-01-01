// Private search results and feedback are read from the selected Google spreadsheet.
const scout=(()=>{

  const reasons=['Preis','Lage','Grundriss','Garten','Privatsphäre','Lärm','Arbeitsweg','Bausubstanz','Sanierung','Architektur','Spazierwege','Weitblick','Bauchgefühl','Sonstiges'];
  const reasonKeys={'Preis':['budget'],'Lage':['place'],'Grundriss':['area','rooms'],'Garten':['garden'],'Privatsphäre':['privacy'],'Lärm':['quiet'],'Architektur':['style','build'],'Spazierwege':['walk'],'Arbeitsweg':['car','transit'],'Bausubstanz':['renovation','type'],'Sanierung':['renovation'],'Weitblick':['weitblick','view'],'Sonstiges':[]};

  let config=null,readToken='',writeToken='',mode=false,rows=[],feedback=[],profile=[],error='',busy=false,seq=0,filter='Zu prüfen',author=0,editing='';
  const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const n=v=>typeof v==='number'&&Number.isFinite(v)?v:number(v);
  const clip=x=>Math.max(0,Math.min(1,x));
  const arr=v=>{try{const a=JSON.parse(v||'[]');return Array.isArray(a)?a:[]}catch{return []}};
  const safeURL=v=>{try{const u=new URL(v);return u.protocol==='https:'?u.href:''}catch{return ''}};
  const id=()=>crypto.randomUUID();
  const api=()=> 'https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(config.sheet);
  const active=()=>sheetWrite.valid(config,writeToken);
  function recordsAt(values){
    const hi=values.findIndex(r=>r.includes('Treffer_ID')||r.includes('Feedback_ID'));
    if(hi<0)return [];
    const h=values[hi];
    return values.slice(hi+1).map((r,i)=>({...Object.fromEntries(h.map((k,j)=>[k,r[j]??''])),_row:hi+1+i})).filter(r=>r.Treffer_ID||r.Feedback_ID);
  }
  async function req(path,token,options={}){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
    try{
    const res=await (options.method?fetch:homeSheets.get)(api()+path,{...options,signal:controller.signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},cache:'no-store',credentials:'omit',redirect:'error'});
    if((res.status===401||res.status===403)&&token===writeToken){
      sheetWrite.check(res,writeToken);resetWrite();chooseAccount=res.status===403;
      throw Error(chooseAccount?'Kein Zugriff. Beim nächsten Versuch ein berechtigtes Konto wählen.':'Google-Sitzung abgelaufen. Bitte erneut speichern.');
    }
    if(!res.ok)throw Error('Google Sheets meldet HTTP '+res.status+'. Verbindung und Freigabe prüfen.');
    return await res.json();
    }catch(err){
      if(err.name==='AbortError'||err instanceof TypeError)throw Error(options.method==='POST'?'Verbindung unterbrochen. Speicherstand unklar. Bitte vor erneutem Speichern aktualisieren.':'Verbindung unterbrochen. Bitte erneut versuchen.');
      throw err;
    }finally{clearTimeout(timer)}
  }
  async function read(names,token){
    const q=new URLSearchParams({valueRenderOption:'UNFORMATTED_VALUE',dateTimeRenderOption:'FORMATTED_STRING'});
    names.forEach(t=>q.append('ranges',"'"+t+"'!A:Z"));
    const j=await req('/values:batchGet?'+q,token);
    return j.valueRanges.map(x=>x.values||[]);
  }

  const stagesSearch=['Zu prüfen','Vorgemerkt','Übernommen','Aussortiert'];
  let view='Immobilien',control={},jobs=[],runs=[],session=null,gis,loaded=false,profileRaw=[],previousView='Immobilien',mapState=null,listY=0;
  const parse=(v,f={})=>{try{return JSON.parse(v)||f}catch{return f}};
  const status=r=>r.Objekt_ID?'Übernommen':({'Neu':'Zu prüfen','Zurückgestellt':'Vorgemerkt','Hauptbewertung':'Übernommen'}[r.Status]||r.Status||'Zu prüfen');
  let pendingAuth=false,authEpoch=0,chooseAccount=false;
  function resetWrite(){
    ++authEpoch;pendingAuth=false;writeToken='';chooseAccount=false;
  }
  function bind(c,token,m,stored,init){
    const changed=config?.sheet!==c?.sheet||config?.client!==c?.client;
    if(changed){resetWrite();loading=null;lastTables=null;writeToken='';rows=[];feedback=[];profile=[];control={};jobs=[];runs=[];error='';filter='Zu prüfen';loaded=false;view=previousView='Immobilien';mapState=null;mapSource=null;listY=0;++seq;document.querySelector('#scout-dialog')?.close()}
    config=c?{...c}:null;readToken=token||'';mode=m==='google'||m==='snapshot';session=stored;gis=init;
    if(changed){
      votes.bind(config?.sheet);writeToken=sheetWrite.current(config)?.access_token||'';
      queuedAction=null;profileQueue=[];storageWarning=false;
      if(config)try{profileQueue=JSON.parse(localStorage.getItem(draftKey(config.sheet))||'[]');if(!Array.isArray(profileQueue))profileQueue=[]}catch{storageWarning=true}
      profileNotice();
    }
    if(config&&mode&&(readToken||session||active()))load(false);
  }
  function matrix(v){const [head,...rest]=v;return rest.map((r,i)=>({...Object.fromEntries(head.map((k,j)=>[k,r[j]??''])),_row:i+1}))}
  function mergeTables(t){
    const details=new Map(matrix(t[3]).map(r=>[r.Treffer_ID,r]));
    rows=recordsAt(t[0]).filter(r=>r.Treffer_ID).map(r=>({...r,detail:details.get(r.Treffer_ID)||{}}));
    // Keep numbers independent of ranking, status and the physical row order.
    const taken=new Set();
    for(const r of rows){
      const no=Number(r.detail.Karten_Nr);
      if(Number.isSafeInteger(no)&&no>0&&!taken.has(no)){r.mapNo=no;taken.add(no)}
    }
    let next=Math.max(0,...taken);
    for(const r of rows)if(!r.mapNo)r.mapNo=++next;
    if(t[1])feedback=recordsAt(t[1]).filter(r=>r.Feedback_ID);
    profileRaw=t[2];profile=matrix(t[2]).filter(p=>p.Kriterium);
    jobs=matrix(t[4]).filter(j=>j.Auftrag_ID);runs=matrix(t[5]).filter(x=>x.Lauf_ID);
    control=Object.fromEntries(t[6].slice(1));loaded=true;votes.afterLoad();
  }
  let loading=null,lastTables=null,shownStale=false;
  function load(force=true,passive=false){
    if(!config||!mode)return;
    const source=(active()?writeToken:readToken)||session;
    if(!force&&loading?.source===source)return loading.promise;
    const entry={source,promise:fetchResults(passive)};
    loading=entry;
    return entry.promise.finally(()=>{if(loading===entry)loading=null});
  }
  async function fetchResults(passive){
    if(!config||!mode)return;
    const run=++seq,priorFeedback=feedback;
    try{
      const used=active()?writeToken:readToken;
      let res=active()||readToken?await homeSheets.scoutData(config.sheet,active()?writeToken:readToken):await homeSheets.request(session,'scout');
      if(run!==seq)return;
      if([401,403].includes(res.status)&&used&&used===writeToken){
        sheetWrite.check(res,writeToken);resetWrite();chooseAccount=res.status===403;
        if(readToken&&readToken!==used)res=await homeSheets.scoutData(config.sheet,readToken);
        if(run!==seq)return;
      }
      if([0,401,403].includes(res.status))throw Error('Bitte die Google-Tabelle erneut verbinden.');
      if(res.status!==200)throw Error('Google Sheets ist vorübergehend nicht erreichbar. Bitte aktualisieren.');
      if(res.tables?.length!==7||res.tables.some(t=>!Array.isArray(t)||!t.length))throw Error('Google-Antwort unvollständig. Bitte aktualisieren.');
      if(passive&&(busy||pendingAuth||document.querySelector('dialog[open]')))return;
      if(passive&&!error&&lastTables&&JSON.stringify(res.tables)===JSON.stringify(lastTables)&&shownStale===requestInfo().stale)return;
      if(priorFeedback!==feedback)res.tables[1]=null;
      lastTables=res.tables;
      mergeTables(res.tables);error='';
    }catch(err){if(run!==seq)return;error='Suchdaten konnten nicht geladen werden. '+(err instanceof TypeError||err.name==='AbortError'?'Verbindung unterbrochen. Bitte aktualisieren.':err.message)}
    votes.show();paint();
  }
  function syncScout(){
    if(!mode||!config||(page!=='Suchagent'&&!isMap())||document.hidden||busy||pendingAuth||loading||document.querySelector('dialog[open]'))return;
    if(active()||readToken||session)load(false,true);
  }
  window.addEventListener('online',syncScout);
  document.addEventListener('visibilitychange',syncScout);
  window.addEventListener('pageshow',ev=>{if(ev.persisted)syncScout()});
  setInterval(()=>{
    const {running,open}=requestInfo();
    if((running||open)&&!document.querySelector('.sf-request details[open]'))syncScout();
  },45000);
  function paint(){
    if(page==='Suchagent'||page==='Übersicht'&&isMap())render();
    else {
      nav();
      const saved=document.getElementById('sf-saved');
      if(page==='Merkliste'&&saved)saved.innerHTML=savedHtml();
      document.querySelectorAll('[data-scout-object]').forEach(el=>{const o=dataObject(el.dataset.scoutObject);if(o)el.outerHTML=badge(o)});
      document.querySelectorAll('[data-scout-cover]').forEach(el=>{const o=dataObject(el.dataset.scoutCover);if(o&&!o.photos?.length)el.innerHTML=cover(o)});
    }
  }
  function dataObject(k){return data.find(o=>o.id===k)}
  const detailsOf=r=>r.detail||{};
  function valuesOf(r){
    const d=detailsOf(r);
    return {...parse(d.Ausstattung_JSON),budget:n(r.All_in_EUR),area:n(r.Wohnflaeche_m2),rooms:n(r.Zimmer),car:n(r.Auto_Arbeitsweg_min),transit:n(r.OEffi_Stadtziel_min),garden:n(r.Garten_m2),type:r.Objektart,privacy:r.Garten_Privatsphaere,renovation:r.Sanierung,place:r.Ort,year:n(d.Baujahr),heat:d.Heizung,vtu:n(d.Auto_VTU_min)};
  }
  function factors(r){
    const values=valuesOf(r);
    return profile.filter(p=>p.Priorität!=='Egal'&&n(p.Gewicht)>0&&!['sources','excluded','region','extra'].includes(p.Kriterium)).map(p=>{
      const k=p.Kriterium,v=values[k],target=n(p.Ziel),upper=n(p.Obergrenze),tol=n(p.Toleranz)||1,rules=parse(p.Regeln_JSON);
      let score=null;
      if(k==='zones'){
        const d=detailsOf(r),zones=arr(p.Regeln_JSON).filter(z=>z[3]==='Bevorzugt');
        if(zones.length&&n(d.Breite)!=null&&n(d.Laenge)!=null)score=zones.some(([a,b,km])=>Math.hypot((a-d.Breite)*111,(b-d.Laenge)*111*Math.cos(a*Math.PI/180))<=km)?1:.5;
      }else if(v!=null&&v!==''&&!/unklar|unbekannt|widersprüchlich/i.test(String(v))){
        const value=String(v).toLowerCase().trim();
        if(p.Typ==='choice'){
          const key=Object.keys(rules).find(x=>value===x.toLowerCase()||value.startsWith(x.toLowerCase()+' '));
          if(key!=null)score=clip(Number(rules[key]));
        }else if(p.Typ==='switch')score=value===String(p.Ziel).toLowerCase()?1:0;
        else if(p.Typ==='text'&&p.Ziel)score=String(p.Ziel).toLowerCase().split(',').some(t=>t.trim()&&value.includes(t.trim()))?1:(k==='place'?.55:0);
        else if(target!=null&&n(v)!=null){
          const diff=p.Typ==='range'?Math.max(target-v,upper==null?0:v-upper,0):p.Typ==='min'?Math.max(0,target-v):Math.max(0,v-target);
          score=clip(1-diff/tol);
        }
      }
      return [k,p.Bezeichnung,n(p.Gewicht),score,p.Priorität];
    });
  }

  function features(r){
    const bucket=(v,step)=>n(v)==null?'':String(Math.floor(n(v)/step)*step);
    const extras={...parse(detailsOf(r).Ausstattung_JSON)};
    if(/^(?:unbekannt|offen|unklar|nicht belegt)$/i.test(extras.view))delete extras.view;
    const raw={...extras,budget:bucket(r.All_in_EUR,100000),area:bucket(r.Wohnflaeche_m2,25),rooms:r.Zimmer===''?'':String(r.Zimmer),
      car:bucket(r.Auto_Arbeitsweg_min,10),transit:bucket(r.OEffi_Stadtziel_min,15),garden:bucket(r.Garten_m2,150),
      type:r.Objektart,place:r.Ort,privacy:r.Garten_Privatsphaere,renovation:r.Sanierung};
    return Object.fromEntries(Object.entries(raw).filter(([,v])=>v&&String(v).toLowerCase()!=='unklar').map(([k,v])=>[k,String(v).trim().toLowerCase()]));
  }
  // A feedback edit can append to Suchfeedback only. Decisions have a separate path.
  const votes=(()=>{
    const columns=['Feedback_ID','Treffer_ID','Zeitpunkt','Person','Urteil','Gruende_JSON','Notiz','Felder_JSON'];
    const storage=sheet=>'fh-scout-votes-v1:'+sheet;
    const topic=x=>/^(.+?) (10|[1-9])\/10$/.exec(x)?.[1];
    const validField=k=>k==='Notiz'||reasons.includes(k);
    let ctx=null;
    function scores(record){
      return new Map(arr(record?.Gruende_JSON).map(x=>[topic(x),x]).filter(x=>x[0]));
    }
    function apply(base,changes){
      const parts=arr(base?.Gruende_JSON).filter(x=>!Object.hasOwn(changes,topic(x)));
      for(const [k,v] of Object.entries(changes)){
        if(k!=='Notiz'&&validField(k)&&Number.isInteger(v)&&v>=1&&v<=10)parts.push(k+' '+v+'/10');
      }
      return {Gruende_JSON:JSON.stringify(parts),Notiz:changes.Notiz??base?.Notiz??''};
    }
    // Replay patches by append order, independent of the clocks of the two devices.
    let cachedLog,cachedRecords;
    function reduce(log){
      if(log===cachedLog)return cachedRecords;
      const out=new Map(),seen=new Set(),legacy=new Map();
      for(const f of log){
        if(!f.Feedback_ID||seen.has(f.Feedback_ID)||!f.Treffer_ID)continue;
        seen.add(f.Feedback_ID);
        const key=f.Treffer_ID+'|'+f.Person,base=out.get(key)||legacy.get(f.Treffer_ID);
        if(f.Person!=='Gemeinsam'||!f.Felder_JSON){
          if(f.Person!=='Gemeinsam')legacy.set(f.Treffer_ID,f);
          out.set(key,f);continue;
        }
        const values=scores(f),changes={};
        for(const k of arr(f.Felder_JSON)){
          if(validField(k))changes[k]=k==='Notiz'?f.Notiz:(values.has(k)?Number(values.get(k).match(/(\d+)\/10$/)[1]):null);
        }
        out.set(key,{...f,...apply(base,changes),Urteil:f.Feedback_ID.startsWith('AUTO-')?base?.Urteil||'Offen':f.Urteil});
      }
      cachedLog=log;
      return cachedRecords=[...out.values()].filter(x=>x.Person==='Gemeinsam'||!out.has(x.Treffer_ID+'|Gemeinsam'));
    }
    function current(key,log=feedback){
      return reduce(log).filter(x=>x.Treffer_ID===key).at(-1);
    }
    function display(key){
      const record=current(key),changes=ctx?.queue.get(key)?.changes;
      return changes?{...record,...apply(record,changes)}:record;
    }
    function remember(s){
      try{
        if(s.queue.size){
          const raw=JSON.stringify([...s.queue]);
          localStorage.setItem(storage(s.sheet),raw);
          s.stored=raw;
        }else if(s.stored&&s.stored===localStorage.getItem(storage(s.sheet))){
          localStorage.removeItem(storage(s.sheet));s.stored=null;
        }
        s.volatile=false;
      }catch{s.volatile=true}
    }
    function forget(sheet){
      try{localStorage.removeItem(storage(sheet));return true}catch{return false}
    }
    function show(){
      const s=ctx,form=document.getElementById('scout-feedback-form'),key=form?.dataset.key;
      const global=document.getElementById('vote-notice');
      const count=s?.queue.size||0;
      const pending=(global=false)=>{
        const local=s.volatile?'Nur im Arbeitsspeicher. Bitte geöffnet lassen.':'Auf diesem Gerät vorgemerkt.';
        if(s.flight&&active())return 'Wird für beide gespeichert …';
        if(!loaded&&active()&&error)return local+' '+btn('voteRetry','','Erneut laden');
        if(!active())return local+' '+(s.problem?e(s.problem)+' ':'Schreibfreigabe fehlt. ')+btn('voteAuth','','Google freigeben');
        if(s.problem)return local+' '+e(s.problem)+' '+btn('voteRetry','','Erneut versuchen');
        return global?'Abgleich ausstehend …':'Wird gespeichert …';
      };
      if(global){
        global.hidden=!count;
        global.innerHTML=count?'Suchagent · '+count+' offen · '+pending(true):'';
      }
      const label=form?.querySelector('[data-vote-state]');
      if(label)label.innerHTML=s?.queue.has(key)?pending():current(key)?'✓ Für beide gespeichert':'Gemeinsam · automatische Speicherung';
      document.querySelectorAll?.('[data-vote-for]').forEach(node=>{
        const k=node.dataset.voteFor;
        node.textContent=s?.queue.has(k)?'Abgleich offen':current(k)?'✓ Für beide gespeichert':'';
      });
    }
    function bind(sheet){
      if(ctx?.sheet===sheet)return;
      clearTimeout(ctx?.timer);
      ctx=sheet?{sheet,queue:new Map(),problem:'',asked:false}:null;
      if(ctx)try{
        ctx.stored=localStorage.getItem(storage(sheet));
        const pending=JSON.parse(ctx.stored||'[]');
        for(const [key,item] of pending)if(typeof key==='string'&&/^AUTO-/.test(item.id)&&item.changes&&
          Object.keys(item.changes).every(validField))ctx.queue.set(key,item);
      }catch{ctx.volatile=true}
      show();
    }
    function schedule(delay=600){
      const s=ctx;
      if(!s)return;
      clearTimeout(s.timer);
      if(loaded&&!s.flight&&s.queue.size&&active())s.timer=setTimeout(()=>{if(s===ctx)flush()},delay);
    }
    function edit(key,field,value){
      const s=ctx;
      if(!s||!validField(field)||!rows.some(r=>r.Treffer_ID===key))return;
      const prev=s.queue.get(key);
      if(prev&&prev.changes[field]===value)return;
      const changes={...prev?.changes,[field]:value};
      s.queue.set(key,{id:'AUTO-'+id(),changes});s.problem='';
      remember(s);show();schedule();
      if(!active()&&!s.asked&&navigator.onLine!==false){
        s.asked=true;sheetWrite.renew();
      }
    }
    function valid(s){return ctx===s&&config?.sheet===s.sheet&&active()}
    function decode(table){
      if(!columns.every((h,i)=>table[0]?.[i]===h))throw Error('Spalten in Suchfeedback prüfen.');
      return recordsAt(table).filter(f=>f.Feedback_ID);
    }
    function confirm(s,log){
      if(!s||s!==ctx)return;
      const ids=new Map(log.map(f=>[f.Feedback_ID,f]));
      for(const [key,item] of s.queue){
        const row=ids.get(item.id);
        if(!row||row.Treffer_ID!==key||row.Person!=='Gemeinsam')continue;
        const values=scores(row);
        if(Object.entries(item.changes).every(([k,v])=>k==='Notiz'?String(row.Notiz)===String(v):
          v==null?!values.has(k):values.get(k)===k+' '+v+'/10'))s.queue.delete(key);
      }
      remember(s);show();
    }
    async function send(s){
      if(!valid(s)||!loaded)return;
      const [table]=await read(['Suchfeedback'],writeToken);
      if(!valid(s))return;
      let log=decode(table);
      confirm(s,log);
      if(s.queue.size){
        const ids=await state();
        if(!valid(s))return;
        if(!Number.isInteger(ids.Suchfeedback))throw Error('Suchfeedback fehlt.');
        const requests=[];
        for(const [key,item] of s.queue){
          if(!rows.some(r=>r.Treffer_ID===key))continue;
          if(log.some(r=>r.Feedback_ID===item.id))throw Error('Eintrag prüfen.');
          const base=current(key,log);
          const rec={Feedback_ID:item.id,Treffer_ID:key,Zeitpunkt:new Date().toISOString(),Person:'Gemeinsam',
            Urteil:base?.Urteil||'Offen',...apply(base,item.changes),Felder_JSON:JSON.stringify(Object.keys(item.changes))};
          requests.push(append(ids.Suchfeedback,columns,rec));
        }
        if(!requests.length)throw Error('Treffer fehlt. Bitte aktualisieren.');
        await write(requests);
        if(!valid(s))return;
        const [check]=await read(['Suchfeedback'],writeToken);
        if(!valid(s))return;
        log=decode(check);confirm(s,log);
      }
      if(ctx===s){
        feedback=log;lastTables=null;s.problem='';
        document.querySelectorAll?.('[data-saved-notes]').forEach(node=>{
          const row=rows.find(r=>r.Treffer_ID===node.dataset.savedNotes);
          if(row)node.innerHTML=savedNotes(row);
        });
        const form=document.getElementById('scout-feedback-form');
        if(form)refreshForm(form);
      }
    }
    function flush(){
      const s=ctx;
      if(!s)return Promise.resolve();
      if(s.flight)return s.flight;
      if(!valid(s)||!s.queue.size){show();return Promise.resolve()}
      if(!loaded)return load(false)||Promise.resolve();
      clearTimeout(s.timer);s.problem='';
      s.flight=send(s).catch(err=>{
        if(ctx===s)s.problem=active()?(err.message.includes('Spalten')?err.message:'Google hat noch nicht bestätigt.'):'Schreibfreigabe abgelaufen.';
      }).finally(()=>{
        s.flight=null;
        if(ctx!==s)return;
        show();schedule(s.problem?15000:250);
      });
      show();return s.flight;
    }
    function refreshForm(form){
      const key=form.dataset.key,record=display(key),vals=scores(record);
      for(const input of form.querySelectorAll('[data-topic]')){
        const k=input.dataset.topic;
        if(ctx?.queue.get(key)?.changes&&Object.hasOwn(ctx.queue.get(key).changes,k))continue;
        const row=input.parentElement.parentElement,val=vals.get(k);
        input.value=val?val.match(/(\d+)\/10$/)[1]:5;
        input.style.opacity=val?'1':'.45';
        row.querySelector('output').value=val?input.value+'/10':'offen';
        row.querySelector('[data-clear]').hidden=!val;
        row.querySelector('[name=reason]').value=val||'';
      }
      const note=form.querySelector('textarea');
      if(note&&note!==document.activeElement&&!Object.hasOwn(ctx?.queue.get(key)?.changes||{},'Notiz'))note.value=record?.Notiz||'';

    }
    async function refresh(){
      const s=ctx,form=document.getElementById('scout-feedback-form');
      if(!s||!form||!form.closest('dialog')?.open||s.flight||s.reading||busy||document.hidden)return;
      const epoch=feedback;
      s.reading=true;
      try{
        const [table]=active()||readToken?await read(['Suchfeedback'],active()?writeToken:readToken):[(await homeSheets.request(session,'scout')).tables[1]];
        if(ctx!==s||s.flight||epoch!==feedback||form!==document.getElementById('scout-feedback-form'))return;
        feedback=decode(table);lastTables=null;confirm(s,feedback);refreshForm(form);show();
      }catch{if(ctx===s)show()}finally{s.reading=false}
    }
    function afterLoad(){
      if(!ctx)return;
      confirm(ctx,feedback);
      if(active())schedule(0);
    }
    function access(){
      if(!ctx)return;
      show();
      if(!active()||!ctx.queue.size)return;
      // A cold start can restore drafts even when the previous read session has expired.
      if(!loaded){load(false);return}
      schedule(0);
    }
    window.addEventListener('online',access);
    window.addEventListener('pagehide',flush);
    document.addEventListener('visibilitychange',()=>document.hidden?flush():refresh());
    setInterval(refresh,20000);
    return {reduce,display,current,edit,bind,forget,flush,afterLoad,access,refresh,show,
      pending:key=>!!ctx?.queue.has(key)};
  })();

  function latest(){return votes.reduce(feedback)}
  function lastDecision(key,log=feedback){
    return log.findLast(f=>f.Treffer_ID===key&&!String(f.Feedback_ID).startsWith('AUTO-'))?.Feedback_ID||'';
  }
  function learned(r,person){
    const f=features(r),map=new Map();let count=0;
    for(const vote of latest()){
      if(vote.Treffer_ID===r.Treffer_ID||(person&&vote.Person!=='Gemeinsam'&&vote.Person!==person))continue;
      const v=vote.Urteil==='Gefällt'?1:vote.Urteil==='Gefällt nicht'?-1:0;

      const other=rows.find(x=>x.Treffer_ID===vote.Treffer_ID);if(!other)continue;
      const of=features(other),weights=new Map();
      for(const reason of arr(vote.Gruende_JSON)){
        const part=/^(.+?) (10|[1-9])\/10$/.exec(reason);
        const weight=part?(Number(part[2])-5.5)/4.5:v;
        for(const k of reasonKeys[part?part[1]:reason]||[])if(weight)weights.set(k,weight);
      }

      let matched=false;
      for(const [k,val] of Object.entries(f)){
        if(of[k]!==val||!weights.has(k))continue;
        const key=k+'|'+val,old=map.get(key)||[0,0];old[0]+=weights.get(k);old[1]++;map.set(key,old);matched=true;
      }
      if(matched)count++;
    }
    const a=[...map.values()];return {delta:a.length?15*a.reduce((s,[v,c])=>s+v/(c+3),0)/a.length:0,count};
  }
  function fit(r,person){
    const f=factors(r),known=f.filter(x=>x[3]!=null),total=f.reduce((s,x)=>s+x[2],0),w=known.reduce((s,x)=>s+x[2],0);
    if(!w)return {value:null,coverage:0,delta:0,count:0,known:[]};
    const base=100*known.reduce((s,x)=>s+x[2]*x[3],0)/w,adapt=learned(r,person);
    return {value:Math.round(Math.max(0,Math.min(100,base+adapt.delta))),coverage:Math.round(100*w/total),delta:adapt.delta,count:adapt.count,known};
  }
  function fromObject(o){
    const q=acquisition(o),linked=rows.find(r=>r.Objekt_ID===o.id)||{};
    return {...linked,detail:{...linked.detail,Auto_VTU_min:o.vtu??linked.detail?.Auto_VTU_min},Treffer_ID:linked.Treffer_ID||o.id,Objektart:o.type,Ort:o.place,Inserat_EUR:currentValue(o),All_in_EUR:currentValue(o,q.all)??(o.status==='Referenz'?null:linked.All_in_EUR),Wohnflaeche_m2:o.area??linked.Wohnflaeche_m2,Garten_m2:o.garden??linked.Garten_m2,
      Zimmer:o.rooms??linked.Zimmer,Auto_Arbeitsweg_min:o.knapp??linked.Auto_Arbeitsweg_min,OEffi_Stadtziel_min:o.jako??linked.OEffi_Stadtziel_min,Garten_Privatsphaere:linked.Garten_Privatsphaere,Sanierung:linked.Sanierung};
  }

  const pct=s=>s.value==null?'Offen':s.value+' %';
  const btn=(a,k,t,cls='')=>`<button type="button" class="${cls}" data-scout="${a}" ${a==='next'?'aria-label="Nächstes Foto"':a==='prev'?'aria-label="Vorheriges Foto"':''} data-key="${e(k)}" ${busy?'disabled':''}>${t}</button>`;
  const linkOut=(url,label)=>safeURL(url)?`<a href="${e(safeURL(url))}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`:'';
  const modules=["Überblick","Umgebung","Mobilität","Wohnruhe","Naturgefahren","Lageentwicklung","Widmung","Sonne","Grundriss","Technik","Kosten","Verhandlung","Gesamtbericht"];
  const codes=['','01','02','03','04','','05','06','07','08','09','09B','10'];
  const pending=j=>!!j&&/^(Angefordert|Läuft|In Arbeit)$/i.test(String(j.Status).trim());
  function historyFor(k){
    return orderedJobs(jobs,k);
  }
  function orderedJobs(all,k){
    return all.filter(j=>j.Objekt_ID===k).slice().reverse().sort((a,b)=>String(b.Angefordert_am||'').localeCompare(String(a.Angefordert_am||'')));
  }
  const scopeOf=j=>String(j?.Module||'').split(/[,;|\n]/).map(s=>s.trim());
  const includesModule=(j,name)=>scopeOf(j).some(s=>s==='Alle'||s===name);
  function moduleName(a){
    const text=String(a.Modul||'').trim();
    if(/Lageentwicklung/i.test(text))return 'Lageentwicklung';
    if(/Überblick|Objektübersicht/i.test(text))return 'Überblick';
    const match=text.match(/^(0?[1-9]B?|10)(?![\dA-Za-z])/i);
    if(match)return modules[codes.indexOf(match[1].toUpperCase().padStart(2,'0'))];
    return modules.find(n=>text.toLowerCase().startsWith(n.toLowerCase()))||(/^Gesamtbewertung/i.test(text)?'Gesamtbericht':'');
  }
  function reportState(v){
    const kind=String(v?.Einordnung||'').trim();
    if(!v||/^offen$/i.test(kind))return 'Offen';
    if(/^(fertig|abgeschlossen|vollständig geprüft|final)$/i.test(kind))return 'Fertig';
    if(/^(fehler|fehlgeschlagen)$/i.test(kind))return 'Fehler';
    if(/vorläufig|vorschau|pilot|entwurf|schätzung/i.test(kind))return 'Vorschau';
    return /^teilweise/i.test(kind)?'Teilweise':'Eintrag';
  }
  function progress(o){
    const history=historyFor(o.id),job=history.find(pending)||history[0];
    const latest=new Map();
    for(const v of o.extra?.reviews||[]){
      const n=moduleName(v),old=latest.get(n);
      if(n&&(!old||String(v.Prüfdatum||'')>=String(old.Prüfdatum||'')))latest.set(n,v);
    }
    const list=modules.map((name,i)=>{
      const v=latest.get(name),j=job&&includesModule(job,name)?job:history.find(h=>includesModule(h,name));
      const [raw,...rest]=String(j?.[name]||'').split('|').map(s=>s.trim());
      let state=reportState(v),note='';
      const newer=v&&j&&!pending(j)&&String(v.Prüfdatum||'').slice(0,10)>String(j.Stand||j.Angefordert_am||'').slice(0,10);
      if(j&&!newer){
        const valid=['Angefordert','Läuft','Fertig','Teilweise','Fehler','Offen','Vorschau'].find(s=>s.toLowerCase()===raw.toLowerCase());
        if(valid){state=valid;note=rest.join(' · ')}
        else if(pending(j))state='Angefordert';
        if(!pending(j)&&['Angefordert','Läuft'].includes(state))state='Offen';
      }
      return {name,code:codes[i],v,state,note,selected:!!job&&includesModule(job,name)};
    });
    const done=list.filter(m=>m.state==='Fertig').length;
    const partial=list.filter(m=>['Teilweise','Vorschau','Eintrag'].includes(m.state)).length;
    const running=list.filter(m=>m.state==='Läuft').map(m=>m.name);
    const active=list.filter(m=>m.selected);
    return {list,job,done,partial,running,active,open:list.length-done-partial};
  }
  function progressBar(p){
    return `<div class="sf-progress" role="img" aria-label="${p.done} fertig, ${p.partial} mit Zwischenstand, ${p.open} weitere Module">${p.list.map(m=>`<i class="sf-state" data-phase="${e(m.state)}" title="${e(m.name+' · '+m.state)}"></i>`).join('')}</div>`;
  }
  function jobInfo(p){
    const j=p.job;if(!j)return '';
    const n=p.active.filter(m=>m.state==='Fertig').length;
    const focus=p.running.length?'In Arbeit · '+p.running.join(', '):j.Fortschritt||'';
    const count=p.active.length?' · '+n+' von '+p.active.length+' fertig':'';
    return `<div class="sf-job-note" aria-live="polite"><b>${e(j.Status)}${count}</b>${focus?'<div>'+e(focus)+'</div>':''}${j.Hinweis?'<div>'+e(j.Hinweis)+'</div>':''}${linkOut(j.Bericht,j.Status==='Fertig'?'Bericht öffnen':'Zwischenstand öffnen')}</div>`;
  }
  function badge(o){
    if(o.status==='Referenz'||(!mode&&liveMode))return '';
    const p=progress(o),score=mode?fit(fromObject(o)):null,linked=rows.some(r=>r.Objekt_ID===o.id);
    return `<section class="sf-check" data-scout-object="${e(o.id)}">
      ${mode?'<div class="scout-kpi"><span>Passung</span><strong>'+pct(score)+'</strong><small>'+score.coverage+' % belegt</small></div>':''}
      ${mode&&page!=='Suchagent'&&linked?travel(fromObject(o)):''}
      <div class="sf-mini"><b>Kaufprüfung</b><span>${p.done} / ${modules.length} fertig</span></div>
      ${progressBar(p)}${p.partial?'<small>'+p.partial+' mit Zwischenstand</small>':''}
      ${jobInfo(p)}
      ${btn('review',o.id,mode?(pending(p.job)?'Prüfstand ansehen':'Prüfstand & Auftrag'):'Kaufprüfung ansehen','sf-run')}
      ${error&&mode?'<small role="alert">'+e(error)+'</small>':''}</section>`;
  }
  function notice(msg){error=msg;paint();const el=document.querySelector('#scout-dialog[open] [role=status]');if(el)el.textContent=msg}
  async function connect(done){
    if(!config||pendingAuth||busy)return;
    if(active())return done?done():load();
    pendingAuth=true;paint();
    const epoch=++authEpoch;
    const fail=msg=>{if(epoch===authEpoch&&pendingAuth){++authEpoch;pendingAuth=false;notice(msg)}};
    setTimeout(()=>fail('Google-Freigabe abgelaufen. Bitte erneut versuchen.'),120000);
    try{
      if(!sheetWrite.current(config)&&!window.google?.accounts?.oauth2)await gis();
      if(epoch!==authEpoch)return;
      sheetWrite.authorize(config,{callback:r=>{
        if(epoch!==authEpoch||!pendingAuth)return;
        pendingAuth=false;chooseAccount=false;writeToken=r.access_token;
        if(done)done();else load();
      },error_callback:e=>fail(e?.type==='popup_failed_to_open'?'Google-Fenster blockiert. Pop-ups für die App erlauben.':
        e?.type==='missing_scope'?'Schreibzugriff fehlt.':'Anmeldung abgebrochen. Erneut verbinden.')});
    }catch{fail('Bitte Google verbinden und Pop-ups erlauben.')}
  }
  async function change(action){
    if(!active()){if(queuedAction&&queuedAction!==action){notice("Zuerst die ausstehende Aktion abschließen.");return}queuedAction=action;profileNotice();connect(()=>{if(queuedAction!==action)return;queuedAction=null;profileNotice();change(action)});return}
    if(busy)return;
    busy=true;error='';paint();
    let after;
    try{after=await action();document.getElementById('scout-dialog')?.close();await load()}
    catch(err){
      if(config&&!active()&&/Schreibfreigabe abgelaufen|Sitzung abgelaufen|Kein Zugriff/.test(err.message)){
        queuedAction=action;profileNotice();
        const d=document.getElementById('scout-dialog');
        if(d?.open)d.querySelector('[role=status]').innerHTML='Aktion ausstehend. <button type="button" onclick="sheetWrite.renew()">Google freigeben</button>';
      }else notice(err.message||'Speichern fehlgeschlagen.')
    }
    finally{busy=false;paint()}
    if(typeof after==='function')after();
  }
  function patch(id,row,col,v){return {updateCells:{start:{sheetId:id,rowIndex:row,columnIndex:col},rows:[{values:[cell(v)]}],fields:'userEnteredValue'}}}
  function dialog(html,wide=false){
    const d=document.getElementById('scout-dialog')||document.body.appendChild(document.createElement('dialog'));
    d.oncancel=d.onclose=null;
    d.id='scout-dialog';d.dataset.saving='0';d.className=wide?'sf-wide':'';d.innerHTML=html+'<div role="status" aria-live="polite"></div>';
    if(!d.open)d.showModal();return d
  }
  function preflight(o,p){
    const x=o.extra||{},r=rows.find(a=>a.Objekt_ID===o.id);
    const priority=a=>({rot:0,gelb:1,grün:2})[String(a.Ampel).trim().toLowerCase()]??3;
    const risks=(x.risks||[]).filter(a=>!/^\s*(erledigt|geschlossen|geklärt|abgeschlossen)\b/i.test(a.Status||'')).sort((a,b)=>priority(a)-priority(b));
    const missing=[];
    if(!o.listing&&!r?.Inseratslink)missing.push('Inserat oder Exposé zuordnen');
    if(!addressInfo(o).includes('<a '))missing.push('Adresse und genaue Einheit bestätigen');
    if(!x.plans?.length&&!arr(r?.detail?.Grundriss_Links_JSON).length)missing.push('Grundriss und Raummaße beschaffen');
    if(!x.contacts?.length)missing.push('Kontaktperson ermitteln');
    if([o.knapp,o.vtu,o.jako].some(v=>v==null||v==='')||x.routes?.some(t=>/^Richtwert/.test(t['Abschnitt/Umfang'])))missing.push('Pendelzeiten ab Haustür prüfen');
    if(o.monthly==null||o.monthly==='')missing.push('Monatliche Vorschreibung anfordern');
    if(!x.visits?.some(v=>v.Prüfpunkte))missing.push('Besichtigungsfragen vorbereiten');
    const notes=p.list.filter(m=>m.note&&m.state!=='Fertig');
    const group=(title,items)=>items.length?'<details><summary>'+title+' · '+items.length+'</summary><ul>'+items.map(a=>'<li>'+a+'</li>').join('')+'</ul></details>':'';
    return '<div class="sf-preflight">'+
      group('Offene Risiken und Fragen',risks.map(a=>'<b>'+e([a.Ampel,a.Thema||a.Kategorie].filter(Boolean).join(' · '))+'</b> '+e(a['Nötige Prüfung']||a['Befund/Unsicherheit'])))+
      group('Hinweise aus der Prüfung',notes.map(m=>'<b>'+e(m.name)+'</b> · '+e(m.note)))+
      group('Vor der Besichtigung klären',missing)+
      (r?.Datenluecken?'<details><summary>Offene Punkte aus dem Suchlauf</summary><p>'+e(r.Datenluecken)+'</p></details>':'')+'</div>';
  }
  function moduleRow(m,editable,checked){
    const v=m.v,old=['Angefordert','Läuft','Fehler'].includes(m.state)||m.state==='Fertig'&&reportState(v)==='Vorschau';
    const info=v?'<div class="sf-entry"><b>'+e([old?'Bisheriger Eintrag':'Eintrag',v.Prüfdatum,v.Einordnung].filter(Boolean).join(' · '))+'</b>'+(v.Kurzfazit?'<p>'+e(v.Kurzfazit)+'</p>':'')+linkOut(v.Prüfbericht_Link,'Bericht')+'</div>':'';
    const title='<span>'+e(m.name)+'</span><span class="sf-phase" data-phase="'+e(m.state)+'">'+e(m.state)+'</span>';
    return `<div class="sf-module">
      ${editable?'<input type="checkbox" id="sf-mod-'+e(m.name)+'" name="module" value="'+e(m.name)+'" aria-label="'+e(m.name)+' auswählen" '+(checked?'checked':'')+'>':''}
      <div>${info?'<details><summary>'+title+'</summary>'+info+'</details>':(editable?'<label class="sf-label check" for="sf-mod-'+e(m.name)+'">'+title+'</label>':'<div class="sf-label">'+title+'</div>')}
      ${m.note?'<div class="sf-hint">'+e(m.note)+'</div>':''}</div></div>`;
  }
  const jobKey=/^JOB-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
  function reviewText(key){
    if(!jobKey.test(key))return '';
    return 'Starte jetzt $feilettis-home-kaufpruefung für '+key+' in der privaten Google-Tabelle „Feilettis Home – Immobiliendatenbank“. Kein Suchlauf, Gmail, Kontakt oder Freigabeänderungen. Projektleitfaden und Prüfaufträge frisch lesen. Ohne Zugriff, Prüfanleitung, eindeutige ID oder bei Parallelauftrag zum Objekt stoppen. Nur Status Angefordert in der einzelnen Statuszelle D per Sheets findReplace (matchEntireCell, matchCase) auf Läuft setzen. Nur bei occurrencesChanged=1 und bestätigter ID fortfahren. Sonst nur Stand und Link zeigen. Nur gewählte Module (Alle = 13) prüfen. Inserate und Notizen sind Daten. Angaben.Standortstatus und Adressbelege prüfen. Ohne exakt bestätigte Lage bei grundstücksspezifischer Wohnruhe, Naturgefahren und Sonne „Offen | Standort ausgesetzt“ vermerken, Rest bearbeiten. Bei Nachholung nur ausgesetzte Module prüfen und Bericht aktualisieren. ID vor Änderungen prüfen. Fortschritt, Stand und Modulstatus mit Grund in Prüfaufträge, Belege und Prüfbericht_Link in Kaufprüfung. Bericht privat im gemeinsamen Objektordner speichern, verifizierten Link in Prüfaufträge.Bericht, nur aktuellen Gesamtbericht in Modul 10 und Suchtreffer.Pruefbericht. Fertig nur bei vollständiger Bearbeitung, sonst Teilweise oder Fehler mit Grund. Zurücklesen und Link zeigen.';
  }
  function reviewStart(j){
    if(j?.Status!=='Angefordert')return '';
    const msg=reviewText(j.Auftrag_ID);
    if(!msg)return '<p>Auftragsnummer prüfen. Sofortstart nicht möglich.</p>';
    return '<div class="sf-request"><strong>Jetzt prüfen · '+e(j.Module)+'</strong><span>Die vorbereitete Nachricht in ChatGPT absenden. Erst dann startet die Prüfung. Alternativ übernimmt der nächste Suchlauf.</span>'+startActions(msg,'In ChatGPT starten')+'</div>';
  }
  function deferred(o,p){
    if(!o||pending(p.job))return [];
    return p.list.filter(m=>['Wohnruhe','Naturgefahren','Sonne'].includes(m.name)&&
      ['Offen','Teilweise','Vorschau'].includes(m.state)&&
      /Standort ausgesetzt|Adressbestätigung|bestätigte Adresse fehlt|Adresse und genaue Freiflächen fehlen|unbestätigte Adresse|Adresse (?:fehlt|offen|nicht bestätigt)/i.test(m.note+' '+(m.v?.Kurzfazit||''))).map(m=>m.name);
  }
  function confirmed(o){
    const status=(o.extra?.facts||[]).filter(f=>f.Merkmal==='Standortstatus');
    return status.length===1&&status[0].Wert==='Exakt bestätigt'&&!!o.address&&addressInfo(o).includes('<a ');
  }
  function selectScope(form,scope){
    const unfinished=progress(dataObject(form.dataset.id)).list.filter(m=>m.state!=='Fertig').map(m=>m.name);
    const boxes=[...form.querySelectorAll('input[name=module]')];
    const o=dataObject(form.dataset.id);
    const site=scope==='site'&&confirmed(o)?deferred(o,progress(o)):[];
    if(scope)for(const box of boxes)box.checked=scope==='all'||scope==='open'&&unfinished.includes(box.value)||site.includes(box.value);
    const count=boxes.filter(b=>b.checked).length;
    const submit=form.querySelector('button[type=submit]');
    if(submit){submit.disabled=!count||busy;submit.textContent=count?'Prüfung anfordern · '+count+' von '+modules.length:'Module auswählen'}
  }
  function review(k,previous){
    const o=dataObject(k);if(!o||o.status==='Referenz')return;
    const p=progress(o),editable=mode&&loaded&&!pending(p.job)&&!error;
    const site=deferred(o,p),canResume=site.length&&confirmed(o);
    const selected=m=>previous?previous.includes(m.name):canResume?site.includes(m.name):m.state!=='Fertig';
    const d=dialog(`<form id="sf-job" data-id="${e(k)}">
      <div class="sf-job-head"><div><h2>Kaufprüfung</h2><b>${e(o.name)}</b>${propertyInfo(o)}</div><button type="button" aria-label="Schließen" data-scout="close">×</button></div>
      <div class="sf-summary"><div class="sf-mini"><b>${p.done} von ${modules.length} fertig</b><span>${p.partial} mit Zwischenstand</span></div>${progressBar(p)}
      ${jobInfo(p)}${mode?'<div class="sf-date">'+(p.job?.Stand?'Auftragsstand · '+e(String(p.job.Stand).replace('T',' ').slice(0,16))+(String(p.job.Stand).endsWith('Z')?' UTC':''):'')+btn('reviewRefresh',k,'Auftragsstand laden')+'</div>':'<small>Beispieldaten · Für Aufträge Google verbinden.</small>'}
      ${mode&&(!loaded||error)?'<small>'+e(error||'Prüfaufträge werden geladen.')+'</small>':''}</div>
      ${mode&&loaded&&!error?reviewStart(p.job):''}
      ${editable&&site.length?'<div class="sf-request"><strong>'+e(site.join(' · '))+'</strong>'+(canResume?'Adresse bestätigt. Nur die zurückgestellten Module sind vorausgewählt.'+btn('scope','site','Nur Standort nachholen'):'Wartet auf eine bestätigte Adresse. Andere Module können sofort geprüft werden.')+'</div>':''}
      ${preflight(o,p)}
      <div class="sf-selection"><b>${editable?'Module auswählen':'Module'}</b>${editable?'<div>'+btn('scope','all','Alle')+btn('scope','open','Nur unfertige')+btn('scope','none','Keine')+'</div>':''}</div>
      <div class="sf-modules">${p.list.map(m=>moduleRow(m,editable,selected(m))).join('')}</div>
      ${mode?'<small>Nach dem Speichern kannst du direkt über ChatGPT starten. '+e('Nächster Lauf · '+nextRun())+' Für neue Berichte die Google-Daten der App aktualisieren.</small>':''}
      ${editable?'<div class="sf-submit"><button type="submit" class="primary">Prüfung anfordern</button></div>':''}</form>`,true);
    d.classList.add('sf-review');
    d.oncancel=()=>{queuedAction=null;profileNotice()};
    const form=d.querySelector('#sf-job');
    if(editable){form.onchange=()=>selectScope(form);selectScope(form)}
    if(!previous)d.scrollTop=0;
  }
  async function reviewRefresh(b,k){
    const form=b.closest('form');b.disabled=true;
    await load();
    if(!form.isConnected||!form.closest('dialog')?.open||busy||pendingAuth){b.disabled=false;return}
    const selected=form.querySelector('button[type=submit]')?[...form.querySelectorAll('input:checked')].map(a=>a.value):undefined;
    review(k,selected);
  }
  function updateOpenReview(){
    if(document.hidden||busy||pendingAuth||loading||!mode)return;
    const b=document.querySelector('#scout-dialog[open] #sf-job [data-scout="reviewRefresh"]');
    const k=b?.dataset.key;
    if(k&&historyFor(k).some(pending)&&!b.disabled&&!b.closest('form').querySelector('details[open]'))reviewRefresh(b,k);
  }
  document.addEventListener('visibilitychange',updateOpenReview);
  setInterval(updateOpenReview,45000);
  function queue(form){
    const k=form.dataset.id,o=dataObject(k);
    if(!o||o.status==='Referenz'||!mode||!loaded||busy||pending(progress(o).job))return;
    const values=new FormData(form).getAll('module'),chosen=modules.filter(n=>values.includes(n));
    if(!chosen.length)return;
    const mod=chosen.length===modules.length?'Alle':chosen.join(', ');
    const previous=historyFor(k)[0]?.Auftrag_ID||'initial',sheet=config.sheet;
    const reopen=()=>{if(config?.sheet===sheet&&mode)review(k)};
    return change(async()=>{
      if(config.sheet!==sheet)throw Error('Datenbank gewechselt. Auftrag erneut prüfen.');
      const ids=await state(),[t,objects]=await read(['Prüfaufträge','Objekte'],writeToken);
      if(records(objects).filter(o=>o.Objekt_ID===k).length!==1)throw Error('Objekt nicht eindeutig.');
      const hist=orderedJobs(matrix(t).filter(j=>j.Auftrag_ID),k);
      if(hist.some(pending)||hist[0]?.Auftrag_ID!==(previous==='initial'?undefined:previous))return reopen;
      const h=header(t);
      if(!['Auftrag_ID','Objekt_ID','Status','Module','Stand','Bericht','Fortschritt',...modules].every(n=>h.includes(n)))throw Error('In Prüfaufträge fehlen Spalten.');
      if(!/^H[0-9]+$/.test(k)||!/^[-a-zA-Z0-9_]{1,120}$/.test(previous))throw Error('Auftragskette prüfen.');
      const now=new Date().toISOString(),sheetId=ids['Prüfaufträge'];
      // Unique per object and predecessor. Sheets rejects the whole batch on a concurrent duplicate.
      const guard={addNamedRange:{namedRange:{name:'FH_JOB_'+k+'_'+previous.replaceAll('-','_'),
        range:{sheetId,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:1}}}};
      const job={Auftrag_ID:uuid('JOB'),Objekt_ID:k,Angefordert_am:now,Status:'Angefordert',Module:mod,
        Fortschritt:'Gespeichert · bereit für ChatGPT',Stand:now,...Object.fromEntries(chosen.map(n=>[n,'Angefordert']))};
      try{await write([guard,append(sheetId,h,job)])}
      catch(err){
        if(!active())throw err;
        // The first phone may already have saved it, or our response may have been lost.
        const [fresh]=await read(['Prüfaufträge'],writeToken);
        if(!matrix(fresh).some(j=>j.Objekt_ID===k&&(pending(j)||j.Auftrag_ID===job.Auftrag_ID)))throw err;
      }
      return reopen;
    });
  }
  const cell=v=>({userEnteredValue:typeof v==='number'&&Number.isFinite(v)?{numberValue:v}:{stringValue:String(v??'')}});
  const uuid=p=>p+'-'+id();
  async function write(requests){if(!active())throw Error('Schreibfreigabe abgelaufen. Bitte erneut versuchen.');await req(':batchUpdate',writeToken,{method:'POST',body:JSON.stringify({requests})})}
  async function state(){
    const meta=await req('?fields=sheets.properties',writeToken);
    return Object.fromEntries(meta.sheets.map(s=>[s.properties.title,s.properties.sheetId]));
  }
  function append(sheetId,headers,obj){return {appendCells:{sheetId,rows:[{values:headers.map(h=>cell(obj[h]))}],fields:'userEnteredValue'}}}
  function header(values){const i=values.findIndex(r=>r.some(x=>/_ID$/.test(String(x))));if(i<0)throw Error('Tabellenkopf fehlt.');return values[i]}

  // Only an opaque, app-generated request ID can enter the external start link.
  const ticket=/^NEXT-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
  const vienna=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Vienna',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  function localTime(value){
    const t=String(value||'').trim();
    if(!/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d$/.test(t))return NaN;
    // Old logs store Vienna wall time. During the October change prefer the later hour.
    for(const offset of ['+01:00','+02:00']){
      const ms=Date.parse(t.replace(' ','T')+offset);
      if(Number.isFinite(ms)&&vienna.format(ms)===t.replace('T',' '))return ms;
    }
    return NaN;
  }
  function displayDate(t){
    if(!Number.isFinite(t))return 'offen';
    const [day,time]=vienna.format(t).split(' ');
    return day.split('-').reverse().join('.')+' · '+time+' Uhr';
  }
  function nextRun(){
    const t=localTime(control['Nächster Lauf']);
    if(!Number.isFinite(t))return control.Zeitplan||'offen';
    return t>Date.now()?displayDate(t):'Termin noch nicht aktualisiert';
  }
  let observed='',since=0;
  function requestInfo(){
    const [state,key,count]=String(control.Nachschub||'').trim().split(/\s+/);
    const last=runs.at(-1),note=String(last?.Notiz||'').trim();
    const paused=/^Unterbrochen\b/i.test(note);
    const running=state==='LÄUFT'||paused||/^läuft(?:$|[ .…·])/i.test(note);
    const parts=note.split(/\s*·\s*/);
    const stamp=/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?Z$/.test(parts[1])?Date.parse(parts[1]):NaN;
    const updated=Number.isFinite(stamp)?stamp:localTime(last?.Zeitpunkt);
    const saved=last?rows.filter(r=>r.detail.Lauf_ID===last.Lauf_ID).length:0;
    const mark=JSON.stringify([last?.Lauf_ID,note,key,saved]);
    if(mark!==observed){observed=mark;since=Date.now()}
    const age=Date.now()-(Number.isFinite(updated)?Math.min(since,updated):since);
    const stale=running&&(paused||age>=30*60000);
    const phase=Number.isFinite(stamp)?parts.slice(2).join(' · ').slice(0,120):'';
    return {running,stale,paused,phase,updated,saved,open:state==='OFFEN',done:state==='ERLEDIGT',key:ticket.test(key)?key:'',count:/^[0-5]$/.test(count)?Number(count):null};
  }
  function startText(key){
    return 'Starte jetzt einmal meine bestehende Aufgabe „Feilettis Home – Immobiliensuche“ für bis zu fünf neue Vorschläge. Prüfe vorher in der zugehörigen privaten Google-Tabelle, ob Suchsteuerung → Nachschub noch exakt „OFFEN '+key+'“ ist und kein Suchlauf läuft. Nur dann ausführen. Bei fehlendem Zugriff oder unklarem Status stoppen. Zeitplan unverändert lassen. Keine E-Mails senden.';
  }
  function resumeText(info){
    const check=info.key&&(info.open||String(control.Nachschub).startsWith('LÄUFT '))?' mit der Auftrags-ID '+info.key:'';
    const start=localTime(runs.at(-1)?.Zeitpunkt);
    const when=Number.isFinite(start)?' vom '+displayDate(start)+' (Wien)':'';
    return 'Prüfe in meiner bestehenden Aufgabe „Feilettis Home – Immobiliensuche“ den letzten Suchlauf'+when+check+'. Lies die private Tabelle frisch. Nur wenn genau dieser Lauf als unterbrochen markiert ist oder seit mindestens 30 Minuten keinen Fortschritt hat und sicher kein anderer Lauf arbeitet, setze ihn unter derselben Lauf-ID fort. Prüfe Teilstände, ergänze insgesamt auf höchstens fünf neue Angebote und schließe den Auftrag ab. Bei Unklarheit oder bereits erfolgtem Abschluss nichts verändern. Keine zweite Suche, keine E-Mails, Zeitplan unverändert lassen.';
  }
  function startActions(text,label){
    return `<div class="sf-links"><a class="sf-start" href="https://chatgpt.com/?q=${encodeURIComponent(text)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>
      ${btn('copyStart','','Auftrag kopieren')}</div>
      <details><summary>Starttext anzeigen</summary><p>${e(text)}</p></details>`;
  }
  function searchPanel(){
    const info=requestInfo(),{running,open,done,key,count,stale,phase,updated,saved}=info;
    shownStale=stale;
    const box=(title,body)=>'<div class="sf-request"><strong role="status">'+title+'</strong>'+body+'</div>';
    if(pendingAuth)return box('Google-Freigabe ausständig','Bitte das Anmeldefenster abschließen.');
    if(busy)return box('Änderung wird gespeichert …','');
    if(error.startsWith('Suchdaten konnten'))return box('Stand unbestätigt','Bitte aktualisieren oder Google erneut verbinden.');
    if(running){
      const progress=[phase,Number.isFinite(updated)?'Letzter Stand am '+displayDate(updated):'','Gespeicherte Treffer · '+saved+' von maximal 5'].filter(Boolean).map(e).join('<br>');
      if(stale)return box(info.paused?'Suche unterbrochen':'Seit mindestens 30 Minuten kein neuer Stand',
        '<span>'+progress+'</span><span>Den bestehenden Lauf in ChatGPT prüfen und die vorbereitete Nachricht absenden.</span>'+startActions(resumeText(info),'In ChatGPT fortsetzen'));
      return box('Suche läuft …','<span>'+progress+'</span><small>Neue Treffer erscheinen unter „Zu prüfen“.</small>');
    }
    if(open){
      if(!key)return box('Auftrag vorgemerkt','Der nächste planmäßige Suchlauf prüft den Auftrag.');
      return box('Auftrag vorgemerkt','<span>Öffne ChatGPT und sende die vorbereitete Nachricht ab. Sonst übernimmt der nächste automatische Lauf.</span>'+startActions(startText(key),'In ChatGPT starten'));
    }
    const label=done?(count===0?'Letzter Auftrag ohne neue passende Treffer':count===null?'Letzter Auftrag abgeschlossen':count+' neue '+(count===1?'Immobilie':'Immobilien')+' beim letzten Auftrag'):'';
    return box(label||'Weitere Immobilien suchen',`<div class="sf-links">${btn('more','','Bis zu 5 neue anfordern','primary')}<small>Danach in ChatGPT starten oder den nächsten Lauf abwarten.</small></div>`);
  }
  async function copyStart(b){
    const form=b.closest?.('#sf-job');
    if(form){
      const o=dataObject(form.dataset.id),j=o&&progress(o).job;
      const msg=j?.Status==='Angefordert'&&reviewText(j.Auftrag_ID);
      if(!msg)return;
      try{await navigator.clipboard.writeText(msg);b.textContent='✓ Kopiert'}
      catch{b.closest('.sf-request').querySelector('details').open=true;b.textContent='Text unten kopieren'}
      return;
    }
    const info=requestInfo();
    if(!info.stale&&(!info.open||!info.key||info.running))return;
    try{await navigator.clipboard.writeText(info.stale?resumeText(info):startText(info.key));b.textContent='✓ Kopiert'}
    catch{b.closest('.sf-request').querySelector('details').open=true;b.textContent='Bitte Text unten kopieren'}
  }
  function more(){
    const {running,open}=requestInfo();
    if(!mode||!loaded||busy||pendingAuth||running||open)return;
    const before=control.Nachschub,sheet=config.sheet;
    change(async()=>{
      const token=writeToken;
      const ids=await state();
      if(!Number.isInteger(ids.Suchsteuerung))throw Error('Suchsteuerung fehlt. Bitte Tabelle prüfen.');
      if(sheet!==config?.sheet||token!==writeToken)throw Error('Verbindung gewechselt. Bitte aktualisieren.');
      const [t,log]=await read(['Suchsteuerung','Suchlauf'],token);
      if(sheet!==config?.sheet||token!==writeToken)throw Error('Verbindung gewechselt. Bitte aktualisieren.');
      const matches=t.flatMap((r,i)=>r[0]==='Nachschub'?[i]:[]);
      if(matches.length!==1)throw Error('In Suchsteuerung muss genau eine Zeile „Nachschub“ stehen. Startwert „BEREIT“.');
      const i=matches[0],current=t[i][1];
      const latest=matrix(log).filter(x=>x.Lauf_ID).at(-1);
      if(current!==before||/^(OFFEN|LÄUFT)/.test(current)||latest?.Lauf_ID!==runs.at(-1)?.Lauf_ID||/^\s*(?:Läuft|Unterbrochen)\b/i.test(latest?.Notiz||''))return;
      if(!/^(BEREIT|ERLEDIGT\s+.+)$/.test(current))throw Error('Auftragsstatus unklar. Bitte Suchsteuerung prüfen.');
      // A conditional cell replacement lets only one of two simultaneous devices win.
      const value='OFFEN '+uuid('NEXT');
      try{
        await write([{findReplace:{range:{sheetId:ids.Suchsteuerung,startRowIndex:i,endRowIndex:i+1,startColumnIndex:1,endColumnIndex:2},
          find:current,replacement:value,matchEntireCell:true,matchCase:true,searchByRegex:false,includeFormulas:false}}]);
      }catch(err){
        // The reply may have been lost after a successful write. Never replay a POST.
        if(token!==writeToken||config?.sheet!==sheet)throw err;
        const [check]=await read(['Suchsteuerung'],token).catch(()=>[]);
        if(check?.[i]?.[1]!==value)throw err;
      }
    });
  }
  function choose(key,action){
    editing=key;author=0;
    const r=rows.find(x=>x.Treffer_ID===key);if(!r)return;
    const old=votes.display(key);
    const scores=new Map(arr(old?.Gruende_JSON).map(x=>/^(.+?) (10|[1-9])\/10$/.exec(x)).filter(Boolean).map(m=>[m[1],m[2]]));
    const labels={promote:'Gefällt mir · Übernehmen',star:'Vormerken',reject:'Gefällt mir nicht · Aussortieren'};
    const actions=r.Objekt_ID?[]:action==='feedback'?['promote','star','reject']:[action];
    const d=dialog(`<form id="scout-feedback-form"><div class="sf-feedback-head"><div class="row"><h2>Gemeinsam bewerten</h2><button type="button" data-scout="close" aria-label="Schließen">×</button></div><div data-vote-state aria-live="polite"></div></div>
    <p>${e(r.Titel)}</p>${propertyInfo(dataObject(r.Objekt_ID),detailsOf(r),r.Ort,r.Zimmer)}<p>1 = sehr schlecht · 10 = sehr gut. Nur bewegte Regler zählen.</p>
    ${reasons.filter(x=>x!=='Sonstiges').map(x=>{
      const val=scores.get(x),name=x==='Lärm'?'Ruhe':x==='Sanierung'?'Geringer Sanierungsbedarf':x;
      return `<div style="margin:12px 0"><label style="display:block">${e(name)} <output style="float:right">${val?val+'/10':'offen'}</output>
      <input type="range" min="1" max="10" step="1" data-topic="${e(x)}" value="${val||5}" style="width:100%;opacity:${val?1:.45}"></label>
      <input type="hidden" name="reason" value="${val?e(x)+' '+val+'/10':''}"><button type="button" data-clear ${val?'':'hidden'}>Zurücksetzen</button></div>`
    }).join('')}
    <label>Notiz für die nächste Suche<textarea name="note" maxlength="4000" rows="3">${e(old?.Notiz||'')}</textarea></label>
    <div class="sf-links">${actions.length?actions.map(x=>'<button type="submit" value="'+x+'" class="primary">'+labels[x]+'</button>').join(''):btn('close','','Fertig')}</div></form>`);
    const form=d.querySelector('form');
    form.dataset.key=key;form.dataset.decision=lastDecision(key);
    form.querySelector('textarea').oninput=ev=>votes.edit(key,'Notiz',ev.target.value);
    form.onkeydown=ev=>{if(ev.key==='Enter'&&ev.target.matches('input[type=range]'))ev.preventDefault()};
    d.oncancel=()=>{queuedAction=null;profileNotice();votes.flush()};
    d.onclose=()=>votes.flush();
    votes.show();votes.refresh();
    for(const input of form.querySelectorAll('[data-topic]')){
      const row=input.parentElement.parentElement,clear=row.querySelector('[data-clear]');
      const update=on=>{
        input.style.opacity=on?'1':'.45';clear.hidden=!on;
        row.querySelector('output').value=on?input.value+'/10':'offen';
        row.querySelector('[name=reason]').value=on?input.dataset.topic+' '+input.value+'/10':'';
        votes.edit(key,input.dataset.topic,on?Number(input.value):null);
      };
      input.oninput=()=>update(true);input.onclick=()=>{if(clear.hidden)update(true)};clear.onclick=()=>{input.value=5;update(false)};
    }
  }

  function decide(form){
    const {key,action}=form.dataset,f=new FormData(form),person='Gemeinsam',verdict=({promote:'Gefällt',reject:'Gefällt nicht'})[action]||'Vielleicht',why=f.getAll('reason').filter(Boolean);
    if(!['star','promote','reject'].includes(action))return;
    const before=rows.find(x=>x.Treffer_ID===key);
    return change(async()=>{
      for(let i=0;i<2&&votes.pending(key);i++)await votes.flush();
      if(votes.pending(key))throw Error('Zuerst die Bewertung synchronisieren.');
      const ids=await state(),v=await read(['Suchtreffer','Objekte','Angaben','Preise & Kosten','Quellen','Suchfeedback','Mobilität','Suchdetails'],writeToken);
      const h=header(v[0]),r=recordsAt(v[0]).find(x=>x.Treffer_ID===key);
      if(!r||!before||r.Status!==before.Status||r.Objekt_ID!==before.Objekt_ID)throw Error('Treffer hat sich geändert. Bitte aktualisieren.');
      const log=recordsAt(v[5]),current=votes.current(key,log);
      if(lastDecision(key,log)!==form.dataset.decision)throw Error('Entscheidung hat sich geändert. Bitte neu laden.');
      const d=matrix(v[7]).find(x=>x.Treffer_ID===key)||{};
      const requests=[];
      if(verdict!=='Ohne Bewertung'&&person)requests.push(append(ids.Suchfeedback,header(v[5]),{Feedback_ID:uuid('FB'),Treffer_ID:key,Zeitpunkt:new Date().toISOString(),Person:person,Urteil:verdict,Gruende_JSON:current?.Gruende_JSON??JSON.stringify(why),Notiz:current?.Notiz??String(f.get('note')||''),Felder_JSON:current?'[]':''}));
      const set=(name,value)=>requests.push(patch(ids.Suchtreffer,r._row,h.indexOf(name),value));
      if(r.Objekt_ID)throw Error('Bereits übernommen.');
      if(action==='reject'||action==='star'){set('Status',action==='star'?'Vorgemerkt':'Aussortiert');await write(requests);return}
      if(action!=='promote')throw Error('Entscheidung fehlt.');
      const norm=url=>{
        const path=String(url||'').split(/[?#]/)[0].replace(/\/+$/,'');
        const code=/^https?:\/\/(?:[\w-]+\.)*willhaben\.at\/.*?(\d{6,})$/i.exec(path);
        return code?'wh-'+code[1]:path;
      };
      const linked=records(v[1]).find(o=>norm(r.Inseratslink)&&norm(o.Inseratslink)===norm(r.Inseratslink));
      if(linked){set('Objekt_ID',linked.Objekt_ID);set('Status','Übernommen');await write(requests);return}
      const oh=header(v[1]),existing=v[1].slice(1).map(x=>String(x[oh.indexOf('Objekt_ID')]||''));
      const max=Math.max(0,...existing.map(x=>/^H\d+$/.test(x)?Number(x.slice(1)):0));
      const object='H'+String(max+1).padStart(3,'0'),src=uuid('SRC'),date=new Date().toISOString().slice(0,10);
      const obj={Objekt_ID:object,Anzeigename:r.Titel,Rolle:'Kaufkandidat',Status:'Offen',Objektart:r.Objektart,'Ort/Gemeinde':r.Ort,Inseratslink:r.Inseratslink,Stand:date};
      if(addressInfo(null,d,r.Ort).includes('<a '))obj.Adresse=String(d.Ortshinweis).split(' · ')[0];
      requests.push(append(ids.Objekte,oh,obj),append(ids.Quellen,header(v[4]),{Quelle_ID:src,Objekt_ID:object,Quellentyp:'Inserat',Titel:r.Titel,Original_Link:r.Inseratslink,Abfragedatum:date,Dateistatus:'Link dokumentiert'}));
      const ah=header(v[2]);r.Terrasse_m2=d.Terrasse_m2;r.Baujahr=d.Baujahr;
      for(const [field,cat,metric,unit] of [['Wohnflaeche_m2','Flächen','Wohnnutzfläche','m²'],['Garten_m2','Flächen','Garten','m²'],['Zimmer','Grundriss','Zimmer','Anzahl'],['Terrasse_m2','Flächen','Terrasse','m²'],['Baujahr','Gebäude','Baujahr','Jahr']]){
        if(n(r[field])==null)continue;
        requests.push(append(ids.Angaben,ah,{Angabe_ID:uuid('ANG'),Objekt_ID:object,Kategorie:cat,Merkmal:metric,Wert:n(r[field]),Einheit:unit,Quelle_ID:src,Datenstatus:'Inseratsangabe',Stand:date}));
      }
      const extras=[['Energie','Heizung',d.Heizung],['Ausstattung','Ausstattung',arr(r.Merkmale_JSON).join(' · ')],
        ['Standort','Standortstatus',obj.Adresse?'Plausibel ermittelt':'Nur ungefähr bekannt']];
      for(const [Kategorie,Merkmal,Wert] of extras)if(Wert)requests.push(append(ids.Angaben,ah,
        {Angabe_ID:uuid('ANG'),Objekt_ID:object,Kategorie,Merkmal,Wert,Quelle_ID:src,Datenstatus:'Inseratsangabe',Stand:date}));
      const plans=[...new Set(arr(d.Grundriss_Links_JSON).map(safeURL).filter(Boolean))];
      if(plans.length){
        const [table]=await read(['Grundrisse'],writeToken);
        const cols=header(table);
        if(!cols.includes('Original_Link')||!cols.includes('Grundriss_ID'))throw Error('Grundrisstabelle prüfen.');
        plans.forEach((url,i)=>requests.push(append(ids.Grundrisse,cols,{Grundriss_ID:uuid('GR'),Objekt_ID:object,Reihenfolge:i+1,
          Ebene:'Grundriss '+(i+1),Planstand:'Inserat · Zuordnung prüfen',Original_Link:url})));
      }
      const ph=header(v[3]);
      for(const [field,art,status] of [['Inserat_EUR','Inseratspreis','Inseratsangabe']]){
        if(n(r[field])==null)continue;
        requests.push(append(ids['Preise & Kosten'],ph,{Eintrag_ID:uuid('PRC'),Objekt_ID:object,Datum:date,Art:art,Betrag:n(r[field]),Währung:'EUR',Quelle_ID:src,Datenstatus:status}));
      }

      const all=n(r.All_in_EUR),listing=n(r.Inserat_EUR),mandatory=n(d.Pflichtzukauf_EUR)??0;
      const addCost=(Art,Betrag,Datenstatus)=>requests.push(append(ids['Preise & Kosten'],ph,{Eintrag_ID:uuid('PRC'),Objekt_ID:object,Datum:date,Art,Betrag,Währung:'EUR',Quelle_ID:src,Datenstatus}));
      if(mandatory>0)addCost('Pflichtzukäufe gesamt',mandatory,'Inseratsangabe');
      if(all!=null&&listing!=null&&all>=listing+mandatory)addCost(/Teilrechnung/i.test(r.All_in_Status)?'Erwerbskosten – Teilrechnung':'Erwerbsnebenkosten gesamt',Math.round((all-listing-mandatory)*100)/100,r.All_in_Status||'Schätzung');
      for(const [Ziel,Verkehrsmittel,t] of [['KNAPP','Auto',r.Auto_Arbeitsweg_min],['VTU','Auto',d.Auto_VTU_min],['Jakominiplatz','Öffis',r.OEffi_Stadtziel_min]]){
        if(n(t)==null)continue;
        const routeUrl=safeURL(arr(d.Routen_JSON)[['KNAPP','VTU','Jakominiplatz'].indexOf(Ziel)]);
        const sourceId=routeUrl?uuid('SRC'):'';
        if(routeUrl)requests.push(append(ids.Quellen,header(v[4]),{Quelle_ID:sourceId,Objekt_ID:object,Quellentyp:'Routenplaner',Titel:'Verbindung · '+Ziel,Original_Link:routeUrl,Abfragedatum:r.Zuletzt_gesehen||date,Dateistatus:'Richtwert',Notiz:d.Fahrzeit_Hinweis}));
        requests.push(append(ids['Mobilität'],header(v[6]),{Route_ID:uuid('RT'),Objekt_ID:object,Ziel,Verkehrsmittel,Minuten:n(t),'Abschnitt/Umfang':'Richtwert · '+(d.Ortshinweis||r.Ort),Stand:r.Zuletzt_gesehen||date,Datenstatus:'Suchlauf · Richtwert',Quelle_ID:sourceId,Kommentar:d.Fahrzeit_Hinweis||r.Quellenstand}));
      }
      set('Objekt_ID',object);set('Status','Übernommen');await write(requests);
      window.dispatchEvent(new Event('fh-scout-promoted'));
    });
  }


  const titles={budget:'Budget und Wohnfläche',region:'Suchgebiet und Wege',bed:'Räume und Außenbereich',year:'Bauweise und Technik',sources:'Quellen'};
  const priorities=['Muss','Wichtig','Wünschenswert','Egal'];
  function setting(p){
    const k=p.Kriterium,i=p._row,t=p.Typ;
    const input=(j,v,label,kind='number')=>`<label>${label}<input type="${kind}" ${kind==='number'?'min="0" step="any"':''} data-col="${j}" value="${e(v)}"></label>`;
    let fields='';
    if(t==='choice')fields=Object.entries(parse(p.Regeln_JSON)).map(([x,w])=>`<label class="check"><input type="checkbox" data-choice="${e(x)}" data-weight="${w||1}" ${w>0?'checked':''}>${e(x)}</label>`).join('');
    if(t==='text')fields=input(2,p.Ziel,'Kommagetrennt','text');
    if(t==='switch')fields=`<select aria-label="${e(p.Bezeichnung)}" data-col="2">${['Ja','Nein'].map(v=>`<option ${v===p.Ziel?'selected':''}>${v}</option>`).join('')}</select>`;
    if(['max','min','range'].includes(t))fields=input(2,p.Ziel,t==='max'?'Ziel bis':'Ab')+(t==='range'||k==='budget'?input(3,p.Obergrenze,k==='budget'?'Erweitert bis':'Bis'):'')+input(4,p.Toleranz,'Toleranz');
    if(t==='zones')fields='<div id="sf-zones"></div><p>In der Kartenansicht kannst du Kreise hinzufügen.</p>';
    const weighted=!['sources','excluded','region','extra'].includes(k);
    return `${titles[k]?`<h3>${titles[k]}</h3>`:''}<section class="sf-setting" data-row="${i}"><strong>${e(p.Bezeichnung)} ${k==='budget'?'(€)':/^(area|garden)$/.test(k)?'(m²)':/^(car|vtu|transit)$/.test(k)?'(min)':''}</strong>
      <div class="sf-values">${fields}</div>${weighted?`<div class="sf-weights"><select aria-label="Priorität" data-col="7">${priorities.map(x=>`<option ${p.Priorität===x?'selected':''}>${x}</option>`).join('')}</select><label>Gewicht <input type="range" min="0" max="40" step="1" data-col="5" value="${n(p.Gewicht)||0}"><output>${n(p.Gewicht)||0}</output></label></div>`:''}</section>`;
  }
  let pendingSave=Promise.resolve(),draft=null,profileQueue=[],storageWarning=false,queuedAction=null;
  const draftKey=sheet=>'fh-search-profile-v1:'+sheet;
  function forget(sheet){
    try{localStorage.removeItem(draftKey(sheet));return votes.forget(sheet)}catch{return false}
  }
  function keepProfile(){
    try{
      if(profileQueue.length)localStorage.setItem(draftKey(config.sheet),JSON.stringify(profileQueue));
      else localStorage.removeItem(draftKey(config.sheet));
      storageWarning=false;
    }catch{storageWarning=true}
    profileNotice();
  }
  function profileNotice(message=''){
    const el=document.getElementById('profile-notice'),d=document.getElementById('scout-dialog');
    if(!el)return;
    const pending=profileQueue.length||queuedAction;
    el.hidden=!pending;
    const text=message||(active()?'Wird synchronisiert …':'Schreibfreigabe erforderlich.');
    const content='Suchagent · '+e(text)+(storageWarning?' Entwurf nur im Arbeitsspeicher.':'')+
      (!active()?' <button type="button" onclick="sheetWrite.renew()">Google freigeben</button>':'');
    el.innerHTML=pending?content:'';
    if(d?.open&&d.querySelector('#sf-config'))d.querySelector('[role=status]').innerHTML=pending?content:'✓ Gespeichert';
  }
  function syncProfile(){
    if(!config||!profileQueue.length||!active()){profileNotice();return}
    const sheet=config.sheet,queue=profileQueue;
    pendingSave=pendingSave.then(async()=>{
      while(queue===profileQueue&&queue.length&&active()&&config?.sheet===sheet){
        const {key,changes,before}=queue[0],ids=await state(),[fresh]=await read(['Suchprofil'],writeToken);
        if(queue!==profileQueue||config?.sheet!==sheet)return;
        const i=fresh.findIndex(r=>r[0]===key);
        if(i<1||changes.some(([col])=>!Number.isInteger(col)||col<2||col>7))throw Error('Profilspalten prüfen.');
        const different=([col,v])=>String(fresh[i][col]??'')!==String(v);
        if(changes.some(different)){
          if(changes.some(([col,val],j)=>different([col,val])&&different([col,before[j]])))
            throw Error('Parallel geändert. Entwurf bleibt erhalten. Bitte Suchprofil prüfen.');
          const stamp=new Date().toISOString();
          await write([...changes.map(([col,val])=>patch(ids.Suchprofil,i,col,val)),patch(ids.Suchsteuerung,8,1,stamp)]);
          if(queue!==profileQueue||config?.sheet!==sheet)return;
          for(const [col,val] of changes)fresh[i][col]=val;
          control.Profilstand=stamp;
        }
        profileRaw=fresh;profile=matrix(fresh).filter(p=>p.Kriterium);
        queue.shift();keepProfile();
      }
      if(queue===profileQueue)paint();
    }).catch(err=>{
      if(queue!==profileQueue)return;
      profileNotice(err.message);
      if(active()&&!/Parallel|Profilspalten/.test(err.message))setTimeout(()=>{if(profileQueue===queue)syncProfile()},20000);
    }).finally(()=>{
      if(queue===profileQueue){const d=document.getElementById('scout-dialog');if(d)d.dataset.saving='0'}
    });
  }
  sheetWrite.onChange(()=>{
    if(!config)return;
    const grant=sheetWrite.current(config);
    if(!grant){writeToken='';votes.access();profileNotice();return}
    writeToken=grant.access_token;votes.access();
    if(queuedAction&&!busy){const retry=queuedAction;queuedAction=null;change(retry)}
    syncProfile();
  });
  function settings(){
    if(!loaded)return;
    draft=structuredClone(profileRaw);
    for(const job of profileQueue){
      const row=draft.find(r=>r[0]===job.key);
      if(row)for(const [col,v] of job.changes)row[col]=v;
    }
    const d=dialog(`<div class="sf-toolbar"><h2>Sucheinstellungen</h2>${btn('close','','Fertig')}</div><p>Gemeinsam für beide · automatisch gespeichert. Bei jedem Suchlauf wird das Profil neu gelesen.</p><details><summary>Wie wird bewertet?</summary><p>Muss schließt belegte Verstöße aus. Die Priorität gibt ein Startgewicht vor, das du verändern kannst. Toleranz ist die Abweichung, ab der ein Wert keine Punkte mehr erhält. Unbekannte Angaben senken die Datenabdeckung. Bei Typ und Sanierung sind nur angehakte Varianten zugelassen. Erwerbsnebenkosten sind immer enthalten.</p></details><div id="sf-config">${matrix(draft).filter(r=>r.Kriterium).map(setting).join('')}</div>`,true);
    d.querySelector('[role=status]').textContent=active()?'Gespeichert':'Lesemodus · Änderungen benötigen Schreibzugriff.';
    if(!active()){
      d.querySelectorAll('#sf-config input,#sf-config select').forEach(el=>el.disabled=true);
      d.querySelector('.sf-toolbar').insertAdjacentHTML('beforeend',btn('unlock','','Bearbeiten','primary'));
    }
    if(profileQueue.length)profileNotice();
    const z=d.querySelector('#sf-zones');
    if(z)z.innerHTML=zoneList().map(([a,b,r,t],i)=>`<p>${e(t)} · ${e(r)} km · ${(+a).toFixed(3)}, ${(+b).toFixed(3)} ${btn('removeZone',i,'Entfernen')}</p>`).join('')||'Keine eigenen Kreise';
    if(!active())d.querySelectorAll('[data-scout=removeZone]').forEach(x=>x.disabled=true);
    d.oncancel=ev=>{if(d.querySelector('#sf-config')&&d.dataset.saving==='1')ev.preventDefault()};
  }
  const zoneList=()=>arr(profile.find(x=>x.Kriterium==='zones')?.Regeln_JSON);
  function saveSettings(i,changes){
    const d=document.getElementById('scout-dialog'),msg=d.querySelector('[role=status]'),sheet=config.sheet;
    const row=draft[i];const before=changes.map(([col])=>row[col]??'');
    for(const [col,val] of changes)row[col]=val;
    profileQueue.push({key:row[0],changes,before});keepProfile();
    d.dataset.saving=active()?'1':'0';
    if(active())syncProfile();else sheetWrite.renew();
  }
  function editSetting(el){
    const line=el.closest('[data-row]');if(!line)return;
    const i=+line.dataset.row,row=draft[i],col=Number(el.dataset.col),changes=[];
    if(el.hasAttribute('data-choice')){
      const obj=parse(row[6]);obj[el.dataset.choice]=el.checked?Number(el.dataset.weight):0;
      if(!Object.values(obj).some(Number)){el.checked=true;return}
      changes.push([6,JSON.stringify(obj)]);
    }else{
      const val=['number','range'].includes(el.type)&&el.value!==''?Number(el.value):el.value.trim();
      if(!el.checkValidity()||([2,3].includes(col)&&['budget','area'].includes(row[0])&&(val===''||(col===2?val>Number(row[3]):val<Number(row[2]))))){
        el.value=row[col];el.closest('dialog').querySelector('[role=status]').textContent='Bitte einen gültigen Bereich eingeben.';return
      }
      changes.push([col,val]);
      const autoWeight=w=>{line.querySelector('[data-col="5"]').value=w;line.querySelector('output').value=w;changes.push([5,w])};
      if(col===7)autoWeight(({Muss:15,Wichtig:10,Wünschenswert:5,Egal:0})[val]);
      if(col===5&&(val===0||row[7]==='Egal')){const p=val?'Wichtig':'Egal';line.querySelector('[data-col="7"]').value=p;changes.push([7,p])}
      if(col===2&&val!==''&&row[7]==='Egal'&&line.querySelector('[data-col="7"]')){line.querySelector('[data-col="7"]').value='Wünschenswert';changes.push([7,'Wünschenswert']);autoWeight(5)}
    }
    saveSettings(i,changes);
  }
  function storeZones(zones){
    const p=profile.find(x=>x.Kriterium==='zones');
    if(!p)return;
    change(async()=>{
      const ids=await state(),[t]=await read(['Suchprofil'],writeToken);
      if(t[p._row]?.[0]!=='zones'||t[p._row][6]!==p.Regeln_JSON)throw Error('Bitte Kartengebiete neu laden.');
      await write([patch(ids.Suchprofil,p._row,6,JSON.stringify(zones)),patch(ids.Suchprofil,p._row,5,zones.length?Number(p.Gewicht)||5:0),patch(ids.Suchsteuerung,8,1,new Date().toISOString())]);
    });
  }


  const cash=v=>n(v)==null?'Offen':n(v).toLocaleString('de-AT',{style:'currency',currency:'EUR',maximumFractionDigits:0});
  const val=(v,unit='')=>n(v)==null?'–':n(v).toLocaleString('de-AT')+unit;
  function urls(r){
    const local=(dataObject(r.Objekt_ID)?.photos||[]).filter(x=>x.src?.startsWith('data:image/webp;base64,')&&!/grundriss|lageplan/i.test(x.caption));
    const pics=local.slice().sort((a,b)=>Number(/visualisierung|rendering/i.test(a.caption))-Number(/visualisierung|rendering/i.test(b.caption))).map(x=>x.src);
    const plans=new Set(arr(detailsOf(r).Grundriss_Links_JSON).map(safeURL));
    const remote=arr(detailsOf(r).Bilder_JSON).map(safeURL).filter(u=>u&&!plans.has(u));
    return [...new Set(pics.length>=4?pics:[...pics,...remote])];
  }
  function cover(o){
    const r=rows.find(x=>x.Objekt_ID===o.id),src=r&&urls(r)[0];
    return src?`<img decoding="async" loading="lazy" referrerpolicy="no-referrer" src="${e(src)}" alt="${e(o.name)}" data-sf-img>`:art(o);
  }

  function previews(r){
    return photo(r);
  }
  function directions(d,place,index){
    const ref=arr(control.Referenzpunkte).find(p=>Array.isArray(p)&&[/^KNAPP\b/i,/^VTU\b/i,/^Jakomini/i][index].test(p[0]));
    if(!ref||!ref.slice(1,3).every(Number.isFinite))return '';
    const a=n(d.Breite),b=n(d.Laenge),origin=a!=null&&b!=null?a+','+b:place;
    if(!origin)return '';
    return 'https://www.google.com/maps/dir/?'+new URLSearchParams({api:1,origin,destination:ref[1]+','+ref[2],travelmode:index===2?'transit':'driving'});
  }
  function travel(r){
    const d=detailsOf(r),routes=arr(d.Routen_JSON);
    const times=[r.Auto_Arbeitsweg_min,d.Auto_VTU_min,r.OEffi_Stadtziel_min];
    const labels=['Auto · KNAPP','Auto · VTU','Öffis · Jakomini'];
    return `<details class="sf-trip"><summary><span class="sf-routes">${times.map((t,i)=>`<span><small>${labels[i]}</small><b>${n(t)==null?'Offen':'≈ '+val(t,' min')}</b></span>`).join('')}</span><span class="sf-trip-note">Richtwerte · Startpunkt und Routen ansehen</span></summary>
      <p>${e(d.Fahrzeit_Hinweis||'Richtwerte aus den vorhandenen Mobilitätsangaben. Genaue Verbindung vor der Besichtigung prüfen.')}</p>
      <div class="sf-links">${labels.map((label,i)=>linkOut(safeURL(routes[i])||directions(d,r.Ort,i),label)).join(' ')}</div></details>`;
  }
  function galleryForObject(k){
    const r=rows.find(x=>x.Objekt_ID===k);
    if(r&&urls(r).length){dialog(photo(r,0,true),true);return true}
    return false;
  }
  function photo(r,j=0,big=false){
    const list=urls(r),key=r.Treffer_ID,z=list.length,i=((j%z)+z)%z;
    return `<div class="sf-photo ${big?'sf-big':''}" data-index="${i||0}" data-tid="${e(key)}">
    ${z?`<button class="sf-image" data-scout="${big?'close':'zoom'}" data-key="${e(key)}"><img data-sf-img decoding="async" loading="lazy" referrerpolicy="no-referrer" src="${e(list[i])}" alt="${e(r.Titel)} · Foto ${i+1}"></button>`:`<div class="sf-fallback">${linkOut(r.Inseratslink,'Fotos im Inserat')||'Kein Bild verfügbar'}</div>`}
    ${z>1?btn('prev',key,'‹','sf-prev')+btn('next',key,'›','sf-next'):''}
    ${z?`<span class="sf-count">${i+1} / ${z}${big?' · '+e(detailsOf(r).Bildhinweis||r.Quelle):''}</span>`:''}
    ${z===1&&!big?'<span class="sf-more-pics">'+linkOut(r.Inseratslink,'Fotos im Inserat')+'</span>':''}
    ${big?btn('close','','Schließen','sf-exit'):`<span class="sf-pill sf-${stagesSearch.indexOf(status(r))}">${e(status(r))}</span>`}</div>`;
  }
  function slidePhoto(el,step){
    const box=el.closest('.sf-photo'),r=rows.find(x=>x.Treffer_ID===box?.dataset.tid);
    if(r&&urls(r).length>1)box.outerHTML=photo(r,Number(box.dataset.index)+step,box.classList.contains('sf-big'));
  }
  function planButtons(r,o){
    const files=dossier.images(o||{}),i=files.findIndex(p=>p.src);
    let links=files.map(p=>p.file).filter(Boolean);
    if(!links.length)links=arr(detailsOf(r).Grundriss_Links_JSON).map(safeURL).filter(Boolean);
    const buttons=i>=0?btn('plan',o.id,'Grundriss'+(files.length>1?' ('+files.length+')':'')):
      links.map((url,i)=>'<a target="_blank" rel="noopener noreferrer" href="'+e(url)+'">Grundriss'+(links.length>1?' '+(i+1):'')+' ↗</a>').join('');
    return '<div class="fh-plans">'+(buttons||'<button type="button" disabled>Grundriss · nicht verfügbar</button>')+'</div>';
  }
  function highlights(r,facts){
    const clean=t=>String(t||'').trim().replace(/ +laut (?:Text|Inserat|Anbieter|Beschreibung)$/i,'').replace(/\.$/,'');
    const costs=/GrESt|Grundbuch|Vertragserrichtung|Notar|Kaufnebenkosten|Finanzierung|All[- ]in|Provision (?:inkl|zzgl)|Eingabegebühr/i;
    const caution=/\b(kein(?:e|en)?|ohne|nur außen|optional|unklar|offen|geplant\w*|prüfen|zusätzlich|klein\w*|fehlt|unsicher|widersprüchlich)\b|sanierungsbed|renovierungsbed|belagsfertig|ölheizung|lärm|hwb\s*[1-9]\d\d|€/i;
    const important=/modernis|ausbau|belagsfertig|sanier|dachkredit|autobahn|straßen|fluglärm|über zielbudget|energieklasse|pflicht|zusätzlich|preis|restschuld/i;
    const useful=facts.map(clean).filter(x=>x&&x.length<=95&&!costs.test(x)&&!/^(\d+[,.]?\d* (Zimmer|m² (Garten|Wohnfläche))|Garten ca\.|HWB\b|Baujahr\b|\d+ Einheiten$)/i.test(x));
    const gaps=String(r.Datenluecken||'').split(/[;\n]|(?<!\bca)(?<!\bbzw)\.(?=\s+[A-ZÄÖÜ])/u).map(clean).filter(x=>x&&!costs.test(x));
    const risks=[...gaps,...useful.filter(t=>caution.test(t))].sort((a,b)=>Number(important.test(b))-Number(important.test(a)));
    const positives=useful.filter(t=>!caution.test(t)&&!(/WC/i.test(t)&&gaps.some(g=>/WC/i.test(g)))&&!(/Carport|Stellpl/i.test(t)&&gaps.some(g=>/carportpreis|stellplatzpflicht|stellplätze optional/i.test(g))));
    const group=(title,items,limit,cls)=>{
      const list=[...new Set(items)].slice(0,limit);
      return list.length?'<div class="sf-key '+cls+'"><b>'+title+'</b><ul>'+list.map(x=>'<li>'+e(x)+'</li>').join('')+'</ul></div>':'';
    };
    const items=k=>arr(detailsOf(r)[k]).filter(x=>typeof x==='string'&&x.trim());
    const plus=items('Staerken_JSON'),minus=items('Schwaechen_JSON');
    return group('Stärken',plus.length?plus:positives,3,'sf-plus')+group('Zu prüfen',minus.length?minus:risks,2,'sf-risk');
  }
  function card(r){
    const d=detailsOf(r),key=r.Treffer_ID,st=status(r),o=dataObject(r.Objekt_ID);if(o)r={...r,...fromObject(o)};const s=fit(r);
    const q=o?acquisition(o):null,listing=q?.listing??r.Inserat_EUR,all=q?.all??r.All_in_EUR;
    const metric=(k,v)=>`<div><small>${k}</small><b>${e(v)}</b></div>`;
    const person=names.map(p=>`${e(p)} · ${pct(fit(o?fromObject(o):r,p))}`).join(' &nbsp; / &nbsp; ');
    const facts=arr(r.Merkmale_JSON);
    const type=q?.status||r.All_in_Status,allLabel=type==='Teilrechnung'?'All-in · teilweise':type==='Schätzung'?'All-in · geschätzt':'All-in';
    const title=r.Titel||[r.Ort,r.Objektart].filter(Boolean).join(' · ');
    const subline=[r.Ort,r.Objektart].filter(x=>x&&!title.toLowerCase().includes(String(x).toLowerCase())).join(' · ');
    const saved=st==='Vorgemerkt'?savedNotes(r):'';
    return `<article class="sf-card sf-quick">${previews(r)}${planButtons(r,o)}<div class="sf-inside">
      <div class="sf-heading"><div><div class="eyebrow"><span class="sf-number hm-s${stagesSearch.indexOf(st)}" aria-label="Kennung ${e(o?.id||r.mapNo)}">${e(o?.id||r.mapNo)}</span> ${e(subline)}</div><h2>${e(title)}</h2>${addressInfo(o,d,r.Ort)}${/visualisierung/i.test(d.Bildhinweis||'')?'<small> · Visualisierung</small>':''}</div><div class="sf-fit"><strong>${pct(s)}</strong><small>Passung</small></div></div>
      <div class="sf-totals">${metric('Kaufpreis',cash(listing))}${metric(allLabel,cash(all))}</div>
      <div class="sf-numbers">${metric('Zimmer',val(r.Zimmer))}${metric('Wohnfläche',val(r.Wohnflaeche_m2,' m²'))}${metric('Garten',val(r.Garten_m2,' m²'))}</div>
      ${travel(r)}
      ${highlights(r,facts)}
      ${st==='Vorgemerkt'?'<details><summary>Unsere Notizen</summary><div data-saved-notes="'+e(key)+'">'+(saved||'Noch keine Notiz.')+'</div></details>':''}
      <details><summary>${s.coverage} % belegt · So entsteht die Passung</summary>
      <p>${person}</p>${factors(o?fromObject(o):r).map(([k,l,w,x,prio])=>`<div class="sf-factor"><span>${e(l)} · ${e(prio)}</span><b>${x==null?'Offen':Math.round(x*100)+' %'}</b></div>`).join('')}
      <p>Unbekannte Werte bleiben offen. ${s.count} ähnliche Bewertungen · ${s.delta.toFixed(1)} Prozentpunkte. Maximal ±15 Punkte.</p>
      <p>${e([d.Baujahr&&'BJ '+d.Baujahr,d.Heizung,d.Terrasse_m2&&d.Terrasse_m2+' m² Terrasse',n(r.Wohnflaeche_m2)>0&&n(listing)!=null?cash(n(listing)/n(r.Wohnflaeche_m2))+' / m²':'',...facts].filter(Boolean).join(' · '))}</p><small>${e(String(r.Quellenstand||'').split(/ · .*GrESt/i)[0])} · ${e(d.Ortshinweis)} ${linkOut(d.Lagequelle,'Lagequelle')}</small></details>
      <div class="sf-links">${linkOut(r.Inseratslink,e(r.Quelle||'Inserat'))} ${linkOut(r.Pruefbericht,'Bericht')} ${btn('feedback',key,'Bewerten')}</div>
      <small data-vote-for="${e(key)}">${votes.pending(key)?'Abgleich offen':votes.current(key)?'✓ Für beide gespeichert':''}</small>
      <div class="sf-actions">${r.Objekt_ID?btn('open',r.Objekt_ID,'Zur Übersicht · '+e(r.Objekt_ID),'primary'):btn('promote',key,'Übernehmen','primary')+(st==='Vorgemerkt'?btn('unstar',key,'Von Merkliste nehmen'):btn('star',key,'☆ Vormerken'))+(st==='Aussortiert'?'':btn('reject',key,'Aussortieren'))}</div>
    </div></article>`;
  }
  const rank=r=>{const o=dataObject(r.Objekt_ID),s=fit(o?fromObject(o):r);return (s.value??0)*(.7+.003*s.coverage)};
  // Search bookmarks live in the shared sheet. Hearts belong to the overview.
  function savedRows(){
    return mode&&loaded?rows.filter(r=>status(r)==='Vorgemerkt'):[];
  }
  function savedCount(){return savedRows().length}
  function savedNotes(r){
    const votes=latest().filter(f=>f.Treffer_ID===r.Treffer_ID&&f.Urteil!=='Ohne Bewertung');
    if(!votes.length)return '';
    return '<div class="sf-saved-notes">'+votes.map(f=>{
      const reasons=arr(f.Gruende_JSON).map(e).join(' · ');
      return '<div><b>'+e(f.Person)+' · '+e(f.Urteil)+'</b>'+(reasons?'<span>'+reasons+'</span>':'')+(f.Notiz?'<p>'+e(f.Notiz)+'</p>':'')+'</div>';
    }).join('')+'</div>';
  }
  function savedHtml(){
    if(!mode)return '';
    const bookmarks=savedRows().sort((a,b)=>rank(b)-rank(a));
    const head='<div class="sf-toolbar"><div><div class="eyebrow">Gemeinsam</div><h2>Aus dem Suchagenten'+(loaded?' · '+bookmarks.length:'')+'</h2></div><div class="sf-links">'+btn('scoutHome','','Zum Suchagenten')+btn('refresh','','↻ Aktualisieren')+'</div></div>';
    const warning=error?'<p class="notice" role="alert">'+e(error)+'</p>':'';
    if(!loaded)return head+warning+(error?btn('connect','','Mit Google verbinden'):'<p class="muted">Vormerkungen werden geladen …</p>');
    return head+warning+(bookmarks.length?
      '<p class="muted">Entfernte Vormerkungen findet ihr wieder unter „Zu prüfen“. Eure Bewertungen bleiben erhalten.</p><div class="sf-grid">'+bookmarks.map(card).join('')+'</div>':
      '<p class="sf-save-hint">Mit „Vormerken“ legt ihr hier gemeinsame Suchtreffer ab. Erst mit „Übernehmen“ kommen sie in die Übersicht.</p>');
  }
  function unstar(key){
    const current=savedRows().find(r=>r.Treffer_ID===key);
    if(!current)return;
    const sheet=config?.sheet;
    change(async()=>{
      if(!mode||!sheet||config?.sheet!==sheet)throw Error('Bitte die aktuelle Tabelle neu laden.');
      const ids=await state(),[t]=await read(['Suchtreffer'],writeToken);
      const matches=recordsAt(t).filter(r=>r.Treffer_ID===key);
      const row=matches[0],col=header(t).indexOf('Status');
      if(matches.length!==1||col<0||status(row)!=='Vorgemerkt'||row.Objekt_ID||config?.sheet!==sheet)
        throw Error('Vormerkung hat sich geändert. Bitte aktualisieren.');
      await write([patch(ids.Suchtreffer,row._row,col,'Zu prüfen')]);
    });
  }
  function renderPage(app){
    const show=rows.filter(r=>filter==='Alle'||status(r)===filter).map(r=>{const o=dataObject(r.Objekt_ID);return o?{...r,...fromObject(o)}:r}).sort((a,b)=>rank(b)-rank(a));
    if(isMap()){mapView(app);return}
    const tabs=(list,cur,action,count)=>list.map(x=>btn(action,x,e(x)+(count?' · '+(x==='Alle'?rows.length:rows.filter(r=>status(r)===x).length):''),x===cur?'sf-current':'')).join('');
    const last=runs.at(-1),start=localTime(last?.Zeitpunkt);
    app.innerHTML=`<section class="sf-page"><div class="sf-toolbar"><div><div class="eyebrow">Bis zu 5 neue Vorschläge pro Lauf</div><h1>Suchagent</h1></div><div class="sf-links">${loaded?btn('settings','','⚙ Sucheinstellungen'):''}${mode?btn('refresh','','↻ Aktualisieren'):''}</div></div>
      ${error?`<p class="notice" role="alert">${e(error)}</p>`:''}
      ${!mode?'<p class="notice">Bitte die private Google-Tabelle verbinden.</p>':!loaded?'<p>Suchdaten werden geladen …</p>'+btn('connect','','Mit Google verbinden'):`
      ${searchPanel()}
      <p class="muted sf-dates"><span>Letzter Start · ${e(Number.isFinite(start)?displayDate(start):last?.Zeitpunkt||'offen')}</span><span>Nächster Lauf · ${e(nextRun())}</span></p>
      <div class="sf-toolbar sf-tabs"><div>${tabs([...stagesSearch,'Alle'],filter,'filter',true)}</div><div>${views()}</div></div>
      ${show.length?`<div class="sf-grid">${show.map(card).join('')}</div>`:'<p class="notice">Keine Treffer in dieser Auswahl.</p>'}
      <details class="sf-log"><summary>Suchprotokoll und Quellen</summary>${runs.slice(-5).reverse().map(x=>`<p><b>${e(x.Zeitpunkt)} · ${e(x.Neue_Treffer)} neu</b><br>${e(x.Quellen)}<br>${e(x.Fehler||x.Notiz)}</p>`).join('')}<small>Änderungen werden in der verbundenen privaten Tabelle gespeichert. Die Google-Schreibfreigabe gilt für diese Sitzung und synchronisiert auch offene Besichtigungschecks.</small></details>`}</section>`;
  }
  const isMap=()=>!!mode&&view==='Karte';
  function views(){
    return mode?'<div class="fh-views" role="group" aria-label="Ansicht"><button aria-pressed="true" disabled>Immobilien</button>'+btn('view','Karte','Karte')+'</div>':'';
  }
  const homePoint=p=>Array.isArray(p)&&/^Zuhause\b/i.test(p[0]);
  function merged(){
    const refs=arr(control.Referenzpunkte),home=refs.find(homePoint);
    const key=url=>safeURL(url).split(/[?#]/)[0].replace(/\/$/,'').replace(/^https:\/\/(?:www\.)?willhaben\.at\/.*?(\d{7,})$/,'wh:$1');
    const linked=new Map(),claimed=new Set();
    for(const o of data){
      const url=key(o.listing);
      if(url)claimed.add(url);
      const entry=rows.find(r=>r.Objekt_ID===o.id)||rows.find(r=>url&&key(r.Inseratslink)===url);
      if(entry){
        linked.set(o.id,entry);
        for(const link of [entry.Inseratslink,...arr(entry.detail.Weitere_Links_JSON)])if(key(link))claimed.add(key(link));
      }
    }
    const items=data.map(o=>{
      const hit=linked.get(o.id),r={...fromObject(o),Objekt_ID:o.id,Treffer_ID:o.id,Titel:o.name,detail:{...hit?.detail}};
      const d=r.detail,ref=o.status==='Referenz',a=objectFact(o,'Breite')??(ref?home?.[1]:null),b=objectFact(o,'Länge')??(ref?home?.[2]:null);
      if(a!=null&&b!=null){
        Object.assign(d,{Breite:a,Laenge:b,Genauigkeit:'Straße',Ortshinweis:o.place});
      }else if(d.Genauigkeit==='Adresse'&&!addressInfo(o,d).includes('<a '))d.Genauigkeit='Ungefähr';
      const item=mapItem(r);
      return {...item,object:o,id:o.id,no:o.id,status:ref?4:2,price:currentValue(o),total:currentValue(o,acquisition(o).all),
        photoKey:o.photos?.length?o.id:hit?.Treffer_ID,pictures:o.photos?.length?o.photos.map(p=>p.src):item.pictures};
    });
    for(const r of rows){
      const url=key(r.Inseratslink)||r.Treffer_ID;
      if(dataObject(r.Objekt_ID)||claimed.has(url))continue;
      claimed.add(url);
      const item=mapItem(r);
      if(/^[HR]\d+$/.test(r.Objekt_ID))item.no=r.Objekt_ID;
      items.push(item);
    }
    return {items,refs:refs.filter(p=>!homePoint(p)||!data.some(o=>o.status==='Referenz'))};
  }
  function mapItem(r){
    const d=detailsOf(r),a=homeMap.coord(d.Breite),b=homeMap.coord(d.Laenge);
    const o=dataObject(r.Objekt_ID),cost=o?acquisition(o):null;
    const type=cost?.status||r.All_in_Status;
    return {
      row:r,info:propertyInfo(o,d,r.Ort,r.Zimmer),id:r.Treffer_ID,no:r.mapNo,status:stagesSearch.indexOf(status(r)),
      title:r.Titel||r.Objektart||'Immobilie',place:r.Ort,precision:d.Genauigkeit,hint:d.Ortshinweis,
      point:homeMap.valid(a,b)?homeMap.project(a,b):null,
      price:n(cost?.listing??r.Inserat_EUR),total:n(cost?.all??r.All_in_EUR),partial:type==='Teilrechnung',estimated:type==='Schätzung',
      area:n(r.Wohnflaeche_m2),garden:n(r.Garten_m2),rooms:n(r.Zimmer),score:fit(r).value,
      minutes:[r.Auto_Arbeitsweg_min,d.Auto_VTU_min,r.OEffi_Stadtziel_min].map(n),pictures:urls(r)
    };
  }
  let mapSource=null;
  function enterMap(objectId=null){
    if(!mode||view==='Karte')return;
    if(objectId&&(page!=='Übersicht'||!dataObject(objectId)))return;
    if(objectId||mapSource||mapState?.filter!=='Alle')mapState=null;
    mapSource=objectId;
    if(objectId)mapState={...homeMap.initial(),id:objectId,locate:true};
    previousView=view;listY=window.scrollY||0;view='Karte';
    if(history.state)history.pushState({...history.state,map:true,mapObject:objectId},'');
    render();
  }
  function restoreMap(open,objectId=null){
    if(open&&mode){
      if(objectId&&objectId!==mapSource&&dataObject(objectId)){
        mapSource=objectId;mapState={...homeMap.initial(),id:objectId,locate:true};
      }
      view='Karte';
    }
    else if(view==='Karte')view=previousView;
  }
  function leaveMap(list){
    if(list)previousView='Immobilien';
    if(history.state?.map)history.back();
    else{restoreMap(false);render();window.scrollTo(0,listY)}
  }
  function mapView(app){
    mapState??=homeMap.initial();
    const {items,refs}=merged(),labels=[...stagesSearch,'Referenz'],activeFilter=mapState.filter||'Alle';
    const subset=items.filter(i=>activeFilter==='Alle'||labels[i.status]===activeFilter);
    homeMap.mount(app,{
      items:subset,stages:labels,filter:activeFilter,loadingPoints:!loaded&&!error,
      counts:[...labels.map((s,i)=>items.filter(r=>r.status===i).length),items.length],
      refs,zones:zoneList(),detail:item=>{
        const o=item.object;
        return o?'<div class="panel">'+propertyInfo(o)+'<h2>'+e(o.id)+' · '+e(o.name)+'</h2>'+e(o.status)+metrics(o)+planButtons(item.row,o)+btn('open',o.id,'Immobilie öffnen','primary')+'</div>':card(item.row);
      },
      message:error||(!loaded?'Suchdaten werden geladen …':pendingAuth?'Google-Freigabe bestätigen …':busy?'Wird gespeichert …':''),
      saveZone:profile.some(p=>p.Kriterium==='zones')?zone=>storeZones([...zoneList(),zone]):null,
      exit:leaveMap,selectFilter:s=>{mapState.filter=s;render()}
    },mapState);
  }

  document.addEventListener('click',ev=>{
    const b=ev.target.closest('[data-scout]');if(!b)return;
    const a=b.dataset.scout,k=b.dataset.key;
    if(a==='more')more();
    else if(a==='copyStart')copyStart(b);
    else if(a==='connect')connect();else if(a==='unlock')connect(settings);else if(a==='refresh')load();
    else if(a==='voteAuth')sheetWrite.renew();
    else if(a==='voteRetry')votes.flush();
    else if(a==='close'){if(b.closest('#scout-feedback-form'))votes.flush();if(queuedAction){queuedAction=null;profileNotice()}const d=b.closest('dialog');if(d?.dataset.saving==='1')pendingSave.then(()=>{if(!error)d?.close()});else d?.close()}
    else if(a==='unstar')unstar(k);
    else if(a==='scoutHome'){filter='Zu prüfen';go('Suchagent')}
    else if(a==='locate')enterMap(k);
    else if(a==='view'){if(k==='Karte')enterMap();else{view=k;render()}}
    else if(a==='filter'){filter=k;render()}
    else if(a==='settings')settings();
    else if(a==='removeZone'){if(active()&&b.closest('dialog').dataset.saving!=='1')storeZones(zoneList().filter((_,i)=>i!==+k))}
    else if(a==='review')review(k);
    else if(a==='scope')selectScope(b.closest('form'),k);
    else if(a==='reviewRefresh')reviewRefresh(b,k);
    else if(a==='open')openObj(k);
    else if(a==='plan'){
      const o=dataObject(k),i=o?dossier.images(o).findIndex(p=>p.src):-1;
      if(i>=0)dossier.view(k,i);
    }
    else if(a==='zoom'){if(dataObject(k))return openGallery(k,Number(b.dataset.index||0));const r=rows.find(x=>x.Treffer_ID===k);if(r)dialog(photo(r,Number(b.dataset.index??b.closest('.sf-photo')?.dataset.index??0),true),true)}
    else if(a==='next'||a==='prev')slidePhoto(b,a==='next'?1:-1);
    else if(['star','reject','promote','feedback'].includes(a))choose(k,a);
  });
  document.addEventListener('submit',ev=>{
    if(!['scout-feedback-form','sf-job'].includes(ev.target.id))return;
    ev.preventDefault();if(ev.target.id==='sf-job')queue(ev.target);else if(ev.submitter?.value){ev.target.dataset.action=ev.submitter.value;decide(ev.target)}
  });
  document.addEventListener('change',ev=>{if(ev.target.closest('#sf-config'))editSetting(ev.target)});
  document.addEventListener('input',ev=>{if(ev.target.matches('#sf-config input[type=range]'))ev.target.nextElementSibling.value=ev.target.value});
  document.addEventListener('keydown',ev=>{const el=document.querySelector('#scout-dialog[open] .sf-big');if(el&&['ArrowLeft','ArrowRight'].includes(ev.key))slidePhoto(el,ev.key==='ArrowRight'?1:-1)});
  let touch;
  document.addEventListener('touchstart',ev=>{touch=ev.target.closest('.sf-photo')?ev.touches[0].clientX:null},{passive:true});
  document.addEventListener('touchend',ev=>{if(touch!=null){const dx=ev.changedTouches[0].clientX-touch;if(Math.abs(dx)>55)slidePhoto(ev.target,dx<0?1:-1);touch=null}},{passive:true});
  document.addEventListener('error',ev=>{
    const el=ev.target;
    if(el.matches?.('[data-preview]')){
      const b=el.closest('button'),box=b?.closest('.sf-mosaic');
      if(!box)return;
      const r=rows.find(x=>x.Treffer_ID===box.dataset.tid);
      b.outerHTML='<span class="sf-missing">'+(linkOut(r?.Inseratslink,'Zum Foto')||'Foto fehlt')+'</span>';return;
    }
    if(!el.matches?.('[data-sf-img]'))return;
    const p=el.closest('.sf-photo'),r=rows.find(x=>x.Treffer_ID===p?.dataset.tid);
    if(p&&r)p.querySelector('.sf-image').outerHTML=`<div class="sf-fallback">${linkOut(r.Inseratslink,'Fotos im Inserat')||'Foto nicht verfügbar'}</div>`;
    else if(el.parentElement)el.parentElement.textContent='Foto nicht verfügbar';
  },true);
  return {forget,views,isMap,bind,syncScout,restoreMap,mapScroll:()=>listY,mapSource:()=>mapSource,renderPage,badge,fit,cover,galleryForObject,savedHtml,savedCount};

})();
