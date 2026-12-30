"""Step 3. Statistics for every region, from world grids.

Each 1 km cell gets the number of the region it lies in. All grids are then summed by that number.
Sources: WorldPop 2025, Kummu et al. 2025 (GDP), CROPGRIDS v1.08, FAO GLW4 2020, CHELSA 1981-2010.
"""
import io
import json
import zipfile

import geopandas as gpd
import netCDF4
import numpy as np
import pandas as pd
import rasterio
import shapely
from rasterio.features import rasterize
from scipy import sparse

from common import RAW, WORK, outlines

H, W, STEP = 21600, 43200, 1 / 120
DISPUTED = 32000
YEARS = [1990, 1995, 2000, 2005, 2010, 2015, 2020, 2024]
ANIMALS = {"cattle": "CTL", "sheep": "SHP", "goats": "GTS", "pigs": "PGS", "chickens": "CHK"}
# Fodder, grass and forest-like items say little about what a region grows for sale.
NOT_CROPS = {"alfalfa", "beetfor", "cabbagefor", "carrotfor", "clover", "fornes", "grassnes", "maizefor", "mixedgrass", "oilseedfor", "ryefor", "sorghumfor", "swedefor", "turnipfor", "vegfor", "vetch", "legumenes"}


def places_table():
    """All regions, and the places that have none: key, country, land area, latitude. The outlines stay in their file; shapes_of() reads them."""
    units = pd.read_parquet(WORK / "units.parquet", columns=["key", "cc", "km2", "lakes"]); units["land"] = units.km2 - units.lakes
    nations = pd.read_parquet(WORK / "countries.parquet", columns=["cc", "km2"])
    lone = nations[~nations.cc.isin(units.cc)]
    table = pd.concat([t[["key", "cc", "land"]] for t in (units, lone.assign(key=lone.cc, land=lone.km2))], ignore_index=True)
    table["lat"] = [shapely.point_on_surface(g).y for cc in table.cc.unique() for _, g in shapes_of(table, cc)]
    return table


def shapes_of(table, cc):
    """The number and the outline of each region of a place."""
    rows = table.index[table.cc == cc]
    return list(zip(rows, outlines("countries" if table.key[rows[0]] == cc else "units", cc).geometry))


def too_small(table):
    """Where a region is smaller than the cells of a grid, the figure would be that of its neighbours: one flag per region for each grid."""
    cell = (6371.0088 * np.radians(1 / 60)) ** 2 * np.cos(np.radians(table.lat))  # one square minute in km2
    return {"people": table.land < 4, "income": table.land < 25 * cell, "herds": table.land < 25 * cell, "crops": table.land < 9 * cell}


def label_grid(table):
    path = WORK / "labels.npy"
    if path.exists() and path.stat().st_mtime > (WORK / "units.parquet").stat().st_mtime:
        return np.load(path, mmap_mode="r")
    disputed = gpd.read_parquet(WORK / "disputed.parquet").geometry
    transform = rasterio.transform.from_origin(-180, 90, STEP, STEP)
    grid = rasterize([(g, DISPUTED) for g in disputed], out_shape=(H, W), transform=transform, fill=0, dtype="int16")
    for cc in table.cc.unique():  # place by place: all outlines at once need more than 8 GB here
        rasterize([(g, i + 1) for i, g in shapes_of(table, cc)], out=grid, transform=transform)
    # Tiny places can miss every cell centre. Give them each cell they touch, if it is free.
    present = sum(np.bincount(grid[r : r + 1200].ravel(), minlength=DISPUTED + 1) for r in range(0, H, 1200))
    for i, g in (row for cc in table.cc[present[1 : len(table) + 1] < 12].unique() for row in shapes_of(table, cc)):
        if present[i + 1] < 12:
            x0, y0, x1, y1 = g.bounds
            r0, r1, c0, c1 = int((90 - y1) / STEP) - 1, int((90 - y0) / STEP) + 2, int((x0 + 180) / STEP) - 1, int((x1 + 180) / STEP) + 2
            r0, c0 = max(r0, 0), max(c0, 0)
            part = grid[r0:r1, c0:c1]
            touch = rasterize([(g, 1)], out_shape=part.shape, transform=rasterio.transform.from_origin(-180 + c0 * STEP, 90 - r0 * STEP, STEP, STEP), fill=0, dtype="uint8", all_touched=True)
            part[(touch == 1) & ((part == 0) | (present[part] > 200))] = i + 1
    # People on a coast can fall in cells whose centre is at sea. Extend each region by up to 3 cells into free cells.
    for _ in range(3):
        for r0 in range(0, H, 2400):
            a, b = max(r0 - 1, 0), min(r0 + 2401, H)
            block = grid[a:b]
            free = block == 0
            grown = np.zeros_like(block)
            for dr, dc in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                near = np.roll(block, (dr, dc), (0, 1))
                if dr == 1: near[0] = 0
                if dr == -1: near[-1] = 0
                grown = np.where((grown == 0) & (near != DISPUTED), near, grown)
            keep = slice(r0 - a, r0 - a + min(2400, H - r0))
            target = grid[r0 : r0 + 2400]
            np.copyto(target, grown[keep], where=free[keep])
    np.save(path, grid)
    return np.load(path, mmap_mode="r")


