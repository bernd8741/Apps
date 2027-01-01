// The shared table supplies the points. Only tile coordinates leave this view.
const homeMap=(()=>{
  const metrics=['Nummer','Inseratspreis','All-in','Passung','Auto · KNAPP','Auto · VTU','Öffis · Jakomini'];
  const paths={
    back:'M20 12H4m7-7-7 7 7 7',close:'M6 6l12 12M18 6 6 18',prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',
    layers:'m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
    list:'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5',
    fit:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    filter:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
    down:'m6 9 6 6 6-6',plus:'M4 12h16M12 4v16',minus:'M4 12h16',tick:'m4 12 5 5L20 6',
    building:'M3 21h18M6 21V4h12v17M10 8h.1m3.9 0h.1M10 12h.1m3.9 0h.1M10 21v-5h4v5',
    home:'M2 11l10-8 10 8M5 10v11h5v-6h4v6h5V10',tram:'M8 21l3-4m5 4-3-4M7 3h10q2 0 2 3v9q0 2-2 2H7q-2 0-2-2V6q0-3 2-3M5 10h14m-10 4h.1m5.9 0h.1',
    pin:'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0M14 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    heart:'M12 21 4 13C-2 7 6 0 12 7c6-7 14 0 8 6Z'
  };
  const icon=k=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const button=(action,label,glyph,cls='')=>`<button type="button" class="${cls}" data-hm="${action}" aria-label="${esc(label)}" title="${esc(label)}">${icon(glyph)}</button>`;
  const valid=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a)<=85&&Math.abs(b)<=180;
  const coord=v=>typeof v==='string'&&v.trim()?Number(v.replace(',','.')):typeof v==='number'?v:NaN;
  const project=(a,b)=>[(b+180)/360,(1-Math.asinh(Math.tan(a*Math.PI/180))/Math.PI)/2];
  const inverse=([x,y])=>[Math.atan(Math.sinh(Math.PI*(1-2*y)))*180/Math.PI,x*360-180];
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
  const size=z=>256*2**z;
  function fitPoints(points,width,height){
    if(!points.length)return {center:project(47.06,15.45),zoom:11};
    const range=i=>{const a=points.map(p=>p[i]);return [Math.min(...a),Math.max(...a)]};
    const [x,X]=range(0),[y,Y]=range(1);
    const zoom=clamp(Math.log2(Math.min(width/(X-x),height/(Y-y))/256),2,15);
    return {center:[(x+X)/2,(y+Y)/2],zoom};
  }
  function groups(points,spacing){
    const groups=[];
    for(const p of points){
      let group=groups.find(g=>Math.abs(p.x-g.x)<spacing&&Math.abs(p.y-g.y)<48);
      if(!group){group={x:p.x,y:p.y,items:[]};groups.push(group)}
      group.items.push(p.item);
    }
    return groups;
  }
  // Try the real anchor first, then the closest free space in any direction.
  const offsets=Array.from({length:41*41},(_,i)=>[(i%41-20)*12,(Math.floor(i/41)-20)*12])
    .filter(([dx,dy])=>Math.hypot(dx,dy)<=240)
    .sort(([x,y],[a,b])=>x*x+y*y-a*a-b*b);
  function placeRef(x,y,name,w,h,occupied){
    const hw=Math.max(29,name.length*3.7+10),hh=32;
    const free=([dx,dy])=>{
      const u=x+dx,v=y+dy-31;
      return u>=hw+4&&u<=w-hw-4&&v>=hh+4&&v<h-hh-4&&
        occupied.every(([a,b,r,t])=>Math.abs(u-a)>=r+hw+3||Math.abs(v-b)>=t+hh+3);
    };
    const [dx,dy]=offsets.find(free)||[0,0];
    occupied.push([x+dx,y+dy-31,hw,hh]);
    return [dx,dy];
  }
  function label(r,m){
    if(!m)return String(r.no);
    if(m===3)return r.score==null?'–':r.score+' %';
    if(m>=4)return r.minutes[m-4]==null?'–':r.minutes[m-4]+' min';
    const amount=m===1?r.price:r.total;
    return amount==null?'–':(m===2&&r.partial?'≥ ':'')+(amount/1000).toLocaleString('de-AT',{maximumFractionDigits:1})+'k €';
  }
  const exact=r=>r.precision==='Adresse';
  const position=r=>!r.point?'Ohne Koordinaten':exact(r)?'Adresse':({'Straße':'Nur Straße','Ort':'Nur Ort','Bezirk':'Nur Bezirk'}[r.precision]||'Ungefähre Lage');
  const price=v=>v==null?'offen':v.toLocaleString('de-AT',{maximumFractionDigits:0})+' €';
  const pointName=v=>String(v).split(' · ')[0].trim();
  // A category sets the default for new arrivals. Individual exceptions stay local to this map.
  function initial(selection={off:new Set(),exceptions:new Map()}){
    return {selection,metric:0,hidden:new Set(),id:null,expanded:false,group:[],photo:0,zone:'',radius:1};
  }
  function mapSelection(all,objectStages,state){
    const {off,exceptions}=state.selection;
    const search=['check','saved','other','rejected','ref'];
    const key=r=>r.object&&r.status===2&&objectStages.includes(r.object.status)?r.object.status:search[r.status]||'check';
    const keys=[...search,...objectStages];
    const groups={all:keys,search:['check','saved','rejected'],homes:[...objectStages,'other']};
    const includes=(group,r)=>(groups[group]||[group]).includes(key(r));
    function visible(r){
      if(state.spotlight===r.id)return true;
      const k=key(r),enabled=!off.has(k);
      return exceptions.get(r.id)===k?!enabled:enabled;
    }
    function setGroup(group,on){
      const changed=groups[group]||[group];
      for(const k of changed)if(on)off.delete(k);else off.add(k);
      for(const [id,k] of exceptions)if(changed.includes(k))exceptions.delete(id);
      if(all.some(r=>r.id===state.spotlight&&includes(group,r)))state.spotlight=null;
    }
    function setOne(r,on){
      if(r.id===state.spotlight)state.spotlight=null;
      if(on===off.has(key(r)))exceptions.set(r.id,key(r));else exceptions.delete(r.id);
    }
    return {visible,setGroup,setOne,includes};
  }
  function mount(app,options,state){
    const {items:all,stages,objectStages,refs,zones,detail,saveZone,exit,message}=options;
    const selection=mapSelection(all,objectStages,state);
    let items=all.filter(selection.visible),points=items.filter(r=>r.point);
    const landmarks=refs.filter(v=>Array.isArray(v)&&v[0]&&valid(coord(v[1]),coord(v[2]))).map(([v,a,b],i)=>{
      const name=pointName(v),m=/KNAPP/i.test(name)?4:/VTU/i.test(name)?5:/Jakomini/i.test(name)?6:0;
      return {i,name,m,point:project(coord(a),coord(b)),glyph:m===6?'tram':m?'building':'home'};
    });
    let selected=items.find(r=>r.id===state.id),drawer='',pinGroups=[],focusRef=null;
    if(!selected){state.id=null;state.expanded=false;state.group=[]}
    app.innerHTML=`<section class="hm" aria-label="Immobilienkarte">
      <div class="hm-canvas" tabindex="0" role="region" aria-label="Karte mit Pfeiltasten verschieben, mit Plus und Minus zoomen">
        <div class="hm-plane"><div class="hm-tiles"></div><div class="hm-points"></div></div>
      </div>
      <div class="hm-top">${button('back','Zurück','back','hm-float')}
        <button class="hm-float hm-count" data-hm="results">${icon('list')}<span>${items.length} ${items.length===1?'Immobilie':'Immobilien'}</span></button>
        ${button('filter','Treffer filtern','filter','hm-float')}</div>
      <button class="hm-float hm-metric" data-hm="metric"><span></span>${icon('down')}</button>
      <div class="hm-stack">${button('layers','Bezugspunkte und Suchgebiete','layers','hm-float')}${button('fit','Alle einpassen','fit','hm-float')}
        <div class="hm-float hm-zoom">${button('in','Vergrößern','plus')}${button('out','Verkleinern','minus')}</div></div>
      <div class="hm-info" role="status"></div>
      <div class="hm-zone" hidden></div>
      <button class="hm-float hm-list" data-hm="list">${icon('list')} Immobilien</button>
      <div class="hm-sheet" hidden></div>
      <a class="hm-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap-Mitwirkende</a>
      <div class="hm-dim" hidden></div><div class="hm-menu" role="dialog" aria-modal="true" hidden></div>
    </section>`;
    const root=app.querySelector('.hm'),q=x=>root.querySelector('.hm-'+x);
    const canvas=q('canvas'),plane=q('plane'),tiles=q('tiles'),pins=q('points'),sheet=q('sheet'),menu=q('menu');
    const visibleRefs=()=>landmarks.filter(r=>!state.hidden.has(r.name));
    const W=()=>canvas.clientWidth,H=()=>canvas.clientHeight;
    const pos=(x,y)=>'left:'+Math.round(x)+'px;top:'+Math.round(y)+'px';
    const xy=p=>p.map((v,i)=>(v-state.center[i])*size(state.zoom)+(i?H():W())/2);
    function recenter(){
      Object.assign(state,fitPoints([...points,...visibleRefs()].map(r=>r.point),Math.max(80,W()-116),Math.max(90,H()-290)));
      state.center[1]-=12/size(state.zoom);
    }
    // Centre the marker in the visible area above or beside the preview.
    function locate(r){
      const side=W()>=820||W()>H()&&H()<=539;
      const x=side?(W()+sheet.offsetWidth-44)/2:W()/2;
      const y=side?H()/2+24:(H()-sheet.offsetHeight+92)/2;
      state.zoom=exact(r)?17:r.precision==='Straße'?15:13;
      state.center=r.point.map((v,i)=>v+((i?H():W())/2-(i?y:x))/size(state.zoom));
    }
    function reveal(point){
      if(!point)return;
      const [x,y]=xy(point),side=W()>=820||W()>H()&&H()<=539;
      const left=side?sheet.offsetWidth+48:52,right=W()-72;
      const top=136,bottom=Math.max(top,H()-(side?50:sheet.offsetHeight+55));
      // Move only as far as necessary to clear controls and the preview.
      const offset=(v,lo,hi)=>v<lo||v>hi?v-clamp(v,lo+Math.min(28,(hi-lo)/2),hi-Math.min(28,(hi-lo)/2)):0;
      const dx=offset(x,left,right),dy=offset(y,top,bottom);
      if(dx||dy)state.center=[state.center[0]+dx/size(state.zoom),state.center[1]+dy/size(state.zoom)];
    }
    function setZoom(z,x=W()/2,y=H()/2,dx=0,dy=0){
      const before=size(state.zoom);
      state.zoom=clamp(z,2,19);
      state.center=state.center.map((v,i)=>{
        const offset=i?y-H()/2:x-W()/2;
        return clamp(v+offset/before-(offset+(i?dy:dx))/size(state.zoom),0,1);
      });
      draw();
    }
    function info(){
      const missing=items.length-points.length;
      const line=message||(!items.length?'Keine Treffer · Filter ändern':missing?missing+' ohne Kartenposition · in der Auswahl':tiles.querySelector('.hm-failed')?'Kartenhintergrund teilweise nicht verfügbar':'');
      q('info').textContent=line;q('info').hidden=!line;
    }
    function background(){
      const z=Math.ceil(state.zoom),S=size(state.zoom),step=S/2**z,x=state.center[0]*S-W()/2,y=state.center[1]*S-H()/2;
      const remaining=new Map([...tiles.children].map(el=>[el.dataset.tile,el]));
      for(let i=Math.floor(x/step);i*step<x+W();i++)for(let j=Math.floor(y/step);j*step<y+H();j++){
        if(i<0||j<0||i>=2**z||j>=2**z)continue;
        const key=z+'/'+i+'/'+j;
        let img=remaining.get(key);
        if(!img){
          img=new Image();img.alt='';img.draggable=false;img.dataset.tile=key;img.referrerPolicy='origin';
          img.onerror=()=>{if(img.isConnected){img.classList.add('hm-failed');info()}};
          img.src='https://tile.openstreetmap.org/'+key+'.png';tiles.append(img);
        }
        remaining.delete(key);
        const left=i*step-x,top=j*step-y;
        img.style.cssText=pos(left,top)+';width:'+(Math.round(left+step)-Math.round(left))+'px;height:'+(Math.round(top+step)-Math.round(top))+'px';
      }
      remaining.forEach(el=>el.remove());info();
    }
    function draw(){
      if(!root.isConnected)return;
      plane.style.transform='';background();
      q('metric span').textContent=metrics[state.metric];
      q('list').hidden=!!state.zone||!sheet.hidden;
      const out=[],occupied=[];
      const circles=state.zone?[...zones,[...inverse(state.center),state.radius,state.zone]]:zones;
      for(const row of circles){
        if(!Array.isArray(row))continue;
        const [a,b,km,t]=row;
        if(!valid(+a,+b)||!(km>0&&km<=500))continue;
        const d=2*km*size(state.zoom)/40075/Math.cos(a*Math.PI/180);
        out.push(`<div class="hm-disk ${t==='Ausschließen'?'hm-exclude':''}" style="${pos(...xy(project(+a,+b)))};width:${d}px;height:${d}px"></div>`);
      }
      const anchors=visibleRefs().map(r=>{const [x,y]=xy(r.point);return {r,x,y}});
      const spacing=[70,98,108,76,88,88,88][state.metric];
      pinGroups=groups(points.map(item=>{const [x,y]=xy(item.point);return {x,y,item}}),spacing);
      for(const [index,g] of pinGroups.entries()){
        const many=g.items.length>1,active=g.items.includes(selected),r=active?selected:g.items[0];
        let {x,y}=g;
        if(active)[x,y]=xy(r.point);
        if(x< -100||y< -100||x>W()+100||y>H()+100)continue;
        occupied.push([x,y,spacing/2,23]);
        const named=active&&r.object&&state.metric===0;
        const description=(r.object?'':'Nr. ')+r.no+' · '+r.title+' · '+position(r)+' · '+stages[r.status];
        const title=many?(named?description+' · ':'')+g.items.length+' Immobilien anzeigen':description;
        const text=many?(named?esc(r.no)+' ':'')+icon('layers')+g.items.length:esc(label(r,state.metric));
        out.push(`<button data-hm="point" data-index="${index}" aria-label="${esc(title)}" aria-pressed="${active}" class="hm-marker ${many?'hm-group':'hm-s'+r.status} ${!many&&!exact(r)?'hm-approx':''}" style="${pos(x,y)}">${text}</button>`);
      }
      const bounds=root.getBoundingClientRect();
      for(const el of root.querySelectorAll('.hm-top button,.hm-metric,.hm-stack,.hm-list,.hm-sheet,.hm-zone')){
        if(el.hidden)continue;
        const b=el.getBoundingClientRect();
        occupied.push([b.x-bounds.x+b.width/2,b.y-bounds.y+b.height/2,b.width/2,b.height/2]);
      }
      for(const {r,x,y} of anchors){
        if(x<0||y<0||x>W()||y>H())continue;
        const [dx,dy]=placeRef(x,y,r.name,W(),H(),occupied);
        if(dx||dy){
          const angle=Math.atan2(dy,dx);
          out.push(`<span class="hm-origin" style="${pos(x,y)}"></span><span class="hm-leader" style="${pos(x,y)};width:${Math.hypot(dx,dy)}px;transform:rotate(${angle}rad)"></span>`);
        }
        out.push(`<button class="hm-ref" data-hm="ref" data-index="${r.i}" style="${pos(x+dx,y+dy)}"><span>${esc(r.name)}</span><i>${icon(r.glyph)}</i></button>`);
      }
      pins.innerHTML=out.join('');
      q('zone').hidden=!state.zone;
      if(state.zone)q('zone').innerHTML=`<span>${esc(state.zone)} · ${state.radius} km</span><button data-hm="save" class="primary">Speichern</button>${button('cancel','Gebiet verwerfen','close')}`;
      root.classList.toggle('hm-editing',!!state.zone);
    }
    const byId=id=>items.find(r=>r.id===id);
    function sequence(){
      const subset=state.group.map(byId).filter(Boolean);
      return subset.length>1&&subset.includes(selected)?subset:items;
    }
    function preview(){
      sheet.hidden=!selected&&!focusRef;
      sheet.classList.toggle('hm-full',!!selected&&state.expanded);
      root.classList.toggle('hm-preview',!sheet.hidden);
      if(sheet.hidden){sheet.innerHTML='';return}
      if(focusRef){
        sheet.innerHTML=`<div class="hm-head">${icon(focusRef.glyph)}<strong>${esc(focusRef.name)}</strong>${button('dismiss','Schließen','close')}</div>
          <div class="hm-refinfo">Persönlicher Bezugspunkt
          ${focusRef.m?`<button data-hm="times" class="primary">${esc(metrics[focusRef.m])} · Fahrzeiten anzeigen</button>`:''}</div>`;
        return;
      }
      const r=selected,list=sequence(),many=list.length>1,i=list.indexOf(r);
      const head=`<div class="hm-head" data-swipe>
        ${many?button('prev','Vorherige Immobilie','prev'):''}
        <span>${state.group.length>1?'An dieser Stelle · ':''}${i+1} von ${list.length}</span>
        ${many?button('next','Nächste Immobilie','next'):''}
        <button data-hm="toggle" aria-expanded="${state.expanded}">${state.expanded?'Kompakt':'Details'} ${icon('down')}</button>
        ${button('dismiss','Schließen','close')}</div>`;
      const place=`<div class="hm-location">${icon('pin')}<span>${!r.point&&options.loadingPoints?'Kartenposition wird geladen …':esc(position(r))+' · '+esc(r.hint||r.place)}</span></div>`;
      if(state.expanded){
        sheet.innerHTML=head+`<div class="hm-details">${place}${detail(r)}</div>`;return;
      }
      const stats=[r.area!=null?r.area+' m²':'',r.garden!=null?r.garden+' m² Garten':'',r.rooms!=null?r.rooms+' Zi.':''].filter(Boolean).join(' · ');
      const gallery=r.pictures.length?`<div class="hm-photos">${r.pictures.map((p,j)=>`<button data-scout="zoom" data-key="${esc(r.photoKey||r.id)}" data-index="${j}" aria-label="Foto ${j+1} vergrößern"><img alt="" draggable="false" referrerpolicy="no-referrer" src="${esc(p)}"></button>`).join('')}</div>
        ${r.pictures.length>1?'<span class="hm-frame"></span>':''}`:icon('home');
      const action=r.object||r.status===2?'':`<button data-scout="${r.status===1?'unstar':'star'}" data-key="${esc(r.id)}" class="hm-star" aria-pressed="${r.status===1}">${icon('heart')}${r.status===1?'Vorgemerkt':'Vormerken'}</button>`;
      sheet.innerHTML=head+`<div class="hm-quick">
        <div class="hm-intro"><div class="hm-photo">${gallery}</div>
          <div class="hm-copy" data-swipe>
            <div class="hm-place"><span>${esc(r.place)}</span><b>${r.score==null?'':r.score+' %'}</b></div>
            <strong><span class="hm-no hm-s${r.status}">${esc(r.no)}</span> ${esc(r.title)}</strong>
            <div>${esc(stats)}</div>
          </div></div>
        <div data-swipe>${r.info}${place}
          <div class="hm-cost"><span>${r.object?'Kaufpreis':'Inserat'} <b>${price(r.price)}${r.object?projected(r.object):''}</b></span><span>${r.partial?'Teilbetrag':'All-in'} <b>${r.estimated?'ca. ':''}${price(r.total)}${r.object?projected(r.object):''}</b></span></div>
          <div class="hm-travel">${['Auto · KNAPP','Auto · VTU','Öffis · Jakomini'].map((t,j)=>`<span>${t}<b>${r.minutes[j]==null?'offen':'≈ '+esc(r.minutes[j])+' min'}</b></span>`).join('')}</div>
        </div><div class="hm-actions">${action}<button class="primary" data-hm="toggle">Details ansehen</button></div>
      </div>`;
      const photos=q('photos');
      if(photos){
        for(const img of photos.querySelectorAll('img'))img.onerror=()=>{img.parentElement.innerHTML=icon('home')};
        if(q('frame')){
          photos.scrollLeft=state.photo*photos.clientWidth;
          const frame=q('frame');
          photos.onscroll=()=>{state.photo=Math.round(photos.scrollLeft/(photos.clientWidth||1));frame.textContent=(state.photo+1)+' / '+r.pictures.length};
          photos.onscroll();
        }
      }
    }
    function choose(r,subset=[]){
      state.locate=false;focusRef=null;state.group=subset;state.photo=0;state.expanded=false;
      selected=r;state.id=r?.id??null;preview();
      if(r)reveal(r.point);
      draw();
    }
    function cycle(dir){
      const seq=sequence();
      choose(seq[(seq.indexOf(selected)+dir+seq.length)%seq.length],state.group);
    }
    function toggle(){
      if(!selected)return;
      state.expanded=!state.expanded;preview();
      if(!state.expanded)reveal(selected.point);
      draw();
    }
    let opener;
    function closeMenu(){
      drawer='';menu.hidden=q('dim').hidden=true;
      for(const el of root.children)el.inert=false;
      if(opener?.isConnected)opener.focus({preventScroll:true});
    }
    const filterButton=root.querySelector('[data-hm="filter"]');
    function updateCount(){
      const active=items.length!==all.length;
      filterButton.classList.toggle('hm-filtered',active);
      filterButton.setAttribute('aria-label',active?'Treffer filtern · '+items.length+' von '+all.length:'Treffer filtern');
      q('count span').textContent=items.length+(items.length===1?' Immobilie':' Immobilien');
    }
    updateCount();
    function filterBody(){
      const row=(key,name,color,branch=false)=>{
        const list=all.filter(r=>selection.includes(key,r));
        if(!list.length&&!branch)return '';
        const expand=!branch&&key!=='ref';
        const dot=color==null?'':'<i class="hm-dot hm-s'+color+'"></i>';
        return '<div class="hm-choice '+(branch?'hm-branch':'')+'">'+
          '<label><input type="checkbox" data-group="'+esc(key)+'" '+(list.length?'':'disabled')+'>'+
          '<span>'+dot+esc(name)+'</span><small></small></label>'+
          (expand?button('expand',name+' – einzelne Immobilien','down'):'')+
          (key==='all'?'<button data-hm="none">Keine</button>':'')+'</div>'+
          (expand?'<div class="hm-children" hidden>'+list.map(r=>
            '<label><input type="checkbox" data-item="'+all.indexOf(r)+'">'+
            '<span class="hm-no hm-s'+r.status+'">'+esc(r.no)+'</span><span>'+esc(r.title)+
            '<small>'+esc([r.place,!r.point?'Ohne Kartenposition':''].filter(Boolean).join(' · '))+'</small></span></label>'
          ).join('')+'</div>':'');
      };
      return row('all','Alle Immobilien',null,true)+
        row('homes',stages[2],2,true)+objectStages.map(s=>row(s,s)).join('')+row('other','Ohne Objektstatus')+
        row('search','Suchagent',null,true)+row('check',stages[0],0)+row('saved',stages[1],1)+row('rejected',stages[3],3)+
        row('ref','Referenz · R001',4,true);
    }
    function syncChecks(){
      for(const el of menu.querySelectorAll('[data-group]')){
        const list=all.filter(r=>selection.includes(el.dataset.group,r));
        const count=list.filter(selection.visible).length;
        el.checked=count>0&&count===list.length;
        el.indeterminate=count>0&&!el.checked;
        el.parentElement.querySelector('small').textContent=count+' / '+list.length;
      }
      for(const el of menu.querySelectorAll('[data-item]'))el.checked=selection.visible(all[+el.dataset.item]);
      const missing=items.length-points.length;
      menu.querySelector('output').textContent=items.length+' ausgewählt'+(missing?' · '+missing+' ohne Position':'');
    }
    function refreshSelection(){
      items=all.filter(selection.visible);points=items.filter(r=>r.point);
      updateCount();syncChecks();
      if(selected&&!items.includes(selected)){
        selected=null;state.id=null;state.expanded=false;state.photo=0;state.locate=false;
      }
      state.group=[];
      if(!state.zone&&!focusRef&&!selected&&points.length)recenter();
      preview();draw();
    }
    function controls(name,subset){
      drawer=name;opener=document.activeElement;
      const title=({filter:'Treffer filtern',metric:'Auf der Karte anzeigen',layers:'Bezugspunkte & Gebiete',results:'Immobilien',cluster:'Hier liegen mehrere Treffer'})[name];
      const option=(action,i,text,on)=>`<button class="hm-option" data-hm="${action}" data-index="${i}" aria-pressed="${on}">${text}${on?icon('tick'):''}</button>`;
      let body='';
      if(name==='filter')body=filterBody();
      else if(name==='metric')body=metrics.map((m,i)=>option('mode',i,esc(m),state.metric===i)).join('')+'<p>Fahrzeiten sind Richtwerte. ≈ kennzeichnet eine ungefähre Lage. Preise in Tausend Euro, gerundet.</p>';
      else if(name==='layers'){
        body=landmarks.map(r=>`<label class="hm-option">${icon(r.glyph)}<span>${esc(r.name)}</span><input type="checkbox" data-ref="${r.i}" ${state.hidden.has(r.name)?'':'checked'}></label>`).join('');
        if(saveZone)body+=`<h3>Gebiet um die Kartenmitte</h3><div class="hm-area"><select aria-label="Gebietstyp"><option>Bevorzugt</option><option>Ausschließen</option></select>
          <select aria-label="Radius">${[.5,1,2,3,5,10].map(v=>`<option value="${v}" ${v===state.radius?'selected':''}>${v} km</option>`).join('')}</select>
          <button data-hm="zone">Gebiet platzieren</button></div>`;
        body+='<p>Ein gestrichelter Kreis zeigt eine ungefähre Lage. Der Kreis ist kein gemessener Radius. Die Hintergrundkarte wird von OpenStreetMap geladen.</p>';
      }else{
        const list=subset||items;
        body=list.map(r=>option('select',items.indexOf(r),`<span class="hm-no hm-s${r.status}">${esc(r.no)}</span><span>${esc(r.title)}<small>${roomLabel(r.rooms)} · ${esc(r.place)} · ${esc(position(r))} · ${price(r.price)}</small></span>`,r===selected)).join('')||'<p>Keine Immobilien für diesen Filter.</p>';
        if(subset)menu.dataset.group=JSON.stringify(subset.map(r=>r.id));
      }
      menu.innerHTML=`<div class="hm-head"><strong>${title}</strong>${button('hide','Schließen','close')}</div><div class="hm-options">${body}</div>`;
      if(name==='filter'){
        menu.insertAdjacentHTML('beforeend','<div class="hm-filter-foot"><output aria-live="polite"></output><button class="primary" data-hm="hide">Fertig</button></div>');
        for(const b of menu.querySelectorAll('[data-hm="expand"]'))b.setAttribute('aria-expanded','false');
        syncChecks();
      }
      menu.setAttribute('aria-label',title);
      menu.hidden=q('dim').hidden=false;
      for(const el of root.children)el.inert=el!==menu&&el!==q('dim');
      menu.querySelector('button').focus({preventScroll:true});
    }
    menu.onchange=ev=>{
      const el=ev.target;
      if(el.hasAttribute('data-group')){selection.setGroup(el.dataset.group,el.checked);refreshSelection();return}
      if(el.hasAttribute('data-item')){selection.setOne(all[+el.dataset.item],el.checked);refreshSelection();return}
      if(!el.hasAttribute('data-ref'))return;
      const r=landmarks[+el.dataset.ref];
      if(el.checked)state.hidden.delete(r.name);else state.hidden.add(r.name);
      if(focusRef===r)choose(null);else draw();
    };
    q('dim').onclick=closeMenu;
    function hit(index){
      const g=pinGroups[index];if(!g)return;
      if(g.items.length===1){choose(g.items[0]);return}
      const coords=g.items.map(r=>r.point),[x,y]=coords[0];
      const distinct=coords.some(p=>Math.hypot(p[0]-x,p[1]-y)*size(19)>45);
      if(!distinct||state.zoom===19){controls('cluster',g.items);return}
      const next=fitPoints(coords,Math.max(80,W()-180),Math.max(90,H()-280));
      state.center=next.center;state.zoom=Math.min(19,Math.max(next.zoom,state.zoom+2));choose(null);
    }
    root.onclick=ev=>{
      const b=ev.target.closest('[data-hm]');if(!b)return;
      const act=b.dataset.hm,i=Number(b.dataset.index);
      if(act==='hide')closeMenu();
      else if(act==='list'||act==='back')exit(act==='list');
      else if(['metric','layers','results','filter'].includes(act))controls(act);
      else if(act==='mode'){state.metric=i;closeMenu();draw()}
      else if(act==='none'){selection.setGroup('all',false);refreshSelection()}
      else if(act==='expand'){
        const children=b.parentElement.nextElementSibling;
        children.hidden=!children.hidden;b.setAttribute('aria-expanded',String(!children.hidden));
      }
      else if(act==='point'){if(!state.zone)hit(i)}
      else if(act==='select'){const group=drawer==='cluster'?JSON.parse(menu.dataset.group):[];closeMenu();choose(items[i],group)}
      else if(act==='ref'){
        if(state.zone)return;
        state.locate=false;state.id=null;selected=null;state.group=[];focusRef=landmarks[i];preview();reveal(focusRef.point);draw();
      }else if(act==='times'){state.metric=focusRef.m;choose(null)}
      else if(act==='fit'){recenter();choose(null)}
      else if(act==='in'||act==='out')setZoom(state.zoom+(act==='in'?1:-1));
      else if(act==='prev'||act==='next')cycle(act==='prev'?-1:1);
      else if(act==='dismiss')choose(null);
      else if(act==='toggle')toggle();
      else if(act==='zone'){
        const [type,radius]=menu.querySelectorAll('select');
        state.zone=type.value;state.radius=Number(radius.value);closeMenu();choose(null);
      }else if(act==='cancel'){state.zone='';draw()}
      else if(act==='save'&&state.zone){
        const zone=[...inverse(state.center).map(v=>+v.toFixed(5)),state.radius,state.zone];state.zone='';draw();saveZone(zone);
      }
    };
    let swipe;
    sheet.onpointerdown=ev=>{
      if(!ev.isPrimary||!ev.target.closest('[data-swipe]')||ev.target.closest('button,a'))return;
      swipe=[ev.clientX,ev.clientY];sheet.setPointerCapture(ev.pointerId);
    };
    sheet.onpointercancel=()=>{swipe=null};
    sheet.onpointerup=ev=>{
      if(!swipe||!ev.isPrimary)return;
      const dx=ev.clientX-swipe[0],dy=ev.clientY-swipe[1];swipe=null;
      if(Math.max(Math.abs(dx),Math.abs(dy))<36)return;
      if(Math.abs(dx)>Math.abs(dy))cycle(dx<0?1:-1);
      else if(dy>0&&!state.expanded)choose(null);
      else if((dy>0)===state.expanded)toggle();
    };
    // Keep the map under the fingers stable while panning and pinching.
    const pointers=new Map();
    const location=ev=>[ev.clientX,ev.clientY];
    function gesture(){
      const [a,b]=pointers.values();
      return b?[(a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(a[0]-b[0],a[1]-b[1])]:[...a,0];
    }
    let start,moved=false,ignoreClick=false,lastWheel=0;
    canvas.onpointerdown=ev=>{
      if(ev.button!==0||pointers.size>=2)return;
      if(!pointers.size){moved=false;ignoreClick=false}
      pointers.set(ev.pointerId,location(ev));start=gesture();
      if(!ev.target.closest('button'))canvas.setPointerCapture(ev.pointerId);
      if(pointers.size===2)moved=true;
    };
    canvas.onpointermove=ev=>{
      if(!pointers.has(ev.pointerId))return;
      pointers.set(ev.pointerId,location(ev));
      const [x,y,d]=gesture(),dx=x-start[0],dy=y-start[1];
      if(!moved&&Math.hypot(dx,dy)<5)return;
      moved=true;
      if(!canvas.hasPointerCapture(ev.pointerId))canvas.setPointerCapture(ev.pointerId);
      plane.style.transformOrigin=start[0]+'px '+start[1]+'px';
      plane.style.transform='translate('+dx+'px,'+dy+'px) scale('+(start[2]?clamp(d/start[2],.25,4):1)+')';
    };
    function finish(ev){
      if(!pointers.has(ev.pointerId))return;
      const [x,y,d]=gesture();
      pointers.delete(ev.pointerId);
      if(moved){
        ignoreClick=true;
        const dz=start[2]&&d?Math.log2(clamp(d/start[2],.25,4)):0;
        setZoom(state.zoom+dz,start[0],start[1],x-start[0],y-start[1]);
      }
      if(pointers.size)start=gesture();
    }
    canvas.onpointerup=canvas.onpointercancel=finish;
    canvas.addEventListener('click',ev=>{
      if(ignoreClick&&ev.detail){ev.stopPropagation();return}
      if(!ev.target.closest('button')&&(selected||focusRef))choose(null);
    },true);
    canvas.ondblclick=ev=>{if(!ev.target.closest('button'))setZoom(state.zoom+1,ev.clientX,ev.clientY)};
    canvas.addEventListener('wheel',ev=>{
      ev.preventDefault();
      if(Date.now()-lastWheel<120||!ev.deltaY)return;
      lastWheel=Date.now();setZoom(state.zoom-Math.sign(ev.deltaY),ev.clientX,ev.clientY);
    },{passive:false});
    canvas.onkeydown=ev=>{
      const dir={ArrowRight:[-80,0],ArrowLeft:[80,0],ArrowUp:[0,80],ArrowDown:[0,-80]}[ev.key];
      if(dir){ev.preventDefault();setZoom(state.zoom,W()/2,H()/2,...dir)}
      if(ev.key==='+'||ev.key==='-'){ev.preventDefault();setZoom(state.zoom+(ev.key==='+'?1:-1))}
    };
    root.onkeydown=ev=>{
      if(ev.key!=='Escape')return;
      ev.preventDefault();
      if(drawer)closeMenu();
      else if(state.expanded)toggle();
      else if(selected||focusRef)choose(null);
      else if(state.zone){state.zone='';draw()}
      else exit(false);
    };
    preview();
    if(state.locate&&selected?.point)locate(selected);
    else if(!state.center)recenter();
    if(!options.loadingPoints||selected?.point)state.locate=false;
    draw();canvas.focus({preventScroll:true});
    if(window.ResizeObserver){
      let w=W(),h=H();
      const observer=new ResizeObserver(()=>{
        if(!root.isConnected){observer.disconnect();return}
        if(w===W()&&h===H())return;
        w=W();h=H();
        if(selected&&!state.expanded)reveal(selected.point);
        draw();
      });
      observer.observe(canvas);
    }
  }
  return {mount,initial,valid,coord,project,inverse,fitPoints,groups,label,placeRef};
})();
