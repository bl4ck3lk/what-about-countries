"""Step 5. What is mined, pumped and smelted, and where.

Main source: USGS Minerals Yearbook 2024, facilities table (no coordinates). Coordinates come from the USGS regional
maps and an open mine database when a site of that name is listed there; otherwise from the town or district that the
yearbook names, found in GeoNames. Coal, oil and gas sites come from the USGS regional maps.
"""
import io
import json
import math
import re
import warnings
import zipfile

import geopandas as gpd
import numpy as np
import pandas as pd
import pyogrio
import shapely
from rapidfuzz import fuzz

from common import PLACES, RAW, WORK, database, fold, iso3
from minerals import GOODS, USGS, good_of

warnings.filterwarnings("ignore")

NAMES = {fold(p["name"]): cc for cc, p in PLACES.items()} | {
    fold(k): v for k, v in {
        "Burma": "MM", "Cabo Verde": "CV", "Congo (Brazzaville)": "CG", "Congo (Kinshasa)": "CD", "Cote d'Ivoire": "CI", "Côte d'Ivoire": "CI", "Czechia": "CZ", "Czech Republic": "CZ", "Eswatini": "SZ", "Swaziland": "SZ", "North Korea": "KP", "Korea, North": "KP",
        "Republic of Korea": "KR", "Korea, South": "KR", "South Korea": "KR", "Reunion": "RE", "Turkey": "TR", "Timor-Leste": "TL", "Macedonia": "MK", "North Macedonia": "MK", "Nauru": "NR", "Kosovo": "XK", "Laos": "LA", "Syria": "SY", "Iran": "IR", "Russia": "RU", "Moldova": "MD",
        "Vietnam": "VN", "Venezuela": "VE", "Bolivia": "BO", "Tanzania": "TZ", "Brunei": "BN", "United States of America": "US", "The Gambia": "GM", "Gambia": "GM", "Western Sahara": "EH", "Serbia": "RS", "Bosnia and Herzegovina": "BA", "Papua New Guinea": "PG", "Micronesia": "FM", "Sao Tome and Principe": "ST",
    }.items()}
GENERIC = set("""mine mines mining plant plants smelter smelters refinery refineries quarry quarries deposit deposits project projects works complex factory facility facilities open pit openpit underground operation operations unit units site area field fields oilfield gasfield
steel cement gold copper iron ore zinc lead silver nickel cobalt coal lignite aluminum aluminium alumina bauxite manganese chromite chrome phosphate salt gypsum limestone lime stone sand gravel clay kaolin uranium tin tungsten lithium diamond granite marble fertilizer ammonia mill mills grinding clinker
company co ltd inc corp llc sa pt group the of at in near and de la el del north south east west new no number block concession integrated metallurgical metal metals mineral minerals processing production""".split())
TITLES = re.compile(r"\b(?:province|region|regional state|state|district|department|county|prefecture|oblast|kray|krai|republic|governorate|municipality|municipal|canton|division|city|town|village|commune|wojewodztwo|voivodeship|autonomous|community|territory|emirate|parish|raion|rayon|block|area|of)\b", re.I)
NEAR = re.compile(r"^(?:.*?\b(?:km|kilometers?|kilometres?|miles?|mi)\b(?:\s+(?:to the\s+)?[a-z-]*(?:north|south|east|west)[a-z-]*)?\s*(?:of|from)?|near|close to|outside|around|north(?:east|west)? of|south(?:east|west)? of|east of|west of|at|in)\s+", re.I)


def core(name):
    return " ".join(w for w in fold(name).split() if w not in GENERIC and not w.isdigit())


def number(value):
    try:
        v = float(str(value).replace(",", "").replace(">", "").replace("<", ""))
        return v if v > 0 else None
    except ValueError:
        return None


