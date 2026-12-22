// Connected mode uses shared price assumptions. Only the demo stores an independent scenario.
const valuation=(()=>{
  const defaults={open:35,roof:50,balcony:30,first:10,middle:5,last:2};
  const labels={open:'Offene Terrasse',roof:'Überdachte Terrasse',balcony:'Balkon',first:'Garten · erste 100 m²',middle:'Garten · nächste 200 m²',last:'Garten · über 300 m²'};
  const extras={kitchen:'Küche',bath:'Bad-Mehrwert',parking:'Parken',sauna:'Sauna',pv:'Photovoltaik',other:'Sonstiges'};
  const areas={living:'Wohnfläche',terrace:'Terrasse gesamt',covered:'Davon überdacht',balcony:'Balkon',garden:'Eigengarten'};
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
  const fields=o=>state.objects[o.id]||{};
  function inputs(o){
    const fact=re=>number(o.extra?.facts?.find(x=>re.test(x.Merkmal))?.Wert);
    const value=name=>number(o.extra?.prices?.find(x=>x.Art==='Vergleich · '+name&&(!x.Währung||x.Währung==='EUR'))?.Betrag);
    const a={living:o.area,terrace:o.terrace,covered:fact(/^(Terrasse überdacht|Überdachte Terrasse)$/i),balcony:fact(/^Balkon$/i),garden:o.garden,
      works:o.renovation,missing:value('Fehlende Ausstattung'),market:value('Bezirkspreis')};
    for(const [k,name] of Object.entries(extras))a[k]=value(name);
    return a;
  }
  const span=(lo,hi,format)=>lo==null?'Offen':format(lo)+(hi!=null&&format(hi)!==format(lo)?' – '+format(hi):'');
  const units=v=>v.rate==null?'Offen':span(v.rate,v.top,n=>num(Math.round(n)))+' €/m²';
  const surface=v=>v.area==null?'Offen':span(v.area,v.high,num)+' m²';
  function calc(o,q=acquisition(o)){
    const user=fields(o),base=inputs(o),a={...base,...user},f=params(),n=k=>Number(a[k]??0);
    const g=n('garden'),t=n('terrace'),c=n('covered'),b=n('balcony'),living=n('living');
    const diff=user.living==null&&o.high>living?o.high-living:0;
    const garden=(Math.min(g,100)*f.first+Math.min(Math.max(0,g-100),200)*f.middle+Math.max(0,g-300)*f.last)/100;
    const terrace=((t-c)*f.open+c*f.roof)/100,balcony=b*f.balcony/100;
    const weighted=living+garden+terrace+balcony;
    const minus=Object.keys(extras).reduce((s,k)=>s+n(k),0);
    const plus=n('works')+n('missing');
    const optionKey=i=>'opt:'+i.name+':'+i.value;
    const options=q.options.map(i=>({...i,key:optionKey(i),qty:n(optionKey(i))}));
    const added=options.reduce((s,i)=>s+i.qty*i.value,0);
    const proportional=q.items.filter(i=>/^(Grunderwerbsteuer|Grundbuch · Eigentum|Makler inkl\. USt\.|Vertrag & Treuhand)$/.test(i.name));
    const optionFees=added&&q.base?cents(proportional.reduce((s,i)=>s+i.value,0)*added/q.base):0;
    const scenario=q.all==null?null:cents(q.all+added+optionFees);
    const adjusted=scenario==null?null:cents(scenario+plus-minus-added);
    const ref=o.status==='Referenz',factor=ref?(o.vpi?.amount>0&&o.price>0?o.vpi.amount/o.price:null):1;
    const error=living<=0?'Wohnfläche ergänzen.':c>t?'Die überdachte Fläche übersteigt die gesamte Terrasse.':Object.keys(a).some(k=>k!=='checked'&&(!Number.isFinite(n(k))||n(k)<0))?'Bitte gültige, positive Beträge und Flächen eingeben.':q.all==null?'Kaufpreis oder Nebenkosten fehlen.':adjusted<=0?'Abzüge prüfen. Sie erreichen oder übersteigen den Gesamtbetrag.':!factor?'VPI für die Referenz fehlt.':'';
    const area=living>0&&t>=c?weighted:null,high=area==null?null:area+diff;
    const rate=error?null:adjusted*factor/high,top=error?null:adjusted*factor/area;
    const checked=user.checked&&q.status!=='Teilrechnung'&&!diff&&!error;
    const grade=checked&&f.target>0?Math.max(1,Math.min(10,6-Math.round((rate/f.target-1)*20))):null;
    const market=n('market'),delta=market>0&&living>0&&!diff&&q.price&&factor?(q.price*factor/living/market-1)*100:null;
    const status=error?'Offen':q.status==='Teilrechnung'?'Teilrechnung':diff?'Vorläufig · Flächenspanne':!checked?'Vorläufig':q.status==='Schätzung'?'Mit geschätzten Nebenkosten':'Geprüfte Eingaben';
    return {q,a,f,base,area,high,garden,terrace,balcony,minus,plus,options,added,optionFees,scenario,adjusted,ref,factor,error,rate,top,status,grade,delta,diff,market};
  }
  const line=(name,value)=>'<div class="val-line"><span>'+esc(name)+'</span><b>'+esc(value)+'</b></div>';
  const marketText=v=>v.delta==null?'Offen':(v.delta>0?'+':'')+num(v.delta)+' %';
  function result(o,v=calc(o)){
    const {q,a,f}=v;
    return '<div class="val-head"><span>Bereinigt '+(v.ref?'· VPI '+esc(o.vpi?.end||''):'')+'</span><strong>'+units(v)+'</strong></div>'+
      '<small>'+v.status+' · persönliche Vergleichsrechnung</small>'+
      (v.error?'<p class="notice">'+v.error+'</p>':
      '<details open><summary>Rechenweg</summary>'+
      line('Wohnfläche',span(a.living,+a.living+v.diff,num)+' m²')+
      line('Terrasse und Balkon gewichtet','+ '+num(v.terrace+v.balcony)+' m²')+line('Garten gewichtet','+ '+num(v.garden)+' m²')+
      line('Vergleichsfläche',surface(v))+
      line('All-in beim Kauf',allValue(q))+
      (v.added?line('Optionen inkl. anteiliger Gebühren','+ '+money(v.added+v.optionFees))+line('Kauf mit Optionen · ca.',money(v.scenario)):'')+
      line('Nötige Arbeiten und Ergänzungen','+ '+money(v.plus))+line('Zeitwerte inkl. gewählter Optionen','− '+money(v.minus+v.added))+
      line('Bereinigter Betrag',money(v.adjusted))+
      (v.ref?line('Zum Kaufzeitpunkt',money(v.adjusted/v.area)+'/m²')+line('Mit VPI · Faktor '+num(v.factor),money(v.adjusted*v.factor)):'')+
      (f.target?line('Abstand zum Ziel je m²',span(v.rate-f.target,v.top-f.target,money)):'')+
      (v.market?line('Kaufpreis je Wohn-m² vs. Bezirk',marketText(v)):'')+
      '</details>')+
      (v.status==='Vorläufig'||v.diff||v.status==='Teilrechnung'?'<p>Leere Zusatzfelder zählen mit 0. Ohne Angabe zur Überdachung zählt die Terrasse als offen. Flächen und enthaltene Extras prüfen.</p>':'')+
      (v.added?'<p>Für Optionen gilt der volle Kaufpreis als Zeitwert. Nur die geschätzten anteiligen Nebenkosten bleiben im Vergleich. Keinen weiteren Abzug für dieselbe Option eintragen.</p>':'')+
      (v.ref?'<p>Gesamter Vergleichsbetrag in Kaufkraft zum Indexstand. Bitte Zeitwerte und Ergänzungen zum damaligen Kaufzeitpunkt eintragen.</p>':'')+
      (liveMode==='google'||liveMode==='snapshot'?'':'<small>'+note()+'</small>');
  }
  function field(k,label,val,unit='€',max=''){
    return '<label>'+esc(label)+' ('+unit+')<input data-val="'+esc(k)+'" type="number" inputmode="decimal" min="0" '+(max?'max="'+max+'" ':'')+'step="'+(unit==='Stk.'?'1':'0.01')+'" placeholder="Offen" value="'+esc(val??'')+'" oninput="valuation.update(this)" onchange="valuation.finish(this)"></label>';
  }
  function panel(o){
    const v=calc(o),a=v.a;
    const group=(labels,unit)=>'<div class="val-fields">'+Object.entries(labels).map(([k,l])=>field(k,l,a[k],unit)).join('')+'</div>';
    return '<section id="adjustment" class="adjustment">'+priceSync.bar()+'<div id="val-result" aria-live="polite">'+result(o,v)+'</div>'+
      '<details class="val-edit"><summary>Flächen und Ausstattung bearbeiten</summary>'+
      '<h4>Flächen</h4><p>Terrasse inklusive überdachtem Anteil. Nur den privat nutzbaren Garten eintragen. Wohnfläche nur bei geklärter Abweichung ändern.</p>'+group(areas,'m²')+
      '<h4>Im Kaufpreis enthalten · abziehen</h4><p>Zeitwert zum Kaufzeitpunkt. Beim Bad zählt nur die Mehrausstattung. Unter Parken den Gesamtwert aller enthaltenen Stellplätze, Garagen und Carports eintragen.</p>'+group(extras,'€')+
      '<h4>Zusätzlich nötig · dazurechnen</h4><p>Nur noch offene Ausgaben für euren Vergleichsstandard. Jeden Posten einmal zählen.</p>'+group({works:'Sofortinvestitionen',missing:'Fehlende Ausstattung'},'€')+
      (v.options.length?'<h4>Separat angebotene Optionen</h4><div class="val-fields">'+v.options.map(i=>field(i.key,i.name+' · je '+money(i.value),i.qty,'Stk.',20)).join('')+'</div>':'')+
      '<h4>Vergleich mit dem Bezirk</h4><p>Kaufpreis je Wohn-m² ohne Gebühren und ohne Flächengewichtung. Für die Referenz gilt der VPI-Stand. Verwende einen passenden Wohnungs- oder Hauspreis aus derselben Region und Bauperiode.</p>'+
      field('market','Vergleichspreis',a.market,'€/m²')+
      '<p><a target="_blank" rel="noopener noreferrer" href="https://www.statistik.at/fileadmin/pages/222/ImmobiliendurchschnittspreiseAnwenderhinweise2025.pdf#page=4">Statistik Austria · Vergleichswerte 2025 ↗</a></p>'+
      '<label class="check"><input type="checkbox" data-val="checked" '+(a.checked?'checked':'')+' onchange="valuation.update(this)"> Flächen und Ausstattung geprüft</label>'+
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
    if(!v.grade)return '<p class="notice">Preisvorschlag offen. Bitte in „Kosten“ Flächen und Ausstattung prüfen. Für Teilrechnungen oder Flächenspannen gibt es keinen Vorschlag.</p>';
    return '<button class="rating-link" onclick="valuation.adopt()">Preis &amp; Wirtschaftlichkeit · '+v.grade+'/10 für '+esc(names[profiles.indexOf(person)])+' übernehmen</button>';
  }
  function adopt(){
    const o=obj(),v=calc(o);
    if(v.grade&&(!o.scores?.[person]?.[0]||confirm('Bisherige Preiswertung für dieses Profil ersetzen?'))){setScore(0,v.grade);render()}
  }
  const rows=()=>[
    ['Bereinigt je m² · Referenz mit VPI',o=>units(calc(o))],
    ['Vergleichsfläche',o=>surface(calc(o))],
    ['Bereinigter Betrag · Referenz mit VPI',o=>{const v=calc(o);return v.error?'Offen':money(v.adjusted*v.factor)}],
    ['Rechenstand',o=>calc(o).status],
    ['Kauf mit gewählten Optionen',o=>{const v=calc(o);return v.added?'ca. '+money(v.scenario):'–'}],
    ['Zu ergänzen inkl. Arbeiten',o=>money(calc(o).plus)],
    ['Abzug inkl. Optionen',o=>{const v=calc(o);return money(v.minus+v.added)}],
    ['Bezirk · Abweichung je Wohn-m²',o=>marketText(calc(o))]
  ];
  return {bind,forget,brief,jump,panel,calc,rows,controls,preset,reset,update,finish,settings,adopt,suggestion};
})();

