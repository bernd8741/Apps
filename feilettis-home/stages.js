// The last appended internal status event wins. Appointment and contact states stay independent.
const stages=(()=>{
  const choices=['Neu','Offen','In Evaluierung','Angefragt','Besichtigung geplant','Besichtigt','Engere Wahl','In Verhandlung','Angebot abgegeben','Gekauft','Zurückgestellt','Abgesagt','Nicht mehr verfügbar','Ausgeschieden'];
  const outside=s=>/abgesagt|ausgeschieden|archiviert|draußen|draussen|nicht mehr verfügbar|verkauft|verworfen|abgelehnt|ausgeschlossen/i.test(s||'');
  const rank=o=>o.status==='Referenz'?0:outside(o.status)?3:o.status==='Zurückgestellt'?2:1;
  const fits=(o,s)=>s==='Alle'||(s==='Draußen'?outside(o.status):o.status===s);
  const last=(events,id)=>[...(events||[])].reverse().find(e=>e.Objekt_ID===id&&e.Kanal==='Objektstatus'&&e.Richtung==='Intern'&&choices.includes(e.Kontaktstatus));
  function apply(o){
    const e=last(o.extra?.events,o.id);
    if(e&&rank(o)!==0)o.status=e.Kontaktstatus;
    return o;
  }
  function menu(o){
    if(!rank(o))return '';
    return '<label class="stage-select"><span>Objektstatus</span><select data-stage="'+esc(o.id)+'" aria-label="Status für '+esc(o.name)+'" onchange="stages.pick(this)">'+options([...new Set([...choices,o.status])],o.status)+'</select></label>';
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
    if(liveMode&&liveMode!=='file')return dossier.add({o,next});
    o.status=next;save();changed(o);
  }
  return {choices,outside,rank,fits,apply,last,menu,changed,pick};
})();
