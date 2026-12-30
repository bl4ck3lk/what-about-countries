"""Step 2. One TopoJSON file per place: regions, neighbours, borders, rivers, lakes, label points.

mapshaper simplifies the regions and the neighbours together, so shared borders stay identical.
Sources: Overture Maps divisions; Natural Earth rivers, lakes, physical names.
"""
import json
import math
import re
import subprocess
import sys
from functools import lru_cache

import duckdb
import geopandas as gpd
import numpy as np
import rasterio
import shapely
from rapidfuzz import fuzz
from rasterio.windows import from_bounds
from shapely.strtree import STRtree

from common import OUT, PLACES, RAW, WORK, curly, each, fold, outlines, write_json
from units import ashore, polygons

R = 6371.0088
MAPSHAPER = "mapshaper@0.8.38"
SPECIAL = {"AQ"}
LIMIT, LIMIT_LARGE = 360_000, 650_000
CITY = 90  # km: up to this size, a map shows single bays


def merc(lat):
    lat = max(-85.0, min(85.0, lat))
    return math.degrees(math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)))


def unmerc(y):
    return math.degrees(2 * math.atan(math.exp(math.radians(y))) - math.pi / 2)


def move(geom, dx):
    # Pieces that were cut at the 180° line stop a hair short of it. Snap them so that they join again.
    return shapely.transform(geom, lambda c: np.column_stack([np.where(np.abs(np.abs(c[:, 0]) - 180) < 1e-4, np.sign(c[:, 0]) * 180, c[:, 0]) + dx, c[:, 1]]))


def one_side(geom):
    """Put a place that crosses the 180° line on one side of it, and close the seam."""
    x0, _, x1, _ = geom.bounds
    if x1 - x0 < 180:
        return geom, 0
    parts = shapely.get_parts(geom)
    centre = shapely.get_x(shapely.centroid(parts))
    west, east = parts[centre < 0], parts[centre >= 0]
    if shapely.area(west).sum() > shapely.area(east).sum() and "KI" != one_side.cc:
        return shapely.union_all([*[move(p, 0) for p in west], *[move(p, -360) for p in east]]), -1
    return shapely.union_all([*[move(p, 0) for p in east], *[move(p, 360) for p in west]]), 1


one_side.cc = ""


@lru_cache(1)
def population():
    return rasterio.open(RAW / "worldpop/pop2025.tif")


def people(polys):
    """Rough population of each polygon, from the bounding box of the grid."""
    out = []
    src = population()
    for p in polys:
        x0, y0, x1, y1 = p.bounds
        shift = -360 if x0 >= 180 else 360 if x1 <= -180 else 0
        x0, x1 = max(-180, x0 + shift), min(180, x1 + shift)
        if x1 <= x0 or y1 <= -60:
            out.append(0.0); continue
        pad = 0.01
        a = src.read(1, window=from_bounds(x0 - pad, y0 - pad, x1 + pad, y1 + pad, src.transform), boundless=True, fill_value=0)
        out.append(float(a[a > 0].sum()))
    return np.array(out)


def split_parts(polys, pops, areas):
    """Cut off far-away pieces (Alaska, the Canaries) so that the first view fits where most people live."""
    boxes = np.array([(b[0], merc(b[1]), b[2], merc(b[3])) for b in shapely.bounds(polys)])

    def size(idx):
        b = boxes[idx]; pad = 0.02
        return (b[:, 2].max() - b[:, 0].min() + pad) * (b[:, 3].max() - b[:, 1].min() + pad)

    def cut(idx, first):
        best = None
        if not first and km_size(view_box(polys[idx])) < 1000:
            return None  # one island group: the Canaries, Hawaii, the Azores
        for lo, hi in ((0, 2), (1, 3)):
            order = idx[np.argsort(boxes[idx, lo])]
            reach = np.maximum.accumulate(boxes[order, hi])
            for i in np.nonzero(boxes[order[1:], lo] > reach[:-1] + 0.02)[0]:
                a, b = order[: i + 1], order[i + 1 :]
                small, big = (a, b) if pops[a].sum() + areas[a].sum() * 1e-3 < pops[b].sum() + areas[b].sum() * 1e-3 else (b, a)
                # For the main part, count everything that was cut off so far, not only this step.
                share = 1 - pops[big].sum() / pops.sum() if first and pops.sum() > 500 else 1 - areas[big].sum() / areas[idx].sum()
                gain = 1 - size(big) / size(idx)
                if (not first and gain > 0.5) or (share < 0.01 and gain > 0.15) or (share < 0.06 and gain > 0.35) or (share < 0.12 and gain > 0.8):
                    if best is None or gain > best[0]:
                        best = (gain, big, small)
        return best

    def run(idx, first):
        found = cut(idx, first)
        return run(found[1], first) + run(found[2], False) if found else [idx]

    parts = run(np.arange(len(polys)), True)
    return parts[:1] + sorted(parts[1:], key=lambda i: -(pops[i].sum() + areas[i].sum() * 10))