class Ground:
    """Finds the region under a point."""

    def __init__(self):
        self.units = gpd.read_parquet(WORK / "units.parquet")[["cc", "key", "name", "full", "native", "geometry"]].reset_index(drop=True)
        self.tree = shapely.STRtree(self.units.geometry.values)
        self.lands = gpd.read_parquet(WORK / "countries.parquet").set_index("cc").geometry
        self.of_country = {cc: list(ix) for cc, ix in self.units.groupby("cc").groups.items()}

    def locate(self, cc, lng, lat, reach=0.12):
        """Region key, or None when the point is outside the country (0) or offshore ('sea')."""
        p = shapely.Point(lng, lat)
        for i in self.tree.query(p, predicate="within"):
            if self.units.cc[i] == cc:
                return self.units.key[i]
        rows = self.of_country.get(cc)
        if rows:
            d = shapely.distance(self.units.geometry.values[rows], p); k = int(np.argmin(d))
            if d[k] < reach:
                return self.units.key[rows[k]]
            return "sea" if d[k] < 5 and not len(self.tree.query(p, predicate="within")) else 0
        land = self.lands.get(cc)
        return cc if land is not None and shapely.distance(land, p) < 0.3 else 0

    def on_land(self, at):
        return len(self.tree.query(shapely.Point(at), predicate="within")) > 0

    def homes(self, points):
        """The country of each point, or of the nearest coast for a point at sea (up to about 300 km). None elsewhere."""
        points = shapely.points(points); out = [None] * len(points)
        for i, k in zip(*self.tree.query_nearest(points, max_distance=3, all_matches=False)):
            out[i] = self.units.cc[k]
        for cc, land in self.lands.items():  # small places without regions
            if cc not in self.of_country:
                for i in np.flatnonzero(shapely.dwithin(points, land, 0.02)): out[i] = cc
        return out


# Mines whose capacity is normally given as metal. When the yearbook gives gross weight, the figure is ore or concentrate.
METAL = {"copper", "nickel", "lithium", "zinc", "lead", "tin", "tungsten", "molybdenum", "cobalt", "niobium", "tantalum", "rareearth", "antimony", "gold", "silver", "uranium", "vanadium", "platinum"}
GRADE = {"gold": 2e-6, "silver": 1e-4, "platinum": 4e-6, "uranium": 1e-3, "copper": 0.008, "molybdenum": 0.001, "nickel": 0.014, "cobalt": 0.004}


def yearbook():
    f = pd.read_csv(RAW / "myb/2024MYBv3_Facilities_table.csv", keep_default_na=False, encoding="utf-8-sig")
    f = f.rename(columns={"USGS Facility ID": "id", "Global Entry": "row", "Shared Capacity": "shared", "Country (Short Form) or Locality": "country", "Facility Name": "name", "Feature Type": "kind", "Level 2 (Commodity)": "good", "Level 3 (Type)": "stage", "Level 4 (Phase)": "phase", "Level 5 (Form)": "form", "Commodity Unit": "measure",
                          "Annual Production Capacity": "cap", "Capacity Unit": "unit", "Facility Status": "status", "Location Description": "place", "First-Level Administrative Division Name": "region", "Major Operating Company": "firm"})
    group = f.groupby("shared")["id"].nunique()
    out = {}
    for r in f.itertuples():
        cc, good = NAMES.get(fold(r.country)), USGS.get(r.good)
        if not cc:
            print("unknown country", r.country); continue
        if good == "diamond" and r.phase == "Synthetic": good = "syndiamond"  # grit for tools, billions of carats a year
        if not good or r.status.lower().startswith("inactive"):
            continue
        if cc == "CN" and r.place == "Beijing Municipality":
            continue  # head offices: the figure is the capacity of a national group
        s = out.setdefault(r.id, {"cc": cc, "name": re.sub(r"\(\s+", "(", re.sub(r"\s+\)", ")", r.name)).strip(), "goods": {}, "mine": False, "place": r.place, "region": r.region, "firm": r.firm if r.firm not in ("NA", "") else None, "src": "u24"})
        mine = r.kind.lower().startswith(("mines", "brine")) or r.stage == "Mine"
        if re.search(r"plant|smelter|refinery|\bmill\b|works|factory", r.name, re.I) and not re.search(r"\bmines?\b|quarr|brine|pit\b", r.name, re.I):
            mine = False
        s["mine"] |= mine
        cap = number(r.cap); unit = {"Metric tons": "t", "Carats": "ct", "Cubic meters": "m3"}.get(r.unit)
        gross = good in METAL and r.measure == "Gross weight" and (r.stage == "Mine" or mine)
        # Some mines are listed only with the part of their metal that leaves by solvent extraction.
        form = "sx" if mine and re.match("Solvent|Leaching", r.form) else "concentrate" if gross and "oncentrate" in r.form else "ore" if gross else None
        old = s["goods"].get(good)
        if old is None or (cap and unit and (old["cap"] is None or (old["form"], -old["cap"]) > (form or "", -cap))):
            s["goods"][good] = {"cap": cap if unit else None, "unit": unit if cap else None, "form": form or "", "shared": r.shared if cap and group.get(r.shared, 1) > 1 else None}
    return list(out.values())


