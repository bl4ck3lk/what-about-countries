"""Step 7. National profile of every place: statistics with ranks and history, population, climate, farming, minerals, energy, trade and facts."""
import io
import json
import math
import re
import time
import zipfile
from datetime import date

import numpy as np
import pandas as pd

import agencies
import facts
from common import OUT, PLACES, RAW, REPO, WORK, curly, database, fold, iso3, write_json
from goods import ANIMAL, FARM, HERDS, HS4
from indicators import FALLBACK, LIMITS, NO_ZERO, SOURCES, STEADY, T, WRONG

_today = date.today()
NOW = _today.year - (1 if _today.month >= 7 else 2)  # the last year with figures: the World Bank adds a year in July. Later values are forecasts
IMF_LAST = int(SOURCES["imf"][0][-4:]) - 1  # an edition holds results up to the year before it, and forecasts from its own year on
OLDEST = 2000  # an older figure says nothing about a country today
ISO3 = iso3()
ISO2 = {v: k for k, v in ISO3.items()} | {"UVK": "XK", "WBG": "PS", "KSV": "XK", "OWID_KOS": "XK", "S19": "TW"}


def sig(v, digits=4):
    if v is None or not math.isfinite(v):
        return None
    if v == 0:
        return 0
    v = round(v, digits - 1 - int(math.floor(math.log10(abs(v)))))
    return int(v) if float(v).is_integer() else v


# ---------------------------------------------------------------- statistics

def world_bank(code):
    doc = json.loads((RAW / f"wdi/{code}.json").read_text()); out = {}
    for code3, year, value in doc["rows"]:
        cc = "WLD" if code3 == "WLD" else ISO2.get(code3)
        if cc and value is not None:
            out.setdefault(cc, {})[int(year)] = value
    return out


def imf(code):
    doc = json.loads((RAW / f"imf/{code}.json").read_text())["values"][code]; out = {}
    for code3, series in doc.items():
        cc = "WLD" if code3 == "WEOWORLD" else ISO2.get(code3)
        if cc:
            out[cc] = {int(y): v for y, v in series.items() if v is not None}
    return out


def population():
    """UN figures: yearly indicators, population to 2100, and age pyramids."""
    keep = {"MedianAgePop", "TFR", "CBR", "CDR", "CNMR", "LEx", "IMR", "TPopulation1July"}
    d = pd.read_csv(RAW / "wpp/demo.csv.gz", usecols=["ISO2_code", "LocID", "Time", *keep], keep_default_na=False, na_values=[""], low_memory=False)
    d["cc"] = np.where(d.LocID == 900, "WLD", d.ISO2_code)
    d = d[d.cc.notna() & (d.cc.isin(PLACES) | (d.cc == "WLD"))]
    a = pd.read_csv(RAW / "wpp/age5.csv.gz", usecols=["ISO2_code", "LocID", "Time", "AgeGrpStart", "PopMale", "PopFemale"], keep_default_na=False, na_values=[""], low_memory=False)
    a["cc"] = np.where(a.LocID == 900, "WLD", a.ISO2_code)
    a = a[a.cc.notna() & (a.cc.isin(PLACES) | (a.cc == "WLD"))]
    series = {k: {} for k in (*keep, "young", "old")}
    for cc, g in d.groupby("cc"):
        for k in keep:
            series[k][cc] = {int(t): v for t, v in zip(g.Time, g[k]) if v == v}
    a["all"] = a.PopMale + a.PopFemale
    total = a.groupby(["cc", "Time"])["all"].sum()
    for key, part in (("young", a[a.AgeGrpStart < 15]), ("old", a[a.AgeGrpStart >= 65])):
        share = (part.groupby(["cc", "Time"])["all"].sum() / total * 100).dropna()
        for (cc, t), v in share.items():
            series[key].setdefault(cc, {})[int(t)] = v
    pyramids = {}
    for (cc, t), g in a[a.Time.isin(range(1950, 2101, 25))].sort_values("AgeGrpStart").groupby(["cc", "Time"]):
        pyramids.setdefault(cc, {})[int(t)] = [[sig(v, 3) for v in g.PopMale], [sig(v, 3) for v in g.PopFemale]]
    return series, pyramids


# The outline of the map counts here, not the figure of the United Nations. That figure leaves out islands (Guernsey, Pitcairn, Saint Helena), adds Kosovo to Serbia,
# uses the borders of Yemen before the treaty of 2000, or is a whole number that is too coarse for a small place (Gibraltar, Monaco).
OWN_AREA = {"GG", "GI", "MC", "PN", "RS", "SH", "YE"}


def areas():
    """Total area with inland waters. The World Bank adds the territorial sea of Canada, Norway and others, so the figures come from the Demographic Yearbook of the United Nations."""
    official, out, other = agencies.areas(), {}, {}
    measured = pd.read_parquet(WORK / "countries.parquet", columns=["cc", "km2"]).set_index("cc").km2
    for cc in PLACES:
        if cc in official and cc not in OWN_AREA:
            out[cc] = {NOW: official[cc]}
        else:
            out[cc], other[("area", cc)] = {NOW: sig(measured[cc], 3)}, "map"
    out["WLD"] = {NOW: float(measured.sum())}
    return out, other


def electricity():
    """Energy per country and year. The electricity figures have steps of 0.01 TWh, which says little about a place that never made 0.1 TWh in a year: no wind power on the Falkland Islands, no electricity on Niue. A year without any, as for Lesotho since 2023, is a gap."""
    d = pd.read_csv(RAW / "owid/energy.csv", low_memory=False); made = d.electricity_generation
    d.loc[(made == 0) | (made.groupby(d.country).transform("max") < 0.1), [c for c in d.columns if "elec" in c]] = np.nan
    return d


def jumps(series):
    """One or two values in a row at more than four times, or less than a quarter, of the values on both sides, which agree with each other."""
    years = sorted(series); out = set()
    for n in (1, 2):
        for i in range(len(years) - n - 1):
            before, *run, after = years[i:i + n + 2]; low, high = sorted((series[before], series[after]))
            if after - before <= 5 and 0 < high < 2.7 * low and (min(series[y] for y in run) > 4 * high or max(series[y] for y in run) < low / 4):
                out.update(run)
    return out


