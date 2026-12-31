"""Renews the figures whose sources publish at fixed addresses all through the year: World Bank, energy and emissions, UNHCR and World Heritage.

It starts from the published files in public/data/atlas and needs no other step. Everything else in them stays as it is, also the figures of
the IMF, whose terms forbid automated bulk downloads. The workflow "monthly figures" runs it and opens a pull request with the report.

    ATLAS_CACHE=/tmp/atlas scripts/atlas/build.sh monthly      an empty folder, because files that are there are not loaded again

The report is report.md in that folder.
"""
import json
import math
import re
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import fetch
from common import CACHE, OUT, PLACES, RAW, REPO, curly, write_json

FILES = {"owid/energy.csv": "electricity", "owid/co2.csv": "emissions", "owid/oil_reserves.csv": "oil reserves", "owid/gas_reserves.csv": "gas reserves",
         "eia/INTL.zip": "fuels", "unhcr/population.json": "refugees", "unesco/whc.json": "World Heritage"}
MOST_HELD = 10  # when more statistics than this fail, something is wrong with the run and not with a source
EXACT = {"pop", "area", "labour"}  # six digits instead of five

held = {}  # what keeps its published figures -> why


def load():
    """Downloads the sources. One that fails keeps its published figures."""
    def attempt(name, work, *args):
        try:
            work(*args)
        except (Exception, SystemExit) as error:
            held[name] = f"did not load ({str(error)[:120]})"

    fetch.save("geonames/countryInfo.txt", fetch.FILES["geonames/countryInfo.txt"])
    for path, name in FILES.items():
        attempt(name, fetch.save, path, fetch.FILES[path])
    with ThreadPoolExecutor(5) as pool:
        list(pool.map(lambda code: attempt(code, fetch.world_bank, code), fetch.WDI))
    for code in fetch.WDI:
        if not (RAW / f"wdi/{code}.json").exists(): held.setdefault(code, "the World Bank has no data under this code")


    if "NY.GDP.MKTP.CD" in held:
        raise SystemExit(f"The World Bank's GDP did not load, and the averages of the world need it: {held}")


def read(path):
    return json.loads(path.read_text())


def by_year(first, values):
    return {first + i: v for i, v in enumerate(values) if v is not None}


# ---------------------------------------------------------------- statistics

