"""Step 10. The files that the app opens for a place: regions with their figures, towns, sites, plants, airports, ports,
mountains and physical names, plus the texts, the world labels and the search list."""
import difflib
import io
import json
import math
import re
import sys
import zipfile
from types import SimpleNamespace

import geopandas as gpd
import numpy as np
import pandas as pd
import shapely

from common import OUT, PLACES, RAW, REPO, WORK, calm, curly, fold, outlines, slug, write_json
from goods import CROPS
from heritage import heritage
from links import distance
from minerals import GOODS, GROUPS, good_of
from names import AREAS, BY_NAME, KIND_OF, KINDS, NOTES, RENAME, STATUS

KM = 111.195


def rounded(value, digits=0):
    return None if value is None or (isinstance(value, float) and math.isnan(value)) else round(float(value), digits) if digits else int(round(float(value)))


def trimmed(row):
    """Drop empty values from the end of a list."""
    while row and row[-1] in (None, ""):
        row.pop()
    return row


# ---------------------------------------------------------------- mountains and physical names


def peak_table():
    """Named mountains from GeoNames whose stated height agrees with the terrain model."""
    path = WORK / "peaks.parquet"
    if not path.exists():
        rows = []
        with zipfile.ZipFile(RAW / "geonames/allCountries.zip").open("allCountries.txt") as f:
            for line in f:
                if b"\tT\tPK\t" in line or b"\tT\tMT\t" in line or b"\tT\tVLC\t" in line or b"\tT\tPKS\t" in line:
                    c = line.decode().rstrip("\n").split("\t")
                    if c[15] or c[16] not in ("", "-9999"):
                        rows.append((c[1], c[3], float(c[4]), float(c[5]), c[7], c[8], int(c[15] or 0), int(c[16] or -9999)))
        pd.DataFrame(rows, columns="name alt lat lng kind cc elev dem".split()).to_parquet(path)
    return pd.read_parquet(path)


def peak_name(r):
    """The usual English name of a peak. An English name that means the whole range does not count."""
    english = r.name_en if isinstance(r.name_en, str) else ""
    wide = re.search(r"\b(Massif|Mountains|Hills|Group|Range|Structure|Cordillera|Monts|y|of)\b", english)
    return re.sub(r" (?:volcano|Volcano Peak)$", "", english) if english and not wide else r.name


# Points of Natural Earth that are no mountain or carry a wrong height
NO_PEAK = {"Lenin Peak", "Mont Agel", "Four hundred and forty"}
# Peaks of a neighbour that stand close to the border, but not on it
BEYOND = {"AT": {"Grauspitz"}, "BA": {"Dinara"}, "CN": {"Coloane Alto"}, "ES": {"Coma Pedrosa", "Rock of Gibraltar"}, "FR": {"Coma Pedrosa"}, "HR": {"Troglav"}, "IT": {"Monte Titano"}, "ML": {"Mount Tenakourou"}, "OM": {"Jabal Yibir"}, "SD": {"Jabal Arkanu"}, "SX": {"Pic Paradis"}}


def mountains(cc, land, area, table, atlas):
    """The highest point first, then the peaks that a school atlas names, then other high and well-known ones, spread out."""
    found, step = [], max(0.05, math.sqrt(area) / KM / 14)
    def add(name, metres, lng, lat, slack=0.0, apart=1.0):
        # The highest point often stands on the border itself, where a simplified outline can miss it.
        if any(fold(n) == fold(name) or math.hypot(a - lng, b - lat) < step * apart for n, _, a, b in found) or shapely.distance(land, shapely.Point(lng, lat)) > slack:
            return
        found.append([name, int(metres), round(lng, 4), round(lat, 4)])
    own = table[table.cc == cc]
    top = json.loads((OUT / f"profile/{cc}.json").read_text())["facts"].get("highest"); metres = top and top[1]
    if top: add(*top[:4], 0.06)
    for r in atlas.itertuples():
        if (metres is None or r.elevation <= max(metres, 1) * 1.01) and peak_name(r) not in NO_PEAK | BEYOND.get(cc, set()):
            add(peak_name(r), r.elevation, r.geometry.x, r.geometry.y, 0.03, 0.5)
    good = own[(own.elev > 0) & ((own.elev - own.dem).between(-60, 350))]
    score = good.elev * (1 + 0.12 * good.alt.fillna("").str.count(",").clip(upper=14))
    for r in good.assign(score=score).sort_values("score", ascending=False).head(160).itertuples():
        if len(found) >= 16:
            break
        if metres is None or r.elev <= metres:
            add(r.name, r.elev, r.lng, r.lat)
    return found[:1] + sorted(found[1:], key=lambda r: -r[1])


