"""Noncommercial Bergfex adapter for Loipenradar. Public report pages only."""
import datetime as dt
import re
from html.parser import HTMLParser
from zoneinfo import ZoneInfo
from urllib.parse import urlsplit
from urllib.error import HTTPError
import time

BASE="https://www.bergfex.at"
# Server returned HTTP 403 in the first live run. Resume only after provider enables access.
ACCESS_PAUSED=True
SLUGS={
 "teichalm":("steiermark","teichalm"),"joglland":("steiermark","stjakobimwalde"),
 "hebalm":("steiermark","hebalm"),"ramsau":("steiermark","ramsau"),
 "tragoess":("steiermark","tragoess"),"thal":("steiermark","graz-thal"),
 "trofaiach":("steiermark","praebichl"),"eisenerz":("steiermark","eisenerz"),
 "seefeld":("tirol","olympiaregion-seefeld"),"niederthai":("tirol","niederthai-oetztal"),
 "hohentauern":("steiermark","hohentauern"),"badmitterndorf":("steiermark","bad-mitterndorf"),
}
class ReportHTML(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts=[];self.skip=0;self.rows=[];self.row=None;self.cell=None;self.heading=""
    def handle_starttag(self,tag,attrs):
        if tag in ("script","style","noscript","template","nav","footer"): self.skip+=1
        if self.skip: return
        if tag=="tr": self.row=[]
        if tag in ("td","th") and self.row is not None: self.cell=[]
        if tag in ("div","p","dt","dd","li","tr","td","th","section","h1","h2","h3","br"): self.parts.append("\n")
    def handle_endtag(self,tag):
        if tag in ("script","style","noscript","template","nav","footer"): self.skip=max(0,self.skip-1);return
        if self.skip: return
        if tag in ("td","th") and self.cell is not None:
            self.row.append(" ".join(self.cell));self.cell=None
        if tag=="tr" and self.row is not None: self.rows.append(self.row);self.row=None
        if tag in ("div","p","dt","dd","li","tr","td","th","section","h1","h2","h3"): self.parts.append("\n")
    def handle_data(self,d):
        if self.skip:return
        self.parts.append(d)
        if self.cell is not None:self.cell.append(d)

def number(s):return float(s.replace(",","."))
N=r"(\d{1,3}(?:[.,]\d+)?)"
def report_date(line,now):
    base=dt.datetime.fromisoformat(now).astimezone(ZoneInfo("Europe/Vienna"))
    day=base.date();m=re.search(r"(\d{1,2})\.\s*(\d{1,2})\.(?:\s*(20\d{2}))?",line)
    try:
        if re.search(r"\bHeute\b",line,re.I): d=day
        elif re.search(r"\bGestern\b",line,re.I): d=day-dt.timedelta(days=1)
        elif m:
            d=dt.date(int(m[3] or day.year),int(m[2]),int(m[1]))
            if not m[3] and d>day:d=d.replace(year=d.year-1)
        else:return None
        clock=re.search(r"(\d{1,2}):(\d{2})",line)
        stamp=dt.datetime.combine(d,dt.time(int(clock[1]),int(clock[2])) if clock else dt.time(),tzinfo=base.tzinfo)
        return stamp.isoformat() if stamp<=base else None
    except ValueError:return None

def parse_bf(html,now):
    p=ReportHTML();p.feed(html)
    lines=[re.sub(r"\s+"," ",x).strip() for x in "".join(p.parts).splitlines()];t="\n".join(x for x in lines if x)
    if re.search(r"just a moment|verify you are human|access denied|captcha challenge",t,re.I):raise ValueError("access challenge")
    f={}; stamp=None
    dates=r"(?:Heute|Gestern|[A-Za-zÄÖÜäöü]{2},|\d{1,2}\.)[^\n]{0,80}"
    d=re.search(r"(?:^|\n)Loipenbericht[ \t]*[:\-]?[ \t\n]+("+dates+r")",t,re.I)
    header=re.search(r"(?:^|\n)Loipen[ \t\n]+("+dates+r")\n([\s\S]{0,600}?)(?=\nLoipenbericht\b)",t,re.I)
    if d:stamp=report_date(d[1],now)
    elif header:stamp=report_date(header[1],now)
    for k,w in (("skating","Skating"),("classic","Klassisch")):
        m=re.search(r"(?:^|\n)Loipen\s+"+w+r"\s*[:\-]?\s*"+N+r"\s*km\s*gespurt([^\n]*)",t,re.I)
        if m and not re.search("keine Meldung",m[2],re.I) and number(m[1])<=500:
            f[k+"_km"]=number(m[1])
            q=re.search(r"\(([^)]{1,40})\)",m[2])
            if q:f[k+"_condition"]=q[1]
        elif header:
            m=re.search(r"(?:^|\n)"+N+r"\s*km\s*\n\s*"+w+r"\s*(?=\n|$)",header[2],re.I)
            if m and number(m[1])<=500:f[k+"_km"]=number(m[1])
    st=re.search(r"(?:^|\n)(?:Derzeitiger\s+)?Betrieb\s*[:\-]?\s*(geschlossen|täglich|teilweise geöffnet|geöffnet|offen|keine Meldung)\b",t,re.I)
    if st and st[1].lower()!="keine meldung":
        f["status"]={"geschlossen":"closed","teilweise geöffnet":"partial"}.get(st[1].lower(),"open")
    # Snow only from an explicitly labeled depth, never predicted new snow.
    snow=re.search(r"(?:^|\n)Schneehöhe\s*:?\s*"+N+r"\s*cm\b",t,re.I)
    if snow and number(snow[1])<=500:f["snow_cm"]=number(snow[1])
    total=opened=0;in_table=False
    for row in p.rows:
        s=" ".join(row)
        if re.search(r"\bLoipe\b",s,re.I) and re.search(r"\bZustand\b",s,re.I) and re.search(r"\bkm\b",s,re.I):in_table=True;continue
        if not in_table or len(row)<3 or not re.search(r"Klassisch|Skating",s,re.I):continue
        total+=1
        if any(number(x)>0 for x in re.findall(N+r"\s+von\s+\d+(?:[.,]\d+)?\s*km",s,re.I)):opened+=1
    if total:
        f["total_count"]=total
        if opened or f.get("status")=="closed":f.update(open_count=opened,count_kind="explicit_rows")
    # A closed report establishes zero availability, but an absent report does not.
    if f.get("status")=="closed" and not any(f.get(k,0)>0 for k in ("skating_km","classic_km")):
        f.setdefault("skating_km",0);f.setdefault("classic_km",0)
    return f,stamp

def collect_bf(now,request,allowed,previous):
    results={}; halted=ACCESS_PAUSED
    for area,(region,slug) in SLUGS.items():
        url=f"{BASE}/{region}/langlaufen/{slug}/"
        detail=url+"loipenplan/"
        src={"source":"bergfex","url":url,"retrieved_at":None,"report_at":None,"fields":{},"attempted_at":now}
        try:
            if halted:raise ValueError("not attempted after access restriction")
            if not allowed(url):raise ValueError("robots.txt disallows access")
            f,stamp=parse_bf(request(url),now);time.sleep(1.0)
            # A separate public detail report may supply trail counts; no alternate request after refusal.
            if allowed(detail):
                try:
                    more,md=parse_bf(request(detail),now);time.sleep(1.0)
                    if md and (not stamp or md>=stamp):
                        f.update(more);stamp=md
                    elif not md or md==stamp:
                        for k,v in more.items():
                            if k in ("total_count",) or (stamp and md==stamp):f.setdefault(k,v)
                    elif md and stamp and md[:10]==stamp[:10]:
                        for k in ("open_count","total_count","count_kind"):
                            if k in more:f.setdefault(k,more[k])
                except HTTPError as e:
                    if e.code in (403,429):halted=True
                    print("bergfex detail",area,e.code)
                except ValueError as e:
                    if "challenge" in str(e):halted=True
            src.update(fields=f,report_at=stamp,retrieved_at=now,fetch_status="ok" if any(k!="total_count" for k in f) else "no_explicit_values")
        except Exception as e:
            if isinstance(e,HTTPError) and e.code in (403,429) or "challenge" in str(e):halted=True
            src["fetch_status"]="access_paused" if "not attempted" in str(e) else "forbidden" if isinstance(e,HTTPError) and e.code in (403,429) else "unavailable";print("bergfex",area,type(e).__name__,str(e)[:120])
        prior=next((x for x in previous.get(area,{}).get("sources",[]) if x.get("source")=="bergfex" and x.get("fields")),None)
        if src["fetch_status"]!="ok" and prior:src=dict(prior,fetch_status=src["fetch_status"],attempted_at=now)
        results[area]=src
        print("bergfex",area,src["fetch_status"],src.get("fields"))
    return results

def selftest_bf():
    now="2026-12-11T20:00:00+00:00"
    f,d=parse_bf("<dl><dt>Loipenbericht</dt><dd>Heute, 09:00</dd><dt>Betrieb</dt><dd>täglich</dd><dt>Loipen Skating</dt><dd>19,7 km gespurt (gut)</dd><dt>Loipen klassisch</dt><dd>27,2 km gespurt</dd></dl>",now)
    assert f["skating_km"]==19.7 and f["classic_km"]==27.2 and d.startswith("2026-12-11")
    f,d=parse_bf("<div>Loipen Gestern, 06:58</div><div>11,5 km</div><div>Klassisch</div><div>11,5 km</div><div>Skating</div><h2>Loipenbericht</h2><p>Derzeitiger Betrieb: täglich</p>",now)
    assert f["skating_km"]==11.5 and f["classic_km"]==11.5 and d.startswith("2026-12-10")
    assert parse_bf("<p>Loipen Skating</p><p>0 km gespurt (keine Meldung)</p>",now)[0]=={}
    assert parse_bf("<p>Derzeitiger Betrieb: geschlossen</p>",now)[0]["skating_km"]==0
    assert parse_bf("<p>20 km Skatingloipen</p>",now)[0]=={}
    f,_=parse_bf("<table><tr><th>Loipe</th><th>Zustand</th><th>km</th></tr><tr><td>Test Skating</td><td>gut</td><td>2 von 3 km</td></tr><tr><td>Andere Klassisch</td><td>-</td><td>5 km</td></tr></table>",now)
    assert f["open_count"]==1 and f["total_count"]==2
    assert parse_bf("<p>Schneehöhe 20 cm</p>",now)[0]["snow_cm"]==20
    print("7 Bergfex parser tests passed")
