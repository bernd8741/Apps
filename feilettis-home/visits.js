// Per-visit keys remain compatible with earlier local checklists.
const visits=(()=>{
  let shared=null;
  let storage='',flags={},failed=false;
  const key=sid=>'fh-visit-checks-v1:'+sid;
  function bind(sid,state=null){
    shared=state;
    const next=sid?key(sid):'';
    if(storage===next)return;
    storage=next;flags={};failed=false;
    if(storage)try{flags=JSON.parse(localStorage.getItem(storage)||'{}')||{}}catch{failed=true}
  }
  function forget(sid){
    try{localStorage.removeItem(key(sid));bind('');return visitSync.forget(sid)}catch{return false}
  }
  function suggested(o){
    const list=[],x=o.extra||{};
    const add=(title,body)=>{if(body&&!list.some(a=>a[0]===title))list.push([title,String(body)])};
    for(const p of x.points||[]){
      if(!/^Minus/i.test(p.Typ)||!p.Beschreibung)continue;
      const topic=String(p.Beschreibung);
      if(/kinderzimmer|kleine.*zimmer/i.test(topic))add('Kinderzimmer','Wände und Türschwenkbereich messen. Wo passen Bett, Schrank und Schreibtisch hin?');
      else if(/(bad|wc).*(fenster|lüftung)/i.test(topic))add('Lüftung','Im betroffenen Bad die Abluft testen und prüfen, wie lange sie nachläuft.');
      else if(!/präferenz/i.test(p.Typ))add(topic,'Vor Ort prüfen, wie stark euch dieser Punkt im Alltag stören würde.');
      if(list.length===2)break;
    }
    const risks=(x.risks||[]).filter(r=>!/^erledigt|^geklärt|^geschlossen/i.test(r.Status||''));
    for(const r of risks.sort((a,b)=>Number(b.Ampel==='Rot')-Number(a.Ampel==='Rot'))){
      if(r['Nötige Prüfung'])add(r.Thema||'Offene Frage',r['Nötige Prüfung']);
      if(list.length>=5)break;
    }
    if(o.area&&o.high>o.area)add('Flächenabweichung','Welche Fläche gilt für den Kauf? Die Unterlagen nennen '+num(o.area)+' und '+num(o.high)+' m². Berechnung zeigen lassen.');
    if(o.garden>0)add('Garten','Auf den '+num(o.garden)+' m² den künftigen Sitzplatz suchen. Von welchen Wegen und Nachbarfenstern ist er einsehbar? Kurz auf Verkehrslärm achten.');
    if(o.terrace>0)add('Terrasse','Bei '+num(o.terrace)+' m² die nutzbare Tiefe messen. Bleibt neben Tisch und Sesseln der Durchgang frei?');
    if(o.rooms>0)add('Raumaufteilung','Die '+num(o.rooms)+' Zimmer durchgehen. Welche eignen sich als Kinderzimmer und als ruhiger Arbeitsplatz?');
    if(o.status!=='Referenz'&&list.length<3){
      add('Fußweg','Vom Eingang bis zur nächsten Haltestelle gehen. Gibt es einen durchgehenden Gehweg?');
      add('Ruhe','Im künftigen Schlafzimmer bei offenem und geschlossenem Fenster auf Verkehr und Nachbarn hören.');
      add('Stauraum','In der Garderobe und im Abstellraum Platz für Kinderwagen und Fahrräder ausmessen.');
    }
    return list.slice(0,7);
  }
  function tasks(o,v){
    const lines=String(v?.Prüfpunkte||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    return lines.length?[...new Set(lines)].map(line=>{
      const i=line.indexOf(' · ');
      return i<1?['',line]:[line.slice(0,i),line.slice(i+3)];
    }):suggested(o);
  }
  const date=v=>String(v.Datum||'').replace(/^(\d{4})-(\d\d)-(\d\d)$/,'$3.$2.$1');
  function url(value){
    try{const u=new URL(String(value));return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}
  }
  function reports(o){
    const found=new Map(),x=o.extra||{};
    for(const v of x.visits||[]){
      const href=url(v.Bericht_Link);
      if(href)found.set(href,date(v));
    }
    for(const d of x.docs||[]){
      if(!/besichtigungs[ _-]?(bericht|report|protokoll)/i.test([d.Quellentyp,d.Titel].join(' ')))continue;
      const href=url(d.Drive_Link)||url(d.Original_Link);
      if(href&&!found.has(href))found.set(href,'');
    }
    return [...found].map(([href,when])=>'<a class="visit-report" target="_blank" rel="noopener noreferrer" href="'+esc(href)+'"><strong>Besichtigungsbericht öffnen ↗</strong><small>'+esc([o.id,o.place,when].filter(Boolean).join(' · '))+'</small></a>').join('');
  }
  function flag(o,v,t){
    // Avoid copying the text of private tasks into persistent storage.
    const str=JSON.stringify([o.id,v?.Termin_ID||'',...t]);
    let h=2166136261;
    for(let i=0;i<str.length;i++)h=Math.imul(h^str.charCodeAt(i),16777619);
    return 'v'+(h>>>0).toString(36);
  }
  function note(){
    if(shared)return '';
    if(!liveMode)return 'Häkchen bleiben in diesem Browser.';
    if(!storage)return 'Excel-Vorschau · Häkchen gelten nur für diese Sitzung.';
    return failed?'Der Browser konnte die Häkchen nicht speichern.':'Häkchen werden auf diesem Gerät im Browser gespeichert.';
  }
  function render(o){
    const history=[...(o.extra?.visits||[])].sort((a,b)=>String(b.Datum||'').localeCompare(String(a.Datum||'')));
    const links=reports(o);
    if(o.status==='Referenz'&&!history.length&&!links)return '<h2>Referenzwohnung</h2><p>Für eure eigene Wohnung ist keine Besichtigung hinterlegt.</p>';
    const active=history.slice().reverse().find(v=>!v.Bericht_Link&&!/durchgeführt|abgeschlossen|abgesagt|storniert/i.test(v.Terminstatus||''));
    const visit=active||history[0];
    const items=tasks(o,visit),state=shared?(shared.objects[o.id]||{}):storage?flags:o.checks||{};
    const finished=archived(o)||(!active&&!!(links||history.length));
    const label=finished?'Prüfpunkte zum Termin':'Vor Ort prüfen';
    const when=visit?[date(visit),visit.Uhrzeit,visit.Terminstatus].filter(Boolean).join(' · '):'';
    const checks=items.map(t=>{
      const k=flag(o,visit,t);
      return '<label class="visit-task"><input type="checkbox" data-visit-key="'+k+'" '+(state[k]?'checked':'')+' onchange="visits.tick(this)"><span>'+(t[0]?'<strong>'+esc(t[0])+'</strong>':'')+esc(t[1])+'</span></label>';
    }).join('');
    return '<div class="visit-wrap"><h2>Besichtigung</h2>'+
      (when?'<p class="muted">'+esc(when)+'</p>':'')+
      (finished&&links?links:'')+
      (items.length?(shared?visitSync.bar():'')+'<div class="visit-heading"><h3>'+label+'</h3><span id="visit-count" role="status">'+items.filter(t=>state[flag(o,visit,t)]).length+' / '+items.length+'</span></div><div class="visit-tools"><label><input id="visit-open" type="checkbox" onchange="visits.refresh()"> Nur offene Punkte</label>'+(shared?'<button id="visit-adopt" type="button" onclick="visits.adopt()" hidden>Frühere Häkchen übernehmen</button>':'')+'</div><div id="visit-list" data-object="'+esc(o.id)+'">'+checks+'</div><p class="muted" id="visit-note">'+note()+'</p>':'')+
      (!finished?links:'')+'</div>';
  }
  function refresh(){
    const list=$id('visit-list');
    if(!list?.dataset.object)return;
    const all=[...list.querySelectorAll('input[data-visit-key]')],state=shared?.objects[list.dataset.object]||{};
    const open=$id('visit-open').checked;
    let legacy=false;
    for(const input of all){
      const k=input.dataset.visitKey;
      if(shared)input.checked=state[k]===true;
      if(flags[k]===true&&state[k]===undefined)legacy=true;
      input.closest('label').hidden=open&&input.checked;
    }
    const done=all.filter(el=>el.checked).length;
    $id('visit-count').textContent=done+' / '+all.length;
    $id('visit-note').textContent=open&&done===all.length?'Alle Punkte erledigt.':note();
    if(shared)$id('visit-adopt').hidden=!legacy;
  }
  function adopt(){
    const list=$id('visit-list');
    if(!shared||!list?.dataset.object)return;
    const state=shared.objects[list.dataset.object]??={};
    for(const input of list.querySelectorAll('input[data-visit-key]')){
      const k=input.dataset.visitKey;
      if(state[k]===undefined&&flags[k]===true)state[k]=true;
    }
    visitSync.change(shared);refresh();
  }
  function tick(input){
    const k=input.dataset.visitKey;
    if(shared){
      const group=input.closest('#visit-list').dataset.object;
      (shared.objects[group]??={})[k]=input.checked;
      visitSync.change(shared);
    }else if(storage){
      try{
        const saved=JSON.parse(localStorage.getItem(storage)||'{}');
        if(!failed&&saved)flags=saved;
        if(input.checked)flags[k]=true;else delete flags[k];
        localStorage.setItem(storage,JSON.stringify(flags));failed=false;
      }catch{flags[k]=input.checked;failed=true}
    }else setCheck(k,input.checked);
    refresh();
  }
  return {bind,forget,render,reports,tick,refresh,adopt};
})();
