from pathlib import Path
import sys,re
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from refresh_reports import request,allowed,text_of
from html.parser import HTMLParser
class Links(HTMLParser):
 def __init__(self):super().__init__();self.a=None;self.links=[]
 def handle_starttag(self,t,attrs):
  if t=="a":self.a=[dict(attrs).get("href",""),""]
 def handle_data(self,d):
  if self.a:self.a[1]+=d
 def handle_endtag(self,t):
  if t=="a" and self.a:self.links.append(self.a);self.a=None
sources={
"krumpen":"https://www.krumpenloipe.at/",
"wiso":"https://www.wisosport.at/langlaufen_loipenbericht.php",
"seefeld":"https://www.seefeld.com/de/loipenbericht.html",
"niederthai1":"https://www.tirol.at/aktivitaeten/sport/langlaufen/loipen?listpos=1&regions%5B0%5D%5B0%5D=14",
"niederthai2":"https://www.tirol.at/aktivitaeten/sport/langlaufen/loipen?listpos=2&regions%5B0%5D%5B0%5D=14",
"niederthai3":"https://www.tirol.at/aktivitaeten/sport/langlaufen/loipen?listpos=3&regions%5B0%5D%5B0%5D=14",
}
for key,url in sources.items():
 try:
  if not allowed(url):print("BLOCK",key);continue
  h=request(url);t=text_of(h);print("SOURCE",key,len(h))
  if key in ("krumpen","wiso"):
   p=Links();p.feed(h);print("LINKS",key,p.links[:80])
  elif key=="seefeld":
   for marker in ("A1 - Seekirchl Loipe","B1 - Mösern","C1 - WM-Loipe 2019"):
    for m in list(re.finditer(re.escape(marker),h,re.I))[:1]:print("ROW",key,marker,repr(h[max(0,m.start()-2500):m.end()+3500]))
  else:
   for m in list(re.finditer(r"Öffnungszeiten:\s*(?:Geöffnet|gesperrt|Geschlossen)",t,re.I)):
    context=t[max(0,m.start()-160):m.end()+250]
    if re.search(r"Niederthai|Horlachtal|Tauferberg",context,re.I):print("TEXT",key,repr(context))
 except Exception as e:print("FAIL",key,type(e).__name__,str(e))