def mapped():
    """Sites with coordinates: USGS regional maps and the open mine database."""
    rows = []
    zips = {"africa.gdb.zip/Africa_GIS.gdb": ("AFR_Mineral_Facilities", 2018), "china.gdb.zip/CHN_GIS.gdb": ("CHN_Mineral_Facilities", 2019), "swasia.gdb.zip/SWAsia_GIS.gdb": ("SWA_Mineral_Facilties", 2018), "indopac.gdb.zip/INDOPAC_GIS.gdb": ("INDOPAC_Mineral_Facilities", 2019)}
    for path, (layer, year) in zips.items():
        g = pyogrio.read_dataframe(f"/vsizip/{RAW}/usgs/{path}", layer=layer, read_geometry=False).fillna("")
        for r in g.itertuples():
            text = " ".join(str(v) for v in (r.DsgAttr02, r.DsgAttr01, r.DsgAttr03, r.FeatureTyp))
            good = good_of(f"{r.DsgAttr02} {r.DsgAttr03}" if layer != "CHN_Mineral_Facilities" and layer != "INDOPAC_Mineral_Facilities" else f"{r.DsgAttr01} {r.DsgAttr02}") or good_of(text)
            closed = str(r.LocOpStat).lower() not in ("active", "assumed active", "")
            rows.append((NAMES.get(fold(r.Country)), r.FeatureNam, good, r.Latitude, r.Longitude, r.FeatureTyp, r.OperateNam, year, closed, "Refin" in r.FeatureTyp or "Plant" in r.FeatureTyp))
    for path in ("nceura", "europe", "asia"):
        g = pyogrio.read_dataframe(f"/vsizip/{RAW}/usgs/{path}.zip", read_geometry=False).fillna("")
        for r in g.itertuples():
            name = r.FAC_NAME if len(str(r.FAC_NAME)) > 2 else r.LOCATION
            rows.append((NAMES.get(fold(r.COUNTRY)), name, good_of(r.COMMODITY), r.DDLAT, r.DDLONG, r.FAC_TYPE, r.OP_COMP, 2007, str(r.STATUS).lower() not in ("active", "-", ""), r.FAC_TYPE == "Plant"))
    l = pd.read_csv(RAW / "usgs/lac.csv", keep_default_na=False, encoding="latin1")
    for r in l.itertuples():
        rows.append((r.ISO_CC if r.ISO_CC in PLACES else NAMES.get(fold(r.COUNTRY)), r.LOCNAME, good_of(f"{r.COMMODITY} {r.MIN_PROD}"), r.DDLAT, r.DDLONG, r.FACTYPE, r.OPERATOR, int(r.YEAR), str(r.STATUS).strip().upper() not in ("A", "AA", ""), r.FACTYPE == "P"))
    m = pyogrio.read_dataframe(f"/vsizip/{RAW}/jasansky/mines.zip/data/facilities.gpkg")
    for c in ("commodities_products", "primary_commodity", "facility_type", "country"):
        m[c] = m[c].fillna("")
    for r in m.itertuples():
        if r.geometry is None or r.geometry.is_empty:
            continue
        ended = r.production_end if not pd.isna(r.production_end) else 9999
        point = r.geometry.representative_point()
        rows.append((NAMES.get(fold(r.country)), r.facility_name, good_of(r.commodities_products or r.primary_commodity), point.y, point.x, r.facility_type, None, 2021, ended < 2021, "Mine" not in (r.facility_type or "Mine")))
    k = pd.DataFrame(rows, columns="cc name good lat lng kind firm year closed plant".split())
    k["lat"] = pd.to_numeric(k.lat, errors="coerce"); k["lng"] = pd.to_numeric(k.lng, errors="coerce")
    k = k[k.cc.notna() & k.lat.between(-60, 85) & k.lng.between(-180, 180) & ~((k.lat.abs() < 0.01) & (k.lng.abs() < 0.01))].reset_index(drop=True)
    k["core"] = [core(str(n)) for n in k.name]
    # A point that three or more names share is a placeholder, not a position.
    k = k[~((k.year == 2007) & (k.groupby(["cc", "lat", "lng"])["core"].transform("nunique") >= 3))].reset_index(drop=True)
    return k