def clean(data, other):
    """Take out the values that cannot be right (see indicators.py)."""
    lost = {}
    for key, d in data.items():
        low, high = LIMITS.get(key, (-math.inf, math.inf))
        for cc, s in d.items():
            wrong = {y: v for y, v in s.items() if not low <= v <= high or (v == 0 and key in NO_ZERO) or y in WRONG.get((key, cc), ())}
            if key in STEADY: wrong |= {y: s[y] for y in jumps({y: v for y, v in s.items() if y not in wrong})}
            if wrong: lost[(key, cc)] = wrong
    # All greenhouse gases together cannot be less than CO₂ alone: the source lacks the fuel of some small islands.
    for cc, s in data["ghgpc"].items():
        both = s.keys() & data["co2pc"].get(cc, {}).keys()
        if both and s[max(both)] < data["co2pc"][cc][max(both)]: lost[("ghgpc", cc)] = s
    for (key, cc), wrong in lost.items():
        d = data[key]; print("left out:", key, cc, " ".join(f"{y}:{v:.3g}" for y, v in sorted(wrong.items()))[:150])
        d[cc] = {y: v for y, v in d[cc].items() if y not in wrong}
        if cc != "WLD" and not any(y <= NOW for y in d[cc]): del d[cc]; other.pop((key, cc), None)
    # The world averages of the World Bank contain these errors: Somalia alone adds six points to the revenue of 2024. Such a year is calculated again from the other countries, weighted with their GDP as the World Bank does.
    gdp = world_bank("NY.GDP.MKTP.CD")
    mean = lambda rows: sum(v * w for v, w in rows) / sum(w for _, w in rows)
    for key in sorted({key for key, _ in lost if T[key][4] == "% of GDP" and T[key][7] == "wb"}):
        world = data[key]["WLD"]; new = {}
        for y in world.keys() | lost.get((key, "WLD"), {}).keys():
            good = [(s[y], gdp[cc][y]) for cc, s in data[key].items() if cc != "WLD" and y in s and y in gdp.get(cc, {})]
            bad = [(s[y], gdp[cc][y]) for (k, cc), s in lost.items() if k == key and cc != "WLD" and y in s and y in gdp.get(cc, {})]
            if bad and good and abs(mean(good + bad) - mean(good)) > 0.03 * mean(good): new[y] = mean(good)
        if new: print("world again:", key, " ".join(f"{y}:{world.get(y, math.nan):.3g}>{v:.3g}" for y, v in sorted(new.items()))[:400]); world.update(new)


def table(frame, column):
    """One column of a table by Our World in Data."""
    out = {}
    for iso, year, v in frame[["iso_code", "year", column]].dropna().itertuples(index=False):
        cc = "WLD" if iso == "OWID_WRL" else ISO2.get(iso)
        if cc and year >= 1960:
            out.setdefault(cc, {})[int(year)] = v
    for v in frame[frame.country == "World"][["year", column]].dropna().itertuples(index=False):
        if v[0] >= 1960: out.setdefault("WLD", {})[int(v[0])] = v[1]
    return out


def since_1960(d, scale=1):
    d = {cc: {y: v * scale for y, v in s.items() if y >= 1960} for cc, s in d.items()}
    return {cc: s for cc, s in d.items() if any(y <= NOW for y in s)}


def observed(key):
    """The figures of a statistic whose source publishes at a fixed address all through the year. monthly.py reads only these."""
    *_, src, code, scale = T[key]; code = code.lstrip("-")
    if src == "wb": d = world_bank(code)
    elif src == "owid": d = table(electricity(), code)
    elif src == "gcp": d = table(pd.read_csv(RAW / "owid/co2.csv", low_memory=False), code)
    elif src == "unhcr": d = {cc: s for cc, s in agencies.uprooted()[code].items() if s.get(NOW) or s.get(NOW - 1)}  # a zero can also mean that nobody counted
    else: return None
    d = since_1960({cc: {y: v for y, v in s.items() if y <= NOW} for cc, s in d.items()}, scale)
    # The World Bank repeats one average of many years for rain, so it has no history.
    return {cc: {max(s): s[max(s)]} for cc, s in d.items()} if key == "rain" else d


def own_density(data, other):
    """Density for places that the World Bank leaves out, or for which it uses another area, such as the ice-free part of Greenland."""
    for cc, s in data["pop"].items():
        if cc not in data["density"] or cc in OWN_AREA | {"GL"}:
            area = next(iter(data["area"][cc].values()))
            data["density"][cc] = {y: v / area for y, v in s.items()}; other[("density", cc)] = other.get(("pop", cc), "wb")


def statistics(un, extra):
    accounts = agencies.accounts(); owid = electricity()
    hdr = pd.read_csv(RAW / "hdr/hdr26.csv", encoding="latin1")
    data, other = {}, {}
    for key, (*_, src, code, scale) in T.items():
        code = code.lstrip("-")
        if key == "area":
            data[key], own = areas(); other |= own
            continue
        if (d := observed(key)) is None:
            if src == "imf": d = imf(code)
            elif src == "un": d = {cc: {y: v for y, v in s.items() if y <= NOW} for cc, s in un[code].items()}
            else:
                d = {}
                for r in hdr.to_dict("records"):
                    cc = "WLD" if r["iso3"] == "ZZK.WORLD" else ISO2.get(r["iso3"])
                    if cc: d[cc] = {y: v for y in range(1990, NOW + 1) if (v := r.get(f"hdi_{y}")) is not None and v == v}
            d = since_1960(d, scale)
        if key in FALLBACK:
            for cc, s in world_bank(FALLBACK[key]).items():
                if cc not in d and s:
                    d[cc] = {y: v for y, v in s.items() if y >= 1960}; other[(key, cc)] = "wb"
        for more, scale_, source in ((accounts.get(key, {}), 1, "una"), (un["TPopulation1July"] if key == "pop" else {}, 1000, "un"), (un["IMR"] if key == "infant" else {}, 1, "un"), (extra if key == "pop" else {}, 1, "wd"), (table(owid, "electricity_demand_per_capita") if key == "poweruse" else {}, 1, "owid")):
            for cc, s in more.items():
                if cc not in d and (s := {y: v * scale_ for y, v in s.items() if 1960 <= y <= NOW}): d[cc] = s; other[(key, cc)] = source
        data[key] = d
    own_density(data, other)
    clean(data, other)
    return data, other


