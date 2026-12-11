#!/usr/bin/env python3
"""Low-frequency fetch of public operator facts. No Bergfex scraping.
Run from repository root: python langlauf/scripts/refresh_reports.py
"""
import datetime as dt
import json
import re
import sys
import urllib.request
import urllib.error
import urllib.robotparser
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "reports.json"
AGENT = "Loipenradar"
SOURCES = {
    "teichalm": "https://www.teichalmlifte.at/",
    "joglland": "https://www.orthofer.at/at/natur-bewegen/langlaufen/schneebericht",
    "hebalm": "https://sport.erlebnis-hebalm.at/langlaufen",
}
class Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts=[]
        self.skip=0
    def handle_starttag(self, tag, attrs):
        if tag in ("script","style","noscript"): self.skip+=1
        if tag in ("tr","td","th","p","div","br","li","h1","h2","h3"): self.parts.append(" ")
    def handle_endtag(self,tag):
        if tag in ("script","style","noscript"): self.skip=max(0,self.skip-1)
        if tag in ("tr","td","th","p","div","li"): self.parts.append(" ")
    def handle_data(self,data):
        if not self.skip: self.parts.append(data)
def text_of(html):
    p=Text();p.feed(html)
    return re.sub(r"\s+", " ", " ".join(p.parts)).strip()
def request(url):
    req=urllib.request.Request(url,headers={"User-Agent":AGENT+" (public hobby trail report; https://github.com/bernd8741/Apps/tree/main/langlauf)","Accept":"text/html,text/plain"})
    with urllib.request.urlopen(req,timeout=20) as r:
        if urlsplit(r.geturl()).hostname != urlsplit(url).hostname:
            raise ValueError("unexpected redirect host")
        return r.read(2_000_000).decode(r.headers.get_content_charset() or "utf-8",errors="replace")
def allowed(url):
    parts=urlsplit(url)
    robots=parts.scheme+"://"+parts.netloc+"/robots.txt"
    p=urllib.robotparser.RobotFileParser()
    try: p.parse(request(robots).splitlines())
    except urllib.error.HTTPError as e:
        if e.code==404: return True
        raise
    return p.can_fetch(AGENT,url)
def decimal(v):
    return float(v.replace(",","."))

def parse(html, area, now):
    t=text_of(html)
    if re.search(r"just a moment|verify you are human|access denied|one moment, please",t,re.I):
        raise ValueError("challenge page")
    f={}
    # A report date must be explicit, not a copyright or season date.
    d=re.search(r"(?:Stand|Zuletzt aktualisiert|Letzte Aktualisierung|Aktualisiert am|Letzte Meldung)\s*[: ]*\s*(\d{1,2})\.\s*(\d{1,2})\.\s*(20\d{2})",t,re.I)
    stamp=None
    if d:
        try:
            stamp=dt.datetime(int(d[3]),int(d[2]),int(d[1]),tzinfo=ZoneInfo("Europe/Vienna")).isoformat()
        except ValueError: pass
    if area=="teichalm":
        # Site labels a single general snow depth, not necessarily at the trail.
        m=re.search(r"Schneehöhe\s*:?\s*(\d{1,3}(?:[,.]\d+)?)\s*cm\b",t,re.I)
        if m and decimal(m[1])<=500: f["snow_cm"]=decimal(m[1])
    # Strict explicit aggregates only. Never infer from advertised total network,
    # ski lift status, generic prose, unlabelled table columns or missing rows.
    for key,tech in (("skating_km",r"Skating"),("classic_km",r"Klassisch(?:e[rs]?)?")):
        m=re.search(r"\b"+tech+r"\s*[:–-]?\s*(\d{1,3}(?:[,.]\d+)?)\s*km\s+(?:geöffnet|gespurt|präpariert)\b",t,re.I)
        if m and decimal(m[1])<=250: f[key]=decimal(m[1])
    if not stamp:
        # Undated reported facts may be shown as unverified, never as fresh.
        pass
    return f,stamp

def collect(now):
    rows=[]
    for area,url in SOURCES.items():
        src={"source":"operator","url":url,"retrieved_at":now,"report_at":None,"fields":{}}
        try:
            if not allowed(url): raise ValueError("robots.txt disallows access")
            f,stamp=parse(request(url),area,now)
            src.update(fields=f,report_at=stamp,fetch_status="ok" if f else "no_explicit_values")
        except Exception as e:
            src["fetch_status"]="unavailable"
            print(area,type(e).__name__,str(e)[:150],file=sys.stderr)
        rows.append({"id":area,"sources":[src]})
    return {"schema_version":1,"updated_at":now,"areas":rows}

def selftest():
    now="2026-12-11T12:00:00+00:00"
    assert parse("<p>Schneehöhe 10cm</p>","teichalm",now)[0]=={"snow_cm":10.0}
    assert parse("<p>12 km Loipen. Skating 21 km</p>","hebalm",now)[0]=={}
    f,t=parse("<p>Stand: 11.12.2026</p><p>Skating 6,5 km geöffnet</p>","joglland",now)
    assert f=={"skating_km":6.5} and t.startswith("2026-12-11")
    assert parse("<p>Klassisch 0 km gespurt</p>","joglland",now)[0]["classic_km"]==0
    assert parse("<script>Schneehöhe 99cm</script>","teichalm",now)[0]=={}
    assert parse("<p>Skating 999 km geöffnet</p>","joglland",now)[0]=={}
    try: parse("One moment, please","teichalm",now)
    except ValueError: pass
    else: raise AssertionError("challenge accepted")
    print("7 parser tests passed")
if __name__=="__main__":
    selftest()
    if "--test" not in sys.argv:
        now=dt.datetime.now(dt.timezone.utc).isoformat()
        data=collect(now)
        OUT.parent.mkdir(parents=True,exist_ok=True)
        OUT.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