def statistics(profiles, published_now):
    """Renews the statistics in the profiles and in world/. Returns the changes: [(key, place, old, new)] with the records of `now`."""
    import nation as n  # it reads the list of countries, so only after load()
    old, src, data, other = {}, {}, {}, {}
    for key in n.T:
        file = read(OUT / f"world/{key}.json"); old[key], src[key] = file["v"], file["src"]
        data[key] = {cc: by_year(*s) for cc, s in file["v"].items()}
        other |= {(key, cc): o for cc, o in file["src"].items()}
        for cc, p in profiles.items():  # the newest figure has more digits there
            if key in p["now"]: data[key][cc][p["now"][key][1]] = p["now"][key][0]
    fresh = {}

    def why_not(key, new):
        """A source that suddenly has fewer places or years has a fault."""
        mine = {cc for cc in data[key] if (key, cc) not in other and cc != "WLD"}; got = new.keys() & mine
        newest = lambda d: max(y for cc, s in d.items() if cc != "WLD" for y in s if y <= n.NOW)
        if len(got) < 0.9 * len(mine): return f"has {len(got)} of {len(mine)} places"
        if newest(new) < newest({cc: data[key][cc] for cc in mine}): return f"ends in {newest(new)}"

    for key, (*_, kind, code, _scale) in n.T.items():
        name = {"owid": "electricity", "gcp": "emissions", "unhcr": "refugees"}.get(kind, code.lstrip("-"))
        if name in held or kind not in ("wb", "owid", "gcp", "unhcr"): continue
        if key == "density" and "pop" not in fresh: continue  # some places need the people for it
        new = n.observed(key)
        if why := why_not(key, new) if new else "is empty": held[key] = why; continue
        fresh[key] = {cc for cc in new}
        # Places that the source leaves out keep the figure of another source.
        data[key] = new | {cc: s for cc, s in data[key].items() if (key, cc) in other and cc not in new}
        for cc in new: other.pop((key, cc), None)
    for key, code in n.FALLBACK.items():
        if code in held or key in held: continue
        got = n.since_1960({cc: {y: v for y, v in s.items() if y <= n.NOW} for cc, s in n.world_bank(code).items()})
        for cc in got.keys() & {cc for (k, cc), o in other.items() if k == key and o == "wb"}:
            data[key][cc] = got[cc]; fresh.setdefault(key, set()).add(cc)
    if "electricity" not in held and "poweruse" in fresh:
        got = n.since_1960(n.table(n.electricity(), "electricity_demand_per_capita"))
        for cc in got.keys() & {cc for (k, cc), o in other.items() if k == "poweruse" and o == "owid"}:
            data["poweruse"][cc] = {y: v for y, v in got[cc].items() if y <= n.NOW}; fresh["poweruse"].add(cc)
    if "density" in fresh and "pop" in fresh:
        # It follows from the people, so where these stay, the density stays too.
        same = {cc: s for cc, s in data["density"].items() if cc not in fresh["pop"]}
        data["density"] = {cc: s for cc, s in data["density"].items() if cc in fresh["density"]}
        n.own_density(data, other); data["density"] |= same; fresh["density"] = set(data["density"]) - same.keys()
    # clean() also repairs averages of the world, which it can do only where the whole statistic is new.
    n.clean(data, other)

    changes, places = [], n.ranks(data)
    for key, digits in ((k, 6 if k in EXACT else 5) for k in n.T):
        if key not in fresh and n.NOW == published_now: continue
        lines = {}
        for cc, s in sorted(data[key].items()):
            line = old[key].get(cc)
            if cc in fresh.get(key, ()): line = [min(s), [n.sig(s.get(y), 4) for y in range(min(s), max(s) + 1)]]
            lines[cc] = line
        marks = {cc: o for (k, cc), o in other.items() if k == key}
        write_json(OUT / f"world/{key}.json", {"v": lines, "src": {cc: marks[cc] for cc in [*src[key], *marks] if cc in marks}})
        for cc, p in profiles.items():
            was = p["now"].get(key); p["now"].pop(key, None); p["series"].pop(key, None)
            if cc in places[key]:
                v, y, rank, of = places[key][cc]
                p["now"][key] = [n.sig(v, digits), y, rank, of] + ([other[(key, cc)]] if (key, cc) in other else [])
                if len(data[key][cc]) > 1: p["series"][key] = lines[cc]
            if (was or [])[:2] != p["now"].get(key, [])[:2]: changes.append((key, cc, was, p["now"].get(key)))
    for p in profiles.values():
        for block in ("now", "series"): p[block] = {k: p[block][k] for k in n.T if k in p[block]}
    return changes


def energy(profiles):
    """Renews electricity, fuels and reserves. Returns the places whose figures changed."""
    import nation as n
    if missing := [k for k in ("electricity", "fuels", "oil reserves", "gas reserves") if k in held]:
        held["energy"] = "needs " + ", ".join(missing); return []
    new = json.loads(json.dumps(curly(n.energy())))
    # Places for each block, and for each fuel in it: ("reserves", "oil") -> 98
    count = lambda blocks: Counter(name for b in blocks for part, v in b.items() for name in [(part,), *((part, fuel) for fuel in (v if isinstance(v, dict) else ()))])
    after = count(new.values())
    for name, places in count(p.get("energy", {}) for p in profiles.values()).items():
        if after[name] < 0.9 * places - 1: held["energy"] = f"has {after[name]} of {places} places for “{', '.join(name)}”"; return []
    changed = []
    for cc, p in profiles.items():
        if p.get("energy", {}) == new[cc]: continue
        changed.append(cc)
        if new[cc]: p["energy"] = new[cc]
        else: p.pop("energy")
        farm = json.loads(json.dumps(p.get("farm") or {"crops": [], "animals": []}, ensure_ascii=False).replace("’", "'"))
        p["leads"] = json.loads(json.dumps(curly(n.highlights(farm, p.get("minerals", []), new[cc]))))
    return changed


# ---------------------------------------------------------------- World Heritage

