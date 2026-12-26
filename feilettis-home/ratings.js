// Device-first edits. Storage is partitioned by database, profile, category and (for ratings) property.
const ratings=(()=>{
  const scope='https://www.googleapis.com/auth/spreadsheets';
  const scoreSheet='Bewertungen',weightSheet='Bewertungseinstellungen';
  const keyOf=(name,cat,object)=>JSON.stringify([name,cat,object]);
  const keyFor=sid=>'fh-ratings-v1:'+sid;
  const field=(r,isWeight)=>isWeight
    ?keyOf(r.Person,r.Kategorie,'')
    :keyOf(r.Person,r.Kategorie,r.Objekt_ID);
  const col=(s,w)=>w?s['Persönliches Gewicht %']:s['Wertung 1–10'];
  const equal=(a,b)=>a===b||(a!=null&&b!=null&&Math.abs(a-b)<1e-8);
  let db=null,readStarted=0;
  function read(s){
    try{
      const items=JSON.parse(localStorage.getItem(s.storage)||'[]');
      return new Map(items.filter(([k,v])=>typeof k==='string'&&v&&
        (v.value===null||Number.isFinite(v.value))&&(v.base===null||Number.isFinite(v.base))));
    }catch{s.failed=true;return new Map()}
  }
  function persist(s){
    try{
      if(s.items.size)localStorage.setItem(s.storage,JSON.stringify([...s.items]));
      else localStorage.removeItem(s.storage);
      s.failed=false;
    }catch{s.failed=true}
  }
  function stop(){
    if(!db)return;
    clearTimeout(db.timer);clearTimeout(db.expiry);db.abort?.abort();db.token='';db=null;
  }
  function bind(config,tables,mode){
    if(mode!=='google'&&mode!=='snapshot'){stop();return}
    if(!db||db.sheet!==config.sheet||db.client!==config.client){
      stop();
      db={sheet:config.sheet,client:config.client,storage:keyFor(config.sheet),token:'',until:0,error:'',busy:false};
      db.items=read(db);
    }
    const s=db;
    s.remote=new Map();
    for(const rows of tables){
      const w=rows[0]?.includes('Einstellung_ID');
      if(!w&&!rows[0]?.includes('Bewertung_ID'))continue;
      for(const row of records(rows)){
        if(row[w?'Einstellung_ID':'Bewertung_ID'])s.remote.set(field(row,w),number(col(row,w)));
      }
    }
    let altered=false;
    for(const [k,item] of s.items){
      // A fresh read supersedes a confirmed write. A saved snapshot may still predate it.
      if(item.done&&mode==='google'&&!s.busy&&item.done<readStarted){s.items.delete(k);altered=true;continue}
      apply(k,item.value);
    }
    if(altered)persist(s);
  }
  function apply(k,value){
    let name,cat,object;
    try{[name,cat,object]=JSON.parse(k)}catch{return}
    const p=profiles[names.indexOf(name)],i=cats.indexOf(cat);
    if(!p||i<0)return;
    if(object===''){
      if(value!=null&&value>=0&&value<=100)prefs[p][i]=value;
      return;
    }
    const o=data.find(o=>o.id===object);
    if(!o)return;
    o.scores[p]??={};
    if(value===null)delete o.scores[p][i];
    else if(Number.isInteger(value)&&value>=1&&value<=10)o.scores[p][i]=value;
  }
  function change(index,value,weight=false){
    if(!db){save();return}
    const s=db;
    const k=keyOf(names[profiles.indexOf(person)],cats[index],weight?'':id);
    // Keep edits from another tab when switching between open properties.
    if(!s.failed&&!s.busy)s.items=read(s);
    const previous=s.items.get(k);
    if(previous&&equal(previous.value,value)&&!s.failed)return;
    let base=s.remote.get(k)??null;
    if(previous)base=previous.done?(weight?previous.value/100:previous.value):previous.base;
    s.items.set(k,{value,base});
    persist(s);schedule(s);paint();
  }
  function pending(s){return [...s.items].filter(([,v])=>!v.done)}
  function active(s){return !!s.token&&s.until>Date.now()}
  function label(){
    const s=db;
    if(!s)return '';
    if(s.failed)return 'Speichern im Browser fehlgeschlagen. Speicherplatz und Einstellungen prüfen.';
    if(s.error)return s.error;
    if(s.busy||s.timer)return 'Im Browser gespeichert · Google-Abgleich läuft …';
    if(active(s))return 'Mit Google Sheets verbunden · automatisch gespeichert';
    return pending(s).length?'Automatisch in diesem Browser gespeichert':'Automatisches Speichern in diesem Browser';
  }
  function panel(compact=false){
    if(!db)return liveMode?'<p class="notice">Excel-Vorschau · Änderungen gelten nur für diese Sitzung.</p>':'<p class="muted">Beispieldaten · lokal in diesem Browser</p>';
    if(compact)return '<div class="autosave"><div role="status" id="rating-state" aria-live="polite"></div></div>';
    return '<div class="autosave"><div role="status" id="rating-state" aria-live="polite"></div>'+
      '<details><summary>Speicherort und Google-Abgleich</summary>'+
      '<p>Wertungen und Gewichte bleiben für jedes Profil in diesem Browser erhalten, auch ohne Schnellstart. „Verbindung vergessen“ entfernt die lokalen Werte.</p>'+
      '<p>Für den Wechsel zwischen Geräten kannst du den Google-Abgleich für diese Sitzung aktivieren. Dann werden ausstehende und neue Änderungen beider Profile in die ausgewählte Tabelle geschrieben. Google verlangt dafür Bearbeitungszugriff auf alle deine Tabellen. Die App schreibt nur in Bewertungen und Bewertungseinstellungen.</p>'+
      '<button id="rating-sync" onclick="ratings.connect()">Google-Abgleich aktivieren</button>'+
      '<button id="rating-off" onclick="ratings.pause()">Abgleich beenden</button>'+
      '<button id="rating-reset" onclick="ratings.restore()">Tabellenstand übernehmen</button></details></div>';
  }
  function paint(){
    const s=db,node=document.getElementById('rating-state');
    if(!s||!node)return;
    node.textContent=label();node.classList.toggle('error',!!s.error||!!s.failed);
    const sync=document.getElementById('rating-sync');
    if(!sync)return;
    sync.hidden=active(s)&&!s.error;sync.disabled=s.busy||!!s.authorizing;
    sync.textContent=active(s)?'Abgleich erneut versuchen':'Google-Abgleich aktivieren';
    document.getElementById('rating-off').hidden=!active(s);
    document.getElementById('rating-reset').hidden=!pending(s).length||s.busy;
  }
  function restore(){
    if(!db||db.busy||!confirm('Alle noch nicht synchronisierten Wertungen und Gewichte beider Profile in diesem Browser verwerfen und den zuletzt geladenen Tabellenstand übernehmen?'))return;
    clearTimeout(db.timer);db.timer=null;
    for(const [k] of pending(db))db.items.delete(k);
    persist(db);db.error='';
    window.dispatchEvent(new Event('fh-ratings-restore'));
  }
  function pause(){
    if(!db)return;
    clearTimeout(db.timer);clearTimeout(db.expiry);db.timer=null;db.token='';db.error='';db.abort?.abort();paint();
  }
  function connect(){
    const s=db;
    if(!s||s.busy||s.authorizing)return;
    if(active(s)){s.error='';schedule(s);paint();return}
    const auth=window.google?.accounts?.oauth2;
    if(!auth){s.error='Google ist gerade nicht erreichbar. Die Werte bleiben lokal.';paint();return}
    s.authorizing=true;s.error='';paint();
    const denied=()=>{if(db===s){s.authorizing=false;s.error='Keine Schreibfreigabe. Die Werte bleiben lokal.';paint()}};
    try{
      auth.initTokenClient({client_id:s.client,scope,include_granted_scopes:false,error_callback:denied,callback:r=>{
        if(db!==s)return;
        if(!r.access_token||!(Number(r.expires_in)>0)||!auth.hasGrantedAllScopes(r,scope)){denied();return}
        s.chooseAccount=false;s.token=r.access_token;s.authorizing=false;s.error='';
        const lifetime=Math.min(3600,Number(r.expires_in))*1000;
        s.until=Date.now()+lifetime;
        s.expiry=setTimeout(()=>{if(s===db)pause()},lifetime);
        schedule(s);paint();
      }}).requestAccessToken({prompt:s.chooseAccount?'select_account':''});
    }catch{denied()}
  }
  function schedule(s){
    clearTimeout(s.timer);s.timer=null;
    if(active(s)&&!s.busy&&pending(s).length){
      s.timer=setTimeout(()=>{s.timer=null;flush(s)},800);
    }
  }
  const cell=v=>v==null?{}:{userEnteredValue:typeof v==='number'?{numberValue:v}:{stringValue:v}};
  function changes(book,pairs){
    const sheets=new Map();
    for(const sheet of book.sheets||[]){
      const title=sheet.properties.title;
      const rows=(sheet.data?.[0]?.rowData||[]).map(r=>(r.values||[]).map(c=>{
        const v=c.userEnteredValue;
        return v?.stringValue??v?.numberValue??v?.formulaValue??'';
      }));
      sheets.set(title,{rows,id:sheet.properties.sheetId});
    }
    const requests=[],conflicts=[],accepted=[];
    for(const [k,item] of pairs){
      const [name,category,object]=JSON.parse(k);
      const weight=object==='',sheet=sheets.get(weight?weightSheet:scoreSheet);
      if(!names.includes(name)||!cats.includes(category)||!sheet||
        (weight?!(Number.isFinite(item.value)&&item.value>=0&&item.value<=100):
          (!data.some(o=>o.id===object)||!(item.value===null||Number.isInteger(item.value)&&item.value>=1&&item.value<=10)))){
        conflicts.push(k);continue;
      }
      const expected=weight?['Einstellung_ID','Person','Kategorie','Gewichtsvorschlag %','Persönliches Gewicht %']:
        ['Bewertung_ID','Objekt_ID','Person','Kategorie','Wertung 1–10'];
      if(!expected.every((v,i)=>sheet.rows[0]?.[i]===v))throw Error('schema');
      const matches=[];
      sheet.rows.forEach((r,i)=>{
        if(i>0&&(weight?r[1]===name&&r[2]===category:r[1]===object&&r[2]===name&&r[3]===category))matches.push(i);
      });
      const rowIndex=matches[0],row=sheet.rows[rowIndex],raw=row?.[4],current=number(raw);
      const desired=weight?item.value/100:item.value;
      if(matches.length>1||(!row&&weight)||(row&&!row[0])||(raw!=null&&raw!==''&&current===null)||
        (!equal(current,item.base)&&!equal(current,desired))){
        conflicts.push(k);continue;
      }
      accepted.push([k,item,desired]);
      if(equal(current,desired))continue;
      if(row){
        requests.push({updateCells:{start:{sheetId:sheet.id,rowIndex,columnIndex:4},rows:[{values:[cell(desired)]}],fields:'userEnteredValue'}});
      }else{
        const values=['APP-'+crypto.randomUUID(),object,name,category,desired].map(cell);
        requests.push({appendCells:{sheetId:sheet.id,rows:[{values}],fields:'userEnteredValue'}});
      }
    }
    return {requests,accepted,conflicts};
  }
  async function flush(s){
    if(db!==s||!active(s)||s.busy)return;
    const pairs=pending(s);
    if(!pairs.length)return;
    s.busy=true;s.error='';s.abort=new AbortController();paint();
    const abort=s.abort,timeout=setTimeout(()=>abort.abort(),18000);
    const api='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(s.sheet);
    async function send(url,body){
      if(db!==s||!active(s))throw Error('expired');
      const response=await fetch(url,{headers:{Authorization:'Bearer '+s.token,...(body?{'Content-Type':'application/json'}:{})},
        method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,signal:abort.signal,cache:'no-store',credentials:'omit',redirect:'error'});
      if(response.status===403)s.chooseAccount=true;
      if(!response.ok)throw Error(String(response.status));
      return response.json();
    }
    try{
      const q=new URLSearchParams({fields:'sheets(properties(sheetId,title),data(rowData(values(userEnteredValue))))'});
      for(const title of [scoreSheet,weightSheet])q.append('ranges',"'"+title+"'!A:E");
      const book=await send(api+'?'+q);
      if(db!==s||!active(s))return;
      const {requests,accepted,conflicts}=changes(book,pairs);
      if(requests.length)await send(api+':batchUpdate',{requests});
      if(db!==s)return;
      for(const [k,old,desired] of accepted){
        const current=s.items.get(k);
        if(current===old)current.done=Date.now();
        else if(current)current.base=desired;
      }
      persist(s);
      if(conflicts.length)s.error='Abweichender Tabellenstand. Betroffene Werte bleiben lokal. Bitte die Tabelle prüfen.';
    }catch(e){
      if(db!==s||!s.token)return;
      if(['401','403','expired'].includes(e.message)){s.token='';clearTimeout(s.expiry)}
      s.error=e.message==='schema'?'Tabellenaufbau prüfen. Werte bleiben lokal.':'Google-Abgleich nicht möglich. Werte bleiben lokal.';
    }finally{
      clearTimeout(timeout);s.busy=false;
      if(db===s){if(!s.error)schedule(s);paint()}
    }
  }
  window.addEventListener('online',()=>{if(db&&active(db))schedule(db)});
  return {bind,change,panel,paint,connect,pause,restore,stop,
    reading(){readStarted=Date.now()},
    forget(sid){try{localStorage.removeItem(keyFor(sid));stop();return true}catch{return false}}};
})();
