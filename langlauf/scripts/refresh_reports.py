#!/usr/bin/env python3
"""Low-frequency fetch of noncommercial trail report facts from operators and Bergfex.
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
from functools import lru_cache
from urllib.parse import urlsplit, urljoin
from zoneinfo import ZoneInfo
from sledding import collect_sleds, test_sleds
from bergfex_reports import collect_bf, selftest_bf

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "reports.json"
AGENT = "Loipenradar"
SOURCES = {
    "teichalm": "https://www.teichalmlifte.at/",
    "joglland": "https://www.orthofer.at/at/natur-bewegen/langlaufen/schneebericht",
    "hebalm": "https://sport.erlebnis-hebalm.at/langlaufen",
    "ramsau": "https://www.schladming-dachstein.at/de/aktivitaeten/langlaufen/geoeffnete-loipen",
    "tragoess": "https://tragoess-gruenersee.at/",
    "thal": "https://www.graz.at/cms/beitrag/10362515/8106444/Langlaufen_auf_der_Loipe_Thal.html",
    "trofaiach": "https://www.krumpenloipe.at/",
    "eisenerz": "https://www.erzbergarena.at/sportstatten/",
    "seefeld": "https://www.seefeld.com/de/loipenbericht.html",
    "niederthai": "https://www.oetztal.com/de/live-infos/status?card=crosscountryski",
    "hohentauern": "https://www.steiermark.com/de/Murtal/Aktivitaeten/Tourenportal/Schilanglauf-Hohentauern_tour_324985",
    "badmitterndorf": "https://sdds4.intermaps.com/skigebietsmanager_template/Default.aspx?lang=de&region_id=1011",
}
EXTRA_SOURCES = [
    ("osttirol","https://www.tirol.at/aktivitaeten/sport/langlaufen/loipen?listpos=1&regions%5B0%5D%5B0%5D=16","osttirol_list"),
    ("leutasch",SOURCES["seefeld"],"leutasch"),
    ("teichalm","https://www.steiermark.com/de/Oststeiermark/Urlaub-planen/Tourenportal/Hochmoor-Loipe-Teichalm_tour_1430537","teichalm_hochmoor"),
    ("teichalm","https://www.steiermark.com/de/Oststeiermark/Urlaub-planen/Tourenportal/Sommeralm-Loipe-Sommeralm_tour_1430526","teichalm_sommeralm"),
    ("trofaiach","https://www.steiermark.com/de/Erzberg-Leoben/Urlaub-planen/Tourenportal/Krumpen-Loipe_tour_1580312","trofaiach_krumpen"),
    ("seefeld","https://www.langlauf-urlaub.com/langlaufen/region-detail/loipenbericht/region-seefeld-tirols-hochplateau","portal_seefeld"),
    ("badmitterndorf","https://www.langlauf-urlaub.com/langlaufen/region-detail/loipenbericht/ausseerland-salzkammergut","portal_ausseerland"),
    ("ramsau","https://www.langlauf-urlaub.com/langlaufen/region-detail/loipenbericht/schladming-dachstein","portal_schladming"),
    ("hohentauern","https://www.langlauf-urlaub.com/langlaufen/region-detail/loipenbericht/murtal","hohentauern_murtal"),
    ("badmitterndorf","https://www.steiermark.com/de/Ausseerland-Salzkammergut/Region/Winterfrische/Langlaufen/Loipenbericht-Ausseerland","ausseerland_list"),
    ("ramsau","https://sdds4.intermaps.com/ramsau/snowreport_ramsau.aspx?lang=de","ramsau_detail"),
    ("dachstein","https://sdds4.intermaps.com/ramsau/snowreport_ramsau.aspx?lang=de","dachstein_detail"),
    ("niederthai","https://www.tirol.at/aktivitaeten/sport/langlaufen/loipen?listpos=1&regions%5B0%5D%5B0%5D=14","niederthai_list"),
    ("hebalm","https://www.kluglifte.at/","hebalm_klug"),
    ("badmitterndorf","https://www.steiermark.com/de/Ausseerland-Salzkammergut/Urlaub-planen/Touren/Kunstschneeloipe-am-Kulm_tour_8310736","kulm_tour"),
    ("badmitterndorf","https://www.steiermark.com/de/Ausseerland-Salzkammergut/Urlaub-planen/Touren/Verbindungsloipe-V1_tour_58157944","v1_tour"),
    ("joglland","https://www.steiermark.com/de/Oststeiermark/Urlaub-planen/Tourenportal/Joglland-Loipe-Sankt-Jakob-im-Walde-Wanderloipe-St.Jakob-im-Walde_tour_854173","joglland_tour"),
    ("hebalm","https://www.steiermark.com/de/Region-Graz/Urlaub-planen/Touren/Hebalm-Runde_tour_1430692","hebalm_tour"),
    ("hebalm","https://www.steiermark.com/de/Region-Graz/Urlaub-planen/Touren/Seerunde-und-Grenzloipe_tour_56779812","hebalm_see"),
]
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

@lru_cache(maxsize=32)
def robots_for(robots):
    p=urllib.robotparser.RobotFileParser()
    try: p.parse(request(robots).splitlines())
    except urllib.error.HTTPError as e:
        if e.code==404: return None
        raise
    return p

def allowed(url):
    parts=urlsplit(url)
    p=robots_for(parts.scheme+"://"+parts.netloc+"/robots.txt")
    return p is None or p.can_fetch(AGENT,url)
def decimal(v):
    return float(v.replace(",","."))

def parse_tauplitz(html, now):
    """Parse only the official report's cross-country entries and its own status legend."""
    t=text_of(html)
    if not re.search(r"\bDie Tauplitz Bergbahnen\b",t,re.I):return {},None
    start=re.search(r'<td\b[^>]*class="td_caption_v2"[^>]*>\s*Langlaufloipen\s*</td>',html,re.I)
    end=re.search(r'<td\b[^>]*class="td_caption_v2"[^>]*>\s*Legende\s*</td>',html,re.I)
    if not start or not end or start.end()>=end.start():return {},None
    def rows(fragment):
        for table in re.finditer(r'<table\b[^>]*class="tab_object_2_cols"[^>]*>(.*?)</table>',fragment,re.I|re.S):
            part=table[1]
            icon=re.search(r'<img\b[^>]*src="[^"]*/status_icon_set_\d+/(\d+)\.png"',part,re.I)
            name=re.search(r'<td\b[^>]*class="td_icon_text_v3"[^>]*>(.*?)</td>',part,re.I|re.S)
            if name:
                yield text_of(name[1]).strip(),icon[1] if icon else None
    legend={name.lower():icon for name,icon in rows(html[end.end():]) if name.lower() in ("offen","geschlossen")}
    if len(legend)!=2 or not all(legend.values()) or len(set(legend.values()))!=2:return {},None
    entries={}
    for name,icon in rows(html[start.end():end.start()]):
        if not name or re.search(r"\bnew object\b|^test\b|^dummy\b",name,re.I):continue
        if not re.search(r"loipe|verbindung",name,re.I):return {},None
        if name in entries or icon not in legend.values():return {},None
        entries[name]=icon
    if not entries or len(entries)>100:return {},None
    opened=sum(icon==legend["offen"] for icon in entries.values())
    f={"open_count":opened,"total_count":len(entries),"count_kind":"listed_entries"}
    # Report time belongs to this provider's report, not a grooming event.
    stamp=None
    m=re.search(r'<b\b[^>]*class="last_update_2"[^>]*>\s*(\d{1,2})\s+([A-Za-zÄÖÜäöü]+)\s+(20\d{2})\s+(\d{1,2}):(\d{2}):(\d{2})',html,re.I)
    months={n:i for i,n in enumerate("januar februar märz april mai juni juli august september oktober november dezember".split(),1)}
    if m:
        try:
            d=dt.datetime(int(m[3]),months[m[2].lower()],int(m[1]),int(m[4]),int(m[5]),int(m[6]),tzinfo=ZoneInfo("Europe/Vienna"))
            if d<=dt.datetime.fromisoformat(now)+dt.timedelta(minutes=5):stamp=d.isoformat()
        except (ValueError,KeyError):pass
    return f,stamp

def parse_ramsau_detail(html,area,now):
    t=text_of(html)
    if "Winterbericht Ramsau am Dachstein" not in t:return {},None
    # Match the provider's own trail block and the documented icon legend.
    block=re.search(r'<div\b[^>]*class="[^"]*\bloipen\b[^"]*"[^>]*>([\s\S]*?)(?=Legende)',html,re.I)
    if not block:return {},None
    legend=html[html.rfind("Legende"):]
    icons={}
    for m in re.finditer(r'icon_set/(\d+)\.png"[^>]*>\s*(offen|geschlossen|in Vorbereitung|teilweise geöffnet)',legend,re.I):
        icons[m[1]]=m[2].lower()
    if not {"offen","geschlossen"}.issubset(icons.values()):return {},None
    entries=[]
    pattern=r'<span\b[^>]*class="object_name"[^>]*>(.*?)</span>\s*<span[^>]*>(.*?)</span>\s*</div>\s*<div[^>]*>\s*<span[^>]*>\s*(\d+(?:[.,]\d+)?)\s+von\s+(\d+(?:[.,]\d+)?)\s*km\s+geöffnet'
    for m in re.finditer(pattern,block[1],re.I|re.S):
        name=text_of(m[1]).strip()
        glacier="gletscherloipe am dachstein" in name.lower()
        if glacier != (area=="dachstein_detail"):continue
        status_icon=re.search(r'icon_set/(\d+)\.png',m[1],re.I)
        if not status_icon or status_icon[1] not in icons:continue
        status=icons[status_icon[1]]
        length,total=decimal(m[3]),decimal(m[4])
        if not 0<=length<=total<=100 or total==0:continue
        condition=text_of(m[2]).strip()
        classic=bool(re.search(r'icon_set/classic_(blue|red|black)\.png',m[1]))
        skate=bool(re.search(r'icon_set/skating_(blue|red|black)\.png',m[1]))
        if not classic and not skate:continue
        if status=="geschlossen" and length>0 or status=="offen" and length==0:continue
        entries.append({"name":name,"status":status,"condition":condition,"open_km":length,"total_km":total,"skating":skate,"classic":classic})
    if not entries or len({e["name"] for e in entries})!=len(entries):return {},None
    if area=="dachstein_detail" and len(entries)!=2:return {},None
    if area=="ramsau_detail" and len(entries)<10:return {},None
    opened=[e for e in entries if e["status"] in ("offen","teilweise geöffnet") and e["open_km"]>0]
    f={"open_count":len(opened),"total_count":len(entries),"count_kind":"listed_entries","trail_entries":entries}
    # Individual routes can overlap (e.g. stadium and night loop). Do not
    # advertise summed lengths as unique trail kilometres. Provide a maximum
    # single reported open route per technique instead.
    for tech in ("skating","classic"):
        positive=[e["open_km"] for e in opened if e[tech]]
        if positive:f[tech+"_longest_open_km"]=max(positive)
    d=re.search(r"Letzte Aktualisierung:\s*(\d{1,2})\.(\d{1,2})\.(20\d{2})\s+(\d{1,2}):(\d{2})",t)
    stamp=None
    if d:
        try:
            v=dt.datetime(int(d[3]),int(d[2]),int(d[1]),int(d[4]),int(d[5]),tzinfo=ZoneInfo("Europe/Vienna"))
            if v<=dt.datetime.fromisoformat(now):stamp=v.isoformat()
        except ValueError:pass
    return f,stamp

