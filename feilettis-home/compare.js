// The page owns scrolling. Narrow screens label every value when showing 3 or 4 objects.
function comparison(app){
  const pool=data.slice().sort((a,b)=>stages.rank(a)-stages.rank(b));
  const list=pool.filter(o=>selected.has(o.id)),count=list.length;
  const wasOpen=$id('picker')?.open;
  const picker='<details id="picker" '+(count<2||wasOpen?'open':'')+'><summary>Auswahl ändern · '+count+' von 4</summary>'+
    '<div class="picks">'+pool.map(o=>'<label class="check"><input type="checkbox" '+(selected.has(o.id)?'checked':'')+
    ' onchange="toggle(\''+o.id+'\')">'+esc(o.id)+' · '+esc(o.name)+(archived(o)?' · '+esc(o.status):'')+'</label>').join('')+
    '</div>'+(count>=2?'<button onclick="$id(\'picker\').open=false">Fertig</button>':'')+'</details>';
  const top='<div class="top"><div><div class="eyebrow">Immobiliensuche</div><h1>Vergleich</h1></div><button onclick="go(\'Übersicht\')">Zur Übersicht</button></div>'+picker;
  if(count<2){app.innerHTML=top+'<p class="panel">Wähle zwei bis vier Immobilien aus.</p>';return}
  const objects=list.map(o=>({o,v:valuation.calc(o),short:o.place||o.name}));
  const groups={
    Kosten:[
      ['Kaufpreis je Wohn-m²',({o})=>o.price>0&&o.area>0?per(o)+' / m²':'Offen','plain'],
      ['Bereinigt je gewichtetem m²',({v})=>valuation.units(v),'key'],
      ['Rechenstand',({v,o})=>v.status+(v.ref&&v.rate!=null?' · VPI '+o.vpi.end:'')],
      ['Inseratspreis',({v})=>money(v.q.listing)],
      ['Kaufpreis',({v})=>money(v.q.price)],
      ['Pflichtzukäufe',({v})=>v.q.required?money(v.q.required):'–'],
      ['Erwerbsnebenkosten',({v})=>eur(v.q.fees)],
      ['All-in beim Kauf',({v})=>allValue(v.q)],
      ['All-in je Wohn-m²',({o,v})=>v.q.all!=null&&o.area>0?per(o,v.q.all)+' / m²':'Offen'],
      ['Inkl. gewählter Optionen',({v})=>v.added?'ca. '+money(v.scenario):'–'],
      ['Ausstattung abgezogen',({v})=>money(v.minus+v.added)],
      ['Bereinigter Betrag',({v})=>v.error?'Offen':money(v.adjusted*v.factor)],
      ['Preisstand',({o})=>o.priceDate||'Offen'],
      ['Kaufpreis mit VPI',({o})=>o.vpi?money(o.vpi.amount)+' · '+o.vpi.end:'–'],
      ['VPI je Wohn-m²',({o})=>o.vpi?per(o,o.vpi.amount)+' / m²':'–'],
      ['Abweichung vom Bezirk',({v})=>valuation.marketText(v)],
      ['Monatliche Vorschreibung',({o})=>o.monthly==null?'Offen':eur(o.monthly)+(o.since?' ab '+o.since:'')]
    ],
    Wohnen:[
      ['Objektstatus',({o})=>o.status],['Zimmer',({o})=>num(o.rooms)],
      ['Wohnfläche',({o})=>area(o)],
      ['Terrasse · Fläche → gewichtet',({v})=>valuation.areaPair(v.a.terrace,v.terrace)],
      ['Balkon · Fläche → gewichtet',({v})=>valuation.areaPair(v.a.balcony,v.balcony)],
      ['Garten · Fläche → gewichtet',({v})=>valuation.areaPair(v.a.garden,v.garden)],
      ['Gewichtete Gesamtfläche',({v})=>valuation.surface(v),'key'],
      ...Object.entries(valuation.extras).map(([field,label])=>[label+' · Zeitwert',({v})=>v.a[field]==null?'–':money(v.a[field])+(v.estimates[field]?' · geschätzt':'')])
    ],
    Mobilität:[['KNAPP · Auto',({o})=>minutes(o.knapp)],['VTU · Auto',({o})=>minutes(o.vtu)],['Jakominiplatz · Öffis',({o})=>minutes(o.jako)]],
    Bewertung:[...profiles.map((p,j)=>[names[j],({o})=>formatScore(o,p)]),
      ...['Plus','Minus'].map(t=>[t,({o})=>o.extra?.points?.filter(r=>r.Typ.startsWith(t)).map(r=>r.Beschreibung).join('\n')||'Noch offen']),
      ['Prüfthemen',({o})=>(o.risks||[]).join('\n')||'Prüfung offen'],['Notizen',({o})=>o.notes||'–']]
  };
  if(!Object.hasOwn(groups,section))section='Alles';
  function row([title,fn,kind='']){
    const values=objects.map(fn);
    if(onlyDiff&&new Set(values).size<2)return '';
    if(!kind&&values.every(x=>x==='–'||x==='Offen'||x==='Noch offen'))return '';
    return '<div class="compare-line '+kind+'"><h3>'+esc(title)+'</h3><div class="compare-items">'+
      objects.map(({o,short},i)=>'<div class="compare-value"><span class="compare-who">'+esc(o.id+' · '+short)+'</span><span>'+esc(values[i])+'</span></div>').join('')+'</div></div>';
  }
  let body='';
  for(const [name,rows] of Object.entries(groups)){
    if(section!=='Alles'&&section!==name)continue;
    const lines=rows.map(row).join('');
    if(!lines)continue;
    body+='<section class="compare-block"><h2>'+esc(name)+'</h2>'+lines+
      (name==='Kosten'?'<p class="compare-note">Der normale Preis bezieht sich auf die Wohnfläche. Bereinigt zählen die Kaufnebenkosten und die gewichteten Außenflächen mit. Enthaltene Ausstattung wird abgezogen.'+
      (objects.some(({v})=>v.ref)?' Bei der Referenz steht oben der damalige Kaufpreis je m². Der bereinigte Wert berücksichtigt die Inflation.':'')+'</p>':'')+'</section>';
  }
  const cover=objects.map(({o})=>'<button class="compare-object '+(archived(o)?'inactive':'')+'" onclick="openObj(\''+o.id+'\')">'+
    '<span class="compare-photo">'+picture(o)+'</span><small>'+esc(o.id)+' · '+esc(o.status)+'</small><b>'+esc(o.name)+' ↗</b></button>').join('');
  const headers=objects.map(({o,short})=>'<button onclick="openObj(\''+o.id+'\',\'Kosten\')">'+esc(o.id)+' · '+esc(short)+'</button>').join('');
  app.innerHTML=top+'<div class="compare-page count-'+count+'" style="--objects:'+count+'">'+
    '<div class="compare-items compare-covers">'+cover+'</div>'+
    '<div class="compareControls"><select aria-label="Vergleichsbereich" onchange="section=this.value;comparison($id(\'app\'))">'+options(['Alles',...Object.keys(groups)],section)+'</select>'+
    '<label class="check"><input type="checkbox" '+(onlyDiff?'checked':'')+' onchange="onlyDiff=this.checked;comparison($id(\'app\'))">Nur Unterschiede</label></div>'+
    '<div class="compare-items compare-head">'+headers+'</div>'+(body||'<p class="panel">Keine Unterschiede in diesem Bereich.</p>')+'</div>';
}
