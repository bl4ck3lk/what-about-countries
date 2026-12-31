"""The people of each town, with the year of the figure where a source states one.

GeoNames has a figure for most towns, but no year, and many figures are old: with them Jeddah is larger than Riyadh.
Three sources have dated figures. The United Nations collect censuses and official estimates for cities of 100,000 people
and for capitals; Wikidata lists dated figures for many towns; the info boxes of Wikipedia have the newest census of most
large cities. A dated figure replaces the one from GeoNames when it
fits the people whom the population grid counts in the dense area around the town, or when both sources support it.

cities.py calls settle() at its end.
"""
import collections
import json
import math
import re

from agencies import un_place
from common import PLACES, RAW, fold
from links import distance
from wiki import FACTBOOK, city_boxes, people, sizes

NEW, OLD = 2010, 2000
LARGE = 300000  # cities from this size get the figure of their info box, too
NO_LAND = {"HK", "MO", "SG", "VN"}  # city states; Viet Nam joined provinces in 2025, and its entries mix older figures with the new areas
PREFIX = re.compile(r"^(?:Greater|Urban|City of|Ville de|Municipio de|Gorod|M\.\s?[BPD]\.|D\.\s?B\.) +", re.I)
SUFFIX = re.compile(r" +(?:City Corporation|Municipal Corporation|Metropolitan Corporation|Municipal Council|Municipality|Metropolitan Area|Pourasabha|City|Town|Merkez|shi|si)$", re.I)
# The table has the kinds "City proper" and "Urban agglomeration", and each country fills them in its own way.
SAME = {"IN", "KE"}           # both kinds are the city itself, from different censuses
PROVINCES = {"TH", "TR"}      # the "agglomeration" is the whole province
COUNCILS = {"AU", "CY"}       # the "city proper" is only the council in the centre, or is not listed: these are urban areas
CAPITAL_ONLY = {"JO", "RW"}   # both kinds are districts or governorates, except for the capital
WHOLE = {("TH", "BANGKOK")}   # here the province is the city
# Wikidata counts the whole prefecture, county or district here, with its villages.
DISTRICTS = {"CN", "EG", "TR"}
# Info boxes that count the whole district too, or the smaller wards that replaced the cities of Vietnam in 2025
NO_BOX = DISTRICTS | {"VN"}
# Towns whose figures in Wikidata contradict the census: Accra, Mexicali
NO_ENTRY = {"Q3761", "Q199440"}
# The last census of India was in 2011. Later figures are private estimates, and many count the district.
# The last one of Venezuela was in 2011. Its projections up to 2015 count; later ones leave out the millions who emigrated.
LAST_CENSUS = {"IN": 2011, "VE": 2015}
# Rows of the table that are a whole province or district, or one half of a twin city (Sekondi), or that contradict the census: Chișinău had 532,513 people in 2014.
WRONG = {("EC", "Santa Elena"), ("ZM", "Chipata"), ("MD", "CHISINAU (KISHINEV)"), ("MD", "Balti (Beltsy)"), ("GH", "Sekondi")}
# The table has only forecasts from an old census, and Wikidata has the census of this year.
FORECASTS = {"SV": 2024}
# Names in the table that no name of the town matches: {place: {name in the table: name in the atlas}}
ALSO = {
    "NL": {"s-Gravenhage": "The Hague"}, "GR": {"ATHINAI": "Athens"}, "GT": {"CUIDAD DE GUATEMALA": "Guatemala City"}, "BD": {"Cumilla City Corporation": "Comilla"},
    "SA": {"Jiddah": "Jeddah", "Makkah": "Mecca", "Al-Madinah": "Medina", "Al-Seeh": "Al-Kharj", "Unayzah": "Unaizah", "Sekaka": "Sakaka"},
    "OM": {"As Seeb": "Seeb", "Mutrah": "Muttrah"}, "MY": {"M.B. Pulau Pinang": "George Town", "M.B. Melaka Bersejarah": "Malacca City"},
    "UA": {"Vinnitsa": "Vinnytsia", "Khmelnitsky (Hmilnyk)": "Khmelnytskyi", "Krementchug": "Kremenchuk"},
    "IR": {"Khoramabad": "Khorramabad", "Khomeini shahr": "Khomeyni Shahr", "Maraqeh": "Maragheh", "Bukand": "Bukan", "Marvadsht": "Marvdasht"},
    "DO": {"Santo Domingo East": "Santo Domingo Este", "Santo Domingo North": "Santo Domingo Norte", "Santo Domingo West": "Santo Domingo Oeste"},
    "IN": {"Delhi Municipal Corporation (DMC)": "Delhi", "Bruhat Bengaluru Mahanagara Palike (BBMP)": "Bengaluru", "Greater Mumbai": "Mumbai"},
}
# Cities for which both sources have only a figure of another area: people, year, km² of the municipality that the figure covers, urban area with suburbs.
# From the articles in the English Wikipedia (Goma: the French one), which quote a census, a statistics office or the town hall; read in December 2026. Lesnoy, Bender and the last line of capitals also stand in Wikidata or in the UN table.
HERE = {
    "Q34647": (4803262, 2022, 1645, False), "Q5465": (4772846, 2022, 2445, False), "Q5468": (4239901, 2022, 2291, False), "Q3926": (4040315, 2022, 6298, False),  # Johannesburg, Cape Town, Durban, Pretoria
    "Q3640": (5293367, 2025, 0, True), "Q2662601": (85970, 2024, 0, False), "Q806916": (41015, 2023, 0, False),  # Ankara, Jepara, Bannu
    "Q3306": (1086990, 2023, 2031, False), "Q36526": (756754, 2024, 0, False), "Q3674": (1407635, 2022, 0, False), "Q35381": (752993, 2011, 0, False), "Q3820": (433249, 2017, 0, False),  # Panama City, Port Moresby, Niamey, Colombo, Beirut
    "Q39178": (37074, 2011, 0, False), "Q3726": (31301, 2013, 0, False), "Q41474": (12909, 2012, 0, False), "Q36281": (14725, 2011, 0, False), "Q30958": (1894, 2017, 0, False), "Q170482": (5120, 2021, 0, False),  # Port of Spain, Banjul, Kingstown, Roseau, Philipsburg, Avarua
    "Q3838": (14565700, 2020, 0, False), "Q204381": (941456, 2016, 0, False), "Q243293": (245382, 2021, 0, False), "Q157523": (47994, 2025, 0, False), "Q192176": (83200, 2018, 0, False), "Q1636296": (65714, 2022, 0, False), "Q384": (526502, 2021, 0, False), "Q33523182": (16012, 2017, 0, False),  # Kinshasa, Goma, Sekondi-Takoradi, Lesnoy, Bender, Hulhumalé, Skopje, Ya'bad
    "Q35178": (2989000, 2018, 0, True), "Q1963": (5345000, 2018, 0, True), "Q3561": (2712944, 2008, 0, False), "Q34261": (987310, 2015, 0, False), "Q3766": (1754000, 2011, 0, False),  # Kuwait City, Khartoum, Algiers, Port-au-Prince, Damascus
    "Q576368": (153, 2004, 0, False),  # Quneitra, destroyed in 1974
    "Q131233": (63439, 2020, 0, False), "Q38834": (23221, 2016, 0, False), "Q12919": (23156, 2021, 0, False), "Q31026": (803, 2021, 0, False), "Q25923": (2417, 2020, 0, False),  # South Tarawa, Nukuʻalofa, Majuro, Yaren, Longyearbyen
}
# Cities that the table lists in two halves
HALVES = {"BD": {"DHAKA": ("Dhaka North City Corporation", "Dhaka South City Corporation")}}


