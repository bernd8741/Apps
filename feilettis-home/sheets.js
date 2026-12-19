(function sheetsIntegration(){
  const scope='https://www.googleapis.com/auth/spreadsheets.readonly';
  let token='', expires=0, client=null, gisPromise=null, lastConfig={};
  const configKey='fh-sheets-config-v1';
  const $=id=>document.getElementById(id);
  const readConfig=()=>{try{return JSON.parse(localStorage.getItem(configKey)||'{}')}catch(e){return {}}};
  const message=(s,error=false)=>{const el=$('sheets-status');el.textContent=s;el.classList.toggle('error',error)};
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
    const t=s.trim();const m=t.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]+)/);
    return m?m[1]:/^[A-Za-z0-9_-]{20,}$/.test(t)?t:'';
  }
  let generation=0,controller=null;
  const config=readConfig()||{};
  const validClient=s=>/^\d+(?:-[a-zA-Z0-9_-]+)?\.apps\.googleusercontent\.com$/.test(s);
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
  let linked=sheetId(new URLSearchParams(location.hash.slice(1)).get('sheet')||'');
  if(linked)history.replaceState(null,'',location.pathname+location.search);
  const tableURL=sid=>'https://docs.google.com/spreadsheets/d/'+sid;
  function show(mapped,mode){
    $('editor').close();$('editor').replaceChildren();$('sheets-config').close();
    data=mapped.result;prefs=mapped.newPrefs;names=mapped.names;liveMode=mode;
    selected=new Set(data.slice(0,4).map(o=>o.id));filter='';phase='Alle';person='Person A';id=null;
    $('sheets-refresh').hidden=mode!=='google';
    $('sheets-disconnect').hidden=!mode;
    $('sheets-connect').hidden=mode==='google';
    $('open-table').hidden=mode!=='google';
    document.body.classList.toggle('private',!!mode);go('Übersicht');
  }
  function stop(){
    ++generation;controller?.abort();token='';expires=0;client=null;
  }
  function disconnect(){
    stop();
    show(localData(),false);message('Vorschau mit Beispieldaten');
  }
  async function refresh(){
    if(!token||Date.now()>=expires){connect();return}
    const current=++generation;
    controller?.abort();controller=new AbortController();
    message('Google Sheets wird gelesen …');
    try{
      const base='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(lastConfig.sheet);
      const pages=['Objekte','Angaben','Preise & Kosten','Indexdaten','Quellen','Plus & Minuspunkte','Risiken & Fragen','Mobilität','Bewertungen','Bewertungseinstellungen','Besichtigungen'];
      const q=new URLSearchParams({valueRenderOption:'UNFORMATTED_VALUE',dateTimeRenderOption:'FORMATTED_STRING'});
      for(const title of pages)q.append('ranges',"'"+title+"'!A:L");
      const res=await fetch(base+'/values:batchGet?'+q,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:controller.signal});
      if(current!==generation)return;
      if(!res.ok){
        if(res.status===403){
          const info=await res.json().catch(()=>({}));
          const disabled=info.error?.details?.some(d=>d.reason==='SERVICE_DISABLED');
          throw Error(disabled?'Die Sheets API für dieses Projekt aktivieren.':'Kein Lesezugriff. Google-Konto und Freigabe prüfen.');
        }
        if(res.status===404)throw Error('Tabelle nicht gefunden. Link und Google-Konto prüfen.');
        if(res.status===400)throw Error('Tabellenstruktur prüfen. Ein benötigtes Blatt fehlt oder wurde umbenannt.');
        if(res.status===401){token='';throw Error('Anmeldung abgelaufen. Erneut verbinden.')}
        throw Error('Tabelle nicht geladen ('+res.status+'). Zugriff, Tabellenblätter und API prüfen.');
      }
      const values=await res.json();
      if(current!==generation)return;
      const mapped=convert(values.valueRanges.map(x=>x.values||[]));
      $('open-table').href=tableURL(lastConfig.sheet)+'/edit';
      show(mapped,'google');
      message('Google Sheets · '+mapped.result.length+' Objekte · nur lesen · '+new Date().toLocaleTimeString('de-AT',{hour:'2-digit',minute:'2-digit'}));
    }catch(e){if(current===generation)message(e.message+' Bisherige Ansicht bleibt bestehen.',true)}
  }
  async function connect(){
    if(!config.client||!config.sheet||linked&&linked!==config.sheet&&!lastConfig.sheet){setup();return}
    const current=++generation;
    try{
      if(!window.google?.accounts?.oauth2){
        message('Google-Anmeldung wird geladen …');
        await loadGIS();
      }
      if(generation!==current)return;
      lastConfig={...config};
      client=google.accounts.oauth2.initTokenClient({client_id:config.client,scope,include_granted_scopes:false,
        callback:r=>{
          if(current!==generation)return;
          if(r.error){message(handleError(r.error),true);return}
          if(!r.access_token||!google.accounts.oauth2.hasGrantedAllScopes(r,scope)){message('Leseberechtigung fehlt. Ansicht unverändert.',true);return}
          token=r.access_token;expires=Date.now()+Number(r.expires_in||0)*1000;refresh();
        },error_callback:e=>{if(current===generation)message(handleError(e.type),true)}});
      message('Google-Anmeldung ausstehend …');
      client.requestAccessToken({prompt:'select_account'});
    }catch(e){if(current===generation)message('Google-Anmeldung fehlgeschlagen. Verbindung und Client-ID prüfen.',true)}
  }
  function updateExport(){
    const sid=sheetId($('sheet-url').value);
    $('sheet-export').hidden=!sid;
    if(sid)$('sheet-export').href=tableURL(sid)+'/export?format=xlsx';
  }
  function setup(){
    $('config-error').textContent='';
    $('setup-steps').open=!$('oauth-client').value;
    $('forget-config').hidden=!(config.client||config.sheet);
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
    stop();linked='';lastConfig={};delete config.client;delete config.sheet;
    try{localStorage.removeItem(configKey)}catch{}
    $('oauth-client').value='';$('sheet-url').value='';$('sheet-export').removeAttribute('href');
    $('open-table').removeAttribute('href');
    disconnect();$('sheets-config').close();
    message('Lokale Verbindung entfernt · Vorschau mit Beispieldaten');
  };
  $('oauth-client').value=config.client||'';
  const sid=linked||config.sheet;
  $('sheet-url').value=sid?tableURL(sid)+'/edit':'';
  $('sheet-url').oninput=updateExport;
  $('oauth-client').onfocus=()=>loadGIS().catch(()=>{});
  $('sheets-connect').onclick=connect;$('sheets-refresh').onclick=refresh;$('sheets-disconnect').onclick=disconnect;
  $('sheets-settings').onclick=setup;
  $('sheets-cancel').onclick=()=>$('sheets-config').close();
  $('sheets-config-form').onsubmit=e=>{
    e.preventDefault();const clientId=$('oauth-client').value.trim(),sid=sheetId($('sheet-url').value);
    if(!sid){configError('Bitte den vollständigen Link zur Google-Tabelle einfügen.');return}
    if(!validClient(clientId)){configError('Bitte ausschließlich die Web-Client-ID mit der Endung .apps.googleusercontent.com eintragen.');return}
    if(liveMode)disconnect();
    linked='';Object.assign(config,{client:clientId,sheet:sid});lastConfig={...config};
    try{localStorage.setItem(configKey,JSON.stringify(config))}catch{}
    $('sheets-config').close();connect();
  };
  $('pick-file').onclick=()=>$('xlsx').click();
  $('xlsx').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    const current=++generation;
    try{
      const mapped=convert(await workbook(file));
      if(current!==generation||!$('sheets-config').open)return;
      stop();show(mapped,'file');message('Excel · lokale Ansicht · nur lesen');
    }catch(e){$('config-error').textContent=e.message||'Datei konnte nicht gelesen werden.'}
  };
  if(config.client&&config.sheet){
    message('Vorschau · Zum Laden deiner Daten Google verbinden');
    loadGIS().catch(()=>{});
  }
  if(linked&&(!config.client||config.sheet!==linked))setup();
})();
