// Read the XML tables of a Google Sheets XLSX export locally. Ignore macros, links and formulas.
async function workbook(file){
  if(file.size>12*1024*1024)throw Error('Die Datei ist größer als 12 MB.');
  const bytes=new Uint8Array(await file.arrayBuffer()),view=new DataView(bytes.buffer);
  const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
  const decoder=new TextDecoder(),invalid=()=>{throw Error('Bitte einen gültigen Excel-Export (.xlsx) der Datenbank auswählen.')};
  let end=bytes.length-22;
  while(end>=0&&end>=bytes.length-65557&&u32(end)!==0x06054b50)end--;
  if(end<0||u32(end)!==0x06054b50||u16(end+10)>1000)invalid();
  const documents=new Map();
  let budget=32*1024*1024;
  for(let n=u16(end+10),p=u32(end+16);n>0;n--){
    if(u32(p)!==0x02014b50)invalid();
    const length=u16(p+28),path=decoder.decode(bytes.subarray(p+46,p+46+length));
    const offset=u32(p+42),size=u32(p+20),mode=u16(p+10),expected=u32(p+24);
    p+=46+length+u16(p+30)+u16(p+32);
    if(!/^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(path))continue;
    if(expected>budget||u32(offset)!==0x04034b50||![0,8].includes(mode))invalid();
    const start=offset+30+u16(offset+26)+u16(offset+28);
    let stream=new Blob([bytes.subarray(start,start+size)]).stream();
    if(mode===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));
    const output=new Uint8Array(expected),reader=stream.getReader();
    let at=0;
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      if(at+value.length>expected){await reader.cancel();invalid()}
      output.set(value,at);at+=value.length;
    }
    budget-=at;
    const xml=decoder.decode(output);
    if(at!==expected||/<!DOCTYPE|<!ENTITY/i.test(xml))invalid();
    const doc=new DOMParser().parseFromString(xml,'application/xml');
    if(doc.getElementsByTagName('parsererror').length)invalid();
    documents.set(path,doc);
  }
  const elements=(root,key)=>Array.from(root?.getElementsByTagNameNS('*',key)||[]);
  const rich=node=>elements(node,'t').map(t=>t.textContent).join('');
  const strings=elements(documents.get('xl/sharedStrings.xml'),'si').map(rich);
  const tables=[];
  for(const [path,doc] of documents){
    if(!path.includes('worksheets/'))continue;
    const rows=[];
    for(const row of elements(doc,'row')){
      const cells=[];
      for(const cell of elements(row,'c')){
        const letters=cell.getAttribute('r')?.match(/^[A-Z]+/)?.[0];
        if(!letters||letters.length!==1)continue;
        const type=cell.getAttribute('t'),raw=elements(cell,'v')[0]?.textContent??'';
        let value=raw;
        if(type==='s')value=strings[Number(raw)]??'';
        else if(type==='inlineStr')value=rich(cell);
        else if((!type||type==='n')&&raw!=='')value=Number(raw);
        cells[letters.charCodeAt(0)-65]=value;
      }
      if(cells.length)rows.push(Array.from(cells,v=>v??''));
    }
    tables.push(rows);
  }
  return tables;
}