SHORT = {"Mts.": "Mountains", "Mtns.": "Mountains", "Ra.": "Range", "Pen.": "Peninsula", "Is.": "Islands", "I.": "Island", "Arch.": "Archipelago", "Pl.": "Plateau", "Plat.": "Plateau", "CORD.": "Cordillera", "Des.": "Desert"}
CLASSES = {"Range/mtn": "range", "Foothills": "range", "Plateau": "plateau", "Desert": "desert", "Plain": "plain", "Lowland": "plain", "Basin": "basin", "Depression": "basin", "Valley": "valley", "Gorge": "valley", "Delta": "delta", "Wetlands": "wetland", "Tundra": "plain",
         "Pen/cape": "cape", "Peninsula": "cape", "Isthmus": "cape", "Coast": "coast", "Island": "island", "Island group": "island", "Geoarea": "area"}


# Names that Natural Earth spells wrongly, or that mean nothing to a reader.
SPELLING = {"Serra da Mantiquiera": "Serra da Mantiqueira", "Serra do Espinho": "Serra do Espinhaço", "Selva": ""}


def plain_name(name, english):
    name = " ".join(SHORT.get(w, w) for w in (name or english or "").split())
    if name.isupper():
        name = name.title()
    name = re.sub(r"(?<= )(?:Of|The|De|Du|Do|Da|Dos|Das|Del|Des|Di|And|Y)(?= )", lambda m: m.group(0).lower(), name)
    if name in SPELLING:
        return SPELLING[name]
    # The English field sometimes names the highest peak instead of the range.
    return english if isinstance(english, str) and difflib.SequenceMatcher(None, fold(name), fold(english)).ratio() > 0.55 else name


def spine(shape):
    """Label point, length in km, and the angle at which a long shape lies on a Mercator map."""
    big = max(shapely.get_parts(shape), key=lambda p: p.area)
    k = math.cos(math.radians(big.centroid.y))
    flat = shapely.transform(big, lambda c: np.column_stack([c[:, 0] * k, c[:, 1]]))
    box = shapely.get_coordinates(shapely.minimum_rotated_rectangle(flat))
    if len(box) < 4:
        return None
    a, b = box[1] - box[0], box[2] - box[1]
    long, short = (a, b) if np.hypot(*a) >= np.hypot(*b) else (b, a)
    angle = math.degrees(math.atan2(long[1], long[0])); angle = (angle + 90) % 180 - 90
    ratio = np.hypot(*long) / max(np.hypot(*short), 1e-6)
    p = big.centroid if big.contains(big.centroid) else shapely.maximum_inscribed_circle(big).centroid if hasattr(shapely, "maximum_inscribed_circle") else big.representative_point()
    if not big.contains(p): p = big.representative_point()
    return round(p.x, 3), round(p.y, 3), round(float(np.hypot(*long)) * KM), -round(angle) if ratio > 1.9 and abs(angle) < 78 else 0


def physical(cc, land, area, shapes, tree):
    out = []
    for i in tree.query(land, predicate="intersects"):
        r = shapes.iloc[i]
        part = shapely.intersection(r.geometry, land)
        if part.is_empty or part.area < 1e-5 or (part.area < 0.004 * land.area and part.area < 0.5 * r.geometry.area):
            continue
        if part.area > 0.75 * land.area and CLASSES[r.FEATURECLA] not in ("range", "desert"):
            continue  # a peninsula or an island that is the whole country would only repeat its name
        if r.label == "Plateau of Tibet" and cc not in ("CN", "IN"):
            continue  # the drawn shape also covers the Himalaya
        got = spine(shapely.multipolygons([p for p in shapely.get_parts(shapely.get_parts(part)) if p.geom_type == "Polygon"]) if part.geom_type != "Polygon" else part)
        if got:
            out.append([r.label, CLASSES[r.FEATURECLA], got[0], got[1], got[2], got[3]])
    return sorted(out, key=lambda r: -r[4])[:40]


