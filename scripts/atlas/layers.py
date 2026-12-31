"""Step 9. Map layers of each place: population density, temperature and rainfall images, farmland dots, transport and physical names."""
import json
import math
import sys
from functools import lru_cache

import geopandas as gpd
import numpy as np
import pandas as pd
import rasterio
import shapely
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import from_bounds
from rasterio.warp import Resampling, reproject

from common import OUT, PLACES, RAW, WORK, each, write_json
from goods import CROPS
from relief import climate, sample, shapes_of

# Class limits and colours. The app shows the same limits (src/atlas/scales.ts) and colours (src/colours.css) in its legends. A test compares them.
DENSITY = ([1, 5, 25, 100, 250, 1000, 5000], ["e9dcee", "d3b9de", "b98fca", "9c66b3", "7d4397", "5e2678", "3d1452"])
RAIN = ([0, 50, 250, 500, 1000, 1500, 2000, 3000], ["e3edf4", "c0d7e7", "9bc0da", "74a6c9", "4f89b3", "316b98", "19507b", "083558"])
WARMTH = ([-99, -10, 0, 5, 10, 15, 20, 25, 28], ["2f5f98", "6d93bd", "a3bdd5", "cfdbe3", "ebe7df", "f3cfab", "e9a877", "d67a4b", "b04a2b"])


def frame(box, w, h):
    """Longitude and latitude of each pixel of a Mercator image."""
    y = lambda lat: math.asinh(math.tan(math.radians(lat)))
    lng = box[0] + (np.arange(w) + 0.5) / w * (box[2] - box[0])
    lat = np.degrees(np.arctan(np.sinh(y(box[3]) + (np.arange(h) + 0.5) / h * (y(box[1]) - y(box[3])))))
    return lng, lat


def mask_of(shapes, box, w, h):
    y = lambda lat: np.arcsinh(np.tan(np.radians(np.clip(lat, -85, 85))))
    top, bottom = y(box[3]), y(box[1])
    to_px = lambda c: np.column_stack([(c[:, 0] - box[0]) / (box[2] - box[0]) * w, (top - y(c[:, 1])) / (top - bottom) * h])
    return rasterize([(shapely.transform(g, to_px), 1) for g in shapes], out_shape=(h, w), fill=0, dtype="uint8", all_touched=True) > 0


def picture(values, mask, scale, path):
    limits, colours = scale
    index = np.digitize(values, limits)  # 0 is below the first class
    index[~mask | ~np.isfinite(values)] = 0
    rgba = np.zeros((len(limits) + 1, 4), "uint8")
    for i, c in enumerate(colours): rgba[i + 1] = [int(c[j : j + 2], 16) for j in (0, 2, 4)] + [255]
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(rgba[index], "RGBA").save(path, "WEBP", lossless=True, quality=100, method=6)
    return path.stat().st_size


def crowd(box, w, h):
    """People per square kilometre from the 1 km grid."""
    out = np.full((h, w), np.nan, "float32")
    m = lambda lat: 6378137 * math.asinh(math.tan(math.radians(lat)))
    west, east = math.radians(box[0]) * 6378137, math.radians(box[2]) * 6378137
    with rasterio.open(RAW / "worldpop/pop2025.tif") as src:
        for shift in (0, 360, -360):
            if box[0] + shift >= 180 or box[2] + shift <= -180: continue
            part = np.full((h, w), np.nan, "float32"); s = math.radians(shift) * 6378137
            reproject(rasterio.band(src, 1), part, dst_transform=from_bounds(west + s, m(box[1]), east + s, m(box[3]), w, h), dst_crs="EPSG:3857", dst_nodata=np.nan, resampling=Resampling.average)
            out = np.where(np.isnan(out), part, out)
    _, lat = frame(box, w, h)
    return out / ((111.195 / 120) ** 2 * np.cos(np.radians(lat)))[:, None]


@lru_cache(1)
def crops():
    z = np.load(WORK / "crop_map.npz"); return z["first"], z["total"], [str(c) for c in z["order"]]


