"""Compare the modelled region figures with official ones where an open official table exists.

Brazil: IBGE. United States: Census Bureau and Bureau of Economic Analysis. European Union: Eurostat.
Population everywhere: the official figures that people.py found. Run it after people.py. It prints the errors; README.md and the app quote them.
"""
import io
import json
import re
import zipfile

import numpy as np
import pandas as pd

from common import RAW, WORK, fold

D = RAW / "official"
UF = dict(zip("11 12 13 14 15 16 17 21 22 23 24 25 26 27 28 29 31 32 33 35 41 42 43 50 51 52 53".split(), "RO AC AM RR PA AP TO MA PI CE RN PB PE AL SE BA MG ES RJ SP PR SC RS MS MT GO DF".split()))
CROP = {"40124": "soybean", "40122": "maize", "40106": "sugarcane", "40139": "coffee", "40112": "bean", "40127": "wheat"}


def ibge(name):
    return [(f"BR-{UF[r['D1C']]}", r) for r in json.loads((D / f"{name}.json").read_text())[1:] if r["D1C"] in UF]


def eurostat(name):
    """Latest value of each area: {code: value} and the area names."""
    j = json.loads((D / f"{name}.json").read_text())
    size = j["size"]; geo, time = j["id"].index("geo"), j["id"].index("time")
    stride = [int(np.prod(size[i + 1 :])) for i in range(len(size))]
    codes = {v: k for k, v in j["dimension"]["geo"]["category"]["index"].items()}
    out = {}
    for flat, value in sorted((int(k), v) for k, v in j["value"].items()):
        out[codes[flat // stride[geo] % size[geo]]] = value
    return out, j["dimension"]["geo"]["category"]["label"], list(j["dimension"]["time"]["category"]["index"])


POOL = {}


def report(title, pairs, pool=None):
    """pairs: (key, estimate, official)."""
    if pool: POOL.setdefault(pool, []).extend(pairs)
    p = pd.DataFrame(pairs, columns=["key", "est", "off"]).dropna(); p = p[(p.off > 0) & (p.est > 0)]
    if len(p) < 4: return
    gap = (p.est / p.off - 1) * 100; worst = p.assign(gap=gap).reindex(gap.abs().sort_values(ascending=False).index).head(4)
    print(f"{title:46s} n={len(p):3d}  half within {gap.abs().median():5.1f}%  nine in ten within {gap.abs().quantile(0.9):5.1f}%  total {p.est.sum() / p.off.sum() * 100 - 100:+5.1f}%  r={np.corrcoef(np.log(p.est), np.log(p.off))[0, 1]:.3f}  worst: "
          + ", ".join(f"{r.key} {r.gap:+.0f}%" for r in worst.itertuples()))


def everywhere(stats, units):
    """The population grid against each official figure of a region, by size of the region. The figures have different years, so the sums of each place are made equal."""
    people = json.loads((WORK / "people.json").read_text()); rows = []
    for _, part in units.groupby("cc"):
        known = [(k, area, stats[k]["pop"], people[k][0]) for k, area in zip(part.key, part.km2) if (people.get(k) or [None])[0] and stats[k]["pop"]]
        if len(known) < 2: continue
        scale = sum(r[2] for r in known) / sum(r[3] for r in known); rows += [(k, area, grid, count * scale) for k, area, grid, count in known]
    report(f"Regions of {len({r[0][:2] for r in rows})} places, population", [(k, a, b) for k, _, a, b in rows])
    for least, most in ((0, 30), (30, 100), (100, 300), (300, 1000), (1000, 1e9)):
        report(f"  from {least} km²" + (f" to {most} km²" if most < 1e9 else ""), [(k, a, b) for k, area, a, b in rows if least <= area < most])


def main():
    s = json.loads((WORK / "stats.json").read_text())
    units = pd.read_parquet(WORK / "units.parquet", columns=["cc", "key", "name", "full", "native", "km2"])
    pop = lambda k: s[k]["pop"] if k in s else None
    def relative(values, people):
        """Income of each region as a share of the country's average."""
        total = sum(values[k] * people[k] for k in values) / sum(people[k] for k in values)
        return {k: v / total for k, v in values.items()}

    official = {k: float(r["V"]) for k, r in ibge("br_pop")}
    print("Brazil, population of", ibge("br_pop")[0][1]["D3N"] if "D3N" in ibge("br_pop")[0][1] else "")
    report("Brazil population", [(k, pop(k), v) for k, v in official.items()], "population")
    gdp = {k: float(r["V"]) * 1000 / official[k] for k, r in ibge("br_gdp")}
    a, b = relative(gdp, official), relative({k: s[k]["gdp"][-1] for k in gdp}, {k: pop(k) for k in gdp})
    report("Brazil income relative to the average", [(k, b[k], a[k]) for k in a], "income relative to the average")
    for code, crop in CROP.items():
        rows = [(k, dict(s[k]["crops"]).get(crop, 0), float(r["V"])) for k, r in ibge("br_crops") if code in r.values() and re.fullmatch(r"[\d.]+", r["V"]) and float(r["V"]) > 20000]
        report(f"Brazil harvested area 2020: {crop}", rows, "harvested area, six crops")
    report("Brazil cattle", [(k, s[k]["herds"].get("cattle"), float(r["V"])) for k, r in ibge("br_cattle")])

    u = pd.read_csv(D / "us_pop.csv"); key = {fold(r.full): r.key for r in units[units.cc == "US"].itertuples()} | {fold(r.name): r.key for r in units[units.cc == "US"].itertuples()}
    people = {key[fold(r.NAME)]: float(r.POPESTIMATE2025) for r in u.itertuples() if fold(r.NAME) in key}
    report("United States population 2025", [(k, pop(k), v) for k, v in people.items()], "population")
    z = zipfile.ZipFile(D / "us_gdp.zip"); name = next(n for n in z.namelist() if re.match(r"SAGDP1__ALL|SAGDP2__ALL|SAGDP1_+ALL", n))
    g = pd.read_csv(io.BytesIO(z.read(name)), encoding="latin1"); g = g[g.Description.str.contains("Current-dollar GDP|All industry total", na=False)]
    gdp = {key[fold(r.GeoName.strip(" *"))]: float(g.loc[r.Index, "2024"]) * 1e6 for r in g.itertuples() if fold(r.GeoName.strip(" *")) in key}
    gdp = {k: v / people[k] for k, v in gdp.items() if k in people}
    a, b = relative(gdp, people), relative({k: s[k]["gdp"][-1] for k in gdp}, {k: pop(k) for k in gdp})
    report("United States income relative to the average", [(k, b[k], a[k]) for k in a], "income relative to the average")

    persons, labels, when = eurostat("eu_pop"); income, _, when2 = eurostat("eu_gdp")
    print("Eurostat", when, when2)
    allp, alli = [], []
    for cc in ("AT", "BE", "BG", "CZ", "DE", "ES", "FI", "FR", "GR", "HR", "HU", "IT", "NL", "PL", "PT", "RO", "SE", "SK", "DK"):
        code = {"GR": "EL"}.get(cc, cc)
        mine = {}
        for r in units[units.cc == cc].itertuples():
            for n in (r.name, r.full, r.native):
                if isinstance(n, str): mine.setdefault(fold(re.sub(r"\b(?:Region|Province|Voivodeship|Prov\.|Comunidad de|Comunidad Foral de|Principado de|Región de|provincie)\b", " ", n)), r.key)
        # NUTS 1 for Germany and France, NUTS 2 elsewhere, matched by name.
        level = 3 if cc in ("DE", "FR") else 4
        got = {}
        for c, label in labels.items():
            if c.startswith(code) and len(c) == level:
                n = fold(re.sub(r"\((?:NUTS|BE|PL|NL|FR).*?\)|Prov\.|Comunidad de|Comunidad Foral de|Principado de|Región de|/.*$", " ", label))
                if n in mine and c in persons: got[mine[n]] = c
        if len(got) < 4: continue
        report(f"{cc} population", [(k, pop(k), persons[c]) for k, c in got.items()]); allp += [(k, pop(k), persons[c]) for k, c in got.items()]
        inc = {k: income[c] for k, c in got.items() if c in income}
        if len(inc) > 3:
            ppl = {k: persons[got[k]] for k in inc}
            a, b = relative(inc, ppl), relative({k: s[k]["gdp"][-1] for k in inc}, {k: pop(k) for k in inc})
            report(f"{cc} income relative to the average", [(k, b[k], a[k]) for k in a]); alli += [(k, b[k], a[k]) for k in a]
    report("EU regions together, population", allp, "population"); report("EU regions together, relative income", alli, "income relative to the average")
    print("\nBrazil, the United States and the European Union together")
    for name, pairs in POOL.items(): report(name, pairs)
    print("\nAll official figures"); everywhere(s, units)


if __name__ == "__main__":
    main()
