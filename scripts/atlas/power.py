"""Step 6. Power stations: the largest of each country for the map, and the capacity by fuel of each region.

OpenStreetMap is the main list: it is current, and closed stations are taken out of it. The United States publish their
own monthly list. Where OpenStreetMap has no capacity for a station, or covers a country badly, Wikidata (300 MW and
more) and the Global Power Plant Database (2021) fill the gap, as long as the total stays within the national capacity
that the U.S. Energy Information Administration gives for each country.
"""
import collections
import datetime
import io
import json
import re
import zipfile

import numpy as np
import pandas as pd
from shapely import Point, Polygon

from common import PLACES, RAW, WORK, fold, iso3
from links import distance
from sites import Ground
from stations import BURNED, LATIN, alike, cut, database, latin, merged, openstreetmap, united_states
from wiki import entities, intros

TODAY = datetime.date.today().isoformat()
# Words in the class of a Wikidata entry -> fuel. The first that fits counts.
FUELS = [("geothermal", "Geothermal"), ("nuclear", "Nuclear"), ("reactor", "Nuclear"), ("coal", "Coal"), ("lignite", "Coal"), ("wind", "Wind"), ("photovoltaic", "Solar"), ("solar", "Solar"), ("biomass", "Biomass"), ("hydro", "Hydro"), ("dam", "Hydro"), ("pumped", "Hydro"), ("tidal", "Hydro"), ("gas", "Gas"), ("combined cycle", "Gas"), ("oil", "Oil")]
NOT_BUILT = re.compile(r"propos|unfinished|abandoned|under construction|battery|\bproject\b|plant complex|\bgroup\b", re.I)
WORKS = {"Q55654238", "Q125517441"}
UNBUILT = re.compile(r"\b(?:proposed|planned|consented|plan to|under construction|being built|being constructed|cancell?ed|abandoned|shelved|suspended|never (?:built|completed)|will (?:be|have|consist)|was to (?:be|have)|would (?:be|have))\b", re.I)
RUNS = re.compile(r"\b(?:operational|commissioned|completed in|opened in|began operat|entered service|in operation)\b", re.I)
WAS = re.compile(r"(?:(?!\b(?:is|are)\b)[^.])*?\b(?:was|were)\b")  # the first verb of the article is in the past
# Dams on a border with one power house for both countries: each country has its own part.
SHARED = [("Itaipu", -54.589, -25.408, {"BR": 7000, "PY": 7000}), ("Yacyretá", -56.725, -27.482, {"AR": 1550, "PY": 1550}), ("Salto Grande", -57.938, -31.274, {"AR": 945, "UY": 945}), ("Sup'ung", 124.963, 40.463, {"CN": 382, "KP": 382}), ("Iron Gate I", 22.528, 44.671, {"RO": 1166, "RS": 1206}), ("Iron Gate II", 22.566, 44.307, {"RO": 270, "RS": 270})]
# The nearest coast is not that of the country that owns these waters.
WATERS = {"DE": Polygon([(8.6, 53.9), (6.65, 53.65), (6.1, 54.0), (5.4, 54.25), (4.0, 55.0), (5.5, 55.6), (7.3, 55.25), (8.4, 55.06)]), "NL": Polygon([(3.4, 51.6), (3.1, 51.55), (2.6, 51.85), (2.9, 52.2), (3.6, 51.8)])}
# Ulla-Førre and Gansu are groups of stations that are listed themselves, Fang has 300 kW, Aflandshage is not built.
WRONG = {"Q6514651", "Q32243", "Q130599993", "Q112618822"}

