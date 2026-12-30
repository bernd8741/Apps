"""Innsbruck and Graz Hbf -> public parking. Independent of user locations and XC reports.
Parking & route facts: individual Winterrodeln.org pages (GNU FDL 1.2).
Distances and times: OSRM / OpenStreetMap contributors (ODbL).
"""
import datetime as dt
import json
import re
from html.parser import HTMLParser
from zoneinfo import ZoneInfo

# Stable ID, page, car park lat/lon, metres, elevation range, walk minutes, lift, light, rental
CANDIDATES = [
    [123,"Birgitzer Alm (vom Adelshof)",47.217809,11.294321,3200,"1370-1808",90,0,0,0],
    [124,"Birgitzer Alm (von Birgitz)",47.236189,11.301471,6900,"880-1808",180,0,0,0],
    [125,"Glungezer",47.256518,11.53505,3682,"1542-2054",0,1,0,1],
    [126,"Götzner Alm",47.230342,11.308892,2967,"1088-1542",90,0,0,0],
    [127,"Kemater Alm",47.22589,11.253803,5700,"1000-1673",120,0,0,1],
    [128,"Mutterer Alm - Familienrodelbahn",47.22177,11.370283,2720,"1245-1608",60,1,0,1],
    [129,"Mutterer Alm - Sportrodelbahn",47.22177,11.370283,4350,"958-1608",120,1,0,1],
    [130,"Pleisenhütte Axamer Lizum",47.198684,11.302917,2000,"1555-1808",50,0,0,1],
    [131,"Rinner Alm",47.248297,11.504663,3720,"960-1394",70,0,1,0],
    [132,"Rumer Alm",47.291955,11.442805,3900,"740-1243",90,0,0,1],
    [133,"Scheipenhof",47.218539,11.374602,1472,"940-1139",30,0,0,0],
    [135,"Völs - Burgruine Vellenberg",47.251351,11.3275,1400,"635-809",35,0,0,0],
    [141,"Auffangalm - Bichlhof",47.10393,11.278803,4800,"1158-1620",100,0,0,1],
    [142,"Brandstatt Alm",47.116256,11.249898,3510,"1360-1780",75,0,0,1],
    [143,"Elfer (Neustift)",47.111464,11.312107,6600,"993-1820",120,1,1,1],
    [144,"Elfer (Pinnistal)",47.111464,11.312107,6190,"1030-1820",125,1,1,1],
    [145,"Gleinserhöfe",47.183282,11.406966,2630,"1040-1410",65,0,1,1],
    [146,"Mieders",47.164,11.38004,6000,"960-1600",0,1,0,1],
    [147,"Milderaun (Milders)",47.10393,11.278803,5250,"1106-1664",105,0,0,1],
    [148,"Milderaun (Oberegg)",47.085397,11.270334,4100,"1159-1664",90,0,0,1],
    [149,"Pinnistal",47.122011,11.326826,5350,"1035-1490",120,0,0,0],
    [151,"Waldrastsattel",47.164,11.38004,1400,"1565-1685",50,0,0,1],
    [156,"Bergeralm",47.09005,11.460517,5000,"1063-1577",90,1,1,0],
    [159,"Maria Waldrast",47.135894,11.437681,3610,"1160-1638",75,0,1,1],
    [160,"Meißner Haus",47.186933,11.439818,4970,"1080-1720",105,0,0,0],
    [161,"Naviser Hütte",47.136833,11.553442,2920,"1400-1787",60,0,0,0],
    [162,"Nösslachhütte",47.051405,11.471987,1580,"1440-1604",30,0,0,0],
    [163,"Obernberger See",47.006641,11.40203,1465,"1438-1591",35,0,1,1],
    [164,"Patscher Alm",47.212772,11.417606,4850,"1052-1698",120,0,0,0],
    [165,"Peeralm",47.142,11.5537,1460,"1530-1673",30,0,0,0],
    [166,"Sattelberg",47.025598,11.46197,3600,"1368-1650",80,0,0,1],
    [167,"Stöckl Alm",47.136833,11.553442,3750,"1400-1882",85,0,0,0],
    [168,"Trins",47.078336,11.413424,1000,"1190-1290",30,0,0,0],
    [172,"Hoher Sattel",47.382189,11.172149,2500,"1110-1495",75,0,0,0],
    [173,"Hämmermoosalm",47.365382,11.093558,2000,"1250-1417",40,0,0,0],
    [174,"Katzenkopf",47.365323,11.164234,2000,"1120-1360",50,1,1,1],
    [175,"Kreidegraben",47.383785,11.272721,2000,"996-1226",45,0,0,1],
    [176,"Mühlberg",47.383089,11.255578,2500,"993-1307",60,0,0,0],
    [177,"Rauthhütte",47.357027,11.123074,3000,"1170-1605",80,0,0,0],
    [178,"Reither Joch Alm",47.330335,11.200232,2500,"1210-1500",60,0,0,0],
    [184,"Brunntal",47.273397,11.253865,4300,"657-1140",90,0,0,0],
    [185,"Feldringalm",47.231175,10.927504,2130,"1690-1888",45,0,0,1],
    [186,"Finstertaler Speicher",47.21115,11.015333,2500,"1975-2145",50,0,1,1],
    [187,"Fotsch (Bergheim)",47.203081,11.219921,3720,"1092-1464",60,0,0,0],
    [189,"Gleirschalm",47.201107,11.100918,1600,"1515-1666",30,0,1,1],
    [190,"Juifenalm",47.171528,11.144047,4580,"1430-2022",105,0,0,0],
    [191,"Lehnberghaus",47.31241,10.903155,3380,"1150-1554",60,0,0,1],
    [192,"Neder Gries im Sellrain",47.194311,11.154476,1500,"1240-1375",30,0,0,1],
    [193,"Praxmar",47.14955,11.13344,4700,"1669-2148",100,0,0,1],
    [194,"Rangger Köpfl",47.246063,11.238347,7940,"856-1808",180,1,1,1],
    [195,"Simmeringalm",47.293429,10.913186,6400,"1051-1813",140,0,0,0],
    [200,"Horlachtal",47.128333,10.967833,7000,"1538-2028",120,0,0,1],
    [201,"Nisslalm",47.06973,11.026663,4900,"1600-2054",100,0,0,1],
    [203,"Wurzbergalm",47.098007,10.937321,3850,"1180-1580",90,0,0,1],
    [208,"Hochzeiger",47.153197,10.756726,6000,"1455-2020",90,1,1,0],
    [210,"Latschenhütte",47.255415,10.738377,5713,"976-1632",120,0,0,0],
    [219,"Halltal",47.307503,11.518955,4500,"790-1287",85,0,0,1],
    [220,"Hinterhorn Alm",47.319617,11.552225,2000,"891-1091",45,0,0,0],
    [221,"Nonsalm",47.288348,11.679537,5900,"1300-1785",105,0,0,1],
    [223,"Runstboden",47.307503,11.518955,1280,"790-950",30,0,0,0],
    [224,"Volderberg Krepperhütte",47.256768,11.573922,2180,"1389-1663",60,0,0,0],
    [225,"Vögelsberg",47.287848,11.592263,1900,"587-863",40,0,1,0],
    [226,"Wattenberg - Kreuztaxen",47.268867,11.619283,2150,"1350-1600",50,0,0,0],
    [228,"Weidener Hütte",47.25992,11.69375,7200,"1260-1799",110,0,0,0],
    [232,"Christlum",47.512741,11.697548,2700,"950-1295",75,1,1,1],
    [233,"Faulbaumgartenalm",47.365438,11.980511,3600,"1129-1483",90,0,0,0],
    [234,"Gerlosstein",47.21783,11.900423,7000,"929-1644",140,1,1,1],
    [235,"Goglhof",47.34479,11.84217,3300,"620-960",65,0,1,1],
    [236,"Jenbach",47.398734,11.76759,2000,"695-925",45,0,1,0],
    [237,"Kellerjoch",47.322616,11.721203,4000,"1312-1886",90,1,0,1],
    [238,"Koglmoos",47.363397,11.756519,2690,"850-1150",60,0,0,0],
    [239,"Kupfnerberg",47.31326,11.857432,3000,"561-862",75,0,0,0],
    [240,"Loas",47.315971,11.728384,4000,"1330-1683",60,0,0,0],
    [241,"Münster - Höllenstein",47.426578,11.821504,3100,"540-875",60,0,1,0],
    [242,"Rodelhütte Pertisau",47.43712,11.69597,1130,"1050-1150",30,0,1,1],
    [243,"Schatzberg",47.408417,12.037167,3600,"869-1290",75,1,0,1],
    [244,"Spieljoch",47.339425,11.843922,6200,"1183-1846",150,1,0,1],
    [245,"Wiesing Breitlahn",47.404448,11.777312,2400,"707-963",45,0,1,0],
    [249,"Kala Alm",47.58025,12.093672,3000,"1000-1430",65,0,1,1],
    [250,"Lanerköpfl",47.44727,12.08765,5600,"820-1560",120,1,0,1],
    [251,"Söll - Hexenritt",47.49634,12.198125,2836,"755-1135",60,1,1,1],
    [252,"Söll - Mondrodelbahn",47.49634,12.198125,4082,"730-1151",60,1,1,1],
]
ORIGIN = "11.40055,47.26311"
SOURCE = "https://www.winterrodeln.org/wiki/Nordtirol"


