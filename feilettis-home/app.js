let liveMode=false;

const cats=['Preis & Wirtschaftlichkeit','Lage & Mobilität','Bausubstanz & Energie','Grundriss & Wohnkomfort','Garten & Außenbereich','Umgebung & Lebensqualität'];
const weights=[25,25,20,15,10,5];
const seed=[
{id:'R001',name:'Wohnung am Stadtpark',type:'Eigentumswohnung',status:'Referenz',price:210000,rooms:3,area:72,garden:40,terrace:18,notes:'Erfundene Referenz für den Vergleich.',risks:[],source:'Demodaten',scores:{},checks:{},fees:15000,renovation:0},
{id:'H001',name:'Haus am Waldrand',type:'Doppelhaushälfte',status:'In Prüfung',price:480000,rooms:4,area:112,garden:260,notes:'Beispiel für einen Kaufkandidaten.',risks:['Gartenruhe prüfen','Nutzungsrechte klären'],source:'Demodaten',scores:{},checks:{},fees:null,renovation:null}
];
const clone=x=>JSON.parse(JSON.stringify(x));let data=clone(seed),prefs={'Person A':[...weights],'Person B':[...weights]},selected=new Set(['R001','H001']),page='Übersicht',id=null,tab='Überblick',filter='',phase='Alle',person='Person A';
let names=['Person A','Person B'];
function localData(){
  let local;
  try{local=JSON.parse(localStorage.getItem('fh-demo-v1'))}catch{}
  return {result:local?.data||clone(seed),newPrefs:local?.prefs||{'Person A':[...weights],'Person B':[...weights]},names:['Person A','Person B']};
}
data=localData().result;prefs=localData().newPrefs;selected=new Set(data.slice(0,4).map(o=>o.id));
let draftChanges=false;
function save(){if(liveMode){draftChanges=true;window.dispatchEvent(new Event('fh-draft'));return}try{localStorage.setItem('fh-demo-v1',JSON.stringify({data,prefs}))}catch(e){alert('Lokales Speichern nicht möglich. Bitte exportieren.')} }
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>n==null?'Offen':num(Math.round(n))+' €';
const num=n=>n==null?'Offen':new Intl.NumberFormat('de-DE',{maximumFractionDigits:2}).format(n);
// Acquisition cost, separate from funding, ongoing expenses and works.
const cents=v=>Math.round((v+Number.EPSILON)*100)/100;
function acquisition(o){
  const rows=(o.extra?.prices||[]).filter(r=>(!r.Währung||r.Währung==='EUR')&&number(r.Betrag)!=null&&number(r.Betrag)>=0);
  const find=re=>rows.find(r=>re.test(String(r.Art||'').trim()));
  const val=r=>number(r?.Betrag);
  const listing=val(find(/^Inseratspreis$/i))??(!o.priceType||o.priceType==='Inseratspreis'?number(o.price):null);
  const price=number(o.price);
  const required=val(find(/^Pflichtzukäufe gesamt$/i))??0;
  const base=price>0?cents(price+required):null;
  const result={listing,price,required,base,fees:null,all:null,items:[],status:'Offen',options:[],finance:val(find(/^Einmalige Finanzierungskosten gesamt$/i))};
  if(base==null)return result;
  const item=(name,value,note)=>({name,value,note});
  const historic=o.status==='Referenz'||o.priceType==='Vertraglicher Kaufpreis';
  const estimated=r=>/schätz|rechenwert|annahme|planwert|vorläufig|kalkuliert|hochrechnung/i.test(r?.Datenstatus||'');
  // A dated estimate belongs to its offer, not to the subsequent price.
  const day=d=>/^\d{4}-\d\d-\d\d$/.test(String(d))?String(d):'';
  const basisDate=[day(o.priceDate),day(find(/^Pflichtzukäufe gesamt$/i)?.Datum)].sort().pop();
  const offers=rows.filter(r=>/^(Inseratspreis|Kaufpreis)$/i.test(r.Art)&&day(r.Datum)===basisDate);
  const current=(row,model=false)=>{
    if(!row||historic||!basisDate||(!model&&!estimated(row)))return row;
    const revised=offers.length>1&&offers.some(r=>val(r)!==val(offers[0]))&&rows.indexOf(row)>rows.indexOf(offers[0]);
    if(day(row.Datum)>basisDate||day(row.Datum)===basisDate&&!revised)return row;
    (result.outdated??=[]).push(row.Art);
    return null;
  };
  const fullRow=find(/^Erwerbsnebenkosten gesamt$/i);
  const combined=current(fullRow);
  const part=current(find(/^Erwerbskosten\s*[–-]\s*Teilrechnung$/i));
  const booked=fullRow?val(combined):number(o.fees);
  const lines=[
    ['Grunderwerbsteuer',/^Grunderwerbsteuer$/i,base*.035,'3,5 %'],
    ['Grundbuch · Eigentum',/^(Grundbuch|Eintragungsgebühr|Grundbuch Eigentum)$/i,base*.011,'1,1 %'],
    ['Eingabengebühr',/^Eingabengebühr$/i,85,'ein Antrag'],
    ['Makler inkl. USt.',/^Maklerprovision$/i,(base<=36336.42?base*.04:base<48448.52?1453.46:base*.03)*1.2,'Höchstsatz inkl. 20 % USt. bei Vermittlung'],
    ['Vertrag & Treuhand',/^(Vertrag & Treuhand|Vertragserrichtung|Notarkosten)$/i,base*.02,'2 % brutto als Budget inkl. Beglaubigung'],
    ['Beglaubigung',/^Beglaubigung$/i,null,''],
    ['Sonstige Erwerbskosten',/^Sonstige Erwerbskosten gesamt$/i,null,'']
  ];
  const present=lines.map(([,re])=>current(find(re)));
  const actual=present.flatMap((r,i)=>r?[item(lines[i][0],val(r),r.Datenstatus)]:[]);
  const sum=items=>cents(items.reduce((s,i)=>s+i.value,0));
  if(booked!=null || part || historic){
    // Historical transactions must never inherit current flat rates.
    result.fees=booked??val(part)??(actual.length?sum(actual):null);
    if(result.fees==null)return result;
    result.status=booked==null?'Teilrechnung':estimated(combined)?'Schätzung':'Erfasst';
    result.items=actual.length&&sum(actual)===result.fees?actual:[item(booked==null?'Bisher ausgewiesen':'Erwerbsnebenkosten gesamt',result.fees,combined?.Datenstatus||part?.Datenstatus)];
  }else{
    const broker=find(/^Maklerprovision\s*[–-]\s*Rechenwert$/i);
    const estimatedBroker=!present[3]&&!required?current(broker,true):null;
    const separate=present[5];
    for(const [i,[label,,amount,info]] of lines.entries()){
      const recorded=present[i];
      if(recorded)result.items.push(item(label,val(recorded),recorded.Datenstatus));
      else if(label.startsWith('Makler')&&estimatedBroker)result.items.push(item(label,val(estimatedBroker),estimatedBroker.Kommentar||estimatedBroker.Datenstatus||'Schätzung'));
      else if(amount!=null)result.items.push(item(label,cents(amount),separate&&label.startsWith('Vertrag')?'2 % brutto als Budget, Beglaubigung separat':info+' · Annahme'));
    }
    result.fees=sum(result.items);
    result.status='Schätzung';
    if(!present[3])result.withoutBroker=cents(base+result.fees-result.items[3].value);
  }
  result.all=cents(base+result.fees);
  const choices=new Map();
  for(const r of rows)if(/^Option\s*[·–-]\s*/i.test(r.Art)&&!choices.has(r.Art))choices.set(r.Art,val(r));
  result.options=[...choices].map(([name,value])=>item(name.replace(/^Option\s*[·–-]\s*/i,''),value,''));
  if(result.options.length&&booked==null&&!part&&!historic&&!actual.length){
    const plus=base+sum(result.options);
    const commission=result.items[3].value;
    if(base>=48448.52&&cents(base*.036)===commission)result.withOptions=cents(plus+cents(plus*.035)+cents(plus*.011)+85+cents(plus*.036)+cents(plus*.02));
  }
  return result;
}
const allValue=q=>q.all==null?'Offen':(q.status==='Teilrechnung'?'Teilbetrag ':q.status==='Schätzung'?'ca. ':'')+eur(q.all);
const total=o=>{
  const q=acquisition(o);
  return q.all!=null&&q.status!=='Teilrechnung'&&number(o.renovation)!=null?cents(q.all+number(o.renovation)):null;
};
const score=(o,p)=>{let a=o.scores?.[p]||{},w=prefs[p],sum=0,n=0;cats.forEach((c,i)=>{if(a[i]!=null){sum+=a[i]*w[i];n+=w[i]}});return n>0?{value:sum/n,coverage:n/(w.reduce((a,b)=>a+b,0)||1)}:null};
function art(o){
  const flat=o.status==='Referenz'||/Eigentumswohnung/i.test(o.type);
  const tree=(x,y,n)=>`<g transform="translate(${x} ${y}) scale(${n})"><path d="M0 0L-4 -80H4Z" fill="#534d38"/><path d="M-25 -45Q-47 -66 -25 -84Q-23 -123 5 -118Q28 -116 24 -90Q47 -80 34 -53Q36 -28 0 -33Z" fill="${flat?'#718452':'#557968'}"/><path d="M0 -33Q30 -31 35 -51Q50 -81 23 -92L9 -63L-10 -52Z" fill="#193e36" opacity=".38"/><path d="M0 -12V-89M0 -56L17 -76M0 -48L-19 -72" stroke="#324937" stroke-width="2" fill="none"/></g>`;
  const glass=(x,y,w,h,n)=>`<g transform="translate(${x} ${y})"><rect width="${w}" height="${h}" fill="#284343"/><path d="M2 ${h-4} 2 3H${w-2}V${h*.45}L${w*.65} ${h*.3}Z" fill="#aac1bf" opacity=".66"/>${Array.from({length:n-1},(_,i)=>`<path d="M${w/n*(i+1)} 0v${h}" stroke="#192e2a" stroke-width="3"/>`).join('')}</g>`;
  return `<svg viewBox="0 0 640 248" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
    <rect width="640" height="248" fill="${flat?'#d4e4e6':'#f3dbb7'}"/>
    <circle cx="${flat?448:490}" cy="60" r="38" fill="#fff6d8"/>
    <path d="M0 119L81 84 172 110 272 72 420 125 498 94 575 71 640 107V239H0Z" fill="#91aca0"/>
    <path d="M0 113Q70 97 181 148T410 144T640 112V236H0Z" fill="#597d6e"/>
    <path d="M0 172L640 151V248H0Z" fill="#a9b377"/>
    ${tree(83,188,.95)}${tree(544,184,.91)}${tree(508,194,.58)}
    ${flat?`<path d="M153 75L409 37 497 72V196L153 202Z" fill="#f3edda"/><path d="M409 37L497 72V196L409 198Z" fill="#ad9a79"/>
      ${[0,1,2].map(i=>`<g transform="translate(0 ${i*48})">${glass(190,86,73,28,3)}${glass(293,72,93,40,4)}${glass(435,76,34,32,2)}<path d="M148 110L413 98L422 104L152 119Z" fill="#dfdcc6"/><path d="M148 110L413 98V79L148 93Z" fill="#758d82" opacity=".6" stroke="#293e35"/><path d="M148 93L413 79M149 110L412 98" fill="none" stroke="#293e35" stroke-width="2"/></g>`).join('')}
      <path d="M140 74L409 32L505 70L499 74L409 39L141 81Z" fill="#294339"/>`:
    `<path d="M126 136L221 104H495V204H126Z" fill="#f9f0d9"/><path d="M126 136L221 104V201L126 204Z" fill="#c7b59a"/>
      <path d="M184 76L383 48L480 69V141H184Z" fill="#ad704b"/><path d="M383 48L480 69V141H383Z" fill="#845438"/>
      ${Array.from({length:36},(_,i)=>`<path d="M${190+i*5.4} ${77-i*.75}V140" stroke="#865235" opacity=".7"/>`).join('')}
      <path d="M178 77L383 46L486 68M119 137H510" stroke="#243832" stroke-width="7" fill="none"/>
      ${glass(216,86,49,41,2)}${glass(298,78,69,49,2)}${glass(407,83,45,43,2)}${glass(244,146,139,56,4)}${glass(410,146,64,56,2)}${glass(146,151,46,51,2)}
      <path d="M119 141H510L480 151H140Z" fill="#423827" opacity=".25"/>`}
    <path d="M134 201H493L536 213H82Z" fill="#d9cdb5"/><path d="M0 228Q98 211 221 221T640 212V248H0Z" fill="#7f985e"/>
    ${tree(66,220,1.56)}${tree(581,220,1.63)}${tree(513,217,.67)}
    <path d="M0 238Q39 183 94 225Q126 184 174 228L216 248H0ZM428 248Q455 213 509 228Q549 185 640 213V248Z" fill="#375d46"/>
    <path d="M268 248L322 212H375L352 248Z" fill="#e1d8bb"/></svg>`;
}