# Match named routes from Tirol's Osttirol listing. Lengths are plan lengths.
OST_NAMES = {
    "Schwalenrunde":"Obertilliach Schwalenrunde",
    "Obertilliach - Aufwärmrunde":"Obertilliach: Aufwärmrunde",
    "Dolomitenloipe":"Lavant: Dolomitenrunde",
    "Moosrunde Matrei":"Matrei i. O.: Moosrunde",
    "Romantikloipe Kals":"Kals a. G.: Romantikloipe",
    "Obertilliach - Leitertalrunde":"Obertilliach: Leitertalrunde",
    "Obertilliach - Kartitscher Sattel Runde":"Obertilliach: Kartitscher Sattel Runde",
}
def parse_osttirol_pages(pages):
    entries={}
    conflicts=set()
    names=list(OST_NAMES)+["Obertilliach - Dorfrunde","Obertilliach - Fiolrunde","Obertilliach - Gailrunde",
        "Biathlonzentrum Wettkampf- und Trainingsloipe Obertilliach","Blusenrunde Prägraten",
        "Beleuchtete Rundloipe Lavant","Schwarzachloipe Hopfgarten","Schwefelbrunnloipe St. Jakob",
        "Sonnenloipe Sillian","Schattseitenloipe Sillian","Promenadenloipe Kals","Panoramaloipe Ströden"]
    for page in pages:
        t=text_of(page)
        if "Osttirol" not in t:return {}
        for raw in names:
            pattern=(r"(?<!\w)"+re.escape(raw)+r"\s+(?:Öffnungszeiten:\s*)?(Geöffnet|gesperrt|Geschlossen|Teilweise geöffnet)"
                     r"\s+(?:Schwierigkeit:\s*)?(?:leicht|mittelschwierig|schwierig|mittel|schwer)\s+(?:Länge:\s*)?(\d+(?:[,.]\d+)?)\s*(km|m)\b")
            for m in re.finditer(pattern,t,re.I):
                label=OST_NAMES.get(raw,raw)
                status={"geöffnet":"offen","teilweise geöffnet":"teilweise geöffnet"}.get(m[1].lower(),"geschlossen")
                length=decimal(m[2])/(1000 if m[3].lower()=="m" else 1)
                if not 0<length<=80:continue
                entry=dict(name=label,status=status,total_km=length,open_km=0 if status=="geschlossen" else None)
                if label in entries and entries[label]!=entry:conflicts.add(label)
                entries[label]=entry
    rows=[e for k,e in entries.items() if k not in conflicts]
    if not rows:return {}
    return dict(trail_entries=rows,open_count=sum(e["status"]!="geschlossen" for e in rows),
                total_count=len(rows),count_scope="Einzelloipen laut Tirol Werbung",count_kind="listed_entries")

def parse_niederthai_pages(pages):
    # Explicitly selected local names; the list is a subset, never a full region total.
    names=("Biathlon Loipe - Umhausen-Niederthai","Lehen Loipe - Umhausen-Niederthai","Matau Loipe - Umhausen-Niederthai","Horlachtalloipe","Sonnenplateauloipe Umhausen-Niederthai","Tauferbergloipe")
    entries={}
    for html in pages:
        t=text_of(html)
        for name in names:
            m=re.search(re.escape(name)+r"\s+Öffnungszeiten:\s*(Geöffnet|gesperrt|Geschlossen)\s+Schwierigkeit:\s*\S+\s+Länge:\s*(\d+(?:[,.]\d+)?)\s*(km|m)\s+Dauer:[^:]{0,40}:\d{2}\s*h\s+Höhenmeter bergauf:\s*\d+\s*m\s*:\s*Stil:\s*(klassisch|skating)(?:\s+und\s+(klassisch|skating))?",t,re.I)
            if not m:continue
            total=decimal(m[2])/(1000 if m[3].lower()=="m" else 1)
            if not 0<total<=30:continue
            # Open status doesn't prove every metre groomed.
            style={m[4].lower(),(m[5] or "").lower()}
            entries[name]={"name":name,"status":"offen" if m[1].lower()=="geöffnet" else "geschlossen","open_km":None if m[1].lower()=="geöffnet" else 0,"total_km":total,"condition":"Öffnungsstatus; präparierte Länge nicht angegeben","classic":True if "klassisch" in style else None,"skating":True if "skating" in style else None}
    if not entries:return {}
    return {"open_count":sum(e["status"]=="offen" for e in entries.values()),"total_count":len(entries),"count_kind":"listed_entries","trail_entries":list(entries.values())}

def parse_ausseerland_pages(pages):
    entries={}
    for html in pages:
        for card in re.findall(r'<section\b[^>]*class="[^"]*\btour-teaser\b[^"]*"[^>]*>(.*?)</section>',html,re.I|re.S):
            t=text_of(card)
            m=re.search(r"^(Geöffnet|Geschlossen|Teilweise geöffnet)\s+(.+?)\s+Strecke\s+(\d+(?:[,.]\d+)?)\s*km\s+(?:Dauer\s+\d+:\d+\s*h\s+)?Start\s+Bad Mitterndorf\s+Schwierigkeit\b",t,re.I)
            if not m:continue
            status={"geöffnet":"offen","geschlossen":"geschlossen","teilweise geöffnet":"teilweise geöffnet"}[m[1].lower()]
            total=decimal(m[3])
            if not 0<total<=100:continue
            entries[m[2]]={"name":m[2],"status":status,"open_km":0 if status=="geschlossen" else None,"total_km":total,"condition":"Tourenstatus; präparierte Länge und Technik nicht angegeben","classic":None,"skating":None}
    if not entries:return {}
    return {"open_count":sum(e["status"]!="geschlossen" for e in entries.values()),"total_count":len(entries),"count_kind":"listed_entries","trail_entries":list(entries.values()),"count_scope":"Tourismusliste mit Start Bad Mitterndorf; keine eindeutige Netzsumme"}

TOUR_NAMES={
    "teichalm_hochmoor":"Hochmoor-Loipe, Teichalm",
    "teichalm_sommeralm":"Sommeralm-Loipe, Sommeralm",
    "trofaiach_krumpen":"Krumpen Loipe",
    "hohentauern":"Schilanglauf Hohentauern",
    "kulm_tour":"Kunstschneeloipe am Kulm",
    "v1_tour":"Verbindungsloipe V1",
    "joglland_tour":"Joglland Loipe Sankt Jakob im Walde - Wanderloipe, St. Jakob im Walde",
    "hebalm_tour":"Hebalm Runde",
    "hebalm_see":"Seerunde und Grenzloipe",
}
def parse_tour_status(html,area):
    # The explicit status immediately precedes the exact tour title.
    # No badge means unknown, not open; no inference from advertised length.
    name=TOUR_NAMES[area]
    t=text_of(html)
    m=re.search(r"Zurück zur Übersicht\s+(Geschlossen|Teilweise geöffnet|Geöffnet)\s+"+re.escape(name)+r"\s+(?:Eigenschaften|Tour in Zahlen)",t,re.I)
    if not m:return {},None
    return {"local_status":{"geschlossen":"closed","geöffnet":"open","teilweise geöffnet":"partial"}[m[1].lower()],"local_scope":name+" – einzelne Tour laut steiermark.com, kein Gesamtgebiet"},None


def parse_hohentauern_murtal(html):
    """Three uniquely scoped core trails; exclude identically named Murtal routes."""
    t=text_of(html)
    if not re.search(r"Loipen & Loipenbericht",t,re.I) or "Langlaufloipen im Murtal" not in t:return {},None
    # The portal separates open and closed groups. Exact altitude pairs distinguish
    # the Hohentauern Sportloipe from the other Sportloipe in the Murtal.
    section=t.split("Langlaufloipen im Murtal",1)[1].split("Hotels für deinen Wintersport-Urlaub",1)[0]
    groups=list(re.finditer(r"\b(Geöffnet|Geschlossen)\b\s+(?=[A-ZÄÖÜ])",section))
    names=(("Tauernloipe","1207","1248"),("Zentralloipe","1218","1243"),("Sportloipe","1194","1227"))
    entries=[]
    for name,lo,hi in names:
        pat=r"\b"+name+r"\s+(?:Leicht|Mittel|Schwer)\s+Seehöhe\s+"+lo+r"\s*[-–]\s*"+hi+r"\s*hm\s*\|\s*Höhenmeter\s+\d+\s*hm\s+Klassisch\s+(\d+(?:[.,]\d+)?)\s*/\s*(\d+(?:[.,]\d+)?)\s*km\s+Skating\s+(\d+(?:[.,]\d+)?)\s*/\s*(\d+(?:[.,]\d+)?)\s*km"
        matches=list(re.finditer(pat,section,re.I))
        if len(matches)!=1:continue
        m=matches[0]
        before=[g for g in groups if g.start()<m.start()]
        if not before:continue
        status=before[-1][1].lower()
        c,ct,k,kt=map(decimal,m.groups())
        if not (0<=c<=ct<=25 and 0<=k<=kt<=25 and ct>0 and kt>0):continue
        if status=="geschlossen" and (c>0 or k>0) or status=="geöffnet" and max(c,k)==0:continue
        entries.append({"name":name,"status":"offen" if status=="geöffnet" else "geschlossen","open_km":max(c,k),"total_km":max(ct,kt),"condition":"Portalbericht; Datum nicht angegeben","classic":True,"skating":True})
    if not entries:return {},None
    opened=sum(e["status"]=="offen" for e in entries)
    f={"open_count":opened,"total_count":len(entries),"count_kind":"listed_entries","trail_entries":entries,"count_scope":"Hohentauern – eindeutig zugeordnete Kernloipen im Murtal-Portal"}
    if opened:f.update(local_status="open",local_scope="Hohentauern – Kernloipen im Murtal-Portal")
    elif len(entries)==3:f.update(local_status="closed",local_scope="Tauernloipe, Zentralloipe und Sportloipe; Meldedatum unbekannt")
    return f,None

