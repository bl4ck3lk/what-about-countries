"""Step 8. Shaded relief: a small world tile set, and one sharp image for each place.

Height: Mapzen terrain tiles on AWS Open Data (SRTM, GMTED, ETOPO1 and national sources).
Land colour follows height and climate (CHELSA), so dry lowlands are buff and wet lowlands are green.
"""
import io
import json
import math
import os
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache

import geopandas as gpd
import numpy as np
import rasterio
import shapely
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import from_bounds
from scipy import ndimage

from common import OUT, PLACES, RAW, WORK, each, write_json

TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium"
R = 6378137.0
SIZE = 256
# Height in metres and colour, for wet and for dry land.
WET = [(-400, "a9c0a2"), (0, "bccdae"), (150, "c9d6b6"), (400, "d7dcbd"), (800, "dfd9b8"), (1400, "dccda9"), (2200, "cfb694"), (3200, "bda28a"), (4300, "b9aba2"), (5500, "eceae8"), (8800, "ffffff")]
DRY = [(-400, "e0d3b4"), (0, "ebe2c8"), (150, "ece1c4"), (400, "ead9b6"), (800, "e5cfa8"), (1400, "dcc099"), (2200, "cdab87"), (3200, "bb9d86"), (4300, "b8aaa1"), (5500, "eceae8"), (8800, "ffffff")]
COLD = [(-400, "ccd6cf"), (0, "d6ddd4"), (400, "dde0d6"), (1000, "dcd8cc"), (2000, "cfc5b9"), (3500, "d9d5d0"), (8800, "ffffff")]
SEA = [(-10500, "86adc6"), (-6500, "93b7ce"), (-4500, "a1c1d5"), (-3000, "afcbdc"), (-1500, "bdd5e2"), (-400, "cadee8"), (-120, "d4e5ec"), (0, "dcebf0")]
LAKE = (195, 218, 229)  # the colour that the map gives to the lakes of an open country


def fetch(z, x, y):
    path = RAW / f"terrain/{z}/{x}/{y}.png"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        for attempt in range(5):
            try:
                request = urllib.request.Request(f"{TILES}/{z}/{x}/{y}.png", headers={"User-Agent": "atlas-data-fetch/1.0"})
                body = urllib.request.urlopen(request, timeout=60).read()
                break
            except Exception:
                if attempt == 4: raise
        part = path.with_suffix(f".{os.getpid()}.part"); part.write_bytes(body); os.replace(part, path)
    rgb = np.asarray(Image.open(path).convert("RGB")).astype("float32")
    return rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768


def mosaic(z, x0, y0, x1, y1):
    n = 2**z
    out = np.zeros(((y1 - y0) * SIZE, (x1 - x0) * SIZE), "float32")
    def put(job):
        x, y = job
        out[(y - y0) * SIZE : (y - y0 + 1) * SIZE, (x - x0) * SIZE : (x - x0 + 1) * SIZE] = fetch(z, x % n, y) if 0 <= y < n else 0
    with ThreadPoolExecutor(12) as pool:
        list(pool.map(put, [(x, y) for x in range(x0, x1) for y in range(y0, y1)]))
    return out


def ramp(stops, value):
    keys = np.array([s[0] for s in stops], float)
    rgb = np.array([[int(s[1][i : i + 2], 16) for i in (0, 2, 4)] for s in stops], float)
    return np.stack([np.interp(value, keys, rgb[:, i]) for i in range(3)], -1).astype("float32")


def steepness(height, ground, over=None):
    """The slope that only a few per cent of the picture exceed."""
    dy, dx = np.gradient(height); slope = np.hypot(dx / ground, dy / ground)
    return float(np.percentile(slope[over], 92)) if over is not None and over.any() else float(np.percentile(slope, 97))


def shade(height, ground, steep):
    """Light from the north-west with softer light from two sides. 0 is dark, 1 is lit, about 0.72 is flat."""
    dy, dx = np.gradient(height)
    dx, dy = dx / ground, dy / ground
    # Flat countries need more vertical exaggeration than the Alps to show any shape.
    exaggerate = float(np.clip(0.52 / max(steep, 1e-4), 0.7, 14))
    dx, dy = dx * exaggerate, dy * exaggerate
    slope = np.arctan(np.hypot(dx, dy)); aspect = np.arctan2(dy, -dx)
    total = 0
    for azimuth, weight in ((315, 0.62), (270, 0.16), (0, 0.16), (225, 0.06)):
        a = math.radians(360 - azimuth + 90); alt = math.radians(46)
        total = total + weight * (math.sin(alt) * np.cos(slope) + math.cos(alt) * np.sin(slope) * np.cos(a - aspect))
    return np.clip(total, 0, 1)


