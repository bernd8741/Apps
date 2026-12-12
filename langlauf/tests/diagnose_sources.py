from pathlib import Path
import sys,re
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from refresh_reports import request,allowed,text_of
sources={
"wiso_report":"https://www.wisosport.at/langlaufen_loipenbericht.php",
"krumpen":"https://www.krumpenloipe.at/",
"seefeld":"https://www.seefeld.com/de/loipenbericht.html",
"niederthai_list":"https://www.tirol.at/aktivitaeten/sport/langlaufen/loipen?regions%5B%5D%5B%5D=14",
"dachstein":"https://www.derdachstein.at/de/dein-besuch/gletscherbericht/dachstein-gletscher_resort_6321"
}
for key,url in sources.items():
 try:
  if not allowed(url):print("BLOCK",key);continue
  h=request(url);t=text_of(h)
  print("SOURCE",key,len(h))
  if key in ("wiso_report","krumpen"):print("TEXT",key,repr(t[:6500]));print("LINKS",key,re.findall(r'<(?:iframe|script)[^>]+src=["\x27]([^"\x27]+)',h,re.I)[:15])
  elif key=="seefeld":
   p=t.find("Schneebericht Region Seefeld");print("TEXT",key,repr(t[max(p,0):max(p,0)+10000]))
   print("MATCHES",key,re.findall(r'.{0,80}(?:\d+\s*von\s*\d+\s*geöffnet|SnowFactory|Nur Skatingspur geöffnet).{0,130}',t,re.I)[:20])
  elif key=="niederthai_list":
   for m in list(re.finditer(r"Niederthai|Horlachtal",t,re.I))[-15:]:print("TEXT",key,repr(t[max(0,m.start()-120):m.end()+220]))
  else:
   p=h.find("Ramsauer Gletscherloipe am Dachstein");print("HTML",key,repr(h[max(0,p-1400):p+4800]))
 except Exception as e:print("FAIL",key,type(e).__name__,str(e))