def wikidata():
    """Stations of 300 MW and more in Wikidata: those that are described as working, and those that are closed."""
    d = json.loads((RAW / "wiki/power.json").read_text()); size, out = {}, {}
    for c in d["capacity"]:
        size.setdefault(c["p"], []).append((c["rank"].endswith("PreferredRank"), float(c["w"]) / 1e6))
    for f in d["facts"]:
        s = out.setdefault(f["p"], {"q": f["p"], "n": f.get("label") or "", "cc": set(), "kinds": set(), "state": set(), "closed": False, "open": False, "at": tuple(map(float, f["at"][6:-1].split()))})
        s["cc"].add(f["cc"]); s["kinds"].add((f.get("kindLabel") or "").lower())
        if f.get("state"): s["state"].add(f["state"])
        s["closed"] |= (f.get("closed") or "9")[:10] <= TODAY or f.get("state") == "Q11639308"; s["open"] |= bool(f.get("open")) and f["open"][:10] <= TODAY
    found, closed = [], []
    for s in out.values():
        sizes, kinds = size[s["q"]], " ".join(sorted(s["kinds"]))
        s["mw"] = max([mw for best, mw in sizes if best] or [mw for _, mw in sizes])
        s["fuel"] = next((fuel for word, fuel in FUELS if word in kinds), None) or next((fuel for word, fuel in FUELS if word in s["n"].lower()), "Other")
        if s["closed"]: closed.append({**s, "n": cut(s["n"])})
        if s["q"] not in WRONG and LATIN.match(s["n"]) and not s["closed"] and not NOT_BUILT.search(kinds) and not s["state"] - WORKS: found.append(s)
    known = entities([s["q"] for s in found]); text = intros([known[s["q"]][2] for s in found if known[s["q"]][2]])
    for s in found:
        what = known[s["q"]][1] or ""; words = " ".join(re.split(r"(?<=[a-z\d)]\.)\s+", text.get(known[s["q"]][2]) or "")[:2])
        s["n"] = cut(s["n"]); s["sure"] = bool(s["open"] or s["state"] or what or words)
        if UNBUILT.search(what) or WAS.match(words) or UNBUILT.search(words) and not RUNS.search(words): s["sure"] = False
    return [s for s in found if s["sure"]], closed


def national():
    """Installed capacity in MW by country and fuel group, latest year (EIA)."""
    iso, out = {v: k for k, v in iso3().items()}, {}
    groups = {"27": "Nuclear", "28": "Burned", "33": "Hydro", "82": "Hydro", "37": "Wind", "116": "Solar", "38": "Burned", "35": "Geothermal"}
    with zipfile.ZipFile(RAW / "eia/INTL.zip").open("INTL.txt") as f:
        for line in io.TextIOWrapper(f, "utf8"):
            m = re.match(r'\{"series_id":"INTL\.(\d+)-7-([A-Z]{3})-MK\.A"', line)
            if m and m[1] in groups:
                latest = next((v for y, v in json.loads(line)["data"] if isinstance(v, (int, float))), 0)
                key = (iso.get(m[2]), groups[m[1]]); out[key] = out.get(key, 0) + latest * 1000
    return out


def group(fuel):
    return "Burned" if fuel in BURNED else fuel


def same(a, b):
    """Do two rows of different lists describe one station?"""
    if a["fuel"] and b["fuel"] and group(a["fuel"]) != group(b["fuel"]): return False
    if a.get("q") and a.get("q") == b.get("q"): return True
    km = distance(a["at"], b["at"]); close = 6 if a["fuel"] in ("Wind", "Solar") else 3
    if km < close: return True
    if km > 250: return False
    ratio = a["mw"] / b["mw"] if a["mw"] and b["mw"] else 0; score = alike(a["n"], b["n"])
    return km < 60 and score >= 82 or km < 40 and abs(ratio - 1) < 0.06 or score >= 95 and 0.7 < ratio < 1.4


class Near:
    """Finds the rows around a point."""

    def __init__(self, rows):
        self.rows = list(rows); self.points = np.array([self.xyz(r["at"]) for r in rows]).reshape(-1, 3)

    @staticmethod
    def xyz(at):
        lng, lat = np.radians(at); return 6371 * np.cos(lat) * np.cos(lng), 6371 * np.cos(lat) * np.sin(lng), 6371 * np.sin(lat)

    def add(self, row):
        self.rows.append(row); self.points = np.vstack([self.points, self.xyz(row["at"])])

    def around(self, at, km):
        return [self.rows[i] for i in np.flatnonzero(((self.points - self.xyz(at)) ** 2).sum(1) < km * km)]


