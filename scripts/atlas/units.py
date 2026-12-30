"""Step 1. One table of countries, first-level regions and disputed areas.

Source: Overture Maps divisions (OpenStreetMap and national sources).
"""
import math
import re
from collections import Counter

import duckdb
import geopandas as gpd
import numpy as np
import pandas as pd
import shapely
from pyproj import Geod

from common import PLACES, RAW, SEA_INSIDE, WORK, fold, slug

GEOD = Geod(ellps="WGS84")

# Overture gives some parts of a place their own code.
MERGE = {"XG": "PS", "XW": "PS", "XE": "BQ", "XS": "BQ", "XJ": "SJ"}
# Clipperton has no page. "XB" is the sea area of a claim, not land.
SKIP = {"CP", "XB"}
# Areas that more than one side claims: name, who does what, and the places whose pages list the area. The map hatches them.
KURILS = ("Southern Kuril Islands", "Held by Russia, claimed by Japan as its Northern Territories", "RU JP")
DISPUTED = {
    ("XH", None): ("Golan Heights", "Held by Israel, recognised by the UN as part of Syria", "IL SY"),
    **{(part, None): KURILS for part in ("XA", "XI", "XO", "XU")},
    ("XC", None): ("Demchok", "Claimed by China and India", "CN IN"),
    ("XL", None): ("Barahoti", "Claimed by China and India", "CN IN"),
    ("XQ", None): ("Nilang-Jadhang", "Claimed by China and India", "CN IN"),
    ("XX", None): ("Gue-Kaurik", "Claimed by China and India", "CN IN"),
    ("XD", None): ("Senkaku / Diaoyu Islands", "Held by Japan, claimed by China and Taiwan", "JP CN TW"),
    ("XM", None): ("Abu Musa", "Held by Iran, claimed by the United Arab Emirates", "IR AE"),
    ("XN", None): ("Tunb Islands", "Held by Iran, claimed by the United Arab Emirates", "IR AE"),
    ("XP", None): ("Paracel Islands", "Held by China, claimed by Taiwan and Vietnam", "CN TW VN"),
    ("XR", None): ("Spratly Islands", "Claimed in whole or in part by China, Taiwan, Vietnam, the Philippines, Malaysia and Brunei", "CN TW VN PH MY BN"),
    ("XT", None): ("Bir Tawil", "Claimed by neither Egypt nor Sudan", "EG SD"),
    ("XY", None): ("Abyei", "Claimed by Sudan and South Sudan", "SD SS"),
    ("XZ", None): ("No man's land near Latrun", "Between the armistice lines of 1949", "IL PS"),
    ("CN", "Aksai Chin"): ("Aksai Chin", "Held by China, claimed by India", "CN IN"),
    ("EG", "Halaib Triangle"): ("Halaib Triangle", "Held by Egypt, claimed by Sudan", "EG SD"),
    ("KE", "Ilemi Triangle"): ("Ilemi Triangle", "Held by Kenya, claimed by South Sudan", "KE SS"),
    ("SY", "UNDOF"): ("UN buffer zone on the Golan Heights", "Patrolled by the UN since 1974", "SY IL"),
}
# These records repeat other regions: Arunachal Pradesh, the districts of Nakhchivan, and the east of Shan State.
DROP_UNITS = {("IN", "South Tibet"), ("AZ", "Nakhchivan Autonomous Republic"), ("MM", "Northern Wa State"), ("MM", "Wa State Southern Region")}
# Land that belongs to no region in the source, shown as a region of its own.
REST = {"GL": "Northeast Greenland National Park", "NZ": "Outlying Islands", "SC": "Outer Islands"}
# The source lists one district of Baku as a region, and leaves out the others. It also leaves out some land of these regions, for
# example the farms that Shanghai owns on the coast of Jiangsu. Each point lies in such a gap.
JOIN = {("AZ", "Karadag Raion"): "Baku"}
GAPS = {
    ("AZ", "Baku"): [(50.15, 40.41), (50.35, 40.43)], ("CN", "Shanghai"): [(120.59, 33.32), (120.69, 32.98)], ("CN", "Qinghai"): [(95.12, 36.32)],
    ("MR", "Tiris Zemmour"): [(-11.97, 25.88)],
}
# Land of another state on an island: the map hatches it like a disputed area, with this explanation.
BASES = {"CY": ("Akrotiri and Dhekelia", "Sovereign Base Areas of the United Kingdom since 1960", "CY")}
# Morocco and Western Sahara meet at 27°40' N in UN mapping.
SAHARA_LAT = 27 + 40 / 60
# The first level is too coarse for these; the next level is what national statistics use.
FINER = {"BE", "MW", "RS"}
# The first level is hundreds of municipalities or four nations; use statistical regions.
GROUPED = {"GB", "MK", "SI"}
MALAWI = set(
    "balaka blantyre chikwawa chiradzulu chitipa dedza dowa karonga kasungu likoma lilongwe machinga mangochi mchinji mulanje mwanza "
    "mzimba neno nkhotakota nsanje ntcheu ntchisi phalombe rumphi salima thyolo zomba".split()
) | {"nkhata bay"}
SLOVENIA = {
    "Gorenjska": "Upper Carniola", "Goriška": "Gorizia", "Jugovzhodna Slovenija": "Southeast Slovenia", "Koroška": "Carinthia",
    "Notranjsko-kraška": "Littoral–Inner Carniola", "Obalno-kraška": "Coastal–Karst", "Osrednjeslovenska": "Central Slovenia", "Podravska": "Drava",
    "Pomurska": "Mura", "Savinjska": "Savinja", "Spodnjeposavska": "Lower Sava", "Zasavska": "Central Sava",
}
# Names that the general rule below would cut wrongly, and spellings that differ from current English use.
NAMES = {
    "Jewish Autonomous Oblast": "Jewish Autonomous Oblast", "Komi Republic": "Komi", "Kemerovo Oblast–Kuzbass": "Kemerovo", "Jeonbuk-do": "Jeonbuk",
    "Mari El Republic": "Mari El", "Sakha Republic": "Sakha (Yakutia)", "Tuva Republic": "Tuva", "Region Zealand": "Zealand", "Tarapacа Region": "Tarapacá",
    "North West Province, Sierra Leone": "North West", "Northern Province, Sierra Leone": "Northern", "Southern Province, Sierra Leone": "Southern",
    "嘉模堂區 Nossa Senhora do Carmo": "Our Lady of Carmo (Taipa)", "聖方濟各堂區 São Francisco Xavier": "St Francis Xavier (Coloane)",
    "Autonomous Monastic State of the Holy Mountain": "Mount Athos", "City of Kigali": "Kigali", "City of Zagreb": "Zagreb", "Podgorica Capital City": "Podgorica",
    "Special Capital Region of Jakarta": "Jakarta", "Special Region of Yogyakarta": "Yogyakarta",
    "Branicevo Administrative District": "Braničevo", "Macva Administrative District": "Mačva", "Nisava Administrative District": "Nišava",
    "Pcinja Administrative District": "Pčinja", "Raska Administrative District": "Raška", "South Backa Administrative District": "South Bačka",
    "North Backa Administrative District": "North Bačka", "West Backa Administrative District": "West Bačka", "Sumadija Administrative District": "Šumadija",
    "Zajecar Administrative District": "Zaječar", "City of Belgrade": "Belgrade",
}
UK_REGIONS = {"Eastern": "East of England", "East": "East of England", "Greater London": "London"}