def view_box(polys):
    b = shapely.bounds(polys)
    return [b[:, 0].min(), b[:, 1].min(), b[:, 2].max(), b[:, 3].max()]


def window(box, margin=0.45, wide=1.7, tall=1.0):
    """The area around a part that wide and tall screens show, in degrees."""
    x0, y0, x1, y1 = box[0], merc(box[1]), box[2], merc(box[3])
    w, h = max(x1 - x0, 0.05), max(y1 - y0, 0.05)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    w, h = max(w, h * wide), max(h, w / tall)
    w, h = w * (1 + 2 * margin), h * (1 + 2 * margin)
    return [cx - w / 2, max(-85.0, unmerc(cy - h / 2)), cx + w / 2, min(85.0, unmerc(cy + h / 2))]


def km_size(box):
    lat = math.radians((box[1] + box[3]) / 2)
    return max((box[2] - box[0]) * 111.32 * math.cos(lat), (box[3] - box[1]) * 110.57)


def feature(geom, **props):
    return '{"type":"Feature","properties":%s,"geometry":%s}' % (json.dumps(props, ensure_ascii=False), shapely.to_geojson(geom))


def polygonal(geom):
    parts = [p for p in shapely.get_parts(geom) if p.geom_type in ("Polygon", "MultiPolygon")]
    return shapely.union_all(parts) if len(parts) > 1 else (parts[0] if parts else shapely.Polygon())


def around(geoms, win):
    """Copies of each shape, moved across the 180° line where needed, that touch the window."""
    box = shapely.box(*win)
    for key, geom in geoms:
        for dx in (0, 360, -360):
            b = geom.bounds
            if b[0] + dx > win[2] or b[2] + dx < win[0] or b[1] > win[3] or b[3] < win[1]:
                continue
            piece = shapely.clip_by_rect(move(geom, dx) if dx else geom, *win)
            if not piece.is_empty and shapely.intersects(box, piece):
                yield key, piece


class Encoder:
    """Adds extra lines and polygons to a TopoJSON file."""

    def __init__(self, topo):
        self.topo = topo
        self.scale, self.shift = topo["transform"]["scale"], topo["transform"]["translate"]

    def arc(self, coords):
        q = np.round((np.asarray(coords)[:, :2] - self.shift) / self.scale).astype(int)
        keep = np.concatenate([[True], np.any(np.diff(q, axis=0) != 0, axis=1)])
        q = q[keep]
        if len(q) < 2:
            return None
        self.topo["arcs"].append(np.vstack([q[:1], np.diff(q, axis=0)]).tolist())
        return len(self.topo["arcs"]) - 1

    def line(self, geom, props):
        arcs = [a for a in (self.arc(shapely.get_coordinates(p)) for p in shapely.get_parts(geom) if p.geom_type == "LineString") if a is not None]
        return {"type": "MultiLineString", "arcs": [[a] for a in arcs], "properties": props} if arcs else None

    def polygon(self, geom, props):
        out = []
        for p in shapely.get_parts(geom):
            if p.geom_type != "Polygon":
                continue
            rings = [self.arc(r.coords) for r in (p.exterior, *p.interiors)]
            if rings[0] is not None and len(self.topo["arcs"][rings[0]]) > 3:
                out.append([[r] for r in rings if r is not None])
        return {"type": "MultiPolygon", "arcs": out, "properties": props} if out else None


