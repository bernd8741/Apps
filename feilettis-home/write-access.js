// One short-lived Sheets write grant per tab. Never put it in storage or the read session.
const sheetWrite=(()=>{
  const scope='https://www.googleapis.com/auth/spreadsheets';
  const listeners=new Set();
  let grant=null,waiting=null,choose=false;
  const same=(a,b)=>a&&b&&a.sheet===b.sheet&&a.client===b.client;
  const current=s=>same(s,grant)&&grant.until>Date.now()?grant:null;
  const valid=(s,token)=>!!token&&current(s)?.access_token===token;
  function notify(){for(const f of listeners)f()}
  function clear(){
    grant=null;choose=false;
    waiting?.fail({type:'cancelled'});
    notify();
  }
  function check(response,token){
    if([401,403].includes(response.status)&&token&&token===grant?.access_token){
      grant=null;choose=response.status===403;notify();
    }
  }
  function authorize(s,handler){
    const cached=current(s);
    if(cached){handler.callback(cached);return}
    if(waiting){
      if(same(waiting,s))waiting.handlers.push(handler);
      else handler.error_callback({type:'different_account'});
      return;
    }
    const job=waiting={sheet:s.sheet,client:s.client,handlers:[handler]};
    const finish=(success,value)=>{
      if(waiting!==job)return;
      waiting=null;clearTimeout(job.timer);
      for(const h of job.handlers){
        try{if(success)h.callback(value);else h.error_callback(value)}
        catch{h.error_callback({type:'callback_error'})}
      }
    };
    job.fail=err=>finish(false,err);
    job.timer=setTimeout(()=>job.fail({type:'timeout'}),90000);
    try{
      const auth=window.google.accounts.oauth2;
      const client=auth.initTokenClient({client_id:s.client,scope,include_granted_scopes:false,
        error_callback:job.fail,callback:r=>{
          if(waiting!==job)return;
          const ttl=Number(r.expires_in);
          if(!r.access_token||r.error||!Number.isFinite(ttl)||ttl<=30||!auth.hasGrantedAllScopes(r,scope)){
            job.fail({type:'missing_scope'});return;
          }
          grant={client:job.client,sheet:job.sheet,access_token:r.access_token,until:Date.now()+Math.min(ttl,3600)*1000-30000};
          choose=false;
          finish(true,grant);
          notify();
        }});
      client.requestAccessToken({prompt:choose?'select_account':''});
    }catch{job.fail({type:'unavailable'})}
  }
  return {authorize,valid,check,current,clear,onChange:f=>listeners.add(f)};
})();