GENERIC = (
    "Autonomous Region of|Autonomous Republic of|Autonomous Community of the|Autonomous Community of|Capital Region of|"
    "Municipality of|Baladiyah|District of|Province of|Republic of|Region of|Department of|Canton of|County of|Principality of|"
    "Community of|State of|Governorate of|Region"
)
SUFFIX = (
    "Autonomous Okrug – Ugra|Autonomous Okrug|Autonomous Oblast|Autonomous Region|Autonomous Republic|Special Administrative Region|Administrative District|"
    "Capital Territory|Union Territory|Administrative Region|Administrative District|Municipal Council|Special Metropolitan City|Regional State|Governorate|Municipality|Prefecture|"
    "Department|Province|Provinces|District|Division|Voivodeship|Emirate|County|Region|Oblast|Krai|Raion|Parish|State"
)
KEEP_FULL = {"Free State", "Northern State", "Federal District"}


def short_name(name):
    name = re.sub(r"\s+", " ", name).strip()
    if name in NAMES:
        return NAMES[name]
    if name in KEEP_FULL:
        return name
    out = re.sub(rf"^(?:{GENERIC})\s+", "", name)
    out = re.sub(rf"\s+(?:{SUFFIX})$", "", out)
    return out if len(out) > 1 else name


def km2(geom):
    # The sum has signs: rings that run in different directions would cancel each other.
    return GEOD.geometry_area_perimeter(shapely.orient_polygons(geom))[0] / 1e6