def complete(rows, others, limit, coal, log):
    """The stations of one country: `rows` from OpenStreetMap, completed with the rows of the other lists."""
    have, empty = [r for r in rows if r["mw"]], [r for r in rows if not r["mw"]]
    if not limit.get("Nuclear"): have, others = ([r for r in x if r["fuel"] != "Nuclear"] for x in (have, others))  # not finished, or closed for good
    left, known, blanks, exact = [], Near(have), Near(empty), {(fold(r["n"]), round(r["mw"])) for r in have if r["n"]}
    for s in sorted(others, key=lambda s: -s["mw"]):
        twin = next((r for r in known.around(s["at"], 250) if same(r, s)), None)
        if twin or (fold(s["n"]), round(s["mw"])) in exact:  # the old lists have some stations at a wrong place
            if twin: twin["n"] = twin["n"] or s["n"]
            continue
        blank = []
        for r in blanks.around(s["at"], 25):
            if r["mw"] or r["fuel"] == "Nuclear" or {r["fuel"], s["fuel"]} - {"Gas", "Oil"} and s["fuel"] not in (r["fuel"], "Other"): continue
            km, score = distance(r["at"], s["at"]), alike(r["n"], s["n"])
            # A closed coal station can have a small new one on its ground, so there the name must fit too.
            if same(r, s) and (km < 25 and score >= 85 or km < 3 and (group(s["fuel"]) != "Burned" or km < 1 and not r["n"])): blank.append((km, r))
        if blank:  # OpenStreetMap shows the station, but nobody entered its capacity
            r = min(blank, key=lambda b: b[0])[1]
            r.update(mw=s["mw"], n=r["n"] or s["n"]); have.append(r); known.add(r); log["capacity"].append((s["mw"], f"{r['n']} = {s['n']} {r['fuel']} {s['mw']:.0f} MW")); continue
        left.append(s)
    total, burns = collections.Counter(), sum(r["mw"] for r in have if r["fuel"] == "Coal")
    for r in have: total[group(r["fuel"])] += r["mw"]
    incomplete, added = total["Burned"] < 0.6 * limit.get("Burned", 0), []
    for s in left:
        kind, most = group(s["fuel"]), limit.get(group(s["fuel"]), 0)
        if any(same(a, s) for a in added): continue
        # Stations that burn fuel are closed one after the other. An old list may add them only where OpenStreetMap is
        # clearly incomplete, or when they are new, and coal only where enough of it is still burned.
        fits = total[kind] + s["mw"] <= (1.05 if kind != "Burned" else 1) * most and kind != "Nuclear"
        if kind == "Burned": fits = fits and (incomplete or s.get("new")) and (s["fuel"] != "Coal" or coal > 0.25 * 8760 * (burns + s["mw"]))
        log["added" if fits else "left out"].append((s["mw"], f"{s['n']} {s['fuel']} {s['mw']:.0f} MW{' (Wikidata)' if s.get('q') else ''}"))
        if fits:
            have.append(s); added.append(s); total[kind] += s["mw"]; burns += s["mw"] if s["fuel"] == "Coal" else 0
    return have


def coal_power():
    """Electricity from coal in MWh, latest year, by country (Our World in Data)."""
    o = pd.read_csv(RAW / "owid/energy.csv", usecols=["iso_code", "year", "coal_electricity"]).dropna(); iso = {v: k for k, v in iso3().items()}
    return {iso[c]: v * 1e6 for c, v in o.sort_values("year").groupby("iso_code")["coal_electricity"].last().items() if c in iso}


