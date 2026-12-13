"""Download open Austrian GIS data, calculate potential direct sun and export A4.
Input is a public sample coordinate, not a verified parcel. No artificial aerial images."""
import argparse, io, json, math, datetime, concurrent.futures, xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np
import requests
from PIL import Image
import rasterio
from rasterio.io import MemoryFile
from rasterio.transform import from_bounds
from rasterio.warp import reproject, Resampling, transform_bounds
from pyproj import Transformer, Proj
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

BASE='https://gis.stmk.gv.at/arcgis/services/OGD/'
ORTHO='https://gis.stmk.gv.at/image/rest/services/OGD_DOP/Orthofotos_akt/ImageServer/exportImage'
CRS='EPSG:32633'
def get(url,params=None):
    r=requests.get(url,params=params,timeout=45,headers={'User-Agent':'OpenGIS-Report/1.0'})
    r.raise_for_status()
    return r.content
def grid(bounds,n): return from_bounds(*bounds,n,n)
def save_tif(path,arr,bounds,crs=CRS):
    arr=np.asarray(arr)
    if arr.ndim==2:arr=arr[None]
    with rasterio.open(path,'w',driver='GTiff',width=arr.shape[2],height=arr.shape[1],count=arr.shape[0],dtype=arr.dtype,crs=crs,transform=from_bounds(*bounds,arr.shape[2],arr.shape[1]),compress='deflate') as d:d.write(arr)