# ---------------------------------------------------------------- figures by state for the United States and Canada


def united_states(units):
    key = {fold(u.full): u.key for u in units.itertuples()} | {fold(u.name): u.key for u in units.itertuples()}
    out = {}
    t = pd.read_csv(RAW / "mcs/states.csv", encoding="cp1252")
    for r in t.itertuples(index=False):
        k = key.get(fold(str(r[2])))
        if k and not pd.isna(r[3]):
            goods = [g for g in dict.fromkeys(good_of(p.strip()) for p in str(r[6]).strip(" .").split(",")) if g]
            out[k] = {"value": int(r[3]), "rank": rounded(r[4]), "principal": str(r[6]).strip(" ."), "goods": goods, "year": 2025}
    d = pd.read_excel(RAW / "eia/prod.xlsx", sheet_name="Data").set_index(["StateCode", "MSN"])
    for msn, name, scale in (("PAPRP", "oil", 1 / 366), ("NGMPP", "gas", 0.0283168466 / 1000), ("CLPRP", "coal", 0.90718474)):
        for (state, code), value in d[2024].items():
            if code == msn and f"US-{state}" in set(units.key) and value * scale > 0.05:
                out.setdefault(f"US-{state}", {})[name] = round(value * scale, 1)
    return out


def canada(units):
    key = {fold(u.full): u.key for u in units.itertuples()}
    out = {}
    def table(n):
        t = pd.read_csv(io.BytesIO(zipfile.ZipFile(RAW / f"statcan/{n}.zip").read(f"{n}.csv")), low_memory=False)
        return t[t.REF_DATE.str.startswith("2025") & t.VALUE.notna()]
    oil, gas, coal = table(25100063), table(25100055), table(25100046)
    for name, part, scale in (("oil", oil[(oil.iloc[:, 3] == "Crude oil production") & (oil.UOM == "Barrels")], 1 / 365 / 1000), ("gas", gas[(gas.iloc[:, 3] == "Marketable production") & (gas.UOM == "Cubic metres")], 1000 / 1e9),
                              ("coal", coal[(coal.iloc[:, 3] == "Total all coal types and uses") & (coal["Coal volume"] == "Production")], 1)):
        months = part.groupby("GEO").VALUE.agg(["sum", "count"])
        for geo, r in months.iterrows():
            k = key.get(fold(geo))
            if k and r["count"] >= 11 and r["sum"] * scale > 0.05:
                out.setdefault(k, {"year": 2025})[name] = round(r["sum"] * scale, 1)
    return out


# ---------------------------------------------------------------- one place


def region_record(u, stat, official, info, mix, sites, seat, extra):
    """Everything about one region that the card, the table and the map colours need."""
    kind = KIND_OF.get(u.key) or KINDS.get(u.cc) or (info.get("kind") or "").replace("_", " ").strip().lower()
    goods = {}
    for s in sites:
        for g, worth in s["worth"].items():
            old = goods.setdefault(g, [0, 0.0]); old[0] += 1; old[1] += worth
    name = RENAME.get(u.key, u.name)
    rec = {
        "k": f"{u.cc}-{slug(name)}" if u.cc in BY_NAME else u.key, "n": name, "km2": rounded(u.km2, 0 if u.km2 >= 10 else 2), "lakes": rounded(u.lakes, 0 if u.lakes >= 10 else 1) if u.lakes > 0.005 * u.km2 else None, "kind": kind or None, "what": info.get("what"), "note": NOTES.get(u.key), "seat": seat,
        "pop": official[0] if official else rounded(stat["pop"]), "popYear": official[1] if official else None, "income": [rounded(v) for v in stat["gdp"]] if any(v for v in stat["gdp"]) else None,
        "crops": [[CROPS[c], rounded(ha)] for c, ha in stat["crops"][:14] if ha >= 1], "cropland": rounded(stat["cropland"]), "herds": {k: rounded(v) for k, v in stat["herds"].items() if v and v >= 1},
        "goods": [[g, n] for g, (n, w) in sorted(goods.items(), key=lambda x: -x[1][1])], "power": mix or None, "tas": stat["tas"], "pr": [rounded(v) for v in stat["pr"]] if stat["pr"] else None, "state": extra,
    }
    native = u.native if isinstance(u.native, str) and fold(u.native) != fold(rec["n"]) else None
    rec["native"] = native
    return {k: v for k, v in rec.items() if v not in (None, [], {})}