@lru_cache(1)
def disputed_lines():
    con = duckdb.connect(); con.execute("INSTALL spatial; LOAD spatial; SET geometry_always_xy=true;")
    rows = con.execute(f"SELECT ST_AsWKB(geometry) FROM read_parquet('{RAW}/overture/boundary_admin.parquet') WHERE is_disputed").fetchall()
    lines = [shapely.simplify(g, 0.0005) for g in shapely.from_wkb([bytes(r[0]) for r in rows])]
    # Overture has no line for these: the Line of Control and the Crimean isthmus.
    ne = gpd.read_file(RAW / "ne/ne_10m_admin_0_boundary_lines_disputed_areas.geojson")
    lines += list(ne.geometry)
    return STRtree(lines), lines


def split_arcs(topo, km):
    """Work out what each arc separates: regions, countries, a disputed border, or land and sea."""
    scale, shift = np.array(topo["transform"]["scale"]), np.array(topo["transform"]["translate"])
    users = {}

    def walk(node, owner):
        for x in node:
            if isinstance(x, list):
                walk(x, owner)
            else:
                users.setdefault(x if x >= 0 else ~x, set()).add(owner)

    for name, obj in topo["objects"].items():
        for g in obj["geometries"]:
            if g.get("type"):
                p = g["properties"]
                walk(g["arcs"], ("r", p["i"]) if name == "regions" else ("c", p["cc"]) if name == "context" else ("d", p["name"]))
    tree, lines = disputed_lines()
    tol = max(0.004, km / 111 * 2.5)
    out = {"region": [], "country": [], "disputed": []}
    for i, who in users.items():
        if len(who) < 2:
            continue
        kinds = {w[0] for w in who}
        if kinds == {"r"}:
            out["region"].append(i); continue
        if "d" in kinds:
            out["disputed"].append(i); continue
        pts = np.cumsum(np.array(topo["arcs"][i]), axis=0) * scale + shift
        x = (pts[:, 0] + 180) % 360 - 180
        points = shapely.points(x, pts[:, 1])
        near = np.zeros(len(points), bool)
        hit, _ = tree.query(points, predicate="dwithin", distance=tol)
        near[hit] = True
        out["disputed" if near.mean() > 0.55 else "country"].append(i)
    return {k: {"type": "GeometryCollection", "geometries": [{"type": "MultiLineString", "arcs": [[i] for i in v]}] if v else []} for k, v in out.items()}


def coast(topo, wins):
    """Arcs that only one shape uses are coast, unless they run along the edge of the window."""
    scale, shift = np.array(topo["transform"]["scale"]), np.array(topo["transform"]["translate"])
    count = {}

    def walk(node):
        for x in node:
            if isinstance(x, list):
                walk(x)
            else:
                count[x if x >= 0 else ~x] = count.get(x if x >= 0 else ~x, 0) + 1

    for obj in topo["objects"].values():
        for g in obj["geometries"]:
            if g.get("type"):
                walk(g["arcs"])
    out = []
    eps = scale * 2.5
    for i, n in count.items():
        if n > 1:
            continue
        q = np.cumsum(np.array(topo["arcs"][i]), axis=0)
        pts = q * scale + shift
        seam, pole = np.abs(np.abs(pts[:, 0]) - 180) < eps[0], pts[:, 1] < -84.9
        edge = seam[:-1] & seam[1:] | pole[:-1] & pole[1:]
        for w in wins:
            for axis, value in ((0, w[0]), (0, w[2]), (1, w[1]), (1, w[3])):
                on = np.abs(pts[:, axis] - value) < eps[axis]
                edge |= on[:-1] & on[1:]
        if not edge.any():
            out.append([i]); continue
        # Keep only the stretches that are real coast.
        start = None
        for k in range(len(edge) + 1):
            if k < len(edge) and not edge[k]:
                start = k if start is None else start
            elif start is not None:
                piece = q[start : k + 1]
                topo["arcs"].append(np.vstack([piece[:1], np.diff(piece, axis=0)]).tolist())
                out.append([len(topo["arcs"]) - 1]); start = None
    return out