def polygons(geom):
    """Keep only the polygon parts of an overlay result."""
    return shapely.MultiPolygon([p for p in shapely.get_parts(shapely.get_parts(geom)) if p.geom_type == "Polygon"]) if geom.geom_type != "Polygon" else geom


def lakes(shapes):
    """Area of the large lakes inside each shape, in km2. People and crops are counted on the land around them."""
    water = shapely.make_valid(gpd.read_file(RAW / "ne/ne_10m_lakes.geojson").geometry.values); tree = shapely.STRtree(water)
    return [km2(polygons(shapely.intersection(shapely.union_all(water[tree.query(g, predicate="intersects")]), g))) for g in shapes]


def step(geom):
    """Mean length of one line segment in degrees of latitude: how finely a shape is drawn."""
    narrow = math.cos(math.radians(geom.centroid.y))
    return shapely.length(shapely.transform(geom, lambda c: c * [narrow, 1])) / max(shapely.get_num_coordinates(geom), 1)


def ashore(shapes, land, others, reach=None):
    """Move the edge of shapes to the detailed coast: their sea goes, and land that a coarse line cut off comes in."""
    reach = reach or min(2 * step(shapely.geometrycollections(shapes)), 0.055)
    pieces = shapely.get_parts(land)
    tree, taken, out = shapely.STRtree(pieces), shapely.union_all([*shapes, *others]), []
    for shape in shapes:
        grown = shapely.union(shape, shapely.difference(shapely.buffer(shape, reach), taken))
        taken = shapely.union(taken, grown)
        found = shapely.get_parts(polygons(shapely.intersection(grown, land)))
        # A piece without contact to the old shape counts only when it is a whole island. Otherwise it is a strip of a neighbour's coast.
        keep = shapely.intersects(found, shape)
        for k in np.nonzero(~keep)[0]:
            island = tree.query(found[k].representative_point(), predicate="intersects")
            keep[k] = len(island) and found[k].area > 0.999 * pieces[island[0]].area
        out.append(shapely.multipolygons(found[keep]))
    return out


