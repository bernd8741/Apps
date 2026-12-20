// Private search results and feedback are read from the selected Google spreadsheet.
const scout=(()=>{
  const tabs=['Suchtreffer','Suchfeedback','Suchprofil'];
  const reasons=['Preis','Lage','Grundriss','Garten','Privatsphäre','Lärm','Arbeitsweg','Bausubstanz','Sanierung','Sonstiges'];
  const reasonKeys={'Preis':['budget'],'Lage':['place'],'Grundriss':['area','rooms'],'Garten':['garden'],'Privatsphäre':['privacy'],'Lärm':['privacy','place'],'Arbeitsweg':['car','transit'],'Bausubstanz':['renovation','type'],'Sanierung':['renovation'],'Sonstiges':[]};
  const fields=['Treffer_ID','Erfasst_am','Zuletzt_gesehen','Quelle','Inseratslink','Titel','Ort','Objektart','Inserat_EUR','All_in_EUR','All_in_Status','Wohnflaeche_m2','Garten_m2','Zimmer','Auto_Arbeitsweg_min','OEffi_Stadtziel_min','Garten_Privatsphaere','Sanierung','Merkmale_JSON','Datenluecken','Kurzfazit','Status','Objekt_ID','Pruefbericht','Pruefnotiz','Quellenstand'];
  let config=null,readToken='',writeToken='',expires=0,mode=false,rows=[],feedback=[],profile=[],error='',busy=false,seq=0,filter='Neu',author=0,editing='';
  const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const n=v=>typeof v==='number'&&Number.isFinite(v)?v:number(v);
  const clip=x=>Math.max(0,Math.min(1,x));
  const arr=v=>{try{const a=JSON.parse(v||'[]');return Array.isArray(a)?a:[]}catch{return []}};
  const safeURL=v=>{try{const u=new URL(v);return u.protocol==='https:'?u.href:''}catch{return ''}};
  const id=()=>crypto.randomUUID();
  const api=()=> 'https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(config.sheet);
  const active=()=>!!writeToken&&expires>Date.now();
  function recordsAt(values){
    const hi=values.findIndex(r=>r.includes('Treffer_ID')||r.includes('Feedback_ID'));
    if(hi<0)return [];
    const h=values[hi];
    return values.slice(hi+1).map((r,i)=>({...Object.fromEntries(h.map((k,j)=>[k,r[j]??''])),_row:hi+1+i})).filter(r=>r.Treffer_ID||r.Feedback_ID);
  }
  async function req(path,token,options={}){
    const res=await fetch(api()+path,{...options,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},cache:'no-store',credentials:'omit'});
    if(!res.ok)throw Error('Google Sheets meldet HTTP '+res.status+'. Verbindung und Freigabe prüfen.');
    return res.json();
  }
  async function read(names,token){
    const q=new URLSearchParams({valueRenderOption:'UNFORMATTED_VALUE',dateTimeRenderOption:'FORMATTED_STRING'});
    names.forEach(t=>q.append('ranges',"'"+t+"'!A:Z"));
    const j=await req('/values:batchGet?'+q,token);
    return j.valueRanges.map(x=>x.values||[]);
  }
  function bind(c,token,m){
    const changed=config?.sheet!==c?.sheet||config?.client!==c?.client;
    if(changed){writeToken='';expires=0;rows=[];feedback=[];profile=[];error='';filter='Neu';++seq}
    config=c;readToken=token||'';mode=m==='google'||m==='snapshot';
    if(config&&readToken&&mode)load();
    else if(!mode){rows=[];feedback=[];profile=[]}
  }
  async function load(){
    if(!config||!readToken)return;
    const run=++seq;
    try{
      const data=await read(tabs,readToken);
      if(run!==seq)return;
      rows=recordsAt(data[0]).filter(r=>r.Treffer_ID);
      feedback=recordsAt(data[1]).filter(r=>r.Feedback_ID);
      profile=data[2].slice(1).map(r=>Object.fromEntries(data[2][0].map((k,i)=>[k,r[i]??'']))).filter(r=>r.Kriterium);
      error='';
    }catch(err){if(run!==seq)return;error='Suchdaten konnten nicht geladen werden. '+err.message}
    if(page==='Suchagent')render();
    else document.querySelectorAll('[data-scout-object]').forEach(el=>{
      const o=dataObject(el.dataset.scoutObject);if(o)el.outerHTML=badge(o);
    });
  }
  function dataObject(k){return data.find(o=>o.id===k)}
  function factors(r){
    const values={budget:n(r.All_in_EUR),area:n(r.Wohnflaeche_m2),rooms:n(r.Zimmer),car:n(r.Auto_Arbeitsweg_min),
      transit:n(r.OEffi_Stadtziel_min),garden:n(r.Garten_m2),type:r.Objektart,privacy:r.Garten_Privatsphaere,renovation:r.Sanierung};
    const clipScore=x=>Math.max(0,Math.min(1,x));
    return profile.filter(p=>n(p.Gewicht)>0).map(p=>{
      const k=p.Kriterium,v=values[k],target=n(p.Ziel),upper=n(p.Obergrenze),tol=n(p.Toleranz),rules=(()=>{try{return JSON.parse(p.Regeln_JSON||'{}')}catch{return {}}})();
      let score=null;
      if(['type','privacy','renovation'].includes(k)){
        const key=Object.keys(rules).find(x=>x.toLowerCase()===String(v||'').trim().toLowerCase());
        if(key!==undefined&&Number.isFinite(Number(rules[key])))score=clipScore(Number(rules[key]));
      }else if(v!=null&&target!=null&&tol>0){
        if(k==='area')score=clipScore(1-Math.max(target-v,upper==null?0:v-upper,0)/tol);
        else if(k==='rooms'||k==='garden')score=clipScore(1-Math.max(0,target-v)/tol);
        else score=clipScore(1-Math.max(0,v-target)/tol);
      }
      return [k,p.Bezeichnung,n(p.Gewicht),score];
    });
  }
  function features(r){
    const bucket=(v,step)=>n(v)==null?'':String(Math.floor(n(v)/step)*step);
    const raw={budget:bucket(r.All_in_EUR,100000),area:bucket(r.Wohnflaeche_m2,25),rooms:r.Zimmer===''?'':String(r.Zimmer),
      car:bucket(r.Auto_Arbeitsweg_min,10),transit:bucket(r.OEffi_Stadtziel_min,15),garden:bucket(r.Garten_m2,150),
      type:r.Objektart,place:r.Ort,privacy:r.Garten_Privatsphaere,renovation:r.Sanierung};
    return Object.fromEntries(Object.entries(raw).filter(([,v])=>v&&String(v).toLowerCase()!=='unklar').map(([k,v])=>[k,String(v).trim().toLowerCase()]));
  }
  function latest(){
    const m=new Map();
    for(const f of feedback){const k=f.Treffer_ID+'|'+f.Person;if(!m.has(k)||String(f.Zeitpunkt)>String(m.get(k).Zeitpunkt))m.set(k,f)}
    return [...m.values()];
  }
  function learned(r,person){
    const f=features(r),map=new Map();let count=0;
    for(const vote of latest()){
      if(vote.Treffer_ID===r.Treffer_ID||(person&&vote.Person!==person))continue;
      const v=vote.Urteil==='Gefällt'?1:vote.Urteil==='Gefällt nicht'?-1:0;
      if(!v)continue;
      const other=rows.find(x=>x.Treffer_ID===vote.Treffer_ID);if(!other)continue;
      const of=features(other),why=arr(vote.Gruende_JSON),keys=why.flatMap(x=>reasonKeys[x]||[]);
      let matched=false;
      for(const [k,val] of Object.entries(f)){
        if(of[k]!==val||(keys.length&&!keys.includes(k)))continue;
        const key=k+'|'+val,old=map.get(key)||[0,0];old[0]+=v;old[1]++;map.set(key,old);matched=true;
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
    const q=acquisition(o);
    return {Treffer_ID:o.id,Objektart:o.type,Ort:o.place,Inserat_EUR:o.price,All_in_EUR:q.all,Wohnflaeche_m2:o.area,Garten_m2:o.garden,
      Zimmer:o.rooms,Auto_Arbeitsweg_min:o.knapp,OEffi_Stadtziel_min:o.jako,Garten_Privatsphaere:'Unklar',Sanierung:'Unklar'};
  }
  function badge(o){
    if(!mode||o.status==='Referenz')return '';
    const s=fit(fromObject(o));
    return '<div class="scout-kpi" data-scout-object="'+e(o.id)+'"><span>Passung zum Suchprofil</span><strong>'+(s.value==null?'Offen':s.value+' %')+'</strong><small>'+s.coverage+' % Datenabdeckung</small></div>';
  }
  function notice(msg){error=msg;if(page==='Suchagent')render()}
  function connect(){
    if(!config||!window.google?.accounts?.oauth2){notice('Bitte zuerst die private Google-Tabelle verbinden.');return}
    const client=google.accounts.oauth2.initTokenClient({client_id:config.client,scope:'https://www.googleapis.com/auth/spreadsheets',include_granted_scopes:false,
      callback:r=>{
        if(!r.access_token||!google.accounts.oauth2.hasGrantedAllScopes(r,'https://www.googleapis.com/auth/spreadsheets')){notice('Schreibzugriff wurde nicht erteilt.');return}
        writeToken=r.access_token;expires=Date.now()+Math.min(Number(r.expires_in)||3600,3600)*1000;notice('');
      },error_callback:()=>notice('Google-Anmeldung abgebrochen oder fehlgeschlagen.')});
    client.requestAccessToken({prompt:'consent'});
  }
  async function change(action){
    if(!active()){notice('Bitte zuerst den Google-Schreibzugriff aktivieren.');return}
    if(busy)return;busy=true;error='';
    try{await action();await load()}catch(err){notice(err.message||'Speichern fehlgeschlagen.')}
    finally{busy=false;if(page==='Suchagent')render()}
  }
  const cell=v=>({userEnteredValue:typeof v==='number'&&Number.isFinite(v)?{numberValue:v}:{stringValue:String(v??'')}});
  const uuid=p=>p+'-'+id();
  async function updateRow(sheetId,rowIndex,headers,values){
    return {updateCells:{start:{sheetId,rowIndex,columnIndex:0},rows:[{values:headers.map(h=>cell(values[h]))}],fields:'userEnteredValue'}};
  }
  async function write(requests){await req(':batchUpdate',writeToken,{method:'POST',body:JSON.stringify({requests})})}
  async function state(){
    const meta=await req('?fields=sheets.properties',writeToken);
    return Object.fromEntries(meta.sheets.map(s=>[s.properties.title,s.properties.sheetId]));
  }
  function append(sheetId,headers,obj){return {appendCells:{sheetId,rows:[{values:headers.map(h=>cell(obj[h]))}],fields:'userEnteredValue'}}}
  function header(values){const i=values.findIndex(r=>r.some(x=>/_ID$/.test(String(x))));if(i<0)throw Error('Tabellenkopf fehlt.');return values[i]}
  function openFeedback(key){
    editing=key;author=0;
    const r=rows.find(x=>x.Treffer_ID===key);if(!r)return;
    const d=document.getElementById('scout-dialog')||document.body.appendChild(document.createElement('dialog'));
    d.id='scout-dialog';
    const old=latest().find(x=>x.Treffer_ID===key&&x.Person===names[0]);
    d.innerHTML='<form id="scout-feedback-form"><div class="row"><h2>Rückmeldung</h2><button type="button" data-scout="close">×</button></div><p>'+e(r.Titel)+'</p>'+
      '<label>Person <select name="person">'+names.map((p,i)=>'<option value="'+i+'">'+e(p)+'</option>').join('')+'</select></label>'+
      '<label>Urteil <select name="verdict">'+['Gefällt','Vielleicht','Gefällt nicht'].map(v=>'<option>'+v+'</option>').join('')+'</select></label>'+
      '<fieldset><legend>Was ist für euch entscheidend?</legend>'+reasons.map(v=>'<label class="check"><input type="checkbox" name="reason" value="'+e(v)+'">'+e(v)+'</label>').join('')+'</fieldset>'+
      '<label>Notiz <textarea name="note" rows="2"></textarea></label><p class="muted">Die letzte Rückmeldung je Person und Treffer fließt in die Passung ein.</p><button class="primary">Speichern</button></form>';
    d.showModal();
    const form=d.querySelector('form');
    const prior=()=>{
      const p=names[Number(form.elements.person.value)],f=latest().find(x=>x.Treffer_ID===key&&x.Person===p);
      form.elements.verdict.value=f?.Urteil||'Gefällt';form.elements.note.value=f?.Notiz||'';
      const why=arr(f?.Gruende_JSON);form.querySelectorAll('[name=reason]').forEach(x=>x.checked=why.includes(x.value));
    };
    form.elements.person.onchange=prior;prior();
  }
  async function feedbackSubmit(form){
    const f=new FormData(form),person=names[Number(f.get('person'))],verdict=f.get('verdict'),why=f.getAll('reason'),key=editing;
    if(!person||!rows.some(r=>r.Treffer_ID===key))return;
    document.getElementById('scout-dialog').close();
    await change(async()=>{
      const ids=await state(),v=await read(['Suchfeedback'],writeToken),h=header(v[0]);
      const obj={Feedback_ID:uuid('FB'),Treffer_ID:key,Zeitpunkt:new Date().toISOString(),Person:person,Urteil:verdict,Gruende_JSON:JSON.stringify(why),Notiz:String(f.get('note')||'')};
      await write([append(ids.Suchfeedback,h,obj)]);
    });
  }
  async function decide(key,action){
    await change(async()=>{
      const ids=await state(),v=await read(['Suchtreffer','Objekte','Angaben','Preise & Kosten','Quellen'],writeToken);
      const h=header(v[0]),r=recordsAt(v[0]).find(x=>x.Treffer_ID===key);
      if(!r)throw Error('Treffer nicht gefunden.');
      if(action==='restore'){
        await write([await updateRow(ids.Suchtreffer,r._row,h,{...r,Status:'Neu'})]);return;
      }
      if(action==='hold'){
        await write([await updateRow(ids.Suchtreffer,r._row,h,{...r,Status:'Zurückgestellt'})]);return;
      }
      if(r.Objekt_ID)throw Error('Dieser Treffer ist bereits mit '+r.Objekt_ID+' verknüpft.');
      const oh=header(v[1]),existing=v[1].slice(1).map(x=>String(x[oh.indexOf('Objekt_ID')]||''));
      const max=Math.max(0,...existing.map(x=>/^H\d+$/.test(x)?Number(x.slice(1)):0));
      const object='H'+String(max+1).padStart(3,'0'),src=uuid('SRC'),date=new Date().toISOString().slice(0,10);
      const obj={Objekt_ID:object,Anzeigename:r.Titel,Rolle:'Kaufkandidat',Status:action==='review'?'In Prüfung':'Offen',Objektart:r.Objektart,'Ort/Gemeinde':r.Ort,Inseratslink:r.Inseratslink,Stand:date};
      const requests=[append(ids.Objekte,oh,obj),append(ids.Quellen,header(v[4]),{Quelle_ID:src,Objekt_ID:object,Quellentyp:'Inserat',Titel:r.Titel,Original_Link:r.Inseratslink,Abfragedatum:date,Dateistatus:'Link dokumentiert'})];
      const ah=header(v[2]);
      for(const [field,cat,metric,unit] of [['Wohnflaeche_m2','Flächen','Wohnnutzfläche','m²'],['Garten_m2','Flächen','Garten','m²'],['Zimmer','Grundriss','Zimmer','Anzahl']]){
        if(n(r[field])==null)continue;
        requests.push(append(ids.Angaben,ah,{Angabe_ID:uuid('ANG'),Objekt_ID:object,Kategorie:cat,Merkmal:metric,Wert:n(r[field]),Einheit:unit,Quelle_ID:src,Datenstatus:'Inseratsangabe',Stand:date}));
      }
      const ph=header(v[3]);
      for(const [field,art,status] of [['Inserat_EUR','Inseratspreis','Inseratsangabe']]){
        if(n(r[field])==null)continue;
        requests.push(append(ids['Preise & Kosten'],ph,{Eintrag_ID:uuid('PRC'),Objekt_ID:object,Datum:date,Art:art,Betrag:n(r[field]),Währung:'EUR',Quelle_ID:src,Datenstatus:status}));
      }
      const all=n(r.All_in_EUR),listing=n(r.Inserat_EUR);
      if(all!=null&&listing!=null&&all>=listing)requests.push(append(ids['Preise & Kosten'],ph,{Eintrag_ID:uuid('PRC'),Objekt_ID:object,Datum:date,Art:'Erwerbsnebenkosten gesamt',Betrag:Math.round((all-listing)*100)/100,Währung:'EUR',Quelle_ID:src,Datenstatus:r.All_in_Status||'Schätzung'}));
      requests.push(await updateRow(ids.Suchtreffer,r._row,h,{...r,Objekt_ID:object,Status:action==='review'?'Kaufprüfung angefordert':'Hauptbewertung'}));
      await write(requests);
      window.dispatchEvent(new Event('fh-scout-promoted'));
    });
  }
  function renderPage(app){
    const ready=config&&mode&&readToken;
    const show=rows.filter(r=>filter==='Alle'||r.Status===filter).sort((a,b)=>(fit(b).value??-1)-(fit(a).value??-1));
    app.innerHTML='<div class="top"><div><div class="eyebrow">Immobiliensuche</div><h1>Suchagent</h1><p>Neue Inserate nach persönlicher Passung. Rückmeldungen verbessern die Reihenfolge.</p></div></div>'+
      (!ready?'<p class="notice">Bitte die private Google-Tabelle verbinden, um Suchtreffer zu laden.</p>':'')+
      (error?'<p class="notice error" role="alert">'+e(error)+'</p>':'')+
      '<div class="filters"><select aria-label="Trefferstatus" id="scout-filter">'+['Neu','Alle','Zurückgestellt','Hauptbewertung','Kaufprüfung angefordert','Kaufprüfung läuft','Kaufprüfung fertig','Kaufprüfung Fehler'].map(v=>'<option '+(filter===v?'selected':'')+'>'+e(v)+'</option>').join('')+'</select>'+
      '<button data-scout="refresh" '+(!ready?'disabled':'')+'>Aktualisieren</button><button data-scout="connect" '+(!ready?'disabled':'')+'>'+(active()?'Schreibzugriff aktiv':'Google-Schreibzugriff aktivieren')+'</button></div>'+
      '<p class="muted">Google verlangt für Änderungen Bearbeitungszugriff auf deine Tabellen. Die App schreibt nur in die ausgewählte Datenbank. Passung ist eine Orientierung anhand bekannter Angaben und eurer Rückmeldungen.</p>'+
      '<div class="scout-grid">'+show.map(card).join('')+'</div>'+(!show.length?'<p class="notice">Keine Treffer für diesen Status geladen.</p>':'');
    document.getElementById('scout-filter').onchange=ev=>{filter=ev.target.value;render()};
  }
  function card(r){
    const s=fit(r),url=safeURL(r.Inseratslink),report=safeURL(r.Pruefbericht),key=e(r.Treffer_ID),can=!r.Objekt_ID&&r.Status==='Neu';
    const money=v=>n(v)==null?'Offen':new Intl.NumberFormat('de-AT',{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(n(v));
    return '<article class="panel scout-card"><div class="eyebrow">'+e(r.Status)+' · '+e(r.Ort)+'</div><h2>'+e(r.Titel)+'</h2>'+
      '<div class="scout-kpi"><span>Passung zum Suchprofil</span><strong>'+(s.value==null?'Offen':s.value+' %')+'</strong><small>'+s.coverage+' % Datenabdeckung · '+s.count+' passende Rückmeldungen</small></div>'+
      '<p><b>Inseratspreis</b> '+money(r.Inserat_EUR)+'<br><b>All-in beim Kauf</b> '+money(r.All_in_EUR)+' · '+e(r.All_in_Status||'offen')+'</p>'+
      '<p>'+e(r.Objektart)+' · '+e(r.Wohnflaeche_m2||'?')+' m² · '+e(r.Zimmer||'?')+' Zimmer</p><p>'+e(r.Kurzfazit)+'</p>'+
      (r.Datenluecken?'<p class="muted">Offen · '+e(r.Datenluecken)+'</p>':'')+
      '<details><summary>Warum diese Passung?</summary>'+factors(r).map(([k,label,w,v])=>'<div class="row"><span>'+e(label)+'</span><b>'+(v==null?'Offen':Math.round(v*100)+' %')+'</b></div>').join('')+
      '<p class="muted">Unbekannte Kriterien bleiben aus der Wertung. Persönliche Rückmeldungen verändern die Passung um höchstens 15 Prozentpunkte. Ziele und Gewichte stehen im Tabellenblatt Suchprofil.</p></details>'+
      '<p class="muted">'+names.map(p=>{const x=fit(r,p);return e(p)+' · '+(x.value==null?'offen':x.value+' %')}).join(' / ')+'</p>'+
      '<div class="filters">'+(url?'<a target="_blank" rel="noopener noreferrer" href="'+e(url)+'">Inserat ↗</a>':'')+
      (report?'<a target="_blank" rel="noopener noreferrer" href="'+e(report)+'">Kaufprüfung ↗</a>':'')+
      '<button data-scout="feedback" data-key="'+key+'">Bewerten</button>'+
      (can?'<button data-scout="promote" data-key="'+key+'">Hauptbewertung</button><button data-scout="review" data-key="'+key+'">Kaufprüfung anfordern</button><button data-scout="hold" data-key="'+key+'">Zurückstellen</button>':r.Status==='Zurückgestellt'?'<button data-scout="restore" data-key="'+key+'">Wieder öffnen</button>':'')+'</div></article>';
  }
  document.addEventListener('click',ev=>{
    const b=ev.target.closest('[data-scout]');if(!b)return;
    const a=b.dataset.scout,k=b.dataset.key;
    if(a==='connect')connect();else if(a==='refresh')load();else if(a==='close')document.getElementById('scout-dialog').close();
    else if(a==='feedback')openFeedback(k);else if(['promote','review','hold','restore'].includes(a))decide(k,a);
  });
  document.addEventListener('submit',ev=>{if(ev.target.id==='scout-feedback-form'){ev.preventDefault();feedbackSubmit(ev.target)}});
  return {bind,renderPage,badge,fit};
})();