def variants(name):
    """Other ways to write a name of the table, the exact one first: "MEXICO, CIUDAD DE", "Mumbai (Bombay)", "Greater Sydney"."""
    plain = re.sub(r"\s*\([^)]*\)", "", name).strip(); out = [name, plain, plain.replace("'", "")]
    if "," in plain:
        first, rest = plain.split(",", 1); out += [f"{rest.strip()} {first}", first]
    out += [PREFIX.sub("", n) for n in out]; out += [SUFFIX.sub("", n) for n in out]
    out += [part for part in re.split(r"\s*/\s*|\s+-\s+", plain) if len(part) > 2] + [re.split(r"\s*-\s*", plain)[0]]
    return list(dict.fromkeys(f for n in out if (f := fold(n))))


def table():
    """{place: {name: {"proper" or "urban": (year, people)}}}: the newest figure of each city, a census before an estimate of the same year."""
    best = {}
    for place, year, _, _, city, kind, record, _, source, value in json.loads((RAW / "undata/cities.json").read_text()):
        cc, count = un_place(place), int(float(value.replace(",", "") or 0))
        if cc in PLACES and cc not in FORECASTS and int(year) >= OLD and count > 0 and (cc, city) not in WRONG:
            kind = "proper" if kind == "City proper" or cc in SAME else "urban"
            if (cc, city) in WHOLE: kind = "proper"
            if cc in COUNCILS and kind == "proper" or cc in PROVINCES and kind == "urban": continue
            key, order = (cc, city, kind), (int(year), "Census" in record, int(source or 0))
            if key not in best or order > best[key][0]: best[key] = (order, count)
    out = collections.defaultdict(dict)
    for (cc, city, kind), (order, count) in best.items(): out[cc].setdefault(city, {})[kind] = (order[0], count)
    for cc, whole in HALVES.items():
        for city, parts in whole.items():
            found = [out[cc].pop(p)["proper"] for p in parts]; out[cc][city]["proper"] = (found[0][0], sum(p for _, p in found))
    return out