# These are regional comparisons only, never dated status reports.
TIROL_REPORTS = {
    "tannheim": ("tannheimer-tal", "Langlaufloipen im Tannheimer Tal", "Tannheimer Tal"),
    "lechtal": ("lechtal", "Langlaufloipen im Lechtal", "Lechtal"),
    "paznaun": ("paznaun-ischgl-galtuer", "Langlaufloipen in Paznaun – Ischgl/Galtür", "Paznaun · Ischgl / Galtür"),
    "kaiserwinkl": ("kaiserwinkl", "Langlaufloipen im Kaiserwinkl", "Kaiserwinkl"),
    "pillerseetal": ("pillerseetal", "Langlaufloipen im PillerseeTal", "Kitzbüheler Alpen inkl. PillerseeTal"),
    "osttirol": ("osttirol", "Langlaufloipen in Osttirol", "Osttirol"),
}
REGIONAL_HEADINGS = {
    "portal_seefeld": ("Langlaufloipen in Seefeld", "Region Seefeld"),
    "portal_ausseerland": ("Langlaufloipen im Ausseerland Salzkammergut", "Ausseerland Salzkammergut"),
    "portal_schladming": ("Langlaufloipen in Schladming-Dachstein", "Schladming-Dachstein inkl. Gletscher"),
}


for key, (slug, heading, region) in TIROL_REPORTS.items():
    REGIONAL_HEADINGS["portal_"+key] = heading, region
    EXTRA_SOURCES.append((key, "https://www.langlauf-urlaub.com/langlaufen/region-detail/loipenbericht/"+slug, "portal_"+key))


# Match only local routes. Never treat neighbouring municipalities as PillerseeTal.
TIROL_TRAILS = {
    "tannheim": [
        "Rundloipe Schattwald",
        "Rundloipe Vilsalpsee",
        "Rundloipe Grän",
        "Experten-Runde",
        "Rundloipe Zöblen",
        "Beschneite Loipe"
    ],
    "lechtal": [
        "Elbigenalp - Grünauer Feldrunde",
        "Steeg - Dickenau Runde",
        "Holzgau Runde 2",
        "Bach - Bacher Feldrunde",
        "Elbigenalper Dorfrunde",
        "Hinterhornbach - Hornbachloipe",
        "Stanzach - Oberaurunde",
        "Holzgau nach Bach - Lechtal Loipe",
        "Elmen - Obere Feldrunde",
        "Forchach - Lechauen Runde"
    ],
    "paznaun": [
        "Ischgl Loipe",
        "Mathon Loipe",
        "Wald Loipe",
        "Galtür-Wirl-Loipe",
        "Bielerhöhe Loipe"
    ],
    "kaiserwinkl": [
        "Beschneite Loipe Kössen",
        "Seeloipe Walchsee",
        "Kaiserwinklloipe",
        "Dorfloipe Walchsee",
        "Beschneite Loipe Walchsee"
    ],
    "pillerseetal": [
        "Dominik Landertinger Loipe",
        "Dandler Loipe mittel",
        "Panorama Loipe (St. Ulrich am Pillersee)",
        "Au Loipe (St. Ulrich am Pillersee)",
        "FIS Rennstrecke Geislbühel (St. Ulrich am Pillersee)",
        "Dandler Loipe leicht",
        "Sonnenloipe (St. Jakob in Haus)",
        "Loipe St. Ulrich (St. Ulrich am Pillersee)"
    ],
    "osttirol": [
        "Obertilliach Schwalenrunde",
        "Kals a. G.: Romantikloipe",
        "Obertilliach: Aufwärmrunde",
        "Lavant: Dolomitenrunde",
        "Matrei i. O.: Moosrunde",
        "Kartitsch: Höhenloipe Dorfberg",
        "Obertilliach: Leitertalrunde",
        "Obertilliach: Kartitscher Sattel Runde"
    ]
}

def tyrol_trails(page, adapter):
    key=adapter.removeprefix('portal_')
    if key not in TIROL_TRAILS:
        return {}
    heading, scope=REGIONAL_HEADINGS[adapter]
    if heading not in page:
        return {}
    body=page.rsplit(heading,1)[1].split("Hotels für deinen Wintersport-Urlaub",1)[0]
    # The portal marks blocks as open or closed. The section must agree with
    # the explicit groomed / total pair. Ignore ambiguous or inconsistent rows.
    group=list(re.finditer(r"\b(Geöffnet|Geschlossen)\b\s+(?=[A-ZÄÖÜ])", body))
    if not group:return {}
    pair=r"(Klassisch|Skating)\s+(\d+(?:[.,]\d+)?)\s*/\s*(\d+(?:[.,]\d+)?)\s*km"
    header=r"\s+(?:Leicht|Mittel|Schwer)\s+(?:Seehöhe\s+[\d –-]+hm\s*(?:\|\s*Höhenmeter\s+\d+\s*hm\s*)?)?"
    entries=[]
    for name in TIROL_TRAILS[key]:
        hits=list(re.finditer(r"(?<!\w)"+re.escape(name)+header+r"((?:(?:"+pair+r")\s*){1,2})", body))
        if len(hits)!=1:continue
        row=hits[0]
        labels=[g[1] for g in group if g.start()<row.start()]
        if not labels:continue
        pairs=re.findall(pair,row[1])
        lengths={tech:(decimal(v),decimal(total)) for tech,v,total in pairs}
        if len(lengths)!=len(pairs) or any(not 0<=v<=total<=100 or total==0 for v,total in lengths.values()):continue
        opened=labels[-1]=="Geöffnet"
        length,total=max(lengths.values())
        if opened!=(length>0):continue
        partial=opened and any(v<t for v,t in lengths.values())
        status="teilweise geöffnet" if partial else ("offen" if opened else "geschlossen")
        entries.append(dict(name=name,status=status,open_km=length,total_km=total,
                            classic="Klassisch" in lengths,skating="Skating" in lengths,
                            condition=" · ".join(f"{tech} {v:g} km" for tech,(v,t) in lengths.items()) if partial else ""))
    if not entries:return {}
    opened=sum(e["open_km"]>0 for e in entries)
    fields=dict(trail_entries=entries,open_count=opened,total_count=len(entries),
                local_scope="Einzelloipen · "+TIROL_REPORTS[key][2],count_scope="ausgewertete Einzelloipen",
                count_kind="listed_entries")
    if opened: fields["local_status"]="partial"
    return fields

def parse_regional_totals(html, adapter):
    """Retain the provider's geographic scope and keep both techniques separate."""
    heading, region = REGIONAL_HEADINGS[adapter]
    page = text_of(html)
    # The introduction may repeat the section name (e.g. Lechtal).
    # Prefer a single matching heading. Never mix figures from adjacent sections.
    headings = list(re.finditer(r"<h([1-6])\b[^>]*>(.*?)</h\1\s*>", html, re.I | re.S))
    matches = [i for i, h in enumerate(headings) if text_of(h[2]) == heading]
    if len(matches) == 1:
        i = matches[0]
        end = headings[i+1].start() if i+1 < len(headings) else len(html)
        section = text_of(html[headings[i].end():end])[:1200]
    elif not matches and page.count(heading) == 1:
        section = page.split(heading, 1)[1][:1200]
    else:
        return {}, None
    distance = r"(\d+(?:[.,]\d+)?)\s*/\s*(\d+(?:[.,]\d+)?)\s*km\s+gespurt\s*[-–]\s*(\d+)/(\d+)\s+geöffnet"
    match = re.search(r"Klassisch:\s*" + distance + r"\s+Skating:\s*" + distance, section, re.I)
    if not match:
        return {}, None
    fields = {"regional_scope": region}
    for technique, offset in (("classic", 1), ("skating", 5)):
        km, total = decimal(match[offset]), decimal(match[offset+1])
        opened, count = int(match[offset+2]), int(match[offset+3])
        if not (0 <= km <= total <= 600 and 0 <= opened <= count <= 300 and count > 0):
            return {}, None
        if bool(km) != bool(opened):
            return {}, None
        fields["regional_" + technique + "_km"] = km
        fields["regional_" + technique + "_open"] = opened
    return fields, None



# One retrieval per regional report. Keys are limited to unambiguous trail names.
GESAEUSE_URL="https://www.steiermark.com/de/Gesaeuse/Region/Aktuelles/Winterinformation"
MURTAL_URL="https://www.langlauf-urlaub.com/langlaufen/region-detail/loipenbericht/murtal"
HEBALM_BR="https://www.br.de/wetter/action/reisewetter/snowreport.do?country=2&r=showDetail&region=37&skiarea=377"
GESAEUSE={
    "hinterwildalpen":[["Hausloipe Hinterwildalpen",2.5],["Sonnseitenloipe Hinterwildalpen",2.1],["Panoramaloipe Hinterwildalpen",2.1]],
    "halladmont":[["2 km Runde",2],["5 km Runde",5],["8 km Runde",8],["Dorfloipe",None]],
    "pyhrn":[["Langlaufloipe Pyhrn/Liezen",None]],
    "kaiserau":[["Kaiserauloipe",5]],
    "ardning":[["Moorloipe Ardning",12]],
    "johnsbach":[["Loipe Johnsbach",None]],
    "lassing":[["Loipe Lassing",None]],
    "gaishorn":[["Loipe Gaishorn",None]],
    "kirchenlandl":[["Loipe Kirchenlandl",None]],
}
MURTAL={
    "kleinlobming":["Loipe 2 Kleinlobming",4],
    "grosslobming":["Großlobming",3],
    "poels":["Langlaufloipe Pöls",2],
    "pusterwald":["Loipe Pusterwald",1],
    "gaal":["Loipe Gaal-Hintertal",14.7],
    "obdach":["Loipe Obdach, Schilift Obdach",10],
}
EXTRA_SOURCES.extend((area,GESAEUSE_URL,"ges_"+area) for area in GESAEUSE)
EXTRA_SOURCES.extend((area,MURTAL_URL,"mur_"+area) for area in MURTAL)
EXTRA_SOURCES.append(("hebalm",HEBALM_BR,"hebalm_br"))

def trail_group(entries, expected):
    if not entries:return {}
    opened=sum(e["status"] in ("offen","teilweise geöffnet") for e in entries)
    complete=len(entries)==expected
    f={"trail_entries":entries,"total_count":expected}
    if opened or complete:f["open_count"]=opened
    if opened:
        f["status"]="open" if opened==expected and all(e["status"]=="offen" for e in entries) else "partial"
    elif complete:f["status"]="closed"
    return f

def parse_gesaeuse(t,area):
    section=re.search(r"\bLanglaufloipen\b(.*?)Rodeln,\s*Eislaufen",t,re.I)
    if not section:return {}
    entries=[]
    for name,length in GESAEUSE[area]:
        pat=r"(?<!\w)"+re.escape(name)+r"(?:\s*\(klassisch\s*&\s*skating\))?\s*[-–—]\s*(teilweise geöffnet|geschlossen|geöffnet)\b"
        hits=re.findall(pat,section[1],re.I)
        if len(hits)!=1:continue
        status={"geöffnet":"offen","geschlossen":"geschlossen","teilweise geöffnet":"teilweise geöffnet"}[hits[0].lower()]
        entries.append(dict(name=name,status=status,total_km=length,open_km=0 if status=="geschlossen" else None))
    f=trail_group(entries,len(GESAEUSE[area]))
    if area=="kaiserau" and not f:
        m=re.search(r"Kaiserauloipe\s*[-–—]\s*geplanter Saisonstart\s+(\d{1,2}\.\s*[A-Za-zäöüÄÖÜ]+\s+20\d\d)",section[1],re.I)
        if m:f["planned_start"]=m[1]
    return f