def main():
    ground, total, coal = Ground(), national(), coal_power(); towns = json.loads((WORK / "towns.json").read_text())["towns"]
    old, log = database(), collections.defaultdict(lambda: collections.defaultdict(list))
    others = collections.defaultdict(list); known, closed = wikidata()
    for cc, rows in [*old.items(), ("", known)]:
        for r, home in zip(rows, ground.homes([r["at"] for r in rows])):
            r["cc"] = {cc} if cc else r["cc"]
            if cc and r["n"] in ("Gansu", "Yunfeng", "Unbong", "Maranhão IV", "Maranhão V") or any(cc in c["cc"] and group(c["fuel"]) in (group(r["fuel"]), "Other") and (km := distance(c["at"], r["at"])) < 40 and (alike(c["n"], r["n"]) >= 82 or km < 3 and abs(c["mw"] / r["mw"] - 1) < 0.25) for c in closed): continue
            if home in r["cc"] or home and not ground.on_land(r["at"]) and len(r["cc"]) == 1: others[next(iter(r["cc"])) if home not in r["cc"] else home].append(r)
    rows = [r for r in openstreetmap() if r["fuel"]]
    print("OpenStreetMap", len(rows), "stations,", sum(bool(r["mw"]) for r in rows), "with a capacity", flush=True)
    rows = [r for r in rows if not any(distance(r["at"], (x, y)) < 12 and r["fuel"] == "Hydro" and (r["mw"] or 0) > 300 for _, x, y, _ in SHARED)]
    rows += [{"n": n, "q": None, "fuel": "Hydro", "mw": mw, "at": (x, y), "cc": cc} for n, x, y, parts in SHARED for cc, mw in parts.items()]
    mine, owner = collections.defaultdict(list), {s["q"]: next(iter(s["cc"])) for s in known if len(s["cc"]) == 1}
    for r, home in zip(rows, ground.homes([r["at"] for r in rows])):
        if home and "cc" not in r and not ground.on_land(r["at"]): home = owner.get(r["q"]) or next((cc for cc, sea in WATERS.items() if sea.contains(Point(r["at"]))), home)
        if home := r.get("cc") or home: mine[home].append(r)
    official = united_states(); out, cover = {}, []
    for cc in sorted((set(mine) | set(others)) & set(PLACES)):
        limit = {g: mw for (c, g), mw in total.items() if c == cc}
        if cc in official: have = official[cc]
        else:
            blank = [r for r in mine[cc] if not r["mw"]]
            have = complete(merged(mine[cc]) + blank, others[cc], limit, coal.get(cc, 0), log[cc])
        have = sorted((r for r in have if r["mw"] >= 1), key=lambda r: -r["mw"])
        listed, mix, sums, shown, count = [], {}, collections.Counter(), collections.Counter(), collections.Counter()
        for r in have:
            spot = ground.locate(cc, *r["at"], 0.4) or "sea"; fuel = r["fuel"]
            sums[group(fuel)] += r["mw"]; count[fuel] += 1
            if spot != "sea":
                part = mix.setdefault(spot, {}); part[fuel] = part.get(fuel, 0) + r["mw"]
            if len(listed) < 220 or count[fuel] <= 25:
                shown[group(fuel)] += r["mw"]
                name = r["n"] or cut(latin(r["local"], cc) or "") if r.get("local") else r["n"]
                if not name:
                    town = min(towns.get(cc, []), key=lambda t: distance((t["lng"], t["lat"]), r["at"]) - (5 if t["pop"] > 50000 else 0), default=None)
                    name = f"Near {town['name']}" if town else "No name"; log[cc]["no name"].append((r["mw"], f"{name} {fuel} {r['mw']:.0f} MW {r.get('local') or ''}"))
                listed.append([name, fuel, round(r["mw"], 1 if r["mw"] < 10 else None), round(r["at"][0], 3), round(r["at"][1], 3), None if spot == "sea" else spot])
        # The share of the national capacity, by kind of station: in the list, and in the sums by region, which also count the stations that the list leaves out
        part, known = ({g: round(100 * held[g] / mw) for g, mw in limit.items() if mw >= 50} for held in (shown, sums))
        cover.append(f"{cc} " + ", ".join(f"{g} {sums[g] / 1000:.1f}/{limit.get(g, 0) / 1000:.1f}" for g in ("Burned", "Hydro", "Nuclear", "Wind", "Solar", "Geothermal") if limit.get(g, 0) >= 50 or sums[g] >= 50))
        if listed: out[cc] = {"plants": listed, "cover": part, "known": known if len(listed) < len(have) else None, "mix": {k: {f: round(v) for f, v in sorted(m.items(), key=lambda x: -x[1]) if v >= 1} for k, m in mix.items()}}
    (WORK / "power.json").write_text(json.dumps(out, ensure_ascii=False))
    for kind in ("capacity", "added", "left out", "no name"):
        lines = sorted(((mw, cc, line) for cc, l in log.items() for mw, line in l[kind]), reverse=True)
        print(f"\n{kind} {len(lines)} |", "; ".join(f"{cc} {line}" for _, cc, line in lines[:900]))
    print("\nGW in the list / GW of the country:", "; ".join(cover))
    print("countries", len(out), "stations", sum(len(v["plants"]) for v in out.values()))


if __name__ == "__main__":
    main()
