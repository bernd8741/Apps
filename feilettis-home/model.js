  function number(v){
    if(typeof v==='number')return Number.isFinite(v)?v:null;
    if(v==null||String(v).trim()==='')return null;
    let s=String(v).replace(/\s|€|EUR|%/g,'');
    if(!/^-?\d[\d.,]*$/.test(s))return null;
    if(!s||s==='-')return null;
    if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');
    else if(/^-?\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');
    const n=Number(s);return Number.isFinite(n)?n:null;
  }
  function records(rows){
    if(!rows?.length)return [];
    const hi=rows.findIndex(r=>r.some(c=>/_ID$/.test(String(c).trim())));
    if(hi<0)return [];
    const h=rows[hi].map(c=>String(c).trim());
    return rows.slice(hi+1).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]??'']).filter(([k])=>k)));
  }

function month(value){
  const date=String(value).trim();
  if(/^\d{4}-\d\d/.test(date))return date.slice(0,7);
  const local=date.match(/^(?:\d{1,2}\.)?(\d{1,2})\.(\d{4})$/);
  return local?local[2]+'-'+local[1].padStart(2,'0'):'';
}
function inflation(indices,contract){
  const start=month(contract?.Datum),price=number(contract?.Betrag);
  if(!start||price==null)return null;
  const valid=indices.filter(x=>/^VPI\b/i.test(x.Reihe)&&number(x.Indexwert)>0&&month(x.Bezugsmonat));
  const base=valid.find(x=>month(x.Bezugsmonat)===start);
  if(!base)return null;
  const latest=valid.filter(x=>x.Reihe===base.Reihe&&month(x.Bezugsmonat)>start)
    .sort((a,b)=>month(b.Bezugsmonat).localeCompare(month(a.Bezugsmonat)))[0];
  if(!latest)return null;
  const ratio=number(latest.Indexwert)/number(base.Indexwert);
  return {start,end:month(latest.Bezugsmonat),series:base.Reihe,amount:price*ratio,rate:(ratio-1)*100,status:latest.Status};
}
// Images are associated only via the object ID. Never request third-party image URLs.
function galleryFor(rows){
  const rank=r=>number(r.Reihenfolge)??(/außen|fassade|aussen/i.test(r.Motiv)?1000:2000);
  return rows.sort((a,b)=>rank(a)-rank(b)).flatMap(r=>{
    const encoded=String(r.WebP_1||'')+String(r.WebP_2||'');
    if(encoded.length>96000||!/^UklG[A-Za-z0-9+/]{4,}={0,2}$/.test(encoded))return [];
    try{
      const head=atob(encoded.slice(0,16));
      if(head.slice(8)!=='WEBP')return [];
    }catch{return []}
    return [{src:'data:image/webp;base64,'+encoded,caption:r.Bildtitel||r.Motiv||'Objektbild',source:r.Original_Link}];
  });
}
function convert(tables){
  const groups=tables.map(records);
  const group=(key,field)=>groups.find(g=>g.some(r=>r[key]&&(!field||r[field])))?.filter(r=>r[key])||[];
  const objects=group('Objekt_ID','Anzeigename');
  const indices=group('Index_ID');
  const scores=group('Bewertung_ID'),settings=group('Einstellung_ID');
  const persons=[...new Set([...settings,...scores].map(r=>r.Person).filter(Boolean))].slice(0,2);
  const labels=['Person A','Person B'];
  const newPrefs={'Person A':[...weights],'Person B':[...weights]};
  for(const r of settings){
    const p=labels[persons.indexOf(r.Person)],i=cats.indexOf(r.Kategorie);
    const n=number(r['Persönliches Gewicht %'])??number(r['Gewichtsvorschlag %']);
    if(p&&i>=0&&n!=null&&n>=0&&n<=100)newPrefs[p][i]=n<=1?n*100:n;
  }
  const result=objects.filter(r=>/^[RH]\d+$/.test(r.Objekt_ID)&&r.Anzeigename).map(r=>{
    const id=r.Objekt_ID,byId=k=>group(k).filter(x=>x.Objekt_ID===id);
    const facts=byId('Angabe_ID'),points=byId('Punkt_ID'),risks=byId('Risiko_ID'),routes=byId('Route_ID');
    const prices=byId('Eintrag_ID').reverse().sort((a,b)=>String(b.Datum).localeCompare(String(a.Datum)));
    const euro=re=>prices.find(x=>re.test(x.Art)&&(!x.Währung||x.Währung==='EUR')&&number(x.Betrag)!=null);
    const contract=euro(/^Vertraglicher Kaufpreis$/i);
    const offer=contract||euro(/^(Inseratspreis|Kaufpreis)$/i);
    const monthly=euro(/^Monatliche Vorschreibung gesamt$/i);
    const reference=r.Rolle==='Referenz'||id.startsWith('R');
    const val=(...names)=>number(facts.find(x=>names.includes(x.Merkmal))?.Wert);
    const areas=facts.filter(x=>/^Wohn(nutz)?fläche( laut .*)?$/i.test(x.Merkmal)).map(x=>number(x.Wert)).filter(n=>n>0);
    const sc={};
    for(const x of scores.filter(x=>x.Objekt_ID===id)){
      const p=labels[persons.indexOf(x.Person)],i=cats.indexOf(x.Kategorie),n=number(x['Wertung 1–10']);
      if(p&&i>=0&&n>=1&&n<=10){sc[p]??={};sc[p][i]=n}
    }
    function drive(target,mode){
      const matching=routes.filter(x=>target.test(x.Ziel)&&mode.test(x.Verkehrsmittel)&&number(x.Minuten)!=null).reverse().sort((a,b)=>String(b.Stand).localeCompare(String(a.Stand)));
      const row=matching.find(x=>/^Tür.zu.Tür\b/i.test(x['Abschnitt/Umfang']))||matching.find(x=>/^Richtwert\b/i.test(x['Abschnitt/Umfang']));
      return number(row?.Minuten);
    }
    return {id,photos:galleryFor(byId('Bild_ID')),name:r.Anzeigename,type:r.Objektart,status:reference?'Referenz':r.Status||'Offen',place:r['Ort/Gemeinde'],postal:r.PLZ,address:r.Adresse,
      price:number(offer?.Betrag),priceType:offer?.Art,priceDate:offer?.Datum,vpi:reference?inflation(indices,contract):null,
      monthly:number(monthly?.Betrag),since:monthly?.Datum,area:areas.length?Math.min(...areas):null,high:areas.length?Math.max(...areas):null,
      garden:val('Gartenanteil','Gartenfläche','Garten'),terrace:val('Terrasse'),rooms:val('Zimmer'),
      knapp:drive(/KNAPP/i,/Auto/i),vtu:drive(/VTU/i,/Auto/i),jako:drive(/Jakominiplatz/i,/Öff/i),
      fees:number(euro(/^Erwerbsnebenkosten gesamt$/i)?.Betrag),renovation:number(euro(/^Sofortige Investitionen$/i)?.Betrag),
      scores:sc,checks:{},source:'Datenstand '+(r.Stand||'offen'),folder:r.Objektordner,listing:r.Inseratslink,
      risks:risks.map(x=>x.Thema),extra:{offers:group('Markt_ID').filter(x=>x['Ort/Gemeinde']&&x['Ort/Gemeinde']===r['Ort/Gemeinde']&&
        (x.Segment==='Wohnung'?/wohnung/i.test(r.Objektart):x.Segment==='Haus'&&/haus/i.test(r.Objektart))&&
        (!r.Inseratslink||x.Original_Link!==r.Inseratslink)),facts,prices,risks,routes,points,docs:group('Quelle_ID','Titel').filter(x=>x.Objekt_ID===id&&x.Titel),
        visits:byId('Termin_ID'),contacts:group('Kontakt_ID','Kontaktname').filter(x=>x.Objekt_ID===id&&x.Kontaktname),
        events:byId('Verlauf_ID'),reviews:byId('Prüfung_ID'),plans:byId('Grundriss_ID')}};
  });
  if(!result.length||new Set(result.map(o=>o.id)).size!==result.length)throw Error('Objekte fehlen oder IDs sind doppelt. Bitte die Feilettis-Home-Datenbank auswählen.');
  result.sort((a,b)=>Number(b.status==='Referenz')-Number(a.status==='Referenz'));
  return {result,newPrefs,names:labels.map((p,i)=>persons[i]||p)};
}