def matched(cities, rows, regions):
    """{number of the town: [(year, people, kind)]} for one place, and the names that no town has."""
    first, second, lost = collections.defaultdict(list), collections.defaultdict(list), []; also = ALSO.get(rows[0]["cc"], {}) if rows else {}
    for i, t in enumerate(rows):
        own = {fold(t["name"]), fold(t["local"] or "")} - {""}
        for n in own: first[n].append(i)
        for n in set(t["names"]) - own: second[n].append(i)
    best = {}
    for city, figures in cities.items():
        size, last = (figures.get("proper") or figures["urban"])[1], max(y for y, _ in figures.values()); note = (re.findall(r"\(([^)]*)\)|, (.+)", city) or [("", "")])[0]; note = note[0] or note[1]
        def apart(i):
            low, high = sorted((max(rows[i]["pop"], 500), max(rows[i]["dense"], 500)))
            return max(0, math.log(low / size) - 0.4, math.log(size / high) - 0.4), abs(math.log(size / max(rows[i]["pop"], 500)))
        for step, name in enumerate(variants(also.get(city, city)) + ([fold(note)] if note else [])):
            found = [i for names in (first, second) for i in names.get(name, []) if apart(i)[0] < math.log(4)][:12]
            if not found: continue
            strict = [i for i in first.get(name, []) if i in found]
            here = [i for i in found if note and (fold(regions.get(rows[i]["region"], "")) == fold(note) or (rows[i]["region"] or "").endswith("-" + note))]
            if not here and f"{rows[0]['cc']}-{note}" in regions: continue  # a town of the same name in another region, such as Kansas City (KS)
            i = min(here or strict or found, key=apart)
            if i not in best or (-last, step) < best[i][0]: best[i] = ((-last, step), city)
            break
        else:
            if last >= NEW: lost.append((size, city))
    return {i: [(year, count, kind) for kind, (year, count) in cities[city].items()] for i, (_, city) in best.items()}, lost


def near(a, b, factor):
    return bool(a and b) and 1 / factor <= a / b <= factor


def grown(a, b, rate=1.03):
    """True when `a`, a later (people, year), can be the same town as `b`: up to 3% change a year."""
    return near(a[0], b[0], 1.08 * (rate if a[0] > b[0] else 1.03) ** abs(a[1] - b[1]))


def newest(entry):
    """(people, year): the preferred figure of a Wikidata entry, or a newer one."""
    last = max(entry, key=lambda f: (f[1], f[2])); chosen = max((f for f in entry if f[2]), key=lambda f: f[1], default=last)
    count, when, _ = chosen if int(last[1][:4]) - int(chosen[1][:4]) < 3 else last
    return count, int(when[:4])


# The info box of a city counts when it names a source or a census. These sites collect figures without saying from where, or repeat the World Factbook.
SOURCE = re.compile(r"<ref|\{\{\s*(?:sfn|cite)|https?://|\bcensus\b", re.I)
UNSURE = re.compile(r"citation needed|cia\.gov|worldpopulationreview|indexmundi|worldatlas|worldometer|macrotrends|populationstat|chislennost|world-gazetteer|tellusant|ethiodemographyandhealth", re.I)


def boxed(box):
    """(people, year) from the info box of a city article, or None without a year or a good source."""
    value, when = box.get("population_total", ""), box.get("population_as_of", ""); whole = " ".join([value, when, box.get("population_footnotes", "")])
    if not SOURCE.search(whole) or UNSURE.search(whole) or FACTBOOK.search(whole): return None
    value, when = (re.sub(r"<ref.*?</ref>|<ref[^>]*/>|<!--.*?-->", " ", text) for text in (value, when))
    count = re.search(r"(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d{4,8})(?![.,]?\d)", value); years = [int(y) for y in re.findall(r"(?<!\d)20[0-2]\d(?!\d)", when) if y <= "2026"]
    return (int(count[1].replace(",", "")), max(years)) if count and years else None