def farmland(cc, shapes, bbox):
    """Grid cells with their main crop. The cell grows until the place has at most 7,000 of them."""
    first, total, order = crops()
    r0, r1 = max(0, int((90 - bbox[3]) * 20) - 1), min(3600, int((90 - bbox[1]) * 20) + 2)
    c0, c1 = int(math.floor((bbox[0] + 180) * 20)) - 1, int(math.ceil((bbox[2] + 180) * 20)) + 1
    cols = np.arange(c0, c1) % 7200
    f, t = first[r0:r1][:, cols], total[r0:r1][:, cols].copy()
    inside = rasterize([(g, 1) for g in shapes], out_shape=f.shape, transform=rasterio.Affine(0.05, 0, c0 / 20 - 180, 0, -0.05, 90 - r0 / 20), fill=0, dtype="uint8")
    if not inside.any():  # smaller than one cell
        inside = rasterize([(g, 1) for g in shapes], out_shape=f.shape, transform=rasterio.Affine(0.05, 0, c0 / 20 - 180, 0, -0.05, 90 - r0 / 20), fill=0, dtype="uint8", all_touched=True)
    t[inside == 0] = 0
    lat = 90 - (np.arange(r0, r1) + 0.5) / 20
    cell = (111.195 / 20) ** 2 * np.cos(np.radians(lat)) * 100
    for k in range(1, 40):
        h, w = -(-f.shape[0] // k), -(-f.shape[1] // k)
        rows, cs = np.nonzero(t > 0)
        if not len(rows): return None
        block = (rows // k) * w + cs // k
        area = np.bincount(block, t[rows, cs], minlength=h * w); size = np.bincount(np.repeat(np.arange(f.shape[0]) // k, f.shape[1]) * w + np.tile(np.arange(f.shape[1]) // k, f.shape[0]), np.repeat(cell, f.shape[1]), minlength=h * w)
        share = area / size
        if (share >= 0.02).sum() <= 7000: break
    keep = np.nonzero(share >= 0.02)[0]
    if not len(keep): return None
    pair = pd.DataFrame({"b": block, "c": f[rows, cs].astype(int), "a": t[rows, cs]}).groupby(["b", "c"]).a.sum().reset_index().sort_values("a").groupby("b").tail(1).set_index("b").c
    names, lines = [], {}
    for b in keep:
        crop = order[int(pair[b]) - 1]
        if crop not in names: names.append(crop)
        lines.setdefault(int(b // w), []).extend([int(b % w), names.index(crop), int(min(99, round(share[b] * 100)))])
    return {"step": round(0.05 * k, 2), "west": round(c0 / 20 - 180, 2), "north": round(90 - r0 / 20, 2), "crops": [CROPS[c] for c in names], "rows": [[r, *v] for r, v in sorted(lines.items())]}


@lru_cache(1)
def network():
    roads = gpd.read_file(RAW / "ne/ne_10m_roads.geojson")[["type", "scalerank", "geometry"]]
    # `roads.type` would be the kind of geometry. The 39 "tracks" stay: the G315 south of the Taklamakan and the Great Central Road of Australia are among them.
    roads = roads[~roads["type"].str.contains("Ferry", na=False)].reset_index(drop=True)
    rails = gpd.read_file(RAW / "ne/ne_10m_railroads.geojson")[["featurecla", "scalerank", "geometry"]]
    rails = rails[rails.featurecla == "Railroad"].reset_index(drop=True)
    return roads, shapely.STRtree(roads.geometry.values), rails, shapely.STRtree(rails.geometry.values)


def lines_of(frame_, tree, land, area, tolerance):
    out = []
    for i in tree.query(area, predicate="intersects"):
        g = shapely.simplify(shapely.intersection(frame_.geometry.values[i], land), tolerance)
        rank = int(frame_.scalerank.values[i]); rank = 1 if rank <= 4 else 2 if rank <= 7 else 3
        for line in shapely.get_parts(g):
            if line.geom_type != "LineString" or line.length < tolerance * 1.5: continue
            q = np.round(shapely.get_coordinates(line) * 1000).astype(int); d = np.vstack([q[:1], np.diff(q, axis=0)])
            out.append([rank, *d.ravel().tolist()])
    return out


def transport(cc, shapes, bbox):
    roads, rtree, rails, ltree = network()
    span = max(bbox[2] - bbox[0], bbox[3] - bbox[1]); tolerance = float(np.clip(span / 2500, 0.0015, 0.015))
    land = shapely.union_all(shapely.make_valid(np.array([shapely.simplify(g, tolerance) for g in shapes]))).buffer(0.01)
    rec = {"rail": [], "road": []}
    for shift in (0, 360, -360):  # places that cross the date line have longitudes beyond 180
        moved = shapely.transform(land, lambda c: c + [shift, 0]) if shift else land
        if moved.bounds[0] > 180 or moved.bounds[2] < -180: continue
        for key, f, tree in (("rail", rails, ltree), ("road", roads, rtree)):
            for line in lines_of(f, tree, moved, moved, tolerance):
                line[1] -= shift * 1000; rec[key].append(line)
    return rec


def one(cc):
    topo, shapes = shapes_of(cc)
    size, bbox = 0, topo["bbox"]
    boxes = json.loads((WORK / "relief.json").read_text()).get(cc, [])
    for part in boxes:
        with Image.open(OUT / part["f"]) as im: rw, rh = im.size
        name = part["f"].split("/")[1]
        for kind, goal in (("density", 1300), ("rain", 800), ("warmth", 800)):
            k = min(1, goal / 1900 if max(rw, rh) > 1000 else 0.7); w, h = max(8, round(rw * k)), max(8, round(rh * k))
            mask = mask_of(shapes, part["box"], w, h)
            if kind == "density":
                size += picture(crowd(part["box"], w, h), mask, DENSITY, OUT / "density" / name); continue
            lng, lat = np.meshgrid(*frame(part["box"], w, h)); rain, mean, _ = climate()
            size += picture(sample(rain if kind == "rain" else mean, lng, lat), mask, RAIN if kind == "rain" else WARMTH, OUT / kind / name)
    if cc != "AQ":
        cells = farmland(cc, shapes, bbox)
        if cells: write_json(OUT / f"farm/{cc}.json", cells); size += (OUT / f"farm/{cc}.json").stat().st_size
        ways = transport(cc, shapes, bbox)
        if ways["rail"] or ways["road"]: write_json(OUT / f"transport/{cc}.json", ways); size += (OUT / f"transport/{cc}.json").stat().st_size
    return cc, size


if __name__ == "__main__":
    total = 0
    for cc, size in each(one, sys.argv[1:] or sorted(PLACES)):
        total += size; print(cc, f"{size / 1024:.0f} KB", flush=True)
    print(f"total {total / 1e6:.1f} MB")