function objectFact(o,key){
  return o?.extra?.facts?.find(x=>x.Merkmal===key)?.Wert;
}
function roomLabel(v){
  return number(v)>0?num(number(v))+' Zimmer':'Zimmer unbekannt';
}
function addressInfo(o,d={},place=''){
  const status=objectFact(o,'Standortstatus'),hint=String(d.Ortshinweis||'');
  const raw=String(o?.address||(d.Genauigkeit==='Adresse'?hint.split(' · ')[0]:'')).trim();
  const exact=(status?status==='Exakt bestätigt':!/unbestätigt|ungeklärt|vermutlich|ungefähr/i.test(raw+' '+hint))
    && /[a-zäöüß].*?\s\d{1,4}[a-z]?(?:$|[,_ /-])/i.test(raw.split(',')[0]);
  if(!exact)return '<span class="fh-address approx">⚠️ nur ungefähre Lage</span>';
  const addr=raw.split('_')[0],town=o?.place||place||hint.split(' · ')[1];
  const query=[addr,...(addr.includes(',')?[]:[o?.postal,town]),'Österreich'].filter(Boolean).join(' ');
  return '<a class="fh-address" rel="noopener noreferrer" target="_blank" href="https://www.google.com/maps/search/?api=1&amp;query='+esc(encodeURIComponent(query))+'">✅ bekannt · '+esc(addr)+' ↗</a>';
}
function propertyInfo(o,d,place,rooms=o?.rooms){
  return '<div class="fh-info"><b class="fh-rooms">'+roomLabel(rooms)+'</b>'+addressInfo(o,d,place)+'</div>';
}
function currentValue(o,value=o.price){
  if(o.status!=='Referenz'||value==null)return value;
  return o.price>0&&o.vpi?.amount>0?value*(o.vpi.amount/o.price):null;
}
function projected(o){
  return o.status==='Referenz'&&o.vpi?.amount>0?'<small class="fh-vpi">hochgerechnet</small>':'';
}
function todayCost(o,q){
  return o.status!=='Referenz'?q:{...q,price:currentValue(o,q.price),fees:currentValue(o,q.fees),all:currentValue(o,q.all),listing:null};
}