def parse_murtal_single(t,area):
    if "Langlaufloipen im Murtal" not in t:return {}
    part=t.split("Langlaufloipen im Murtal",1)[1].split("Hotels für deinen Wintersport-Urlaub",1)[0]
    name,total=MURTAL[area]
    # Require the matching distance in addition to the name and group label.
    matches=list(re.finditer(r"(?<!\w)"+re.escape(name)+r"\s+(?:(?:Leicht|Mittel|Schwer)\s+)?(?:Seehöhe\s+[\d –-]+hm\s*\|\s*Höhenmeter\s+\d+\s*hm\s+)?((?:(?:Klassisch|Skating)\s+[\d.,]+\s*/\s*[\d.,]+\s*km\s*){1,2})",part,re.I))
    if len(matches)!=1:return {}
    m=matches[0]
    groups=re.findall(r"\b(Geöffnet|Geschlossen)\b\s+(?=[A-ZÄÖÜ])",part[:m.start()+1])
    if not groups:return {}
    enabled=groups[-1]=="Geöffnet"
    pairs=re.findall(r"(Klassisch|Skating)\s+([\d.,]+)\s*/\s*([\d.,]+)\s*km",m[1],re.I)
    if not pairs or any(decimal(y)!=total or not 0<=decimal(x)<=total for _,x,y in pairs):return {}
    length=max(decimal(x) for _,x,_ in pairs)
    if enabled!=(length>0):return {}
    status="geschlossen" if not enabled else "offen" if length==total else "teilweise geöffnet"
    entry=dict(name=name,status=status,total_km=total,open_km=length)
    f=trail_group([entry],1)
    for technique,x,_ in pairs:
        key="classic" if technique.lower()=="klassisch" else "skating"
        f[key+"_km"]=decimal(x)
        entry[key]=True
    return f

def parse_hebalm_hint(t,now):
    # BR reports the ski area, not the trail network. Store a derived hint only.
    if not re.search(r"Klug Lifte Hebalm\s*[-–]\s*Freiländeralm",t,re.I):return {},None
    stamp=re.search(r"Schneebericht vom\s+(\d{2}\.\d{2}\.20\d\d\s+\d\d:\d\d)",t)
    m=re.search(r"gespurte Loipen klassisch\s+(\d+(?:[.,]\d+)?)\s*km\s+gespurte Loipen Skating\s+(\d+(?:[.,]\d+)?)\s*km",t,re.I)
    if not stamp or not m:return {},None
    date=dt.datetime.strptime(stamp[1],"%d.%m.%Y %H:%M").replace(tzinfo=ZoneInfo("Europe/Vienna"))
    if date>dt.datetime.fromisoformat(now):return {},None
    if not 0<max(map(decimal,m.groups()))<=25:return {},date.isoformat()
    return {"grooming_hint":True,"local_scope":"Kluglifte Hebalm – Freiländeralm"},date.isoformat()

def test_styria():
    info="Langlaufloipen Loipe Johnsbach - geschlossen Kaiserauloipe - geplanter Saisonstart 19. Dezember 2026 Langlaufloipe Pyhrn/Liezen - geöffnet 2 km Runde (klassisch & skating) - geschlossen Rodeln, Eislaufen & mehr Loipe Gaishorn - geöffnet"
    assert parse_gesaeuse(info,"johnsbach")["status"]=="closed"
    assert parse_gesaeuse(info,"pyhrn")["status"]=="open"
    assert "status" not in parse_gesaeuse(info,"halladmont")
    assert set(parse_gesaeuse(info,"kaiserau"))=={"planned_start"}
    assert not parse_gesaeuse(info,"gaishorn")
    mt="Langlaufloipen im Murtal 2/6 geöffnet Geöffnet Langlaufloipe Pöls Leicht Klassisch 1 / 2km Skating 0 / 2km Geschlossen Loipe Gaal-Hintertal Leicht Seehöhe 1064 - 1211 hm | Höhenmeter 55 hm Klassisch 0 / 14.7km"
    assert parse_murtal_single(mt,"poels")["status"]=="partial"
    assert not parse_murtal_single(mt.replace("1 / 2km","0 / 2km"),"poels")
    assert parse_murtal_single(mt,"gaal")["status"]=="closed"
    br="Klug Lifte Hebalm - Freiländeralm Schneebericht vom 01.01.2026 10:45 gespurte Loipen klassisch 1.2 km gespurte Loipen Skating 1,2 km"
    now="2026-01-01T10:00:00+00:00"
    f,stamp=parse_hebalm_hint(br,now)
    assert f.get("grooming_hint") and not f.get("status") and stamp=="2026-01-01T10:45:00+01:00"
    assert not parse_hebalm_hint(br.replace("Hebalm","Anderswo"),now)[0]
    assert not parse_hebalm_hint(br.replace("10:45","15:00"),now)[0]
    assert not parse_hebalm_hint(br.replace("1.2 km","0 km").replace("1,2 km","0 km"),now)[0]
    print("Styria: scoped reports, future openings and Hebalm regional hint passed")

def parse_plateau(html, t, area):
    # Every town has an independent header and control total. Do not mix in
    # practice areas, accessible versions, circuits or the regional summary.
    label = {"seefeld": "Seefeld", "leutasch": "Leutasch"}[area]
    header = r"\s+Status Titel Typ Schwierigkeit Länge\s+"
    parts = re.split(r"\b"+label+header, t, flags=re.I)
    if len(parts) != 2:
        return {}
    section = re.split(header, parts[1], maxsplit=1, flags=re.I)[0]
    table = re.match(r"(.{1,10000}?)\s+(\d+) von (\d+) (?:Anlagen|Loipen) geöffnet\b", section, re.I)
    if not table or not 0 <= int(table[2]) <= int(table[3]) <= 100:
        return {}
    row = re.compile(r"(Nur (?:Skating|Klassik)spur geöffnet|Geöffnet|Geschlossen|Teilgeöffnet|Eingeschränkt|Teilweise geöffnet)"
                     r"\s+([ABC]\d{1,2}\s*[-–]\s*.{1,120}?)\s+(Leicht|Mittel|Schwer)\s+"
                     r"(\d+(?:[,.]\d+)?)\s*(km|m)\s*/\s*(\d+(?:[,.]\d+)?)\s*(km|m)(?:\s+|$)", re.I)
    entries=[]
    pos=0
    while pos < len(table[1]):
        m = row.match(table[1], pos)
        if not m:
            return {}
        pos = m.end()
        a = decimal(m[4]) / (1000 if m[5].lower()=="m" else 1)
        b = decimal(m[6]) / (1000 if m[7].lower()=="m" else 1)
        state=m[1].lower()
        if not 0 <= a <= b <= 100 or not b or (state=="geschlossen") != (a==0):
            return {}
        name=m[2]
        restricted=state not in ("geschlossen","geöffnet")
        status="geschlossen" if not a else "teilweise geöffnet" if restricted or a<b else "offen"
        classic=skating=None
        if state.startswith("nur "):
            skating="skating" in state
            classic=not skating
        else:
            pattern=r'<a\b[^>]*href="/de/touren/[^"]+"[^>]*>\s*<span[^>]*>\s*'+re.escape(name)+r'\s*</span>\s*</a>\s*</div>\s*<div\b[^>]*class="[^"]*_types[^"]*"[^>]*>(.*?)</div>'
            found=re.findall(pattern,html,re.I|re.S)
            if len(found)==1:
                skating="icon-tourism-cross-country-skating" in found[0]
                classic="icon-tourism-cross-country-classic" in found[0]
                if not skating and not classic: skating=classic=None
        entries.append(dict(name=name,status=status,open_km=a,total_km=b,condition=m[1] if restricted else "",
                            skating=skating,classic=classic))
    if len(entries)!=int(table[3]) or len(set(e["name"] for e in entries))!=len(entries):
        return {}
    fields=trail_group(entries,len(entries))
    if not fields or fields["open_count"]!=int(table[2]):
        return {}
    # Overlapping trails (e.g. the night loop) must not be added together.
    fields.update(count_kind="listed_entries", town=label)
    for tech in ("skating","classic"):
        lengths=[e["open_km"] for e in entries if e[tech] and e["open_km"]]
        if lengths:fields[tech+"_longest_open_km"]=max(lengths)
    return fields