def shares(labels, n, rows, cols, factor):
    """For a coarser grid: which part of each cell's land belongs to which region."""
    r, c, v = [], [], []
    for i in range(0, rows, 60):
        k = min(60, rows - i)
        block = np.asarray(labels[i * factor : (i + k) * factor]).astype(np.int32)
        block = np.where(block == DISPUTED, 0, block)
        cell = (np.arange(i, i + k).repeat(factor)[:, None] * cols + np.arange(W) // factor).astype(np.int64)
        keep = block > 0
        pair, count = np.unique(cell[keep] * (n + 1) + block[keep], return_counts=True)
        r.append(pair // (n + 1)); c.append(pair % (n + 1)); v.append(count)
    r, c, v = map(np.concatenate, (r, c, v))
    m = sparse.csr_matrix((v.astype("float64"), (r, c)), shape=(rows * cols, n + 1))
    land = np.asarray(m.sum(axis=1)).ravel(); land[land == 0] = 1
    return sparse.diags(1 / land) @ m, m


def main():
    table = places_table()
    keys, small = list(table.key), too_small(table)
    n = len(keys)
    labels = label_grid(table)
    print("labels ready:", len(np.unique(labels[::7, ::7])), "of", n, "seen in a sample", flush=True)

    # Population, and GDP per person weighted by where people live.
    pop, seen = np.zeros(n + 1), np.zeros(n + 1)
    gdp = np.zeros((len(YEARS), n + 1)); gdp_people = np.zeros((len(YEARS), n + 1))
    income = rasterio.open(RAW / "kummu/rast_adm2_gdp_perCapita_1990_2024.tif")
    income = np.stack([income.read(y - 1989) for y in YEARS])
    with rasterio.open(RAW / "worldpop/pop2025.tif") as src:
        for r0 in range(0, src.height, 720):
            p = src.read(1, window=((r0, r0 + 720), (0, W))).astype("float64"); p[p < 0] = 0
            r = r0 + 720  # this file starts at 84° N, 720 rows below the top
            lab = np.asarray(labels[r : r + p.shape[0]]).astype(np.int64); lab[lab == DISPUTED] = 0
            pop += np.bincount(lab.ravel(), p.ravel(), n + 1)
            live = np.nonzero((p > 0) & (lab > 0)); w, l = p[live], lab[live]
            for k in range(len(YEARS)):
                v = income[k, (r + live[0]) // 10, live[1] // 10]; ok = np.isfinite(v)
                gdp[k] += np.bincount(l[ok], w[ok] * v[ok], n + 1); gdp_people[k] += np.bincount(l[ok], w[ok], n + 1)
    print("population", round(pop[1:].sum() / 1e9, 3), "bn in regions;", round(pop[0] / 1e6, 1), "m outside", flush=True)

    # Livestock: animals per km2 on a 5-minute grid.
    split, _ = shares(labels, n, 2160, 4320, 10)
    lat = 90 - (np.arange(2160) + 0.5) / 12
    cell_km2 = (6371.0088 * np.radians(1 / 12)) ** 2 * np.cos(np.radians(lat))[:, None]
    herds = {}
    for name, code in ANIMALS.items():
        with rasterio.open(RAW / f"glw/{code}.tif") as src:
            d = src.read(1, masked=True).filled(0); d[d < 0] = 0
        herds[name] = np.asarray(split.T @ (d * cell_km2).ravel()).ravel()
        print(name, f"{herds[name][1:].sum() / 1e6:.0f} m", flush=True)

    # Crops: harvested hectares on a 3-minute grid, south up.
    split, _ = shares(labels, n, 3600, 7200, 6)
    pack = zipfile.ZipFile(RAW / "cropgrids/nc_maps.zip")
    names = [f for f in pack.namelist() if "CROPGRIDSv1.08_" in f and f.endswith(".nc")]
    crops, order, total = {}, [], np.zeros((3600, 7200), "float32")
    best, first = np.zeros((3600, 7200), "float32"), np.zeros((3600, 7200), "uint8")
    for f in sorted(names):
        crop = f.split("v1.08_")[-1][:-3]
        if crop in NOT_CROPS:
            continue
        data = netCDF4.Dataset("m", memory=pack.read(f))
        if "harvarea" not in data.variables:
            print("no harvested area for", crop, list(data.variables)); continue
        area = np.array(data["harvarea"][:], dtype="float32")[::-1]
        area[~(area > 0)] = 0
        crops[crop] = np.asarray(split.T @ area.ravel()).ravel()
        order.append(crop)
        total += area
        more = area > best
        first[more] = len(order); best[more] = area[more]
    np.savez_compressed(WORK / "crop_map.npz", first=first, total=total, order=np.array(order))
    print("crops", len(order), "harvested", round(total.sum() / 1e6), "Mha", flush=True)

    # Climate normals: mean over each region, weighted by true cell size.
    _, count = shares(labels[: 4176 * 5 + 720], n, 4176 + 144, 8640, 5)
    lat = 90 - (np.arange(4176 + 144) + 0.5) / 24
    weight = np.repeat(np.cos(np.radians(lat)), 8640)
    weigh = sparse.diags(weight) @ count
    climate = {}
    for kind in ("tas", "pr"):
        rows = []
        for month in range(1, 13):
            with rasterio.open(RAW / f"chelsa/{kind}_{month:02d}.tif") as src:
                a = src.read(1).astype("float64"); a[a == src.nodata] = np.nan
            a = np.vstack([np.full((144, 8640), np.nan), a]).ravel(); ok = np.isfinite(a)
            top = np.asarray(weigh.T @ np.where(ok, a, 0)).ravel(); bottom = np.asarray(weigh.T @ ok.astype(float)).ravel()
            rows.append(np.divide(top, bottom, out=np.full(n + 1, np.nan), where=bottom > 0) / (10 if kind == "tas" else 1))
        climate[kind] = np.array(rows)

    latest = np.divide(gdp[-1], gdp_people[-1], out=np.full(n + 1, np.nan), where=gdp_people[-1] > 0.3 * np.maximum(pop, 1))[1:]
    latest[small["income"]] = np.nan
    # Some places have one value for the whole territory, or a value for a few regions only. That says nothing about the regions.
    of_place = pd.Series(latest).groupby(table.cc)
    dull = (of_place.transform("size") > 1) & ((of_place.transform("max") < 1.1 * of_place.transform("min")) | (of_place.transform("count") < 0.5 * of_place.transform("size")))
    latest[dull] = np.nan
    print("no figure because of size:", {k: int(v.sum()) for k, v in small.items()}, "| no income by region:", " ".join(sorted(table.cc[dull].unique())))

    out = {}
    for i, key in enumerate(keys, 1):
        tiny = {k: v.iloc[i - 1] for k, v in small.items()}
        hist = [round(gdp[k, i] / gdp_people[k, i]) if gdp_people[k, i] > 0.3 * max(pop[i], 1) else None for k in range(len(YEARS))]
        grown = [] if tiny["crops"] else sorted(((c, v[i]) for c, v in crops.items() if v[i] >= 1), key=lambda x: -x[1])
        out[key] = {
            "pop": None if tiny["people"] else round(pop[i]), "gdp": hist if latest[i - 1] == latest[i - 1] else [None] * len(YEARS),
            "crops": [[c, round(v)] for c, v in grown[:30]], "cropland": None if tiny["crops"] else round(sum(v for _, v in grown)),
            "herds": {} if tiny["herds"] else {k: round(v[i]) for k, v in herds.items() if v[i] >= 50},
            "tas": [None if np.isnan(v) else round(float(v), 1) for v in climate["tas"][:, i]], "pr": [None if np.isnan(v) else round(float(v)) for v in climate["pr"][:, i]],
        }
    (WORK / "stats.json").write_text(json.dumps(out))
    print("done", len(out), "regions;", sum(1 for v in out.values() if v["pop"] == 0), "with no people;", sum(1 for v in out.values() if v["gdp"][-1] is None), "with no income value")


if __name__ == "__main__":
    main()
