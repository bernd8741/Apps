"""Download public cadastral vector tiles for a neighbourhood; all address points and parcels are public geodata."""
import argparse, math,json,datetime
from pathlib import Path
import requests,mapbox_vector_tile
from shapely.geometry import shape,mapping,box
from shapely.ops import transform,unary_union
from pyproj import Transformer
def main():
    p=argparse.ArgumentParser();p.add_argument('--lat',type=float,required=True);p.add_argument('--lon',type=float,required=True);p.add_argument('--out',default='output');a=p.parse_args()
    o=Path(a.out);o.mkdir(exist_ok=True,parents=True)
    tf=Transformer.from_crs(4326,3857,always_xy=True);back=Transformer.from_crs(3857,4326,always_xy=True)
    utm=Transformer.from_crs(3857,32633,always_xy=True);mx,my=tf.transform(a.lon,a.lat)
    z=16;half=20037508.342789244;side=2*half/2**z
    rad=400
    x0=int((mx-rad+half)//side);x1=int((mx+rad+half)//side)
    y0=int((half-my-rad)//side);y1=int((half-my+rad)//side)
    data={'parcels':{},'addresses':[]}
    for typ in ['kataster','symbole']:
        for tx in range(x0,x1+1):
            for ty in range(y0,y1+1):
                url=f'https://kataster.bev.gv.at/tiles/{typ}/{z}/{tx}/{ty}.pbf'
                r=requests.get(url,timeout=25);r.raise_for_status()
                layers=mapbox_vector_tile.decode(r.content,default_options={'y_coord_down':True})
                for ln,layer in layers.items():
                    ext=layer['extent']
                    def conv(x,y,z=None):return (-half+tx*side+x/ext*side,half-ty*side-y/ext*side)
                    for f in layer['features']:
                        pr=f['properties'];tag=pr.get('layer',ln)
                        geom=transform(utm.transform,transform(conv,shape(f['geometry'])))
                        if tag=='gst' or ('gnr'in pr and geom.geom_type in ('Polygon','MultiPolygon')):
                            key=(str(pr.get('kg','')),str(pr.get('gnr','')))
                            if key[1]:data['parcels'].setdefault(key,[]).append((geom,pr))
                        elif tag=='hnr' or ('strasse'in pr and 'hnr'in pr and geom.geom_type=='Point'):
                            data['addresses'].append({'type':'Feature','geometry':mapping(geom),'properties':pr})
    features=[]
    for key,parts in data['parcels'].items():
        g=unary_union([geom.buffer(0) for geom,_ in parts])
        if g.is_empty:continue
        features.append({'type':'Feature','geometry':mapping(g),'properties':{'kg':key[0],'gnr':key[1],'area_m2':g.area,'rstatus':parts[0][1].get('rstatus')}})
    for k,fs in [('parcels',features),('addresses',data['addresses'])]:
        (o/(k+'.geojson')).write_text(json.dumps({'type':'FeatureCollection','crs':{'type':'name','properties':{'name':'EPSG:32633'}},'features':fs},ensure_ascii=False))
        print(k,len(fs))
    print('BEV data downloaded; no property selection published.')
    # Query source acquisition metadata for the whole neighbourhood.
    x,y=utm.transform(mx,my)
    u='https://gis.stmk.gv.at/image/rest/services/OGD_DOP/Orthofotos_akt/ImageServer/query'
    q={'f':'json','where':'1=1','geometry':f'{x-100},{y-100},{x+100},{y+100}','geometryType':'esriGeometryEnvelope','inSR':32633,'spatialRel':'esriSpatialRelIntersects','outFields':'Name,Jahr,Datum','returnGeometry':'false'}
    try:
        r=requests.get(u,params=q,timeout=25);r.raise_for_status();meta=r.json()
        (o/'ortho_capture.json').write_text(json.dumps(meta,ensure_ascii=False));print('capture metadata',str(meta)[:1800])
    except Exception as e:print('capture metadata unavailable',repr(e))
if __name__=='__main__':main()
