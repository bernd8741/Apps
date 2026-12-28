// A document-width table. On small screens move the visible columns together.
const compareView=(()=>{
  let mode='Kompakt',offset=0,wide=false,capacity=0,draft=null;
  const closed=new Set(),modes=['Kompakt','Detail'];
  const reference=o=>o.status==='Referenz';
  const pool=()=>data.filter(o=>o.status!=='Abgesagt').sort((a,b)=>stages.rank(a)-stages.rank(b)||
    Number(b.status==='Engere Auswahl')-Number(a.status==='Engere Auswahl'));
  const byId=k=>data.find(o=>o.id===k&&o.status!=='Abgesagt');
  const items=ids=>[...ids].map(byId).filter(Boolean);
  const limit=ids=>items(ids).filter(o=>!reference(o)).length>=4;
  const width=()=>window.innerWidth<650?2:window.innerWidth<860?3:window.innerWidth<1080?4:5;
  function initial(list){
    const active=list.filter(o=>!reference(o)&&!stages.outside(o.status)).sort((a,b)=>
      Number(b.status==='Engere Auswahl')-Number(a.status==='Engere Auswahl')).slice(0,2);
    const ref=list.find(reference);
    if(active.length<2&&ref)active.unshift(ref);
    return new Set(active.map(o=>o.id));
  }
  function reset(){
    offset=0;mode='Kompakt';closed.clear();wide=false;draft=null;
    const d=document.getElementById('compare-picker');
    if(d?.open)d.close();
    if(d)d.innerHTML='';
  }
  function layout(){
    for(const k of selected)if(!byId(k))selected.delete(k);
    if(draft){draft=draft.filter(byId);choices()}
    const comparing=page==='Vergleich';
    if(!comparing&&!(page==='Detail'&&origin==='Vergleich'))wide=false;
    document.body.classList.toggle('comparing',comparing);
    document.body.classList.toggle('compare-full',comparing&&wide);
    if(!comparing&&draft)cancel();
  }
  function redraw(keep=false){
    const anchor=keep&&Array.from(document.querySelectorAll('.ct-grid tbody tr:not([hidden])'))
      .find(el=>el.getBoundingClientRect().top>=($id('ct-head')?.offsetHeight||0));
    const top=anchor&&anchor.getBoundingClientRect().top;
    render();
    if(anchor){
      const next=$id(anchor.id);
      if(next)window.scrollBy(0,next.getBoundingClientRect().top-top);
    }
  }
  function change(ids,focus){
    selected=new Set(ids.filter(k=>byId(k)));
    if(page!=='Vergleich'){
      offset=0;delete positions.Vergleich;
    }else if(focus){
      const index=[...selected].indexOf(focus);
      if(index<offset)offset=Math.max(0,index);
      if(index>=offset+width())offset=index-width()+1;
    }
    redraw();
  }
  function toggle(k){
    const o=byId(k);if(!o)return;
    const ids=[...selected];
    if(selected.has(k))return change(ids.filter(id=>id!==k));
    if(!reference(o)&&limit(ids)){
      alert('Vier Kaufobjekte sind bereits ausgewählt. Im Vergleich kannst du eines austauschen.');render();return;
    }
    if(reference(o))ids.unshift(k);else ids.push(k);
    change(ids,k);
  }
  function swap(k,to){
    if(!to||to===k)return;
    if(to==='remove')return toggle(k);
    if(!byId(to))return;
    const ids=[...selected],i=ids.indexOf(k),j=ids.indexOf(to);
    if(i<0)return;
    if(j>=0)ids[j]=k;
    else if(reference(byId(k))&&!reference(byId(to))&&limit(ids))return;
    ids[i]=to;change(ids,to);
  }
  function move(delta){
    const next=Math.max(0,Math.min(offset+delta,selected.size-width()));
    if(next===offset)return;
    offset=next;redraw(true);
  }
  function setMode(next){
    if(!modes.includes(next))return;
    mode=next;closed.clear();redraw();
  }
  function fullscreen(){wide=!wide;redraw(true)}
  function fold(btn,key){
    const hide=!closed.has(key);
    if(hide)closed.add(key);else closed.delete(key);
    btn.setAttribute('aria-expanded',String(!hide));
    $id('ct-body-'+key).hidden=hide;
  }
  function cancel(){
    draft=null;
    const d=$id('compare-picker');
    if(d?.open)d.close();
    if(d)d.innerHTML='';
  }
  function pick(){
    draft=[...selected];
    const d=$id('compare-picker');
    d.innerHTML=`<div class="ct-dialog-head"><h2 id="ct-title">Immobilien auswählen</h2>
      <button type="button" aria-label="Schließen" onclick="compareView.cancel()">${icon('close')}</button></div>
      <p>Bis zu vier Kaufobjekte und die Referenz. Die Pfeile ändern die Reihenfolge.</p>
      <div id="ct-options"></div>
      <div class="ct-apply"><button onclick="compareView.edit('', 'clear')">Zurücksetzen</button>
      <button class="primary" id="ct-apply" onclick="compareView.apply()"></button></div>`;
    d.oncancel=()=>{draft=null;d.innerHTML=''};
    choices();d.showModal();
  }
  function choices(){
    const chosen=items(draft),rest=pool().filter(o=>!draft.includes(o.id));
    const option=(o,i)=>{
      const on=draft.includes(o.id),disabled=!on&&!reference(o)&&limit(draft);
      const arrow=(delta,dir,title)=>`<button id="ct-${dir}-${o.id}" aria-label="${esc(label(o))} ${title}" onclick="compareView.edit('${o.id}',${delta})" ${i+delta<0||i+delta>=chosen.length?'disabled':''}>${icon(dir)}</button>`;
      return `<div class="ct-option"><label><input id="ct-check-${o.id}" type="checkbox" ${on?'checked':''} ${disabled?'disabled':''} onchange="compareView.edit('${o.id}',0)">
        <span>${esc(o.name)}<small>${esc([o.id,roomLabel(o.rooms),o.place,o.status].filter(Boolean).join(' · '))}</small></span></label>
        ${on?arrow(-1,'prev','nach links')+arrow(1,'next','nach rechts'):''}</div>`;
    };
    $id('ct-options').innerHTML=(chosen.length?'<h3>Ausgewählt · '+chosen.length+'</h3>'+chosen.map(option).join(''):'')+
      (rest.length?'<h3>Verfügbar</h3>'+rest.map(option).join(''):'');
    $id('ct-apply').textContent=chosen.length?'Übernehmen ('+chosen.length+')':'Auswahl leeren';
  }
  function edit(k,delta){
    if(!draft)return;
    const i=draft.indexOf(k);
    if(delta==='clear')draft=[];
    else if(!delta){
      if(i>=0)draft.splice(i,1);
      else if(reference(byId(k))||!limit(draft))draft.push(k);
    }else if(i>=0&&i+delta>=0&&i+delta<draft.length){
      [draft[i],draft[i+delta]]=[draft[i+delta],draft[i]];
    }
    choices();
    const focus=$id('ct-'+(delta===1?'next':delta===-1?'prev':'check')+'-'+k);
    (focus&&!focus.disabled?focus:$id('ct-check-'+k))?.focus();
  }
  function apply(){
    if(!draft)return;
    const ids=draft,added=ids.find(k=>!selected.has(k));cancel();offset=0;
    change(ids,added);window.scrollTo(0,0);
  }
  const glyph=full=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${full?'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6':'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6'}"/></svg>`;
  function toolbar(){
    const ref=data.find(reference);
    const zoom=wide?'Vollbild beenden':'Vollbild';
    return `<div class="ct-tools"><h1>Vergleich</h1>
      <div class="ct-modes" role="group" aria-label="Ansicht">${modes.map(m=>`<button aria-pressed="${m===mode}" onclick="compareView.setMode('${m}')">${m}</button>`).join('')}</div>
      ${ref?`<label class="ct-ref"><input type="checkbox" ${selected.has(ref.id)?'checked':''} onchange="toggle('${ref.id}')">Referenz · ${esc(ref.id)}</label>`:''}
      <button class="ct-pick primary" onclick="compareView.pick()">Auswahl (${selected.size})</button>
      <button class="ct-zoom" aria-label="${zoom}" title="${zoom}" aria-pressed="${wide}" onclick="compareView.fullscreen()">${glyph(wide)}</button>
    </div>`;
  }
  function heading({o}){
    const menu=pool().filter(a=>a.id!==o.id&&(!reference(o)||!limit(selected)||selected.has(a.id)||reference(a)));
    return `<th scope="col" class="ct-object${archived(o)?' ct-archived':''}">
      <button class="ct-go" aria-label="${esc(label(o))} öffnen" title="${esc(o.name)}" onclick="openObj('${o.id}')">
        <span class="ct-img" ${o.photos?.length?'':'data-scout-cover="'+o.id+'"'}>${o.photos?.length?picture(o):scout.cover(o)}</span>
        <span class="ct-name"><small>${esc(o.id)} · ${esc(o.status)}</small><b>${esc(abbreviated(o))}</b></span>
      </button>
      ${propertyInfo(o)}<label class="ct-switch">Wechseln <span aria-hidden="true">⌄</span>
      <select aria-label="${esc(label(o))} austauschen oder entfernen" onchange="compareView.swap('${o.id}',this.value)">
        <option value="">Wechseln …</option>
        ${menu.map(a=>`<option value="${a.id}">${selected.has(a.id)?'Tauschen · ':''}${esc(a.id+' · '+roomLabel(a.rooms)+' · '+a.name+(archived(a)?' · '+a.status:''))}</option>`).join('')}
        <option value="remove">Aus Vergleich entfernen</option>
      </select></label>
    </th>`;
  }
  function groups(objects){
    const summary=({o},pattern)=>{
      const r=(o.extra?.reviews||[]).filter(r=>pattern.test(String(r.Modul||'')))
        .sort((a,b)=>String(b.Prüfdatum).localeCompare(String(a.Prüfdatum)))[0];
      return r&&[r.Einordnung,r.Kurzfazit].filter(Boolean).join(' · ');
    };
    const facts=[...new Set(objects.flatMap(({o})=>(o.extra?.facts||[]).map(r=>r.Merkmal).filter(Boolean)))];
    function factsFor(pattern){
      return facts.filter(t=>pattern.test(t)).map(title=>[title,({o})=>{
        const values=(o.extra?.facts||[]).filter(r=>r.Merkmal===title&&r.Wert!=null&&r.Wert!=='')
          .map(r=>[typeof r.Wert==='number'?num(r.Wert):String(r.Wert),r.Einheit,/widersprüchlich|ungeklärt/i.test(r.Datenstatus||'')?'· ungeklärt':''].filter(Boolean).join(' '));
        return [...new Set(values)].join(' / ');
      }]);
    }
    const short=1,key=2;
    const complete=({v})=>v.q.status!=='Teilrechnung'&&(!v.ref||v.factor>0);
    const exact=x=>complete(x)&&!x.v.diff;
    const overall=x=>x.scores.every(Boolean)?x.scores.reduce((n,a)=>n+a.value,0)/x.scores.length:null;
    const grade=s=>s?s.value.toFixed(1).replace('.',',')+' / 10'+(s.coverage<.999?' · '+Math.round(s.coverage*100)+' % erfasst':''):null;
    const room=/^(Badezimmer|Bäder|WC|Keller.*|Geschoss|Dachboden.*|Wohneinheiten|Raumhöhe|Abstellraum|Grundriss|Zimmeraufteilung)$/i;
    const energy=/^(HWB.*|Energie.*|Heizung.*|Wärme.*|Lüftung|Photovoltaik|fGEE.*|Warmwasser.*)$/i;
    const known=/^(Breite|Länge|Standortstatus|Wohnnutzfläche|Wohnfläche|Garten|Gartenanteil|Gartenfläche|Zimmer|Terrasse|Balkon|Objektart)$/i;
    return [
      ['Bewertung',[
        ['Gemeinsam',x=>overall(x)==null?null:Math.round(overall(x)*10)+' %'+(x.scores.some(a=>a.coverage<.999)?' · teilweise':''),key,
          x=>x.scores.every(a=>a?.coverage>=.999)?Math.round(overall(x)*10):null,1],
        ...profiles.map((p,j)=>[names[j],x=>grade(x.scores[j]),short,x=>x.scores[j]?.coverage>=.999?Number(x.scores[j].value.toFixed(1)):null,1])
      ]],
      ['Kosten',[
        ['Inseratspreis',({v})=>money(v.q.listing),short],
        ['Kaufpreis',({v})=>money(v.q.price),short,x=>x.v.q.price,-1],
        ['Pflichtzukäufe',({v})=>v.q.required?money(v.q.required):'–'],
        ['Erwerbsnebenkosten',({v})=>eur(v.q.fees)],
        ['All-in beim Kauf',({v})=>allValue(v.q),key,x=>complete(x)?x.v.q.all:null,-1],
        ['Kaufpreis je Wohn-m²',({o})=>currentValue(o)>0&&o.area>0?per(o)+' / m²':'Offen',short,
          x=>!x.v.diff&&x.o.area>0&&x.v.q.price>0?Math.round(x.v.q.price/x.o.area):null,-1],
        ['Bereinigt je gewichtetem m²',({v})=>valuation.units(v),key,x=>exact(x)&&x.v.rate!=null?Math.round(x.v.rate):null,-1],
        ['Rechenstand',({v,o})=>v.status+(v.ref&&v.rate!=null?' · VPI '+o.vpi.end:''),short],
        ['All-in je Wohn-m²',({o,v})=>v.q.all!=null&&o.area>0?per(o,v.q.all)+' / m²':'Offen'],
        ['Inkl. gewählter Optionen',({v})=>v.added?'ca. '+money(v.scenario):'–'],
        ['Ausstattung abgezogen',({v})=>money(v.minus+v.added)],
        ['Bereinigter Betrag',({v})=>v.error?'Offen':money(v.adjusted*v.factor)],
        ['Preisstand',({o})=>reference(o)?o.vpi?.end:o.priceDate],
        ['Abweichung vom Bezirk',({v})=>valuation.marketText(v)],
        ['Monatliche Vorschreibung',({o})=>o.monthly==null?null:eur(o.monthly)+(o.since?' ab '+o.since:''),short],
      ]],
      ['Flächen & Räume',[
        ['Wohnfläche',({o})=>area(o),short,({o})=>o.high>o.area?null:o.area,1],
        ['Gewichtete Gesamtfläche',({v})=>valuation.surface(v),key,({v})=>v.diff?null:v.area,1],
        ['Zimmer',({o})=>num(o.rooms),short],
        ['Garten · m² → gewichtet',({v})=>valuation.areaPair(v.a.garden,v.garden),short],
        ['Terrasse · m² → gewichtet',({v})=>valuation.areaPair(v.a.terrace,v.terrace),short],
        ['Balkon · m² → gewichtet',({v})=>valuation.areaPair(v.a.balcony,v.balcony),short],
        ...factsFor(room),
        ['Grundriss',x=>summary(x,/^(?:0?7\b|Grundriss)/i)]
      ]],
      ['Mobilität',[
        ['KNAPP · Auto',({o})=>minutes(o.knapp),short,({o})=>o.knapp,-1],
        ['VTU · Auto',({o})=>minutes(o.vtu),short,({o})=>o.vtu,-1],
        ['Jakominiplatz · Öffis',({o})=>minutes(o.jako),short,({o})=>o.jako,-1],
        ['Wegzeiten & Quellen',x=>summary(x,/^(?:0?2\b|Mobilität)/i)]
      ]],
      ['Ausstattung & Bauqualität',[
        ['Objektart',({o})=>o.type],
        ...factsFor({test:t=>![room,energy,known].some(rx=>rx.test(t))}),
        ...Object.entries(valuation.extras).map(([field,title])=>[title+' · Zeitwert',({v})=>v.a[field]==null?'–':money(v.a[field])+(v.estimates[field]?' · geschätzt':'')]),
        ['Technik',x=>summary(x,/^(?:0?8\b|Technik)/i)]
      ]],
      ['Energie',factsFor(energy)],
      ['Lage, Sonne & Umgebung',[
        ['Ort',({o})=>o.place],['Adresse',({o})=>addressInfo(o).includes('<a ')?o.address:'Nur ungefähre Lage'],
        ['Umgebung',x=>summary(x,/^(?:0?1\b|Umgebung)/i)],
        ['Wohnruhe',x=>summary(x,/^(?:0?3\b|Wohnruhe)/i)],
        ['Entwicklung',x=>summary(x,/^Lageentwicklung/i)],
        ['Widmung',x=>summary(x,/^(?:0?5\b|Widmung)/i)],
        ['Sonne & Garten',x=>summary(x,/^(?:0?6\b|Sonne)/i)]
      ]],
      ['Risiken & Entscheidung',[
        ['Objektstatus',({o})=>o.status],
        ['Prüfthemen',({o})=>(o.risks||[]).join('\n')],
        ['Offene Fragen',({o})=>(o.extra?.risks||[]).filter(r=>!/^(erledigt|geklärt|abgeschlossen|geschlossen)/i.test(r.Status||'')).map(r=>r['Nötige Prüfung']).filter(Boolean).join('\n')],
        ['Naturgefahren',x=>summary(x,/^(?:0?4\b|Naturgefahren)/i)],
        ...['Plus','Minus'].map(t=>[t,({o})=>o.extra?.points?.filter(r=>String(r.Typ).startsWith(t)).map(r=>r.Beschreibung).join('\n')]),
        ['Notizen',({o})=>o.notes],
        ['Gesamturteil',x=>summary(x,/^(?:10\b|Gesamtbericht|Gesamtbewertung)/i)]
      ]],
      ['Persönliche Bewertungen',cats.map((c,i)=>[c,({o})=>profiles.map((p,j)=>o.scores?.[p]?.[i]!=null?names[j]+' · '+o.scores[p][i]+' / 10':'').filter(Boolean).join('\n')])]
    ];
  }
  function line(objects,def,id){
    const [label,value,level,measure,direction]=def;
    if(mode==='Kompakt'&&!level)return '';
    const cells=objects.map(x=>String(value(x)??'').trim()||'Offen');
    const missing=v=>['–','Offen','Noch offen'].includes(v);
    if(cells.every(missing)&&(!level||label.startsWith('Balkon')||label.includes('VPI')))return '';
    // Compare all selected objects, including columns currently off-screen.
    const scores=measure?objects.map(measure):[],valid=scores.filter(Number.isFinite);
    const lo=Math.min(...valid),hi=Math.max(...valid),best=direction>0?hi:lo,worst=direction>0?lo:hi;
    const shade=i=>{
      if(!Number.isFinite(scores[i])||lo===hi)return '';
      if(scores[i]===best)return ' ct-best';
      if(scores[i]===worst&&Math.abs(best-worst)>=Math.abs(best)*.15)return ' ct-worst';
      return '';
    };
    const values=cells.slice(offset,offset+capacity).map((text,j)=>{
      const tone=missing(text)?' ct-unknown':shade(offset+j);
      const hint=tone===' ct-best'?'Bester Wert':tone===' ct-worst'?'Deutlich ungünstiger':'';
      return '<td class="ct-value'+tone+'">'+(hint?'<span class="ct-sr">'+hint+' · </span>':'')+(missing(text)?'Unbekannt':esc(text))+
        (text.includes('€')&&!label.startsWith('Monatliche')?projected(objects[offset+j].o):'')+'</td>';
    }).join('');
    return '<tr id="'+id+'" class="'+(level===2?'ct-key':'')+'"><th scope="row">'+esc(label)+'</th>'+values+'</tr>';
  }
  function comparisonCost(o){
    const v=valuation.calc(o);
    if(!v.ref)return v;
    return {...v,q:todayCost(o,v.q),minus:currentValue(o,v.minus),added:currentValue(o,v.added),scenario:currentValue(o,v.scenario),
      a:Object.fromEntries(Object.entries(v.a).map(([k,val])=>[k,Object.hasOwn(valuation.extras,k)?currentValue(o,val):val]))};
  }
  function draw(app){
    capacity=width();
    const objects=items(selected).map(o=>({o,v:comparisonCost(o),scores:profiles.map(p=>score(o,p))}));
    const count=objects.length;
    offset=Math.max(0,Math.min(offset,count-capacity));
    const top=toolbar();
    if(count<2){
      app.innerHTML=top+`<section class="ct-empty"><h2>${count?esc(label(objects[0].o)):'Welche Immobilien möchtest du vergleichen?'}</h2>
        <p>${count?'Wähle mindestens eine weitere Immobilie aus.':'Wähle mindestens zwei Immobilien aus.'}</p>
        <button class="primary" onclick="compareView.pick()">Immobilien auswählen</button>
        <button onclick="go('Übersicht')">Zur Übersicht</button></section>`;
      return;
    }
    const shown=objects.slice(offset,offset+capacity),cols=shown.length+1;
    const pager=count>capacity?`<div class="ct-pager">
      <button aria-label="Vorherige Spalte" onclick="compareView.move(-1)" ${offset===0?'disabled':''}>${icon('prev')}</button>
      <button aria-label="Nächste Spalte" onclick="compareView.move(1)" ${offset+capacity>=count?'disabled':''}>${icon('next')}</button></div>
      <small aria-live="polite">${offset+1}–${offset+shown.length} von ${count}</small>`:'';
    const sections=groups(objects).map(([title,rows],i)=>{
      const body=rows.map((r,j)=>line(objects,r,'ct-r-'+i+'-'+j)).join('');
      if(!body)return '';
      const hide=closed.has(i);
      return `<tbody><tr id="ct-group-${i}"><th colspan="${cols}" class="ct-group"><button aria-controls="ct-body-${i}" aria-expanded="${!hide}" onclick="compareView.fold(this,${i})">${icon('next')}${esc(title)}</button></th></tr></tbody>
        <tbody class="ct-rows" id="ct-body-${i}" ${hide?'hidden':''}>${body}</tbody>`;
    }).join('');
    app.innerHTML=top+`<table class="ct-grid count-${count}" aria-label="Immobilienvergleich · ${mode}">
      <colgroup><col class="ct-first"><col span="${shown.length}"></colgroup>
      <thead id="ct-head"><tr><th scope="col" class="ct-corner">
      <button onclick="compareView.${wide?'fullscreen':'pick'}()">${wide?'Beenden':'Auswahl'}</button>${pager}</th>
      ${shown.map(heading).join('')}</tr></thead>${sections}</table>
      <div class="ct-notes"><p><span class="ct-best">Bester Wert</span> <span class="ct-worst">Mindestens 15 % ungünstiger</span> · Markiert sind die Extremwerte aller ausgewählten Objekte bei vergleichbaren Einzelwerten. Größere Wohnflächen, höhere Bewertungen, niedrigere Preise und kürzere Wege gelten als günstiger.</p>
      <p>Gemeinsam zählt der Durchschnitt beider persönlichen Bewertungen. Fehlende Angaben zählen nicht als null.</p>
      <p>Der Kaufpreis je m² bezieht sich auf die Wohnfläche. Der bereinigte Wert berücksichtigt Nebenkosten, Ausstattung und gewichtete Außenflächen.${objects.some(x=>x.v.ref)?' Bei der Referenz sind die Kaufkosten mit dem letzten verfügbaren VPI hochgerechnet. Das zeigt die heutige Kaufkraft des damaligen Preises.':''}</p></div>`;
    const grid=document.querySelector('.ct-grid');
    if(grid&&count>capacity){
      let start;
      grid.addEventListener('touchstart',ev=>{
        start=ev.touches.length===1&&!ev.target.closest('select,button,input')?ev.touches[0]:null;
      },{passive:true});
      grid.addEventListener('touchend',ev=>{
        if(!start||ev.touches.length)return;
        const end=ev.changedTouches[0],x=end.clientX-start.clientX,y=end.clientY-start.clientY;
        start=null;
        if(Math.abs(x)>46&&Math.abs(x)>Math.abs(y)*1.6)move(x<0?1:-1);
      },{passive:true});
    }
  }
  window.addEventListener('resize',()=>{if(page==='Vergleich'&&width()!==capacity)redraw(true)});
  document.addEventListener('keydown',e=>{
    if(page==='Vergleich'&&wide&&e.key==='Escape'&&!document.querySelector('dialog[open]'))fullscreen();
  });
  return {draw,initial,layout,reset,toggle,move,swap,pick,cancel,edit,apply,fullscreen,fold,setMode};
})();
function comparison(app){compareView.draw(app)}
