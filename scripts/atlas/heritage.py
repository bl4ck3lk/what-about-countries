"""World Heritage sites from UNESCO's own list, filed under the place and region where their parts lie."""
import json
import re

import geopandas as gpd
import numpy as np
import shapely

from common import RAW, WORK, neat
from links import STATES

KINDS = {"Cultural": 0, "Natural": 1, "Mixed": 2}
# UNESCO lists Jerusalem on its own, without a country, and the monuments in Kosovo under Serbia.
MORE = {"148": ["IL", "PS"], "724": ["RS", "XK"]}


def middle(points):
    """The part of a site that lies nearest to all its other parts."""
    p = np.array(points, dtype=float); flat = p * [np.cos(np.radians(p[:, 1].mean())), 1]
    return points[int(np.argmin(np.hypot(*(flat[:, None] - flat[None]).transpose(2, 0, 1)).sum(axis=1)))]


def heritage():
    """Place -> rows of dicts, oldest first: id, name, year, kind, danger, at, region key, number of parts in the place, text."""
    units = gpd.read_parquet(WORK / "units.parquet")[["cc", "key", "geometry"]]
    lands = gpd.read_parquet(WORK / "countries.parquet").set_index("cc").geometry
    shapely.prepare(lands.values)
    regions = {cc: part.reset_index(drop=True) for cc, part in units.groupby("cc")}
    owned, out = {}, {}
    # UNESCO files a site in Bermuda under the United Kingdom.
    for cc, states in STATES.items():
        for state in states: owned.setdefault(state, []).append(cc)
    for s in json.loads((RAW / "unesco/whc.json").read_text()):
        states = MORE.get(s["id_no"]) or s["iso_codes"]
        options = [cc for state in states for cc in (state, *owned.get(state, [])) if cc in lands.index]
        parts = s["components_list"] if isinstance(s["components_list"], list) else json.loads(s["components_list"] or "[]")
        points = [(p["longitude"], p["latitude"]) for p in parts if p.get("longitude") is not None and p.get("latitude") is not None]
        if not points and s["coordinates"]:
            shape = s["coordinates"]["geometry"]; points = [tuple(c) for c in (shape["coordinates"] if shape["type"] == "MultiPoint" else [shape["coordinates"]])]
        filed = {cc: [] for cc in states}
        for point in points:
            gaps = shapely.distance(lands[options].values, shapely.Point(point)); near = int(np.argmin(gaps))
            if gaps[near] > 2.5:
                print("far from its country:", s["id_no"], s["name_en"], options[near], point, f"{gaps[near]:.1f} degrees")
            filed.setdefault(options[near], []).append(point)
        for cc in [cc for cc, got in filed.items() if points and not got]:
            # A site on a border can have its point on the other side. A site in a territory is not one of the state itself.
            gaps = shapely.distance(lands[cc], shapely.points(points)); near = int(np.argmin(gaps))
            if gaps[near] < 1.5 or s["id_no"] in MORE: filed[cc] = [points[near]]
            else: del filed[cc]
        for cc, got in filed.items():
            at, region = middle(got) if got else None, None
            if at and cc in regions:
                gaps = shapely.distance(regions[cc].geometry.values, shapely.Point(at)); near = int(np.argmin(gaps))
                region = regions[cc].key[near] if gaps[near] < 0.3 else None
            out.setdefault(cc, []).append({"id": int(s["id_no"]), "name": neat(s["name_en"]), "year": int(s["date_inscribed"]), "kind": KINDS[s["category"]], "danger": s["danger"] == "true", "at": at, "region": region, "parts": len(got), "text": neat(s["short_description_en"])})
    for rows in out.values():
        rows.sort(key=lambda r: (r["year"], r["id"]))
    return out


if __name__ == "__main__":
    found = heritage()
    print("places", len(found), "entries", sum(map(len, found.values())), "sites", len({r["id"] for rows in found.values() for r in rows}))
    print("without a position", [(cc, r["name"]) for cc, rows in found.items() for r in rows if not r["at"]])
    print("without a region", [(cc, r["name"]) for cc, rows in found.items() for r in rows if r["at"] and not r["region"]][:60])
    print("in territories", [(cc, r["name"]) for cc, rows in found.items() for r in rows if STATES[cc]])