GRAZ = [
    [301,"Salzstiegl",47.06319,14.87861],
    [302,"Gaberl · Alte Bundesstraße",47.107733,14.91662],
    [303,"Gaberl · Plankogel",47.107733,14.91662],
    [304,"Teichalm · Waldrodelbahn",47.3506,15.4597],
    [305,"Pirstingerkogel",47.34526,15.54183],
    [306,"Holzmeisterlift",47.35133,15.51847],
    [307,"Bürgeralm · Panoramastraße",47.55361,15.23654],
    [308,"Bürgeralm · Schönleitenhaus",47.55361,15.23654],
    [309,"Präbichl",47.51543,14.97171],
    [310,"Bergauf-Rodeln",47.47717,15.78388],
    [311,"Rabl-Kreuz · Hochwechsel",47.505056,15.871911],
    [312,"Hebalm · Rodelwiese",46.9095,15.03628],
    [313,"Rieseralm · Bergauf-Rodeln",47.09171,14.60894],
    [314,"Winterleiten",47.097787,14.57203],
    [315,"Stuhleck · Naturrodelbahn",47.610192,15.754284],
    [316,"Hirschenkogel",47.631653,15.829527],
    [317,"Weinebene",46.839829,15.015991],
    [318,"Ganzalm · Bärenkogelsattel",47.56637,15.68607],
    [319,"Edelrautehütte",47.4411,14.437],
    [320,"Lachtal · Hirzmann-Alm",47.2513,14.3673],
    [321,"Rodelhügel Premstätten",46.97683,15.39632],
]


