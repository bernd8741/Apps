"""Public 1 km grid acquisition, no address or private selection."""
import json,concurrent.futures,datetime
from pathlib import Path
from solar_report import ortho,coverage,save_tif,get
from PIL import Image
o=Path("output");o.mkdir(exist_ok=True)
cx,cy=537000,5209000
b=(cx-500,cy-500,cx+500,cy+500)
status={'bounds':b,'crs':'EPSG:32633','retrieved_utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'tiles':{}}
def tile(job):
    name,bb=job
    im,credit=ortho(bb,2500)
    save_tif(o/(name+'.tif'),im.transpose(2,0,1),bb)
    url='https://gis.stmk.gv.at/image/rest/services/OGD_DOP/Orthofotos_akt/ImageServer/query'
    try:
        cap=json.loads(get(url,dict(f='json',where='1=1',geometry=','.join(map(str,bb)),geometryType='esriGeometryEnvelope',inSR=32633,spatialRel='esriSpatialRelIntersects',outFields='Name,Jahr,Datum',returnGeometry='false')))
        (o/(name+'_capture.json')).write_text(json.dumps(cap))
    except Exception as e:print('capture error',e)
    return name,{'bounds':bb,'credit':credit}
jobs=[(f'tile_{i}_{j}',(b[0]+i*500,b[1]+j*500,b[0]+(i+1)*500,b[1]+(j+1)*500)) for i in range(2) for j in range(2)]
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    status['tiles']=dict(pool.map(tile,jobs))
for name,service in [('dgm','ALSGelaendeinformation_1m_UTM33N'),('dom','ALSHoeheninformation_1m_UTM33N')]:
    a,meta=coverage(service,b,1000);save_tif(o/(name+'.tif'),a,b);status[name]=meta
(o/'status.json').write_text(json.dumps(status,indent=2));print(json.dumps(status))
