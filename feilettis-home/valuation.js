// Connected mode uses shared price assumptions. Only the demo stores an independent scenario.
const valuation=(()=>{
  const defaults={open:35,roof:50,balcony:30,first:10,middle:5,last:2};
  const labels={open:'Offene Terrasse',roof:'Überdachte Terrasse',balcony:'Balkon',first:'Garten · erste 100 m²',middle:'Garten · nächste 200 m²',last:'Garten · über 300 m²'};
  const extras={kitchen:'Küche',bath:'Badezimmer',parking:'Parken',sauna:'Sauna',pv:'Photovoltaik',other:'Sonstiges'};
  const keyFor=s=>'fh-valuation-v1:'+(s||'demo');
  let key,state,failed;
  function bind(sheet,mode,shared){
    if(sheet){key=null;failed=false;state=shared||{f:{},objects:{}};return}
    key=mode==='file'?null:keyFor(sheet);failed=false;
    try{state=key&&JSON.parse(localStorage.getItem(key))}catch{state=null;failed=true}
    if(!state?.f||!state?.objects)state={f:{},objects:{}};
  }
  bind(null,false);
  function forget(sheet){try{localStorage.removeItem(keyFor(sheet));return true}catch{return false}}
  function persist(){
    if(priceSync.change(state)||!key)return;
    try{localStorage.setItem(key,JSON.stringify(state));failed=false}catch{failed=true}
  }
  const note=()=>failed?'Speicherung fehlgeschlagen. Änderungen gelten nur bis zum Neuladen.':!key?'Nur für diese Excel-Vorschau.':'Automatisch in diesem Browser gespeichert · für beide Profile.';
  const params=()=>({...defaults,...state.f});
  // Read physical areas exclusively from the property facts. Ignore retired scenario fields.
  const fields=o=>Object.fromEntries(Object.entries(state.objects[o.id]||{}).filter(([k])=>
    Object.hasOwn(extras,k)||k==='checked'||k==='market'||k.startsWith('opt:')));
  function inputs(o){
    const find=re=>o.extra?.facts?.find(x=>re.test(x.Merkmal));
    const fact=re=>number(find(re)?.Wert);
    const price=name=>o.extra?.prices?.find(x=>x.Art==='Vergleich · '+name&&(!x.Währung||x.Währung==='EUR')&&number(x.Betrag)>=0&&number(x.Betrag)!=null);
    const a={living:o.area,terrace:o.terrace,covered:fact(/^(Terrasse überdacht|Überdachte Terrasse)$/i),balcony:fact(/^Balkon$/i),garden:o.garden,
      market:number(price('Bezirkspreis')?.Betrag)};
    const estimates={};
    for(const [k,name] of Object.entries(extras)){
      const p=price(name)||(k==='bath'&&price('Bad-Mehrwert'));
      a[k]=number(p?.Betrag);
      if(p&&/schätz|annahme|rechenwert|grob/i.test(p.Datenstatus||''))estimates[k]=p.Datenstatus;
    }
    const baths=fact(/^(Badezimmer|Bäder|Anzahl Badezimmer)$/i);
    if(a.bath==null&&Number.isInteger(baths)&&baths>0&&baths<=6){
      a.bath=3000*baths;estimates.bath='Grobe Schätzung · '+baths+' × 3.000 €';
    }
    const kitchen=find(/^(Einbauküche im Kaufpreis|Küche im Kaufpreis|Einbauküche|Küche)$/i);
    if(a.kitchen==null&&kitchen&&!/offen|ungeklärt|unbestätigt/i.test(kitchen.Datenstatus||'')&&
       (/^(enthalten|inklusive|im kaufpreis enthalten|inkludiert)$/i.test(String(kitchen.Wert).trim())||
       (/im kaufpreis/i.test(kitchen.Merkmal)&&/^(ja|1|true)$/i.test(String(kitchen.Wert))))){
      a.kitchen=10000;estimates.kitchen='Grobe Schätzung · Küche enthalten, Zeitwert offen';
    }
    return {a,estimates};
  }
  const span=(lo,hi,format)=>lo==null?'Offen':format(lo)+(hi!=null&&format(hi)!==format(lo)?' – '+format(hi):'');
  const units=v=>v.rate==null?'Offen':span(v.rate,v.top,n=>num(Math.round(n)))+' €/m²';
  const surface=v=>v.area==null?'Offen':span(v.area,v.high,num)+' m²';
  function calc(o,q=acquisition(o)){
    const user=fields(o),{a:base,estimates}=inputs(o),a={...base,...user},f=params(),n=k=>Number(a[k]??0);
    for(const k of Object.keys(user))delete estimates[k];
    const g=n('garden'),t=n('terrace'),c=n('covered'),b=n('balcony'),living=n('living');
    const diff=o.high>living?o.high-living:0;
    const garden=(Math.min(g,100)*f.first+Math.min(Math.max(0,g-100),200)*f.middle+Math.max(0,g-300)*f.last)/100;
    const terrace=((t-c)*f.open+c*f.roof)/100,balcony=b*f.balcony/100;
    const weighted=living+garden+terrace+balcony;
    const minus=Object.keys(extras).reduce((s,k)=>s+n(k),0);
    const optionKey=i=>'opt:'+i.name+':'+i.value;
    const options=q.options.map(i=>({...i,key:optionKey(i),qty:n(optionKey(i))}));
    const added=options.reduce((s,i)=>s+i.qty*i.value,0);
    const proportional=q.items.filter(i=>/^(Grunderwerbsteuer|Grundbuch · Eigentum|Makler inkl\. USt\.|Vertrag & Treuhand)$/.test(i.name));
    const optionFees=added&&q.base?cents(proportional.reduce((s,i)=>s+i.value,0)*added/q.base):0;
    const scenario=q.all==null?null:cents(q.all+added+optionFees);
    const adjusted=scenario==null?null:cents(scenario-minus-added);
    const ref=o.status==='Referenz',factor=ref?(o.vpi?.amount>0&&o.price>0?o.vpi.amount/o.price:null):1;
    const error=living<=0?'Wohnfläche in der Datenbank offen.':c>t?'Überdachung in der Datenbank prüfen.':Object.keys(a).some(k=>k!=='checked'&&(!Number.isFinite(n(k))||n(k)<0))?'Bitte gültige, positive Beträge und Flächen eingeben.':q.all==null?'Kaufpreis oder Nebenkosten fehlen.':adjusted<=0?'Abzüge prüfen. Sie erreichen oder übersteigen den Gesamtbetrag.':!factor?'VPI für die Referenz fehlt.':'';
    const area=living>0&&t>=c?weighted:null,high=area==null?null:area+diff;
    const rate=error?null:adjusted*factor/high,top=error?null:adjusted*factor/area;
    const checked=user.checked&&q.status!=='Teilrechnung'&&!diff&&!error;
    const grade=checked&&f.target>0?Math.max(1,Math.min(10,6-Math.round((rate/f.target-1)*20))):null;
    const market=n('market'),delta=market>0&&living>0&&!diff&&q.price&&factor?(q.price*factor/living/market-1)*100:null;
    const status=error?'Offen':q.status==='Teilrechnung'?'Teilrechnung':diff?'Vorläufig · Flächenspanne':!checked?'Vorläufig':q.status==='Schätzung'?'Mit geschätzten Nebenkosten':'Geprüfte Eingaben';
    return {q,a,f,base,area,high,garden,terrace,balcony,minus,estimates,options,added,optionFees,scenario,adjusted,ref,factor,error,rate,top,status,grade,delta,diff,market};
  }
  const line=(name,value)=>'<div class="val-line"><span>'+esc(name)+'</span><b>'+esc(value)+'</b></div>';
  const marketText=v=>v.delta==null?'Offen':(v.delta>0?'+':'')+num(v.delta)+' %';
  const areaPair=(raw,w)=>raw==null?'–':size(raw)+' → '+size(w);
  function breakdown(o,v){
    const {a,f}=v;
    const rows=[['Wohnfläche',area(o),area(o),'100 %']];
    if(a.terrace!=null){
      const cover=a.covered||0;
      if(a.terrace>cover||!cover)rows.push([cover?'Terrasse offen':'Terrasse',size(a.terrace-cover),size((a.terrace-cover)*f.open/100),f.open+' %']);
      if(cover>0)rows.push(['Überdacht',size(cover),size(cover*f.roof/100),f.roof+' %']);
    }
    if(a.balcony!=null)rows.push(['Balkon',size(a.balcony),size(v.balcony),f.balcony+' %']);
    if(a.garden!=null)rows.push(['Garten',size(a.garden),size(v.garden),a.garden<=100?f.first+' %':f.first+' / '+f.middle+(a.garden>300?' / '+f.last:'')+' %']);
    const raw=(a.terrace||0)+(a.balcony||0)+(a.garden||0);
    const total=a.living>0?span(a.living+raw,a.living+raw+v.diff,num)+' m²':'Offen';
    const warnings=(o.extra?.facts||[]).filter(r=>/^(Balkon|Terrasse|Gartenanteil|Garten)$/i.test(r.Merkmal)&&/Preisliste|abweich|unsicher|ungeklärt/i.test(r.Datenstatus));
    return '<div class="surface-list"><div class="surface-row"><b>Fläche</b><b>Original</b><b>Gewichtet</b></div>'+
      rows.map(([name,original,weighted,percent])=>'<div class="surface-row"><span>'+esc(name)+'<small>'+esc(percent)+'</small></span><span>'+esc(original)+'</span><b>'+esc(weighted)+'</b></div>').join('')+
      '<div class="surface-row"><b>Summe</b><span>'+total+'</span><b>'+surface(v)+'</b></div></div>'+
      (a.terrace>0&&a.covered==null?'<p>Überdachter Anteil offen. Die Terrasse zählt vorläufig mit '+num(f.open)+' %.</p>':'')+
      (a.garden>100?'<p>Gartenanteile bis 100 m², von 100 bis 300 m² und darüber werden getrennt gewichtet.</p>':'')+
      warnings.map(r=>'<small>'+esc(r.Merkmal+' · '+r.Datenstatus)+'</small>').join('<br>');
  }
  function result(o,v=calc(o)){
    const {q,a,f}=v;
    const included=Object.entries(extras).filter(([k])=>a[k]!=null);
    return '<div class="val-head"><span>Bereinigt '+(v.ref?'· VPI '+esc(o.vpi?.end||''):'')+'</span><strong>'+units(v)+'</strong></div>'+
      '<small>'+v.status+' · persönliche Vergleichsrechnung</small>'+
      (v.error?'<p class="notice">'+v.error+'</p>':'')+
      breakdown(o,v)+
      '<h4>Im Kaufpreis enthalten</h4>'+
      (included.map(([k,name])=>'<div class="val-line"><span>'+esc(name)+'<small>'+esc(v.estimates[k]||(fields(o)[k]!=null?'Eigene Angabe':'Tabellenwert'))+'</small></span><b>− '+money(a[k])+'</b></div>').join('')||'<p>Keine Zeitwerte hinterlegt.</p>')+
      '<p>Offene Zeitwerte bleiben ohne Abzug. Schätzungen könnt ihr unten anpassen.</p>'+
      (v.error?'':'<details open><summary>Rechenweg</summary>'+
      line('All-in beim Kauf',allValue(q))+
      (v.added?line('Optionen inkl. anteiliger Gebühren','+ '+money(v.added+v.optionFees))+line('Kauf mit Optionen · ca.',money(v.scenario)):'')+
      line('Zeitwerte inkl. gewählter Optionen','− '+money(v.minus+v.added))+
      line('Bereinigter Betrag',money(v.adjusted))+
      (v.ref?line('Zum Kaufzeitpunkt',money(v.adjusted/v.area)+'/m²')+line('Mit VPI · Faktor '+num(v.factor),money(v.adjusted*v.factor)):'')+
      (f.target?line('Abstand zum Ziel je m²',span(v.rate-f.target,v.top-f.target,money)):'')+
      (v.market?line('Kaufpreis je Wohn-m² vs. Bezirk',marketText(v)):'')+
      '</details>')+
      (v.added?'<p>Für Optionen gilt der Kaufpreis als Zeitwert. Nur die anteiligen Nebenkosten bleiben. Dieselbe Option nicht nochmal abziehen.</p>':'')+
      (v.ref?'<p>Zeitwerte zum damaligen Kaufzeitpunkt ansetzen. Die App rechnet den bereinigten Betrag mit dem VPI um.</p>':'')+
      (liveMode==='google'||liveMode==='snapshot'?'':'<small>'+note()+'</small>');
  }
  function field(k,label,val,unit='€',max=''){
    return '<label>'+esc(label)+' ('+unit+')<input data-val="'+esc(k)+'" type="number" inputmode="decimal" min="0" '+(max?'max="'+max+'" ':'')+'step="'+(unit==='Stk.'?'1':'0.01')+'" placeholder="Offen" value="'+esc(val??'')+'" oninput="valuation.update(this)" onchange="valuation.finish(this)"></label>';
  }
  function panel(o){
    const v=calc(o),a=v.a;
    const group=(labels,unit)=>'<div class="val-fields">'+Object.entries(labels).map(([k,l])=>field(k,l,a[k],unit)).join('')+'</div>';
    return '<section id="adjustment" class="adjustment">'+priceSync.bar()+'<div id="val-result" aria-live="polite">'+result(o,v)+'</div>'+
      '<details class="val-edit"><summary>Schätzungen anpassen</summary>'+
      '<p>Zeitwert der enthaltenen Ausstattung beim Kauf. Für Parken alle enthaltenen Stellplätze, Garagen und Carports zusammenzählen. Mit 0 entfällt der Abzug. Ein leeres Feld stellt die Ausgangsschätzung wieder her.</p>'+group(extras,'€')+
      (v.options.length?'<h4>Separat angebotene Optionen</h4><div class="val-fields">'+v.options.map(i=>field(i.key,i.name+' · je '+money(i.value),i.qty,'Stk.',20)).join('')+'</div>':'')+
      '<h4>Vergleich mit dem Bezirk</h4><p>Kaufpreis je Wohn-m² ohne Gebühren und ohne Flächengewichtung. Für die Referenz gilt der VPI-Stand. Verwende einen passenden Wohnungs- oder Hauspreis aus derselben Region und Bauperiode.</p>'+
      field('market','Vergleichspreis',a.market,'€/m²')+
      '<p><a target="_blank" rel="noopener noreferrer" href="https://www.statistik.at/fileadmin/pages/222/ImmobiliendurchschnittspreiseAnwenderhinweise2025.pdf#page=4">Statistik Austria · Vergleichswerte 2025 ↗</a></p>'+
      '<label class="check"><input type="checkbox" data-val="checked" '+(a.checked?'checked':'')+' onchange="valuation.update(this)"> Ausstattung geprüft</label>'+
      '<div class="row"><button data-price-edit onclick="valuation.reset()">Auf Ausgangswerte zurücksetzen</button><button onclick="valuation.jump(obj().id)">Zum Ergebnis ↑</button></div></details>'+
      '<button class="rating-link" onclick="valuation.settings()">Gewichtung für alle Objekte →</button></section>';
  }
  function brief(o,q){
    const v=calc(o,q);
    return '<button class="val-strip" data-object="'+esc(o.id)+'" onclick="valuation.jump(this.dataset.object)"><span>Bereinigt'+(v.ref?' · VPI':'')+'<small>'+v.status+'</small></span><b>'+units(v)+' ›</b></button>';
  }
  function jump(id){
    if(page!=='Detail'||tab!=='Kosten'||obj()?.id!==id)openObj(id,'Kosten');
    $id('adjustment')?.scrollIntoView({block:'start'});
  }
  function settings(){openRating();$id('val-settings')?.scrollIntoView({block:'start'})}
  function preview(){
    return data.slice().sort((a,b)=>stages.rank(a)-stages.rank(b)).map(o=>line(o.name,units(calc(o)))) .join('')+(liveMode==='google'||liveMode==='snapshot'?'':'<p>'+note()+'</p>');
  }
  function controls(){
    const f=params();
    return '<div class="panel adjustment" id="val-settings"><h2>Preisvergleich</h2>'+priceSync.bar()+'<p>Für alle Objekte und beide Profile. Die Wohnfläche zählt zu 100 %. Jeder Gartenabschnitt erhält sein eigenes Gewicht. Das Grundstück wird nicht zusätzlich angesetzt.</p>'+
      '<div class="row"><button data-price-edit onclick="valuation.preset(false)">Gartenstaffel</button><button data-price-edit onclick="valuation.preset(true)">Excel 2020</button></div>'+
      '<p>Excel 2020 setzt Balkon und Terrasse mit 50 % und den gesamten Garten mit 25 % an.</p>'+
      Object.entries(labels).map(([k,l])=>'<label class="val-factor">'+l+'<output>'+num(f[k])+' %</output><input type="range" min="0" max="100" step="1" value="'+f[k]+'" data-val="'+k+'" oninput="valuation.update(this)"></label>').join('')+
      field('target','Optionaler Zielpreis bereinigt',f.target,'€/m²')+
      '<p>Am Zielpreis beträgt der Vorschlag 6 von 10 Punkten. Je 5 % günstiger oder teurer ändert er sich um einen Punkt. Die Übernahme erfolgt einzeln in der persönlichen Bewertung.</p>'+
      '<div id="val-preview" aria-live="polite">'+preview()+'</div></div>';
  }
  function paint(){
    if($id('val-result'))$id('val-result').innerHTML=result(obj());
    if($id('val-preview'))$id('val-preview').innerHTML=preview();
  }
  function update(input){
    if(!priceSync.editable())return;
    if(!input.validity.valid){input.reportValidity();return;}
    const k=input.dataset.val,global=!!input.closest('#val-settings');
    const box=global?state.f:(state.objects[obj().id]??={});
    if(input.type==='range')input.previousElementSibling.textContent=input.value+' %';
    if(input.type==='checkbox')box[k]=input.checked;
    else if(input.value==='')delete box[k];
    else box[k]=input.valueAsNumber;
    if(!global&&k!=='checked'&&k!=='market'){
      delete box.checked;
      document.querySelector('[data-val="checked"]').checked=false;
    }
    persist();paint();
  }
  function finish(el){
    const k=el.dataset.val;
    if(!el.validity.valid)el.reportValidity();
    if(!el.validity.valid||el.value==='')el.value=(k==='target'?state.f.target:calc(obj()).a[k])??'';
  }
  function preset(old){
    if(!priceSync.editable())return;
    Object.assign(state.f,old?{open:50,roof:50,balcony:50,first:25,middle:25,last:25}:defaults);
    persist();$id('val-settings').outerHTML=controls();priceSync.paint();
  }
  function reset(){
    if(!priceSync.editable()||!confirm(liveMode==='google'||liveMode==='snapshot'?'Preisannahmen für dieses Objekt für euch beide zurücksetzen?':'Preisannahmen für dieses Objekt zurücksetzen?'))return;
    delete state.objects[obj().id];persist();render();jump(obj().id);
  }
  function suggestion(o){
    const v=calc(o);
    if(!v.f.target)return '';
    if(!v.grade)return '<p class="notice">Preisvorschlag offen. Bitte in „Kosten“ Ausstattung prüfen. Für Teilrechnungen oder Flächenspannen gibt es keinen Vorschlag.</p>';
    return '<button class="rating-link" onclick="valuation.adopt()">Preis &amp; Wirtschaftlichkeit · '+v.grade+'/10 für '+esc(names[profiles.indexOf(person)])+' übernehmen</button>';
  }
  function adopt(){
    const o=obj(),v=calc(o);
    if(v.grade&&(!o.scores?.[person]?.[0]||confirm('Bisherige Preiswertung für dieses Profil ersetzen?'))){setScore(0,v.grade);render()}
  }
  return {bind,forget,brief,jump,panel,calc,units,surface,areaPair,marketText,extras,controls,preset,reset,update,finish,settings,adopt,suggestion};
})();