def latest(series, last=NOW):
    y = max((y for y in series if y <= last), default=None)
    return (series[y], y) if y is not None else None


def ranks(data):
    """The newest value of each place, and its rank. Antarctica is no country, and the order of exchange rates means nothing."""
    out = {}
    for key, d in data.items():
        last = min(NOW, IMF_LAST) if T[key][7] == "imf" else NOW; now = {cc: latest(s, last) for cc, s in d.items() if cc != "WLD"}
        now = {cc: v for cc, v in now.items() if v and v[1] >= OLDEST}
        newest = max(y for _, y in now.values())
        fresh = sorted(((v, cc) for cc, (v, y) in now.items() if y >= newest - 12 and cc != "AQ" and key != "exchange"), reverse=True)
        place = {}
        for i, (v, cc) in enumerate(fresh):
            place[cc] = place[fresh[i - 1][1]] if i and fresh[i - 1][0] == v else i + 1
        out[key] = {cc: (v, y, place.get(cc), len(fresh)) for cc, (v, y) in now.items()}
    return out


# ---------------------------------------------------------------- farming

def farming():
    path = WORK / "fao.parquet"
    if not path.exists():
        with zipfile.ZipFile(RAW / "faostat/crops_livestock.zip") as z, z.open(next(n for n in z.namelist() if "All_Data" in n)) as f:
            d = pd.read_csv(f, usecols=["Area", "Area Code (M49)", "Item", "Element", "Year", "Unit", "Value", "Flag"], dtype={"Area Code (M49)": str})
        d[d.Year >= 2015].to_parquet(path)
    d = pd.read_parquet(path)
    m49 = {r.split("\t")[2]: r.split("\t")[0] for r in (RAW / "geonames/countryInfo.txt").read_text().splitlines() if r and not r.startswith("#")}
    code = d["Area Code (M49)"].str.strip("'").str.zfill(3)
    d["cc"] = code.map({k.zfill(3): v for k, v in m49.items()}).where(d.Area != "China")  # "China" adds mainland, Hong Kong, Macao and Taiwan
    d.loc[d.Area == "China, mainland", "cc"] = "CN"; d.loc[d.Area.str.contains("Taiwan"), "cc"] = "TW"; d.loc[d.Area == "World", "cc"] = "WLD"
    d = d[d.cc.notna() & d.Value.notna()]
    d["Value"] = d.Value * np.where(d.Unit.isin(["1000 An", "1000 No"]), 1000, 1)

    def newest(element, names):
        g = d[(d.Element == element) & d.Item.isin(names) & (d.Unit != "1000 No") & (d.Value > 0)].sort_values("Year").groupby(["cc", "Item"]).tail(1)
        return g[(g.Year >= 2021)][["cc", "Item", "Value", "Year"]]

    def ranked(g, names):
        world = g[g.cc == "WLD"].set_index("Item").Value; g = g[g.cc.isin(PLACES)].copy()
        g["rank"] = g.groupby("Item").Value.rank(ascending=False, method="min").astype(int); g["share"] = g.Value / g.Item.map(world) * 100
        return {(r.cc, r.Item): (names[r.Item], r.Value, int(r.rank), r.share, int(r.Year)) for r in g.itertuples()}

    grown, area = ranked(newest("Production", FARM), FARM), {(r.cc, r.Item): r.Value for r in newest("Area harvested", FARM).itertuples()}
    out = {cc: {"crops": [], "animals": [], "herds": []} for cc in PLACES}
    for (cc, item), (name, v, rank, share, year) in grown.items():
        out[cc]["crops"].append([name, sig(v), rank, sig(share, 3), sig(area.get((cc, item), 0)) or None, year])
    for (cc, _), (name, v, rank, share, year) in ranked(newest("Production", ANIMAL), ANIMAL).items():
        out[cc]["animals"].append([name, sig(v), rank, sig(share, 3), year])
    for (cc, _), (name, v, rank, share, year) in ranked(newest("Stocks", HERDS), HERDS).items():
        out[cc]["herds"].append([name, sig(v), rank, sig(share, 3), year])
    for rec in out.values():
        rec["crops"] = sorted(rec["crops"], key=lambda c: (-(c[4] or 0), -c[1]))
        rec["animals"].sort(key=lambda c: -c[1]); rec["herds"].sort(key=lambda c: -c[1])
    return out


# ---------------------------------------------------------------- minerals