WATER = re.compile(r"\b(?:Lakes?|Reservoir|Bay|Sea|Loch|Lough|Lagoon|Sound|Channel)\b", re.I)
LAKES = {
    "Bodensee": "Lake Constance", "Inarijrvi": "Lake Inari", "Eğirdir": "Lake Eğirdir", "Beyşehir": "Lake Beyşehir", "Lake Cheshi": "Lake Mweru Wantipa", "Nam Co": "Namtso",
    "Lago Buenos Aires": "Lake General Carrera / Buenos Aires", "Lago San Martín": "Lake O’Higgins / San Martín", "Laguna Chil": "Laguna de Chila", "Lake Disappointment": "Kumpupintil Lake",
    "Grand Lake": "Grand Lake", "Laguna de Bay": "Laguna de Bay", "Lago La Plata": "Lake La Plata", "Banggong Co": "Pangong Tso", "Gyaring Co": "Gyaring Co", "Po Hu": "Po Lake", "Biwa Ko": "Lake Biwa",
    "Lac Seul": "Lac Seul", "Lac Saint-Jean": "Lac Saint-Jean", "Professor Doctor Ingenieur W. J. Van Blommestein Meer": "Brokopondo Reservoir", "Bhumphol K. K. Nam": "Bhumibol Reservoir",
    "Obanbori Qayroqum": "Kayrakkum Reservoir", "Toktogul Suu Saktagychy": "Toktogul Reservoir", "Tengiz Köli": "Lake Tengiz", "Kauno marios": "Kaunas Reservoir", "Jezioro Dąbie": "Lake Dąbie",
    "Lokan Tekojarvi": "Lokka Reservoir", "Schweriner See": "Lake Schwerin", "Etang Saumâtre": "Étang Saumâtre", "Kenohan Jempang": "Lake Jempang", "Embalse de Entrepeas": "Entrepeñas Reservoir",
    "Represa Furnas": "Furnas Reservoir", "Presa Nezahualcyotl": "Nezahualcóyotl Reservoir",
}
LOCAL = re.compile(r"^(?:Lago|Lac(?! (?:l[ae]|d\w+|Île))|Ozero|Danau|Laguna|Lagoa|Buhayrat)\b(?: (?:di|de|do|d'))? ?| (?:Hu|Co|Nuur|Yumco|Ringeo|Kli|Köli|Ko‘l|Ozero)$")
DAMMED = re.compile(r"^(?:Presa|Represa|Embalse|Réservoir)\b(?: (?:de|do|da|del))? ?| Shuiku$")


def lake_name(name, english):
    """The usual English name of a lake. Natural Earth has it in two halves: "Great Bear Lake" and "Great Bear", "Lago di Garda" and "Garda", but also "Lake Victoria" and "Nyanza"."""
    name, english = (re.sub(r" Dam$", " Reservoir", " ".join(v.split())) if isinstance(v, str) else "" for v in (name, english))
    if name in LAKES or not name: return LAKES.get(name, english)
    if "/" in english: english = ""
    if WATER.search(english): return english
    if kind := WATER.search(name):
        core = (name[: kind.start()] + name[kind.end() :]).strip()
        newer = english and english not in name and core in name and fuzz.ratio(fold(core), fold(LOCAL.sub("", english))) >= 60  # "Lake Taupō", "Kyiv Reservoir"
        return name.replace(core, LOCAL.sub("", english)) if newer else name
    for words, form in ((DAMMED, "{} Reservoir"), (LOCAL, "Lake {}")):
        if words.search(name) and not name.startswith(("Laguna ", "Lagoa ")): return form.format(words.sub("", english or name))
    return english if name.startswith(("Laguna ", "Lagoa ")) and english.startswith(("Laguna ", "Lagoa ")) else name


@lru_cache(1)
def world():
    """The shapes that every place needs."""
    nations = gpd.read_parquet(WORK / "countries.parquet").set_index("cc").geometry
    disputed = [((r["name"], r.note), r.geometry) for _, r in gpd.read_parquet(WORK / "disputed.parquet").iterrows()]
    rivers = gpd.read_file(RAW / "ne/ne_10m_rivers_lake_centerlines.geojson")
    label = lambda r: next((v for v in (r.name_en, r["name"]) if isinstance(v, str)), "")
    rivers = [((label(r), int(r.scalerank)), r.geometry, int(r.scalerank)) for _, r in rivers.iterrows() if r.geometry is not None]
    lakes = gpd.read_file(RAW / "ne/ne_10m_lakes.geojson")
    lakes = [((curly(lake_name(r["name"], r.name_en)), int(r.scalerank)), shapely.make_valid(r.geometry), int(r.scalerank)) for _, r in lakes.iterrows()]
    return nations, disputed, rivers, lakes


