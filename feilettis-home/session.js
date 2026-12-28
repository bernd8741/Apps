// Shared by the page and its scoped, memory-only worker. No HTTP interception.
const homeSheets = (()=>{
  const tabs=['Objekte','Angaben','Preise & Kosten','Indexdaten','Quellen','Plus & Minuspunkte','Risiken & Fragen','Mobilität','Bewertungen','Bewertungseinstellungen','Besichtigungen'];
  const family='fh-read-v1';
  // Only retry reads. A timed-out append may already have reached Sheets.
  async function get(url,options){
    let result;
    try{
      result=await fetch(url,options);
      if(![408,429,500,502,503,504].includes(result.status))return result;
    }catch(err){
      if(!(err instanceof TypeError)||options.signal?.aborted||navigator.onLine===false)throw err;
    }
    const delay=Math.max(850,Number(result?.headers?.get('Retry-After')||0)*1000);
    if(delay>4000||!Number.isFinite(delay))return result;
    await new Promise(resolve=>setTimeout(resolve,delay+Math.random()*350));
    options.signal?.throwIfAborted();
    return fetch(url,options);
  }
  async function read(sheet,token,signal,images=true,extended=true,prices=true,market=true,checks=market){
    const q=new URLSearchParams({valueRenderOption:'UNFORMATTED_VALUE',dateTimeRenderOption:'FORMATTED_STRING'});
    for(const title of tabs)q.append('ranges',"'"+title+"'!A:L");
    if(images)q.append('ranges',"'Objektbilder'!A:H");
    const extra=["'Kontakte'!A:G","'Kontaktverlauf'!A:K","'Kaufprüfung'!A:G","'Grundrisse'!A:J"];
    if(prices)q.append('ranges',"'Preisvergleich'!A:G");
    if(extended)for(const range of extra)q.append('ranges',range);
    if(market)q.append('ranges',"'Angebotsvergleich'!A:G");
    if(checks)q.append('ranges',"'Besichtigungschecks'!A:G");
    const api='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(sheet);
    const res=await get(api+'/values:batchGet?'+q,{
      headers:{Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',redirect:'error',signal
    });
    // Older databases may not yet have the optional image sheet.
    if(res.status===400&&checks)return read(sheet,token,signal,images,extended,prices,market,false);
    if(res.status===400&&market)return read(sheet,token,signal,images,extended,prices,false);
    if(res.status===400&&prices)return read(sheet,token,signal,images,extended,false,false);
    if(res.status===400&&extended)return read(sheet,token,signal,images,false,false,false);
    if(images&&res.status===400)return read(sheet,token,signal,false,false,false,false);
    if(!res.ok){
      const disabled=res.status===403&&(await res.json().catch(()=>({}))).error?.details?.some(d=>d.reason==='SERVICE_DISABLED');
      return {status:res.status,disabled:!!disabled};
    }
    const values=await res.json();
    if(values.valueRanges?.length!==tabs.length+Number(checks)+Number(market)+Number(prices)+Number(images)+(extended?extra.length:0))throw Error('Unvollständige Antwort');
    return {status:200,tables:values.valueRanges.map(x=>x.values||[])};
  }

  const events=(sheet,token)=>prices(sheet,token,'events');
  const checks=(sheet,token)=>prices(sheet,token,true);
  async function prices(sheet,token,visit=false){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
    try{
      const response=await get('https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(sheet)+'/values/'+encodeURIComponent(visit==='events'?"'Kontaktverlauf'!A:K":visit?"'Besichtigungschecks'!A:G":"'Preisvergleich'!A:G")+'?valueRenderOption=UNFORMATTED_VALUE',
        {headers:{Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal});
      return {status:response.status,rows:response.ok?(await response.json()).values:[]};
    }finally{clearTimeout(timer)}
  }

  async function scoutData(sheet,token){
    const q=new URLSearchParams({valueRenderOption:'UNFORMATTED_VALUE',dateTimeRenderOption:'FORMATTED_STRING'});
    for(const tab of ['Suchtreffer','Suchfeedback','Suchprofil','Suchdetails','Prüfaufträge','Suchlauf','Suchsteuerung'])q.append('ranges',"'"+tab+"'!A:Z");
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
    try{
    const res=await get('https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(sheet)+'/values:batchGet?'+q,{signal:controller.signal,headers:{Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',redirect:'error'});
    return {status:res.status,tables:res.ok?(await res.json()).valueRanges.map(t=>t.values||[]):[]};
    }finally{clearTimeout(timer)}
  }
  // A warm worker can repeat this one read after navigation. Never return credentials.
  if(typeof document==='undefined'){
    let session=null;
    const root=new URL(self.registration.scope);
    self.addEventListener('message',e=>{
      const source=e.source,port=e.ports[0],m=e.data;
      if(!port||!source?.url||source.type!=='window'||source.frameType==='nested'||m?.family!==family)return;
      const url=new URL(source.url);
      if(url.origin!==root.origin||![root.pathname,root.pathname+'index.html'].includes(url.pathname))return;
      if(!m.key||!m.sheet||!m.client||!(/^[A-Za-z0-9_-]{20,}$/.test(m.sheet)))return;
      const matches=()=>session&&session.key===m.key&&session.sheet===m.sheet&&session.client===m.client;
      if(session&&session.until<=Date.now())session=null;
      if(m.action==='drop'){
        if(matches())session=null;
        port.postMessage({status:204});return;
      }
      if(m.action==='hold'){
        if(typeof m.token==='string'&&m.token&&m.until>Date.now()){
          session={key:m.key,sheet:m.sheet,client:m.client,token:m.token,until:Math.min(Date.now()+3600000,m.until)};
        }
        port.postMessage({status:204});return;
      }
      if(!['read','prices','checks','events','scout'].includes(m.action)||!matches()){port.postMessage({status:0});return}
      const original=session;
      e.waitUntil((m.action==='scout'?scoutData:m.action==='prices'?prices:m.action==='events'?events:m.action==='checks'?checks:read)(original.sheet,original.token).then(result=>{
        if(original!==session||original.until<=Date.now()){port.postMessage({status:0});return}
        if([401,403,404].includes(result.status))session=null;
        port.postMessage({...result,until:original.until});
      }).catch(()=>port.postMessage({status:-1})));
    });
    return;
  }
  let registration;
  async function request(target,action,auth={}){
    if(!target?.key||!window.isSecureContext||!navigator.serviceWorker)return {status:0};
    try{
      registration??=navigator.serviceWorker.register('./session.js?v=35',{scope:'./',updateViaCache:'none'});
      const reg=await registration;
      if(!reg.active&&action==='hold'){
        await Promise.race([navigator.serviceWorker.ready,new Promise(resolve=>setTimeout(resolve,3000))]);
      }
      const worker=reg.active;
      if(!worker||new URL(worker.scriptURL).pathname!==new URL('./session.js',location.href).pathname)return {status:0};
      return await new Promise(resolve=>{
        const channel=new MessageChannel();
        const finish=value=>{clearTimeout(timer);channel.port1.close();resolve(value)};
        const timer=setTimeout(()=>finish({status:-1}),18000);
        channel.port1.onmessage=e=>finish(e.data);
        worker.postMessage({family,action,key:target.key,client:target.client,sheet:target.sheet,...auth},[channel.port2]);
      });
    }catch{registration=null;return {status:0}}
  }
  // Prepare the worker before a user connects. Never load a third-party worker or cache HTTP responses.
  function prepare(){
    if(!window.isSecureContext||!navigator.serviceWorker)return;
    registration??=navigator.serviceWorker.register('./session.js?v=35',{scope:'./',updateViaCache:'none'});
    registration.catch(()=>{registration=null});
  }
  return {read,prices,checks,events,request,prepare,scoutData,get};
})();

