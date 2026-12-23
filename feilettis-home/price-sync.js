// Shared numeric assumptions. Per-field history avoids replacing another device's other edits.
const priceSync=(()=>{
  const columns=['Vergleich_ID','Bereich','Feld','Wert','Einheit','Zeitpunkt_UTC','Vorgänger_ID'];
  const scope='https://www.googleapis.com/auth/spreadsheets';
  const reset='Standard', root='Alle', blank='–';
  const storage=s=>'fh-price-draft-v2:'+s;
  const tokenOk=s=>!!s?.token&&s.until>Date.now();
  const empty=()=>({f:{},objects:{}});
  const address=(group,k)=>JSON.stringify([group,k]);
  const unit=(g,k)=>k==='target'||k==='market'?'€/m²':g===root?'%':k.startsWith('opt:')?'Stk.':k==='checked'?'Ja/Nein':['living','terrace','covered','balcony','garden'].includes(k)?'m²':'€';
  const retired=k=>/^(living|terrace|covered|balcony|garden|works|missing)$/.test(k);
  const allowed=(g,k)=>g===root?/^(open|roof|balcony|first|middle|last|target)$/.test(k):
    /^[HR]\d+$/.test(g)&&(/^(living|terrace|covered|balcony|garden|kitchen|bath|parking|sauna|pv|other|works|missing|market|checked)$/.test(k)||/^opt:.+:\d+(\.\d+)?$/.test(k));
  function valid(g,k,v){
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
      if(!id||seen.has(id)||retired(k))continue;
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
      for(const [k,v] of Object.entries(fields||{}))if(!retired(k)&&valid(g,k,v))map.set(address(g,k),v);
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
  function bind(config,tables,mode,saveView,read){
    if(!config){stop();paint();return null}
    if(db?.sheet!==config.sheet||db?.client!==config.client){
      stop();
      db={sheet:config.sheet,client:config.client,remote:new Map(),pending:new Map(),state:empty(),seq:0};
      try{
        const items=JSON.parse(localStorage.getItem(storage(db.sheet))||'[]');
        for(const [path,item] of items)if(!retired(JSON.parse(path)[1])&&valid(...JSON.parse(path),item.v)&&item.id&&item.base)db.pending.set(path,item);
      }catch{db.storageFailed=true}
      try{db.legacy=JSON.parse(localStorage.getItem('fh-valuation-v1:'+db.sheet))}catch{}
    }
    const s=db;
    s.read=read;s.tables=tables;s.save=saveView;s.seq++;
    const rows=tables.find(t=>t[0]?.[0]===columns[0]);
    if(!s.busy){
      try{
        s.remote=decode(rows);s.ready=true;s.stale=mode==='snapshot';
        s.state=view(s);
        if(tokenOk(s)&&!s.problem)for(const [path,item] of s.pending)put(s.state,path,item.v);
      }catch{s.ready=false;s.stale=true;s.state=empty()}
    }
    paint();return s.state;
  }
  function put(state,path,v){
    const [g,k]=JSON.parse(path),box=g===root?state.f:(state.objects[g]??={});
    if(v===reset)delete box[k];else box[k]=v;
  }
  function editable(){return !db||!!(db.ready&&tokenOk(db)&&!db.problem&&!db.initializing)}
  function note(){
    const s=db;
    if(!s)return '';
    if(!s.ready)return 'Gemeinsamer Preisvergleich fehlt oder ist unlesbar. Anzeige mit Ausgangswerten.';
    if(s.problem)return s.problem;
    if(s.initializing)return 'Gemeinsamer Stand wird geladen …';
    if(s.pending.size||s.busy)return tokenOk(s)?'Wird für beide gespeichert …':'Noch nicht geteilt. Bearbeitung aktivieren, um den Entwurf abzugleichen.';
    if(s.auth)return 'Auf Google-Freigabe warten …';
    if(s.stale)return 'Letzter gemeinsamer Stand · zum Aktualisieren Google verbinden.';
    return tokenOk(s)?'Gemeinsamer Stand · Änderungen werden automatisch gespeichert.':'Gemeinsamer Stand aus Google Sheets · nur lesen';
  }
  function bar(){
    if(!db)return '';
    return '<div class="price-sharing"><div data-price-status role="status"></div><div class="price-actions"></div></div>';
  }
  function paint(){
    const s=db,banner=document.getElementById('price-notice');
    const alert=!!s&&(!s.ready||s.pending.size||s.problem||s.stale||s.busy);
    if(banner){banner.hidden=!alert;banner.textContent=alert?'Preisvergleich · '+note()+(s.storageFailed?' Entwurf nur im Arbeitsspeicher.':''):''}
    if(!s)return;
    for(const el of document.querySelectorAll('[data-price-status]'))el.textContent=note();
    for(const el of document.querySelectorAll('.price-actions')){
      const button=(fn,label)=>'<button type="button" onclick="priceSync.'+fn+'()">'+label+'</button>';
      el.innerHTML=(!s.ready?button('poll','Erneut laden'):!editable()&&!s.auth&&!s.busy?
        button('connect',tokenOk(s)?'Erneut abgleichen':'Gemeinsam bearbeiten'):'')+
        (s.pending.size&&!s.busy&&(!tokenOk(s)||s.problem)?button('discard','Gemeinsamen Stand verwenden'):'')+
        (s.legacy&&flatten(s.legacy).size&&editable()?button('migrate','Frühere lokale Angaben übernehmen'):'')+
        (s.ready&&!tokenOk(s)?'<small>Google fragt zur Bearbeitung nach Tabellenzugriff. Hier schreibt die App nur ins Blatt „Preisvergleich“.</small>':'');
    }
    for(const el of document.querySelectorAll('[data-val],[data-price-edit]'))el.disabled=!editable();
  }
  function redraw(){
    const edit=document.querySelector('.val-edit')?.open;
    const steps=document.querySelector('#val-result details')?.open;
    rememberPosition();render();
    const d=document.querySelector('.val-edit');if(d)d.open=!!edit;
    const r=document.querySelector('#val-result details');if(r&&steps!=null)r.open=steps;
    restorePosition();paint();
  }
  function update(s,rows,remote){
    s.remote=remote;s.ready=true;s.stale=false;
    const next=view(s);
    for(const [path,item] of s.pending)if(!s.problem&&tokenOk(s))put(next,path,item.v);
    const changed=JSON.stringify(next)!==JSON.stringify(s.state);
    Object.assign(s.state,next);
    const i=s.tables.findIndex(t=>t[0]?.[0]===columns[0]);
    if(i===-1)s.tables.push(rows);else s.tables[i]=rows;
    s.save();
    if(changed)redraw();else paint();
  }
  function change(state){
    const s=db;
    if(!s)return false;
    if(!editable()){Object.assign(state,view(s));paint();return true}
    s.touched=Date.now();
    const next=flatten(state);
    for(const path of new Set([...s.remote.keys(),...s.pending.keys(),...next.keys()])){
      const v=next.get(path)??reset,old=s.pending.get(path),remote=s.remote.get(path);
      if(v===(old?.v??remote?.v??reset))continue;
      if(!s.busy&&v===(remote?.v??reset)){s.pending.delete(path);continue}
      s.pending.set(path,{id:crypto.randomUUID(),base:old?.base||remote?.id||blank,v});
    }
    remember(s);schedule(s);paint();return true;
  }
  function schedule(s){
    clearTimeout(s.timer);
    if(s.pending.size&&!s.busy&&editable())s.timer=setTimeout(()=>flush(s),550);
  }
  async function send(s,values){
    const url='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(s.sheet)+'/values/'+encodeURIComponent("'Preisvergleich'!A:G");
    if(!tokenOk(s)||db!==s)throw Error('401');
    const abort=s.abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),15000);
    try{
      const response=await fetch(url+(values?':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS':'?valueRenderOption=UNFORMATTED_VALUE'),{
        method:values?'POST':'GET',signal:abort.signal,cache:'no-store',credentials:'omit',redirect:'error',
        headers:{Authorization:'Bearer '+s.token,...(values?{'Content-Type':'application/json'}:{})},
        body:values?JSON.stringify({values}):undefined});
      if(!response.ok)throw Error(String(response.status));
      return (await response.json()).values;
    }finally{clearTimeout(timeout)}
  }
  async function flush(s){
    if(db!==s||s.busy||!tokenOk(s))return;
    s.busy=true;s.seq++;s.problem='';paint();
    const pairs=[...s.pending];
    try{
      let rows=await send(s),remote=decode(rows);
      if(db!==s)return;
      const writes=[];
      for(const [path,item] of pairs){
        const prev=remote.get(path);
        if((prev?.v??reset)===item.v)continue;
        if((prev?.id||blank)!==item.base)continue;
        const [g,k]=JSON.parse(path);
        writes.push([item.id,g,k,item.v,unit(g,k),new Date().toISOString(),item.base]);
      }
      if(writes.length){
        await send(s,writes);
        rows=await send(s);remote=decode(rows);
      }
      if(db!==s)return;
      let conflict=false,unconfirmed=false;
      for(const [path,item] of pairs){
        const current=s.pending.get(path),stored=remote.get(path);
        if((stored?.v??reset)===item.v){
          if(current===item)s.pending.delete(path);
          else if(current)current.base=stored?.id||blank;
        }else if((stored?.id||blank)!==item.base){
          conflict=true;s.pending.delete(path);
        }else unconfirmed=true;
      }
      remember(s);
      if(conflict)s.problem='Ein Feld wurde inzwischen geändert. Der gemeinsame Wert gilt. Bitte prüfen und bei Bedarf neu eingeben.';
      else if(unconfirmed)s.problem='Speicherung noch nicht bestätigt. Bitte erneut abgleichen.';
      update(s,rows,remote);
    }catch(error){
      if(db!==s)return;
      if(['401','403'].includes(error.message))s.token='';
      s.problem=error.message==='403'?'Keine Schreibrechte. Bitte ein Konto mit Bearbeitungsrecht wählen.':
        error.message==='401'?'Google-Freigabe abgelaufen. Bitte erneut verbinden.':
        error.message==='schema'?'Spalten im Blatt „Preisvergleich“ prüfen.':
        'Abgleich unterbrochen. Bitte erneut versuchen.';
      if(s.pending.size)s.problem+=' Entwurf noch nicht bestätigt.';
    }finally{
      s.busy=false;s.initializing=false;
      if(db===s){if(!s.problem)schedule(s);paint()}
    }
  }
  function connect(){
    const s=db;if(!s||s.busy||s.auth)return;
    if(tokenOk(s)){flush(s);return}
    const auth=window.google?.accounts?.oauth2;
    const denied=()=>{if(db===s){s.auth=false;s.problem='Keine Schreibfreigabe. Gemeinsame Werte bleiben lesbar.';paint()}};
    if(!auth){denied();return}
    s.auth=true;s.problem='';paint();
    try{
      auth.initTokenClient({client_id:s.client,scope,include_granted_scopes:false,error_callback:denied,callback:r=>{
        if(db!==s)return;
        if(!r.access_token||!(Number(r.expires_in)>0)||!auth.hasGrantedAllScopes(r,scope)){denied();return}
        s.auth=false;s.initializing=true;s.token=r.access_token;
        const ttl=Math.min(3600,Number(r.expires_in))*1000;
        s.until=Date.now()+ttl;clearTimeout(s.expiry);
        s.expiry=setTimeout(()=>{if(s===db){s.token='';paint()}},ttl);
        flush(s);
      }}).requestAccessToken({prompt:'select_account'});
    }catch{denied()}
  }
  function discard(){
    if(!db||db.busy||!confirm('Nicht bestätigte Preisänderungen auf diesem Gerät verwerfen?'))return;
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
  async function poll(){
    const s=db;
    if(!s||s.busy||s.polling||s.auth||s.pending.size||document.hidden||document.querySelector('dialog[open]'))return;
    const seq=s.seq;
    s.polling=true;
    try{
      const rows=tokenOk(s)?await send(s):await s.read();
      if(db!==s||seq!==s.seq||s.pending.size||s.busy)return;
      const remote=decode(rows);
      const focus=document.activeElement;
      if((focus?.matches('input,textarea,select')&&(!focus.matches('[data-val]')||Date.now()-(s.touched||0)<3000))||document.querySelector('dialog[open]'))return;
      const old=s.tables.find(t=>t[0]?.[0]===columns[0]);
      if(old?.length!==rows.length||JSON.stringify([...remote])!==JSON.stringify([...s.remote]))update(s,rows,remote);
      else{s.stale=false;paint()}
    }catch(e){if(db===s&&seq===s.seq){s.stale=true;if(e.message==='401')s.token='';paint()}}
    finally{s.polling=false}
  }
  setInterval(poll,30000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});
  window.addEventListener('online',()=>{if(db?.pending.size&&tokenOk(db))flush(db);else poll()});
  window.addEventListener('pagehide',()=>{if(db?.pending.size&&editable())flush(db)});
  function forget(sheet){
    try{localStorage.removeItem(storage(sheet));stop();return true}catch{return false}
  }
  return {bind,paint,bar,change,connect,discard,migrate,poll,forget,editable};
})();

