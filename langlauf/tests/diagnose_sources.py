from pathlib import Path
import sys,re,json
from urllib.request import urlopen,Request
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from refresh_reports import request,allowed,text_of
from html.parser import HTMLParser
url="https://www.steiermark.com/de/Ausseerland-Salzkammergut/Region/Winterfrische/Langlaufen/Loipenbericht-Ausseerland"
try:
 if allowed(url):
  h=request(url);t=text_of(h);p=t.find("Loipenübersicht & Loipenstatus",t.find("Loipenübersicht & Loipenstatus")+1);p=t.find("Ergebnisse",max(0,p));print("REPORT",repr(t[max(0,p-300):p+12000]))
  for marker in ["Sturzhahn Loipe","Lärchwald Loipe","Ödensee Loipe","pagination","page=2"]:
   for m in list(re.finditer(re.escape(marker),h,re.I))[:2]:print("MARKUP",marker,repr(h[max(0,m.start()-1200):m.end()+2200]))
 else:print("BLOCK report")
except Exception as e:print("FAIL report",type(e).__name__,str(e))
for key,u in [
 ("raw","https://raw.githubusercontent.com/bernd8741/Apps/main/langlauf/data/reports.json"),
 ("pages","https://bernd8741.github.io/Apps/langlauf/data/reports.json"),
 ("api","https://api.github.com/repos/bernd8741/Apps/contents/langlauf/data/reports.json")]:
 try:
  with urlopen(Request(u,headers={"User-Agent":"Loipenradar feed check","Accept":"application/vnd.github.raw+json" if key=="api" else "application/json","Cache-Control":"no-cache"}),timeout=15) as response:
   j=json.load(response)
   print("FEED",key,response.status,j.get("updated_at"),[(x["id"],[s.get("fields") for s in x["sources"] if s.get("fields")]) for x in j.get("areas",[]) if x["id"]=="hohentauern"])
 except Exception as e:print("FEED_FAIL",key,type(e).__name__,str(e))