def build(cc):
    nations, disputed, rivers, lakes = world()
    units = list(enumerate(outlines("units", cc).geometry))
    me = nations[cc]
    neighbours = [(k, g) for k, g in nations.items() if k != cc]
    one_side.cc = cc
    whole, side = one_side(me) if cc not in SPECIAL else (me, 0)
    polys = np.array([p for p in shapely.get_parts(whole) if p.geom_type == "Polygon"])
    areas = shapely.area(polys) * np.cos(np.radians(shapely.get_y(shapely.centroid(polys)))) * 12364
    order = np.argsort(-areas)
    main = order[: min(len(order), 600)]
    parts = split_parts(polys[main], people(polys[main]), areas[main]) if cc not in SPECIAL else [np.arange(len(main))]
    boxes = [view_box(polys[main][p]) for p in parts if areas[main][p].sum() > 0.0005 * areas.sum() or people(polys[main][p]).sum() > 2000][:8] or [view_box(polys[main][parts[0]])]
    size = km_size(boxes[0])
    interval = max(0.008, size / 3200)
    if cc in SPECIAL:
        boxes, interval = [[-180, -85, 180, -60]], 3.0
    margin = 0.2 if size > 3500 else 0.3 if size > 1500 else 0.45
    wins = [window(b, margin if i == 0 else 0.2) for i, b in enumerate(boxes)] if cc not in SPECIAL else [[-180, -85, 180, -55]]

    work = WORK / "topo"; work.mkdir(parents=True, exist_ok=True)
    # mapshaper needs longitudes within ±180, so places across the 180° line travel through it with an offset.
    offset = 0 if min(w[0] for w in wins) >= -180 and max(w[2] for w in wins) <= 180 else round((min(w[0] for w in wins) + max(w[2] for w in wins)) / 2)
    files = {}
    def shift_own(g):
        if not side:
            return g
        moved = [move(p, 360 * side) if (shapely.get_x(p.centroid) < 0) == (side > 0) else move(p, 0) for p in shapely.get_parts(g)]
        return shapely.union_all(moved)
    own = [(i, polygonal(shift_own(g))) for i, g in units] or [(0, whole)]
    home = (lambda g: move(g, -offset)) if offset else (lambda g: g)
    files["regions"] = [feature(home(g), i=i) for i, g in own if not g.is_empty]
    context, conflict = {}, {}
    for win in wins:
        near = list(around(neighbours, win))
        if size < CITY and (coast_file := RAW / f"overture/coast/{cc}.parquet").exists() and near:
            # Next to Monaco or Singapore the usual outline of the neighbours is too coarse. The detailed coast covers them too.
            land = shapely.union_all(shapely.clip_by_rect(gpd.read_parquet(coast_file).geometry.values, *win))
            near = [(k, shapely.clip_by_rect(g, *win)) for (k, _), g in zip(near, ashore([polygons(g) for _, g in near], land, [whole], 0.03))]
        for key, piece in near:
            context.setdefault(key, []).append(piece)
        for key, piece in around(disputed, win):
            conflict.setdefault(key, []).append(piece)
    files["context"] = [feature(home(polygonal(shapely.union_all(g))), cc=k) for k, g in context.items()]
    files["disputed"] = [feature(home(polygonal(shapely.union_all(g))), name=k[0], note=k[1]) for k, g in conflict.items()]
    files = {k: [f for f in v if '"coordinates":[]' not in f] for k, v in files.items()}
    paths = []
    for name, feats in files.items():
        if feats:
            path = work / f"{cc}-{name}.geojson"; path.write_text('{"type":"FeatureCollection","features":[' + ",".join(feats) + "]}"); paths.append(path)
    smallest = min((2 * interval) ** 2, areas.sum() / 20000)
    span = max(w[2] for w in wins) - min(w[0] for w in wins)
    quant = int(min(2e5, max(1e4, span * 111 * math.cos(math.radians((wins[0][1] + wins[0][3]) / 2)) / (interval / 4))))
    result = work / f"{cc}.json"
    # Fjord and island coasts (Canada, Norway) can still be too heavy; coarsen until the file fits.
    for _ in range(8):
        cmd = ["npx", "--yes", MAPSHAPER, "-i", *map(str, paths), "combine-files", "snap", "-rename-layers", ",".join(p.stem.split("-", 1)[1] for p in paths),
               "-filter-islands", "target=*", f"min-area={smallest:.6f}km2", "-simplify", "weighted", f"interval={interval * 1000:.1f}", "keep-shapes",
               "-o", str(result), "format=topojson", f"quantization={quant}", "target=*", "force"]
        run = subprocess.run(cmd, capture_output=True, text=True)
        if run.returncode or not result.exists() or result.stat().st_size < (LIMIT if size < 3500 else LIMIT_LARGE):
            break
        interval, smallest, quant = interval * 1.12, smallest * 3, int(quant / 1.12)
    if run.returncode or not result.exists():
        print(cc, "windows", wins, "offset", offset, file=sys.stderr)
        return cc, "FAIL " + run.stderr[-400:]
    topo = json.loads(result.read_text())
    topo["transform"]["translate"][0] += offset
    for p in paths:
        p.unlink()
    result.unlink()
    for name in ("regions", "context", "disputed"):
        topo["objects"].setdefault(name, {"type": "GeometryCollection", "geometries": []})
        obj = topo["objects"][name]
        if "geometries" not in obj:
            topo["objects"][name] = {"type": "GeometryCollection", "geometries": [obj]}
    borders = split_arcs(topo, interval)
    shore = coast(topo, wins)
    topo["objects"].update({"regionLines": borders["region"], "countryLines": borders["country"], "disputedLines": borders["disputed"]})
    enc = Encoder(topo)
    shapes, drawn = dict(own), topo["objects"]["regions"]["geometries"]
    for k, g in enumerate(drawn):  # a region of tiny islands, such as Lakshadweep, has lost all of them above
        if not g.get("arcs"):
            drawn[k] = enc.polygon(shapely.simplify(shapes[g["properties"]["i"]], interval / 444), g["properties"]) or g
    rank = 6 if size > 3000 else 7 if size > 1200 else 9 if size > 400 else 12 if size > 10 else -1  # the source is too coarse for the smallest places
    water = {"rivers": [], "lakes": []}
    for win in wins:
        for key, piece in around([(k, g) for k, g, r in rivers if r <= rank], win):
            g = enc.line(shapely.simplify(piece, interval / 111), {"n": key[0], "r": key[1]}); g and water["rivers"].append(g)
        for key, piece in around([(k, g) for k, g, r in lakes if r <= rank], win):
            g = enc.polygon(shapely.simplify(piece, interval / 111), {"n": key[0], "r": key[1]}); g and water["lakes"].append(g)
    for k, v in water.items():
        topo["objects"][k] = {"type": "GeometryCollection", "geometries": v}
    topo["objects"]["coast"] = {"type": "GeometryCollection", "geometries": [{"type": "MultiLineString", "arcs": shore}] if shore else []}
    topo["bbox"] = [round(v, 4) for v in boxes[0]]
    topo["parts"] = [[round(v, 4) for v in b] for b in boxes]
    topo["windows"] = [[round(v, 4) for v in w] for w in wins]  # neighbours are complete only inside these boxes
    labels = {}
    for i, g in own:
        big = max(shapely.get_parts(g), key=lambda p: p.area)
        if big.geom_type != "Polygon": continue
        big = shapely.simplify(big, math.sqrt(big.area) / 60)
        if not big.is_valid: big = max(shapely.get_parts(shapely.make_valid(big)), key=lambda p: p.area)
        # Look for the point with the most room, with longitudes narrowed to true width.
        k = max(0.05, math.cos(math.radians(big.centroid.y)))
        flat = shapely.transform(big, lambda c: c * np.array([k, 1.0]))
        circle = shapely.maximum_inscribed_circle(flat, math.sqrt(flat.area) / 40)
        x, y = circle.coords[0]
        labels[i] = [round(x / k, 4), round(y, 4), round(circle.length * 111, 2)]
    topo["labels"] = [labels.get(i) for i, _ in own]
    write_json(OUT / f"geo/{cc}.json", topo)
    return cc, f"{(OUT / f'geo/{cc}.json').stat().st_size / 1024:.0f} KB, {len(own)} regions, {len(boxes)} parts, {interval * 1000:.0f} m, {len(context)} neighbours"


def attempt(cc):
    try:
        return build(cc)
    except Exception as error:  # one bad shape must not stop the other 249
        return cc, f"FAIL {type(error).__name__}: {error}"


if __name__ == "__main__":
    only = sys.argv[1:] or sorted(PLACES)
    failed = []
    for cc, note in each(attempt, only):
        print(cc, note, flush=True)
        if note.startswith("FAIL"):
            failed.append(cc)
    sys.exit(f"failed: {failed}" if failed else 0)
