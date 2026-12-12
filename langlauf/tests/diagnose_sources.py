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
"ausseerland":"https://www.steiermark.com/de/Ausseerland-Salzkammergut/Region/Winterfrische/Langlaufen",
"joglland_verband":"https://langlaufen.at/regionen/st-jakob-im-walde/",
"xc_ski":"https://www.xc-ski.de/loipen/loipenbericht/loipenbericht-weiterer-anstieg-der-loipenkilometer-im-alpenraum/",
"xc_ski_index":"https://www.xc-ski.de/loipen/loipenbericht/",
"loipe_partners":"https://loipe.it/partners"
}
for key,url in sources.items():
 try:
  if not allowed(url):print("BLOCK",key);continue
  h=request(url);t=text_of(h);print("SOURCE",key,len(h))
  for m in list(re.finditer(r"Loipenbericht|Loipenstatus|Jogllandloipe|Hohentauern|Bad Mitterndorf|data feed|API|Datenfeed",t,re.I))[:12]:print("CONTEXT",key,repr(t[max(0,m.start()-120):m.end()+350]))
  p=Links();p.feed(h);print("LINKS",key,[(url,tx.strip()) for url,tx in p.links if re.search(r"loipenbericht|loipenstatus|loipen-bericht|schneebericht|loipen.?information|API|feed",url+" "+tx,re.I)][:45])
  print("EMBEDS",key,re.findall(r'<(?:iframe|script)[^>]+src=["\x27]([^"\x27]+)',h,re.I)[:25])
 except Exception as e:print("FAIL",key,type(e).__name__,str(e))