def parse(html, area, now):
    if area.startswith("ges_"):return parse_gesaeuse(text_of(html),area[4:]),None
    if area.startswith("mur_"):return parse_murtal_single(text_of(html),area[4:]),None
    if area=="hebalm_br":return parse_hebalm_hint(text_of(html),now)
    if area in REGIONAL_HEADINGS:
        totals,_=parse_regional_totals(html,area)
        local=tyrol_trails(text_of(html),area)
        # Trust a named row only when it does not contradict a zero regional total.
        if local.get("open_count") and totals and not (totals["regional_classic_open"] or totals["regional_skating_open"]):
            local={}
        return {**totals,**local},None
    if area=='hohentauern_murtal':return parse_hohentauern_murtal(html)
    if area=='ausseerland_list':return parse_ausseerland_pages([html]),None
    if area in TOUR_NAMES:return parse_tour_status(html,area)
    if area=='niederthai_list':return parse_niederthai_pages([html]),None
    if area in ('ramsau_detail','dachstein_detail'):return parse_ramsau_detail(html,area,now)
    if area=='badmitterndorf':return parse_tauplitz(html,now)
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
    if area=="hebalm_klug":
        m=re.search(r"Lifte:\s*(?:geschlossen|geöffnet|offen)\s*\|\s*Loipe:\s*(geschlossen|geöffnet|offen)\s*\|\s*Gipfl-Hitt",t,re.I)
        if m:f.update(local_status="closed" if m[1].lower()=="geschlossen" else "open",local_scope="Kluglifte Hebalm – eigene Betriebsmeldung, nicht das gesamte Langlaufzentrum")
    if area=="trofaiach":
        # Parse only the latest full dated diary entry, not older teasers.
        m=re.search(r"(\d{1,2})\.\s*(Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|\d{1,2}\.)\s*(20\d{2})\s*,?\s*(\d{1,2}):(\d{2})\s*(?:Uhr)?\s*(?:\.{3})?\s*Liebe Langlauffreunde!?\s*(.{0,1500}?)(?=Impressum|Datenschutz|Weiterlesen|$)",t,re.I)
        if m:
            body=m[6]
            # Do not let a subsequent news entry determine this entry's status.
            if re.search(r"\bkein Loipenbetrieb möglich\b|keinen Betrieb auf der Krumpenloipe zu|Loipenbetrieb (?:leider )?nicht möglich|nicht mit der Errichtung der Loipe beginnen|um endlich in Betrieb zu gehen.{0,240}wir starten können|Loipe\s+(?:ist\s+)?(?:leider\s+)?noch nicht (?:in Betrieb|geöffnet)\b|Öffnung der Loipe\s+(?:ist\s+)?(?:somit\s+)?(?:noch\s+)?(?:nicht möglich|nicht möglich geworden|wieder weiter nach hinten gerückt)|Loipe\s+(?:ist\s+)?(?:derzeit\s+)?geschlossen",body,re.I):
                f["status"]="closed"
            elif re.search(r"Loipe\s+(?:ist\s+)?(?:ab heute\s+)?(?:wieder\s+)?(?:in Betrieb|geöffnet)\b",body,re.I) and not re.search(r"\bnicht\b.{0,25}\b(?:in Betrieb|geöffnet)\b",body,re.I):
                f["status"]="open"
            if f:
                months={n:i for i,n in enumerate("januar februar märz april mai juni juli august september oktober november dezember".split(),1)}
                try:
                    month=int(m[2].rstrip(".")) if m[2][0].isdigit() else months[m[2].lower()]
                    stamp=dt.datetime(int(m[3]),month,int(m[1]),int(m[4]),int(m[5]),tzinfo=ZoneInfo("Europe/Vienna")).isoformat()
                except (KeyError,ValueError):stamp=None
    if area=="thal":
        m=re.search(r"Langlaufen auf der Loipe Thal\s+(\d{1,2})\.(\d{1,2})\.(20\d{2})\s+Derzeit kein Langlaufbetrieb auf den Loipen in Thal\b",t,re.I)
        if m:
            try:stamp=dt.datetime(int(m[3]),int(m[2]),int(m[1]),tzinfo=ZoneInfo("Europe/Vienna")).isoformat()
            except ValueError:stamp=None
            f["status"]="closed"
    if area=="teichalm":
        # Site labels a single general snow depth, not necessarily at the trail.
        m=re.search(r"Schneehöhe\s*:?\s*(\d{1,3}(?:[,.]\d+)?)\s*cm\b",t,re.I)
        if m and decimal(m[1])<=500: f["snow_cm"]=decimal(m[1])
    if area=="eisenerz":
        length=re.search(r"STATUS LOIPEN\s*/\s*ROLLERSTRECKE geöffnet (\d{1,2}(?:[,.]\d+)?)\s*km (?:Loipe[n]?|Langlaufloipen) (?:sind|ist) präpariert\b",t,re.I)
        if length and 0<decimal(length[1])<=50:
            f.update(combined_km=decimal(length[1]),status="open")
        # Explicit winter trail statement in the operator's status box,
        # not the summer roller-ski status or the advertised network length.
        m=re.search(r"STATUS\s+LOIPEN\s*/\s*ROLLERSTRECKE\s+geöffnet\s+(\d{1,2}(?:[,.]\d+)?)\s*km\s+Skating\s+und\s+(\d{1,2}(?:[,.]\d+)?)\s*km\s+Klassisch\s+(?:Kunstschneeloipe[^.]{0,150}\b)?präpariert\b",t,re.I)
        if m:
            f.update(skating_km=decimal(m[1]),classic_km=decimal(m[2]),status="open")
            if not (0 < f["skating_km"] <= 50 and 0 < f["classic_km"] <= 50):return {},None
            if "im bereich des biathlonstadions" in m[0].lower():
                # This section may overlap the regular circuits. No network total or count.
                f["trail_entries"]=[dict(name="Kunstschneeloipe am Biathlonstadion",status="offen",
                    open_km=None,total_km=None,classic=True,skating=True,
                    condition=f"Skating {m[1]} km · Klassisch {m[2]} km")]
    if area=="niederthai":
        # The official region summary explicitly names the open distance.
        # It is an aggregate, NOT a per-technique distance.
        regions=re.finditer(r"Region Umhausen\s*[-–]\s*Niederthai\b(.{0,700}?)(?=Region Längenfeld|Mehr erfahren|$)",t,re.I)
        for region in regions:
            m=re.search(r"(\d{1,3}(?:[,.]\d+)?)\s*/\s*(\d{1,3}(?:[,.]\d+)?)\s*km\s+Langlaufloipen\s+geöffnet",region[1],re.I)
            if m and 0<=decimal(m[1])<=decimal(m[2])<=100 and decimal(m[2])>0:
                f.update(combined_km=decimal(m[1]),combined_total_km=decimal(m[2]))
                f["status"]="closed" if decimal(m[1])==0 else "partial" if decimal(m[1])<decimal(m[2]) else "open"
                break
    if area in ("seefeld","leutasch"):
        f.update(parse_plateau(html, t, area))
        if area == "leutasch":
            # The snow station and region-wide totals do not refer to this valley.
            return f, stamp
        # The region's snow report labels its current values immediately
        # before the individual trail sections. Do not treat snowfall date as
        # the report date, nor treat snow at altitude as trail snow.
        snow=re.search(r"Schneebericht\s+Region Seefeld\s+(\d{1,3}(?:[,.]\d+)?)\s*cm\s+Schneehöhe Berg\s+(\d{1,3}(?:[,.]\d+)?)\s*cm\s+Schneehöhe Tal",t,re.I)
        if snow and all(decimal(x)<=500 for x in snow.groups()):
            f.update(snow_mountain_cm=decimal(snow[1]),snow_valley_cm=decimal(snow[2]))
        # Match Loipen, not the neighboring lifts or winter activities.
        m=re.search(r"\b(\d{1,3})\s+von\s+(\d{1,3})\s+(?:Langlauf)?loipen\s+geöffnet\b",t,re.I)
        if m and "trail_entries" not in f and "Leutasch" not in t and 0<=int(m[1])<=int(m[2])<=200 and int(m[2])>0:
            f.update(open_count=int(m[1]),total_count=int(m[2]))
            f["status"]="closed" if int(m[1])==0 else "partial" if int(m[1])<int(m[2]) else "open"
    if area=="ramsau":
        m=re.search(r"\bRamsau am Dachstein\s+(\d{1,2})\s*/\s*(\d{1,2})\s*Details\b",t,re.I)
        if m and 0<=int(m[1])<=int(m[2])<=99 and int(m[2])>0:
            f.update(open_count=int(m[1]),total_count=int(m[2]))
            f["status"]="closed" if int(m[1])==0 else "partial" if int(m[1])<int(m[2]) else "open"
    if area=="tragoess":
        # Explicit notice of postponed season opening, not a generic forecast.
        if re.search(r"LANGLAUF[\s-]*LOIPE\s*:\s*Aufgrund der Wetterlage muss der geplante Loipenstart leider verschoben werden",t,re.I):
            f["status"]="closed"
        m=re.search(r"LANGLAUF[\s-]*LOIPE\s*:\s*(geschlossen|geöffnet|offen|nicht in Betrieb)\b",t,re.I)
        if m:
            f["status"]="closed" if m[1].lower() in ("geschlossen","nicht in betrieb") else "open"
    # Strict explicit aggregates only. Never infer from advertised total network,
    # ski lift status, generic prose, unlabelled table columns or missing rows.
    for key,tech in (("skating_km",r"Skating"),("classic_km",r"Klassisch(?:e[rs]?)?")):
        m=re.search(r"\b"+tech+r"\s*[:–-]?\s*(\d{1,3}(?:[,.]\d+)?)\s*km\s+(?:geöffnet|gespurt|präpariert)\b",t,re.I)
        if m and decimal(m[1])<=250: f[key]=decimal(m[1])
    if not stamp:
        # Undated reported facts may be shown as unverified, never as fresh.
        pass
    return f,stamp


# Secondary editorial reports: only explicit Austrian area totals and publication
# dates. Never infer zero kilometres from an area not mentioned in an article.
XC_INDEX="https://www.xc-ski.de/loipen/loipenbericht/"
XC_SEED=XC_INDEX+"loipenbericht-weiterer-anstieg-der-loipenkilometer-im-alpenraum/"
XC_MONTHS={"januar":1,"februar":2,"märz":3,"april":4,"mai":5,"juni":6,"juli":7,"august":8,"september":9,"oktober":10,"november":11,"dezember":12}
def parse_xc_report(html,now):
    t=text_of(html)
    m=re.search(r"\b(\d{1,2})\.\s*("+"|".join(XC_MONTHS)+r")\s+(20\d{2})\b",t,re.I)
    if not m:return {},None
    try: day=dt.date(int(m[3]),XC_MONTHS[m[2].lower()],int(m[1]))
    except ValueError:return {},None
    if day>dt.datetime.fromisoformat(now).astimezone(ZoneInfo("Europe/Vienna")).date():return {},None
    heading=re.search(r"<h[2-4]\b[^>]*>\s*Österreich\s*</h[2-4]\s*>",html,re.I)
    body=text_of(re.split(r"<h[2-4]\b",html[heading.end():],maxsplit=1,flags=re.I)[0]) if heading else t
    section=re.search(r"\bÖsterreich\s+(.*?)(?:Weitere offene Loipen|Schweiz\b|$)",t,re.I) if not heading else None
    if not heading and not section:return {},None
    body=section[1] if not heading else body
    # Restrict to actual numeric kilometres and known wording in the editorial
    # sentences. Unknown/ambiguous wording remains unparsed.
    patterns={
        "joglland":r"(\d+(?:[,.]\d+)?) Kilometer sind es bereits auf der Jogllandloipe in St\.\s*Jakob im Walde",
        "seefeld":r"Region Seefeld kann (?:inzwischen|ebenfalls|bereits)?\s*(\d+(?:[,.]\d+)?) Kilometer bieten",
        "ramsau":r"In Ramsau am Dachstein sind (?:bereits\s+)?(\d+(?:[,.]\d+)?) Kilometer präpariert",
        "badmitterndorf":r"Auf der Tauplitzalm sind mittlerweile (\d+(?:[,.]\d+)?|elf|neun|zehn|zwölf) Kilometer in Betrieb",
    }
    result={}
    for area,pattern in patterns.items():
        match=re.search(pattern,body,re.I)
        if not match:continue
        km={"elf":11,"neun":9,"zehn":10,"zwölf":12}.get(match[1].lower())
        if km is None:km=decimal(match[1])
        if not 0<km<=250:continue
        if area=="badmitterndorf":
            result[area]={"local_status":"open","local_scope":"Tauplitzalm","local_open_km":km}
        else:result[area]={"combined_km":km,"status":"open"}
    # Report lower bounds separately. A list of towns only supports local activity.
    lower=re.search(r"\bIn Ramsau am Dachstein werden (?:bereits )?über (\d+(?:[,.]\d+)?) Kilometer präpariert\b",body,re.I)
    if lower and 0 < decimal(lower[1]) <= 250:
        result.setdefault("ramsau",{"status":"open","minimum_km":decimal(lower[1])})
    for clause in re.findall(r"\bWeitere Loipen erwarten euch (?:zum Beispiel )?in ([^!?]{1,180}?)(?:\.(?!\s*Jakob)|$)",body,re.I):
        if re.search(r"\b(?:erst|ab|bald|nicht|künftig|morgen|keine|geschlossen|möglicherweise)\b",clause,re.I):
            continue
        if re.search(r"(?:^|,\s*(?:in )?| und in )St\.\s*Jakob im Walde\s*(?:,|und |$)",clause,re.I):
            result.setdefault("joglland",{"local_status":"open","local_scope":"St. Jakob im Walde · keine Angabe zur Streckenlänge"})
        if re.search(r"\bauf der Tauplitzalm$",clause,re.I):
            result.setdefault("badmitterndorf",{"local_status":"open","local_scope":"Tauplitzalm"})
    return result,day.isoformat()