def choose(t, listed, entry, whole):
    """(people, year, from the table of the UN, urban area with suburbs) for one town, or None to keep the figure that it has. `whole` is the official figure of its region."""
    grid, stated = t["dense"], 0 if t["guess"] else t["pop"]
    entry = [f for f in entry or [] if int(f[1][:4]) <= LAST_CENSUS.get(t["cc"], 9999)]
    dated = [(p, int(when[:4])) for p, when, _ in entry if when[:4] >= str(OLD)]
    fits = lambda p: 0.25 * grid <= p < 2 * max(grid, stated, 20000)
    listed = {kind: (p, y) for y, p, kind in listed if t["capital"] or t["cc"] not in CAPITAL_ONLY}; proper, urban = listed.get("proper"), listed.get("urban")
    other = newest(entry) if dated else None
    if other and other[1] < NEW: other = None
    if other and other[1] >= FORECASTS.get(t["cc"], 9999): return *other, False, False
    suburbs = bool(urban and proper and urban[0] > proper[0] * 1.15 * 1.025 ** abs(urban[1] - proper[1])) or t["cc"] in COUNCILS
    # In a large conurbation the city itself is small beside the dense area. It counts when it is not only the council in the centre.
    if proper and proper[1] >= NEW and (fits(proper[0]) or near(proper[0], stated, 1.6) or 0.33 * stated <= proper[0] < grid or other and proper[0] < grid and grown(other, proper)):
        agree = other and not near(proper[0], stated, 1.2) and near(other[0], stated, 1.05 if t["cc"] in LAST_CENSUS else 1.2) and other[1] >= proper[1]  # the two other sources agree with each other
        if agree or other and other[1] >= proper[1] + 2 and grown(other, proper, 1.05 if t["capital"] else 1.03): return *other, False, False
        return *proper, True, False
    # The same figure in GeoNames and with a date in Wikidata, or a newer one that fits it
    same = max((f for f in dated if stated and f[1] >= NEW and near(f[0], stated, 1.015)), key=lambda f: f[1], default=None)
    if same: return *(other if other and other[1] > same[1] and grown(other, same) else same), False, False
    close = [(abs(math.log(f[0] / stated)), f, un) for f, un in ((urban, True), (other, False)) if f and stated and f[1] >= NEW and near(f[0], stated, 1.35 if f[1] >= 2015 else 1.1)]
    if close:
        _, f, un = min(close); return *f, un, suburbs and (un or bool(urban) and near(f[0], urban[0], 1.12))
    if not stated and urban and urban[1] >= NEW and near(urban[0], grid, 1.6): return *urban, True, suburbs
    # The preferred figure of the entry, recent and not in doubt: of the city itself inside a conurbation, or of a city that has grown
    # A newer date on a figure from an old census is a mistake.
    sure = other and other[1] >= 2015 and not any(near(other[0], p, 1.5 if other[1] - y < 5 else 1.01) == (other[1] - y >= 5) for p, y in dated if other[1] - y < 5 or other[1] - y >= 8) and (other[1] >= 2020 or any(best and [p, int(when[:4])] == [*other] for p, when, best in entry))
    if sure and stated and grid >= 20000 and t["cc"] not in DISTRICTS:
        if other[1] >= 2019 and max(0.2 * stated, 0.05 * grid) <= other[0] < stated: return *other, False, False
        if stated < other[0] < min(2 * stated, 1.15 * grid) and (t["capital"] or not near(other[0], whole, 1.02)): return *other, False, False
    # A dated figure that fits the grid much better than the one without a year, and is not the figure of the whole region
    large = t["capital"] or stated >= 300000 and other and other[0] < 3 * stated  # beside a smaller town, a much larger figure is mostly that of its district
    if other and stated and grid >= 20000 and near(other[0], grid, 1.7) and (t["capital"] or not near(other[0], whole, 1.02)) and (t["cc"] not in DISTRICTS or t["cc"] in PROVINCES and whole and other[0] < 0.7 * whole) and (large or other[0] < stated):
        if abs(math.log(other[0] / grid)) + 0.2 < abs(math.log(stated / grid)): return *other, False, False
    # An older figure counts when it is the one that GeoNames has, or when GeoNames has none.
    for old, un in ((proper, True), *((f, False) for f in sorted(dated, key=lambda f: -f[1]))):
        if old and (near(old[0], stated, 1.01) or not t["pop"] and fits(old[0])): return *old, un, False
    return None


def best(t, listed, entry, whole, box):
    """The choice for one town, with the figure of its info box when that is newer and fits like the others."""
    got = choose(t, listed, entry, whole)
    if box and got and not got[2] and near(box[0], got[0], 1.01) and box[1] <= got[1] - 3:
        return got[0], box[1], False, got[3]  # Wikidata has the figure of an old census with a newer date
    if box and (not got or box[1] > got[1]):
        newer = choose(t, listed, entry + [[box[0], f"{box[1]}-12-31", True]], whole)
        if newer and newer[0] == box[0]: return newer
    return got


