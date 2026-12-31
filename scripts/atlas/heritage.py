"""World Heritage sites from UNESCO's own list, filed under the place and region where their parts lie."""
import json
import re

import numpy as np
import shapely

from common import PLACES, RAW, neat, outlines, trimmed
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
    owned, out, sites, asked = {}, {}, [], {}
    # UNESCO files a site in Bermuda under the United Kingdom.
    for cc, states in STATES.items():
        for state in states: owned.setdefault(state, []).append(cc)
    for s in json.loads((RAW / "unesco/whc.json").read_text()):
        states = MORE.get(s["id_no"]) or s["iso_codes"]
        options = [cc for state in states for cc in (state, *owned.get(state, [])) if cc in PLACES]
        parts = s["components_list"] if isinstance(s["components_list"], list) else json.loads(s["components_list"] or "[]")
        points = [(p["longitude"], p["latitude"]) for p in parts if p.get("longitude") is not None and p.get("latitude") is not None]
        if not points and s["coordinates"]:
            shape = s["coordinates"]["geometry"]; points = [tuple(c) for c in (shape["coordinates"] if shape["type"] == "MultiPoint" else [shape["coordinates"]])]
        for cc in options: asked.setdefault(cc, []).append(len(sites))
        sites.append((s, states, options, points))
    away = {}  # (site, place) -> distance of each part of the site from the place, in degrees
    for cc, numbers in asked.items():
        land = outlines("countries", cc).geometry[0]; shapely.prepare(land)
        for k in numbers: away[k, cc] = shapely.distance(land, shapely.points(sites[k][3])) if sites[k][3] else []
    for k, (s, states, options, points) in enumerate(sites):
        filed = {cc: [] for cc in states}
        for part, point in enumerate(points):
            gaps = [away[k, cc][part] for cc in options]; near = int(np.argmin(gaps))
            if gaps[near] > 2.5:
                print("far from its country:", s["id_no"], s["name_en"], options[near], point, f"{gaps[near]:.1f} degrees")
            filed.setdefault(options[near], []).append(point)
        for cc in [cc for cc, got in filed.items() if points and not got]:
            # A site on a border can have its point on the other side. A site in a territory is not one of the state itself.
            gaps = away[k, cc]; near = int(np.argmin(gaps))
            if gaps[near] < 1.5 or s["id_no"] in MORE: filed[cc] = [points[near]]
            else: del filed[cc]
        for cc, got in filed.items():
            out.setdefault(cc, []).append({"id": int(s["id_no"]), "name": neat(s["name_en"]), "year": int(s["date_inscribed"]), "kind": KINDS[s["category"]], "danger": s["danger"] == "true", "at": middle(got) if got else None, "region": None, "parts": len(got), "text": neat(s["short_description_en"])})
    for cc, rows in out.items():
        rows.sort(key=lambda r: (r["year"], r["id"])); regions = outlines("units", cc); shapely.prepare(regions.geometry.values)
        for r in rows:
            if r["at"] and len(regions):
                gaps = shapely.distance(regions.geometry.values, shapely.Point(r["at"])); near = int(np.argmin(gaps))
                if gaps[near] < 0.3: r["region"] = regions.key[near]
    return out


def row(h, region):
    """UNESCO number, name, year, 0 cultural 1 natural 2 mixed, lng, lat, region, 1 in danger, parts of the site in this place."""
    return trimmed([h["id"], h["name"], h["year"], h["kind"], *([round(v, 4) for v in h["at"]] if h["at"] else (None, None)), region, 1 if h["danger"] else None, h["parts"] if h["parts"] > 1 else None])


if __name__ == "__main__":
    found = heritage()
    print("places", len(found), "entries", sum(map(len, found.values())), "sites", len({r["id"] for rows in found.values() for r in rows}))
    print("without a position", [(cc, r["name"]) for cc, rows in found.items() for r in rows if not r["at"]])
    print("without a region", [(cc, r["name"]) for cc, rows in found.items() for r in rows if r["at"] and not r["region"]][:60])
    print("in territories", [(cc, r["name"]) for cc, rows in found.items() for r in rows if STATES[cc]])