def site_record(s, index):
    """[key, capacity, unit, form] for each product, most valuable first."""
    order = sorted(s["goods"], key=lambda g: -s["worth"].get(g, 0))
    goods = [trimmed([g, rounded(s["goods"][g]["cap"], 1 if (s["goods"][g]["cap"] or 0) < 100 else 0) if s["goods"][g]["cap"] else None, s["goods"][g]["unit"], s["goods"][g]["form"], 1 if s["goods"][g]["shared"] else None]) for g in order]
    rec = {"n": s["name"], "at": [round(s["lng"], 4), round(s["lat"], 4)] if s.get("q") is not None else None, "r": index.get(s.get("key")), "g": goods, "mine": 1 if s["mine"] else 0, "q": s["q"] or None, "firm": calm(s.get("firm")), "place": s.get("place") if s.get("place") not in ("NA", "", None) else None,
           "src": s["src"], "staff": s.get("staff"), "parts": s.get("parts")}
    return {k: v for k, v in rec.items() if v is not None}


def main_view(geo):
    """Box around the main land of a place: the largest pieces that together hold 99% of it, without tiny islands far away."""
    t, (x0, y0, x1, y1) = geo["transform"], geo["bbox"]
    arcs = [np.cumsum(np.array(a, dtype=float), axis=0) * t["scale"] + t["translate"] for a in geo["arcs"]]
    ring = lambda ids: np.concatenate([arcs[i] if i >= 0 else arcs[~i][::-1] for i in ids])
    shapes = []
    for g in geo["objects"]["regions"]["geometries"]:
        shapes += [shapely.make_valid(shapely.Polygon(ring(p[0]))) for p in ([g["arcs"]] if g["type"] == "Polygon" else g.get("arcs", [])) if len(ring(p[0])) > 3]
    parts = shapely.get_parts(shapely.union_all(shapes)); b = shapely.bounds(parts)
    inside = (b[:, 0] >= x0 - 0.05) & (b[:, 1] >= y0 - 0.05) & (b[:, 2] <= x1 + 0.05) & (b[:, 3] <= y1 + 0.05)
    parts, b = parts[inside], b[inside]
    if not len(parts): return geo["bbox"]
    size = shapely.area(parts) * np.cos(np.radians(np.clip((b[:, 1] + b[:, 3]) / 2, -85, 85))); order = np.argsort(-size)
    keep = order[: int(np.searchsorted(np.cumsum(size[order]), size.sum() * 0.99)) + 1]
    return [round(float(v), 3) for v in (b[keep, 0].min(), b[keep, 1].min(), b[keep, 2].max(), b[keep, 3].max())]


def room_for_label(view, rows):
    """The label of a capital stands to the right of it. At the eastern edge the view gets wider, so that the whole name is on the map."""
    capital = next((t for t in rows if t["capital"]), None); wide = view[2] - view[0]
    if not capital or wide > 90: return view
    end = capital["lng"] + wide * (0.014 * len(capital["name"]) - 0.06)  # a letter takes 1.4% of the width of the map, whose margin is about 8%
    return [*view[:2], round(max(view[2], end), 3), view[3]]


def key_on_right(view, land):
    """Whether the key of the map covers less land in the lower right corner than in the lower left one, on a map of 780 by 710 pixels."""
    w, s, e, n = view; shrink = math.cos(math.radians((s + n) / 2)); k = min(668 / max((e - w) * shrink, 1e-6), 579 / max(n - s, 1e-6))  # pixels per degree
    x, y = (w + e) / 2, (s + n) / 2; low, high = y - (676 - 360) / k, y - (486 - 360) / k
    def covered(left):
        a, b = (x + (px - 390) / (k * shrink) for px in (left, left + 310)); box = shapely.box(a, low, b, high)
        return shapely.area(shapely.intersection(land, box)) / box.area
    left, right = covered(14), covered(456)
    return left > 0.08 and right < left * 0.6


