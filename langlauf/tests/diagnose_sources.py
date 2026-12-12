from pathlib import Path
import sys,re
from urllib.request import urlopen,Request
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from refresh_reports import request,allowed,text_of
sources={
"hohentauern_gastfreund":"https://portal.gastfreund.net/schilanglauf-hohentauern",
"hohentauern_tour":"https://www.steiermark.com/de/Murtal/Aktivitaeten/Tourenportal/Schilanglauf-Hohentauern_tour_324985",
"joglland_tour":"https://www.steiermark.com/de/Oststeiermark/Urlaub-planen/Tourenportal/Joglland-Loipe-Sankt-Jakob-im-Walde-Wanderloipe-St.Jakob-im-Walde_tour_854173",
"hebalm_runde":"https://www.steiermark.com/de/Region-Graz/Urlaub-planen/Touren/Hebalm-Runde_tour_1430692",
"hebalm_see":"https://www.steiermark.com/de/Region-Graz/Urlaub-planen/Touren/Seerunde-und-Grenzloipe_tour_56779812",
"mitterndorf_kulm":"https://www.steiermark.com/de/Ausseerland-Salzkammergut/Urlaub-planen/Touren/Kunstschneeloipe-am-Kulm_tour_8310736",
"mitterndorf_v1":"https://www.steiermark.com/de/Ausseerland-Salzkammergut/Urlaub-planen/Touren/Verbindungsloipe-V1_tour_58157944",
"ausseerland_redirect":"https://ausseerland.salzkammergut.at/winter/langlaufen/loipen-bericht.html",
}
for key,url in sources.items():
 try:
  if key=="ausseerland_redirect":
   with urlopen(Request(url,headers={"User-Agent":"Loipenradar public hobby report source check"}),timeout=15) as response:
    print("REDIRECT",response.geturl(),response.status)
   continue
  if not allowed(url):print("BLOCK",key);continue
  h=request(url);t=text_of(h);print("SOURCE",key,len(h))
  if "gastfreund" in key:print("TEXT",key,repr(t[:3000]));continue
  for m in list(re.finditer(r"Zurück zur Übersicht",t,re.I))[:2]:print("STATUS",key,repr(t[m.start():m.end()+300]))
  for m in list(re.finditer(r"Zurück zur Übersicht",h,re.I))[:2]:print("HTML",key,repr(h[m.start():m.end()+4000]))
 except Exception as e:print("FAIL",key,type(e).__name__,str(e))
