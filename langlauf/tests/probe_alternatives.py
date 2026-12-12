"""One-off reachability/format check; does not store or republish third-party data."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from refresh_reports import request,allowed,text_of
from urllib.error import HTTPError
import re
PROBES=[
 ("SnowOnline Teichalm","https://www.snow-online.de/loipenbericht/langlauf/teichalm.html",r"Gespurte Loipen",r"Aktuelle Schneehöhe"),
 ("SnowOnline Bad Mitterndorf","https://www.snow-online.de/loipenbericht/langlauf/tauplitz-bad-mitterndorf.html",r"Gespurte Loipen",r"Aktuelle Schneehöhe"),
 ("Langlauf-Urlaub Österreich","https://www.langlauf-urlaub.com/loipenbericht-oesterreich",r"Klassisch\s*:",r"Skating\s*:"),
 ("Langlauf-Urlaub Seefeld","https://www.langlauf-urlaub.com/langlaufen/region-detail/loipenbericht/region-seefeld-tirols-hochplateau",r"km gespurt",r"\d+\s*/\s*\d+\s+geöffnet"),
 ("SnowOnline widget configuration","https://www.snow-online.de/widget-configure/",r"Widget",r"HTML.Code"),
 ("Feratel Open Data","https://open-data.feratel.at/",r"Registrierung",r"API"),
 ("BR regional report","https://www.br.de/wetter/action/reisewetter/snowreport.do?country=2&r=showDetail&region=37&skiarea=3021",r"gespurte Loipen Skating",r"Schneebericht vom"),
]
for name,url,*markers in PROBES:
    try:
        if not allowed(url):
            print(name+": robots disallows; not fetched")
            continue
        t=text_of(request(url))
        if re.search(r"verify you are human|just a moment|access denied",t,re.I):
            print(name+": access challenge; no retry")
            continue
        print(name+": HTTP OK; expected field labels "+str(sum(bool(re.search(p,t,re.I)) for p in markers))+"/"+str(len(markers)))
    except HTTPError as e:
        print(name+": HTTP "+str(e.code)+"; no retry")
    except Exception as e:
        print(name+": "+type(e).__name__+"; no retry")
print("Probe complete. No third-party report values stored.")