const $id=k=>document.getElementById(k);
let favorites=new Set(),onlyDiff=false,section='Alles',sortBy='Standard',origin='Übersicht';
let positions={},epoch=0,photoIndex=0,photoId=null;
const icons={
  Übersicht:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  Merkliste:'M12 21 3.5 12.3C-2 5 7 0 12 6.4 17 0 26 5 20.5 12.3Z',
  Vergleich:'M3 5h7v14H3z M14 5h7v14h-7z',
  prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',close:'M5 5l14 14M19 5 5 19',
  photo:'M3 4h18v16H3zM3 16l5-5 5 5 3-3 5 5M15 8h1v1h-1z',
  search:'M18 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M16 16l5 5'
};
const icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" width="21" height="21" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
const abbreviated=o=>o.place||o.name;
const label=o=>o.id+' · '+abbreviated(o);
function favoriteBtn(o){
  return `<button class="heart" aria-label="${esc(label(o))} merken" aria-pressed="${favorites.has(o.id)}" onclick="favorite('${o.id}')">${icon('Merkliste')}</button>`;
}
function favorite(k){
  if(favorites.has(k))favorites.delete(k);else favorites.add(k);
  window.dispatchEvent(new Event('fh-favorite'));render();
}
function resetNavigation(ids=[]){
  epoch++;positions={};favorites=new Set(Array.isArray(ids)?ids:[]);
  onlyDiff=false;section='Alles';sortBy='Standard';origin='Übersicht';
  $id('gallery').close();$id('gallery').replaceChildren();$id('settings').open=false;
}
function rememberPosition(){
  positions[page]={y:window.scrollY||0,x:$id('matrix')?.scrollLeft||0,top:$id('matrix')?.scrollTop||0};
}
function restorePosition(){
  const p=positions[page]||{};
  if($id('matrix')){$id('matrix').scrollLeft=p.x||0;$id('matrix').scrollTop=p.top||0}
  window.scrollTo(0,p.y||0);
}
function route(replace=false){
  const state={fh:epoch,page,id,tab,origin};
  if(replace||!history.pushState)history.replaceState(state,'');
  else history.pushState(state,'');
}
function go(p,reset=false){
  if(!reset&&page==='Detail'&&p===origin&&history.state?.page==='Detail'){backToList();return}
  if(!reset)rememberPosition();
  const same=page===p;
  if(same)delete positions[p];
  page=p;tab='Überblick';route(reset||same);render();restorePosition();
}
function openObj(k,sectionName){
  if(!data.some(o=>o.id===k))return;
  const switching=page==='Detail';
  if(!switching){rememberPosition();origin=page;tab='Überblick';delete positions.Detail}
  if(sectionName==='Kosten')tab=sectionName;
  id=k;page='Detail';route(switching);render();window.scrollTo(0,0);
}
function chooseTab(t){tab=t;route(true);render();window.scrollTo(0,0)}
function backToList(){
  if(history.state?.fh===epoch&&history.state.page==='Detail')history.back();
  else go(origin);
}
if('scrollRestoration' in history)history.scrollRestoration='manual';
window.addEventListener('popstate',e=>{
  if($id('floor-view').open)$id('floor-view').close();
  if($id('gallery').open){$id('gallery').close();$id('gallery').replaceChildren()}
  const state=e.state;
  if(state?.fh!==epoch||!$id('welcome').hidden)return;
  if(state.plan){dossier.view(state.plan,state.index,true);return}
  if(state.gallery){openGallery(state.photoId,state.photoIndex,true);return}
  if(state.page!==page)rememberPosition();
  ({page,id,tab,origin}=state);
  render();restorePosition();
});
function toggle(k){
  if(selected.has(k))selected.delete(k);
  else if(selected.size<4)selected.add(k);
  else{alert('Bis zu vier Objekte sind möglich. Bitte eines abwählen.');render();return}
  render();
}
function nav(){
  $id('nav').innerHTML=['Übersicht','Suchagent','Merkliste','Vergleich'].map(p=>{
    const active=(page==='Detail'?origin:page)===p;
    const count=p==='Vergleich'?selected.size:p==='Merkliste'?favorites.size:0;
    return `<button class="${active?'active':''}" ${active?'aria-current="page"':''} onclick="go('${p}')">${icon(p==='Suchagent'?'search':p)}<span>${p}${count?' · '+count:''}</span></button>`;
  }).join('');
}
function render(){
  nav();
  const app=$id('app');
  if(page==='Suchagent')scout.renderPage(app);else if(page==='Rating')ratingSettings(app);else if(page==='Vergleich')comparison(app);else if(page==='Detail')detail(app);else overview(app);
  priceSync.paint();
}
document.addEventListener('click',e=>{
  const menu=$id('settings');
  if(menu.open&&(!menu.contains(e.target)||e.target.closest('button,a')))menu.open=false;
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')$id('settings').open=false});
const picture=(o,i=0)=>o.photos?.[i]?.src?.startsWith('data:image/webp;base64,')?`<img loading="lazy" decoding="async" src="${esc(o.photos[i].src)}" alt="${esc(o.photos[i].caption)}">`:art(o);
function imageBlock(o,detail=false){
  const n=o.photos?.length||0;
  return `<div class="cover">
    <button class="pic" aria-label="${esc(label(o))} · ${n?'Galerie öffnen':'Details öffnen'}" onclick="${n?'openGallery':'openObj'}('${o.id}')" ${detail&&!n?'disabled':''}>${picture(o)}
    <span class="caption">${n?icon('photo')+' '+n+(String(o.photos[0].caption).includes('Visualisierung')?' · Visualisierung':''):'Symbolbild'}</span></button>
    <span class="tag ${archived(o)?'archive':''}">${esc(o.status)}</span>${favoriteBtn(o)}</div>`;
}
function openGallery(k,i=0,restore=false){
  if(!liveMode)return;
  const o=data.find(o=>o.id===k);
  if(!o?.photos?.length)return;
  photoId=k;photoIndex=i;rememberPosition();
  if(!restore)history.pushState({...history.state,gallery:true,photoId,photoIndex},'');
  const g=$id('gallery');
  g.innerHTML=`<div class="row"><strong>${esc(label(o))}</strong><button class="round" aria-label="Galerie schließen" onclick="closeGallery()">${icon('close')}</button></div>
    <div id="stage"><img id="frame" alt=""><button class="round" aria-label="Vorheriges Bild" onclick="slide(-1)">${icon('prev')}</button><button class="round" aria-label="Nächstes Bild" onclick="slide(1)">${icon('next')}</button></div>
    <div id="credit" aria-live="polite"></div><div class="strip">${o.photos.map((p,j)=>`<button aria-label="Bild ${j+1}" onclick="slide(0,${j})">${picture(o,j)}</button>`).join('')}</div>`;
  g.showModal();slide(0);
  let start;
  g.oncancel=e=>{e.preventDefault();closeGallery()};
  g.onkeydown=e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();slide(e.key==='ArrowRight'?1:-1)}};
  const stage=$id('stage');
  stage.ontouchstart=e=>{start=e.touches.length===1?e.touches[0]:null};
  stage.ontouchend=e=>{
    if(!start)return;
    const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
    if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy))slide(dx<0?1:-1);
    start=null;
  };
  stage.querySelectorAll('button').forEach(b=>b.hidden=o.photos.length<2);
}
function closeGallery(){
  if(history.state?.gallery)history.back();
  else{$id('gallery').close();$id('gallery').replaceChildren()}
}
function slide(step,index=photoIndex){
  const list=data.find(o=>o.id===photoId)?.photos;
  if(!list?.length){closeGallery();return}
  photoIndex=(index+step+list.length)%list.length;
  const p=list[photoIndex];
  $id('frame').src=p.src;$id('frame').alt=p.caption;
  $id('credit').innerHTML=`<span>${photoIndex+1} / ${list.length} · ${esc(p.caption)}</span> ${link(p.source,'Quelle')}`;
  $id('gallery').querySelectorAll('.strip button').forEach((b,j)=>{
    b.setAttribute('aria-pressed',j===photoIndex);
    if(j===photoIndex)b.scrollIntoView({block:'nearest',inline:'nearest'});
  });
  history.replaceState({...history.state,photoIndex},'');
}