@lru_cache(1)
def climate():
    """Yearly rain and mean and warmest-month temperature on the 4 km CHELSA grid (84° N to 90° S)."""
    rain, warmth, warmest = 0, 0, -999
    for m in range(1, 13):  # month by month: all 24 grids together need 5 GB
        with rasterio.open(RAW / f"chelsa/tas_{m:02d}.tif") as s: tas = s.read(1).astype("float32") / 10
        with rasterio.open(RAW / f"chelsa/pr_{m:02d}.tif") as s: pr = s.read(1).astype("float32"); pr[pr == 65535] = 0
        rain = rain + pr; warmth = warmth + tas; warmest = np.maximum(warmest, tas)
    return rain, warmth / 12, warmest


def sample(grid, lng, lat):
    row = np.clip((84 - lat) * 24, 0, grid.shape[0] - 1); col = ((lng + 180) % 360) * 24
    return ndimage.map_coordinates(grid, [row, np.clip(col, 0, grid.shape[1] - 1)], order=1, mode="nearest")


@lru_cache(1)
def crop_share():
    grown = np.load(WORK / "crop_map.npz")["total"]
    lat = 90 - (np.arange(3600) + 0.5) / 20
    cell = (111.195 / 20) ** 2 * np.cos(np.radians(lat)) * 100
    return ndimage.gaussian_filter(np.clip(grown / cell[:, None], 0, 1.5), 0.7)


def farmed(lng, lat):
    """Irrigated land in a desert (the Nile, the Indus) is green even though it hardly rains."""
    grid = crop_share()
    row, col = np.clip((90 - lat) * 20 - 0.5, 0, 3599), np.clip(((lng + 180) % 360) * 20 - 0.5, 0, 7199)
    return np.clip(ndimage.map_coordinates(grid, [row, col], order=1, mode="nearest") * 1.7 - 0.25, 0, 0.92)


def land_colour(height, lng, lat, ice=None):
    rain, mean, warm = (sample(g, lng, lat) for g in climate())
    wet = np.clip((rain / np.maximum(mean + 12, 4) - 9) / 24, 0, 1)
    wet = np.maximum(ndimage.gaussian_filter(wet, 2), farmed(lng, lat))[..., None]
    cold = np.clip((9.5 - ndimage.gaussian_filter(warm, 2)) / 6, 0, 1)[..., None]
    rgb = ramp(WET, height) * wet + ramp(DRY, height) * (1 - wet)
    rgb = rgb * (1 - cold) + ramp(COLD, height) * cold
    if ice is not None:
        rgb = rgb * (1 - ice[..., None]) + np.array([246, 249, 251], "float32") * ice[..., None]
    return rgb


def lit(rgb, light, strength=1.0):
    k = ((light - 0.719) * strength)[..., None]
    k = np.where(k < 0, 0.4 * np.tanh(k / 0.4), k)  # keep detail in deep shadow
    return np.clip(np.where(k < 0, rgb * (1 + 1.45 * k), rgb + (255 - rgb) * 1.25 * k), 0, 255)


def tile_xy(lng, lat, z):
    n = 2**z; lat = max(-85.0511, min(85.0511, lat))
    return (lng + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


def grid_of(z, px0, py0, w, h):
    """Longitude, latitude and ground size of each pixel."""
    n = 2**z * SIZE
    lng = (px0 + np.arange(w) + 0.5) / n * 360 - 180
    lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * (py0 + np.arange(h) + 0.5) / n))))
    lng, lat = np.meshgrid(lng, lat)
    return lng, lat, 2 * math.pi * R / n * np.cos(np.radians(lat))


@lru_cache(1)
def glaciers():
    g = gpd.read_file(RAW / "ne/ne_10m_glaciated_areas.geojson").geometry
    return shapely.STRtree(shapely.make_valid(g.values)), g.values


