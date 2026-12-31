"""Official population figures of the regions, where a place has recent ones for most of its regions.

The WorldPop grid gives every region a figure for the same year, but it can miss a state by a quarter (Arizona +24%).
The figure of a census or a statistics office, as Wikidata or the info box of the region's article in Wikipedia lists it, replaces
the estimate when the place passes these tests:
the regions with a figure hold at least 85% of the people (the others keep the estimate); all figures together agree with
the national figure of the same year; and the country has grown or shrunk by less than 10% since then.

Where that fails, a census table or a table of a statistics office counts, entered by hand in counted.py.

Sources: Wikidata (CC0), Wikipedia (CC BY-SA 4.0) and the offices named in counted.py. Run it after cities.py, grids.py and nation.py. It writes
people.json: {region: [people, year]} and people_from.json: {place: source}.
It prints the regions that are far from the estimate. Check them after an update: a large gap can mean that the figure
belongs to older borders.
"""
import json

import pandas as pd

import wiki
from common import OUT, WORK
from counted import ADDED, COUNTED
from town_people import boxed

FIRST, LAST = 2016, 2026
# Figures of these years belong to larger, older regions, or (Morocco) to a region that continues outside the map of the country.
OLD_BORDERS = {"ID-PA": [2024], "ID-PB": [2024], "KZ-19": [2021], "KZ-35": [2021], "KZ-63": [2021], "MA-11": [2024], "PH-09": [2020, 2024], "PH-14": [2020, 2024], "VN-HP": [2022, 2024]}
# Azerbaijan counts the people who fled from these districts as if they still lived there. Israel counts East Jerusalem, which the map shows in the West Bank.
DISPLACED = {*(f"AZ-{k}" for k in "AGD AGM CAB FUZ KAL LAC QBI SUS XA XCI XVD ZAN".split()), "IL-JM"}
# These figures count registrations. They leave out millions of people who live in and around Bangkok but are registered elsewhere.
REGISTERED = {"TH"}
# The figure of the region includes its autonomous districts, which are regions of their own on the map.
CONTAINS = {"RU-ARK": ["RU-NEN"], "RU-TYU": ["RU-KHM", "RU-YAN"]}
# The census of 2023 counted 76,000 people. The projection of the United Nations, which is the national figure here, still says 114,000.
CENSUS_COUNTS = {"FM"}
# Inhabited islands that the grid does not know: no figure.
UNKNOWN = {"MU-AG", "WS-apolima", "SC-26", "SC-27"}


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
    # Where Wikidata has too few figures, or most are older than 2021, those in the info boxes of the articles about the regions join them.
    grids = {cc: {k: stats[k]["pop"] or 0 for k in part.key} for cc, part in units.groupby("cc")}
    def enough(cc):
        got = choose({k: figures.get(k, []) for k in grids[cc]}, grids[cc], national(nations[cc]))[0]
        return got and sorted(y for _, y in got.values())[len(got) // 2] >= 2021
    weak = [cc for cc in grids if cc in nations and cc not in {*COUNTED, *CENSUS_COUNTS, *REGISTERED} and not enough(cc)]
    title = {k: regions[k]["wiki"] for cc in weak for k in grids[cc] if regions.get(k, {}).get("wiki") and k not in DISPLACED}; boxes = wiki.city_boxes(title.values())
    from_box = {}
    for k, t in title.items():
        box = boxed(boxes.get(t, {})); mine = figures.get(k, [])
        if box and box[1] not in OLD_BORDERS.get(k, []):
            if not any(s[:2] == [*box] for s in mine): from_box[k] = [*box]
            figures[k] = sorted(mine + [[*box, False]], key=lambda s: s[1])
    out, odd, source = {k: (None, None) for k in UNKNOWN}, [], {}
    for cc, part in units.groupby("cc"):
        grid = grids[cc]; rows = {k: figures.get(k, []) for k in part.key}
        # Where the grid misses many people of a place, its figures for the regions are wrong, too: the official ones count, or none.
        lost = cc in nations and sum(grid.values()) < 0.7 * national(nations[cc])(2025)
        if lost and cc not in COUNTED:
            print(f"{cc} no estimates: the grid holds {sum(grid.values()):,.0f} people"); out |= {k: (None, None) for k in part.key}
            grid = {k: r[-1][0] if r else 0 for k, r in rows.items()}
        if cc in COUNTED:
            year, source[cc], table = COUNTED[cc]; mark = {part.name.iloc[i]: k for i, k in enumerate(part.key)} | {k: k for k in part.key}
            got, why = {mark[n]: (int(p), year) for n, p in (r.rsplit(" ", 1) for r in table.split(", "))}, f"{year}, from the census table"
        elif cc in CENSUS_COUNTS:
            got, why = {k: (p, y) for k, r in rows.items() for p, y, _ in r[-1:]}, "the newest census"
        elif cc not in nations or not any(rows.values()):
            print(f"{cc} estimate: no figures"); continue
        elif cc in REGISTERED:
            print(f"{cc} estimate: the figures count registrations"); continue
        else:
            got, why = choose(rows, grid, national(nations[cc]))
        if not got:
            print(f"{cc} estimate: {why}"); continue
        if cc not in COUNTED:
            boxes_count = sum([*s] == from_box.get(k) for k, s in got.items())
            names = ["Wikidata"] * (boxes_count < len(got)) + ["Wikipedia"] * (boxes_count > 0)
            for k, (people, year, extra) in ADDED.items():
                if k in rows:
                    got[k] = (people, year); names += [extra] * (extra.split(",")[0] not in names)
            source[cc] = " and ".join(names)
        years = sorted({y for _, y in got.values()}); without = [n for k, n in zip(part.key, part.name) if k not in got]
        print(f"{cc} official: {why}" + (f"; years {years}" if len(years) > 1 else "") + (f"; without: {', '.join(without)}" if without else ""))
        out |= got
        ours, theirs = sum(p for p, _ in got.values()), sum(grid[k] for k in got)
        for k, (p, y) in got.items():
            ratio = p / ours / (grid[k] / theirs) if grid[k] else 1
            if not 0.75 <= ratio <= 1.33: odd.append((max(ratio, 1 / ratio), k, part.name[part.key == k].iloc[0], p, y, grid[k]))
    print("\nFar from the estimate (official, year, estimate):")
    for r, k, name, p, y, g in sorted(odd, key=lambda x: -min(x[3], x[5]) * (x[0] - 1)): print(f"  {k} {name}: {p:,} ({y}) {g:,}  x{r:.2f}")
    (WORK / "people.json").write_text(json.dumps(out)); (WORK / "people_from.json").write_text(json.dumps(source, ensure_ascii=False))
    known = [k for k, (p, _) in out.items() if p is not None]
    print(len(known), "of", len(units), "regions in", len({k[:2] for k in known}), "places have an official figure")


if __name__ == "__main__":
    main()