# key: (name, what the figure counts, USGS chapter, commodity, detail pattern, tonnes per unit, reserves pattern, tonnes per unit, yearbook goods, stage, unit text, tonnes per unit)
M = {
    "gold": ("Gold", "mined", "GOLD", "Gold", "Mine production", 1, "Reserves", 1, ["Gold"], "Mine", "Au content", 1e-3),
    "silver": ("Silver", "mined", "SILVER", "Silver", "Mine production", 1, "Reserves", 1, ["Silver"], "Mine", "Ag content", 1e-3),
    "platinum": ("Platinum", "mined", "PLATINUM-GROUP METALS", "Platinum", "Platinum", 1e-3, None, 0, ["Platinum"], "Mine", "Pt content", 1e-3),
    "palladium": ("Palladium", "mined", "PLATINUM-GROUP METALS", "Palladium", "Palladium", 1e-3, None, 0, ["Palladium"], "Mine", "Pd content", 1e-3),
    "copper": ("Copper", "mined, metal content", "COPPER", "Copper", "Mine production", 1e3, "Reserves", 1e3, ["Copper"], "Mine", "Cu content", 1),
    "iron": ("Iron ore", "usable ore", "IRON ORE", "Iron Ore", "Usable ore", 1e3, "Crude ore", 1e6, ["Iron ore"], "Mine", "Gross weight", 1),
    "steel": ("Raw steel", "made", "IRON AND STEEL", "Iron And Steel", "Raw steel", 1e6, None, 0, ["Raw steel"], "", "Gross weight", 1),
    "aluminium": ("Aluminium", "primary metal", "ALUMINUM", "Aluminum", "Smelter production", 1e3, None, 0, ["Aluminum"], "", "Gross weight", 1),
    "bauxite": ("Bauxite", "mined", "BAUXITE AND ALUMINA", "Bauxite", "mine production", 1e3, "Bauxite reserves", 1e3, ["Bauxite"], "", "Gross weight", 1),
    "alumina": ("Alumina", "refined", "BAUXITE AND ALUMINA", "Alumina", "refinery production", 1e3, None, 0, ["Alumina"], "", "Gross weight", 1),
    "zinc": ("Zinc", "mined, metal content", "ZINC", "Zinc", "Mine production", 1e3, "Reserves", 1e3, ["Zinc"], "Mine", "Zn content", 1),
    "lead": ("Lead", "mined, metal content", "LEAD", "Lead", "Mine production", 1e3, "Reserves", 1e3, ["Lead"], "Mine", "Pb content", 1),
    "nickel": ("Nickel", "mined, metal content", "NICKEL", "Nickel", "Mine production", 1, "Reserves", 1, ["Nickel"], "Mine", "Ni content", 1),
    "tin": ("Tin", "mined, metal content", "TIN", "Tin", "Mine production", 1, "Reserves", 1, ["Tin"], "Mine", "Sn content", 1),
    "cobalt": ("Cobalt", "mined, metal content", "COBALT", "Cobalt", "Mine production", 1, "Reserves", 1, ["Cobalt"], "Mine", "Co content", 1),
    "lithium": ("Lithium", "mined, metal content", "LITHIUM", "Lithium", "Mine production", 1, "Reserves", 1, ["Lithium"], "Mine", "Li content", 1),
    "manganese": ("Manganese", "mined, metal content", "MANGANESE", "Manganese", "Mine production", 1e3, "Reserves", 1e3, ["Manganese"], "Mine", "Mn content", 1),
    "chromium": ("Chromium ore", "mined", "CHROMIUM", "Chromium", "Mine production", 1e3, None, 0, ["Chromium"], "Mine", "Gross weight", 1),
    "molybdenum": ("Molybdenum", "mined, metal content", "MOLYBDENUM", "Molybdenum", "Mine production", 1, "Reserves", 1e3, ["Molybdenum"], "Mine", "Mo content", 1),
    "tungsten": ("Tungsten", "mined, metal content", "TUNGSTEN", "Tungsten", "Mine production", 1, "Reserves", 1, ["Tungsten"], "Mine", "W content", 1),
    "vanadium": ("Vanadium", "mined, metal content", "VANADIUM", "Vanadium", "Mine production", 1, "Reserves", 1e3, ["Vanadium"], "", "V content", 1),
    "niobium": ("Niobium", "mined, metal content", "NIOBIUM (COLUMBIUM)", "Niobium (Columbium)", "Mine production", 1, "Reserves", 1, ["Niobium"], "Mine", "Nb content", 1),
    "tantalum": ("Tantalum", "mined, metal content", "TANTALUM", "Tantalum", "Mine production", 1, "Reserves", 1, ["Tantalum"], "Mine", "Ta content", 1),
    "antimony": ("Antimony", "mined, metal content", "ANTIMONY", "Antimony", "Mine production", 1, "Reserves", 1, ["Antimony"], "Mine", "Sb content", 1),
    "uranium": ("Uranium", "mined, metal content", None, None, None, 0, None, 0, ["Uranium"], "Mine", "U content", 1),
    "rareearth": ("Rare earths", "mined, oxide content", "RARE EARTHS", "Rare Earths", "Mine production", 1, "Reserves", 1, ["Rare earths"], "Mine", "Oxide content", 1),
    "graphite": ("Graphite", "mined", "GRAPHITE (NATURAL)", "Graphite (Natural)", "Mine production", 1, "Reserves", 1, ["Graphite"], "", "Gross weight", 1),
    "titanium": ("Titanium minerals", "TiO₂ content", "TITANIUM MINERAL CONCENTRATES", "Titanium Mineral Concentrates", r"(ilmenite|rutile)", 1e3, r"(ilmenite|rutile)", 1e3, [], "", "", 1),
    "zirconium": ("Zirconium minerals", "mined", "ZIRCONIUM AND HAFNIUM", "Zirconium", "mine production", 1e3, "reserves", 1e3, ["Zirconium"], "", "Gross weight", 1),
    "magnesium": ("Magnesium", "primary metal", "MAGNESIUM METAL", "Magnesium Metal", "Smelter production", 1e3, None, 0, ["Magnesium"], "", "Gross weight", 1),
    "magnesite": ("Magnesite", "mined", "MAGNESIUM COMPOUNDS", "Magnesium Compounds", "Mine production", 1e3, "Reserves", 1e3, ["Magnesite"], "", "Gross weight", 1),
    "diamond": ("Natural diamonds", "carats", None, None, None, 0, None, 0, ["Diamond", "Diamond (Industrial)", "Diamond (industrial)"], "", "Gross weight", 1),
    "phosphate": ("Phosphate rock", "mined", "PHOSPHATE ROCK", "Phosphate Rock", "Mine production", 1e3, "Reserves", 1e3, ["Phosphate rock"], "", "Gross weight", 1),
    "potash": ("Potash", "K₂O content", "POTASH", "Potash", "Mine production", 1e3, "K2O", 1e3, ["Potash"], "", "K2O content", 1),
    "nitrogen": ("Ammonia", "nitrogen content", "NITROGEN (FIXED)—AMMONIA", "Nitrogen (Fixed)—Ammonia", "Plant production", 1e3, None, 0, ["Nitrogen"], "", "N content", 1),
    "sulfur": ("Sulphur", "all forms", "SULFUR", "Sulfur", "Production", 1e3, None, 0, ["Sulfur"], "", "S content", 1),
    "salt": ("Salt", "made", "SALT", "Salt", "Mine production", 1e3, None, 0, ["Salt"], "", "Gross weight", 1),
    "iodine": ("Iodine", "made", "IODINE", "Iodine", "Mine production", 1, "Reserves", 1, ["Iodine"], "", "Gross weight", 1),
    "bromine": ("Bromine", "made", "BROMINE", "Bromine", "Production", 1, None, 0, ["Bromine"], "", "Gross weight", 1),
    "fluorspar": ("Fluorspar", "mined", "FLUORSPAR", "Fluorspar", "Mine production", 1e3, "Reserves", 1e3, ["Fluorspar"], "", "Gross weight", 1),
    "barite": ("Barite", "mined", "BARITE", "Barite", "Mine production", 1e3, "Reserves", 1e3, ["Barite"], "", "Gross weight", 1),
    "kaolin": ("Kaolin", "mined", "CLAYS", "Clays", "Kaolin", 1e3, None, 0, ["Kaolin"], "", "Gross weight", 1),
    "feldspar": ("Feldspar", "mined", "FELDSPAR AND NEPHELINE SYENITE", "Feldspar And Nepheline Syenite", "Mine production", 1e3, None, 0, ["Feldspar"], "", "Gross weight", 1),
    "talc": ("Talc", "mined", "TALC AND PYROPHYLLITE", "Talc And Pyrophyllite", "Mine production", 1e3, None, 0, ["Talc and related materials"], "", "Gross weight", 1),
    "asbestos": ("Asbestos", "mined", "ASBESTOS", "Asbestos", "Mine production", 1, None, 0, ["Asbestos"], "", "Gross weight", 1),
    "diatomite": ("Diatomite", "mined", "DIATOMITE", "Diatomite", "Mine production", 1e3, None, 0, ["Diatomite"], "", "Gross weight", 1),
    "perlite": ("Perlite", "mined", "PERLITE", "Perlite", "Production", 1e3, None, 0, ["Perlite"], "", "Gross weight", 1),
    "gypsum": ("Gypsum", "mined", "GYPSUM", "Gypsum", "Mine production", 1e3, None, 0, ["Gypsum"], "", "Gross weight", 1),
    "garnet": ("Garnet", "mined", "GARNET (INDUSTRIAL)", "Garnet (Industrial)", "Mine production", 1, None, 0, ["Garnet"], "", "Gross weight", 1),
    "strontium": ("Strontium minerals", "mined", "STRONTIUM", "Strontium", "Mine production", 1, None, 0, [], "", "", 1),
    "cement": ("Cement", "made", "CEMENT", "Cement", "Cement production", 1e3, None, 0, ["Cement"], "", "Gross weight", 1),
    "lime": ("Lime", "made", "LIME", "Lime", "Production", 1e3, None, 0, ["Lime"], "", "Gross weight", 1),
    "silicon": ("Silicon metal", "made", "SILICON", "Silicon", "Silicon metal", 1e3, None, 0, [], "", "", 1),
    "gallium": ("Gallium", "primary", "GALLIUM", "Gallium", "Primary production", 1e-3, None, 0, ["Gallium"], "", "Gross weight", 1e-3),
    "indium": ("Indium", "refined", "INDIUM", "Indium", "Refinery production", 1, None, 0, [], "", "", 1),
    "rhenium": ("Rhenium", "recovered", "RHENIUM", "Rhenium", "Mine production", 1e-3, "Reserves", 1e-3, ["Rhenium"], "", "Re content", 1e-3),
    "tellurium": ("Tellurium", "refined", "TELLURIUM", "Tellurium", "Refinery production", 1, None, 0, ["Tellurium"], "Refinery", "Te content", 1e-3),
    "beryllium": ("Beryllium", "mined", "BERYLLIUM", "Beryllium", "Mine production", 1, None, 0, [], "", "", 1),
    "bismuth": ("Bismuth", "refined", "BISMUTH", "Bismuth", "Refinery production", 1, None, 0, [], "", "", 1),
    "peat": ("Peat", "cut", "PEAT", "Peat", "Mine production", 1e3, "Reserves", 1e3, ["Peat"], "", "Gross weight", 1),
}