D = None  # the small tables that every place needs. The outlines are large, so place() reads them for one place at a time.


def load():
    global D
    D = SimpleNamespace()
    for name in ("stats", "people", "people_from", "towns", "sites", "power", "relief"):
        setattr(D, name, json.loads((WORK / f"{name}.json").read_text()))
    D.peaks, D.heritage, D.claims = peak_table(), heritage(), claim_rows()
    D.atlas = gpd.read_file(RAW / "ne/ne_10m_geography_regions_elevation_points.geojson")
    D.atlas = D.atlas[(D.atlas.featurecla == "mountain") & D.atlas.name.notna()].sort_values("scalerank")
    D.atlas_tree = shapely.STRtree(D.atlas.geometry.values)
    shapes = gpd.read_file(RAW / "ne/ne_10m_geography_regions_polys.geojson")
    shapes = shapes[shapes.FEATURECLA.isin(CLASSES)].reset_index(drop=True)
    shapes["geometry"] = shapely.make_valid(shapes.geometry.values)
    shapes["label"] = [plain_name(a, b) for a, b in zip(shapes.NAME, shapes.NAME_EN)]
    D.shapes = shapes[shapes.label != ""].reset_index(drop=True)
    D.shape_tree = shapely.STRtree(D.shapes.geometry.values)
    air = pd.read_csv(RAW / "ourairports/airports.csv", keep_default_na=False)
    air = air[(air.scheduled_service == "yes") & (air.iata_code != "") & air.type.isin(["large_airport", "medium_airport", "small_airport"])]
    D.airports = air.assign(rank=air.type.map({"large_airport": 1, "medium_airport": 2, "small_airport": 3}))
    D.ports = gpd.read_file(RAW / "ne/ne_10m_ports.geojson")
    D.port_tree = shapely.STRtree(D.ports.geometry.values)
    label = gpd.read_file(RAW / "ne/ne_10m_admin_0_countries.geojson", ignore_geometry=True).drop_duplicates("ISO_A2_EH").set_index("ISO_A2_EH")
    D.label = {cc: (float(x), float(y)) for cc, x, y in zip(label.index, label.LABEL_X, label.LABEL_Y)}


def claim_rows():
    """Disputed areas of each place: name, who holds and who claims it, position."""
    out = {}
    for name, part in gpd.read_parquet(WORK / "disputed.parquet").groupby("name", sort=False):
        largest = part.iloc[int(shapely.area(part.geometry.values).argmax())]
        at = largest.geometry.representative_point()
        for cc in largest["of"].split():
            out.setdefault(cc, []).append([name, largest.note, round(at.x, 3), round(at.y, 3)])
    return out


def airport_rows(cc, towns):
    """Name, code, position, size class, city. The airports of the largest cities come first within a class."""
    def reach(r):
        return max((t["pop"] for t in towns if abs(t["lat"] - r.latitude_deg) < 0.6 and distance((t["lng"], t["lat"]), (r.longitude_deg, r.latitude_deg)) < 55), default=0)
    rows = sorted(D.airports[D.airports.iso_country == cc].itertuples(index=False), key=lambda r: (r.rank, -reach(r)))
    known = {fold(t["name"]): t["name"] for t in reversed(towns)}
    return [trimmed([r.name, r.iata_code, round(r.longitude_deg, 3), round(r.latitude_deg, 3), int(r.rank), known.get(fold(city := re.sub(r"\s*\(.*?\)|[,/].*$", "", r.municipality).strip()), city)]) for r in rows]


def port_rows(land, towns):
    """Name, position, rank. Natural Earth writes "Belem"; the town of that name nearby has the right spelling. It lists some ports twice."""
    rows, out = [], []
    for i in D.port_tree.query(land, predicate="dwithin", distance=0.15):
        name, at = D.ports["name"][i], D.ports.geometry[i]
        near = [t["name"] for t in towns if fold(t["name"]) == fold(name) and distance((t["lng"], t["lat"]), (at.x, at.y)) < 40]
        rows.append([near[0] if near else name, round(at.x, 3), round(at.y, 3), int(D.ports.scalerank[i])])
    for port in sorted(rows, key=lambda p: p[3]):
        if not any(port[0] == other[0] and distance(port[1:3], other[1:3]) < 30 for other in out):
            out.append(port)
    return out