def phrases(site, region):
    """Place names in a yearbook entry, the most exact first. `region` holds the names of the region itself."""
    out = []
    for part in [p.strip() for p in re.split(r"[,;(]", site["place"]) if p.strip() and p.strip() != "NA"]:
        text = NEAR.sub("", part) if NEAR.match(part) else part
        plain, titled = fold(TITLES.sub(" ", text)), bool(TITLES.search(text))
        if not plain or plain in ("multiple", "various", "various locations"):
            continue
        # "Lusaka Province" is only the region; a bare "Lusaka" before it is the town.
        if plain in region and titled and not re.search(r"\b(?:city|town)\b", text, re.I):
            continue
        out.append((plain, 2 if titled and not re.search(r"city|town|village", text, re.I) else 1))
    own = re.sub(r"^(?:plants?|quarry|quarries|mines?|smelter|refinery|works|mill)\s+(?:in|at|near)\s+", "", site["name"], flags=re.I)
    own = core(re.split(r"[(,/]", own)[0])
    if len(own) > 4 and own not in region:
        out.append((own, 3))
    return out


def gazetteer(wanted):
    """All GeoNames places whose name is one of the wanted (country, name) pairs."""
    need = {}
    for cc, name in wanted:
        need.setdefault(cc, set()).add(name)
    found = {}
    con = database()
    for cc, names in need.items():
        rows = con.execute(f"SELECT name, ascii, alt, lat, lng, fclass, fcode, pop FROM read_parquet('{WORK}/gazetteer.parquet') WHERE cc = ?", [cc]).fetchall()
        for name, ascii_name, alt, lat, lng, fclass, fcode, pop in rows:
            for n in {fold(name), fold(ascii_name or ""), *(fold(a) for a in (alt or "").split(",") if a.isascii() or len(a) > 3)}:
                bare = fold(TITLES.sub(" ", n)) if fclass == "A" else n
                for hit in {n, bare}:
                    if hit in names:
                        found.setdefault((cc, hit), []).append((lat, lng, fclass, fcode or "", pop or 0, hit in (fold(name), fold(ascii_name or ""))))
    return found


def wikidata_mines():
    """Positions of named mines from Wikidata, by country. They are used only to place a yearbook site of the same name."""
    out = {}
    for m in json.loads((RAW / "wiki/mines.json").read_text()):
        name = core(m["name"])
        if m["cc"] in PLACES and m["cc"] != "US" and len(name) > 3:
            lng, lat = map(float, m["at"][6:-1].split()); out.setdefault(m["cc"], []).append((name, lat, lng))
    return out


def region_names(ground, sites, places):
    """Yearbook region label -> region key."""
    table = {}
    for cc, label in {(s["cc"], s["region"]) for s in sites if s["region"] not in ("NA", "")}:
        rows = ground.of_country.get(cc)
        if not rows:
            continue
        u = ground.units.loc[rows]; want = fold(TITLES.sub(" ", label)) or fold(label)
        names = [(fold(TITLES.sub(" ", str(n))) or fold(str(n)), k) for col in ("name", "full", "native") for n, k in zip(u[col], u.key) if isinstance(n, str)]
        key = next((k for n, k in names if n == want), None)
        if key is None:
            best = max(((fuzz.ratio(n, want), k) for n, k in names), default=(0, None))
            key = best[1] if best[0] >= 86 else None
        if key is None:
            hits = [p for p in places.get((cc, want), []) if p[2] == "A" and p[3].startswith(("ADM1", "ADM2"))]
            key = next((k for k in (ground.locate(cc, p[1], p[0]) for p in sorted(hits, key=lambda p: p[3])) if k and k != "sea"), None)
        table[(cc, label)] = key
    lost = [k for k, v in table.items() if v is None]
    print("region labels", len(table), "not matched", len(lost), lost[:40], flush=True)
    return table


