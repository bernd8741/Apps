// Private content comes from the current workbook only.
const dossier=(()=>{
  let source=null,book=[],cache,editing=null;
  const fields=['Verlauf_ID','Objekt_ID','Datum','Uhrzeit','Kanal','Richtung','Kurztext','Kontaktstatus','Nächster Schritt','Quelle_Link','Kontakt_ID'];
  const date=d=>esc(String(d||'').replace(/^(\d{4})-(\d\d)-(\d\d)$/,'$3.$2.$1'));
  const time=t=>[date(t.Datum),esc(t.Uhrzeit)].filter(Boolean).join(' · ');
  function url(v){
    try{const u=new URL(String(v));return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}
  }
  function bind(config,tables,saveView,readEvents){
    if(source?.sheet!==config?.sheet||source?.client!==config?.client||!config){
      editing?.abort();editing=null;
      for(const name of ['floor-view','event-form']){
        const el=$id(name);if(el.open)el.close();el.replaceChildren();
      }
      source=config?{sheet:config.sheet,client:config.client,queue:[]}:null;
      if(source)try{
        source.queue=JSON.parse(localStorage.getItem(storage(source))||'[]').filter(x=>Array.isArray(x.row)&&x.row.length===fields.length&&/^V-/.test(x.row[0]));
      }catch{source.storageFailed=true}
    }
    book=tables||[];cache=saveView;
    if(source){
      source.read=readEvents;
      previewPending();
      if(source.queue.length)sync();
    }
    notice();
  }
  function report(o){
    if(!liveMode)return '';
    let latest;
    for(const row of o.extra?.reviews||[]){
      const title=String(row.Modul||'').trim();
      const summary=title ? /^(?:10(?![\p{L}\d])|Gesamt(?:bericht|bewertung)\b)/iu.test(title)
                          : /-10$/.test(row.Prüfung_ID);
      if(!summary||!url(row.Prüfbericht_Link))continue;
      if(!latest||String(row.Prüfdatum||'')>=String(latest.Prüfdatum||''))latest=row;
    }
    if(!latest)return '';
    const meta=[esc(latest.Einordnung||''),date(latest.Prüfdatum)].filter(Boolean).join(' · ');
    return `<a class="visit-report overview-report" href="${esc(url(latest.Prüfbericht_Link))}" target="_blank" rel="noopener noreferrer">
      <strong>Gesamtbericht öffnen ↗</strong>${meta?'<small>'+meta+'</small>':''}</a>`;
  }
  function review(o){
    if(!liveMode)return '';
    const votes=profiles.map((p,i)=>{
      const s=score(o,p);
      return `<button onclick="person='${p}';chooseTab('Bewertungen')"><small>${esc(names[i])}</small><b>${s?num(Math.round(s.value*10)/10)+' / 10':'Bewerten →'}</b>${s?'<small>'+Math.round(s.coverage*100)+' % erfasst</small>':''}</button>`;
    }).join('');
    return `<section class="review-box"><h3>Eure Bewertungen</h3><div class="case-votes">${votes}</div></section>`;
  }
  function images(o){
    return [...(o.extra?.plans||[])].sort((a,b)=>Number(a.Reihenfolge)-Number(b.Reihenfolge)).map(p=>{
      const s=[p.JPEG_1,p.JPEG_2,p.JPEG_3,p.JPEG_4].join('');
      return {title:p.Ebene||'Grundriss',note:p.Planstand||'',file:url(p.Original_Link),
        src:s.length<=184000&&/^\/9j\/[a-zA-Z0-9+/]+=*$/.test(s)?'data:image/jpeg;base64,'+s:''};
    });
  }
  function plans(o){
    if(!liveMode)return '';
    const list=images(o);
    return `<section id="floor-plans" class="panel floor-section"><div class="case-title"><h2>Grundriss${list.length>1?'e':''}</h2>${list.some(p=>p.src)?'<small>Zum Vergrößern antippen</small>':''}</div>
    ${list.length?'<div class="floor-grid">'+list.map((p,i)=>`<figure>
      ${p.src?`<button aria-label="${esc(p.title)} vergrößern" onclick="dossier.view(obj().id,${i})"><img src="${p.src}" alt="${esc(p.title)}" loading="lazy"></button>`:'<p>Vorschau fehlt. Bei Bedarf Google aktualisieren.</p>'}
      <figcaption><b>${esc(p.title)}</b><p>${esc(p.note)}</p>${link(p.file,'Original öffnen')}</figcaption></figure>`).join('')+'</div>':'<p class="muted">Noch kein Grundriss hinterlegt.</p>'+link(url(o.folder),'Objektordner öffnen')}
    </section>`;
  }
  function view(key,index,restore=false){
    const o=data.find(a=>a.id===key);if(!o||!liveMode)return;
    const all=images(o),p=all[index];if(!p?.src)return;
    const dialog=$id('floor-view');
    if(!restore){rememberPosition();history.pushState({...history.state,plan:key,index},'')}
    const close=()=>{if(history.state?.plan)history.back();else dialog.close()};
    dialog.innerHTML=`<div class="case-title"><b>${esc(p.title)}</b><button aria-label="Schließen" class="round">${icon('close')}</button></div>
      <div class="plan-controls">${all.map((a,i)=>a.src?`<button aria-pressed="${i===index}" data-plan="${i}">${esc(a.title.split(' · ')[0])}</button>`:'').join('')}<button id="enlarge">2× Zoom</button>${link(p.file,'Original')}</div>
      <div class="drawing"><img src="${p.src}" alt="${esc(p.title)}"></div><small>${esc(p.note)}</small>`;
    dialog.querySelector('.round').onclick=close;
    dialog.oncancel=e=>{e.preventDefault();close()};
    dialog.querySelectorAll('[data-plan]').forEach(btn=>btn.onclick=()=>{
      const i=Number(btn.dataset.plan);history.replaceState({...history.state,index:i},'');view(key,i,true);
    });
    $id('enlarge').onclick=()=>{$id('enlarge').textContent=dialog.querySelector('.drawing').classList.toggle('zoom')?'Einpassen':'2× Zoom'};
    if(!dialog.open)dialog.showModal();
  }
  function card(c){
    const phone=String(c.Telefon||'').replace(/[ ()-]/g,''),mail=String(c['E-Mail']||'').trim();
    return `<div class="contact-card"><div><strong>${esc(c.Kontaktname)}</strong><small>${esc([c.Rolle,c.Firma].filter(Boolean).join(' · '))}</small></div>
      <div class="contact-actions">${/^\+?\d{5,17}$/.test(phone)?`<a href="tel:${phone}">${esc(c.Telefon)}</a>`:esc(c.Telefon)}
      ${/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(mail)?`<a href="mailto:${esc(mail)}">${esc(mail)}</a>`:esc(mail)}</div></div>`;
  }
  function contact(o){
    const x=o.extra||{},contacts=x.contacts||[],appointments=x.visits||[];
    const entries=[...(x.events||[])].reverse().concat(appointments.map(t=>({...t,Kanal:'Besichtigung',Kurztext:t.Terminstatus||'Termin',Quelle_Link:t.Bericht_Link,Kontaktstatus:/abgesagt|storniert/i.test(t.Terminstatus)?'Termin abgesagt':t.Bericht_Link||/durchgeführt/i.test(t.Terminstatus)?'Besichtigt':/nicht bestätigt|angefragt/i.test(t.Terminstatus)?'Termin angefragt':'Termin vereinbart'})));
    entries.sort((a,b)=>[b.Datum,b.Uhrzeit].join(' ').localeCompare([a.Datum,a.Uhrzeit].join(' ')));
    const ref=o.status==='Referenz',last=entries.find(e=>e.Kanal!=='Objektstatus'&&e.Kontaktstatus);
    const status=archived(o)&&(!last||last.Termin_ID)?o.status:last?.Kontaktstatus||(ref?'Referenz':entries.some(e=>e.Kanal!=='Objektstatus')?'Kontakt aufgenommen':'Noch kein Kontakt erfasst');
    const next=/abgesagt|abgeschlossen/i.test(status)?'':entries.find(e=>e.Kanal!=='Objektstatus'&&(e['Nächster Schritt']||e.Kontaktstatus))?.['Nächster Schritt'];
    const canAdd=source&&book.some(t=>t[0]?.includes('Verlauf_ID'));
    const timeline=entries.map(e=>{
      const c=contacts.find(p=>p.Kontakt_ID===e.Kontakt_ID);
      const what=[e.Kanal,e.Richtung,contacts.length>1&&c?.Kontaktname].filter(Boolean).join(' · ');
      return `<li><small>${time(e)}</small><b>${esc(what)}</b><p>${esc(e.Kurztext)}</p>${link(url(e.Quelle_Link),e.Termin_ID?'Bericht':String(e.Quelle_Link).includes('mail.google.com/')?'Zur E-Mail':'Quelle')}</li>`;
    }).join('');
    return `<div class="case-wrap"><section class="contact-head"><div class="case-title"><h2>Kontakt &amp; Termine</h2><span class="case-badge">${esc(status)}</span></div>
      ${next?'<p><b>Nächster Schritt</b> · '+esc(next)+'</p>':''}
      ${contacts.length?contacts.map(card).join(''):'<p class="muted">'+(ref?'Eigene Wohnung · kein Kaufkontakt erforderlich.':'Noch keine Ansprechperson hinterlegt.')+'</p>'}
      <div class="case-actions">${canAdd?'<button class="primary" onclick="dossier.add()">+ Eintrag</button>':''}
      ${!ref||appointments.length?'<button onclick="dossier.jump()">Zur Besichtigung ↓</button>':''}</div></section>
      ${timeline?`<details class="chronicle" ${archived(o)?'open':''}><summary>Verlauf · ${entries.length} Einträge</summary><ol>${timeline}</ol></details>`:ref?'':'<p class="muted">Noch kein Verlauf erfasst.</p>'}
      ${ref&&!appointments.length&&!visits.reports(o)?'':`<section id="appointment">${visits.render(o)}</section>`}</div>`;
  }
  function jump(section='appointment'){
    const anchor=$id(section);if(!anchor)return;
    const y=anchor.getBoundingClientRect().top+window.scrollY-(document.querySelector('.switcher')?.offsetHeight||0)-12;
    window.scrollTo(0,y);
  }

  const storage=s=>'fh-event-draft-v1:'+s.sheet;
  function forget(sheet){
    try{localStorage.removeItem(storage({sheet}));return true}catch{return false}
  }
  function keep(s){
    try{
      if(s.queue.length)localStorage.setItem(storage(s),JSON.stringify(s.queue));
      else localStorage.removeItem(storage(s));
      s.storageFailed=false;
    }catch{s.storageFailed=true}
    notice();
  }
  function notice(){
    const s=source,el=$id('event-notice');
    if(!el)return;
    const item=s?.queue[0];
    el.hidden=!item;
    if(!item){el.innerHTML='';return}
    const prefix=esc(item.row[1])+' · '+(s.storageFailed?'Nur im Arbeitsspeicher. ':'');
    if(item.conflict){
      el.innerHTML=prefix+'Status gleichzeitig geändert. <button onclick="dossier.resolve(false)">Tabelle · '+esc(item.conflict.status)+'</button> <button onclick="dossier.resolve(true)">Mein Entwurf · '+esc(item.row[7])+'</button>';
      return;
    }
    el.innerHTML=prefix+(s.busy?'Abgleich läuft …':!sheetWrite.current(s)?'Änderung ausstehend. <button onclick="sheetWrite.renew()">Google freigeben</button>':
      esc(s.problem||'Änderung ausstehend.')+' <button onclick="dossier.sync()">Erneut versuchen</button>');
  }
  function previewPending(){
    for(const {row} of source.queue){
      const o=data.find(o=>o.id===row[1]);
      if(o&&row[4]==='Objektstatus')o.status=stages.normalize(row[7]);
    }
  }
  function enqueue(row,o){
    const s=source;
    const previous=s.queue.filter(x=>x.row[1]===o.id&&x.row[4]==='Objektstatus').at(-1);
    s.queue.push({row,base:previous?.row[0]||stages.last(o.extra.events,o.id)?.Verlauf_ID||''});
    keep(s);previewPending();
    if(row[4]==='Objektstatus')stages.changed(o);
    if(sheetWrite.current(s))sync();else sheetWrite.renew();
  }
  function stage(o,next){
    if(!source||!book.some(t=>t[0]?.includes('Verlauf_ID'))){alert('Bitte Kontaktverlauf laden.');return}
    const now=new Date(),date=new Date(+now-now.getTimezoneOffset()*60000).toISOString();
    enqueue(['V-'+crypto.randomUUID(),o.id,date.slice(0,10),date.slice(11,16),'Objektstatus','Intern',o.status+' → '+next,next,'','',''],o);
  }
  function resolve(mine){
    const s=source,item=s?.queue[0];
    if(!item?.conflict||s.busy)return;
    const {id,status}=item.conflict;
    if(mine){item.base=id;item.row[6]=status+' → '+item.row[7];delete item.conflict}
    else{
      s.queue.shift();
      for(const x of s.queue)if(x.base===item.row[0])x.base=id;
      const o=data.find(o=>o.id===item.row[1]);if(o)o.status=status;
    }
    keep(s);previewPending();render();sync();
  }
  function accept(rows){
    const i=book.findIndex(t=>t[0]?.includes('Verlauf_ID'));
    if(i<0||JSON.stringify(book[i])===JSON.stringify(rows))return;
    book[i]=rows;
    const events=records(rows);
    for(const o of data){
      o.extra.events=events.filter(r=>r.Objekt_ID===o.id);
      stages.apply(o);
    }
    previewPending();cache();
    if(!document.activeElement?.matches('input,textarea,select')||page==='Vergleich'||page==='Übersicht')render();
    else{compareView.layout();nav()}
  }
  async function sync(poll=false){
    const s=source;
    if(!s||s.busy||s.queue[0]?.conflict||(!s.queue.length&&!poll))return;
    const token=sheetWrite.current(s)?.access_token;
    if(!token&&s.queue.length){notice();return}
    s.busy=true;s.problem='';notice();
    const abort=editing=new AbortController(),timeout=setTimeout(()=>abort.abort(),20000);
    const base='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(s.sheet)+'/values/'+encodeURIComponent("'Kontaktverlauf'!A:K");
    const request=async row=>{
      if(!token)return s.read();
      if(!sheetWrite.valid(s,token)||source!==s)throw Error();
      const res=await fetch(base+(row?':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS':'?valueRenderOption=UNFORMATTED_VALUE'),{
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},cache:'no-store',credentials:'omit',redirect:'error',signal:abort.signal,
        ...(row?{method:'POST',body:JSON.stringify({values:[row]})}:{})});
      sheetWrite.check(res,token);
      if(!res.ok)throw Error();
      return {status:200,rows:(await res.json()).values};
    };
    const read=async()=>{
      const res=await request();
      if(res.status!==200||!fields.every((k,i)=>res.rows?.[0]?.[i]===k))throw Error();
      return res.rows;
    };
    try{
      let rows=await read();
      while(s===source&&s.queue.length&&token){
        const item=s.queue[0],{row}=item;
        let stored=rows.find(r=>r[0]===row[0]);
        if(!stored){
          if(row[4]==='Objektstatus'){
            const last=stages.last(records(rows),row[1]);
            if((last?.Verlauf_ID||'')!==item.base){
              item.conflict={id:last?.Verlauf_ID||'',status:last?.Kontaktstatus||'Offen'};keep(s);break;
            }
          }
          await request(row);
          rows=await read();
          if(s!==source)return;
          stored=rows.find(r=>r[0]===row[0]);
        }
        if(!matchesEntry(stored,row))throw Error();
        s.queue.shift();keep(s);
      }
      if(s===source)accept(rows);
    }catch{s.problem='Speicherstand unbestätigt. Automatischer Neuversuch folgt.'}
    finally{
      clearTimeout(timeout);s.busy=false;notice();
      if(s===source&&s.queue.length&&!s.queue[0].conflict&&sheetWrite.current(s))
        setTimeout(()=>{if(s===source)sync()},s.problem?15000:0);
    }
  }
  sheetWrite.onChange(()=>{if(source){notice();sync()}});
  const poll=()=>{if(!document.hidden&&!document.querySelector('dialog[open]'))sync(true)};
  setInterval(poll,30000);
  window.addEventListener('online',poll);
  document.addEventListener('visibilitychange',poll);
  function matchesEntry(stored,row){
    // Sheets omits empty columns at the end of a row.
    const normalized=value=>String(value??'').replace(/\r\n?/g,'\n');
    return !!stored&&fields.every((_,i)=>normalized(stored[i])===normalized(row[i]));
  }
  function add(){
    const o=obj(),s=source,dialog=$id('event-form');
    if(!s||!o||dialog.open)return;
    const contacts=o.extra.contacts,now=new Date(),dateNow=new Date(+now-now.getTimezoneOffset()*60000).toISOString();
    const select=(title,key,list)=>`<label>${title}<select name="${key}">${list.map(v=>'<option>'+esc(v)+'</option>').join('')}</select></label>`;
    dialog.innerHTML=`<form><div class="case-title"><h2>Eintrag hinzufügen</h2><button class="round" type="button" aria-label="Schließen">${icon('close')}</button></div>
      <p>${esc(label(o))} · ${roomLabel(o.rooms)}</p>
      <div class="event-grid"><label>Datum<input type="date" name="date" required value="${dateNow.slice(0,10)}"></label><label>Uhrzeit<input type="time" name="time" value="${dateNow.slice(11,16)}"></label>
      ${select('Kanal','channel',['E-Mail','Telefonat','Nachricht','Kontaktformular','Persönlich','Notiz'])}
      ${select('Richtung','direction',['Ausgehend','Eingehend','Intern'])}</div>
      ${contacts.length?'<label>Kontakt<select name="who">'+contacts.map((c,i)=>`<option value="${i}">${esc(c.Kontaktname)}</option>`).join('')+'</select></label>':''}
      <label>Was ist passiert?<textarea name="note" maxlength="800" rows="3" required></textarea></label>
      ${select('Kontaktstatus','status',['Unverändert','Angefragt','Warte auf Antwort','Antwort erhalten','Termin angefragt','Termin vereinbart','Besichtigt','Unterlagen ausständig','Unterlagen erhalten','Abgesagt','Abgeschlossen'])}
      <label>Nächster Schritt (optional)<input name="next" maxlength="250"></label>
      <label>Link zur Quelle (optional)<input type="url" name="url" placeholder="https://" maxlength="2000"></label>
      <small>Google fragt nach Bearbeitungszugriff auf alle Tabellen. Die App speichert den Eintrag und gleicht offene Besichtigungschecks ab. Es wird keine Nachricht versendet.</small>
      <p id="entry-info" role="status" aria-live="polite"></p><button class="primary" type="submit">Eintrag hinzufügen</button></form>`;
    const form=dialog.querySelector('form'),info=$id('entry-info');
    form.querySelector('.round').onclick=()=>dialog.close();
    dialog.onclose=()=>dialog.replaceChildren();
    form.onsubmit=e=>{
      e.preventDefault();if(source!==s)return;
      const fd=new FormData(form),v=k=>String(fd.get(k)||'').trim();
      if(!v('note')||v('url')&&!url(v('url'))){info.textContent='Bitte eine Notiz und bei Bedarf einen gültigen HTTPS-Link eingeben.';return}
      const row=['V-'+crypto.randomUUID(),o.id,v('date'),v('time'),v('channel'),v('direction'),v('note'),v('status')==='Unverändert'?'':v('status'),v('next'),v('url'),contacts[Number(v('who'))]?.Kontakt_ID||''];
      dialog.close();enqueue(row,o);
    };
    dialog.showModal();
  }
  return {stage,resolve,sync,forget,bind,report,review,plans,images,view,contact,add,jump};
})();