def published_outlines(name, cc):
    """The regions, or the whole place, from the published map file. It replaces outlines(), whose files only the full rebuild has."""
    import geopandas as gpd
    import numpy as np
    import shapely
    geo = read(OUT / f"geo/{cc}.json"); (kx, ky), (x, y) = geo["transform"]["scale"], geo["transform"]["translate"]
    line = lambda i: LINES[i] if i >= 0 else LINES[~i][::-1]
    LINES = [np.cumsum(a, axis=0) * (kx, ky) + (x, y) for a in geo["arcs"]]
    ring = lambda arcs: np.concatenate([line(i) if k == 0 else line(i)[1:] for k, i in enumerate(arcs)])
    shapes, keys = [], []
    for g in geo["objects"]["regions"]["geometries"]:
        for part in [g["arcs"]] if g["type"] == "Polygon" else g["arcs"]:
            rings = [r for r in map(ring, part) if len(r) > 3]
            if rings: shapes.append(shapely.make_valid(shapely.Polygon(rings[0], rings[1:]))); keys.append(g["properties"].get("i", -1))
    if name == "countries": return gpd.GeoDataFrame({"cc": [cc]}, geometry=[shapely.union_all(shapes)])
    if not read(OUT / f"places/{cc}.json").get("regions"): shapes, keys = [], []  # the map file holds the whole place there
    return gpd.GeoDataFrame({"key": keys}, geometry=shapes)


def heritage():
    """Adds new sites, renews names, texts and the mark for danger, and takes out sites that left the list. Returns lines for the report."""
    import heritage as source
    if "World Heritage" in held: return []
    listed = {int(s["id_no"]): source.MORE.get(s["id_no"]) or s["iso_codes"] for s in read(RAW / "unesco/whc.json")}  # site -> its states
    files = {cc: read(OUT / f"places/{cc}.json") for cc in PLACES}
    known = {h[0] for f in files.values() for h in f.get("heritage", [])}
    if len(listed) < 0.97 * len(known): held["World Heritage"] = f"has {len(listed)} sites, the atlas {len(known)}"; return []
    source.outlines = published_outlines
    found, report = source.heritage(), []
    for cc, file in files.items():
        rows, fresh = {h[0]: h for h in file.get("heritage", [])}, {h["id"]: h for h in found.get(cc, [])}
        path = OUT / f"text/{cc}.json"; text = read(path) if path.exists() else {}; words = dict(text.get("heritage", {}))
        new = {}
        for id_, h in fresh.items():
            if id_ in rows:  # position and region stay: they come from the exact outlines
                was = rows[id_]; at = was[4:6] if len(was) > 5 and was[4] is not None else None; region = was[6] if len(was) > 6 else -1
                new[id_] = curly(source.row(h | {"at": at, "parts": was[8] if len(was) > 8 else 1}, region))
                if new[id_] != was: report.append(f"{place(cc)}: {plain(was[1])}" + (" (now in danger)" if len(new[id_]) > 7 and new[id_][7] and not (len(was) > 7 and was[7]) else " (no longer in danger)" if len(was) > 7 and was[7] and not (len(new[id_]) > 7 and new[id_][7]) else " (name or kind changed)"))
            elif id_ not in known or cc in listed[id_]:  # the simplified outlines alone would put known sites into neighbours too
                new[id_] = curly(source.row(h, -1 if h.get("region") is None else int(h["region"]))); report.append(f"{place(cc)}: {plain(h['name'])} (new)")
        for id_, was in rows.items():
            if id_ in listed: new.setdefault(id_, was)
            else: report.append(f"{place(cc)}: {plain(was[1])} (left the list)")
        words = {str(i): curly(fresh[i]["text"]) if i in fresh and fresh[i]["text"] else words.get(str(i)) for i in sorted(new, key=lambda i: (new[i][2], i))}
        words = {i: w for i, w in words.items() if w}
        if words != text.get("heritage", {}):
            text["heritage"] = words; text = {k: v for k, v in text.items() if v}
            write_json(path, text)
        rows_new = sorted(new.values(), key=lambda h: (h[2], h[0]))
        if rows_new != file.get("heritage", []):
            file["heritage"] = rows_new; write_json(OUT / f"places/{cc}.json", file)
    return report


# ---------------------------------------------------------------- report

def plain(text):
    """Text of a source without anything that GitHub would turn into a link, a mention or HTML."""
    return re.sub(r"[<>`|\[\]\\*_#]", " ", str(text)).replace("@", "(at)")[:120]


def place(cc):
    return plain(PLACES[cc]["name"])


