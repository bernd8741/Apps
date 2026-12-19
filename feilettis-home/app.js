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
function save(){if(liveMode){draftChanges=true;return}try{localStorage.setItem('fh-demo-v1',JSON.stringify({data,prefs}))}catch(e){alert('Lokales Speichern nicht möglich. Bitte exportieren.')} }
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>n==null?'Offen':num(Math.round(n))+' €';
const num=n=>n==null?'Offen':new Intl.NumberFormat('de-DE',{maximumFractionDigits:2}).format(n);
const total=o=>o.price!=null&&o.fees!=null&&o.renovation!=null?o.price+o.fees+o.renovation:null;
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
function go(p){page=p;tab='Überblick';render();window.scrollTo(0,0)}
function openObj(k){id=k;page='Detail';tab='Überblick';render();window.scrollTo(0,0)}
function toggle(k){if(selected.has(k))selected.delete(k);else if(selected.size<4)selected.add(k);else{alert('Bitte zuerst ein Objekt abwählen.');return}render()}
function render(){document.getElementById('nav').innerHTML=['Übersicht','Vergleich'].map(p=>`<button class="${page===p||p==='Übersicht'&&page==='Detail'?'active':''}" onclick="go('${p}')">${p}</button>`).join('');let app=document.getElementById('app');if(page==='Übersicht')overview(app);else if(page==='Vergleich')comparison(app);else detail(app)}
const size=v=>v==null?'Offen':num(v)+' m²';
const area=o=>o.high>o.area?num(o.area)+'–'+size(o.high):size(o.area);
const eur=(n)=>n==null?'Offen':num(n)+' €';
const per=(o,p=o.price)=>p==null||!(o.area>0)?'Offen':(o.high>o.area?num(Math.round(p/o.high))+'–':'')+money(p/o.area);
const minutes=n=>n==null?'Offen':num(n)+' min';
const link=(url,title)=>/^https:\/\//i.test(url)?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)} ↗</a>`:'';
const archived=o=>['Abgesagt','Ausgeschieden','Archiviert'].includes(o.status);
const profiles=['Person A','Person B'];
function metrics(o){
  return `<div class="metrics">${[[o.priceType==='Inseratspreis'?'Angebot':'Kaufpreis',money(o.price)],['Wohnen',area(o)],['Garten',size(o.garden)]].map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>`;
}
function overview(app){
  app.innerHTML=`<div class="top"><div><div class="eyebrow">Kaufprüfung &nbsp; / &nbsp; Übersicht</div><h1>Unsere Immobiliensuche</h1></div>
    <button class="primary" onclick="go('Vergleich')">Vergleichen (${selected.size}) &nbsp; →</button></div>
    <div class="filters"><label class="search"><input type="search" aria-label="Suche" placeholder="Ort, Name oder ID suchen" value="${esc(filter)}" oninput="filter=this.value;cards()"></label>
    <select aria-label="Status" onchange="phase=this.value;cards()">${[...new Set(['Alle',...data.map(o=>o.status)])].map(s=>`<option value="${esc(s)}" ${phase===s?'selected':''}>${s==='Alle'?'Alle Status':esc(s)}</option>`).join('')}</select>
    ${liveMode?'':'<button onclick="edit()">+ Immobilie</button>'}</div>
    <div class="grid" id="cards"></div>
    <div class="foot">${data.length} Objekte &nbsp; / &nbsp; ${data.filter(o=>!archived(o)&&o.status!=='Referenz').length} aktiv &nbsp; / &nbsp; ${data.filter(archived).length} archiviert &nbsp; · &nbsp; Symbolbilder</div>
    ${liveMode?'<p class="muted">Die Datenquelle bleibt unverändert. Bewertungen und Checklisten könnt ihr in dieser Sitzung ausprobieren.</p>':'<div class="filters"><button onclick="exportData()">Lokale Daten exportieren</button><button onclick="document.getElementById(\'import\').click()">JSON importieren</button><input id="import" type="file" accept=".json" hidden onchange="importData(this.files[0])"></div>'}`;cards()
}
function cards(){
  const list=data.filter(o=>[o.name,o.id,o.place].join(' ').toLowerCase().includes(filter.trim().toLowerCase())&&(phase==='Alle'||o.status===phase));
  document.getElementById('cards').innerHTML=list.map(o=>`<article class="card">
    <div class="art">${art(o)}<span class="tag ${archived(o)?'archive':''}">${esc(o.status)}</span></div>
    <div class="cardbody"><div class="eyebrow">${esc(o.id)} &nbsp; / &nbsp; ${esc(o.type)}${o.rooms?' · '+num(o.rooms)+' Zimmer':''}</div>
    <h3>${esc(o.name)}</h3>${metrics(o)}
    <div class="secondary">${o.vpi?'Kaufkraft '+esc(o.vpi.end)+' · '+money(o.vpi.amount)+' · '+esc(o.vpi.status):(o.area>0&&o.price!=null?per(o)+' / m²':'Preis je m² offen')+(o.high>o.area?' · Flächenangaben weichen ab':'')}</div>
    <div class="row"><label class="check"><input type="checkbox" ${selected.has(o.id)?'checked':''} onchange="toggle('${o.id}')">Vergleich</label><button onclick="openObj('${o.id}')">Details &nbsp; →</button></div></div></article>`).join('')||'<div class="panel">Keine passenden Objekte.</div>';
}
function table(headers,rows){
  return rows.length?`<div class="table-wrap"><table><thead><tr>${headers.map(h=>'<th>'+esc(h)+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`:'<p class="muted">Noch keine Einträge.</p>';
}
function buyingPower(o){
  let x=o.vpi;
  return x?`<div class="notice"><b>${money(x.amount)} · Kaufkraft im ${esc(x.end)}</b><br>${esc(x.series)} ab ${esc(x.start)} · ${num(x.rate)} % Veränderung · ${esc(x.status)}. Dieser Vergleich ist keine Marktwertschätzung.</div>`:'';
}
function detail(app){
  let o=obj();if(!o){go('Übersicht');return}
  let x=o.extra||{};
  app.innerHTML=`<button onclick="go('Übersicht')">← Übersicht</button><div class="eyebrow" style="margin-top:20px">${esc(o.id)} / ${esc(o.type)} · ${esc(o.status)}</div>
  <div class="top"><h1>${esc(o.name)}</h1>${liveMode?link(o.folder,'Objektordner'):`<button onclick="edit('${o.id}')">Bearbeiten</button>`}</div>
  <div class="tabs">${['Überblick','Kosten','Risiken','Besichtigung','Bewertungen',...(liveMode?['Quellen']:[])].map(t=>`<button class="${tab===t?'active':''}" onclick="tab='${t}';render()">${t}</button>`).join('')}</div><div class="panel" id="detailbody"></div>`;
  let b=document.getElementById('detailbody');
  if(tab==='Überblick')b.innerHTML=`${metrics(o)}${buyingPower(o)}
    <p>${esc(o.source||'Stand offen')} · Terrasse ${size(o.terrace)} · ${per(o)} / m²</p>
    ${o.high>o.area?'<p class="notice">Die Quellen nennen unterschiedliche Wohnflächen. Die Spanne berücksichtigt beide Angaben.</p>':''}
    ${o.notes?'<p>'+esc(o.notes)+'</p>':''}
    ${liveMode?'<h3>Plus- und Minuspunkte</h3>'+table(['Typ','Beobachtung','Von'],x.points.map(r=>[r.Typ,r.Beschreibung,r.Urheber])):''}
    <h3>Mobilität</h3><p>Tür zu Tür · KNAPP (Auto) ${minutes(o.knapp)} · VTU (Auto) ${minutes(o.vtu)} · Jakominiplatz (Öffis) ${minutes(o.jako)}</p>
    ${liveMode?table(['Ziel','Dauer','Strecke'],x.routes.map(r=>[r.Ziel,minutes(number(r.Minuten)),r['Abschnitt/Umfang']]))+'<h3>Angaben aus der Datenbank</h3>'+table(['Merkmal','Wert','Datenstatus'],x.facts.map(r=>[r.Merkmal,(typeof r.Wert==='number'?num(r.Wert):r.Wert)+' '+r.Einheit,r.Datenstatus])):''}`;
  if(tab==='Quellen')b.innerHTML='<h2>Unterlagen</h2>'+link(o.listing,'Inserat')+x.docs.map(r=>'<p>'+(link(r.Drive_Link,r.Titel)||link(r.Original_Link,r.Titel)||esc(r.Titel))+'</p>').join('');
  if(tab==='Kosten'&&liveMode)b.innerHTML=`<h2>Kauf und laufende Kosten</h2>${buyingPower(o)}<p>Gesamtaufwand · ${money(total(o))}</p><p class="muted">Gesamt erst mit vollständigen Nebenkosten und Investitionen. Teilsummen und Monatsbeträge werden separat ausgewiesen.</p>${table(['Datum','Position','Betrag','Datenstatus'],x.prices.map(r=>[r.Datum,r.Art,eur(number(r.Betrag)),r.Datenstatus]))}`;
  if(tab==='Risiken'&&liveMode)b.innerHTML='<h2>Risiken und Prüffragen</h2>'+ (x.risks.map(r=>`<div class="risk"><b>${esc(r.Thema)}</b> · ${esc(r.Ampel)} · ${esc(r.Status)}<p>${esc(r['Befund/Unsicherheit'])}</p>${esc(r['Nötige Prüfung'])}</div>`).join('')||'Keine erfasst. Prüfung offen.');
  if(tab==='Kosten'&&!liveMode)b.innerHTML=`<h2>Gesamtaufwand</h2><p>Kaufpreis · ${money(o.price)}</p><div class="fields">${[['fees','Erwerbsnebenkosten'],['renovation','Sofortige Investitionen']].map(([k,l])=>`<label class="field">${l} (€)<input type="number" min="0" value="${esc(o[k])}" onchange="setNum('${k}',this.value);render()"></label>`).join('')}</div><h3 style="margin-top:16px">Gesamt · ${money(total(o))}</h3><p class="muted">Gesamt erst bei vollständigen Angaben. Null nur bei bestätigten Nullkosten eintragen.</p>`;
if(tab==='Risiken'&&!liveMode)b.innerHTML=`<h2>Offene Risiken</h2>${(o.risks||[]).map(r=>`<div class="risk">${esc(r)}</div>`).join('')||'<p class="muted">Keine erfasst. Prüfung offen.</p>'}<form onsubmit="addRisk(event)"><input name="risk" required placeholder="Risiko oder Prüffrage"><button>Hinzufügen</button></form>`;
if(tab==='Besichtigung')b.innerHTML=` ${liveMode?'<p class="notice">Häkchen gelten für diese Sitzung.</p>'+(archived(o)?'<p>Archiviert · keine anstehende Besichtigung.</p>':table(['Datum','Uhrzeit','Stand'],x.visits.map(r=>[r.Datum,r.Uhrzeit,r.Terminstatus]))):''}<h2>Checkliste</h2>${['Raumgrößen prüfen','Garten und Einsehbarkeit prüfen','Lärm innen und außen prüfen','Feuchte und Technik ansehen','Unterlagen und Rechte klären'].map((c,i)=>`<p><label class="check"><input type="checkbox" ${o.checks?.[i]?'checked':''} onchange="setCheck(${i},this.checked)">${c}</label></p>`).join('')}`;
if(tab==='Bewertungen')b.innerHTML=`<h2>Persönliche Bewertung</h2>${liveMode?'<p class="notice">Zum Ausprobieren · Automatische Aktualisierung pausiert bei Änderungen. Manuelles Aktualisieren oder Trennen verwirft sie. Dauerhafte Werte bitte in der Tabelle eintragen.</p>':''}<div class="tabs">${['Person A','Person B'].map((p,j)=>`<button class="${person===p?'active':''}" onclick="person='${p}';render()">${esc(names[j])}</button>`).join('')}</div>${cats.map((c,i)=>{let v=o.scores?.[person]?.[i];return `<div class="scoreline"><span>${c}</span><input aria-label="${esc(c)}" type="range" min="1" max="10" value="${esc(v??5)}" onclick="setScore(${i},this.value);this.nextElementSibling.textContent=this.value" oninput="setScore(${i},this.value);this.nextElementSibling.textContent=this.value"><span>${esc(v??'–')}</span></div>`}).join('')}<p class="muted">Regler anklicken oder bewegen, um eine Wertung zu setzen. Die Gewichte in Prozent werden anteilig verrechnet.</p>${cats.map((c,i)=>`<label class="row"><span>${c}</span><input type="number" min="0" max="100" style="width:75px" value="${esc(prefs[person][i])}" onchange="setWeight(${i},this.value)"></label>`).join('')}`;
}
function obj(){return data.find(o=>o.id===id)}
function setNum(k,v){obj()[k]=v===''?null:Math.max(0,Number(v));save()}
function setCheck(i,v){obj().checks??={};obj().checks[i]=v;save()}
function setScore(i,v){obj().scores??={};obj().scores[person]??={};obj().scores[person][i]=Number(v);save()}
function setWeight(i,v){prefs[person][i]=Math.min(100,Math.max(0,Number(v)));save()}
function addRisk(e){e.preventDefault();obj().risks??=[];obj().risks.push(new FormData(e.target).get('risk'));save();render()}
function comparison(app){
  let list=data.filter(o=>selected.has(o.id));
  app.innerHTML=`<div class="eyebrow">Kaufprüfung &nbsp; / &nbsp; Vergleich</div><h1>Immobilien vergleichen</h1>
    <div class="tabs">${data.map(o=>`<label class="check"><input type="checkbox" ${selected.has(o.id)?'checked':''} onchange="toggle('${o.id}')">${esc(o.id)} · ${esc(o.name)}</label>`).join('')}</div>`;
  if(list.length<2){app.innerHTML+='<div class="panel">Bitte zwei bis vier Objekte auswählen.</div>';return}
  const rows=[['Status',o=>o.status],['Kaufpreis / Angebot',o=>money(o.price)+(o.priceDate?' · '+o.priceDate:'')],
    ['VPI-Kaufkraft',o=>o.vpi?money(o.vpi.amount)+' · '+o.vpi.end+' · '+o.vpi.status:o.status==='Referenz'?'Offen':'–'],
    ['Gesamtaufwand',o=>money(total(o))],['Monatliche Vorschreibung',o=>o.monthly==null?'Offen':eur(o.monthly)+' ab '+o.since],
    ['Wohnfläche',area],['Preis je m²',o=>per(o)],['VPI je m²',o=>o.vpi?per(o,o.vpi.amount):'–'],['Zimmer',o=>num(o.rooms)],['Garten',o=>size(o.garden)],['Terrasse',o=>size(o.terrace)],
    ['KNAPP · Auto',o=>minutes(o.knapp)],['VTU · Auto',o=>minutes(o.vtu)],['Jakominiplatz · Öffis',o=>minutes(o.jako)],
    ...profiles.map((p,j)=>[names[j],o=>formatScore(o,p)]),
    ...['Plus','Minus'].map(t=>[t,o=>o.extra?.points?.filter(r=>r.Typ.startsWith(t)).map(r=>r.Beschreibung).join(' · ')||'Noch offen']),
    ['Prüfthemen',o=>(o.risks||[]).join(' · ')||'Prüfung offen'],['Notizen',o=>o.notes||'–']];
  app.innerHTML+='<div class="compare">'+table(['Kriterium',...list.map(o=>o.id+' · '+o.name)],rows.map(([k,f])=>[k,...list.map(f)]))+'</div><p class="foot">Der VPI zeigt die Kaufkraft des damaligen Kaufpreises. Für die Mobilität zählen nur vollständige Wege von Tür zu Tür. Offene Werte bleiben unbewertet.</p>';
}
function formatScore(o,p){let s=score(o,p);return s?s.value.toFixed(1)+' / 10 · '+Math.round(s.coverage*100)+' % gewichtet erfasst':'Noch offen'}
function edit(k){if(liveMode)return;let o=data.find(x=>x.id===k)||{},d=document.getElementById('editor');d.innerHTML=`<div class="row"><h2>${k?'Objekt bearbeiten':'Neue Immobilie'}</h2><button onclick="document.getElementById('editor').close()">×</button></div><form id="editform"><div class="fields">${[['name','Name'],['type','Objektart'],['price','Kaufpreis (€)'],['area','Wohnfläche (m²)'],['garden','Garten (m²)'],['terrace','Terrasse (m²)'],['knapp','KNAPP Auto (min)'],['jako','Jakominiplatz Öffis (min)'],['source','Quelle']].map(([n,l])=>`<label class="field">${l}<input name="${n}" ${['price','area','garden','terrace','knapp','jako'].includes(n)?'type="number" min="0" step="any"':''} ${n==='name'?'required':''} value="${esc(o[n])}"></label>`).join('')}<label class="field">Status<select name="status">${['Neu','In Prüfung','Besichtigt','Favorit','Ausgeschieden','Referenz'].map(s=>`<option ${o.status===s?'selected':''}>${s}</option>`).join('')}</select></label></div><label class="field">Notizen<textarea name="notes">${esc(o.notes)}</textarea></label><p><button class="primary">Speichern</button></p></form>`;d.showModal();document.getElementById('editform').onsubmit=e=>{e.preventDefault();let v=Object.fromEntries(new FormData(e.target));for(let n of ['price','area','garden','terrace','knapp','jako'])v[n]=v[n]===''?null:Number(v[n]);if(k)Object.assign(o,v);else{let max=Math.max(0,...data.map(x=>/^H\d+$/.test(x.id)?Number(x.id.slice(1)):0));data.push({...v,id:'H'+String(max+1).padStart(3,'0'),scores:{},risks:[],checks:{}})}save();d.close();render()}}
function exportData(){if(liveMode)return;let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({data,prefs},null,2)],{type:'application/json'}));a.download='feilettis-home-daten.json';a.click();URL.revokeObjectURL(a.href)}
async function importData(f){if(!f)return;try{let s=JSON.parse(await f.text());if(!Array.isArray(s.data)||!s.data.every(o=>/^([RH]\d+)$/.test(o.id)&&typeof o.name==='string')||new Set(s.data.map(o=>o.id)).size!==s.data.length)throw Error();if(liveMode)return;if(confirm('Lokalen Bestand durch Import ersetzen?')){data=s.data;if(s.prefs?.['Person A']?.length===6&&s.prefs?.['Person B']?.length===6)prefs=s.prefs;selected=new Set();save();render()}}catch(e){alert('Ungültige Datendatei.')}}
render();

