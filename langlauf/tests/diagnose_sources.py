from pathlib import Path
import sys,re
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from refresh_reports import request,allowed,text_of
sources={
"ramsau_report":"https://sdds4.intermaps.com/ramsau/snowreport_ramsau.aspx?lang=de",
"ramsau":"https://www.schladming-dachstein.at/de/aktivitaeten/langlaufen/geoeffnete-loipen",
"joglland":"https://www.orthofer.at/at/natur-bewegen/langlaufen/schneebericht",
"thal":"https://www.graz.at/cms/beitrag/10362515/8106444/Langlaufen_auf_der_Loipe_Thal.html",
"seefeld":"https://www.seefeld.com/de/loipenbericht.html",
"niederthai":"https://www.tirol.at/aktivitaeten/sport/langlaufen/loipen/sonnenplateauloipe-umhausen-niederthai",
"salzkammergut":"https://www.salzkammergut.at/erleben/winter/langlaufen/loipenberichte-salzkammergut.html",
"hohentauern":"https://hohentauern.at/",
"trofaiach":"https://www.trofaiach.gv.at/sites/langlaufen",
"hebalm":"https://sport.erlebnis-hebalm.at/langlaufen"}
markers={
"ramsau_report":["Ramsauer Gletscherloipe","Letzte Aktualisierung","Legende","Nachtloipe"],
"ramsau":["Nachtloipe","Dachstein Gletscher - Ramsauer Loipe"],
"joglland":["Dieser zeigt die einzelnen Loipen","<iframe","bergfex","<table"],
"thal":["Derzeit kein Langlaufbetrieb"],
"seefeld":["Loipen geöffnet","Loipenstatus","A1 Seekirchl","geöffnete Loipen"],
"niederthai":["Heute geöffnet","Sonnenplateau","Stil:"],
"salzkammergut":["Bad Mitterndorf","Tauplitz"],
"hohentauern":["Langlauf","Loipen"],
"trofaiach":["Krumpenloipe"],
"hebalm":["LOIPENBERICHT"]}
for key,url in sources.items():
 try:
  if not allowed(url):print("BLOCK",key);continue
  h=request(url);t=text_of(h);print("SOURCE",key,len(h))
  for marker in markers[key]:
   for m in list(re.finditer(re.escape(marker),h,re.I))[-2:]:
    print("HTML",key,marker,repr(h[max(0,m.start()-450):m.end()+1800]))
   for m in list(re.finditer(re.escape(marker),t,re.I))[-1:]:
    print("TEXT",key,marker,repr(t[max(0,m.start()-100):m.end()+500]))
 except Exception as e:print("FAIL",key,type(e).__name__,str(e))

extra={
 "joglland_widget":("https://content.bergfex.at/loipen/189/?lang=de",["Loipen Skating","Loipen klassisch","Loipenbericht","Sport Loipe","gespurt"]),
 "krumpen":("https://www.krumpenloipe.at/",["Loipenbetrieb","Loipenstatus","geöffnet","geschlossen"]),
 "wiso":("https://www.wisosport.at/",["Loipenbetrieb","Langlauf","Loipe"]),
 "dachstein":("https://www.derdachstein.at/de/dein-besuch/gletscherbericht/dachstein-gletscher_resort_6321",["Ramsauer Loipe","Hallstätter Loipe","Loipen","Schneehöhe"]),
 "seefeld_detail":("https://www.seefeld.com/de/loipenbericht.html",["SnowFactory Loipe","von 11 geöffnet","geöffnet","snowfactory-loipe-seefeld"]),
}
for key,(url,ms) in extra.items():
 try:
  if not allowed(url):print("BLOCK",key);continue
  h=request(url);t=text_of(h);print("EXTRA",key,len(h))
  if key=="joglland_widget": print("WIDGET_SHAPE",repr(h[:2600]))
  for marker in ms:
   matches=list(re.finditer(re.escape(marker),h,re.I))
   for m in matches[:2]:print("EXTRA_HTML",key,marker,repr(h[max(0,m.start()-350):m.end()+1200]))
   m=re.search(re.escape(marker),t,re.I)
   if m:print("EXTRA_TEXT",key,marker,repr(t[max(0,m.start()-80):m.end()+500]))
 except Exception as e:print("EXTRA_FAIL",key,type(e).__name__,str(e))