def distances(previous, request, candidates=CANDIDATES, origin=ORIGIN, minutes=70):
    fingerprint = origin + ";" + ";".join(f"{r[3]},{r[2]}" for r in candidates)
    if previous.get("coordinates") == fingerprint and previous.get("routes"):
        return previous
    suffix = fingerprint + "?sources=0&annotations=duration,distance"
    for host in ("https://router.project-osrm.org", "https://routing.openstreetmap.de/routed-car"):
        try:
            data = json.loads(request(host + "/table/v1/driving/" + suffix))
            assert data["code"] == "Ok"
            routes = {}
            for j, (key, name, *_) in enumerate(candidates, 1):
                seconds, metres = data["durations"][0][j], data["distances"][0][j]
                if not seconds or not metres or data["destinations"][j]["distance"] > 450:
                    print("Check parking", key, name)
                    continue
                if seconds <= minutes * 60:
                    routes[str(key)] = [round(seconds/60), round(metres/1000, 1)]
                else:
                    print("Over", minutes, "min", key, round(seconds/60, 1))
            if len(routes) < len(candidates) // 3:
                raise ValueError("insufficient coverage")
            print("Routes", minutes, json.dumps(routes))
            return {"coordinates": fingerprint, "routes": routes}
        except Exception as exc:
            print("Routing unavailable", host, str(exc)[:100])
    return {}


