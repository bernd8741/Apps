// The last appended internal status event wins. Appointment and contact states stay independent.
const stages=(()=>{
  const choices=['Offen','Engere Auswahl','Abgesagt','Nicht mehr verfügbar'];
  function normalize(status){
    const s=String(status||'').trim();
    if(s==='Referenz')return s;
    if(/nicht mehr verfügbar|verkauft|vergeben|vom markt|gekauft/i.test(s))return choices[3];
    if(/abgesagt|ausgeschieden|archiviert|draußen|draussen|verworfen|abgelehnt|ausgeschlossen/i.test(s))return choices[2];
    if(/engere (aus)?wahl|favorit|in verhandlung|angebot abgegeben/i.test(s))return choices[1];
    return choices[0];
  }
  const outside=s=>choices.slice(2).includes(normalize(s));
  const rank=o=>o.status==='Referenz'?0:outside(o.status)?3:1;
  const fits=(o,s)=>s==='Alle'||o.status===s;
  const last=(events,id)=>[...(events||[])].reverse().find(e=>e.Objekt_ID===id&&e.Kanal==='Objektstatus'&&e.Richtung==='Intern'&&e.Kontaktstatus&&e.Kontaktstatus!=='Referenz');
  function apply(o){
    if(o.status!=='Referenz')o.status=normalize(last(o.extra?.events,o.id)?.Kontaktstatus||o.status);
    return o;
  }
  function menu(o){
    if(!rank(o))return '';
    return '<label class="stage-select"><span>Objektstatus</span><select data-stage="'+esc(o.id)+'" aria-label="Status für '+esc(o.name)+'" onchange="stages.pick(this)">'+options(choices,o.status)+'</select></label>';
  }
  function changed(o){
    if(!fits(o,phase))phase='Alle';
    render();
    const el=Array.from(document.querySelectorAll('[data-stage]')).find(el=>el.dataset.stage===o.id);
    if(el){el.focus({preventScroll:true});el.scrollIntoView({block:'nearest'})}
  }
  function pick(input){
    const o=data.find(a=>a.id===input.dataset.stage),next=input.value;
    if(!o)return;
    input.value=o.status;
    if(!choices.includes(next)||next===o.status||!rank(o))return;
    if(liveMode&&liveMode!=='file')return dossier.stage(o,next);
    o.status=next;save();changed(o);
  }
  return {normalize,choices,outside,rank,fits,apply,last,menu,changed,pick};
})();