def usgs_number(text):
    text = str(text).replace(",", "").replace("\xa0", "").strip(" >e")
    try:
        return float(text)
    except ValueError:
        return None


OTHER_PRODUCTS = re.compile(r"hydroxide|synthetic|sodium sulfate|imported", re.I)


def one_stage(b, content):
    """Yearbook rows without other products. The yearbook lists an ore beside the concentrate made from it, and ammonia beside
    the urea made from it. Only one of the two counts: the concentrate or the ammonia for the metal or nitrogen in it, else what the mine dug."""
    b = b[~(b["Level 5 (Form)"] + " " + b.Descriptor).str.contains(OTHER_PRODUCTS)]
    form = b["Level 5 (Form)"].where(b["Level 5 (Form)"] != "", b.Descriptor).str.lower()
    before, after = form.str.contains(r"\b(?:ore|crude|urea)\b"), form.str.contains(r"\b(?:concentrates|beneficiated|ammonia)\b")
    keep, drop = (before, after) if content == "Gross weight" else (after, before)
    return b[~(drop & b.cc.isin(b.cc[keep]))]


def minerals(names):
    world = pd.read_csv(RAW / "mcs/world.csv", encoding="cp1252", keep_default_na=False, dtype=str)
    book = pd.read_csv(RAW / "myb/2024MYBv3_Production_table.csv", encoding="utf-8-sig", keep_default_na=False, dtype=str)
    book = book[book["Time Period"] == "2024"].copy()
    book["cc"] = [names.get(fold(c)) for c in book["Country (Short Form) or Locality"]]; book["v"] = book.Value.map(usgs_number)
    out, totals = {cc: [] for cc in PLACES}, {}
    for key, (name, what, chapter, good, pattern, unit, reserve, runit, goods, stage, content, bunit) in M.items():
        value, estimate, reserves, total, rtotal = {}, set(), {}, None, None
        if chapter:
            # The chapter also has a table for the United States alone. Its rows would count twice.
            w = world[(world["MCS chapter"] == chapter) & (world.Commodity == good) & world.Section.str.startswith("World")]
            for kind, regex, factor, store, year in (("Production", pattern, unit, value, "2024"), ("Reserves", reserve, runit, reserves, "2025")):
                if not regex:
                    continue
                rows = w[(w.Statistics == kind) & (w.Year == year) & w.Statistics_detail.str.contains(regex, case=False, regex=True)]
                if key == "titanium":
                    rows = rows[~rows.Statistics_detail.str.contains("ilmenite and rutile", case=False)]
                for r in rows.itertuples():
                    v = usgs_number(r.Value)
                    if v is None:
                        continue
                    if "World" in r.Country:
                        if kind == "Production": total = (total or 0) + v * factor
                        else: rtotal = (rtotal or 0) + v * factor
                    elif names.get(fold(r.Country)):
                        cc = names[fold(r.Country)]; store[cc] = store.get(cc, 0) + v * factor
        b = book[book["Level 2 (Commodity)"].isin(goods) & (book["Level 3 (Type)"] == stage) & (book["Commodity Unit"] == content) & book.v.notna() & book.cc.notna()]
        if key == "aluminium": b = b[b["Level 4 (Phase)"].isin(["Primary", ""])]
        if key == "magnesium": b = b[b["Level 4 (Phase)"] == "Primary"]
        if key == "diamond": b = b[b["Level 4 (Phase)"] == "Natural"]
        b = one_stage(b, content)
        extra = (b.groupby("cc").v.sum() * bunit).to_dict()
        for cc, v in extra.items():
            if cc not in value and v > 0:
                value[cc] = v
        if key == "diamond": total = 106.6e6  # carats in 2024: 38 million for industry and 68.6 million gems (Mineral Commodity Summaries)
        total = max(total or 0, 0) or sum(value.values()); totals[key] = total
        order = sorted((cc for cc in value if value[cc] > 0), key=lambda cc: -value[cc])
        for cc in PLACES:
            if cc in value and value[cc] > 0 or reserves.get(cc):
                v = value.get(cc)
                rank = 1 + sum(value[o] > v for o in order) if v else None
                out[cc].append([key, name, what, sig(v) if v else None, rank, sig(min(100, v / total * 100), 3) if v else None, sig(reserves[cc], 3) if reserves.get(cc) else None, sig(min(100, reserves[cc] / rtotal * 100), 3) if reserves.get(cc) and rtotal else None])
    return out, totals