class SledTable(HTMLParser):
    def __init__(self):
        super().__init__()
        self.entries = {}
        self.conditions = {}
        self.today = dt.datetime.now(ZoneInfo("Europe/Vienna")).date()
        self.cell = None
        self.names = {r[1]: str(r[0]) for r in CANDIDATES}

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.row = []
        if tag == "td":
            self.cell = []
        if tag == "img" and self.cell is not None:
            self.cell.append(" " + " ".join(v or "" for k, v in attrs if k in ("alt","title")))

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag == "td" and self.cell is not None:
            self.row.append(" ".join("".join(self.cell).split()))
            self.cell = None
        if tag != "tr" or len(self.row) < 6 or self.row[0] not in self.names:
            return
        # The second column is a rider rating, never an operator's clearance.
        rating = re.search(r"(Sehr gut|Gut|Mittelmäßig|Schlecht|Geht nicht)\s*(\d{1,2})\.(\d{1,2})\.", self.row[1])
        if rating:
            for year in (self.today.year, self.today.year - 1):
                try:
                    day = dt.date(year, int(rating[3]), int(rating[2]))
                except ValueError:
                    continue
                if 0 <= (self.today - day).days <= 6:
                    self.conditions[self.names[self.row[0]]] = {"value": rating[1], "day": day.isoformat()}
                    break
        status = re.search(r"\b(Geöffnet|Gesperrt)\b.*?Letztes Update:\s*(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)", self.row[2])
        if status:
            self.entries[self.names[self.row[0]]] = {
                "status": "open" if status[1] == "Geöffnet" else "closed",
                "at": dt.datetime.fromisoformat(status[2]).replace(tzinfo=ZoneInfo("Europe/Vienna")).isoformat()
            }


# One dated public overview for AT. Never infer run status from a ski slope,
# lift, timetable or weather. The resort detail JSON omits many sled runs.
OVERVIEW = "https://liftradar.eu/de/oesterreich/rodelbahnen"
LABELS = {
    301: "Rodelbahn Salzstiegl Salzstiegl, Steiermark",
    315: "Naturrodelbahn Stuhleck, Steiermark",
    316: "Erlebnis Rodelbahn Semmering - Hirschenkogel, Niederösterreich",
    317: "Rodelbahn Weinebene, Kärnten",
    320: "Rodelbahn Lachtal, Steiermark",
    125: "Panorama Rodelbahn Zirbenwald Glungezer, Tirol",
    128: "Familienrodelbahn Muttereralm, Tirol",
    129: "Sportrodelbahn Muttereralm, Tirol",
    143: "Rodelbahn Neustift/Dorf Elferbahnen Neustift, Tirol",
    145: "Rodelbahn Gleins nach Schönberg Serlesbahnen Mieders, Tirol",
    146: "Rodelbahn Mieders zur Talstation Serlesbahnen Mieders, Tirol",
    159: "Rodelbahn Maria Waldrast nach Matrei Serlesbahnen Mieders, Tirol",
    174: "Rodelstrecke Katzenkopf Leutasch, Tirol",
    208: "Rodelbahn Hochzeiger, Tirol",
    234: "Rodelbahn Gerlosstein Zillertal Arena, Tirol",
    243: "Rodelbahn Schatzberg (Auffach) Ski Juwel Alpbachtal Wildschönau, Tirol",
    244: "Rodelbahn Spieljochbahn Fügen, Tirol",
    250: "Rodelbahn Lanerköpfl (Niederau) Ski Juwel Alpbachtal Wildschönau, Tirol",
    251: "Hexenritt Rodelbahn (Söll) SkiWelt Wilder Kaiser - Brixental, Tirol",
    252: "Mondrodelbahn (Söll) SkiWelt Wilder Kaiser - Brixental, Tirol",
}
VIENNA = ZoneInfo("Europe/Vienna")
MONTHS = "Januar Februar März April Mai Juni Juli August September Oktober November Dezember".split()