def place_yearbook(ground, sites, known):
    own = {}
    for u in ground.units.itertuples():
        own[u.key] = {fold(TITLES.sub(" ", n)) for n in (u.name, u.full, u.native) if isinstance(n, str)}
    labels = region_names(ground, sites, gazetteer({(s["cc"], fold(TITLES.sub(" ", s["region"]))) for s in sites}))
    asked = {i: phrases(s, own.get(labels.get((s["cc"], s["region"])), {fold(TITLES.sub(" ", s["region"]))})) for i, s in enumerate(sites)}
    places = gazetteer({(sites[i]["cc"], n) for i, ps in asked.items() for n, _ in ps})
    by_country = {cc: g for cc, g in known.groupby("cc")}
    more, border = wikidata_mines(), ground.units.set_index("key").geometry
    count = {0: 0, 1: 0, 2: 0, None: 0}
    for i, s in enumerate(sites):
        cc = s["cc"]; key = labels.get((cc, s["region"])); s["key"] = key; s["q"] = None
        name = core(s["name"]); group = by_country.get(cc)
        if fold(TITLES.sub(" ", name)) in (fold(TITLES.sub(" ", s["region"])), ""):
            name = ""  # "Mines in Magadan Oblast" is a region, not a site
        def on_map(part):
            """The mapped site of this name. With `part`, one name may contain the other; the longest shared name wins."""
            best = (0, None)
            for r in group.itertuples() if len(name) > 3 and group is not None else ():
                if len(r.core) < 4:
                    continue
                score = fuzz.token_sort_ratio(name, r.core); shared = min(len(name), len(r.core))
                if part and score < 84 and fuzz.token_set_ratio(name, r.core) == 100 and shared > 5:
                    score = 84 + shared / 100
                if score >= 84:
                    score += 8 * (r.good in s["goods"]) - 6 * (r.good not in s["goods"])
                    if score > best[0]:
                        best = (score, r)
            if best[0] >= 88:
                spot = ground.locate(cc, best[1].lng, best[1].lat)
                if spot and (key is None or spot == key or spot == "sea"):
                    s.update(q=0, lat=best[1].lat, lng=best[1].lng, key=spot if spot != "sea" else key)

        def on_wikidata(part):
            same = [(ground.locate(cc, lng, lat), lat, lng, n == name) for n, lat, lng in more.get(cc, []) if fuzz.token_sort_ratio(name, n) >= 91 or (part and min(len(n), len(name)) > 5 and fuzz.token_set_ratio(name, n) == 100)]
            # The yearbook still uses some regions that have since been split, so an exact name may lie just outside its region.
            exact = [p for p in same if p[3] and p[0] and p[0] != "sea" and (key is None or shapely.distance(border[key], shapely.Point(p[2], p[1])) < 1.5)]
            same = [p for p in same if p[0] and p[0] != "sea" and (key is None or p[0] == key)] or exact
            # Two mines of one name that lie far apart prove nothing.
            if same and max(abs(p[1] - same[0][1]) + abs(p[2] - same[0][2]) for p in same) < 0.4:
                s.update(q=0, lat=same[0][1], lng=same[0][2], key=same[0][0])

        # The full name goes first: "Carajas Serra Sul S11D" is a mine of its own, not the mine "Carajas".
        for part in (False, True):
            if s["q"] is None:
                on_map(part)
            if s["q"] is None and len(name) > 3 and s["mine"]:
                on_wikidata(part)
        if s["q"] is None:
            for phrase, grade in asked[i]:
                spots = []
                for lat, lng, fclass, fcode, pop, primary in places.get((cc, phrase), []):
                    where = ground.locate(cc, lng, lat)
                    if not where or where == "sea" or (key and where != key) or (grade == 3 and not primary):
                        continue
                    weight = (fclass == "P") * 5 + (fclass == "S") * 6 + (fcode in ("ADM3", "ADM4")) * 3 + (fcode == "ADM2") * 4 + math.log10(pop + 1)
                    spots.append((weight, lat, lng, where, 2 if fclass == "A" else 1))
                # Without a region, a name that occurs in several regions proves nothing.
                if spots and (key or len({p[3] for p in spots}) == 1):
                    w, lat, lng, where, q = max(spots)
                    s.update(q=q, lat=lat, lng=lng, key=where); break
        count[s["q"]] += 1
    print("yearbook sites", len(sites), "matched to a mapped site", count[0], "town", count[1], "district", count[2], "region only", count[None], flush=True)
    print("no region", sum(1 for s in sites if not s["key"] and ground.of_country.get(s["cc"])))