def settle(cc, own, outline, land=None, others=()):
    """Make the regions of one place fit each other and its land. Returns them without those that have no land, and the outline."""
    names, shapes = [r["name_en"] or r["name"] for r in own], [r["geometry"] for r in own]
    # A region that lies inside another one is cut out of the larger.
    small, large = shapely.STRtree(shapes).query(shapely.point_on_surface(shapes), predicate="within") if own else ((), ())
    for i, j in zip(small, large):
        if shapes[i].area < shapes[j].area:
            print("cut", names[i], "out of", names[j])
            shapes[j] = polygons(shapely.difference(shapes[j], shapes[i]))
    for (place, name), points in GAPS.items():
        if place == cc:
            free = shapely.get_parts(polygons(shapely.difference(outline, shapely.union_all(shapes))))
            found = free[shapely.intersects(free, shapely.multipoints(points))]
            shapes[names.index(name)] = shapely.union_all([shapes[names.index(name)], *found])
            print("added", [round(km2(p)) for p in found], "km2 to", name)
    if land is not None and cc in SEA_INSIDE:
        shapes = [polygons(shapely.intersection(s, land)) if n in SEA_INSIDE[cc] else s for n, s in zip(names, shapes)]
    elif land is not None:
        outline = ashore([outline], land, others)[0]
        shapes = ashore(shapes, land, others) if own else []
    for n, s in zip(names, shapes):
        if s.is_empty:
            print("no land:", cc, n)
    kept = [{**r, "geometry": s} for r, s in zip(own, shapes) if not s.is_empty]
    if cc in REST:
        known = shapely.union_all(shapes)
        parts = [p for p in shapely.get_parts(polygons(shapely.difference(outline, known))) if km2(p) > 2 or km2(p) > 0.2 and p.distance(known) > 0.03]
        kept.append({"id": None, "cc": cc, "code": None, "name": REST[cc], "name_en": REST[cc], "geometry": shapely.MultiPolygon(parts)})
    shapes = [r["geometry"] for r in kept]
    # The sum of the regions is the better outline where the outline is much coarser. Other land stays when it is more than a strip along the coast.
    if shapes and (land is not None and cc not in SEA_INSIDE or step(outline) > max(0.008, 2.5 * step(shapely.geometrycollections(shapes)))):
        joined = shapely.MultiPolygon([shapely.Polygon(p.exterior, [r for r in p.interiors if km2(shapely.Polygon(r)) > 1]) for p in shapely.get_parts(shapely.union_all(shapes))])
        rest = shapely.get_parts(polygons(shapely.difference(outline, joined)))
        rest = [p for p in rest if p.distance(joined) > 0.003 or not shapely.buffer(p, -max(step(outline) / 2, 0.005)).is_empty]
        if sum(map(km2, rest)) > 5:
            print("no region for", cc, [round(km2(p)) for p in rest if km2(p) > 5], "km2")
        outline = shapely.MultiPolygon([*shapely.get_parts(joined), *rest])
    return kept, outline


def read(con, name):
    rows = con.execute(
        f"SELECT division_id, subtype, country, region, name, name_en, ST_AsWKB(geometry) FROM read_parquet('{RAW}/overture/{name}.parquet')"
    ).fetchall()
    frame = pd.DataFrame(rows, columns=["id", "subtype", "cc", "code", "name", "name_en", "wkb"])
    text = ["id", "code", "name", "name_en"]
    frame[text] = frame[text].astype(object).where(frame[text].notna(), None)
    frame["geometry"] = shapely.make_valid(shapely.from_wkb([bytes(w) for w in frame.pop("wkb")]))
    return frame