def collect_xc(now,old):
    # First discover article URLs, then verify the dates in each article itself.
    urls=[XC_SEED]
    try:
        if not allowed(XC_INDEX):raise ValueError("robots.txt disallows access")
        html=request(XC_INDEX)
        for href in re.findall(r'href=["\x27]([^"\x27]+)["\x27]',html,re.I):
            url=urljoin(XC_INDEX,href).split("?")[0].split("#")[0]
            if re.fullmatch(re.escape(XC_INDEX)+r"loipenbericht-[a-z0-9-]+/",url) and url not in urls:urls.append(url)
    except Exception as e:print("xc-ski index",type(e).__name__,file=sys.stderr)
    found={}
    for url in urls[:5]:
        try:
            if not allowed(url):
                print("xc-ski robots excludes",url,file=sys.stderr);continue
            fields,stamp=parse_xc_report(request(url),now)
            print("xc-ski article",url,stamp,sorted(fields),file=sys.stderr)
            for area,f in fields.items():
                if area not in found or stamp>found[area]["report_at"]:
                    found[area]={"source":"xc_ski","url":url,"report_at":stamp,"retrieved_at":now,"attempted_at":now,"fetch_status":"ok","fields":f}
        except Exception as e:print("xc-ski report",type(e).__name__,file=sys.stderr)
    for area in ("joglland","seefeld","ramsau","badmitterndorf"):
        prior=next((s for s in old.get(area,{}).get("sources",[]) if s.get("source")=="xc_ski" and s.get("fields")),None)
        if prior and (area not in found or prior.get("report_at","")>found[area]["report_at"]):
            found[area]=dict(prior,attempted_at=now,fetch_status="unavailable")
    return found
def selftest_xc():
    html="<h1>Loipenbericht</h1><p>Mario - 9. Dezember 2026</p><h2>Österreich</h2><p>Die Region Seefeld kann inzwischen 21 Kilometer bieten. In Ramsau am Dachstein sind 11,5 Kilometer präpariert. Sogar 27 Kilometer sind es bereits auf der Jogllandloipe in St. Jakob im Walde. Auf der Tauplitzalm sind mittlerweile 11 Kilometer in Betrieb.</p><h2>Schweiz</h2>"
    now="2026-12-12T14:00:00+00:00"
    f,d=parse_xc_report(html,now)
    assert d=="2026-12-09" and f["joglland"]["combined_km"]==27 and f["seefeld"]["combined_km"]==21 and f["ramsau"]["combined_km"]==11.5
    assert f["badmitterndorf"]["local_open_km"]==11 and "combined_km" not in f["badmitterndorf"]
    assert parse_xc_report(html.replace("9. Dezember","19. Dezember"),now)==({},None)
    assert parse_xc_report(html.replace("9. Dezember 2026","undatiert"),now)==({},None)
    assert parse_xc_report(html.replace("Österreich","Deutschland"),now)==({},None)
    fixture="<p>16. Dezember 2026</p><h2>Österreich</h2><p>In Ramsau am Dachstein werden bereits über 70 Kilometer präpariert. Weitere Loipen erwarten euch zum Beispiel in St. Jakob im Walde, in Sportgastein und auf der Tauplitzalm.</p>"
    checked="2026-12-16T19:00:00+00:00"
    data,_=parse_xc_report(fixture,checked)
    assert data["joglland"]["local_status"]=="open" and not data["joglland"].get("combined_km")
    assert data["ramsau"]=={"minimum_km":70,"status":"open"}
    assert data["badmitterndorf"]["local_scope"]=="Tauplitzalm"
    linked=fixture.replace("St. Jakob im Walde,", "<a>St. Jakob im Walde</a>,")
    assert parse_xc_report(linked,checked)[0]["joglland"]["local_status"]=="open"
    assert not parse_xc_report(fixture.replace("über","knapp").replace("Walde,","Walde erst morgen,"),checked)[0]
    diary="16. Dezember 2026, 7:00 Uhr Liebe Langlauffreunde! "
    for line in ("Es ist leider kein Loipenbetrieb möglich.","Die Loipe ist noch nicht geöffnet."):
        f,d=parse(diary+line,"trofaiach",checked)
        assert f["status"]=="closed" and d=="2026-12-16T07:00:00+01:00"
    winter="STATUS LOIPEN / ROLLERSTRECKE geöffnet 12,0 km Skating und 12,0 km Klassisch präpariert."
    assert parse(winter,"eisenerz",checked)==({"skating_km":12,"classic_km":12,"status":"open"},None)
    assert parse(winter.replace("präpariert","nicht präpariert"),"eisenerz",checked)==({},None)
    print("XC-Ski, area bounds, Trofaiach and Eisenerz tests passed")

def combine_tours(row, now):
    """Combine explicit badges from this run only. Never advance the diary timestamp."""
    area=row["id"]
    if area not in ("teichalm","trofaiach"):return
    fresh={s["url"]:s for s in row["sources"]
           if s.get("retrieved_at")==now and s.get("fetch_status")=="ok"}
    def tour(key):
        url=next(u for a,u,k in EXTRA_SOURCES if k==key)
        return fresh.get(url,{}).get("fields",{}).get("local_status")
    if area=="teichalm":
        keys=("teichalm_hochmoor","teichalm_sommeralm")
        labels={"closed":"geschlossen","open":"offen","partial":"teilweise geöffnet"}
        states=[tour(k) for k in keys]
        if not all(s in labels for s in states):return
        count=sum(s!="closed" for s in states)
        entries=[dict(name=TOUR_NAMES[k],status=labels[s],open_km=0 if s=="closed" else None,
                      classic=True,skating=True) for k,s in zip(keys,states)]
        fields=dict(status="closed" if not count else "open" if states==["open","open"] else "partial",
                    open_count=count,total_count=2,count_kind="listed_entries",trail_entries=entries)
        if not count:fields["combined_km"]=0
        row["sources"].append(dict(source="operator",url="https://www.teichalmlifte.at/langlauf-loipe",
            retrieved_at=now,report_at=None,attempted_at=now,fetch_status="ok",fields=fields,
            snapshot_note="Beide Almenland-Loipen laut Streckenmeldungen von Steiermark Tourismus. Teilöffnungen zählen mit."))
    else:
        diary=fresh.get(SOURCES[area],{})
        if tour("trofaiach_krumpen")!="closed" or diary.get("fields",{}).get("status")!="closed":return
        try:
            age=dt.datetime.fromisoformat(now)-dt.datetime.fromisoformat(diary["report_at"])
        except (ValueError,TypeError,KeyError):return
        if not dt.timedelta(0)<=age<=dt.timedelta(days=7):return
        # The tour badge alone cannot exclude a separate training loop.
        portal=next(s for s in fresh.values() if s["url"].endswith("_tour_1580312"))
        portal["fields"]={"status":"closed","confirmed_by":diary["report_at"]}
        portal["snapshot_note"]="Krumpen Loipe geschlossen laut Tourenportal. Betreiber bestätigt die Sperre im Tagebuch vom "+diary["report_at"][:10]+"."