# Fields that Wikidata, Wikipedia or the USGS show at a wrong place, such as the centre of a city or of a basin. These positions come from
# another of the lists, GeoNames (Pazanan, Rhourde Nouss), Wikipedia in Russian (Uzen) and Global Energy Monitor (Hassi Berkine).
FIELD_AT = {
    ("EG", "Belayim oil field"): (33.17, 28.59), ("LY", "Sarir field"): (22.5, 27.65), ("IE", "Kinsale Head gas field"): (-8.0, 51.37), ("IR", "Azadegan oil field"): (47.96, 31.26),
    ("IR", "Pazanan gas field"): (50.02, 30.56), ("DZ", "Rhourde Nouss gas field"): (6.71, 29.73), ("DZ", "Hassi Messaoud oil field"): (6.07, 31.7), ("DZ", "Ourhoud Oil Field"): (8.1, 30.66),
    ("DZ", "Hassi Berkine oilfield"): (8.03, 30.8), ("KZ", "Uzen oil field"): (52.78, 43.44), ("KZ", "Qarajanbas oil field"): (51.43, 45.12),
}
# These follow descriptions such as "150 km south of Hainan". The app says that the point is not exact.
FIELD_NEAR = {
    ("AZ", "Bahar oilfield"): (50.2, 40.1), ("IQ", "Buzurgan"): (47.4, 32.1), ("ID", "Nilam gas field"): (117.4, -0.5), ("ID", "East Sepinggan PSC"): (117.6, -1.6),
    ("TH", "Sinphuhorm (Block E5, EU-1)"): (102.7, 17.0), ("TH", "Nasanun (L53/48)"): (100.0, 14.0), ("TN", "Douleb/Semmama field"): (8.75, 35.3), ("IR", "Nar Gasfield"): (52.1, 27.9),
} | {("CN", name): at for name, at in {
    "Sulige gas field": (108.5, 38.5), "Sulige South Project": (108.8, 38.3), "Changbei Block": (109.5, 38.4), "Kela-2": (82.4, 42.1), "Tuha": (90.2, 42.9), "Plant in Hami": (94.9, 43.7),
    "Chuandongbei Project": (107.9, 31.4), "Chuanzhong Project": (105.6, 30.5), "Jinqiu": (104.8, 29.8), "Qinnan": (112.3, 35.7), "Liaohe": (122.0, 41.1), "Hainan-Yuedong Block": (121.6, 40.6),
    "Jinzhou 31-1": (120.9, 40.0), "Qinhuangdao 22-3": (119.3, 39.2), "Qinhuangdao 33-1S": (119.4, 39.0), "Dongfang 13-2": (107.5, 19.0), "Lingshui 17-2": (110.2, 17.4),
    "Liuhua 29-2": (115.8, 20.2), "Wenchang 9-3": (112.0, 19.6), "Wushi oil field": (109.6, 20.5), "Oil fields at Liaohe": (122.1, 41.2),
}.items()}
# Wrong places, and second records of a field under another spelling
FIELD_WRONG = {("CN", "Bashituo"), ("CN", "Daliya"), ("CN", "Oil fields at Nanhai"), ("CN", "Wushi 17-2"), ("CN", "Liuhua 29-1"), ("MY", "Offshore fields at Sabah"), ("VN", "Lan-Tay/Lan-Do Gas field (Offshore)"),
               ("VN", "Bunga Kekwa Oil field (Offshore)"), ("TH", "Phuhorm (Block E5, EU-1)"), ("ID", "Jatibarang and Bunyu Oilfields"), ("KZ", "Mangghh"), ("KZ", "Mangghhyshlaq Peninsula"),
               ("BD", "Bakhrabadabad Gas Field"), ("BD", "Fields at Moulovibazar"), ("IR", "The Rag-e-Safid Oilfield"), ("NZ", "Maui Field (Block 173E39/26)"), ("SA", "Al Barrī"), ("AE", "Az Zukum field"), ("AE", "Fatḩ field"), ("AE", "Umm ash Sha'if"),
               ("VE", "Boscan Field in Zulia State"), ("PG", "Gobe Main oil field"), ("PG", "Kutubu oil field"), ("PK", "Sui Oilield"), ("TN", "Cherqui field"),
               ("DZ", "Hassi R'Mel gasfield and other numerous gasfields")}
# Basins, formations, plants, companies and monuments that Wikidata calls oil fields
NO_FIELD = re.compile(r"^(?!Elk Basin|Urucu|Vaca Muerta)(?!.*\bfield$).*\b(?:basin|formation|province|refinery|company|berhad|menara|crater|oil base|upgrader)\b|^First (?:oil well|commercial)", re.I)
IN_ENGLISH = [(r"(?:Campo Petrolero|Neftepromysly|Erdölfeld|(?:Medan|Kawasan) Galian Minyak|Miniera petrolifera di) (.+)|(.+) (?:Campo Petrolero|Oliefelt)", "oil field"),
              (r"(?:Gisement de gaz naturel de|Ḩaql Ghāz) (.+)", "gas field"), (r"(?:Campo (?:de )?|Champ de |Champ d['’]|Ḩaql )(.+)", "field")]


def english(name):
    """Wikidata has some names only in the language of the country: "Campo Petrolero Luna" is the Luna oil field."""
    name = re.sub(r" \([^)]*\)$| - .*$", "", name)
    for pattern, word in IN_ENGLISH:
        if m := re.fullmatch(pattern, name):
            return f"{m[m.lastindex]} {word}"
    return name