const size=v=>v==null?'Offen':num(v)+' m²';
const area=o=>o.high>o.area?num(o.area)+'–'+size(o.high):size(o.area);
const eur=(n)=>n==null?'Offen':num(n)+' €';
const per=(o,p=o.price)=>p==null||!(o.area>0)?'Offen':(o.high>o.area?num(Math.round(p/o.high))+'–':'')+money(p/o.area);
const minutes=n=>n==null?'Offen':num(n)+' min';
const link=(url,title)=>/^https:\/\//i.test(url)?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)} ↗</a>`:'';
const archived=o=>stages.outside(o.status);
const profiles=['Person A','Person B'];
function metrics(o){
  const q=acquisition(o);
  return `<div class="metrics">${[[q.listing!=null?'Inserat':'Kaufpreis',money(q.listing??o.price)],['Wohnen',area(o)],['Garten',size(o.garden)]].map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>
    <button class="buy-strip" onclick="openObj('${o.id}','Kosten')"><span>All-in beim Kauf${q.price!==q.listing&&q.listing!=null?'<small>auf '+money(q.price)+' Kaufpreis</small>':''}</span><b>${allValue(q)} ›</b></button>${valuation.brief(o,q)}`;
}

function options(items,chosen){
  return items.map(s=>`<option value="${esc(s)}" ${s===chosen?'selected':''}>${esc(s==='Alle'?'Alle Status':s)}</option>`).join('');
}
function overview(app){
  const saved=page==='Merkliste';
  app.innerHTML=`<div class="top"><div><div class="eyebrow">${liveMode?'Kaufprüfung':'Beispieldaten'}</div><h1>${saved?'Merkliste':'Unsere Immobiliensuche'}</h1></div>
    ${selected.size>1?`<button class="primary compareNow" onclick="go('Vergleich')">${icon('Vergleich')} Vergleichen (${selected.size})</button>`:''}</div>
    ${saved?'<p class="muted">Mit dem Herz vormerken. Bei aktivem Schnellstart bleibt die Auswahl in diesem Browser.</p>':''}
    <div class="filters"><label class="search">${icon('search')}<input type="search" aria-label="Suche" placeholder="Ort, Name oder ID" value="${esc(filter)}" oninput="filter=this.value;cards()"></label>
    <select aria-label="Status" onchange="phase=this.value;cards()">${options([...new Set(['Alle','Draußen',...data.map(o=>o.status)])],phase)}</select>
    <select aria-label="Sortierung" onchange="sortBy=this.value;cards()">${options(['Standard','Preis aufsteigend','All-in aufsteigend','Bereinigt €/m²','Wohnfläche absteigend','Ort A–Z'],sortBy)}</select>
    ${liveMode?'':'<button onclick="edit()">+ Immobilie</button>'}</div>
    <div class="grid" id="cards"></div>
    <div class="foot">${data.length} Objekte &nbsp; / &nbsp; ${data.filter(o=>stages.rank(o)===1).length} aktiv · ${data.filter(o=>stages.rank(o)===2).length} zurückgestellt · ${data.filter(archived).length} draußen</div>
    ${liveMode?'<p class="muted">'+(liveMode==='file'?'Excel-Vorschau · Änderungen gelten nur für diese Sitzung.':'Der Preisvergleich ist für euch beide gleich. Persönliche Bewertungen haben einen eigenen Google-Abgleich unter Rating.')+'</p>':'<div class="filters"><button onclick="exportData()">Lokale Daten exportieren</button><button onclick="document.getElementById(\'import\').click()">JSON importieren</button><input id="import" type="file" accept=".json" hidden onchange="importData(this.files[0])"></div>'}`;
  cards();
}
function sortedList(){
  const list=data.filter(o=>(page!=='Merkliste'||favorites.has(o.id))&&[o.name,o.id,o.place,o.type].join(' ').toLowerCase().includes(filter.trim().toLowerCase())&&stages.fits(o,phase));
  if(sortBy==='All-in aufsteigend')list.sort((a,b)=>(acquisition(a).all??Infinity)-(acquisition(b).all??Infinity));
  if(sortBy==='Preis aufsteigend')list.sort((a,b)=>(a.price??Infinity)-(b.price??Infinity));
  if(sortBy==='Wohnfläche absteigend')list.sort((a,b)=>(b.area??-1)-(a.area??-1));
  if(sortBy==='Ort A–Z')list.sort((a,b)=>abbreviated(a).localeCompare(abbreviated(b),'de'));
  if(sortBy==='Bereinigt €/m²')list.sort((a,b)=>(valuation.calc(a).rate??Infinity)-(valuation.calc(b).rate??Infinity));
  list.sort((a,b)=>stages.rank(a)-stages.rank(b));
  return list;
}
const comparisonCheck=o=>`<label class="check"><input type="checkbox" ${selected.has(o.id)?'checked':''} onchange="toggle('${o.id}')">Vergleich</label>`;
function cards(){
  const noSaved=page==='Merkliste'&&!favorites.size;
  $id('cards').innerHTML=sortedList().map((o,i,items)=>`${archived(o)&&!archived(items[i-1]||{})?'<h2 class="archive-heading">Draußen · '+items.filter(archived).length+'</h2>':''}<article class="card ${archived(o)?'outside-card':''}">
    ${imageBlock(o)}
    <div class="cardbody"><div class="eyebrow">${esc(o.id)} &nbsp; / &nbsp; ${esc(o.type)}${o.rooms?' · '+num(o.rooms)+' Zimmer':''}</div>
    <h3><button onclick="openObj('${o.id}')">${esc(o.name)}</button></h3>${stages.menu(o)}${scout.badge(o)}${metrics(o)}
    <div class="secondary">${o.vpi?'VPI '+esc(o.vpi.end)+' · '+money(o.vpi.amount)+' · '+esc(o.vpi.status):(o.area>0&&o.price!=null?per(o)+' / m²':'Preis je m² offen')+(o.high>o.area?' · abweichende Flächen':'')}</div>
    <div class="row">${comparisonCheck(o)}<button onclick="openObj('${o.id}')">Details &nbsp; →</button></div></div></article>`).join('')||
    `<div class="panel empty"><p>${noSaved?'Noch nichts vorgemerkt. Tippe auf das Herz am Bild.':'Keine passenden Objekte.'}</p><button onclick="phase='Alle';filter='';${noSaved?"go('Übersicht')":"render()"}">${noSaved?'Zur Übersicht':'Filter löschen'}</button></div>`;
}
function observations(items=[]){
  if(!items.length)return '<p class="muted">Noch keine Beobachtungen eingetragen.</p>';
  return items.map(r=>`<div class="point ${/^Minus/i.test(r.Typ)?'minus':/^Plus/i.test(r.Typ)?'plus':''}"><b>${esc(r.Typ)}${r.Urheber?' · '+esc(r.Urheber):''}</b><div>${esc(r.Beschreibung)}</div>${r.Prüfstatus?'<small>'+esc(r.Prüfstatus)+'</small>':''}</div>`).join('');
}
function detailHeader(o){
  const i=data.indexOf(o),sections=['Überblick','Kosten','Risiken','Kontakt & Termine','Bewertungen',...(liveMode?['Quellen']:[])];
  const jump=(n,label,dir)=>`<button class="round" aria-label="${label}" onclick="openObj('${data[(i+n+data.length)%data.length].id}')" ${data.length<2?'disabled':''}>${icon(dir)}</button>`;
  return `<div class="row detailTop"><button class="back" onclick="backToList()">← ${origin}</button>${liveMode?link(o.folder,'Objektordner'):`<button onclick="edit('${o.id}')">Bearbeiten</button>`}</div>
    <div class="switcher"><div class="switchRow">${jump(-1,'Vorheriges Objekt','prev')}
    <select aria-label="Objekt wechseln" onchange="openObj(this.value)">${data.map(a=>`<option value="${a.id}" ${a.id===id?'selected':''}>${esc(label(a))}</option>`).join('')}</select>
    ${jump(1,'Nächstes Objekt','next')}</div>
    <div class="tabs sections">${sections.map(t=>`<button class="${tab===t?'active':''}" aria-pressed="${tab===t}" onclick="chooseTab('${t}')">${t}</button>`).join('')}</div></div>
    <div class="detailHeading"><div class="eyebrow">${esc(o.type)} · ${esc(o.status)}</div><h1>${esc(o.name)}</h1>${stages.menu(o)}</div>
    ${tab==='Überblick'?dossier.report(o):''}
    <div class="${tab==='Überblick'?'detailGrid':''}">
    ${tab==='Überblick'?`<aside>${imageBlock(o,true)}<div class="strip">${(o.photos||[]).map((p,j)=>`<button aria-label="Bild ${j+1} öffnen" onclick="openGallery('${id}',${j})">${picture(o,j)}</button>`).join('')}</div><div class="row">${comparisonCheck(o)}<button onclick="go('Vergleich')">Zum Vergleich →</button></div></aside>`:''}
    <div class="panel" id="detailbody"></div></div>${tab==='Überblick'?dossier.plans(o):''}`;
}