def main():
    con = duckdb.connect()
    con.execute("INSTALL spatial; LOAD spatial; SET geometry_always_xy=true;")
    area = read(con, "area_admin")
    county = read(con, "area_county")
    area = area[~area.cc.isin(SKIP)]

    disputed = []
    def take_disputed(row):
        key = (row.cc, None) if (row.cc, None) in DISPUTED else (row.cc, row.name_en)
        if key not in DISPUTED or (key[1] is None and row.subtype == "region"):
            return False
        name, note, of = DISPUTED[key]
        disputed.append({"name": name, "note": note, "of": of, "geometry": row.geometry})
        return True
    area = area[[not take_disputed(r) and (r.cc, r.name_en) not in DROP_UNITS for r in area.itertuples()]]

    countries = {r.cc: r.geometry for r in area[area.subtype != "region"].itertuples()}
    rows = [r._asdict() for r in area[area.subtype == "region"].itertuples(index=False)]
    # Parts with their own code become regions of the place they belong to.
    for part, whole in MERGE.items():
        geom = countries.pop(part)
        name = area[(area.cc == part) & (area.subtype != "region")].name_en.iloc[0]
        rows.append({"id": area[(area.cc == part) & (area.subtype != "region")].id.iloc[0], "cc": whole, "code": None, "name": name, "name_en": name, "geometry": geom})
        if whole in countries and whole != "PS":
            rest = countries[whole]
            if not any(r["cc"] == whole and r["name_en"] in ("Bonaire", "Svalbard") for r in rows):
                label = {"BQ": "Bonaire", "SJ": "Svalbard"}[whole]
                rows.append({"id": area[(area.cc == whole) & (area.subtype != "region")].id.iloc[0], "cc": whole, "code": None, "name": label, "name_en": label, "geometry": rest})
        countries[whole] = shapely.union(countries[whole], geom) if whole in countries else geom

    # Western Sahara: everything filed under Morocco south of 27°40' N.
    north, south = shapely.box(-180, SAHARA_LAT, 180, 90), shapely.box(-180, -90, 180, SAHARA_LAT)
    morocco = [r for r in rows if r["cc"] == "MA"]
    rows = [r for r in rows if r["cc"] != "MA"]
    countries["EH"] = polygons(shapely.union_all([shapely.intersection(r["geometry"], south) for r in morocco]))
    countries["MA"] = polygons(shapely.intersection(countries["MA"], north))
    for r in morocco:
        r["geometry"] = polygons(shapely.intersection(r["geometry"], north))
        if r["name_en"] != "Western Sahara" and not r["geometry"].is_empty and km2(r["geometry"]) > 100:
            rows.append(r)

    # São Tomé: only Príncipe has its own record.
    principe = next(r for r in rows if r["cc"] == "ST")
    rows.append({"id": None, "cc": "ST", "code": "ST-S", "name": "São Tomé", "name_en": "São Tomé", "geometry": polygons(shapely.difference(countries["ST"], principe["geometry"]))})

    ne = gpd.read_file(RAW / "ne/ne_10m_admin_1_states_provinces.geojson", columns=["iso_a2", "region", "name"])
    finer = [r._asdict() for r in county[county.cc.isin(FINER)].itertuples(index=False)]
    # Malawi's records mix districts with smaller chiefdoms; the largest record of each district name is the district.
    finer.sort(key=lambda r: -r["geometry"].area)
    taken = set()
    for r in finer[:]:
        name = fold(r["name_en"] or r["name"])
        if r["cc"] == "MW" and (name not in MALAWI or name in taken):
            finer.remove(r)
        taken.add(name if r["cc"] == "MW" else None)
    brussels = [r for r in rows if r["code"] == "BE-BRU"]
    rows = [r for r in rows if r["cc"] not in FINER] + finer + brussels
    for cc in GROUPED:
        parts = [r for r in rows if r["cc"] == cc] if cc != "GB" else [r._asdict() for r in county[county.cc == "GB"].itertuples(index=False)]
        rows = [r for r in rows if r["cc"] != cc]
        zone = ne[(ne.iso_a2 == cc) & ne.region.notna()]
        points = gpd.GeoDataFrame(parts, geometry=[p["geometry"].representative_point() for p in parts], crs=ne.crs)
        near = gpd.sjoin_nearest(points.to_crs(3857), zone.to_crs(3857)).groupby(level=0).first()
        groups = {}
        for i, part in enumerate(parts):
            region = near.loc[i, "region"]
            groups.setdefault("Skopje" if region == "Greater Skopje" else SLOVENIA.get(region, region), []).append(part["geometry"])
        if cc == "GB":
            whole = {r.code: r.geometry for r in area[(area.cc == "GB") & (area.subtype == "region")].itertuples()}
            england = {}
            for name, geoms in groups.items():
                if any(whole["GB-ENG"].contains(g.representative_point()) for g in geoms):
                    england[UK_REGIONS.get(name, name)] = [g for g in geoms if whole["GB-ENG"].contains(g.representative_point())]
            print("England:", sorted(england))
            groups = {**england, "Scotland": [whole["GB-SCT"]], "Wales": [whole["GB-WLS"]], "Northern Ireland": [whole["GB-NIR"]]}
        for name, geoms in groups.items():
            rows.append({"id": None, "cc": cc, "code": None, "name": name, "name_en": name, "geometry": shapely.union_all(geoms)})

    places = {}
    for r in rows:
        if r["cc"] in PLACES:
            places.setdefault(r["cc"], []).append(r)
        else:
            print("no page for", r["cc"], r["name_en"])
    for (cc, name), whole in JOIN.items():
        part = next(r for r in places[cc] if r["name_en"] == name)
        places[cc].remove(part)
        whole = next(r for r in places[cc] if r["name_en"] == whole)
        whole["geometry"] = shapely.union(whole["geometry"], part["geometry"])
    lands = {f.stem: polygons(shapely.union_all(gpd.read_parquet(f).geometry.values)) for f in sorted((RAW / "overture/coast").glob("*.parquet"))}
    sources, tree = list(countries.items()), shapely.STRtree(list(countries.values()))
    regions = []
    for cc in sorted(set(PLACES) & set(countries)):
        near = tree.query(shapely.box(*countries[cc].bounds).buffer(0.1), predicate="intersects") if cc in lands else []
        kept, countries[cc] = settle(cc, places.get(cc, []), countries[cc], lands.get(cc), [sources[i][1] for i in near if sources[i][0] != cc])
        regions += kept
        if cc in BASES:
            name, note, of = BASES[cc]
            disputed.append({"name": name, "note": note, "of": of, "geometry": polygons(shapely.difference(countries[cc], shapely.union_all([r["geometry"] for r in kept])))})
    units = []
    for r in regions:
        full = r["name_en"] or r["name"]
        units.append({"cc": r["cc"], "code": r["code"], "full": full, "native": r["name"], "name": short_name(full), "id": r["id"], "km2": km2(r["geometry"]), "geometry": r["geometry"]})
    for u in units:
        if u["name"] in ("Capital District", "Capital") and u["cc"] in ("CO", "VE"):
            u["name"] = {"CO": "Bogotá", "VE": "Caracas"}[u["cc"]]
    # Two regions of one country must not end up with the same short name (Altai, Kyiv, Moscow).
    seen = Counter((u["cc"], u["name"]) for u in units)
    keys = set()
    for u in units:
        if seen[(u["cc"], u["name"])] > 1:
            u["name"] = u["full"]
        key = u["code"] or f"{u['cc']}-{slug(u['name'])}"
        while key in keys:
            key += "x"
        keys.add(key); u["key"] = key
    units.sort(key=lambda u: (u["cc"], u["name"]))
    frame = gpd.GeoDataFrame(units, crs=4326); frame["lakes"] = lakes(frame.geometry)
    nations = gpd.GeoDataFrame([{"cc": k, "km2": km2(g), "geometry": g} for k, g in sorted(countries.items()) if k in PLACES], crs=4326)
    WORK.mkdir(parents=True, exist_ok=True)
    frame.to_parquet(WORK / "units.parquet", row_group_size=20); nations.to_parquet(WORK / "countries.parquet", row_group_size=1)  # see common.outlines
    gpd.GeoDataFrame(disputed, crs=4326).to_parquet(WORK / "disputed.parquet")
    print(len(frame), "regions in", frame.cc.nunique(), "places;", len(nations), "outlines;", len(disputed), "disputed areas")
    print("places without an outline:", sorted(set(PLACES) - set(nations.cc)))
    for cc in ("MW", "BE", "RS", "GB", "MA"):
        part = frame[frame.cc == cc]; print(cc, "regions cover", round(part.km2.sum() / km2(nations.set_index("cc").geometry[cc]), 3), "of the outline")
    for cc in ("GB", "SI", "MK", "RS", "BE", "MW", "PS", "BQ", "SJ", "ST", "MA", "UA", "RU", "KR"):
        part = frame[frame.cc == cc]; print(cc, len(part), "; ".join(part.name.head(40)))


if __name__ == "__main__":
    main()