def cover(shapes, z, px0, py0, w, h, fine=3):
    """Share of each pixel that the shapes cover."""
    n = 2**z * SIZE
    def to_px(c):
        lat = np.clip(c[:, 1], -85.0511, 85.0511)
        return np.column_stack([((c[:, 0] + 180) / 360 * n - px0) * fine, ((1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n - py0) * fine])
    geoms = [(shapely.transform(g, to_px), 1) for g in shapes if not g.is_empty]
    if not geoms:
        return np.zeros((h, w), "float32")
    big = rasterize(geoms, out_shape=(h * fine, w * fine), fill=0, dtype="uint8", transform=rasterio.Affine.identity())
    return big.reshape(h, fine, w, fine).mean(axis=(1, 3)).astype("float32")


def shapes_of(cc):
    topo = json.loads((OUT / f"geo/{cc}.json").read_text())
    scale, shift = np.array(topo["transform"]["scale"]), np.array(topo["transform"]["translate"])
    arcs = [np.cumsum(np.array(a), axis=0) * scale + shift for a in topo["arcs"]]
    ring = lambda r: np.vstack([arcs[i] if i >= 0 else arcs[~i][::-1] for i in r])
    out = []
    for g in topo["objects"]["regions"]["geometries"]:
        for p in ([g["arcs"]] if g.get("type") == "Polygon" else g.get("arcs", [])):
            rings = [ring(r) for r in p]
            if len(rings[0]) > 3:
                out.append(shapely.Polygon(rings[0], [r for r in rings[1:] if len(r) > 3]))
    return topo, out


def save(rgb, alpha, path, quality):
    path.parent.mkdir(parents=True, exist_ok=True)
    image = Image.fromarray(np.dstack([rgb, alpha * 255]).round().astype("uint8"), "RGBA") if alpha is not None else Image.fromarray(rgb.round().astype("uint8"), "RGB")
    image.save(path, "WEBP", quality=quality, method=6, alpha_quality=60)
    return path.stat().st_size


def place(cc):
    if cc == "AQ":
        return cc, [], 0
    topo, shapes = shapes_of(cc)
    out, total = [], 0
    land = shapely.STRtree(shapes)
    for i, (x0, y0, x1, y1) in enumerate(topo["parts"]):
        inside = [shapes[k] for k in land.query(shapely.box(x0, y0, x1, y1))]
        if i and sum(g.area for g in inside) * 12364 * math.cos(math.radians((y0 + y1) / 2)) < 10:
            continue
        pad = max(x1 - x0, y1 - y0) * 0.015
        x0, x1, y0, y1 = x0 - pad, x1 + pad, y0 - pad, y1 + pad
        a, b = tile_xy(x0, y1, 0), tile_xy(x1, y0, 0)
        span = max(b[0] - a[0], b[1] - a[1])
        goal = 1900 if i == 0 else 1000
        z = min(12, max(3, math.ceil(math.log2(goal / SIZE / span) - 0.35)))
        n = 2**z * SIZE
        px0, py0, px1, py1 = int(a[0] * n), int(a[1] * n), math.ceil(b[0] * n), math.ceil(b[1] * n)
        tx0, ty0, tx1, ty1 = px0 // SIZE, py0 // SIZE, -(-px1 // SIZE), -(-py1 // SIZE)
        height = mosaic(z, tx0, ty0, tx1, ty1)[py0 - ty0 * SIZE : py1 - ty0 * SIZE, px0 - tx0 * SIZE : px1 - tx0 * SIZE]
        h, w = height.shape
        # Shrink to the goal so that no image is larger than a screen needs.
        k = goal / max(w, h)
        if k < 0.98:
            nw, nh = round(w * k), round(h * k)
            height = np.asarray(Image.fromarray(height).resize((nw, nh), Image.Resampling.BOX)); rows = np.linspace(0, h, nh, endpoint=False) + h / nh / 2; cols = np.linspace(0, w, nw, endpoint=False) + w / nw / 2
        else:
            nw, nh = w, h; rows, cols = np.arange(h) + 0.5, np.arange(w) + 0.5
        lng = (px0 + cols) / n * 360 - 180; lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * (py0 + rows) / n))))
        lng, lat = np.meshgrid(lng, lat); ground = 2 * math.pi * R / n * np.cos(np.radians(lat)) * w / nw
        tree, ice_shapes = glaciers()
        ice = cover([ice_shapes[j] for j in tree.query(shapely.box(x0, y0, x1, y1))], z, px0, py0, w, h, 1)
        mask = cover(inside, z, px0, py0, w, h, 3)
        if (nw, nh) != (w, h):
            ice, mask = (np.asarray(Image.fromarray(v).resize((nw, nh), Image.Resampling.BOX)) for v in (ice, mask))
        smooth = ndimage.gaussian_filter(height, 0.6); rgb = lit(land_colour(height, lng, lat, ice), shade(smooth, ground, steepness(smooth, ground, mask > 0.5)))
        # Outside the country keep one flat colour, so that the hidden part costs no bytes. A rim stays, or the edge would glow.
        mean = rgb[mask > 0.5].mean(axis=0) if (mask > 0.5).any() else np.array([220, 220, 205])
        near = ndimage.binary_dilation(mask > 0.004, iterations=10)
        rgb = np.where(near[..., None], rgb, mean)
        name = f"relief/{cc}{'' if i == 0 else f'-{i}'}.webp"
        total += save(rgb, mask, OUT / name, 68)
        unproject = lambda py: math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * py / n))))
        out.append({"f": name, "box": [round(px0 / n * 360 - 180, 5), round(unproject(py1), 5), round(px1 / n * 360 - 180, 5), round(unproject(py0), 5)]})
    return cc, out, total