def grid_only(t, got, whole):
    """True when the best figure is the one of the whole province, and the town is much smaller."""
    return near(got[0] if got else t["pop"], whole, 1.12) and 20000 <= t["dense"] < 0.8 * whole


def municipality(t, size, region):
    """The km² that the figure of a large town covers, when they hold far more people than its dense area: villages and other towns count, too."""
    people, area = size
    if t["guess"] or t["wide"] or t["urban"] or t["land"] or t["pop"] < 100000 or not people or not area or not near(people, t["pop"], 1.25): return t["land"]
    return round(area) if 1000 <= area <= 1.1 * region and t["pop"] < 3000 * area and t["pop"] > 1.35 * t["dense"] > 0 else t["land"]


def settle(places, regions, links, areas):
    """`regions` holds the names of the regions, `links` their Wikidata entries and `areas` their km², all by key. Gives the towns their dated figures: `pop`, `year`, `un`, `urban`, and `around` for the people and the year of the urban area around a city."""
    cities = table(); entries = people([t["qid"] for rows in places.values() for t in rows if t["qid"]] + [*links.values()])
    boxes = city_boxes([t["wiki"] for cc, rows in places.items() if cc not in NO_BOX for t in rows if t.get("wiki") and (t["capital"] or t["pop"] >= LARGE)])
    known = sizes([t["qid"] for cc, rows in places.items() if cc not in NO_LAND for t in rows if t["qid"] and t["pop"] >= 100000])
    wholes = {key: newest(entries[qid])[0] for key, qid in links.items() if entries[qid]}; changes, unknown, dated = [], [], 0
    for cc, rows in places.items():
        for t in rows: t["cc"] = cc
        found, lost = matched(cities.get(cc, {}), rows, regions); unknown += [(size, f"{cc} {city}") for size, city in lost]
        for i, t in enumerate(rows):
            before = t["pop"]; got = best(t, found.get(i, []), entries.get(t["qid"], []) if t["qid"] and t["qid"] not in NO_ENTRY else [], wholes.get(t["region"]), boxed(boxes.get(t.get("wiki"), {})))
            t["year"], t["un"], t["urban"], t["around"] = None, False, False, None
            if t["qid"] in HERE:
                t["pop"], t["year"], t["land"], t["urban"] = HERE[t["qid"]]; t["guess"], t["wide"] = False, 0; dated += 1
                changes.append((max(t["pop"], before), f"{cc} {t['name']} {before:,} -> {t['pop']:,} ({t['year']}, by hand)"))
            elif cc in PROVINCES and grid_only(t, got, wholes.get(t["region"])):
                t["pop"], t["guess"], t["wide"], t["land"] = t["dense"], True, 0, 0; changes.append((before, f"{cc} {t['name']} {before:,} -> {t['pop']:,} (estimate)"))
            elif got:
                t["pop"], t["year"], t["un"], t["urban"] = got; t["guess"] = False; dated += 1
                if not near(t["pop"], before, 1.15): t["land"] = 0
                if t["wide"] and t["wide"] < 1.2 * t["pop"]: t["wide"] = 0
                if not near(t["pop"], before, 1.25): changes.append((max(t["pop"], before), f"{cc} {t['name']} {before:,} -> {t['pop']:,} ({t['year']}{', UN' if t['un'] else ''}{', urban' if t['urban'] else ''})"))
            if cc not in NO_LAND and t["region"] in areas: t["land"] = municipality(t, known.get(t["qid"], (None, None)), areas[t["region"]])
        # The urban area belongs to its largest city. The table lists it for each suburb, too.
        for i, figures in found.items():
            t, wide = rows[i], next(((p, y) for y, p, kind in figures if kind == "urban" and y >= NEW), None)
            if wide and not t["urban"] and wide[0] > 1.2 * t["pop"] > 0 and not any(o["pop"] > t["pop"] and distance((o["lng"], o["lat"]), (t["lng"], t["lat"])) < 40 for o in rows): t["around"] = [*wide]
        rows.sort(key=lambda t: -t["pop"])
        for t in rows: del t["cc"]
    total = sum(map(len, places.values()))
    print(f"figures with a year: {dated} of {total} towns | changed by more than a quarter: {len(changes)} |", "; ".join(c for _, c in sorted(changes, reverse=True)[:400]), flush=True)
    print("cities of the UN table that no town matches:", len(unknown), "|", "; ".join(f"{n} {s:,}" for s, n in sorted(unknown, reverse=True)[:200]), flush=True)