# ---------------------------------------------------------------- energy

MIX = {"coal": "coal", "gas": "gas", "oil": "oil", "nuclear": "nuclear", "hydro": "hydro", "wind": "wind", "solar": "solar", "biofuel": "bio", "other_renewable_exc_biofuel": "other"}


def energy():
    d = electricity()
    d["cc"] = ["WLD" if name == "World" else ISO2.get(c) for c, name in zip(d.iso_code.fillna(""), d.country)]; d = d[d.cc.notna() & (d.year >= 1990) & (d.year <= NOW)]
    out = {cc: {} for cc in PLACES}
    for cc, g in d[d.cc != "WLD"].groupby("cc"):
        g = g.sort_values("year").set_index("year")
        e = g[[f"{k}_electricity" for k in MIX]].dropna(how="all")
        if len(e):
            years = range(int(e.index.min()), int(e.index.max()) + 1); e = e.reindex(years)
            rows = {name: [sig(v, 3) for v in e[f"{k}_electricity"]] for k, name in MIX.items()}
            out[cc]["electricity"] = {"from": years[0], **{k: v for k, v in rows.items() if any(v)}}
        p = g[[c for c in ("coal_consumption", "oil_consumption", "gas_consumption", "nuclear_consumption", "hydro_consumption", "wind_consumption", "solar_consumption", "other_renewable_consumption", "biofuel_consumption")]].dropna(how="all")
        if len(p) and p.iloc[-1].sum() > 0:
            last = p.iloc[-1]; out[cc]["primary"] = {"year": int(p.index[-1]), **{k.split("_")[0].replace("biofuel", "bio"): sig(v, 3) for k, v in last.items() if v == v and v > 0}}
    # Production, use and reserves of fuels (EIA).
    codes = {"57-1-TBPD": "oil", "26-1-BCM": "gas", "7-1-MT": "coal", "5-2-TBPD": "oiluse", "26-2-BCM": "gasuse", "7-2-MT": "coaluse", "7-6-MST": "coalreserves", "2-12-BKWH": "power", "35-12-BKWH": "geothermal", "38-12-BKWH": "biomass", "2-7-MK": "capacity"}
    eia = {v: {} for v in codes.values()}
    pattern = re.compile(r'\{"series_id":"INTL\.(\d+-\d+)-([A-Z]+)-([A-Z]+)\.A"')
    with zipfile.ZipFile(RAW / "eia/INTL.zip").open("INTL.txt") as f:
        for line in io.TextIOWrapper(f, "utf8"):
            m = pattern.match(line)
            name = codes.get(f"{m[1]}-{m[3]}") if m else None
            cc = ("WLD" if m[2] == "WORL" else ISO2.get(m[2])) if name else None
            if cc:
                eia[name][cc] = {int(y): float(v) for y, v in json.loads(line)["data"] if isinstance(v, (int, float)) and int(y) >= 1980}
    # These four come from the table that the chart shows. In the file of the EIA, South Africa makes a tenth of its wind power and Pakistan an eighth of its solar power.
    for fuel in ("hydro", "nuclear", "wind", "solar"):
        g = d.dropna(subset=[f"{fuel}_electricity"]); eia[fuel] = {}
        for cc, y, v in zip(g.cc, g.year, g[f"{fuel}_electricity"]): eia[fuel].setdefault(cc, {})[int(y)] = v
    for fuel in ("oil", "gas", "coal", "power", "hydro", "nuclear", "wind", "solar", "geothermal", "biomass"):
        now = {cc: latest(s) for cc, s in eia[fuel].items()}
        now = {cc: v for cc, v in now.items() if v and v[1] >= NOW - 3 and v[0] > 0}
        total = now["WLD"][0]; values = [v for cc, (v, _) in now.items() if cc != "WLD"]
        for cc, (v, y) in now.items():
            if cc != "WLD" and v / total > 1e-7:
                out[cc].setdefault("output", {})[fuel] = [sig(v), 1 + sum(o > v for o in values), sig(v / total * 100, 3), y]
    for fuel in ("oil", "gas", "coal"):
        for cc, s in eia[fuel].items():
            if cc != "WLD" and max(s.values(), default=0) > 0:
                first = min(y for y, v in s.items() if v > 0); out[cc].setdefault("history", {})[fuel] = [first, [sig(s.get(y), 3) for y in range(first, max(s) + 1)]]
        for cc, s in eia[fuel + "use"].items():
            got = latest(s)
            if cc != "WLD" and got and got[0] > 0: out[cc].setdefault("use", {})[fuel] = [sig(got[0]), got[1]]
    held = {"coal": {cc: (got[0] * 0.907, got[1]) for cc, s in eia["coalreserves"].items() if cc != "WLD" and (got := latest(s))}, **agencies.reserves()}  # coal: short tons to tonnes
    for fuel, d in held.items():
        total = sum(v for v, _ in d.values())
        for cc, (v, y) in d.items():
            if v > 0: out[cc].setdefault("reserves", {})[fuel] = [sig(v, 3), 1 + sum(o > v for o, _ in d.values()), sig(v / total * 100, 3), y]
    for cc, s in eia["capacity"].items():
        if cc != "WLD" and latest(s): out[cc]["capacity"] = [sig(latest(s)[0], 3), latest(s)[1]]
    return out