def fuels(ground, known, output):
    """Coal, oil and gas sites, only where the country still produces that fuel."""
    out, seen, named, whole = [], {}, {}, {}
    fuel_core = lambda name: " ".join(w for w in core(name).split() if w not in ("oil", "gas", "condensate", "natural", "offshore", "onshore", "al", "el", "as", "ash", "ad", "an", "ar", "at", "az"))
    blank = lambda: {"cap": None, "unit": None, "form": "", "shared": None}

    def add(cc, name, good, lat, lng, src, plant=False, firm=None, note=0):
        name = re.sub(r"\s+", " ", str(name)).strip(" -,"); name = name[:1].upper() + name[1:]
        if len(name) < 3 or re.fullmatch(r"(?:na|various|not specified|q\d+)", name, re.I) or (cc, name) in FIELD_WRONG or not (plant or output.get((cc, good))):
            return
        mine = fuel_core(name); near = FIELD_NEAR.get((cc, name))
        if near or (cc, name) in FIELD_AT:
            lng, lat = near or FIELD_AT[cc, name]
        elif src != "wd" and good != "coal" and not plant and len(mine) > 3:
            # The maps of the USGS misplace some fields. When Wikidata has a field of that name, its position counts.
            same = next((s for n, s in named.get(cc, {}).items() if mine == n or len(mine) > 7 and fuzz.ratio(mine, n) >= 88), None)
            if same:
                same["goods"].setdefault(good, blank()); return
        twin = whole.get((cc, fold(name), plant))
        if twin and abs(twin["lat"] - lat) < 0.2 and abs(twin["lng"] - lng) < 0.2:  # one field with oil and gas
            twin["goods"].setdefault(good, blank()); seen.setdefault((cc, good, plant), []).append((lat, lng, mine)); return
        if any((abs(a - lat) < 0.05 and abs(b - lng) < 0.05) or (mine and mine == n and abs(a - lat) < 1.5 and abs(b - lng) < 1.5) for a, b, n in seen.get((cc, good, plant), [])):
            return
        spot = ground.locate(cc, lng, lat)
        if not spot:
            return
        seen.setdefault((cc, good, plant), []).append((lat, lng, mine))
        s = {"cc": cc, "name": name, "goods": {good: blank()}, "mine": not plant, "firm": firm, "key": None if spot == "sea" else spot, "q": 1 if near else 0, "lat": lat, "lng": lng, "src": src, "note": note}
        whole[cc, fold(name), plant] = s; out.append(s)
        if src == "wd":
            named.setdefault(cc, {}).setdefault(mine, s)

    fields = json.loads((RAW / "wiki/fields.json").read_text())
    for f in fields:
        if f["cc"] in PLACES and f["name"] and (f["cc"] != "US" or f["title"]) and not NO_FIELD.search(f["name"]):
            guess = f["spot"] and all(float(v).is_integer() for v in f["spot"])  # whole degrees
            lng, lat = f["spot"] if f["spot"] and not guess else map(float, f["at"][6:-1].split())
            for good in f["goods"]:
                add(f["cc"], english(f["name"]), good, lat, lng, "wd", note=2 if f["title"] else 1)
    k = known[known.good.isin(["coal", "oil", "gas"]) & ~known.closed & known.cc.ne("US")]
    for r in k.sort_values("year", ascending=False).itertuples():
        if r.plant and r.good == "coal":
            continue
        add(r.cc, r.name, r.good, r.lat, r.lng, f"u{r.year % 100:02d}" if r.year != 2021 else "j21", bool(r.plant), r.firm if isinstance(r.firm, str) and len(r.firm) > 2 else None, 1 if r.year > 2007 else 0)
    print("fuel sites", len(out), flush=True)
    return out


def united_states(ground):
    raw = zipfile.ZipFile(RAW / "msha/Mines.zip")
    m = pd.read_csv(io.BytesIO(raw.read(raw.namelist()[0])), sep="|", encoding="latin1", low_memory=False)
    m = m[m.CURRENT_MINE_STATUS.isin(["Active"]) & m.LATITUDE.notna() & (m.NO_EMPLOYEES.fillna(0) >= 5)]
    out = []
    for r in m.itertuples():
        sic = str(r.PRIMARY_SIC)
        if re.search(r"Sand|Crushed|Dimension|Shell|Common|Fire Clay|Ground", sic) or (r.STATE in ("PR", "VI", "GU", "AS", "MP")):
            continue
        good = "sodaash" if "Trona" in sic else "zinc" if sic.startswith(("Lead-Zinc", "Zinc")) else good_of(sic)
        spot = ground.locate("US", r.LONGITUDE, r.LATITUDE)
        if not good or not spot or spot == "sea":
            continue
        out.append({"cc": "US", "name": re.sub(r"\b([A-Z])([A-Z']+)\b", lambda x: x.group(0) if len(x.group(0)) <= 3 else x.group(1) + x.group(2).lower(), str(r.CURRENT_MINE_NAME)), "goods": {good: {"cap": None, "unit": None, "form": "", "shared": None}}, "mine": "Mill" not in str(r.CURRENT_MINE_TYPE) and good not in ("cement", "lime", "alumina"),
                    "firm": str(r.CURRENT_OPERATOR_NAME), "staff": int(r.NO_EMPLOYEES), "key": spot, "q": 0, "lat": r.LATITUDE, "lng": r.LONGITUDE, "src": "m26"})
    print("United States mines", len(out), flush=True)
    return out