def collect(now):
    robots_for.cache_clear()
    rows=[]
    try: previous=json.loads(OUT.read_text(encoding="utf-8"))
    except (OSError,ValueError): previous={}
    sleds=collect_sleds(previous.get("sledding",{}),request,allowed)
    old={x.get("id"):x for x in previous.get("areas",[])}
    cache={}
    for area,url in SOURCES.items():
        src={"source":"operator","url":url,"retrieved_at":now,"report_at":None,"fields":{}}
        try:
            if not allowed(url): raise ValueError("robots.txt disallows access")
            html=request(url)
            if area=="seefeld":cache[url]=html
            if area=="trofaiach":
                # First diary link is the latest published update on the operator homepage.
                links=re.findall(r'<a\b[^>]*href="(/tagebuch/[^"]+)"',html,re.I)
                if links:
                    article=urljoin(url,links[0])
                    if urlsplit(article).hostname==urlsplit(url).hostname and allowed(article):
                        html=request(article)
                        src["report_url"]=article
            f,stamp=parse(html,area,now)
            if area=="trofaiach" and not f and "report_url" in src:
                # The article title is sometimes missing in the body. Use only a
                # complete date/time from the same official diary URL.
                path=urlsplit(src["report_url"]).path
                day=re.fullmatch(r"/tagebuch/(\d{1,2})-([a-zäöü]+|\d{1,2})-(20\d\d)-(\d\d)-(\d\d)-uhr/?",path)
                if day and "Liebe Langlauffreunde" in text_of(html):
                    month=day[2]+("." if day[2].isdigit() else "")
                    title=f"{day[1]}. {month} {day[3]}, {day[4]}:{day[5]} Uhr "
                    f,stamp=parse(title+"Liebe Langlauffreunde"+text_of(html).split("Liebe Langlauffreunde",1)[1],area,now)
            src.update(fields=f,report_at=stamp,fetch_status="ok" if f else "no_explicit_values")
        except Exception as e:
            src["fetch_status"]="unavailable"
            print(area,type(e).__name__,str(e)[:150],file=sys.stderr)
        # On failure, retain last useful source facts with their original report
        # and retrieval times; label the most recent attempt separately.
        prior=next((x for x in old.get(area,{}).get("sources",[]) if x.get("source")=="operator" and x.get("url")==url and x.get("fields")),None)
        if area=="seefeld" and prior and prior["fields"].get("town")!="Seefeld":
            prior=None
        if not src["fields"] and prior:
            src=dict(prior,fetch_status=src["fetch_status"],attempted_at=now)
        else:
            src["attempted_at"]=now
        rows.append({"id":area,"sources":[src]})
    # Each source remains independent, with URL-specific retained data.
    for area,url,adapter in EXTRA_SOURCES:
        row=next((x for x in rows if x["id"]==area),None)
        if row is None:
            row={"id":area,"sources":[]};rows.append(row)
        src={"source":"operator","url":url,"retrieved_at":None,"report_at":None,"fields":{},"attempted_at":now}
        try:
            if url not in cache:
                if not allowed(url):raise ValueError("robots.txt disallows access")
                cache[url]=request(url)
            if adapter=="ausseerland_list":
                pages=[cache[url]]
                if 'data-page="2"' in cache[url] and allowed(url+"?page=2"):
                    pages.append(request(url+"?page=2"))
                f,stamp=parse_ausseerland_pages(pages),None
            elif adapter=="osttirol_list":
                pages=[cache[url]]
                for n in (4,5,6,7):
                    link=url.replace("listpos=1",f"listpos={n}")
                    try:
                        if allowed(link):pages.append(request(link))
                    except urllib.error.HTTPError as e:
                        if e.code in (401,403,429):break
                    except Exception as e:print("Osttirol",n,type(e).__name__)
                f,stamp=parse_osttirol_pages(pages),None
                print("Osttirol local trails",len(f.get("trail_entries",[])))
            elif adapter=="niederthai_list":
                pages=[cache[url]]
                for n in (2,3,4):
                    next_url=url.replace("listpos=1",f"listpos={n}")
                    try:
                        if allowed(next_url):pages.append(request(next_url))
                    except Exception as e:print("niederthai page",n,type(e).__name__)
                f,stamp=parse_niederthai_pages(pages),None
            else:
                f,stamp=parse(cache[url],adapter,now)
            src.update(fields=f,report_at=stamp,retrieved_at=now,fetch_status="ok" if f else "no_explicit_values")
        except Exception as e:
            src["fetch_status"]="unavailable";print(adapter,type(e).__name__,str(e)[:150],file=sys.stderr)
        prior=next((x for x in old.get(area,{}).get("sources",[]) if x.get("url")==url and x.get("fields")),None)
        if not src["fields"] and prior:src=dict(prior,fetch_status=src["fetch_status"],attempted_at=now)
        if adapter=="hohentauern_murtal" or adapter in REGIONAL_HEADINGS:src["source"]="regional_portal"
        if adapter=="hebalm_br":src["source"]="br_hint"
        if adapter.startswith(("mur_","ges_","portal_")) or adapter in ("hebalm_br","leutasch"):
            print(adapter,src["fetch_status"],len(src["fields"].get("trail_entries",[])))
        row["sources"].append(src)
    for row in rows:
        combine_tours(row,now)
        # Prefer the official tourist board for the local list. Regional totals
        # can still be displayed separately, without mixing duplicate routes.
        if row["id"]=="osttirol" and any(s["source"]=="operator" and s["fetch_status"]=="ok" and s["fields"].get("trail_entries") for s in row["sources"]):
            for source in row["sources"]:
                if source["source"]=="regional_portal":
                    source["fields"]={k:v for k,v in source["fields"].items() if k.startswith("regional_")}
                    if not source["fields"]:source["fetch_status"]="no_explicit_values"
    xc=collect_xc(now,old)
    for row in rows:
        # XC-Ski reports the whole plateau, not the municipality of Seefeld.
        if row["id"] in xc and row["id"]!="seefeld":row["sources"].append(xc[row["id"]])
    bf=collect_bf(now,request,allowed,old)
    for row in rows:
        if row["id"] in bf:row["sources"].append(bf[row["id"]])
    return {"schema_version":1,"updated_at":now,"areas":rows,"sledding":sleds}