def ortho(bounds,n):
    # Provider REST image export with explicitly requested grid; fallback open WMTS tiles.
    try:
        data=get(ORTHO,dict(bbox=','.join(map(str,bounds)),bboxSR=32633,imageSR=32633,size=f'{n},{n}',format='png',f='image',adjustAspectRatio='false'))
        im=Image.open(io.BytesIO(data)).convert('RGB')
        a=np.array(im)
        if im.size!=(n,n) or a.std()<3:raise ValueError('invalid or blank export')
        return a,'© Land Steiermark / GIS-Steiermark, Orthofotos aktuell'
    except Exception as e: print('REST ortho fallback:',repr(e))
    b=transform_bounds(CRS,'EPSG:3857',*bounds,densify_pts=21)
    half=20037508.342789244; z=19; side=2*half/2**z
    x0=int((b[0]+half)//side);x1=int((b[2]+half)//side)
    y0=int((half-b[3])//side);y1=int((half-b[1])//side)
    canvas=Image.new('RGB',((x1-x0+1)*256,(y1-y0+1)*256))
    def tile(p):
        x,y=p
        for host in ('mapsneu.wien.gv.at','maps.wien.gv.at'):
            try:
                raw=get(f'https://{host}/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg')
                im=Image.open(io.BytesIO(raw)).convert('RGB')
                if im.size!=(256,256):raise ValueError('tile size')
                return x,y,im
            except Exception as e: last=e
        raise RuntimeError(f'tile {x},{y}: {last}')
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for x,y,im in pool.map(tile,[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]):
            canvas.paste(im,((x-x0)*256,(y-y0)*256))
    mb=(-half+x0*side,half-(y1+1)*side,-half+(x1+1)*side,half-y0*side)
    a=np.asarray(canvas).transpose(2,0,1);out=np.zeros((3,n,n),np.uint8)
    reproject(a,out,src_transform=from_bounds(*mb,a.shape[2],a.shape[1]),src_crs='EPSG:3857',dst_transform=grid(bounds,n),dst_crs=CRS,resampling=Resampling.bilinear)
    if out.std()<3: raise ValueError('blank tiles')
    return out.transpose(1,2,0),'© basemap.at, Orthofoto (CC BY 4.0)'
def coverage(service,bounds,n):
    url=BASE+service+'/MapServer/WCSServer'
    root=ET.fromstring(get(url,dict(service='WCS',request='GetCapabilities',version='1.0.0')))
    local=lambda x:x.tag.split('}')[-1]
    ids=[]
    for node in root.iter():
        if local(node)=='CoverageOfferingBrief':
            fields={local(c):c.text for c in node}
            if fields.get('name'):ids.append((fields['name'],fields.get('label','') or ''))
    print(service,'available coverages',ids)
    ids.sort(key=lambda t:0 if any(k in t[1].lower() for k in ('gesamt','mosaik','steiermark')) else 1)
    if not ids: raise ValueError('no WCS coverage identifiers')
    errors=[]
    for cid,label in ids[:8]:
        for fmt in ('GeoTIFF','image/tiff'):
            try:
                raw=get(url,dict(service='WCS',version='1.0.0',request='GetCoverage',coverage=cid,format=fmt,bbox=','.join(map(str,bounds)),width=n,height=n,crs=CRS,response_crs=CRS))
                with MemoryFile(raw) as mem,mem.open() as src:
                    if not src.crs:raise ValueError('missing CRS')
                    dest=np.full((n,n),np.nan,np.float32)
                    reproject(src.read(1,masked=True).astype('float32').filled(np.nan),dest,src_transform=src.transform,src_crs=src.crs,src_nodata=np.nan,dst_transform=grid(bounds,n),dst_crs=CRS,dst_nodata=np.nan,resampling=Resampling.bilinear)
                if np.isfinite(dest).mean()<.99 or np.nanmedian(dest)<100 or np.nanmedian(dest)>3000:raise ValueError('invalid/incomplete elevations')
                return dest,dict(service=service,coverage=cid,label=label,min=float(np.nanmin(dest)),max=float(np.nanmax(dest)))
            except Exception as e: errors.append(str(e)[:160])
    raise RuntimeError(f'{service}: '+repr(errors))
def sun(lat,lon,day,minutes):
    # NOAA solar position, UTC, geometric horizon.
    g=2*math.pi/365*(day.timetuple().tm_yday-1+(minutes/60-12)/24)
    eq=229.18*(.000075+.001868*math.cos(g)-.032077*math.sin(g)-.014615*math.cos(2*g)-.040849*math.sin(2*g))
    dec=.006918-.399912*math.cos(g)+.070257*math.sin(g)-.006758*math.cos(2*g)+.000907*math.sin(2*g)-.002697*math.cos(3*g)+.00148*math.sin(3*g)
    ha=math.radians((minutes+eq+4*lon)/4-180); phi=math.radians(lat)
    el=math.asin(math.sin(phi)*math.sin(dec)+math.cos(phi)*math.cos(dec)*math.cos(ha))
    az=(math.atan2(math.sin(ha),math.cos(ha)*math.sin(phi)-math.tan(dec)*math.cos(phi))+math.pi)%(2*math.pi)
    return el,az
def sunshine(dgm,dom,lat,lon,day,view):
    n=dgm.shape[0]; start=(n-view)//2; stop=start+view
    rr,cc=np.indices((view,view));rr+=start;cc+=start
    ground=dgm[rr,cc]+1.2;hours=np.zeros((view,view),np.float32);maxh=0
    convergence=math.radians(Proj(CRS).get_factors(lon,lat).meridian_convergence)
    for minute in range(5,1440,10):
        el,az=sun(lat,lon,day,minute)
        if el<=math.radians(1):continue
        maxh+=1/6; az-=convergence
        blocked=dom[rr,cc]>ground
        for dist in range(1,start):
            dr=int(round(-dist*math.cos(az)));dc=int(round(dist*math.sin(az)))
            if dr==0 and dc==0:continue
            blocked |= dom[rr+dr,cc+dc] > ground+math.hypot(dr,dc)*math.tan(el)
        hours+=~blocked/6 if False else (~blocked).astype(np.float32)/6
    return hours,maxh
def main():
    p=argparse.ArgumentParser()
    p.add_argument('--lat',type=float,required=True);p.add_argument('--lon',type=float,required=True)
    p.add_argument('--out',default='output');p.add_argument('--view',type=int,default=120)
    p.add_argument('--radius',type=int,default=240)
    p.add_argument('--label',default='Öffentlicher GIS-Testausschnitt')
    a=p.parse_args();out=Path(a.out);out.mkdir(exist_ok=True,parents=True)
    x,y=Transformer.from_crs(4326,CRS,always_xy=True).transform(a.lon,a.lat)
    x,y=round(x),round(y);r=a.radius;n=2*r;view=a.view
    assert view%2==0 and 30<=view<2*r-20
    b=(x-r,y-r,x+r,y+r);vb=(x-view/2,y-view/2,x+view/2,y+view/2)
    s={'bounds':b,'view_bounds':vb,'crs':CRS,'label':a.label,'retrieved_utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'verified_parcel':False,'capture_date':'unverified','status':{}}
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        tasks={'orthophoto':pool.submit(ortho,vb,view*4),'dgm':pool.submit(coverage,'ALSGelaendeinformation_1m_UTM33N',b,n),'dom':pool.submit(coverage,'ALSHoeheninformation_1m_UTM33N',b,n)}
        vals={}
        for k,f in tasks.items():
            try:vals[k]=f.result();s['status'][k]={'ok':True,'metadata':vals[k][1]}
            except Exception as e:s['status'][k]={'ok':False,'error':str(e)}
    (out/'status.json').write_text(json.dumps(s,indent=2,ensure_ascii=False));print(json.dumps(s,ensure_ascii=False))
    if 'orthophoto' not in vals:raise RuntimeError('No real orthophoto; no substitute generated.')
    im,credit=vals['orthophoto'];Image.fromarray(im).save(out/'orthophoto.png');save_tif(out/'orthophoto.tif',im.transpose(2,0,1),vb)
    if not {'dgm','dom'}<=vals.keys():raise RuntimeError('Real orthophoto saved; no reliable heights, no solar map.')
    dgm,dom=vals['dgm'][0],vals['dom'][0]
    nd=dom-dgm
    if np.nanpercentile(nd,1)<-4 or np.nanpercentile(nd,99)>100:raise ValueError('Inconsistent surfaces')
    save_tif(out/'dgm.tif',dgm,b);save_tif(out/'dom.tif',dom,b);save_tif(out/'ndom.tif',np.maximum(nd,0),b)
    crops=[]; st=(n-view)//2
    for date,name in [(datetime.date(2026,6,21),'Sommer'),(datetime.date(2026,12,21),'Winter')]:
        h,maximum=sunshine(dgm,dom,a.lat,a.lon,date,view)
        save_tif(out/(name+'.tif'),h,vb)
        crops.append((name,h,maximum))
        print(name,'free horizon h',maximum,'range',float(h.min()),float(h.max()))
    fig=plt.figure(figsize=(8.27,11.69),facecolor='white')
    fig.text(.075,.95,'GEODATEN  /  BESTANDSANALYSE',fontsize=11,color='#315e50',weight='bold')
    fig.text(.075,.905,'Sonne & Schatten',fontsize=30,color='#20332c',weight='bold')
    fig.text(.075,.875,a.label,fontsize=13,color='#4a5b56')
    fig.text(.075,.835,'Automatisch erzeugte Luftbildüberlagerung',fontsize=13,weight='bold')
    for i,(name,h,maxh) in enumerate(crops):
        ax=fig.add_axes([.075+i*.435,.51,.405,.29]);ax.imshow(im,extent=[0,view,0,view])
        cm=ax.imshow(h/maxh,extent=[0,view,0,view],cmap='RdYlBu_r',vmin=0,vmax=1,alpha=.52,interpolation='nearest')
        ax.set_title(f'{name}  |  max. {maxh:.1f} h',loc='left',fontsize=14,weight='bold')
        ax.set_xticks([]);ax.set_yticks([])
        ax.text(.95,.94,'N ↑',transform=ax.transAxes,ha='right',va='top',color='white',weight='bold',bbox=dict(facecolor='#243a32',alpha=.8,pad=3))
        ax.plot([4,14],[4,4],color='white',linewidth=3);ax.text(9,7,'10 m',ha='center',color='white',fontsize=8,weight='bold')
    cax=fig.add_axes([.18,.475,.64,.018]);cb=fig.colorbar(cm,cax=cax,orientation='horizontal',ticks=[0,.25,.5,.75,1]);cb.ax.set_xticklabels(['0%','25%','50%','75%','100%'])
    fig.text(.075,.415,'Höhen aus Laserscandaten',fontsize=15,weight='bold',color='#20332c')
    ax=fig.add_axes([.075,.20,.27,.19]);ax.imshow(im,extent=[0,view,0,view]);hcrop=np.maximum(nd[st:st+view,st:st+view],0)
    hh=ax.imshow(np.ma.masked_less(hcrop,2),extent=[0,view,0,view],cmap='viridis',vmin=2,vmax=max(15,float(np.percentile(hcrop,99))),alpha=.7)
    ax.set_xticks([]);ax.set_yticks([]);fig.colorbar(hh,ax=ax,fraction=.048,pad=.03,label='m über Gelände')
    fig.text(.39,.385,'DOM − DGM = Hindernishöhe',fontsize=12,weight='bold')
    fig.text(.39,.35,'Gebäude und Baumkronen im Höhenraster.\nKeine automatische sichere Klassifizierung.\nVegetation als undurchlässig modelliert.\nKeine Prüfung des Befliegungsdatums.',fontsize=11,va='top',linespacing=1.6)
    fig.text(.075,.145,'Qualität: Prüfkarte, keine freigegebene Grundstücksanalyse.',fontsize=12,weight='bold',color='#965b24')
    fig.text(.075,.117,'Direkte Sonne bei freiem Himmel, 10-min-Schritte, Boden +1,2 m.\nHorizont durch Rasterausdehnung begrenzt; keine Wolken, kein diffuses Licht.\nGrundstücksgrenzen, aktueller Baumbestand und Neubau noch abzugleichen.',fontsize=9.5,va='top',linespacing=1.4)
    fig.text(.075,.035,credit+'\nHöhendaten: © Land Steiermark / GIS-Steiermark | EPSG:32633',fontsize=8,color='#52645c')
    fig.savefig(out/'solar_report.pdf');fig.savefig(out/'solar_report.png',dpi=180);plt.close(fig)
    s['status']['report']={'ok':True,'type':'unverified neighbourhood preview','max_height':float(np.nanmax(nd))}
    (out/'status.json').write_text(json.dumps(s,indent=2,ensure_ascii=False));print('REPORT_OK',json.dumps(s['status']['report']))
if __name__=='__main__':main()