function table(headers,rows){
  return rows.length?`<div class="table-wrap"><table><thead><tr>${headers.map(h=>'<th>'+esc(h)+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`:'<p class="muted">Noch keine Einträge.</p>';
}
function buyingPower(o){
  let x=o.vpi;
  return x?`<div class="notice"><b>${money(x.amount)} · Kaufkraft im ${esc(x.end)}</b><br>${esc(x.series)} ab ${esc(x.start)} · ${num(x.rate)} % Veränderung · ${esc(x.status)}. Dieser Vergleich ist keine Marktwertschätzung.</div>`:'';
}
function acquisitionPanel(o){
  const q=acquisition(o);
  const line=(name,value,note='')=>`<div class="cost"><div><b>${esc(name)}</b>${note?'<small>'+esc(note)+'</small>':''}</div><strong>${eur(value)}</strong></div>`;
  const detail=q.items.map(i=>line(i.name,i.value,i.note)).join('');
  const pending=q.status==='Teilrechnung';
  return `<h2>Kaufkosten</h2>
  <div class="purchase">
    ${line('Inseratspreis',q.listing)}
    ${q.price!==q.listing||o.priceType==='Vertraglicher Kaufpreis'?line(o.priceType==='Vertraglicher Kaufpreis'?'Vertraglicher Kaufpreis':'Kaufpreis',q.price,'Rechenbasis statt Inserat'):''}
    ${q.required?line('Pflichtzukäufe',q.required):''}
    <div class="buy-sum"><span>All-in beim Kauf<small>${q.status} · inkl. Erwerbsnebenkosten</small></span><strong>${allValue(q)}</strong></div>
    ${q.all!=null?'<div class="buy-meter"><span style="width:'+Math.min(100,q.fees/q.all*100).toFixed(2)+'%"></span></div><div class="buy-caption"><span>'+per(o,q.all)+' / m²</span><span>davon Nebenkosten '+eur(q.fees)+'</span></div>':''}
  </div>
  ${pending?'<p class="notice">Historische Teilrechnung. Eine vollständige Schlussabrechnung fehlt. Offene Gebühren sind nicht enthalten.</p>':''}
  ${q.all==null?'<p class="notice">Für die Berechnung fehlen der Preis oder historische Erwerbskosten.</p>':''}
  ${q.outdated?.length?'<p class="notice">Für den aktuellen Preis neu kalkuliert. Ältere Schätzungen wurden nicht übernommen · '+esc(q.outdated.join(', '))+'.</p>':''}
  ${valuation.panel(o)}
  ${detail?'<h3>Erwerbsnebenkosten</h3>'+detail:''}
  ${q.withoutBroker!=null&&q.withoutBroker!==q.all?line('Falls provisionsfrei · ca.',q.withoutBroker,'Alternative nur bei bestätigter Provisionsfreiheit'):''}
  ${q.status==='Schätzung'?'<p class="muted buy-help">Planung für einen üblichen Kauf in Österreich. Maklervereinbarung, Pflichtzukäufe, Beglaubigung und mögliche Befreiungen prüfen. Die tatsächliche Abrechnung kann abweichen. <a href="https://www.oesterreich.gv.at/de/themen/bauen_und_wohnen/wohnen/8/Seite.210150" target="_blank" rel="noopener noreferrer">Grundlagen ↗</a></p>':''}
  ${q.options.length?'<h3>Separat angebotene Extras</h3>'+q.options.map(i=>line(i.name,i.value)).join('')+(q.withOptions?line('Mit allen Extras · ca.',q.withOptions,'Gleiche Prozentsätze auf den höheren Kaufpreis'):'')+'<p class="muted">Kaufpflicht prüfen. Diese Extras sind im All-in-Preis oben nicht enthalten.</p>':''}
  <h3>Zusätzlicher Bedarf</h3>
  ${line('Finanzierung',q.finance,'Pfandrecht und einmalige Bankkosten')}
  ${line('Sofortinvestitionen',number(o.renovation))}
  ${total(o)!=null?line('Kauf inkl. Sofortinvestitionen',total(o),'Ohne Finanzierung · '+per(o,total(o))+' / m²'):''}
  ${total(o)!=null&&q.finance!=null?line('Gesamtbedarf',cents(total(o)+q.finance)):''}
  <p class="muted buy-help">Diese Beträge kommen zum Kauf hinzu. Laufende Grundsteuer und Kreditraten zählen zu den laufenden Kosten.</p>
  ${o.extra?'<h3>Laufende Kosten</h3>'+line('Vorschreibung pro Monat',number(o.monthly),o.since?'Ab '+o.since:'')+buyingPower(o)+'<details class="raw-facts"><summary>Preisverlauf und Originalangaben</summary>'+costRows(o.extra.prices||[])+'</details>':''}`;
}
function costRows(rows){
  return rows.map(r=>`<div class="cost"><div><b>${esc(r.Art)}</b><small>${esc([r.Datum,r.Datenstatus].filter(Boolean).join(' · '))}</small></div><strong>${eur(number(r.Betrag))}</strong></div>`).join('')||'<p class="muted">Noch keine Kosten erfasst.</p>';
}
function detail(app){
  let o=obj();if(!o){go('Übersicht',true);return}
  let x=o.extra||{};
  app.innerHTML=detailHeader(o);
  const active=app.querySelector?.('.sections .active');
  if(active)active.parentElement.scrollLeft=Math.max(0,active.offsetLeft-active.parentElement.clientWidth/2+active.clientWidth/2);
  let b=document.getElementById('detailbody');
  if(tab==='Überblick')b.innerHTML=`${scout.badge(o)}${metrics(o)}${x.plans?.length?'<button class="jump-plans" onclick="dossier.jump(\'floor-plans\')">Zum Grundriss ↓</button>':''}${dossier.review(o)}${buyingPower(o)}
    <p>${esc(o.source||'Stand offen')} · Terrasse ${size(o.terrace)} · ${per(o)} / m²</p>
    ${o.high>o.area?'<p class="notice">Die Quellen nennen unterschiedliche Wohnflächen. Die Spanne berücksichtigt beide Angaben.</p>':''}
    ${o.notes?'<p>'+esc(o.notes)+'</p>':''}
    ${liveMode?'<h3>Plus- und Minuspunkte</h3>'+observations(x.points):''}
    <h3>Mobilität</h3><p>Tür zu Tür · KNAPP (Auto) ${minutes(o.knapp)} · VTU (Auto) ${minutes(o.vtu)} · Jakominiplatz (Öffis) ${minutes(o.jako)}</p>
    ${liveMode?table(['Ziel','Dauer','Strecke'],x.routes.map(r=>[r.Ziel,minutes(number(r.Minuten)),r['Abschnitt/Umfang']]))+'<details class="raw-facts"><summary>Angaben aus der Datenbank</summary>'+table(['Merkmal','Wert','Datenstatus'],x.facts.map(r=>[r.Merkmal,(typeof r.Wert==='number'?num(r.Wert):r.Wert)+' '+r.Einheit,r.Datenstatus]))+'</details>':''}`;
  if(tab==='Quellen')b.innerHTML='<h2>Unterlagen</h2>'+visits.reports(o)+link(o.listing,'Inserat')+(o.photos?.length?'<p><button onclick="openGallery(obj().id)">Bilder ansehen ('+o.photos.length+')</button></p>':'')+x.docs.map(r=>'<p>'+(link(r.Drive_Link,r.Titel)||link(r.Original_Link,r.Titel)||esc(r.Titel))+'</p>').join('');
  if(tab==='Kosten'&&liveMode)b.innerHTML=acquisitionPanel(o);
  if(tab==='Risiken'&&liveMode)b.innerHTML='<h2>Risiken und Prüffragen</h2>'+ (x.risks.map(r=>`<div class="risk"><b>${esc(r.Thema)}</b> · ${esc(r.Ampel)} · ${esc(r.Status)}<p>${esc(r['Befund/Unsicherheit'])}</p>${esc(r['Nötige Prüfung'])}</div>`).join('')||'Keine erfasst. Prüfung offen.');
  if(tab==='Kosten'&&!liveMode)b.innerHTML=`${acquisitionPanel(o)}<h3>Eigene Werte im Beispiel</h3><div class="fields">${[['fees','Erwerbsnebenkosten'],['renovation','Sofortige Investitionen']].map(([k,l])=>`<label class="field">${l} (€)<input type="number" min="0" value="${esc(o[k])}" onchange="setNum('${k}',this.value);render()"></label>`).join('')}</div><p class="muted">Nur bestätigte Nullkosten mit 0 angeben. Ohne eigene Nebenkosten gilt die Schätzung.</p>`;
if(tab==='Risiken'&&!liveMode)b.innerHTML=`<h2>Offene Risiken</h2>${(o.risks||[]).map(r=>`<div class="risk">${esc(r)}</div>`).join('')||'<p class="muted">Keine erfasst. Prüfung offen.</p>'}<form onsubmit="addRisk(event)"><input name="risk" required placeholder="Risiko oder Prüffrage"><button>Hinzufügen</button></form>`;
if(tab==='Kontakt & Termine')b.innerHTML=dossier.contact(o);
if(tab==='Bewertungen')b.innerHTML=`<h2>Persönliche Bewertung</h2>${ratings.panel(true)}${profileTabs()}${valuation.suggestion(o)}<div class="scoreSummary" id="scoreSummary">${scoreLabel()}</div>${cats.map((c,i)=>{let v=o.scores?.[person]?.[i];return `<div class="scoreline"><span>${c}</span><input aria-label="${esc(c)}" type="range" min="1" max="10" value="${esc(v??5)}" onclick="setScore(${i},this.value);this.nextElementSibling.textContent=this.value" oninput="setScore(${i},this.value);this.nextElementSibling.textContent=this.value"><span>${esc(v??'–')}</span><button aria-label="${esc(c)} zurücksetzen" onclick="clearScore(${i})">×</button></div>`}).join('')}<p class="muted">Tippen oder schieben zum Bewerten. Mit × entfernst du eine Wertung.</p><button class="rating-link" onclick="openRating()">Gewichtung für alle Immobilien →</button>`;
if(tab==='Bewertungen')ratings.paint();
}
function obj(){return data.find(o=>o.id===id)}
function setNum(k,v){obj()[k]=v===''?null:Math.max(0,Number(v));save()}
function setCheck(i,v){obj().checks??={};obj().checks[i]=v;save()}
function scoreLabel(){
  const n=cats.filter((_,i)=>obj().scores?.[person]?.[i]!=null).length;
  return n+' von '+cats.length+' bewertet · '+formatScore(obj(),person);
}
function clearScore(i){
  if(obj().scores?.[person]?.[i]==null)return;
  delete obj().scores[person][i];ratings.change(i,null);render();
}
function setScore(i,v){if(!Number.isInteger(+v)||+v<1||+v>10)return;obj().scores??={};obj().scores[person]??={};obj().scores[person][i]=Number(v);ratings.change(i,Number(v));$id('scoreSummary').textContent=scoreLabel()}
function profileTabs(){
  return `<div class="tabs profiles" role="group" aria-label="Profil">${profiles.map((p,j)=>
    `<button class="${person===p?'active':''}" aria-pressed="${person===p}" onclick="person='${p}';render()">${esc(names[j])}</button>`).join('')}</div>`;
}
function openRating(){
  $id('settings').open=false;
  if(page==='Rating')return;
  delete positions.Rating;
  go('Rating');
}
function ratingSettings(app){
  app.innerHTML=`<section class="rating-page">
    <button class="back" onclick="history.back()">← Zurück</button>
    <div class="eyebrow">Einstellungen</div><h1>Rating</h1>
    <p>Wie wichtig ist dir jede Kategorie? Deine Gewichtung gilt für alle aktuellen und künftigen Immobilien.</p>
    ${profileTabs()}
    ${ratings.panel()}
    <div class="panel weight-panel">
      <div class="weight-title"><h2>Gewichtung</h2><span>${esc(names[profiles.indexOf(person)])}</span></div>
      <p class="muted">Stell die Wichtigkeit von 0 bis 100 ein. Rechts siehst du den Anteil in Prozent. Kategorien mit Gewicht 0 oder ohne Bewertung zählen nicht mit.</p>
      ${cats.map((c,i)=>`<div class="weight-row">
        <label for="weight-${i}">${esc(c)}</label>
        <output id="share-${i}" for="weight-${i}"></output>
        <input id="weight-${i}" type="range" min="0" max="100" step="1" value="${esc(prefs[person][i])}" oninput="setWeight(${i},this.value);this.nextElementSibling.value=this.value">
        <input aria-label="Gewicht für ${esc(c)} von 0 bis 100" type="number" min="0" max="100" step="any" inputmode="decimal" value="${esc(prefs[person][i])}" oninput="setWeight(${i},this.value);this.previousElementSibling.value=prefs[person][${i}]" onblur="this.value=prefs[person][${i}]">
      </div>`).join('')}
      <p id="weight-warning" role="status" hidden>Alle Gewichte stehen auf 0. Für ein Gesamtrating braucht mindestens eine Kategorie ein Gewicht.</p>
    </div>
    ${valuation.controls()}
  </section>`;
  paintWeights();ratings.paint();
}
function paintWeights(){
  const w=prefs[person],sum=w.reduce((a,b)=>a+Number(b),0);
  $id('weight-warning').hidden=sum>0;
  cats.forEach((c,i)=>{
    const share=sum?num(Math.round(1000*w[i]/sum)/10)+' %':'–';
    $id('share-'+i).textContent=share;
    $id('weight-'+i).setAttribute('aria-valuetext',w[i]+' von 100, Anteil '+share);
  });
}
function setWeight(i,v){
  if(v===''||!Number.isFinite(+v)||page!=='Rating')return;
  const n=Math.min(100,Math.max(0,Number(v)));
  prefs[person][i]=n;
  ratings.change(i,n,true);
  paintWeights();
}
function addRisk(e){e.preventDefault();obj().risks??=[];obj().risks.push(new FormData(e.target).get('risk'));save();render()}