def selftest():
    example = "<h2>Langlaufloipen in Seefeld</h2> Klassisch: 24/152.5km gespurt - 10/39 geöffnet Skating: 36,9/147.5km gespurt - 10/38 geöffnet"
    regional, stamp = parse_regional_totals(example, "portal_seefeld")
    assert regional["regional_skating_km"] == 36.9 and regional["regional_classic_km"] == 24
    for key, (_, heading, scope) in TIROL_REPORTS.items():
        data, date = parse_regional_totals(example.replace("Langlaufloipen in Seefeld", heading), "portal_"+key)
        assert data["regional_scope"] == scope and date is None and "status" not in data
    assert stamp is None and "status" not in regional and "combined_km" not in regional
    lech = example.replace("Langlaufloipen in Seefeld", "Langlaufloipen im Lechtal")
    repeated = "<p>Langlaufloipen im Lechtal</p>" + lech
    assert parse_regional_totals(repeated, "portal_lechtal")[0]["regional_classic_km"] == 24
    assert not parse_regional_totals(lech+lech, "portal_lechtal")[0]
    assert not parse_regional_totals(lech.replace("Klassisch:", "<h2>Andere Region</h2>Klassisch:"), "portal_lechtal")[0]
    assert parse_regional_totals(example, "portal_schladming") == ({}, None)
    for invalid in ("0/39", "40/39"):
        assert not parse_regional_totals(example.replace("10/39", invalid), "portal_seefeld")[0]
    assert not parse_regional_totals(example.replace("24/152", "201/152"), "portal_seefeld")[0]
    th="<h2>Langlaufloipen im Tannheimer Tal</h2> Geöffnet Beschneite Loipe Leicht Klassisch 1 / 1.75km Skating 1 / 1.75km Geschlossen Rundloipe Grän Mittel Klassisch 0 / 4km"
    local=tyrol_trails(text_of(th),"portal_tannheim")
    assert local["open_count"]==1 and local["total_count"]==2 and "combined_km" not in local
    assert any(e["status"]=="teilweise geöffnet" for e in local["trail_entries"])
    assert not tyrol_trails(text_of(th),"portal_lechtal")
    assert not tyrol_trails(text_of(th.replace("1 / 1.75","2 / 1.75")),"portal_tannheim").get("local_status")
    assert not tyrol_trails(text_of(th.replace("Geöffnet","Geschlossen")),"portal_tannheim").get("local_status")
    assert not tyrol_trails("Langlaufloipen im PillerseeTal Geöffnet Brixen Mittel Skating 3 / 3km","portal_pillerseetal")
    ost="Osttirol Schwalenrunde Öffnungszeiten: Geöffnet Schwierigkeit: mittelschwierig Länge: 4,1 km"
    ol=parse_osttirol_pages([ost,"Osttirol Obertilliach - Dorfrunde gesperrt leicht 400 m"])
    assert ol["open_count"]==1 and ol["total_count"]==2 and ol["trail_entries"][0]["open_km"] is None
    assert "status" not in ol and "combined_km" not in ol
    assert not parse_osttirol_pages([ost,ost.replace("Geöffnet","gesperrt")])
    assert not parse_osttirol_pages([ost.replace("Osttirol","Seefeld")])
    print("Regional scope and distance checks passed")
    test_cards='<section class="tour-teaser"><span>Geöffnet</span><h3>Testloipe</h3><div>Strecke 6,0 km Dauer 1:40 h Start Bad Mitterndorf Schwierigkeit mittel</div></section><section class="tour-teaser"><span>Geschlossen</span><h3>Andere</h3><div>Strecke 2 km Start Altaussee Schwierigkeit leicht</div></section>'
    result=parse_ausseerland_pages([test_cards,test_cards])
    assert result["open_count"]==result["total_count"]==1 and result["trail_entries"][0]["open_km"] is None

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
    f,_=parse("<p>Ramsau am Dachstein 4 / 25 Details</p>","ramsau",now)
    assert f=={"open_count":4,"total_count":25,"status":"partial"}
    assert parse("<p>Ramsau am Dachstein 99 / 25 Details</p>","ramsau",now)[0]=={}
    assert parse("<p>LANGLAUF-LOIPE: geschlossen</p>","tragoess",now)[0]=={"status":"closed"}
    assert parse("<p>LANGLAUF-LOIPE: bei genügend Schnee geöffnet</p>","tragoess",now)[0]=={}
    stadium="<p>STATUS LOIPEN / ROLLERSTRECKE geöffnet 2 km Skating und 1 km Klassisch Kunstschneeloipe im Bereich des Biathlonstadions präpariert.</p>"
    f,_=parse(stadium,"eisenerz",now)
    assert f["skating_km"]==2 and f["classic_km"]==1 and f["status"]=="open"
    assert f["trail_entries"][0]["name"]=="Kunstschneeloipe am Biathlonstadion"
    assert "trail_entries" not in parse(stadium.replace("im Bereich des Biathlonstadions","am Parkplatz"),"eisenerz",now)[0]
    assert parse("<p>STATUS LOIPEN / ROLLERSTRECKE geöffnet Skirollerstrecke und Biathlonanlage geöffnet</p>","eisenerz",now)[0]=={}
    f,_=parse("<div>Region Umhausen - Niederthai 0 / 3 Lifte geöffnet 0 / 4 km Pisten geöffnet 8,5 / 14,3 km Langlaufloipen geöffnet Mehr erfahren Region Längenfeld 40 / 40 km Langlaufloipen geöffnet</div>","niederthai",now)
    assert f=={"combined_km":8.5,"combined_total_km":14.3,"status":"partial"}
    assert parse("<div>Region Umhausen - Niederthai 0 / 3 Lifte geöffnet Mehr erfahren Region Längenfeld 40 / 40 km Langlaufloipen geöffnet</div>","niederthai",now)[0]=={}
    assert parse("<p>3 von 15 Loipen geöffnet. 0 von 6 Anlagen geöffnet.</p>","seefeld",now)[0]=={"open_count":3,"total_count":15,"status":"partial"}
    assert parse("<p>0 von 6 Anlagen geöffnet</p>","seefeld",now)[0]=={}
    assert parse("<p>LANGLAUF-LOIPE: Aufgrund der Wetterlage muss der geplante Loipenstart leider verschoben werden.</p>","tragoess",now)[0]=={"status":"closed"}
    assert parse("<p>Schneebericht Region Seefeld 3 cm Schneehöhe Berg 0 cm Schneehöhe Tal 0 cm Neuschnee 19.11.2026 Letzter Schneefall</p>","seefeld",now)[0]=={"snow_mountain_cm":3.0,"snow_valley_cm":0.0}
    assert parse("<p>Region Umhausen - Niederthai Menü Mehr erfahren Region Umhausen - Niederthai 6 / 14,3 km Langlaufloipen geöffnet Mehr erfahren</p>","niederthai",now)[0]["combined_km"]==6
    def row(name,icon):
        return f'<table class="tab_object_2_cols"><tr><td><img src="https://sdds4.intermaps.com/icons/status_icon_set_6/{icon}.png" </td><td class="td_icon_text_v3">{name}</td></tr></table>'
    cap=lambda name:f'<td class="td_caption_v2">{name}</td>'
    report='<p>Die Tauplitz Bergbahnen GmbH</p><b class="last_update_2">11 Dezember 2026 9:15:00</b>'+cap("Lifte")+row("Skilift","169")+cap("Langlaufloipen")+row("Loipe A","169")+row("Loipe B","94")+row("new object by Tauplitz","94")+cap("Legende")+row("offen","169")+row("geschlossen","94")
    f,t=parse(report,"badmitterndorf",now)
    assert f=={"open_count":1,"total_count":2,"count_kind":"listed_entries"} and t.startswith("2026-12-11T09:15")
    assert parse(report.replace(row("Loipe A","169"),row("Loipe A","999")),"badmitterndorf",now)[0]=={}
    assert parse(report.replace(cap("Langlaufloipen"),cap("Pisten")),"badmitterndorf",now)[0]=={}
    assert parse(report.replace(row("Loipe A","169"),row("Loipe A","94")),"badmitterndorf",now)[0]["open_count"]==0
    f,d=parse("<h1>Langlaufen auf der Loipe Thal</h1><p>27.11.2026 Derzeit kein Langlaufbetrieb auf den Loipen in Thal.</p>","thal",now)
    assert f=={"status":"closed"} and d.startswith("2026-11-27")
    assert parse("<p>Derzeit kein Langlaufbetrieb auf den Loipen in Thal.</p>","thal",now)[0]=={}
    def detailrow(name,icon,cond,length,total):
        return f'<div><div><span class="object_name"><img src="./images/icon_set/{icon}.png"><img src="./images/icon_set/classic_red.png"><img src="./images/icon_set/skating_red.png">{name}</span><span>{cond}</span></div><div><span>{length} von {total} km geöffnet</span></div></div>'
    report='<h1>Winterbericht Ramsau am Dachstein</h1><i>Letzte Aktualisierung: 11.12.2026 08:46</i><div class="col-md-12 cols-2 loipen">'+detailrow("Ramsauer Gletscherloipe am Dachstein","169","gut",5,5)+detailrow("Hallstätter Gletscherloipe am Dachstein","94","keine Meldung",0,10)+'</div>Legende <img src="./images/icon_set/169.png" /> offen <img src="./images/icon_set/94.png" /> geschlossen'
    f,d=parse(report,"dachstein_detail",now)
    assert f["open_count"]==1 and f["total_count"]==2 and f["skating_longest_open_km"]==5 and "skating_km" not in f
    assert parse(report,"ramsau_detail",now)[0]=={}
    assert parse(report.replace("geschlossen","unbekannt"),"dachstein_detail",now)[0]=={}
    sample="<p>Seefeld Status Titel Typ Schwierigkeit Länge Geöffnet A1 - Loipe Leicht 3,10 km / 3,10 km 1 von 1 Anlagen geöffnet Legende: Geöffnet Klassisch Skating Leutasch Status Titel Typ Schwierigkeit Länge Teilgeöffnet A2 - Loipe Mittel 500 m / 2 km 1 von 1 Anlagen geöffnet Legende: Geöffnet Klassisch Skating Mösern - Buchen - Scharnitz - Reith Status Titel Typ Schwierigkeit Länge Geschlossen B6 - Loipe Schwer 0 m / 500 m 0 von 1 Anlagen geöffnet Legende: Geschlossen Klassisch Skating Übungsgelände Status Titel Typ Schwierigkeit Länge</p>"
    f,_=parse(sample,"seefeld",now)
    assert f["open_count"]==1 and f["total_count"]==1 and f["trail_entries"][0]["skating"] is None
    local=parse(sample,"leutasch",now)[0]
    assert local["town"]=="Leutasch" and local["trail_entries"][0]["open_km"]==0.5
    assert "combined_km" not in local and local["status"]=="partial"
    limited=sample.replace("Teilgeöffnet","Eingeschränkt").replace("Geöffnet A1","Nur Skatingspur geöffnet A1")
    assert parse(limited,"seefeld",now)[0]["trail_entries"][0]["classic"] is False
    assert parse(limited,"leutasch",now)[0]["trail_entries"][0]["condition"]=="Eingeschränkt"
    assert not parse(sample.replace("Teilgeöffnet","Geschlossen"),"leutasch",now)[0]
    assert not parse(sample.replace("Leutasch Status","Andere Status"),"leutasch",now)[0]
    assert parse(sample.replace("1 von 1","2 von 1",1),"leutasch",now)[0]==local
    assert parse("STATUS LOIPEN / ROLLERSTRECKE geöffnet 12 km Loipe sind präpariert.", "eisenerz",now)[0]["combined_km"]==12
    assert not parse("STATUS LOIPEN / ROLLERSTRECKE geöffnet 12 km Rollerstrecke sind präpariert.", "eisenerz",now)[0]
    assert "trail_entries" not in parse(sample.replace("1 von 1 Anlagen geöffnet","2 von 1 Anlagen geöffnet",1),"seefeld",now)[0]
    f,d=parse("<h1>11. Dezember 2026, 07:30 Uhr</h1><p>Liebe Langlauffreunde! Die Loipe ist leider noch nicht in Betrieb.</p><p>Impressum</p>","trofaiach",now)
    assert f=={"status":"closed"} and d.startswith("2026-12-11T07:30")
    assert parse("<h1>11. Dezember 2026, 07:30 Uhr</h1><p>Liebe Langlauffreunde! Leider ist die Öffnung der Loipe somit ... Weiterlesen</p>","trofaiach",now)[0]=={}
    f=parse_niederthai_pages(["<p>Biathlon Loipe - Umhausen-Niederthai Öffnungszeiten: Geöffnet Schwierigkeit: mittelschwierig Länge: 1,1 km Dauer: 0:15 h Höhenmeter bergauf: 14 m : Stil: klassisch Zur Loipe</p>"])
    assert f["open_count"]==1 and f["trail_entries"][0]["open_km"] is None and f["trail_entries"][0]["skating"] is None
    assert parse_niederthai_pages(["<p>Loipe Ochsengarten Öffnungszeiten: Geöffnet Schwierigkeit: schwierig Länge: 4,9 km Dauer: 1:00 h Höhenmeter bergauf: 87 m : Stil: klassisch</p>"])=={}
    f,d=parse("<h1>11. Dezember 2026, 07:30 Uhr</h1><p>Liebe Langlauffreunde! Leider ist die Öffnung der Loipe somit wieder weiter nach hinten gerückt!</p>","trofaiach",now)
    assert f=={"status":"closed"} and d.startswith("2026-12-11")
    f,_=parse("<p>Lifte: geschlossen | Loipe: geschlossen | Gipfl-Hitt'n: geschlossen</p>","hebalm_klug",now)
    assert f["local_status"]=="closed" and "status" not in f
    assert parse("<p>Lifte: geschlossen | Gipfl-Hitt'n: geschlossen</p>","hebalm_klug",now)[0]=={}
    f,d=parse("<p>Zurück zur Übersicht Geschlossen Schilanglauf Hohentauern Eigenschaften Technik Kondition Tour in Zahlen Strecke 14,4 km</p>","hohentauern",now)
    assert f["local_status"]=="closed" and "status" not in f and d is None
    assert parse("<p>Zurück zur Übersicht Schilanglauf Hohentauern Eigenschaften Technik Kondition Tour in Zahlen Strecke 14,4 km</p>","hohentauern",now)[0]=={}
    assert parse("<p>Zurück zur Übersicht Geöffnet Kunstschneeloipe am Kulm Eigenschaften Technik</p>","kulm_tour",now)[0]["local_status"]=="open"
    assert parse("<p>Geschlossen Restaurant Zurück zur Übersicht Hebalm Runde Eigenschaften</p>","hebalm_tour",now)[0]=={}
    assert parse("<p>Zurück zur Übersicht Teilweise geöffnet Verbindungsloipe V1 Tour in Zahlen</p>","v1_tour",now)[0]["local_status"]=="partial"

    murtal="<h1>Loipen & Loipenbericht</h1><h2>Langlaufloipen im Murtal</h2> Klassisch: 6.85/56.55km gespurt - 2/12 geöffnet Skating: 6.85/39.35km gespurt - 2/11 geöffnet Geöffnet Sportloipe Schwer Klassisch 1.65 / 1.65km Skating 1.65 / 1.65km Geschlossen Tauernloipe Leicht Seehöhe 1207 - 1248 hm | Höhenmeter 29 hm Klassisch 0 / 6.8km Skating 0 / 6.8km Zentralloipe Mittel Seehöhe 1218 - 1243 hm | Höhenmeter 10 hm Klassisch 0 / 2.3km Skating 0 / 2.3km Sportloipe Schwer Seehöhe 1194 - 1227 hm | Höhenmeter 7 hm Klassisch 0 / 1.9km Skating 0 / 1.9km Hotels für deinen Wintersport-Urlaub"
    f,d=parse_hohentauern_murtal(murtal)
    assert f["open_count"]==0 and f["total_count"]==3 and f["local_status"]=="closed" and "status" not in f and d is None
    f,_=parse_hohentauern_murtal(murtal.replace("1194 - 1227","1000 - 1200"))
    assert f["total_count"]==2 and "local_status" not in f
    assert parse_hohentauern_murtal("Geöffnet Sportloipe Schwer Klassisch 1.65 / 1.65km")==({},None)
    print("3 Murtal portal parser tests passed")
    def tours(area, states):
        sources=[]
        for a,url,k in EXTRA_SOURCES:
            if k not in states:continue
            f,_=parse("Zurück zur Übersicht <img> "+states[k]+" <h1>"+TOUR_NAMES[k]+"</h1> Eigenschaften",k,now)
            sources.append(dict(url=url,fields=f,fetch_status="ok",retrieved_at=now))
        return dict(id=area,sources=sources)
    checked="2026-12-13T10:00:00+00:00"
    now=checked
    for second,expected in [("Geschlossen",0),("Teilweise geöffnet",1),("Geöffnet",1),("",None)]:
        row=tours("teichalm",dict(teichalm_hochmoor="Geschlossen",teichalm_sommeralm=second))
        combine_tours(row,checked)
        assert row["sources"][-1]["fields"].get("open_count")==expected
        if expected is not None:assert len(row["sources"][-1]["fields"]["trail_entries"])==2
    row=tours("teichalm",dict(teichalm_hochmoor="Geschlossen",teichalm_sommeralm="Geschlossen"))
    row["sources"][0]["fetch_status"]="unavailable"
    combine_tours(row,checked)
    assert len(row["sources"])==2
    for status,date,expected in [("closed","2026-12-11",True),("open","2026-12-11",False),("closed","2026-12-01",False)]:
        row=tours("trofaiach",dict(trofaiach_krumpen="Geschlossen"))
        row["sources"].append(dict(url=SOURCES["trofaiach"],fields={"status":status},report_at=date+"T07:30:00+01:00",retrieved_at=checked,fetch_status="ok"))
        combine_tours(row,checked)
        assert (row["sources"][0]["fields"].get("status")=="closed")==expected
    print("Operator tests including tour coverage and dated diary checks passed")
if __name__=="__main__":
    selftest()
    selftest_bf()
    test_sleds()
    test_styria()
    selftest_xc()
    if "--test" not in sys.argv:
        now=dt.datetime.now(dt.timezone.utc).isoformat()
        data=collect(now)
        OUT.parent.mkdir(parents=True,exist_ok=True)
        OUT.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