# ---------------------------------------------------------------- trade

SECTORS = [("Food and farm products", range(1, 25)), ("Ores and minerals", range(25, 27)), ("Fuels", range(27, 28)), ("Chemicals, medicines and plastics", range(28, 41)), ("Textiles, clothing and leather", [*range(41, 44), *range(50, 68)]),
           ("Metals, gems and glass", range(68, 84)), ("Machinery and electronics", [84, 85, 90, 91, 92]), ("Vehicles, ships and aircraft", range(86, 90)), ("Wood, paper and other goods", [*range(44, 50), *range(93, 100)])]


def trade():
    z = zipfile.ZipFile(RAW / "baci/baci22.zip"); path = WORK / "baci24.parquet"
    if not path.exists():
        name = next(n for n in z.namelist() if "Y2024" in n); z.extract(name, WORK)
        database().execute(f"COPY (SELECT i AS seller, j AS buyer, lpad(k::VARCHAR, 6, '0') AS hs6, v AS value FROM read_csv('{WORK / name}', header=true, types={{'k': 'VARCHAR', 'q': 'VARCHAR'}})) TO '{path}' (FORMAT parquet, COMPRESSION zstd)")
        (WORK / name).unlink()
    codes = pd.read_csv(io.BytesIO(z.read(next(n for n in z.namelist() if "country_codes" in n))), keep_default_na=False)
    cc = {r.country_code: "TW" if r.country_iso3 == "S19" else r.country_iso2 for r in codes.itertuples()}
    sector = {c: i for i, (_, chapters) in enumerate(SECTORS) for c in chapters}
    con = database(); out = {p: {} for p in PLACES}
    for side, me, partner in (("exports", "seller", "buyer"), ("imports", "buyer", "seller")):
        goods = con.execute(f"SELECT {me} AS me, left(hs6, 4) AS h, sum(value) AS v FROM '{path}' GROUP BY ALL").df()
        friends = con.execute(f"SELECT {me} AS me, {partner} AS other, sum(value) AS v FROM '{path}' GROUP BY ALL").df()
        world = goods.groupby("h").v.sum()
        for code, g in goods.groupby("me"):
            p = cc.get(code)
            if p not in PLACES:
                continue
            total = g.v.sum(); top = g.nlargest(14, "v"); parts = [0.0] * len(SECTORS)
            for h, v in zip(g.h, g.v): parts[sector.get(int(h[:2]), 8)] += v
            f = friends[friends.me == code].copy(); f["cc"] = f.other.map(cc); f = f[f.cc.isin(PLACES)].nlargest(14, "v")
            out[p][side] = {"total": sig(total * 1000), "sectors": [sig(x / total * 100, 3) for x in parts], "goods": [[HS4.get(h, h), sig(v * 1000), sig(v / total * 100, 3), sig(v / world[h] * 100, 3)] for h, v in zip(top.h, top.v)],
                            "partners": [[c, sig(v * 1000), sig(v / total * 100, 3)] for c, v in zip(f.cc, f.v)]}
    return out


# ---------------------------------------------------------------- climate, highlights

def climate(stats, units):
    d = {k: json.loads((RAW / f"cckp/{k}.json").read_text())["data"] for k in ("tas", "pr", "tasmin", "tasmax")}
    out = {}
    for cc in PLACES:
        got = {k: next((d[k].get(c) for c in (ISO3.get(cc), {"XK": "XKX", "PS": "PSE"}.get(cc)) if c and d[k].get(c)), None) for k in d}
        rec = {k: [sig(float(v), 3) for _, v in sorted(got[k].items())] for k in got if isinstance(got[k], dict) and all(isinstance(v, (int, float)) for v in got[k].values())}
        if "tas" not in rec or "pr" not in rec:
            parts = [(stats[key], km2) for key, km2 in units.get(cc, [(cc, 1)]) if stats.get(key, {}).get("tas")]
            if not parts:
                continue
            weight = sum(w for _, w in parts)
            rec = {k: [sig(sum(s[k][m] * w for s, w in parts) / weight, 3) for m in range(12)] for k in ("tas", "pr")} | {"src": "chelsa"}
        out[cc] = rec
    return out