function comparison(app){
  const list=data.filter(o=>selected.has(o.id)).sort((a,b)=>stages.rank(a)-stages.rank(b));
  const groups={
    Kosten:[['Inseratspreis',o=>money(acquisition(o).listing)],
      ['All-in beim Kauf',o=>allValue(acquisition(o))],
      ...valuation.rows(),
      ['Kaufpreis als Basis',o=>money(acquisition(o).base)],
      ['All-in je m²',o=>per(o,acquisition(o).all)],
      ['Preisstand',o=>o.priceDate||'Offen'],
      ['VPI-Kaufkraft',o=>o.vpi?money(o.vpi.amount)+' · '+o.vpi.end+' · '+o.vpi.status:o.status==='Referenz'?'Offen':'–'],
      ['Preis je m²',o=>per(o)],['VPI je m²',o=>o.vpi?per(o,o.vpi.amount):'–'],
      ['Erwerbsnebenkosten',o=>eur(acquisition(o).fees)],['Sofortinvestition',o=>money(o.renovation)],
      ['Inkl. Sofortinvestitionen',o=>money(total(o))],['Inkl. Sofortinvestitionen je m²',o=>per(o,total(o))],['Finanzierung einmalig',o=>eur(acquisition(o).finance)],['Monatliche Vorschreibung',o=>o.monthly==null?'Offen':eur(o.monthly)+(o.since?' ab '+o.since:'')]],
    Wohnen:[['Status',o=>o.status],['Wohnfläche',area],['Zimmer',o=>num(o.rooms)],['Garten',o=>size(o.garden)],['Terrasse',o=>size(o.terrace)]],
    Mobilität:[['KNAPP · Auto',o=>minutes(o.knapp)],['VTU · Auto',o=>minutes(o.vtu)],['Jakominiplatz · Öffis',o=>minutes(o.jako)]],
    Bewertung:[...profiles.map((p,j)=>[names[j],o=>formatScore(o,p)]),
      ...['Plus','Minus'].map(t=>[t,o=>o.extra?.points?.filter(r=>r.Typ.startsWith(t)).map(r=>r.Beschreibung).join('\n')||'Noch offen']),
      ['Prüfthemen',o=>(o.risks||[]).join('\n')||'Prüfung offen'],['Notizen',o=>o.notes||'–']]
  };
  const wasOpen=$id('picker')?.open;
  app.innerHTML=`<div class="top"><div><div class="eyebrow">${list.length} von 4 ausgewählt</div><h1>Vergleich</h1></div>
    <button onclick="$id('picker').open=!$id('picker').open">Auswahl ändern</button></div>
    <details id="picker" ${list.length<2||wasOpen?'open':''}><summary>Objekte wählen</summary>
      <div class="picks">${data.map(o=>`<label class="check"><input type="checkbox" ${selected.has(o.id)?'checked':''} onchange="toggle('${o.id}')">${esc(o.id)} · ${esc(o.name)}</label>`).join('')}</div>
      ${list.length>=2?'<button onclick="$id(\'picker\').open=false">Fertig</button>':''}</details>`;
  if(list.length<2){app.innerHTML+='<div class="panel">Wähle mindestens zwei Objekte für den Vergleich aus.</div>';return}
  let content='';
  for(const [key,rows] of Object.entries(groups)){
    if(section!=='Alles'&&section!==key)continue;
    let group='';
    for(const [k,fn] of rows){
      const values=list.map(fn);
      if(onlyDiff&&new Set(values).size<2)continue;
      group+=`<tr><th scope="row">${esc(k)}</th>${values.map((v,i)=>`<td class="${archived(list[i])?'outside-col':''}">${esc(v)}</td>`).join('')}</tr>`;
    }
    if(group)content+=`<tr class="category"><th colspan="${list.length+1}">${key}</th></tr>`+group;
  }
  const ref=list.find(o=>o.vpi),candidate=list.find(o=>o.status!=='Referenz'&&o.price!=null);
  const delta=ref&&candidate?candidate.price-ref.vpi.amount:null;
  app.innerHTML+=`<div class="compareControls"><select aria-label="Vergleichsbereich" onchange="section=this.value;comparison($id('app'))">${options(['Alles',...Object.keys(groups)],section)}</select>
    <label class="check"><input type="checkbox" ${onlyDiff?'checked':''} onchange="onlyDiff=this.checked;comparison($id('app'))">Nur Unterschiede</label></div>
    ${list.length===2&&delta!=null&&['Kosten','Alles'].includes(section)?`<p class="delta"><b>${esc(candidate.id)} · ${delta>0?'+':''}${money(delta)}</b> gegenüber ${esc(ref.id)} zum VPI-Stand ${esc(ref.vpi.end)} (${esc(ref.vpi.status)}). Kaufpreise ohne Nebenkosten.</p>`:''}
    ${list.length>2?'<p class="muted swipeHint">Für weitere Objekte seitlich wischen.</p>':''}
    <div class="matrix" id="matrix" tabindex="0" role="region" aria-label="Vergleichstabelle"><table style="--n:${list.length}"><thead><tr><th>Kriterium</th>${list.map(o=>`<th scope="col" class="${archived(o)?'outside-col':''}"><button onclick="openObj('${o.id}')"><span>${picture(o)}</span>${esc(label(o))} ↗</button></th>`).join('')}</tr></thead>
    <tbody>${content}</tbody></table>${content?'':'<p class="empty">Keine Unterschiede in diesem Bereich.</p>'}</div>
    <p class="muted">Tippe auf ein Objekt, um die Details zu öffnen. Der VPI zeigt die Kaufkraft des damaligen Kaufpreises. Fahrtzeiten gelten von Tür zu Tür. Offene Angaben bleiben unbewertet.</p>`;
}

