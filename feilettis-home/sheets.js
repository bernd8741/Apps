(function sheetsIntegration(){
  const scope='https://www.googleapis.com/auth/spreadsheets.readonly';
  let token='', expires=0, client=null, gisPromise=null;
  const configKey='fh-sheets-config-v1';
  const $=id=>document.getElementById(id);
  const readConfig=()=>{try{return JSON.parse(localStorage.getItem(configKey)||'{}')}catch(e){return {}}};
  const message=(s,error=false,state='idle')=>{document.body.dataset.state=error?'error':state;const el=$('sheets-status');el.textContent=s;el.classList.toggle('error',error)};
  function loadGIS(){
    if(window.google?.accounts?.oauth2)return Promise.resolve();
    if(gisPromise)return gisPromise;
    gisPromise=new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;
      s.onload=()=>window.google?.accounts?.oauth2?resolve():reject(Error('Google-Anmeldung konnte nicht geladen werden.'));
      s.onerror=()=>reject(Error('Google-Anmeldung ist nicht erreichbar.'));
      document.head.appendChild(s);
    }).catch(e=>{gisPromise=null;throw e});
    return gisPromise;
  }
  function sheetId(s){
    const t=String(s).trim();const m=t.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]+)/);
    return m?m[1]:/^[A-Za-z0-9_-]{20,}$/.test(t)?t:'';
  }
  let generation=0,controller=null,login=0;
  // Public OAuth web identifier. Never include a secret or a spreadsheet ID in this file.
  const defaultClient='513068578286-qhp3kpp18s782e9ppd5en319ku072qa5.apps.googleusercontent.com';
  const saved=readConfig()||{};
  const validClient=s=>/^\d+(?:-[a-zA-Z0-9_-]+)?\.apps\.googleusercontent\.com$/.test(s);
  const config={client:validClient(saved.client)?saved.client:defaultClient,
    sheet:typeof saved.sheet==='string'?sheetId(saved.sheet):''};
  function configError(text){
    $('config-error').textContent=text;
    $('config-error').scrollIntoView({block:'nearest'});
  }
  function handleError(error){
    if(error==='access_denied')return 'Zugriff abgelehnt. Testnutzer und Google-Konto prüfen.';
    if(error==='invalid_client'||error==='unauthorized_client')return 'Web-Client-ID und JavaScript-Quelle in Google Cloud prüfen.';
    if(error==='popup_failed_to_open')return 'Anmeldefenster blockiert. Pop-ups für diese Seite zulassen und wiederholen.';
    if(error==='popup_closed_by_user')return 'Anmeldung abgebrochen. Die bisherige Ansicht bleibt geöffnet.';
    return 'Google-Anmeldung fehlgeschlagen. Konto und Einrichtung prüfen.';
  }
  const linked=sheetId(new URLSearchParams(location.hash.slice(1)).get('sheet')||'');
  if(linked){
    history.replaceState(null,'',location.pathname+location.search);
    config.sheet=linked;
  }
  // A direct link can be opened in an already running tab.
  window.addEventListener('hashchange',()=>{
    const next=sheetId(new URLSearchParams(location.hash.slice(1)).get('sheet')||'');
    if(!next)return;
    if((config.sheet===next&&isDatabase())||!promptRefresh()){
      history.replaceState(history.state,'',location.pathname+location.search);return;
    }
    location.reload();
  });
  const tableURL=sid=>'https://docs.google.com/spreadsheets/d/'+sid;

  const snapshotKey='fh-view-v1';
  const keep=$('remember-view');
  let session=null,latest=null,busy=false,expiryTimer,lastAttempt=0;
  const isDatabase=()=>liveMode==='google'||liveMode==='snapshot';
  const same=(a,b)=>a?.client===b?.client&&a?.sheet===b?.sheet;
  const dateText=t=>new Date(t).toLocaleString('de-AT',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
  // Only keep the fields used by the views. Never serialize OAuth responses or local edits.
  const allowed=new Set([
    'Markt_ID','Segment','Wohnfläche_m2','Angebot_EUR','Abruf',
    'Check_ID','Prüfpunkt_ID','Erledigt','Vergleich_ID','Bereich','Feld','Zeitpunkt_UTC','Vorgänger_ID',
    'Bild_ID','Motiv','Bildtitel','Reihenfolge','WebP_1','WebP_2',
    'Objekt_ID','Anzeigename','Rolle','Status','Objektart','Ort/Gemeinde','PLZ','Adresse','Stand','Objektordner','Inseratslink',
    'Angabe_ID','Merkmal','Wert','Einheit','Datenstatus','Eintrag_ID','Datum','Art','Betrag','Währung',
    'Index_ID','Indexwert','Bezugsmonat','Reihe','Quelle_ID','Titel','Original_Link','Drive_Link',
    'Punkt_ID','Typ','Prüfstatus','Beschreibung','Urheber','Risiko_ID','Thema','Ampel','Befund/Unsicherheit','Nötige Prüfung',
    'Route_ID','Ziel','Verkehrsmittel','Minuten','Abschnitt/Umfang','Bewertung_ID','Person','Kategorie','Wertung 1–10',
    'Einstellung_ID','Gewichtsvorschlag %','Persönliches Gewicht %','Termin_ID','Uhrzeit','Terminstatus','Prüfpunkte','Bericht_Link','Quellentyp',
    'Kontakt_ID','Kontaktname','Firma','Telefon','E-Mail','Verlauf_ID','Kanal','Richtung','Kurztext','Kontaktstatus','Nächster Schritt','Quelle_Link',
    'Prüfung_ID','Modul','Prüfdatum','Einordnung','Kurzfazit','Prüfbericht_Link','Grundriss_ID','Ebene','Planstand','JPEG_1','JPEG_2','JPEG_3','JPEG_4'
  ]);
  function compact(tables){
    return tables.map(rows=>{
      const start=rows.findIndex(r=>r.some(h=>/_ID$/.test(String(h).trim())));
      if(start<0)return [];
      const cols=rows[start].map((h,i)=>allowed.has(String(h).trim())?i:-1).filter(i=>i>=0);
      const art=rows[start].indexOf('Art'),comment=rows[start].indexOf('Kommentar');
      const brokerNote=rows[start].includes('Eintrag_ID')&&art>=0&&comment>=0;
      return rows.slice(start).map((row,index)=>{
        const picked=cols.map(i=>row[i]??'');
        if(brokerNote)picked.push(!index?'Kommentar':/^Maklerprovision\s*[–-]\s*Rechenwert$/i.test(row[art])?row[comment]??'':'');
        return picked;
      });
    });
  }
  function storedView(){
    try{
      const cached=JSON.parse(localStorage.getItem(snapshotKey));
      if(!cached)return null;
      if(!cached.key||!Number.isFinite(cached.time)||cached.time>Date.now()+60000||
        Date.now()-cached.time>30*86400000||!Array.isArray(cached.tables)){
        localStorage.removeItem(snapshotKey);return null;
      }
      return cached;
    }catch{return null}
  }
  function clearView(){
    const old=session;
    session=null;keep.checked=false;
    if(old)homeSheets.request(old,'drop');
    try{localStorage.removeItem(snapshotKey);return true}catch{return false}
  }
  function saveView(){
    if(!keep.checked||!latest)return true;
    try{
      if(!session)session={...config,key:crypto.randomUUID()};
      const snapshot={...session,time:latest.time,tables:latest.tables,favorites:[...favorites]};
      try{localStorage.setItem(snapshotKey,JSON.stringify(snapshot))}
      catch{
        // A large gallery must never prevent access to the private data.
        snapshot.tables=latest.tables.filter(t=>!t[0]?.includes('Bild_ID')).map(t=>t[0]?.includes('Grundriss_ID')?t.map(r=>r.slice(0,6)):t);
        localStorage.setItem(snapshotKey,JSON.stringify(snapshot));
        latest.withoutImages=true;
      }
      if(token&&expires>Date.now())homeSheets.request(session,'hold',{token,until:expires});
      return true;
    }catch{
      clearView();return false;
    }
  }
  function fastOption(onWelcome){
    const visible=onWelcome||isDatabase();
    $('start-slot').hidden=onWelcome||!visible;
    $(onWelcome?'start-home':'start-slot').appendChild($('fast-option'));
    $('fast-option').hidden=!visible;
    $('remember-hint').textContent=keep.checked
      ? 'Die letzte Ansicht mit Plänen und Kontaktverlauf ist nach dem Laden für jeden mit diesem Browserprofil sichtbar. Häkchen entfernen, um die lokale Kopie zu löschen.'
      : 'Nur auf privaten Geräten. Die letzte Ansicht mit Bildern, Plänen, Kontaktdaten, Verlauf, Preisen, Bewertungen und Links bleibt ohne Anmeldung für alle mit diesem Browserprofil sichtbar.';
  }
  function welcome(visible){
    $('welcome').hidden=!visible;
    $('nav').hidden=visible;
    $('rating-settings').hidden=visible;
    $('app').hidden=visible;
    $('sheets-connect').hidden=visible||isDatabase();
    fastOption(visible);
    if(visible){
      $('welcome-table').href=tableURL(config.sheet)+'/edit';
      $('welcome-art').innerHTML=art({type:'Haus'});
      message('Tabelle ausgewählt · Anmeldung erforderlich');
    }
  }
  function status(){
    if(!latest||!isDatabase())return;
    const fresh=liveMode==='google'&&expires>Date.now();
    const label=(fresh?'Google Sheets':'Letzter Stand')+' · '+dateText(latest.time);
    $('sheets-refresh').textContent=fresh?'Aktualisieren':'Google verbinden';
    const note=draftChanges?' · Änderungen nur hier · Aktualisierung pausiert':fresh?' · Daten geladen':' · zum Aktualisieren verbinden';
    const oldSnapshot=!fresh&&!latest.tables.some(t=>t[0]?.includes('Bild_ID'));
    message(label+note+(latest.withoutImages?' · Schnellstart ohne Bilder':oldSnapshot?' · Bilder nach dem Verbinden verfügbar':''),false,fresh?'fresh':'local');
  }
  function fallBack(){
    token='';expires=0;clearTimeout(expiryTimer);
    if(isDatabase()){liveMode='snapshot';status()}
  }
  function watchExpiry(){
    clearTimeout(expiryTimer);
    expiryTimer=setTimeout(()=>{if(Date.now()>=expires)fallBack();else watchExpiry()},Math.max(1,expires-Date.now()));
  }
  function show(mapped,mode,preserve=false){
    if(!preserve)resetNavigation(mode==='snapshot'?mapped.favorites:[]);
    liveMode=mode;welcome(false);draftChanges=false;
    data=mapped.result.map(stages.apply);prefs=mapped.newPrefs;names=mapped.names;
    sheetWrite.bind(isDatabase()?config:null,loadGIS);
    const shared=priceSync.bind(isDatabase()?config:null,latest?.tables||[],mode,saveView,async()=>{
      const res=token?await homeSheets.prices(config.sheet,token):await homeSheets.request(session,'prices');
      if(res.status!==200)throw Error(String(res.status));
      return res.rows;
    },loadGIS);
    valuation.bind(isDatabase()?config.sheet:null,mode,shared);
    ratings.bind(config,latest?.tables||[],mode);
    scout.bind(isDatabase()?config:null,token,mode,session,loadGIS);
    const checks=visitSync.bind(isDatabase()?config:null,latest?.tables||[],mode,saveView,async()=>{
      const res=token?await homeSheets.checks(config.sheet,token):await homeSheets.request(session,'checks');
      if(res.status!==200)throw Error(String(res.status));
      return res.rows;
    },loadGIS);
    visits.bind(isDatabase()?config.sheet:'',checks);
    dossier.bind(isDatabase()?config:null,latest?.tables,saveView,async()=>token?homeSheets.events(config.sheet,token):homeSheets.request(session,'events'));
    $('sheets-refresh').hidden=!isDatabase();
    $('sheets-disconnect').hidden=!mode;
    $('open-table').hidden=!isDatabase();
    if(isDatabase())$('open-table').href=tableURL(config.sheet)+'/edit';
    else $('open-table').removeAttribute('href');
    document.body.classList.toggle('private',!!mode);
    if(preserve){
      favorites=new Set([...favorites].filter(k=>data.some(o=>o.id===k)));
      selected=new Set([...selected].filter(k=>data.some(o=>o.id===k)));
      if(phase!=='Alle'&&!data.some(o=>stages.fits(o,phase)))phase='Alle';
      rememberPosition();render();restorePosition();
    }else{
      $('editor').close();$('editor').replaceChildren();$('sheets-config').close();
      selected=compareView.initial(data);filter='';phase='Alle';person='Person A';id=null;
      go('Übersicht',true);
    }
    status();
  }
  function stop(){
    sheetWrite.clear();
    login=0;++generation;controller?.abort();token='';expires=0;client=null;busy=false;
    clearTimeout(expiryTimer);
  }
  function disconnect(fromStorage=false){
    stop();
    const cleared=fromStorage||clearView();
    session=null;keep.checked=false;latest=null;
    show(localData(),false);
    message(cleared?'Vorschau mit Beispieldaten':'Lokale Kopie konnte nicht gelöscht werden. Bitte Websitedaten entfernen.',!cleared);
  }
  window.addEventListener('fh-ratings-restore',()=>{
    if(!isDatabase()||!latest)return;
    const mapped=convert(latest.tables);
    prefs=mapped.newPrefs;
    for(const o of data){
      const raw=mapped.result.find(a=>a.id===o.id);
      if(raw)o.scores=raw.scores;
    }
    ratings.bind(config,latest.tables,liveMode);render();
  });
  window.addEventListener('fh-draft',status);
  window.addEventListener('fh-scout-promoted',()=>refresh(true));
  window.addEventListener('fh-favorite',()=>{
    if(isDatabase()&&keep.checked&&latest&&!saveView())message('Merkliste konnte nicht gespeichert werden.',true);
  });
  keep.onchange=()=>{
    if(keep.checked){
      homeSheets.prepare();
      if(latest&&!saveView())message('Schnellstart konnte nicht gespeichert werden. Browserspeicher prüfen.',true);
    }else{
      if(!clearView())message('Lokale Kopie konnte nicht gelöscht werden. Bitte Websitedaten entfernen.',true);
      if(!token&&latest){disconnect();return}
    }
    fastOption(!$('welcome').hidden);
  };
  $('welcome-demo').onclick=()=>{stop();keep.checked=false;welcome(false);message('Vorschau mit Beispieldaten')};
  function promptRefresh(){
    return !draftChanges||confirm('Beim Aktualisieren gehen nicht gespeicherte Änderungen verloren. Fortfahren?');
  }
  async function refresh(auto=false,resume=false){
    if(login)return;
    if(!resume&&((!token&&!session)||expires<=Date.now())){
      fallBack();
      if(!auto)connect();
      return;
    }
    const current=++generation;
    controller?.abort();controller=new AbortController();
    busy=true;lastAttempt=Date.now();
    const activeRequest=controller;
    const timeout=setTimeout(()=>activeRequest.abort(),18000);
    if(!auto)message('Google Sheets wird gelesen …');
    try{
      ratings.reading();
      const result=token?await homeSheets.read(config.sheet,token,controller.signal):await homeSheets.request(session,'read');
      if(current!==generation)return;
      if(result.status===0||result.status===401){
        fallBack();
        if(!auto)message('Sitzung beendet. Bitte „Google verbinden“ antippen.',true);
        return;
      }
      if([403,404].includes(result.status)){
        disconnect();
        if(config.sheet)welcome(true);
        message(result.disabled?'Die Sheets API für dieses Projekt aktivieren.':result.status===403?'Kein Lesezugriff. Google-Konto und Freigabe prüfen.':'Tabelle nicht gefunden. Link und Google-Konto prüfen.',true);
        return;
      }
      if(result.status===400)throw Error('Tabellenstruktur prüfen. Ein benötigtes Blatt fehlt oder wurde umbenannt.');
      if(result.status!==200)throw Error('Google Sheets ist gerade nicht erreichbar.');
      if(result.until){expires=result.until;watchExpiry()}
      if(expires<=Date.now()){fallBack();return}
      if($('event-form').open||$('floor-view').open){status();return}
      if(auto&&(draftChanges||document.querySelector('#scout-dialog[open]')||$('gallery').open||$('sheets-config').open||document.activeElement?.matches('input:not([type=checkbox]),select,textarea'))){
        status();return;
      }
      const tables=compact(result.tables);
      const mapped=convert(tables);
      if(session && storedView()?.key!==session.key){disconnect(true);return}
      if(!session){
        const previous=storedView();
        if(previous){
          homeSheets.request(previous,'drop');
          try{localStorage.removeItem(snapshotKey)}catch{}
        }
      }
      try{localStorage.setItem(configKey,JSON.stringify(config))}catch{}
      const preserve=isDatabase();
      latest={tables,time:Date.now()};
      if(!preserve)favorites.clear();
      const stored=saveView();
      show(mapped,'google',preserve);
      if(!stored)message('Google Sheets geladen. Zu wenig Speicher für den Schnellstart.',true);
    }catch(e){
      if(current!==generation)return;
      const why=e.name==='AbortError'||e.name==='TypeError'?'Keine Verbindung zu Google Sheets.':e.message;
      message(why+(latest?' Letzter Stand · '+dateText(latest.time):' Bisherige Ansicht bleibt bestehen.'),true);
    }finally{
      clearTimeout(timeout);
      if(current===generation)busy=false;
    }
  }
  async function connect(choose=false){
    if(login||busy)return;
    if(!config.sheet){setup();return}
    if(keep.checked)homeSheets.prepare();
    const current=++generation;
    controller?.abort();busy=false;
    login=current;
    const finish=()=>{if(login===current)login=0};
    setTimeout(()=>{
      if(login===current){finish();++generation;message('Anmeldung nicht abgeschlossen. Bitte erneut verbinden.',true)}
    },120000);
    const known=same(readConfig(),config);
    let loading=false;
    try{
      if(!window.google?.accounts?.oauth2){
        loading=true;
        message('Google-Anmeldung wird geladen …');
        await loadGIS();loading=false;
      }
      if(generation!==current)return;

      client=google.accounts.oauth2.initTokenClient({client_id:config.client,scope,include_granted_scopes:false,
        callback:r=>{
          finish();if(current!==generation)return;
          if(r.error){message(handleError(r.error),true);return}
          if(!r.access_token||!google.accounts.oauth2.hasGrantedAllScopes(r,scope)){message('Leseberechtigung fehlt. Ansicht unverändert.',true);return}
          const ttl=Number(r.expires_in);
          if(!Number.isFinite(ttl)||ttl<=0){message('Anmeldung abgelaufen. Bitte erneut verbinden.',true);return}
          sheetWrite.clear();
          token=r.access_token;expires=Date.now()+Math.min(ttl*1000,3600000);
          watchExpiry();refresh();
        },error_callback:e=>{finish();if(current===generation)message(handleError(e.type),true)}});
      message('Google-Anmeldung ausstehend …');
      client.requestAccessToken({prompt:choose||!known?'select_account':''});
    }catch(e){finish();if(current===generation)message(loading?'Google-Anmeldung nicht geladen. Netzwerk und Browser-Einstellungen prüfen.':'Google-Anmeldung fehlgeschlagen. Verbindung und Client-ID prüfen.',true)}
  }
  function updateExport(){
    const sid=sheetId($('sheet-url').value);
    $('sheet-export').hidden=!sid;
    if(sid)$('sheet-export').href=tableURL(sid)+'/export?format=xlsx';
  }
  function setup(){
    $('config-error').textContent='';
    $('oauth-client').value=config.client;
    $('sheet-url').value=config.sheet?tableURL(config.sheet)+'/edit':'';
    $('setup-steps').open=false;
    $('forget-config').hidden=!config.sheet;
    updateExport();$('sheets-config').showModal();$('sheets-config').scrollTop=0;

  }
  $('copy-origin').onclick=async()=>{
    try{
      await navigator.clipboard.writeText($('origin-text').textContent);
      $('copy-origin').textContent='Kopiert';
    }catch{
      const range=document.createRange();range.selectNodeContents($('origin-text'));
      const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
      $('copy-origin').textContent='Markiert';
    }
  };
  $('forget-config').onclick=()=>{
    if(!confirm('Diese Verbindung und alle dafür im Browser gespeicherten Wertungen, Gewichte, lokalen Entwürfe und Häkchen löschen? Geteilte Preisangaben und Häkchen in Google Sheets bleiben erhalten. Auch nicht synchronisierte Werte gehen verloren.'))return;
    if(!scout.forget(config.sheet)||!dossier.forget(config.sheet)||!priceSync.forget(config.sheet)||!valuation.forget(config.sheet)||!visits.forget(config.sheet)||!ratings.forget(config.sheet)){alert('Lokale Werte konnten nicht gelöscht werden. Bitte Websitedaten prüfen.');return}
    stop();config.client=defaultClient;config.sheet='';
    try{localStorage.removeItem(configKey)}catch{}
    $('welcome-table').removeAttribute('href');
    $('oauth-client').value=defaultClient;$('sheet-url').value='';$('sheet-export').removeAttribute('href');
    $('open-table').removeAttribute('href');
    disconnect();$('sheets-config').close();
  };
  $('oauth-client').value=config.client||'';
  const sid=config.sheet;
  $('sheet-url').value=sid?tableURL(sid)+'/edit':'';
  $('sheet-url').oninput=updateExport;
  $('oauth-client').onfocus=()=>loadGIS().catch(()=>{});
  $('welcome-connect').onclick=()=>connect();
  $('sheets-connect').onclick=()=>connect();
  $('sheets-refresh').onclick=()=>{if(promptRefresh())return refresh()};
  $('sheets-disconnect').onclick=()=>disconnect();
  $('sheets-settings').onclick=setup;
  $('sheets-cancel').onclick=()=>$('sheets-config').close();
  $('sheets-config-form').onsubmit=e=>{
    e.preventDefault();const clientId=$('oauth-client').value.trim(),sid=sheetId($('sheet-url').value);
    if(!sid){configError('Bitte den vollständigen Link zur Google-Tabelle einfügen.');return}
    if(!validClient(clientId)){$('setup-steps').open=true;configError('Bitte ausschließlich die Web-Client-ID mit der Endung .apps.googleusercontent.com eintragen.');return}
    if(!promptRefresh())return;
    if(liveMode||session)disconnect();else if(login)stop();
    Object.assign(config,{client:clientId,sheet:sid});
    if(!$('welcome').hidden)$('welcome-table').href=tableURL(sid)+'/edit';
    $('sheets-config').close();connect(true);
  };
  $('pick-file').onclick=()=>$('xlsx').click();
  $('xlsx').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    const current=++generation;
    try{
      const mapped=convert(await workbook(file));
      if(current!==generation||!$('sheets-config').open)return;
      if(!promptRefresh())return;
      if(isDatabase())disconnect();else stop();
      keep.checked=false;show(mapped,'file');message('Excel · lokale Ansicht · nur lesen');
    }catch(e){$('config-error').textContent=e.message||'Datei konnte nicht gelesen werden.'}
  };

  function onReturn(){
    if($('event-form').open||$('floor-view').open||document.hidden||!isDatabase()||busy||$('sheets-config').open)return;
    if(expires<=Date.now()){fallBack();return}
    if(draftChanges){status();return}
    if(Date.now()-lastAttempt>=60000)refresh(true);
  }
  document.addEventListener('visibilitychange',onReturn);
  window.addEventListener('online',()=>{lastAttempt=0;onReturn()});
  window.addEventListener('pageshow',e=>{
    if(!e.persisted)return;
    if(session&&session.key!==storedView()?.key)disconnect(true);
    else onReturn();
  });
  window.addEventListener('storage',e=>{
    if(e.key===snapshotKey||e.key===null){
      if(session&&session.key!==storedView()?.key)disconnect(true);
    }
    if(e.key===configKey&&!e.newValue){
      config.sheet='';config.client=defaultClient;disconnect(true);
    }
  });
  setInterval(onReturn,300000);
  if(config.sheet){
    const cached=storedView();
    if(cached&&same(cached,config)&&same(saved,config)){
      try{
        const mapped=convert(cached.tables);
        session={...config,key:cached.key};keep.checked=true;
        latest={time:cached.time,tables:cached.tables};
        mapped.favorites=cached.favorites;show(mapped,'snapshot');
        // One attempt with an existing worker, never a popup on page load.
        refresh(true,true);
      }catch{clearView();latest=null;welcome(true)}
    }else welcome(true);
    loadGIS().catch(()=>{});
  }
})();