def too_many(rows):
    """Towns with many more people than their whole region: the figure is old, or belongs to another place. A capital or a large city can reach beyond a small region."""
    for t in rows:
        if not t["region"] or t["capital"] or t["pop"] >= 200000: continue
        official = D.people.get(t["region"]); people = official[0] if official else D.stats[t["region"]]["pop"]
        if people and t["pop"] > 1.3 * people and (official or not t["year"]): yield t


def place(cc):
    """Write the files of one place. Returns what the world view and the search list need."""
    part, land = outlines("units", cc), outlines("countries", cc).geometry[0]; shapely.prepare(land)
    part["km2"] = part.key.map(AREAS).fillna(part.km2)
    index = {k: i for i, k in enumerate(part.key)}
    rows = D.towns["towns"].get(cc, []); wrong = list(too_many(rows)); out = [f"{t['name']} {t['pop']:,}" for t in wrong]
    for t in wrong: t.update(pop=0, guess=False, urban=False, un=False, year=None, around=None, wide=None, land=None)
    seat = {k: i for i, t in enumerate(rows) for k in t["seat"]}
    extra = united_states(part) if cc == "US" else canada(part) if cc == "CA" else {}
    mine = D.sites.get(cc, []); by_key = {}
    for s in mine: by_key.setdefault(s.get("key"), []).append(s)
    mix = D.power.get(cc, {}).get("mix", {})
    regions = [region_record(u, D.stats[u.key], D.people.get(u.key), D.towns["regions"].get(u.key, {}), mix.get(u.key), by_key.get(u.key, []), seat.get(u.key), extra.get(u.key)) for u in part.itertuples()]
    area = float(part.km2.sum()) if len(part) else float(land.area * KM**2 * math.cos(math.radians(land.centroid.y)))
    listed = D.heritage.get(cc, [])
    tz = list(dict.fromkeys(t["tz"] for t in rows))
    record = {
        "regions": regions, "popFrom": D.people_from.get(cc), "status": STATUS.get(cc), "claims": D.claims.get(cc),
        # name, lng, lat, people, region, 1 capital + 2 seat of a region + 4 people is an estimate + 8 people of the whole urban area + 16 figure from the table of the United Nations, height, local name, description, airport, port, time zone,
        # people in the whole district that an estimate replaces, km² of the municipality that the figure covers, year of the figure, people of the urban area around the town, year of that figure
        "towns": [trimmed([t["name"], t["lng"], t["lat"], t["pop"], index.get(t["region"], -1), (1 if t["capital"] else 0) + (2 if t["seat"] else 0) + (4 if t.get("guess") else 0) + (8 if t["urban"] else 0) + (16 if t["un"] else 0), t["elev"], t["local"], t["what"], t.get("air"), t.get("port"), tz.index(t["tz"]) or None, t.get("wide") or None, t.get("land") or None, t["year"], *(t["around"] or [])]) for t in rows], "tz": tz,
        "sites": [site_record(s, index) for s in mine], "power": [[*p[:5], index.get(p[5], -1)] for p in D.power.get(cc, {}).get("plants", [])],
        # capacity of the listed stations in % of the national capacity, by kind; and of all stations in the sums by region, where the list holds only the largest ones
        "cover": D.power.get(cc, {}).get("cover"), "known": D.power.get(cc, {}).get("known"),
        # UNESCO number, name, year, 0 cultural 1 natural 2 mixed, lng, lat, region, 1 in danger, parts of the site in this place
        "heritage": [trimmed([h["id"], h["name"], h["year"], h["kind"], *([round(v, 4) for v in h["at"]] if h["at"] else (None, None)), index.get(h["region"], -1), 1 if h["danger"] else None, h["parts"] if h["parts"] > 1 else None]) for h in listed],
        "airports": airport_rows(cc, rows), "ports": port_rows(land, rows),
        "peaks": mountains(cc, land, area, D.peaks, D.atlas.iloc[D.atlas_tree.query(land, predicate="dwithin", distance=0.03)]) if cc != "AQ" else [],
        "nature": physical(cc, land, area, D.shapes, D.shape_tree), "relief": [{"f": r["f"].split("/")[-1], "box": r["box"]} for r in D.relief.get(cc, [])],
    }
    write_json(OUT / f"places/{cc}.json", curly({k: v for k, v in record.items() if v not in (None, [], {})}))
    text = {"regions": {str(i): [r["wiki"], r["text"]] for i, k in enumerate(part.key) if (r := D.towns["regions"].get(k)) and r.get("text")}, "towns": {str(i): [t["wiki"], t["text"]] for i, t in enumerate(rows) if t.get("text")},
            "heritage": {str(h["id"]): curly(h["text"]) for h in listed if h["text"]}}
    text = {k: v for k, v in text.items() if v}
    if text: write_json(OUT / f"text/{cc}.json", text)
    geo = json.loads((OUT / f"geo/{cc}.json").read_text())
    at = D.label.get(cc)  # where Natural Earth puts the name of the country
    if not at or shapely.distance(land, shapely.Point(at)) >= 2:
        p = max(shapely.get_parts(land), key=lambda g: g.area).representative_point(); at = p.x, p.y
    view = geo["bbox"] if cc == "AQ" else room_for_label(main_view(geo), rows)
    return SimpleNamespace(
        cc=cc, world={"view": view, "km2": rounded(area, 0 if area >= 10 else 2), "label": [round(at[0], 2), round(at[1], 2)], **({"right": 1} if cc != "AQ" and key_on_right(view, land) else {})},
        regions=[[cc, i, r["n"], *([r["native"]] if r.get("native") else [])] for i, r in enumerate(regions)],
        towns=[trimmed([cc, i, t["name"], t["pop"], t["local"]]) for i, t in enumerate(rows) if t["pop"] >= 25000 or t["capital"] or t["seat"]],
        line=f"{cc} {len(regions)} regions {len(rows)} towns {len(mine)} sites {len(listed)} heritage {len(record['peaks'])} peaks {len(record['nature'])} names" + (f"; more people than their region: {', '.join(out)}" if out else ""))


