// Private content comes from the current workbook only.
const dossier=(()=>{
  let source=null,book=[],cache,editing=null;
  const fields=['Verlauf_ID','Objekt_ID','Datum','Uhrzeit','Kanal','Richtung','Kurztext','Kontaktstatus','Nächster Schritt','Quelle_Link','Kontakt_ID'];
  const date=d=>esc(String(d||'').replace(/^(\d{4})-(\d\d)-(\d\d)$/,'$3.$2.$1'));
  const time=t=>[date(t.Datum),esc(t.Uhrzeit)].filter(Boolean).join(' · ');
  function url(v){
    try{const u=new URL(String(v));return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}
  }
  function bind(config,tables,saveView){
    if(source?.sheet!==config?.sheet||!config){
      editing?.abort();editing=null;
      for(const name of ['floor-view','event-form']){
        const el=$id(name);if(el.open)el.close();el.replaceChildren();
      }
    }
    source=config?{sheet:config.sheet,client:config.client}:null;
    book=tables||[];cache=saveView;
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

  // Authorize a single manual log entry separately from rating sync.
  function matchesEntry(stored,row){
    // Sheets omits empty columns at the end of a row.
    const normalized=value=>String(value??'').replace(/\r\n?/g,'\n');
    return !!stored&&fields.every((_,i)=>normalized(stored[i])===normalized(row[i]));
  }
  function add(change){
    if(change&&(!source||!book.some(t=>t[0]?.includes('Verlauf_ID')))){alert('Bitte Google verbinden und den Kontaktverlauf laden.');return}
    const o=change?.o||obj(),s=source,dialog=$id('event-form');
    if(!s||!o||dialog.open)return;
    const contacts=o.extra.contacts,now=new Date(),dateNow=new Date(+now-now.getTimezoneOffset()*60000).toISOString();
    const select=(title,key,list)=>`<label>${title}<select name="${key}">${list.map(v=>'<option>'+esc(v)+'</option>').join('')}</select></label>`;
    dialog.innerHTML=`<form><div class="case-title"><h2>Eintrag hinzufügen</h2><button class="round" type="button" aria-label="Schließen">${icon('close')}</button></div>
      <p>${esc(label(o))}</p>
      <div class="event-grid"><label>Datum<input type="date" name="date" required value="${dateNow.slice(0,10)}"></label><label>Uhrzeit<input type="time" name="time" value="${dateNow.slice(11,16)}"></label>
      ${select('Kanal','channel',['E-Mail','Telefonat','Nachricht','Kontaktformular','Persönlich','Notiz'])}
      ${select('Richtung','direction',['Ausgehend','Eingehend','Intern'])}</div>
      ${contacts.length?'<label>Kontakt<select name="who">'+contacts.map((c,i)=>`<option value="${i}">${esc(c.Kontaktname)}</option>`).join('')+'</select></label>':''}
      <label>Was ist passiert?<textarea name="note" maxlength="800" rows="3" required></textarea></label>
      ${select('Kontaktstatus','status',['Unverändert','Angefragt','Warte auf Antwort','Antwort erhalten','Termin angefragt','Termin vereinbart','Besichtigt','Unterlagen ausständig','Unterlagen erhalten','Abgesagt','Abgeschlossen'])}
      <label>Nächster Schritt (optional)<input name="next" maxlength="250"></label>
      <label>Link zur Quelle (optional)<input type="url" name="url" placeholder="https://" maxlength="2000"></label>
      <small>Google fragt nach Bearbeitungszugriff auf alle Tabellen. Die App speichert den Eintrag und gleicht offene Besichtigungschecks ab. Es wird keine Nachricht versendet.</small>
      <p id="entry-info" role="status" aria-live="polite"></p><button class="primary" type="submit">In Google Sheets speichern</button></form>`;
    if(change)dialog.innerHTML=`<form><div class="case-title"><h2>Objektstatus ändern</h2><button class="round" type="button" aria-label="Schließen">${icon('close')}</button></div>
      <p>${esc(o.name)}</p><p><b>${esc(o.status)} → ${esc(change.next)}</b></p>
      <label>Grund (optional)<textarea name="note" rows="2" maxlength="500"></textarea></label>
      <small>Der Status gilt für euch beide. Google fragt nach Tabellenzugriff. Die App ergänzt den Kontaktverlauf und gleicht offene Besichtigungschecks ab. Niemand wird benachrichtigt.</small>
      <p id="entry-info" role="status"></p><button class="primary" type="submit">In Google Sheets speichern</button></form>`;
    const form=dialog.querySelector('form'),info=$id('entry-info');
    const uid='V-'+crypto.randomUUID();
    let sending=false,attempt=0,waiting;
    form.querySelector('.round').onclick=()=>{if(!sending)dialog.close()};
    dialog.oncancel=e=>{if(sending)e.preventDefault()};
    dialog.onclose=()=>{clearTimeout(waiting);attempt++;dialog.replaceChildren()};
    const lock=on=>{for(const element of form.elements)element.disabled=on};
    const ready=msg=>{clearTimeout(waiting);attempt++;sending=false;lock(false);info.textContent=msg;editing=null};
    form.onsubmit=e=>{
      e.preventDefault();if(sending||source!==s)return;
      const auth=window.google?.accounts?.oauth2;
      if(!auth&&!sheetWrite.current(s)){ready('Bitte Google verbinden und erneut versuchen.');return}
      const fd=new FormData(form),v=k=>String(fd.get(k)||'').trim();
      if(!change&&(!v('note')||v('url')&&!url(v('url')))){ready('Bitte eine Notiz und bei Bedarf einen gültigen HTTPS-Link eingeben.');return}
      const row=change?[uid,o.id,dateNow.slice(0,10),dateNow.slice(11,16),'Objektstatus','Intern',o.status+' → '+change.next+(v('note')?' · '+v('note'):''),change.next,'','','']:[uid,o.id,v('date'),v('time'),v('channel'),v('direction'),v('note'),v('status')==='Unverändert'?'':v('status'),v('next'),v('url'),contacts[Number(v('who'))]?.Kontakt_ID||''];
      const ticket=++attempt;
      const active=()=>ticket===attempt&&s===source&&dialog.open;
      const denied=()=>{if(active())ready('Keine Freigabe. Der Eintrag wurde nicht gespeichert.')};
      waiting=setTimeout(()=>{if(active())ready('Keine Antwort von Google. Deine Eingabe ist noch da. Bitte erneut versuchen.')},90000);
      sending=true;lock(true);info.textContent='Auf Google-Freigabe warten …';
      try{
        sheetWrite.authorize(s,{error_callback:denied,callback:async result=>{
          if(!active())return;
          clearTimeout(waiting);
          if(!sheetWrite.valid(s,result.access_token)){denied();return}
          const abort=editing=new AbortController(),timeout=setTimeout(()=>abort.abort(),18000);
          const base='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(s.sheet)+'/values/'+encodeURIComponent("'Kontaktverlauf'!A:K");
          const opts={headers:{Authorization:'Bearer '+result.access_token},signal:abort.signal,cache:'no-store',credentials:'omit',redirect:'error'};
          try{
            info.textContent='Eintrag wird gespeichert …';
            const readLog=async()=>{
              const response=await fetch(base,opts);
              sheetWrite.check(response,result.access_token);
              if(response.status===403)throw Error('forbidden');
              if(!response.ok)throw Error();
              return (await response.json()).values;
            };
            const rows=await readLog();
            if(!fields.every((k,i)=>rows?.[0]?.[i]===k)){ready('Spalten im Kontaktverlauf prüfen. Nichts geschrieben.');return}
            if(!active())return;
            let stored=rows.find(r=>r[0]===uid);
            if(!stored&&change&&stages.last(records(rows),o.id)?.Verlauf_ID!==stages.last(o.extra.events,o.id)?.Verlauf_ID){
              ready('Der Status wurde inzwischen geändert. Bitte schließen und aktualisieren.');return;
            }
            if(!stored){
              if(!sheetWrite.valid(s,result.access_token)){denied();return}
              const sent=await fetch(base+':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS&includeValuesInResponse=true',{...opts,method:'POST',
                headers:{...opts.headers,'Content-Type':'application/json'},body:JSON.stringify({values:[row]})});
              sheetWrite.check(sent,result.access_token);
              if(sent.status===403)throw Error('forbidden');
              if(!sent.ok)throw Error();
              stored=(await sent.json()).updates?.updatedData?.values?.[0];
              if(!matchesEntry(stored,row))stored=(await readLog())?.find(r=>r[0]===uid);
            }
            if(!active())return;
            if(!stored)throw Error();
            if(!matchesEntry(stored,row)){
              ready('Google enthält eine abweichende Fassung dieses Eintrags. Nichts überschrieben. Bitte den Text kopieren und den Verlauf aktualisieren.');
              return;
            }
            const tabRows=book.find(t=>t[0]?.includes('Verlauf_ID'));
            const record=records([fields,stored])[0];
            if(!tabRows.some(r=>r[0]===uid))tabRows.push(tabRows[0].map(k=>record[k]??''));
            if(!o.extra.events.some(ev=>ev.Verlauf_ID===uid))o.extra.events.push(record);
            if(change)stages.apply(o);
            const cached=cache();sending=false;editing=null;dialog.close();
            if(change)stages.changed(o);else render();
            const log=document.querySelector('.chronicle');
            if(log){
              log.open=true;
              const ok=document.createElement('p');ok.setAttribute('role','status');
              ok.textContent='Eintrag in Google Sheets gespeichert.';
              log.before(ok);
            }
            if(!cached)alert('Eintrag in Google Sheets gespeichert. Lokale Schnellstartkopie konnte nicht aktualisiert werden.');
          }catch(error){
            if(active())ready(error.message==='forbidden'?'Kein Schreibzugriff. Bitte das Google-Konto mit Bearbeitungsrecht wählen. Deine Eingabe bleibt erhalten.':'Speicherung nicht bestätigt. Erneut versuchen prüft zuerst, ob der Eintrag schon da ist.');
          }
          finally{clearTimeout(timeout)}
        }});
      }catch{denied()}
    };
    dialog.showModal();
  }
  return {bind,report,review,plans,view,contact,add,jump};
})();

