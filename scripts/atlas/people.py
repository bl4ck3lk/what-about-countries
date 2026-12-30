"""Official population figures of the regions, where a place has recent ones for most of its regions.

The WorldPop grid gives every region a figure for the same year, but it can miss a state by a quarter (Arizona +24%).
The figure of a census or a statistics office, as Wikidata lists it, replaces the estimate when the place passes these tests:
the regions with a figure hold at least 85% of the people (the others keep the estimate); all figures together agree with
the national figure of the same year; and the country has grown or shrunk by less than 10% since then.

Source: Wikidata (CC0). Run it after cities.py, grids.py and nation.py. It writes people.json: {region: [people, year]}.
It prints the regions that are far from the estimate. Check them after an update: a large gap can mean that the figure
belongs to older borders.
"""
import json

import pandas as pd

import wiki
from common import OUT, WORK

FIRST, LAST = 2016, 2026
# Figures of these years belong to larger, older regions, or (Morocco) to a region that continues outside the map of the country.
OLD_BORDERS = {"ID-PA": [2024], "ID-PB": [2024], "KZ-19": [2021], "KZ-35": [2021], "KZ-63": [2021], "MA-11": [2024], "PH-09": [2020, 2024], "PH-14": [2020, 2024], "VN-HP": [2022, 2024]}
# Azerbaijan counts the people who fled from these districts as if they still lived there.
DISPLACED = {f"AZ-{k}" for k in "AGD AGM CAB FUZ KAL LAC QBI SUS XA XCI XVD ZAN".split()}
# These figures count registrations. They leave out millions of people who live in and around Bangkok but are registered elsewhere.
REGISTERED = {"TH"}
# The figure of the region includes its autonomous districts, which are regions of their own on the map.
CONTAINS = {"RU-ARK": ["RU-NEN"], "RU-TYU": ["RU-KHM", "RU-YAN"]}


def national(series):
    first, values = series
    def at(year):
        i = min(max(year - first, 0), len(values) - 1)
        while i > 0 and values[i] is None: i -= 1
        return values[i]
    return at


def choose(rows, grid, nation):
    """One figure for each region, from the newest three years in which most regions have one. When a test fails: nothing, and the reason."""
    everyone = sum(grid.values())
    steady = {y for y in range(FIRST, LAST + 1) if 0.9 <= nation(LAST) / nation(y) <= 1.1}
    rows = {k: [s for s in r if s[1] in steady] for k, r in rows.items()}
    held = lambda *years: sum(grid[k] for k, r in rows.items() if any(s[1] in years for s in r)) / everyone if everyone else 0
    last = next((y for y in range(LAST, FIRST + 1, -1) if held(y - 2, y - 1, y) >= 0.85), None)
    if not last:
        return None, "no recent figures for most of the people" if any(rows.values()) else "no recent figures"
    year = next((y for y in (last, last - 1, last - 2) if held(y) >= 0.85), max((last, last - 1, last - 2), key=held))
    picked = {k: min(r, key=lambda s: (abs(s[1] - year), -s[1], not s[2])) for k, r in rows.items() if r}
    known = sum(grid[k] for k in picked) / everyone
    total = sum(p / nation(y) for p, y, _ in picked.values()) / known
    if not 0.86 <= total <= 1.12:
        return None, f"in {year} together {total:.0%} of the national figure"
    return {k: (p, y) for k, (p, y, _) in picked.items()}, f"{year}, together {total:.1%} of the national figure"


def main():
    units = pd.read_parquet(WORK / "units.parquet", columns=["key", "cc", "name"])
    stats = json.loads((WORK / "stats.json").read_text()); regions = json.loads((WORK / "towns.json").read_text())["regions"]
    nations = json.loads((OUT / "world/pop.json").read_text())["v"]
    entry = {k: regions[k]["qid"] for k in units.key if regions.get(k, {}).get("qid")}
    listed = wiki.people(entry.values())
    figures = {k: [[p, int(when[:4]), best] for p, when, best in listed[q] if k not in DISPLACED and int(when[:4]) not in OLD_BORDERS.get(k, [])] for k, q in entry.items()}
    for k, inside in CONTAINS.items():
        parts = [{y: p for p, y, _ in figures[i]} for i in inside]
        figures[k] = [[p - sum(x[y] for x in parts), y, best] for p, y, best in figures[k] if all(y in x for x in parts)]
    out, odd = {}, []
    for cc, part in units.groupby("cc"):
        grid = {k: stats[k]["pop"] or 0 for k in part.key}; rows = {k: figures.get(k, []) for k in part.key}
        if cc not in nations or not any(rows.values()):
            print(f"{cc} estimate: no figures"); continue
        if cc in REGISTERED:
            print(f"{cc} estimate: the figures count registrations"); continue
        got, why = choose(rows, grid, national(nations[cc]))
        if not got:
            print(f"{cc} estimate: {why}"); continue
        years = sorted({y for _, y in got.values()}); without = [n for k, n in zip(part.key, part.name) if k not in got]
        print(f"{cc} official: {why}" + (f"; years {years}" if len(years) > 1 else "") + (f"; without: {', '.join(without)}" if without else ""))
        out |= got
        ours, theirs = sum(p for p, _ in got.values()), sum(grid[k] for k in got)
        for k, (p, y) in got.items():
            ratio = p / ours / (grid[k] / theirs) if grid[k] else 1
            if not 0.75 <= ratio <= 1.33: odd.append((max(ratio, 1 / ratio), k, part.name[part.key == k].iloc[0], p, y, grid[k]))
    print("\nFar from the estimate (official, year, estimate):")
    for r, k, name, p, y, g in sorted(odd, key=lambda x: -min(x[3], x[5]) * (x[0] - 1)): print(f"  {k} {name}: {p:,} ({y}) {g:,}  x{r:.2f}")
    (WORK / "people.json").write_text(json.dumps(out))
    print(len(out), "of", len(units), "regions in", len({k[:2] for k in out}), "places have an official figure")


if __name__ == "__main__":
    main()