def world():
    # Light and blur need the ground beyond 180 degrees too, or the two edges of the map would not match.
    side = 16; round_ = lambda a: np.pad(a, ((0, 0), (side, side)), mode="wrap"); inner = lambda a: a[:, side:-side]
    height, size = mosaic(5, 0, 0, 32, 32), 8192
    smooth = lambda a, sigma: ndimage.gaussian_filter(round_(a), sigma)
    ground = grid_of(5, 0, 0, size, size)[2]
    steep = steepness(smooth(height, 0.7), round_(ground)); steep_sea = steepness(smooth(np.minimum(height, 0), 2.2), round_(ground)); del ground
    land = gpd.read_file(RAW / "ne/ne_50m_admin_0_countries.geojson").geometry
    lakes = gpd.read_file(RAW / "ne/ne_50m_lakes.geojson").geometry
    ice = cover(list(gpd.read_file(RAW / "ne/ne_10m_glaciated_areas.geojson").geometry) + [shapely.box(-180, -86, 180, -79)], 5, 0, 0, size, size, 1)
    mask, water = cover(list(land), 5, 0, 0, size, size, 2), cover(list(lakes), 5, 0, 0, size, size, 2)[..., None]
    colour, sea = np.empty((size, size, 3), "float32"), np.empty((size, size, 3), "float32")
    for y in range(0, size, 1024):  # in bands: the whole world at once needs more than 10 GB. The filters reach less than 16 pixels.
        a, b = max(0, y - 16), min(size, y + 1040); cut = np.s_[y - a : y - a + 1024]
        lng, lat, ground = grid_of(5, 0, a, size, b - a); high, wet = height[a:b], water[a:b]
        tint = lit(land_colour(high, lng, lat, ice[a:b]), inner(shade(smooth(high, 0.7), round_(ground), steep)), 0.95)
        tint = tint * (1 - wet) + np.array(LAKE, "float32") * wet
        colour[y : y + 1024] = np.where(mask[a:b, :, None] > 0.004, tint, np.array([222, 222, 205], "float32"))[cut]
        # The sea has no coastline: the map draws a sharp one on top. Depth fades to the shallowest tint under land.
        deep = np.minimum(high, 0)
        sea[y : y + 1024] = lit(ramp(SEA, inner(smooth(deep, 1.6))), inner(shade(smooth(deep, 2.2), round_(ground), steep_sea)), 0.32)[cut]
    lat = grid_of(5, 0, 0, 1, size)[1]
    # Web maps end at 85 degrees, and a globe stretches the last row of pixels to the pole. One flat colour there avoids a star of streaks.
    mask[lat[:, 0] < -84.9] = 1  # the tip of the Ross Sea
    for name, rows, last in (("land", lat[:, 0] < -82, lat[:, 0] < -84.5), ("sea", lat[:, 0] > 82, lat[:, 0] > 84.5)):
        a = colour if name == "land" else sea
        a[rows] += (a[last].mean(axis=(0, 1)) - a[rows]) * np.clip((np.abs(lat[rows, 0]) - 82) / 2.6, 0, 1)[:, None, None]
    sizes = {"land": 0, "sea": 0}
    for z in range(4, -1, -1):
        n = 2**z; side = n * 512
        small = lambda a: np.asarray(Image.fromarray(a).resize((side, side), Image.Resampling.BOX)) if side != a.shape[0] else a
        c = np.dstack([small(colour[..., i]) for i in range(3)]); m = small(mask); s = np.dstack([small(sea[..., i].astype("float32")) for i in range(3)])
        for x in range(n):
            for y in range(n):
                cut = np.s_[y * 512 : (y + 1) * 512, x * 512 : (x + 1) * 512]
                if m[cut].max() > 0.01:
                    sizes["land"] += save(c[cut], m[cut], OUT / f"tiles/land/{z}/{x}/{y}.webp", 62)
                if z < 4:
                    sizes["sea"] += save(s[cut], None, OUT / f"tiles/sea/{z}/{x}/{y}.webp", 60)
    have = sorted(f"{p.parts[-3]}/{p.parts[-2]}/{p.stem}" for p in (OUT / "tiles/land").glob("*/*/*.webp"))
    write_json(OUT / "tiles/land.json", have)
    print({k: f"{v / 1e6:.1f} MB" for k, v in sizes.items()}, len(have), "land tiles")


if __name__ == "__main__":
    args = sys.argv[1:]
    if not args or args == ["world"]:
        world()
    if args == ["world"]:
        sys.exit()
    index_path = WORK / "relief.json"
    index = json.loads(index_path.read_text()) if index_path.exists() else {}
    total = 0
    for cc, parts, size in each(place, args or sorted(PLACES)):
        index[cc] = parts; total += size
        print(cc, len(parts), f"{size / 1024:.0f} KB", flush=True)
    index_path.write_text(json.dumps(index)); print(f"total {total / 1e6:.1f} MB")
