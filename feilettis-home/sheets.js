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
  function number(v){
    if(typeof v==='number')return Number.isFinite(v)?v:null;
    if(v==null||String(v).trim()==='')return null;
    let s=String(v).replace(/[^0-9,.\-]/g,'');
    if(!s||s==='-')return null;
    if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');
    else if(/^-?\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');
    const n=Number(s);return Number.isFinite(n)?n:null;
  }
  function records(rows){
    if(!rows?.length)return [];
    const hi=rows.findIndex(r=>r.some(c=>/_ID$/.test(String(c).trim())));
    if(hi<0)return [];
    const h=rows[hi].map(c=>String(c).trim());
    return rows.slice(hi+1).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]??'']).filter(([k])=>k)));
  }
  function convert(tables){
    const groups=tables.map(records);
    const objects=groups.find(g=>g.some(r=>r.Objekt_ID&&r.Anzeigename&&r.Objektart))||[];
    const facts=groups.find(g=>g.some(r=>r.Angabe_ID))||[];
    const prices=groups.find(g=>g.some(r=>r.Eintrag_ID&&r.Art))||[];
    const risks=groups.find(g=>g.some(r=>r.Risiko_ID))||[];
    const points=groups.find(g=>g.some(r=>r.Punkt_ID))||[];
    const routes=groups.find(g=>g.some(r=>r.Route_ID))||[];
    const scores=groups.find(g=>g.some(r=>r.Bewertung_ID))||[];
    const settings=groups.find(g=>g.some(r=>r.Einstellung_ID))||[];
    if(!objects.length)throw Error('Keine Objekttabelle mit Objekt_ID und Anzeigename gefunden.');
    const persons=[...new Set([...settings,...scores].map(r=>r.Person).filter(Boolean))].slice(0,2);
    const labels=['Person A','Person B'];
    const newPrefs={'Person A':[...weights],'Person B':[...weights]};
    for(const r of settings){
      const p=labels[persons.indexOf(r.Person)],i=cats.indexOf(r.Kategorie);
      const n=number(r['Persönliches Gewicht %']||r['Gewichtsvorschlag %']);
      if(p&&i>=0&&n!=null)newPrefs[p][i]=n<=1?n*100:n;
    }
    const result=objects.filter(r=>/^[RH]\d+$/.test(r.Objekt_ID)).map(r=>{
      const id=r.Objekt_ID;
      const f=facts.filter(x=>x.Objekt_ID===id);
      const val=(...names)=>number(f.find(x=>names.includes(x.Merkmal))?.Wert);
      const pp=prices.filter(x=>x.Objekt_ID===id).sort((a,b)=>String(b.Datum).localeCompare(String(a.Datum)));
      const price=number(pp.find(x=>/^(Inseratspreis|Vertraglicher Kaufpreis|Kaufpreis)$/i.test(x.Art))?.Betrag);
      const rr=risks.filter(x=>x.Objekt_ID===id);
      const rt=routes.filter(x=>x.Objekt_ID===id);
      const sc={};
      for(const x of scores.filter(x=>x.Objekt_ID===id)){
        const p=labels[persons.indexOf(x.Person)],i=cats.indexOf(x.Kategorie),n=number(x['Wertung 1–10']);
        if(p&&i>=0&&n>=1&&n<=10){sc[p]??={};sc[p][i]=n}
      }
      const st=r.Status==='Abgesagt'?'Ausgeschieden':r.Status;
      const knapp=rt.find(x=>/KNAPP/i.test(x.Ziel)&&/Auto/i.test(x.Verkehrsmittel)&&/Tür.zu.Tür/i.test(x['Abschnitt/Umfang']));
      const jako=rt.find(x=>/Jakominiplatz/i.test(x.Ziel)&&/Öff/i.test(x.Verkehrsmittel)&&/Tür.zu.Tür/i.test(x['Abschnitt/Umfang']));
      return {id,name:r.Anzeigename,type:r.Objektart,status:st,price,area:val('Wohnnutzfläche','Wohnfläche'),
        garden:val('Gartenanteil','Gartenfläche','Garten'),terrace:val('Terrasse'),knapp:number(knapp?.Minuten),jako:number(jako?.Minuten),
        fees:null,renovation:null,scores:sc,checks:{},source:'Google Sheets · Stand '+(r.Stand||'offen'),
        notes:points.filter(x=>x.Objekt_ID===id).map(x=>x.Beschreibung).join(' · '),
        risks:rr.map(x=>[x.Ampel,x.Thema,x['Befund/Unsicherheit']].filter(Boolean).join(' · ')),
        extra:{facts:f,prices:pp,risks:rr,routes:rt,points:points.filter(x=>x.Objekt_ID===id)}};
    });
    if(!result.length)throw Error('Keine gültigen Objekt-IDs gefunden.');
    return {result,newPrefs};
  }
  async function api(url){
    const r=await fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
    if(!r.ok)throw Error(r.status===401?'Anmeldung abgelaufen. Bitte erneut verbinden.':'Google Sheets meldet HTTP '+r.status+'. Zugriff und API-Freigabe prüfen.');
    return r.json();
  }
  async function refresh(){
    if(!token||Date.now()>=expires){token='';message('Bitte erneut mit Google verbinden.',true);return}
    message('Daten werden aus Google Sheets geladen …');
    try{
      const base='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(lastConfig.sheet);
      const meta=await api(base+'?fields=properties(title),sheets(properties(title))');
      const q=new URLSearchParams({valueRenderOption:'UNFORMATTED_VALUE',dateTimeRenderOption:'FORMATTED_STRING'});
      for(const sh of meta.sheets||[])q.append('ranges',"'"+sh.properties.title.replace(/'/g,"''")+"'");
      const values=await api(base+'/values:batchGet?'+q);
      const mapped=convert((values.valueRanges||[]).map(x=>x.values||[]));
      data=mapped.result;prefs=mapped.newPrefs;liveMode=true;selected=new Set(data.slice(0,4).map(o=>o.id));page='Übersicht';tab='Überblick';render();
      $('sheets-refresh').hidden=false;$('sheets-disconnect').hidden=false;
      message('Google Sheets verbunden · '+data.length+' Objekte · '+new Date().toLocaleTimeString('de-AT',{hour:'2-digit',minute:'2-digit'})+' · nur lesend · Änderungen nur in dieser Sitzung');
    }catch(e){message(e.message,true)}
  }
  async function connect(){
    const c=readConfig();
    if(!c.client||!c.sheet){$('sheets-config').showModal();return}
    lastConfig=c;
    if(!window.google?.accounts?.oauth2){
      message('Google-Anmeldung wird vorbereitet …');
      try{await loadGIS();message('Bitte „Google verbinden“ erneut drücken.')}catch(e){message(e.message,true)}
      return;
    }
    try{
      client=google.accounts.oauth2.initTokenClient({client_id:c.client,scope,include_granted_scopes:false,
        callback:async r=>{
          if(r.error){message('Google-Anmeldung nicht abgeschlossen.',true);return}
          if(!google.accounts.oauth2.hasGrantedAllScopes(r,scope)){message('Leseberechtigung fehlt.',true);return}
          token=r.access_token;expires=Date.now()+Number(r.expires_in||0)*1000;await refresh();
        },error_callback:()=>message('Anmeldefenster geschlossen oder blockiert.',true)});
      client.requestAccessToken({prompt:''});
    }catch(e){message('Anmeldung fehlgeschlagen. OAuth-Konfiguration prüfen.',true)}
  }
  function disconnect(){
    token='';expires=0;client=null;liveMode=false;
    data=clone(seed);prefs={'Person A':[...weights],'Person B':[...weights]};
    try{const local=JSON.parse(localStorage.getItem('fh-demo-v1')||'null');if(local?.data){data=local.data;prefs=local.prefs||prefs}}catch(e){}
    selected=new Set(data.slice(0,4).map(o=>o.id));page='Übersicht';render();
    $('sheets-refresh').hidden=true;$('sheets-disconnect').hidden=true;message('Getrennt · lokale Vorschau');
  }
  document.addEventListener('DOMContentLoaded',()=>{
    const c=readConfig();$('oauth-client').value=c.client||'';$('sheet-url').value=c.sheet||'';
    $('sheets-connect').onclick=connect;$('sheets-refresh').onclick=refresh;$('sheets-disconnect').onclick=disconnect;
    $('sheets-settings').onclick=()=>$('sheets-config').showModal();
    $('sheets-cancel').onclick=()=>$('sheets-config').close();
    $('sheets-config-form').onsubmit=e=>{
      e.preventDefault();const clientId=$('oauth-client').value.trim(),sid=sheetId($('sheet-url').value);
      if(!/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId)||!sid){$('config-error').textContent='Bitte gültige Web-Client-ID und Tabellen-URL eingeben.';return}
      localStorage.setItem(configKey,JSON.stringify({client:clientId,sheet:sid}));
      $('config-error').textContent='';$('sheets-config').close();message('Konfiguration gespeichert. Google verbinden drücken.');
      loadGIS().catch(e=>message(e.message,true));
    };
    const previousDetail=detail;
    detail=function(app){
      previousDetail(app);
      if(!liveMode||tab!=='Überblick')return;
      const o=data.find(x=>x.id===id),b=$('detailbody');if(!o?.extra||!b)return;
      const box=document.createElement('section');box.className='source-details';
      const rows=o.extra.facts||[];
      box.innerHTML='<h3>Angaben aus der Datenbank</h3><div class="table-wrap"><table><thead><tr><th>Merkmal</th><th>Wert</th><th>Stand</th></tr></thead><tbody>'+
        rows.map(r=>'<tr><td>'+esc(r.Merkmal)+'</td><td>'+esc(r.Wert)+(r.Einheit?' '+esc(r.Einheit):'')+'</td><td>'+esc(r.Datenstatus||'Offen')+'</td></tr>').join('')+
        '</tbody></table></div>';
      b.appendChild(box);
    };
  });
})();
