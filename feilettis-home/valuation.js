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
    if(a.garden!=null){
      const g=a.garden;
      const tier=(name,m,p)=>rows.push([name,size(m),size(m*p/100),p+' %']);
      tier(g>100?'Garten bis 100 m²':'Garten',Math.min(g,100),f.first);
      if(g>100)tier('Garten 100–300 m²',Math.min(g-100,200),f.middle);
      if(g>300)tier('Garten über 300 m²',g-300,f.last);
    }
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
  function costTable(o,v){
    const priceFormat=new Intl.NumberFormat('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2});
    const row=(title,amount,low,high=low,style='')=>{
      const valid=amount!=null&&low>0&&high>=low;
      const rate=valid?span(amount/high,amount/low,n=>num(Math.round(n))):'Offen';
      return '<tr class="'+style+'"><th scope="row"><small>'+esc(title)+'</small>'+rate+'</th><td>'+
        (low>0?span(low,high,num):'Offen')+'</td><td>'+(amount==null?'Offen':Number.isInteger(amount)?eur(amount):priceFormat.format(amount)+' €')+(amount!=null?projected(o):'')+'</td></tr>';
    };
    const {q}=v, high=o.high>o.area?o.high:o.area;
    return '<table class="cost-math" aria-label="Preis je Quadratmeter, Fläche und Kosten"><thead><tr><th scope="col">€/m²</th><th scope="col">m²</th><th scope="col">Kosten</th></tr></thead><tbody>'+
      row('Kaufpreis',currentValue(o,q.price),o.area,high)+
      row(q.status==='Teilrechnung'?'All-in · Teilbetrag':q.status==='Schätzung'?'All-in · geschätzt':'All-in',currentValue(o,q.all),o.area,high)+
      row(v.ref?'Bereinigt · VPI':'Bereinigt',v.error?null:v.adjusted*v.factor,v.area,v.high,'adjusted')+
      '</tbody></table><small class="math-note">'+esc(v.status)+' · €/m² gerundet'+(v.diff?' · Größere Fläche ergibt den niedrigeren Preis je m².':'')+'</small>';
  }
  function marketScale(o,v){
    const demo=!liveMode&&o.source==='Demodaten'&&o.type==='Doppelhaushälfte';
    const offers=demo?[[95,339000],[103,425000],[111,499000],[108,540000]].map(([m,p])=>({Segment:'Haus',Abruf:'Beispiel',Wohnfläche_m2:m,Angebot_EUR:p})):o.extra?.offers||[];
    const groups=new Map();
    function listingKey(raw){
      try{
        const u=new URL(raw);
        if(u.protocol!=='https:'||u.username||u.password)return '';
        const path=u.pathname.replace(/\/+$/,'');
        const code=/(?:^|\.)willhaben\.at$/.test(u.hostname)&&path.match(/(\d{6,})$/);
        return code?'wh-'+code[1]:u.origin+path;
      }catch{return ''}
    }
    const own=listingKey(o.listing);
    for(const x of offers){
      const size=number(x.Wohnfläche_m2),price=number(x.Angebot_EUR),key=size+'-'+price;
      const url=demo?key:listingKey(x.Original_Link);
      if(!url||url===own||!(size>0&&price>0)||(!demo&&!/^\d{4}-\d{2}-\d{2}$/.test(x.Abruf)))continue;
      if(!groups.has(x.Abruf))groups.set(x.Abruf,{seen:new Set(),sample:[]});
      const {seen,sample}=groups.get(x.Abruf);
      if(seen.has(url)||seen.has(key))continue;
      seen.add(key);seen.add(url);sample.push({size,price,rate:price/size,url:x.Original_Link});
    }
    const dates=[...groups.keys()].sort().reverse();
    const stamp=dates.find(d=>groups.get(d).sample.length>=3);
    const sample=groups.get(stamp)?.sample||[];
    const header='<section class="offer-band"><h4>'+(demo?'Beispiel für eine Angebotsspanne':'Angebote in '+esc(o.place||'der Umgebung'))+'</h4>';
    if(sample.length<3)return header+'<small>Für eine Spanne fehlen Vergleichsangebote. Mindestens drei aus demselben Ort und Segment erforderlich.</small></section>';
    sample.sort((x,y)=>x.rate-y.rate);
    const low=sample[0].rate,high=sample.at(-1).rate;
    const value=v.ref?o.vpi?.amount:(v.q.listing??v.q.price);
    const raw=value>0&&o.area>0?value/o.area:null,start=raw!=null&&o.high>o.area?value/o.high:raw;
    const pos=n=>high===low?50:Math.min(100,Math.max(0,100*(n-low)/(high-low)));
    const desc=raw==null?'Preis offen':raw<low?'unter der Spanne':start>high?'über der Spanne':start<low||raw>high?'teilweise außerhalb':'in der Spanne';
    const legend=v.ref?'Kaufpreis mit VPI':v.q.listing!=null?'Inserat':'Kaufpreis';
    const dots=sample.map(x=>'<i style="left:'+pos(x.rate)+'%"></i>').join('');
    const marker=raw==null?'':'<b style="left:'+pos(start)+'%;width:'+(pos(raw)-pos(start))+'%"></b>';
    return header+'<div class="offer-marker">'+esc(legend)+' · <strong>'+(raw==null?'Offen':per(o,value)+' / m²')+'</strong> · '+desc+'</div>'+
      '<div class="offer-track" aria-hidden="true">'+dots+marker+'</div>'+
      '<div class="offer-bounds"><b>'+money(low)+'/m²</b><b>'+money(high)+'/m²</b></div>'+
      '<small>'+sample.length+' '+(sample[0]&&offers[0].Segment==='Haus'?'Häuser':'Wohnungen')+' · '+num(Math.min(...sample.map(x=>x.size)))+'–'+num(Math.max(...sample.map(x=>x.size)))+' m² · '+(demo?'Erfundene Beispielwerte':'Abruf '+stamp.split('-').reverse().join('.'))+'</small>'+
      (!demo&&dates[0]!==stamp?'<small>Neuere Stichprobe unvollständig. Letzter vollständiger Stand angezeigt.</small>':'')+
      (!demo&&Date.now()-Date.parse(stamp+'T12:00:00Z')>14*86400000?'<small>Älter als zwei Wochen. Angebote vor dem Vergleich prüfen.</small>':'')+
      '<details class="offer-data"><summary>'+(demo?'Beispiele ansehen':'Angebote und Quellen ansehen')+'</summary><p>Angebotspreise je Wohn-m² ohne Nebenkosten. Größe, Baujahr und Ausstattung können abweichen. Die Stichprobe ist eine Momentaufnahme. Inserate können sich ändern oder auslaufen.</p>'+
      sample.map(x=>'<div class="val-line"><span>'+(link(x.url,size(x.size)+' · '+money(x.price))||esc(size(x.size)+' · '+money(x.price)))+'</span><b>'+money(x.rate)+'/m²</b></div>').join('')+'</details></section>';
  }
  function result(o,v=calc(o)){
    const {q,a,f}=v;
    const included=Object.entries(extras).filter(([k])=>a[k]!=null);
    const total=v.adjusted*v.factor;
    const formula=area=>line(eur(total)+' ÷ '+size(area),money(total/area)+'/m²');
    return costTable(o,v)+marketScale(o,v)+
      (v.error?'<p class="notice">'+esc(v.error)+'</p>':'')+
      '<details class="calc-steps"><summary>Wie wird der Preis bereinigt?</summary>'+
      '<h4>1 · Fläche gewichten</h4>'+breakdown(o,v)+
      '<h4>2 · Kosten bereinigen</h4>'+
      line(v.ref?'Kaufpreis damals':'Kaufpreis',eur(q.price))+
      (q.required?line('Pflichtzukäufe','+ '+eur(q.required)):'')+
      q.items.map(x=>line(x.name,'+ '+eur(x.value))).join('')+
      line('All-in beim Kauf',allValue(q))+
      (v.added?line('Gewählte Optionen','+ '+eur(v.added))+line('Nebenkosten der Optionen · ca.','+ '+eur(v.optionFees))+line('Kauf mit Optionen · ca.',eur(v.scenario)):'')+
      (included.map(([k,name])=>'<div class="val-line"><span>'+esc(name)+'<small>'+esc(v.estimates[k]||(fields(o)[k]!=null?'Eigene Angabe':'Tabellenwert'))+'</small></span><b>− '+eur(a[k])+'</b></div>').join('')||'<p>Keine Zeitwerte hinterlegt.</p>')+
      (v.added?line('Zeitwert der Optionen','− '+eur(v.added))+'<small>Nur die anteiligen Nebenkosten bleiben. Gewählte Optionen nicht nochmals abziehen.</small>':'')+
      line(v.ref?'Bereinigt zum Kaufzeitpunkt':'Bereinigter Betrag',eur(v.adjusted))+
      (v.ref&&v.factor&&v.adjusted!=null?line('VPI '+o.vpi.start+' bis '+o.vpi.end+' · × '+v.factor.toLocaleString('de-AT',{maximumFractionDigits:5}),eur(total)):'')+
      (v.error?'':'<h4>3 · Kosten durch gewichtete Fläche teilen</h4>'+formula(v.high)+(v.diff?formula(v.area):'')+
      '<small>Die Rechnung verwendet ungerundete Werte.</small>'+
      (f.target?line('Abstand zum Ziel je m²',span(v.rate-f.target,v.top-f.target,money)):'')+
      (v.market?line('Abstand zum eigenen Vergleichspreis',marketText(v)):'') )+
      '</details>';
  }
  // Local money input accepts Austrian thousands groups and decimal commas.
  function amount(raw){
    const t=raw.trim().replace(/^€\s*|\s*€$/g,'');
    if(!/^(?:\d+|\d{1,3}(?:[.\s]\d{3})+)(?:,\d{1,2})?$/.test(t)&&!/^\d+\.\d{1,2}$/.test(t))return null;
    const value=number(t);
    return value!=null&&value>=0&&Number.isSafeInteger(Math.round(value*100))?value:null;
  }
  function field(k,label,val,unit='€',max=''){
    const euro=unit==='€',display=val==null?'':euro?num(val):val;
    const kind=euro?'type="text" inputmode="decimal" autocomplete="off" maxlength="24"':'type="number" inputmode="decimal" min="0" '+(max?'max="'+max+'" ':'')+'step="'+(unit==='Stk.'?'1':'0.01')+'"';
    return '<label>'+esc(label)+' ('+unit+')<input data-val="'+esc(k)+'" '+kind+' placeholder="Offen" value="'+esc(display)+'" oninput="valuation.update(this)" onchange="valuation.finish(this)">'+
      (euro?'<small class="amount-error" role="status"></small>':'')+'</label>';
  }
  function panel(o){
    const v=calc(o),a=v.a;
    const group=(labels,unit)=>'<div class="val-fields">'+Object.entries(labels).map(([k,l])=>field(k,l,a[k],unit)).join('')+'</div>';
    return '<section id="adjustment" class="adjustment"><div id="val-result" aria-live="polite">'+result(o,v)+'</div>'+
      '<div class="val-edit" id="cost-extras"><h4>Ausstattung anpassen</h4>'+priceSync.bar()+
      (liveMode==='google'||liveMode==='snapshot'?'':'<small>'+note()+'</small>')+
      '<p>Nur enthaltene Ausstattung abziehen. 0 € bedeutet kein Abzug. Ein leeres Feld übernimmt wieder den Ausgangswert.</p>'+group(extras,'€')+
      (v.options.length?'<h4>Separat angebotene Optionen</h4><div class="val-fields">'+v.options.map(i=>field(i.key,i.name+' · je '+money(i.value),i.qty,'Stk.',20)).join('')+'</div>':'')+
      '<details><summary>Eigener Vergleichspreis im Bezirk</summary><p>Kaufpreis je Wohn-m² ohne Gebühren und ohne Flächengewichtung. Für die Referenz gilt der VPI-Stand. Verwende einen passenden Wohnungs- oder Hauspreis aus derselben Region und Bauperiode.</p>'+
      field('market','Vergleichspreis',a.market,'€/m²')+
      '<p><a target="_blank" rel="noopener noreferrer" href="https://www.statistik.at/fileadmin/pages/222/ImmobiliendurchschnittspreiseAnwenderhinweise2025.pdf#page=4">Statistik Austria · Vergleichswerte 2025 ↗</a></p></details>'+
      '<label class="check"><input type="checkbox" data-val="checked" '+(a.checked?'checked':'')+' onchange="valuation.update(this)"> Ausstattung geprüft</label>'+
      '<div class="row"><button data-price-edit onclick="valuation.reset()">Auf Ausgangswerte zurücksetzen</button><button onclick="valuation.jump(obj().id)">Zum Ergebnis ↑</button></div></div>'+
      '<button class="rating-link" onclick="valuation.settings()">Gewichtung für alle Objekte →</button></section>';
  }
  function brief(o,q){
    const v=calc(o,q);
    return '<button class="val-strip" data-object="'+esc(o.id)+'" onclick="valuation.jump(this.dataset.object)"><span>Bereinigt'+(v.ref?' · VPI':'')+'<small>'+v.status+'</small></span><b>'+units(v)+(v.rate!=null?projected(o):'')+' ›</b></button>';
  }
  function jump(id){
    if(page!=='Detail'||tab!=='Kosten'||obj()?.id!==id)openObj(id,'Kosten');
    $id('adjustment')?.scrollIntoView({block:'start'});
  }
  function settings(){openRating();$id('val-settings')?.scrollIntoView({block:'start'})}
  function preview(){
    return data.slice().sort((a,b)=>stages.rank(a)-stages.rank(b)).map(o=>line(o.name+' · '+roomLabel(o.rooms),units(calc(o))+(o.vpi?' · hochgerechnet':''))) .join('')+(liveMode==='google'||liveMode==='snapshot'?'':'<p>'+note()+'</p>');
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
    const out=$id('val-result');
    if(out){
      const open=['.calc-steps','.offer-data'].filter(k=>out.querySelector(k)?.open);
      out.innerHTML=result(obj());
      for(const k of open){const d=out.querySelector(k);if(d)d.open=true}
    }
    if($id('val-preview'))$id('val-preview').innerHTML=preview();
  }
  function update(input){
    if(!priceSync.editable()&&input.closest('#val-settings'))return;
    const currency=input.type==='text',blank=input.value==='';
    const value=currency?amount(input.value):input.valueAsNumber;
    if(currency){
      const error=!blank&&value==null?'Bitte z. B. 10.000 oder 10.000,50 eingeben. Letzter gültiger Wert bleibt aktiv.':'';
      input.setCustomValidity(error);
      input.nextElementSibling.textContent=error;
      if(error)return;
    }
    if(!input.validity.valid){input.reportValidity();return;}
    const k=input.dataset.val,global=!!input.closest('#val-settings');
    const box=global?state.f:(state.objects[obj().id]??={});
    if(input.type==='range')input.previousElementSibling.textContent=input.value+' %';
    if(input.type==='checkbox')box[k]=input.checked;
    else if(input.value==='')delete box[k];
    else box[k]=value;
    if(!global&&k!=='checked'&&k!=='market'){
      delete box.checked;
      document.querySelector('[data-val="checked"]').checked=false;
    }
    persist();paint();
  }
  function finish(el){
    const k=el.dataset.val;
    if(el.type==='text'){
      if(!el.validity.valid){el.reportValidity();return}
      const value=calc(obj()).a[k];
      el.value=value==null?'':num(value);
      return;
    }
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