def main():
    load()
    if sys.argv[1:]:  # only the files of these places
        for cc in sys.argv[1:]: print(place(cc).line, flush=True)
        return
    world, search = {}, {"regions": [], "towns": []}
    for p in map(place, sorted(PLACES)):  # one after the other: the outlines of a place can need 1 GB
        world[p.cc] = p.world; search["regions"] += p.regions; search["towns"] += p.towns; print(p.line, flush=True)
    towns = D.towns
    search["towns"].sort(key=lambda t: -(t[3] if len(t) > 3 else 0))
    write_json(OUT / "search.json", curly(search))

    # Country labels, capitals and large towns for the view of the whole world, and names of seas.
    large = sorted(((cc, t) for cc, rows in towns["towns"].items() for t in rows if t["capital"] or t["pop"] >= 900000), key=lambda x: -x[1]["pop"])
    sea = gpd.read_file(RAW / "ne/ne_10m_geography_marine_polys.geojson")
    water = []
    for r in sea.itertuples():
        if isinstance(r.name_en, str) and r.featurecla in ("ocean", "sea", "gulf", "bay", "strait", "channel", "sound"):
            got = spine(shapely.make_valid(r.geometry))
            if got: water.append([{"Sea of Japan": "Sea of Japan (East Sea)"}.get(r.name_en, r.name_en), got[0], got[1], int(r.scalerank), got[2], got[3]])
    write_json(OUT / "world.json", {"places": world, "towns": [[curly(t["name"]), t["lng"], t["lat"], t["pop"], cc, 1 if t["capital"] else 0] for cc, t in large], "water": water})
    # The app reads the names and map symbols of products from the same table.
    write_json(REPO / "src/data/goods.json", {"groups": GROUPS, "goods": {k: v[:3] for k, v in GOODS.items()}})
    print({k: f"{sum(f.stat().st_size for f in (OUT / k).iterdir()) / 1e6:.1f} MB" for k in ("places", "text")}, "search", (OUT / "search.json").stat().st_size // 1024, "KB; world", (OUT / "world.json").stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