NOTABLE = {"Maize", "Rice", "Wheat", "Barley", "Sorghum", "Millet", "Oats", "Rye", "Quinoa", "Cassava", "Potatoes", "Sweet potatoes", "Yams", "Taro", "Sugar cane", "Sugar beet", "Soya beans", "Oil palm fruit", "Coconuts", "Peanuts", "Rapeseed", "Sunflower seed", "Olives", "Sesame", "Linseed", "Cotton", "Jute", "Flax", "Sisal", "Coffee", "Cocoa beans", "Tea leaves", "Maté", "Tobacco",
           "Natural rubber", "Hops", "Dry beans", "Chickpeas", "Lentils", "Dry peas", "Cowpeas", "Bananas", "Plantains", "Oranges", "Mandarins", "Lemons and limes", "Grapefruit", "Apples", "Pears", "Grapes", "Watermelons", "Mangoes", "Pineapples", "Papayas", "Avocados", "Dates", "Figs", "Peaches", "Plums", "Apricots", "Cherries", "Strawberries", "Raspberries", "Blueberries", "Cranberries",
           "Kiwi fruit", "Tomatoes", "Onions", "Garlic", "Cabbages", "Carrots and turnips", "Mushrooms", "Asparagus", "Almonds", "Walnuts", "Hazelnuts", "Pistachios", "Cashew nuts", "Brazil nuts", "Shea nuts", "Kola nuts", "Pepper", "Ginger", "Vanilla", "Cloves", "Cinnamon", "Nutmeg and cardamom", "Seed spices", "Abaca", "Saffron", "Carob", "Fonio"}
POWER = {"oil": "Crude oil", "gas": "Natural gas", "coal": "Coal", "hydro": "Hydropower", "nuclear": "Nuclear power", "wind": "Wind power", "solar": "Solar power", "geothermal": "Geothermal power"}


def highlights(farm, mines, fuel):
    """What a place makes that matters in the world: [kind, name, rank, share of the world]."""
    found = [["farm", n, rank, share] for n, _, rank, share, *_ in farm["crops"] if n in NOTABLE] + [["farm", n, rank, share] for n, _, rank, share, *_ in farm["animals"] if n in ("Wool", "Honey", "Cow's milk", "Buffalo milk", "Beef", "Pork", "Chicken", "Lamb and mutton", "Hen eggs")]
    found += [["mine", key, rank, share] for key, _, _, v, rank, share, *_ in mines if v and key not in ("lime", "gypsum", "salt")] + [["energy", POWER[k], v[1], v[2]] for k, v in fuel.get("output", {}).items() if k in POWER]
    found = [f for f in found if f[2] <= 40 and (f[3] or 0) >= 0.05]
    return sorted(found, key=lambda f: -(f[3] or 0) / f[2] ** 0.6)[:14]


def main():
    from sites import NAMES
    names = NAMES | {fold(k): v for k, v in {"Korea, North": "KP", "Korea, Republic of": "KR", "Burma": "MM", "The Bahamas": "BS", "Côte d’Ivoire": "CI", "Congo (Kinshasa)": "CD", "Kyrgyzstan": "KG"}.items()}
    un, pyramids = population(); data, other = statistics(un, facts.settlers()); now = ranks(data); print("statistics", len(data), flush=True)
    told, homes, farm, (mines, totals), fuel, goods = facts.collect(), agencies.living(), farming(), minerals(names), energy(), trade()
    units = {}
    for u in pd.read_parquet(WORK / "units.parquet", columns=["cc", "key", "km2"]).itertuples(): units.setdefault(u.cc, []).append((u.key, u.km2))
    weather = climate(json.loads((WORK / "stats.json").read_text()), units)
    for cc, place in PLACES.items():
        rec = {"cc": cc, "facts": told[cc][0], "texts": told[cc][1], "now": {}, "series": {}}
        for key, d in data.items():
            if cc not in now[key]:
                continue
            v, y, rank, of = now[key][cc]; digits = 6 if key in ("pop", "area", "labour") else 5
            rec["now"][key] = [sig(v, digits), y, rank, of] + ([other[(key, cc)]] if (key, cc) in other else [])
            years = sorted(d[cc])
            if len(years) > 1:
                rec["series"][key] = [years[0], [sig(d[cc].get(y), 4) for y in range(years[0], years[-1] + 1)]]
        if cc in un["TPopulation1July"]:
            s = un["TPopulation1July"][cc]; rec["people"] = {"from": 1950, "total": [sig(s.get(y), 4) for y in range(1950, 2101)], "pyramid": pyramids[cc]}
        for key, block in (("living", homes), ("climate", weather), ("farm", farm), ("minerals", mines), ("energy", fuel), ("trade", goods)):
            if block.get(cc) and (key != "farm" or any(block[cc].values())): rec[key] = block[cc]
        rec["leads"] = highlights(farm[cc], mines[cc], fuel.get(cc, {}))
        write_json(OUT / f"profile/{cc}.json", curly(rec))
    for key, d in data.items():
        write_json(OUT / f"world/{key}.json", {"v": {cc: [min(s), [sig(s.get(y), 4) for y in range(min(s), max(s) + 1)]] for cc, s in sorted(d.items())}, "src": {cc: o for (k, cc), o in other.items() if k == key}})
    table = {k: {"subject": s, "section": sec, "label": label, "pre": pre, "suf": suf, "style": style, "dec": dec, "src": src, "code": code.lstrip("-"), **({"around": 0} if code.startswith("-") else {}), **({"until": IMF_LAST} if src == "imf" else {})} for k, (s, sec, label, pre, suf, style, dec, src, code, _) in T.items()}
    read, listed = (time.strftime("%B %Y", time.localtime((RAW / name).stat().st_mtime)) for name in ("wiki/boxes.json", "unesco/whc.json"))  # when Wikipedia and the World Heritage List were read
    write_json(REPO / "src/data/indicators.json", {"sources": SOURCES, "forecastAfter": NOW, "read": read, "heritage": listed, "table": table, "sectors": [n for n, _ in SECTORS]})
    (WORK / "totals.json").write_text(json.dumps(totals))
    print("written", len(PLACES), "profiles and", len(data), "world tables")


if __name__ == "__main__":
    main()