def value(key, now):
    from indicators import T
    if not now: return "none"
    pre, suf, style, dec = T[key][3:7]; v = now[0]
    if style == "c":
        for size, word in ((1e12, " trillion"), (1e9, " billion"), (1e6, " million")):
            if abs(v) >= size: return f"{pre}{v / size:,.3g}{word}{suf} ({now[1]})"
        dec = 0
    return f"{pre}{v:,.{dec}f}{suf} ({now[1]})"


def jump(key, was, now):
    """How many times larger or smaller. Figures around zero, such as growth, count by their difference."""
    from indicators import T
    if not was or not now: return 0
    a, b = was[0], now[0]
    if T[key][8].startswith("-"): return abs(a - b) / 10
    return max(a / b, b / a) if a > 0 and b > 0 else math.inf if a != b else 1


def write_report(path, changes, fuels, sites):
    from indicators import T
    size = lambda cc: -(read(OUT / f"profile/{cc}.json")["now"].get("pop") or [0])[0]
    sizes = {cc: size(cc) for cc in {c[1] for c in changes}}
    keys = [k for k in T if any(c[0] == k for c in changes)]
    odd = sorted((c for c in changes if jump(c[0], c[2], c[3]) >= 2), key=lambda c: (-jump(c[0], c[2], c[3]), sizes[c[1]]))
    lost = [c for c in changes if c[2] and (not c[3] or c[3][1] < c[2][1])]
    out = [f"New figures from the World Bank, Our World in Data, the US Energy Information Administration, UNHCR and UNESCO, loaded on {date.today().day} {date.today():%B %Y}. Merging this publishes them.", "",
           f"- **Statistics:** {len(keys)} of {len(T)} changed, {len(changes)} figures in {len(sizes)} countries and territories.",
           f"- **Energy tables:** changed for {len(fuels)} countries and territories.", f"- **World Heritage:** {len(sites)} changes.", f"- **Unusually large changes:** {len(odd)}. Look at these before you merge.", f"- **Kept as published because the source failed:** {len(held)}."]
    if date.today().month in (5, 11):
        out += ["", "**Reminder:** the IMF published a new World Economic Outlook last month. Its terms forbid automated bulk downloads, so its nine statistics are not part of this."]
    def section(title, lines, most):
        if lines: out.extend(["", f"### {title}", "", *lines[:most]] + ([f"- and {len(lines) - most} more"] if len(lines) > most else []))
    line = lambda c: f"- {place(c[1])}, {T[c[0]][2]}: {value(c[0], c[2])} → {value(c[0], c[3])}"
    section("Unusually large changes", [line(c) for c in odd], 60)
    section("Figures that the source took back", [line(c) for c in lost], 40)
    section("Kept as published", [f"- {plain(T[k][2] if k in T else k)}: {plain(v)}" for k, v in held.items()], 40)
    section("World Heritage", [f"- {s}" for s in sites], 60)
    if keys:
        out += ["", "### Statistics", "", "| Statistic | Places | Example |", "| --- | --- | --- |"]
        for k in keys:
            mine = sorted((c for c in changes if c[0] == k), key=lambda c: sizes[c[1]])
            out.append(f"| {T[k][2]} | {len(mine)} | {line(mine[0])[2:].replace(', ' + T[k][2], '')} |")
    path.write_text("\n".join(out) + "\n")


def main():
    load()
    profiles = {cc: read(OUT / f"profile/{cc}.json") for cc in PLACES}
    table = read(REPO / "src/data/indicators.json")
    changes = statistics(profiles, table["forecastAfter"]); fuels = energy(profiles)
    if len(held) > MOST_HELD:
        raise SystemExit(f"{len(held)} sources or statistics failed, so nothing is certain: {held}")
    order = ("cc", "facts", "texts", "now", "series", "people", "living", "climate", "farm", "minerals", "energy", "trade", "leads")
    for cc, p in profiles.items():
        write_json(OUT / f"profile/{cc}.json", {k: p[k] for k in order if k in p})
    sites = heritage()
    import nation
    table["forecastAfter"] = nation.NOW
    if sites: table["heritage"] = f"{date.today():%B %Y}"
    write_json(REPO / "src/data/indicators.json", table)
    write_report(CACHE / "report.md", changes, fuels, sites)
    print(f"{len(changes)} figures, {len(fuels)} energy tables, {len(sites)} World Heritage changes; held: {held}")


if __name__ == "__main__":
    main()