function formatScore(o,p){let s=score(o,p);return s?s.value.toFixed(1).replace('.',',')+' / 10 · '+Math.round(s.coverage*100)+' % gewichtet erfasst':'Noch offen'}
function edit(k){if(liveMode)return;let o=data.find(x=>x.id===k)||{},d=document.getElementById('editor');d.innerHTML=`<div class="row"><h2>${k?'Objekt bearbeiten':'Neue Immobilie'}</h2><button onclick="document.getElementById('editor').close()">×</button></div><form id="editform"><div class="fields">${[['name','Name'],['type','Objektart'],['price','Kaufpreis (€)'],['area','Wohnfläche (m²)'],['garden','Garten (m²)'],['terrace','Terrasse (m²)'],['knapp','KNAPP Auto (min)'],['jako','Jakominiplatz Öffis (min)'],['source','Quelle']].map(([n,l])=>`<label class="field">${l}<input name="${n}" ${['price','area','garden','terrace','knapp','jako'].includes(n)?'type="number" min="0" step="any"':''} ${n==='name'?'required':''} value="${esc(o[n])}"></label>`).join('')}<label class="field">Status<select name="status">${[...new Set([...stages.choices,'In Prüfung','Favorit','Referenz',o.status].filter(Boolean))].map(s=>`<option ${o.status===s?'selected':''}>${s}</option>`).join('')}</select></label></div><label class="field">Notizen<textarea name="notes">${esc(o.notes)}</textarea></label><p><button class="primary">Speichern</button></p></form>`;d.showModal();document.getElementById('editform').onsubmit=e=>{e.preventDefault();let v=Object.fromEntries(new FormData(e.target));for(let n of ['price','area','garden','terrace','knapp','jako'])v[n]=v[n]===''?null:Number(v[n]);if(k)Object.assign(o,v);else{let max=Math.max(0,...data.map(x=>/^H\d+$/.test(x.id)?Number(x.id.slice(1)):0));data.push({...v,id:'H'+String(max+1).padStart(3,'0'),scores:{},risks:[],checks:{}})}save();d.close();render()}}
function exportData(){if(liveMode)return;let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({data,prefs},null,2)],{type:'application/json'}));a.download='feilettis-home-daten.json';a.click();URL.revokeObjectURL(a.href)}
async function importData(f){if(!f)return;try{let s=JSON.parse(await f.text());if(!Array.isArray(s.data)||!s.data.every(o=>/^([RH]\d+)$/.test(o.id)&&typeof o.name==='string')||new Set(s.data.map(o=>o.id)).size!==s.data.length)throw Error();if(liveMode)return;if(confirm('Lokalen Bestand durch Import ersetzen?')){data=s.data.map(({photos,...o})=>o);favorites.clear();if(s.prefs?.['Person A']?.length===6&&s.prefs?.['Person B']?.length===6)prefs=s.prefs;selected=new Set();save();render()}}catch(e){alert('Ungültige Datendatei.')}}
route(true);
render();