def energy_output():
    """Countries that still produce coal, oil or gas (EIA, 2024 or 2025)."""
    iso = {v: k for k, v in iso3().items()}
    out = {}
    with zipfile.ZipFile(RAW / "eia/INTL.zip").open("INTL.txt") as f:
        for line in io.TextIOWrapper(f, "utf8"):
            m = re.match(r'\{"series_id":"INTL\.(7-1|57-1|26-1)-([A-Z]{3})-(MT|TBPD|BCM)\.A"', line)
            if m:
                latest = next((v for y, v in json.loads(line)["data"] if isinstance(v, (int, float))), 0)
                least = {"7-1": 20, "57-1": 0.3, "26-1": 0.01}[m[1]]
                if latest > least:
                    out[(iso.get(m[2]), {"7-1": "coal", "57-1": "oil", "26-1": "gas"}[m[1]])] = latest
    return out


def merge(sites):
    """One entry for the parts of one works: same firm, same product, same point."""
    out, seen = [], {}
    for s in sites:
        if s.get("q") is None:
            out.append(s); continue
        key = (s["cc"], round(s["lat"], 3), round(s["lng"], 3), s["firm"], s["mine"], next(iter(s["goods"])))
        old = seen.get(key)
        if old is None or not s["firm"]:
            seen[key] = s; out.append(s); continue
        old["parts"] = old.get("parts", 1) + 1
        if len(core(s["name"])) > len(core(old["name"])):
            old["name"] = s["name"]
        for g, c in s["goods"].items():
            if g not in old["goods"] or (c["cap"] or 0) > (old["goods"][g]["cap"] or 0):
                old["goods"][g] = c
    print("merged", len(sites), "->", len(out)); return out


def main():
    ground = Ground()
    known = mapped(); print("mapped sites", len(known), known.good.isna().sum(), "without a known good", flush=True)
    sites = yearbook(); place_yearbook(ground, sites, known)
    sites += fuels(ground, known, energy_output()) + united_states(ground)
    sites = merge(sites)
    for s in sites:
        s["name"] = re.sub(r"\s+", " ", s["name"]).strip().replace("Mangghystau", "Mangystau")
        s["place"] = s["place"].replace("Mangghystau", "Mangystau") if s.get("place") else None
    typical = {}
    for s in sites:
        for g, c in s["goods"].items():
            if c["unit"] == "t" and not c["form"]: typical.setdefault(g, []).append(c["cap"])
    typical = {g: float(np.median(v)) for g, v in typical.items()} | {"oil": 1.2e6, "gas": 1.2e6, "coal": 1.5e6}
    out = {}
    for s in sites:
        s["worth"] = {}
        for g, c in s["goods"].items():
            price = GOODS[g][3]
            if g in ("gems", "helium"): value = 3e6
            elif "staff" in s: value = s["staff"] * 7e5
            elif c["unit"] == "ct": value = c["cap"] * (0.15 if g == "syndiamond" else 90)
            elif c["unit"] == "t": value = c["cap"] * price * ({"ore": GRADE.get(g, 0.01), "concentrate": 0.25}.get(c["form"], 1)) * (0.4 if c["shared"] else 1)
            else: value = typical.get(g, 1000) * price * ((0.3, 0.7, 2)[s["note"]] if "note" in s else 0.3)
            s["worth"][g] = value * (1 if s["mine"] else 0.35)  # a plant adds less value than the ore that passes through it
        out.setdefault(s["cc"], []).append(s)
    for rows in out.values():
        rows.sort(key=lambda s: -sum(s["worth"].values()))
    (WORK / "sites.json").write_text(json.dumps(out, ensure_ascii=False))
    print("countries with sites", len(out), "sites", sum(map(len, out.values())))


if __name__ == "__main__":
    main()
