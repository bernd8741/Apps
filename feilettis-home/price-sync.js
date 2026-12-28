// Separate queues for prices and visits. One history per field.
function createSharedSync(checks=false){
  const sheetName=checks?'Besichtigungschecks':'Preisvergleich', title=checks?'Checkliste':'Preisvergleich';
  const columns=checks?['Check_ID','Objekt_ID','Prüfpunkt_ID','Erledigt','Einheit','Zeitpunkt_UTC','Vorgänger_ID']:['Vergleich_ID','Bereich','Feld','Wert','Einheit','Zeitpunkt_UTC','Vorgänger_ID'];
  const reset='Standard', root='Alle', blank='–';
  const storage=s=>(checks?'fh-visit-draft-v1:':'fh-price-draft-v2:')+s;
  const tokenOk=s=>sheetWrite.valid(s,s?.token);
  const empty=()=>({f:{},objects:{}});
  const address=(group,k)=>JSON.stringify([group,k]);
  const unit=(g,k)=>checks?'Ja/Nein':k==='target'||k==='market'?'€/m²':g===root?'%':k.startsWith('opt:')?'Stk.':k==='checked'?'Ja/Nein':['living','terrace','covered','balcony','garden'].includes(k)?'m²':'€';
  const retired=(g,k)=>g!==root&&/^(living|terrace|covered|balcony|garden|works|missing)$/.test(k);
  const allowed=(g,k)=>g===root?/^(open|roof|balcony|first|middle|last|target)$/.test(k):
    /^[HR]\d+$/.test(g)&&(/^(living|terrace|covered|balcony|garden|kitchen|bath|parking|sauna|pv|other|works|missing|market|checked)$/.test(k)||/^opt:.+:\d+(\.\d+)?$/.test(k));
  function valid(g,k,v){
    if(checks)return /^[HR]\d+$/.test(g)&&/^v[0-9a-z]{1,7}$/.test(k)&&typeof v==='boolean';
    if(!allowed(g,k))return false;
    if(v===reset)return true;
    if(k==='checked')return typeof v==='boolean';
    if(!Number.isFinite(v)||v<0)return false;
    if(g===root&&k!=='target')return v<=100&&Number.isInteger(v);
    return !k.startsWith('opt:')||(Number.isInteger(v)&&v<=20);
  }
  let db=null;
  function decode(rows){
    if(!columns.every((h,i)=>rows?.[0]?.[i]===h))throw Error('schema');
    const remote=new Map(),seen=new Set();
    for(const [id,g,k,v,,,base] of rows.slice(1)){
      if(!id||seen.has(id)||retired(g,k))continue;
      if(!valid(g,k,v))throw Error('schema');
      const path=address(g,k);
      seen.add(id);
      // The first valid successor of each revision wins, even for simultaneous appends.
      if((remote.get(path)?.id||blank)===base)remote.set(path,{id,v});
    }
    return remote;
  }
  function flatten(state){
    const map=new Map();
    for(const [g,fields] of [[root,state?.f],...Object.entries(state?.objects||{})]){
      for(const [k,v] of Object.entries(fields||{}))if(!retired(g,k)&&valid(g,k,v))map.set(address(g,k),v);
    }
    return map;
  }
  function view(s){
    const state=empty();
    for(const [path,{v}] of s.remote){
      if(v===reset)continue;
      const [g,k]=JSON.parse(path);
      (g===root?state.f:(state.objects[g]??={}))[k]=v;
    }
    return state;
  }
  function remember(s){
    try{
      if(s.pending.size)localStorage.setItem(storage(s.sheet),JSON.stringify([...s.pending]));
      else localStorage.removeItem(storage(s.sheet));
      s.storageFailed=false;
    }catch{s.storageFailed=true}
  }
  function stop(){
    if(!db)return;
    clearTimeout(db.timer);clearTimeout(db.expiry);db.abort?.abort();db.token='';db=null;
  }
  function bind(config,tables,mode,saveView,read,loadGIS){
    if(!config){stop();paint();return null}
    if(db?.sheet!==config.sheet||db?.client!==config.client){
      stop();
      db={sheet:config.sheet,client:config.client,remote:new Map(),pending:new Map(),state:empty(),seq:0};
      try{
        const items=JSON.parse(localStorage.getItem(storage(db.sheet))||'[]');
        for(const [path,item] of items)if(!retired(...JSON.parse(path))&&valid(...JSON.parse(path),item.v)&&item.id&&item.base)db.pending.set(path,item);
      }catch{db.storageFailed=true}
      if(!checks)try{db.legacy=JSON.parse(localStorage.getItem('fh-valuation-v1:'+db.sheet))}catch{}
    }
    const s=db;
    s.read=read;s.loadGIS=loadGIS;s.tables=tables;s.save=saveView;s.seq++;
    const rows=tables.find(t=>t[0]?.[0]===columns[0]);
    if(!s.busy){
      try{
        s.remote=decode(rows);s.ready=true;s.stale=mode==='snapshot';
        if(mode==='google')reconcile(s,s.remote);
        s.state=view(s);
        s.readError='';
      }catch{s.ready=false;s.stale=true;s.state=view(s)}
      for(const [path,item] of s.pending)put(s.state,path,item.v);
    }
    sharedAccess();return s.state;
  }
  function put(state,path,v){
    const [g,k]=JSON.parse(path),box=g===root?state.f:(state.objects[g]??={});
    if(v===reset)delete box[k];else box[k]=v;
  }
  function editable(){return !db||!!db.ready}
  function pendingHere(s){
    if(!checks)return s.pending.size;
    const id=document.getElementById('visit-list')?.dataset.object;
    return [...s.pending.keys()].some(path=>JSON.parse(path)[0]===id);
  }
  function note(){
    const s=db;
    if(!s)return '';
    if(checks&&s.conflicts?.has(document.getElementById('visit-list')?.dataset.object)&&!pendingHere(s))return 'Ein Punkt wurde inzwischen geändert. Der gemeinsame Stand gilt. Bitte prüfen.';
    if(checks&&!pendingHere(s)&&s.pending.size)return s.ready?'Keine offenen Änderungen für dieses Objekt.':'Gemeinsamen Stand bitte neu laden.';
    if(conflictEntry(s))return 'Gleiches Feld geändert. Dein Entwurf ist noch offen.';
    if(s.auth)return 'Google-Zugriff bestätigen …';
    if(s.manual)return title+' wird geladen …';
    const time=s.refreshed?'Aktualisiert um '+new Date(s.refreshed).toLocaleTimeString('de-AT')+' · ':'';
    if(pendingHere(s)&&!s.busy&&(s.problem||!tokenOk(s)||!s.ready))return (s.storageFailed?'Entwurf nur im Arbeitsspeicher.':'Entwurf auf diesem Gerät.')+' Noch nicht für beide gespeichert. '+(s.readError||time+(s.problem||'Zum Teilen Google freigeben.'));
    if(s.readError&&!s.problem)return s.readError;
    if(!s.ready&&!s.problem&&!s.busy)return 'Gemeinsame Daten fehlen in dieser Ansicht. Bitte neu laden oder Google zum Bearbeiten verbinden.';
    if(s.problem)return s.problem;
    if(s.initializing)return 'Gemeinsamer Stand wird geladen …';
    if(s.pending.size||s.busy)return tokenOk(s)?'Wird für beide gespeichert …':'Noch nicht geteilt. Bearbeitung aktivieren, um den Entwurf abzugleichen.';

    if(s.stale)return 'Letzter gemeinsamer Stand · zum Aktualisieren Google verbinden.';
    if(checks)return time+(tokenOk(s)?'Checkliste für beide synchronisiert.':'Gemeinsamer Stand geladen.');
    return time+(tokenOk(s)?'Änderungen werden für beide gespeichert.':'Eingaben bleiben bis zur Google-Freigabe als Entwurf auf diesem Gerät.');
  }
  function bar(){
    if(!db)return '';
    if(checks)return '<div class="price-sharing"><div data-visit-status role="status"></div><div class="visit-actions"></div></div>';
    return '<div class="price-sharing"><div data-price-status role="status"></div><div class="price-actions"></div></div>';
  }
  const conflictEntry=s=>[...s.pending].find(([,v])=>v.conflict);
  const writable=s=>[...s.pending.values()].some(v=>!v.conflict);
  function resolve(mine){
    const s=db,entry=s&&conflictEntry(s);
    if(!entry||s.busy)return;
    const [path,item]=entry;
    if(mine)s.pending.set(path,{base:s.remote.get(path)?.id||blank,id:crypto.randomUUID(),v:item.v});
    else{s.pending.delete(path);put(s.state,path,s.remote.get(path)?.v??reset)}
    remember(s);s.problem='';redraw();paint();
    if(writable(s)){if(tokenOk(s))schedule(s);else connect()}
  }
  function paint(){
    const s=db,banner=document.getElementById(checks?'check-notice':'price-notice');
    const alert=!!s&&(s.pending.size||s.problem||s.busy||(!checks&&(!s.ready||s.readError||s.stale)));
    if(banner){banner.hidden=!alert;banner.textContent=alert?title+' · '+note()+(s.storageFailed?' Entwurf nur im Arbeitsspeicher.':''):''}
    if(!s)return;
    if(banner&&alert&&!s.busy&&!s.auth){
      const entry=conflictEntry(s),api=checks?'visitSync':'priceSync';
      if(entry){
        const [path,item]=entry,[g,k]=JSON.parse(path);
        const value=v=>v===true?'Ja':v===false?'Nein':String(v??'Standard');
        const key=checks?k:valuation.extras[k]||k;
        banner.innerHTML=esc(title+' · '+g+' · '+key+' wurde gleichzeitig geändert. ')+
          '<button onclick="'+api+'.resolve(false)">Tabelle · '+esc(value(s.remote.get(path)?.v))+'</button> '+
          '<button onclick="'+api+'.resolve(true)">Mein Entwurf · '+esc(value(item.v))+'</button>';
      }else if(s.pending.size&&(!tokenOk(s)||s.problem)){
        banner.innerHTML+=' <button onclick="'+api+'.connect()">'+(tokenOk(s)?'Abgleich wiederholen':'Google freigeben')+'</button>';
      }
    }
    for(const el of document.querySelectorAll(checks?'[data-visit-status]':'[data-price-status]'))el.textContent=note();
    for(const el of document.querySelectorAll(checks?'.visit-actions':'.price-actions')){
      const button=(fn,label)=>'<button type="button" onclick="'+(checks?'visitSync':'priceSync')+'.'+fn+'()">'+label+'</button>';
      const waiting=s.auth||s.busy||s.manual,here=pendingHere(s);
      el.innerHTML=(!waiting&&!tokenOk(s)?button('connect','Google freigeben'):'')+
        (!waiting&&(!s.pending.size||!editable())?button('reload',s.stale||!s.ready||s.readError?'Erneut laden':checks?'Checkliste neu laden':'Vergleichswerte neu laden'):'')+
        (!checks&&s.pending.size&&!waiting&&(!tokenOk(s)||s.problem)?button('discard','Gemeinsamen Stand verwenden'):'')+
        (s.legacy&&flatten(s.legacy).size&&editable()?button('migrate','Frühere lokale Angaben übernehmen'):'')+
        (!tokenOk(s)?'<small>Die Schreibfreigabe gilt für diese Sitzung und synchronisiert offene Kosten, Statusänderungen und Besichtigungschecks.</small>':'');
    }
    if(!checks)for(const el of document.querySelectorAll('[data-val],[data-price-edit]'))el.disabled=!editable()&&(!el.hasAttribute('data-val')||!!el.closest('#val-settings'));
  }
  function redraw(){
    if(checks){visits.refresh();paint();return}
    const expanded=['.calc-steps','.offer-data','.val-edit details'].filter(k=>document.querySelector(k)?.open);
    rememberPosition();render();
    for(const k of expanded){const d=document.querySelector(k);if(d)d.open=true}
    restorePosition();paint();
  }
  function reconcile(s,remote){
    let changed=false;
    for(const [path,item] of s.pending){
      if(remote.get(path)?.v===item.v){s.pending.delete(path);changed=true}
    }
    if(changed)remember(s);
  }
  function update(s,rows,remote){
    s.remote=remote;s.ready=true;s.stale=false;s.readError='';
    const next=view(s);
    for(const [path,item] of s.pending)put(next,path,item.v);
    const before=flatten(s.state),after=flatten(next);
    const changed=before.size!==after.size||[...after].some(([k,v])=>before.get(k)!==v);
    Object.assign(s.state,next);
    const i=s.tables.findIndex(t=>t[0]?.[0]===columns[0]);
    if(i===-1)s.tables.push(rows);else s.tables[i]=rows;
    s.save();
    if(changed)redraw();else paint();
  }
  function change(state){
    const s=db;
    if(!s)return false;
    // Drafts are local until an explicit Google write grant. Keep original revision IDs.
    s.touched=Date.now();
    const next=flatten(state);
    for(const path of new Set([...s.remote.keys(),...s.pending.keys(),...next.keys()])){
      const v=next.get(path)??(checks?false:reset),old=s.pending.get(path),remote=s.remote.get(path);
      if(v===(old?.v??remote?.v??reset))continue;
      if(!s.busy&&!old?.sent&&v===(remote?.v??(checks?false:reset))){s.pending.delete(path);continue}
      if(checks)s.conflicts?.delete(JSON.parse(path)[0]);
      s.pending.set(path,{id:crypto.randomUUID(),base:old?.base||remote?.id||blank,sent:old?.sent,v});
    }
    remember(s);s.problem='';schedule(s);paint();
    if(writable(s)&&!tokenOk(s)&&!s.requested){s.requested=true;connect()}
    return true;
  }
  function schedule(s){
    clearTimeout(s.timer);
    if(writable(s)&&!s.busy&&tokenOk(s))s.timer=setTimeout(()=>flush(s),s.problem?15000:550);
  }
  async function send(s,values){
    const url='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(s.sheet)+'/values/'+encodeURIComponent("'"+sheetName+"'!A:G");
    if(!tokenOk(s)||db!==s)throw Error('401');
    const abort=s.abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),15000);
    try{
      const response=await fetch(url+(values?':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS':'?valueRenderOption=UNFORMATTED_VALUE'),{
        method:values?'POST':'GET',signal:abort.signal,cache:'no-store',credentials:'omit',redirect:'error',
        headers:{Authorization:'Bearer '+s.token,...(values?{'Content-Type':'application/json'}:{})},
        body:values?JSON.stringify({values}):undefined});
      sheetWrite.check(response,s.token);
      if(!response.ok)throw Error(String(response.status));
      return (await response.json()).values;
    }finally{clearTimeout(timeout)}
  }
  async function flush(s){
    if(db!==s||s.busy||!tokenOk(s))return;
    s.busy=true;s.seq++;s.problem='';s.readError='';s.refreshed=0;paint();
    const pairs=[...s.pending].filter(([,v])=>!v.conflict);
    try{
      let rows=await send(s),remote=decode(rows);
      if(db!==s)return;
      const writes=[];
      for(const [path,item] of pairs){
        const prev=remote.get(path);
        // The previous POST may have succeeded before we lost its response.
        // Advance only over this device's own confirmed revision, never a partner's.
        if(item.sent&&prev?.id===item.sent)item.base=prev.id;
        if((prev?.v??reset)===item.v)continue;
        if((prev?.id||blank)!==item.base)continue;
        const [g,k]=JSON.parse(path);
        writes.push([item.id,g,k,item.v,unit(g,k),new Date().toISOString(),item.base]);
      }
      if(writes.length){
        for(const [id,g,k] of writes){
          const current=s.pending.get(address(g,k));
          if(current)current.sent=id;
        }
        remember(s);
        await send(s,writes);
        rows=await send(s);remote=decode(rows);
      }
      if(db!==s)return;
      let unconfirmed=false;
      for(const [path,item] of pairs){
        const current=s.pending.get(path),stored=remote.get(path);
        if((stored?.v??reset)===item.v){
          if(current===item)s.pending.delete(path);
          else if(current){current.base=stored?.id||blank;delete current.sent}
        }else if((stored?.id||blank)!==item.base){
          if(current&&current.v===stored?.v)s.pending.delete(path);
          else if(current)current.conflict=true;
        }else unconfirmed=true;
      }
      remember(s);
      if(unconfirmed)s.problem='Speicherung noch nicht bestätigt. Bitte erneut abgleichen.';
      update(s,rows,remote);
    }catch(error){
      if(db!==s)return;
      if(['401','403'].includes(error.message))s.token='';
      s.problem=error.message==='403'?'Keine Schreibrechte. Bitte ein Konto mit Bearbeitungsrecht wählen.':
        error.message==='401'?'Google-Freigabe abgelaufen. Bitte erneut verbinden.':
        error.message==='schema'?'Spalten im Blatt „'+sheetName+'“ prüfen.':
        'Abgleich unterbrochen. Bitte erneut versuchen.';
      if(s.pending.size)s.problem+=' Entwurf noch nicht bestätigt.';
    }finally{
      s.busy=false;s.initializing=false;
      if(db===s){if(!s.problem?.includes('Spalten'))schedule(s);paint();if(!tokenOk(s)&&sheetWrite.current(s))sharedAccess()}
    }
  }
  function adopt(s,r){
    s.token=r.access_token;clearTimeout(s.expiry);
    s.expiry=setTimeout(()=>{if(s===db){s.token='';paint()}},r.until-Date.now());
  }
  function sharedAccess(){
    const s=db;if(!s)return;
    const r=sheetWrite.current(s);
    if(r&&!s.auth&&!s.manual&&!s.busy&&!tokenOk(s)){
      adopt(s,r);
      if(s.ready&&!s.pending.size)s.problem='';
      if(writable(s)){flush(s);return}
    }
    paint();
  }
  sheetWrite.onChange(sharedAccess);
  async function connect(){
    const s=db;if(!s||s.busy||s.auth||s.manual)return;
    if(tokenOk(s)){flush(s);return}
    if(!sheetWrite.current(s)&&!window.google?.accounts?.oauth2&&s.loadGIS){
      s.auth=true;paint();
      try{await s.loadGIS()}catch{if(db===s){s.auth=false;s.problem='Google-Anmeldung nicht geladen. Internetverbindung prüfen und erneut versuchen.';paint()}return}
      if(db!==s)return;
      s.auth=false;
    }
    const auth=window.google?.accounts?.oauth2;
    const denied=e=>{if(db===s){s.auth=false;s.problem=e?.type==='popup_failed_to_open'?'Google-Fenster blockiert. Pop-ups für die App erlauben und erneut versuchen.':'Keine Schreibfreigabe. Gemeinsame Werte bleiben lesbar.';paint()}};
    if(!auth&&!sheetWrite.current(s)){denied();return}
    s.auth=true;s.problem='';paint();
    try{
      sheetWrite.authorize(s,{error_callback:denied,callback:r=>{
        if(db!==s)return;
        s.auth=false;s.initializing=true;adopt(s,r);
        flush(s);
      }});
    }catch{denied()}
  }
  function discard(){
    if(checks||!db||db.busy||!confirm('Nicht bestätigte Änderungen auf diesem Gerät verwerfen?'))return;
    db.pending.clear();remember(db);db.problem='';Object.assign(db.state,view(db));redraw();poll();
  }
  function migrate(){
    const s=db;
    if(!s||!editable()||s.busy||s.pending.size)return;
    const entries=[...flatten(s.legacy)].filter(([path])=>{
      const [g]=JSON.parse(path),prev=s.remote.get(path);
      return (g===root||data.some(o=>o.id===g))&&(!prev||prev.id.startsWith('Start-'));
    });
    if(!entries.length){alert('Alle entsprechenden Felder wurden bereits gemeinsam bearbeitet.');return}
    if(!confirm('Frühere Eingaben aus diesem Browser für beide übernehmen? Bereits gemeinsam bearbeitete Felder bleiben erhalten.'))return;
    for(const [path,v] of entries)put(s.state,path,v);
    change(s.state);
    if(!s.storageFailed){try{localStorage.removeItem('fh-valuation-v1:'+s.sheet);s.legacy=null}catch{}}
    redraw();
  }
  async function reload(){
    const s=db;if(!s||s.manual||s.busy||s.auth)return;
    // A read must never trigger consent or publish outstanding edits.
    const seq=++s.seq;
    s.manual=true;s.readError='';paint();
    try{
      const rows=tokenOk(s)?await send(s):await s.read();
      if(db!==s||seq!==s.seq)return;
      const remote=decode(rows);
      {reconcile(s,remote);s.conflicts?.delete(document.getElementById('visit-list')?.dataset.object)}
      if(!s.pending.size)s.problem='';
      s.refreshed=Date.now();
      update(s,rows,remote);
    }catch(e){
      if(db!==s||seq!==s.seq)return;
      if(['401','403'].includes(e.message))s.token='';
      s.stale=true;if(!s.pending.size)s.problem='';
      s.readError=['401','0','403'].includes(e.message)?'Google-Sitzung abgelaufen oder kein Zugriff. Bitte „Google freigeben“ oder oben „Google verbinden“ wählen.':
        ['400','schema'].includes(e.message)?'Blatt „'+sheetName+'“ oder Spalten A bis G prüfen. Die letzte Ansicht bleibt erhalten.':
        title+' konnte nicht geladen werden. Verbindung prüfen und erneut versuchen.';
    }finally{if(db===s){s.manual=false;sharedAccess();schedule(s)}}
  }
  async function poll(){
    if(checks&&!document.getElementById('visit-list'))return;
    const s=db;
    if(!s||s.busy||s.manual||s.polling||s.auth||s.pending.size||document.hidden||document.querySelector('dialog[open]'))return;
    const seq=s.seq;
    s.polling=true;
    try{
      const rows=tokenOk(s)?await send(s):await s.read();
      if(db!==s||seq!==s.seq||s.pending.size||s.busy)return;
      const remote=decode(rows);
      const focus=document.activeElement;
      if((!checks&&focus?.matches('input,textarea,select')&&(!focus.matches('[data-val]')||Date.now()-(s.touched||0)<3000))||document.querySelector('dialog[open]'))return;
      const old=s.tables.find(t=>t[0]?.[0]===columns[0]);
      if(!s.ready||s.readError||old?.length!==rows.length||JSON.stringify([...remote])!==JSON.stringify([...s.remote]))update(s,rows,remote);
      else{s.stale=false;paint()}
    }catch(e){if(db===s&&seq===s.seq){s.stale=true;if(e.message==='401')s.token='';paint()}}
    finally{s.polling=false}
  }
  setInterval(poll,30000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});
  window.addEventListener('online',()=>{if(db&&writable(db)&&tokenOk(db))flush(db);else poll()});
  window.addEventListener('pagehide',()=>{if(db&&writable(db)&&tokenOk(db))flush(db)});
  function forget(sheet){
    try{localStorage.removeItem(storage(sheet));stop();return true}catch{return false}
  }
  return {resolve,bind,paint,bar,change,connect,discard,migrate,poll,reload,forget,editable};
}
const priceSync=createSharedSync(),visitSync=createSharedSync(true);