class RadarList(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts, self.rows = [], []
        self.anchor = None
        self.skip = False

    def handle_starttag(self, tag, attrs):
        if tag in ("style", "script"):
            self.skip = True
        if tag == "a":
            self.anchor = []
    def handle_endtag(self, tag):
        if tag in ("style", "script"):
            self.skip = False
        if tag == "a" and self.anchor is not None:
            self.rows.append(" ".join(" ".join(self.anchor).split()))
            self.anchor = None
    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)
            if self.anchor is not None:
                self.anchor.append(data)


def parse_radar(html, now):
    page = RadarList()
    page.feed(html)
    body = " ".join(" ".join(page.parts).split())
    date = re.search(r"Österreich\s*,\s*(\w+)\s*,\s*(\d{1,2})\.\s*(\w+)\s*:", body)
    if not date:
        return {}
    today = now.astimezone(VIENNA).date()
    weekdays = "Montag Dienstag Mittwoch Donnerstag Freitag Samstag Sonntag".split()
    if (date[1] != weekdays[today.weekday()] or int(date[2]) != today.day or
            date[3].replace("Jänner","Januar") != MONTHS[today.month - 1]):
        return {}
    results = {}
    for key, label in LABELS.items():
        name = re.sub(r"\s+", "", label).casefold()
        # Anchor boundaries keep reports from adjacent runs separate.
        values = set()
        for row in page.rows:
            found = re.search(r"heute\s+(geöffnet|gesperrt)\s+(?:\d+[a-z]?\s+)?(.+)", row, re.I)
            if found and re.sub(r"\s+", "", found[2]).casefold().startswith(name):
                values.add(found[1].casefold())
        if len(values) == 1:
            results[str(key)] = dict(status="open" if "geöffnet" in values else "closed",
                                     at=now.isoformat(), provider="liftradar", day=today.isoformat())
    print("LiftRadar overview", len(page.rows), "links", len(results), "matched")
    return results


def collect_radar(previous, request, allowed):
    now = dt.datetime.now(dt.timezone.utc)
    if previous.get("overview_checked") and 0 <= now.timestamp() - previous["overview_checked"] < 3600:
        return previous
    out = {"overview_checked": int(now.timestamp()), "reports": {}}
    try:
        if allowed(OVERVIEW):
            out["reports"] = parse_radar(request(OVERVIEW), now)
        else:
            print("LiftRadar excluded")
    except Exception as exc:
        print("LiftRadar unavailable", str(exc)[:100])
    return out


def test_sleds():
    now = dt.datetime(2026, 12, 31, 12, tzinfo=VIENNA)
    html = """<p>Österreich, Donnerstag, 31. Dezember: 13 Rodelbahnen</p>
        <a>5 km <span>heute gesperrt</span> Naturrodelbahn <b>Stuhleck, Steiermark</b></a>
        <a>2 km Rodelbahn Salzstiegl Salzstiegl, Steiermark Beleuchtet</a>
        <a>heute geöffnet 10 Erlebnis Rodelbahn Semmering - Hirschenkogel, Niederösterreich</a>
        <a>heute geöffnet Rodelbahn Anderer Ort, Steiermark</a>"""
    got = parse_radar(html, now)
    assert set(got) == {"315","316"} and got["315"]["status"] == "closed" and got["316"]["status"] == "open"
    assert not parse_radar(html, now + dt.timedelta(days=1))
    assert not parse_radar(html, now - dt.timedelta(days=1))
    assert not parse_radar(html.split("</p>")[-1], now)
    assert "315" not in parse_radar(html + "<a>heute geöffnet Naturrodelbahn Stuhleck, Steiermark</a>", now)
    print("Sled checks passed")


def collect_sleds(previous, request, allowed):
    out = distances(previous, request)
    out["graz"] = distances(previous.get("graz", {}), request, GRAZ, "15.41892,47.07117", 90)
    out["radar"] = collect_radar(previous.get("radar", {}), request, allowed)
    out.pop("reports", None)
    out.pop("conditions", None)
    try:
        if allowed(SOURCE):
            table = SledTable()
            table.feed(request(SOURCE))
            out["reports"] = table.entries
            out["conditions"] = table.conditions
            print("Recent sled conditions", len(table.conditions))
            print("Dated sled reports", len(table.entries))
        else:
            print("Sled source excluded")
    except Exception as exc:
        print("Sled reports unavailable", str(exc)[:100])
    return out
