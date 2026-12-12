from urllib.request import urlopen,Request
from urllib.parse import urlsplit
from html.parser import HTMLParser
import re,sys,time
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from refresh_reports import request,allowed,text_of
pages="https://bernd8741.github.io/Apps/langlauf/"
for url in (pages+"?diagnostic="+str(int(time.time())),pages+"data/snowonline-widgets.json"):
 try:
  with urlopen(Request(url,headers={"Cache-Control":"no-cache","User-Agent":"Loipenradar deployment test"}),timeout=15) as r:
   b=r.read(1000000).decode(errors="replace")
   print("PAGES",r.status,r.geturl(),re.findall(r"v1\.\d+[^<]{0,40}",b)[:3],"widgets:",'snowonline-widgets' in b or '"widgets"' in b)
 except Exception as e:print("PAGES",type(e).__name__,str(e))
for key,url,patterns in [
 ("joglland","https://www.orthofer.at/at/natur-bewegen/langlaufen/schneebericht",[r"Sport.Loipe",r"Schneebericht der Loipen"]),
 ("niederthai","https://www.oetztal.com/de/live-infos/loipenstatus",[r"Horlachtalloipe",r"Region Umhausen\s*[-–]\s*Niederthai"]),
 ("niederthai_summary","https://www.oetztal.com/de/live-infos/status?card=crosscountryski",[r"Langlaufloipen geöffnet"]),
 ("badmitterndorf","https://www.ausseerland.at/loipenbericht",[r"Loipenbericht",r"Tauplitzalm"]),
 ("ramsau","https://www.schladming-dachstein.at/de/aktivitaeten/langlaufen/geoeffnete-loipen",[r"Ramsau am Dachstein\s+\d+\s*/",r"Skating"]),
 ]:
 try:
  if not allowed(url):print(key,"not allowed");continue
  html=request(url);t=text_of(html)
  print("SOURCE",key,"length",len(html))
  for pat in patterns:
   for m in list(re.finditer(pat,t,re.I))[-3:]:print("CONTEXT",key,repr(t[max(0,m.start()-120):m.end()+350]))
  print("IFRAMES",key,re.findall(r'<iframe[^>]+src=["\x27]([^"\x27]+)',html,re.I)[:8])
 except Exception as e:print("SOURCE",key,type(e).__name__,str(e)[:200])

url="https://sdds4.intermaps.com/skigebietsmanager_template/Default.aspx?lang=de&region_id=1011"
try:
 if allowed(url):
  h=request(url)
  for marker in ("Langlaufloipen","Freibergloipe","Legende","Letzte Aktualisierung"):
   m=re.search(marker,h,re.I)
   if m:print("TAUPLITZ_HTML",marker,repr(h[max(0,m.start()-350):m.end()+3500]))
 else:print("TAUPLITZ robots disallows")
except Exception as e:print("TAUPLITZ",type(e).__name__,str(e))
