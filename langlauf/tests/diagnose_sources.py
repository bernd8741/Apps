from pathlib import Path
import sys,re
from urllib.request import urlopen,Request
from urllib.parse import urlsplit
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from refresh_reports import request,allowed,text_of
sources={
"hohentauern_redirect":"https://www.schilanglauf-hohentauern.at/",
"hohentauern_club":"https://hohentauern.at/vereine/",
"hohentauern_ski":"https://www.ski-hohentauern.at/",
"hohentauern_tour":"https://www.steiermark.com/de/Murtal/Aktivitaeten/Tourenportal/Schilanglauf-Hohentauern_tour_324985",
"ausseerland_report":"https://ausseerland.salzkammergut.at/winter/langlaufen/loipen-bericht.html",
"joglland_news":"https://www.orthofer.at/at/natur-bewegen/langlaufen",
"joglland_regional":"https://www.joglland.at/aktivitaeten/langlaufen/joglland-loipe/",
"almenland":"https://www.almenland.at/bewegen-erleben/wintersport/langlaufen/",
"loipe":"https://loipe.it/de",
"loipe_partner":"https://loipe.it/partners",
}
for key,url in sources.items():
 try:
  if key=="hohentauern_redirect":
   with urlopen(Request(url,headers={"User-Agent":"Loipenradar public hobby report source check"}),timeout=15) as response:
    print("REDIRECT",response.geturl(),response.status)
   continue
  if not allowed(url):print("BLOCK",key);continue
  h=request(url);t=text_of(h);print("SOURCE",key,len(h))
  for m in list(re.finditer(r"Loipenbericht|Loipenstatus|Loipe[n]?\s*:\s*(?:offen|geschlossen|geöffnet)|\d+(?:[,.]\d+)?\s*km\s+(?:gespurt|geöffnet)|Schilanglauf Hohentauern|API|Datenfeed|Loipenbetrieb|Saisonstart",t,re.I))[:12]:
   print("CONTEXT",key,repr(t[max(0,m.start()-120):m.end()+350]))
  if key in ("hohentauern_club","ausseerland_report"):
   print("LINKS",key,[x for x in re.findall(r'href=["\x27]([^"\x27]+)',h,re.I) if re.search(r"loipe|schilanglauf|langlauf",x,re.I)][:40])
   print("EMBEDS",key,re.findall(r'<(?:iframe|script)[^>]+src=["\x27]([^"\x27]+)',h,re.I)[:35])
 except Exception as e:print("FAIL",key,type(e).__name__,str(e))
