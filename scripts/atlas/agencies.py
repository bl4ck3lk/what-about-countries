"""Country tables of the United Nations, its refugee agency, the INFORM Risk Index and the V-Dem Institute."""
import json
import re
import xml.etree.ElementTree as ET

import pandas as pd

from common import PLACES, RAW, fold, iso3
from sites import NAMES

# Names that only the tables of the United Nations use.
UN_NAMES = {fold(k): v for k, v in {
    "Bolivia (Plurinational State of)": "BO", "Brunei Darussalam": "BN", "China, Hong Kong SAR": "HK", "China, Macao SAR": "MO", "Congo": "CG", "Democratic People's Republic of Korea": "KP",
    "Falkland Islands (Malvinas)": "FK", "Holy See": "VA", "Iran (Islamic Republic of)": "IR", "Lao People's Democratic Republic": "LA", "Micronesia (Federated States of)": "FM", "Netherlands (Kingdom of the)": "NL",
    "Pitcairn": "PN", "Republic of Moldova": "MD", "Republic of South Sudan": "SS", "Russian Federation": "RU", "Saint Helena ex. dep.": "SH", "Saint-Martin (French part)": "MF", "Sint Maarten (Dutch part)": "SX",
    "State of Palestine": "PS", "Svalbard and Jan Mayen Islands": "SJ", "Syrian Arab Republic": "SY", "TFYR of Macedonia": "MK", "Türkiye": "TR", "United Kingdom of Great Britain and Northern Ireland": "GB",
    "United Republic of Tanzania": "TZ", "United States Virgin Islands": "VI", "Venezuela (Bolivarian Republic of)": "VE", "Viet Nam": "VN", "Wallis and Futuna Islands": "WF",
}.items()}
M49 = {int(r.split("\t")[2]): r.split("\t")[0] for r in (RAW / "geonames/countryInfo.txt").read_text().splitlines() if r and not r.startswith("#")} | {412: "XK"} if (RAW / "geonames/countryInfo.txt").exists() else {}


def un_place(name):
    """The ISO code for a country name in the tables of the United Nations. They mark notes with a digit and add the French name."""
    name = fold(re.sub(r"[\d,]+$", "", name.split(" - ")[0]).strip())
    return UN_NAMES.get(name) or NAMES.get(name)


def headcount():
    """{cc: {year: people}} from the World Population Prospects."""
    d = pd.read_csv(RAW / "wpp/demo.csv.gz", usecols=["ISO2_code", "Time", "TPopulation1July"], keep_default_na=False, na_values=[""], low_memory=False)
    d = d[d.ISO2_code.isin(PLACES) & d.TPopulation1July.notna()]
    return {cc: dict(zip(g.Time.astype(int), g.TPopulation1July * 1000)) for cc, g in d.groupby("ISO2_code")}


def areas():
    """{cc: km²}: the total area with inland waters in the Demographic Yearbook."""
    ns = "{urn:schemas-microsoft-com:office:spreadsheet}"; out, place, islands = {}, None, []
    for row in ET.parse(RAW / "un/yearbook_table03.xml").getroot().find(f".//{ns}Worksheet[@{ns}Name='Data']").iter(f"{ns}Row"):
        cells, at = {}, 0
        for cell in row.findall(f"{ns}Cell"):
            at = int(cell.get(f"{ns}Index", at + 1)); data = cell.find(f"{ns}Data"); text = "".join(data.itertext()).strip() if data is not None else ""
            if text: cells[at - 1] = text
        first = cells.get(0, "")
        if len(cells) == 1 and first:
            place = first
        area = cells.get(14, "").replace(" ", "").replace(",", "")
        if place and re.fullmatch(r"\d+(?:\.\d+)?", area) and float(area) > 0:
            name = place.lstrip(": ")
            if name.startswith(("Saint Helena", "Ascension", "Tristan da Cunha")): islands.append((name, float(area)))
            elif (cc := un_place(name)) in PLACES: out[cc] = float(area)
    if islands: out["SH"] = sum(dict(islands).values())
    return out


def accounts():
    """National accounts in US dollars: {indicator of the atlas: {cc: {year: value}}}. The sectors are shares of the gross domestic product."""
    def read(name):
        d = pd.read_excel(RAW / f"un/{name}.xlsx", header=2); d["cc"] = d.CountryID.map(M49)
        return d[d.cc.isin(PLACES)], [y for y in d.columns if str(y).isdigit()]

    def series(rows, years, scale=1.0):
        return {r["cc"]: {int(y): float(r[y]) * scale for y in years if pd.notna(r[y])} for _, r in rows.iterrows()}

    gdp, years = read("gdp"); names = gdp.IndicatorName.str.strip(); whole = series(gdp[names == "Gross Domestic Product (GDP)"], years); out = {"gdp": whole}
    parts = {"agri": ["(ISIC A-B)"], "industry": ["(ISIC C-E)", "(ISIC F)"], "manufacturing": ["(ISIC D)"], "services": ["(ISIC G-H)", "(ISIC I)", "(ISIC J-P)"]}
    for key, wanted in parts.items():
        found = [series(gdp[names.str.contains(w, regex=False)], years) for w in wanted]
        out[key] = {cc: got for cc, all_ in whole.items() if (got := {y: sum(f[cc][y] for f in found) / v * 100 for y, v in all_.items() if v and all(y in f.get(cc, {}) for f in found)})}
    person, years = read("gdp_person"); out["gdppc"] = series(person, years)
    growth, years = read("growth"); out["growth"] = series(growth[growth.IndicatorName.str.strip() == "Gross Domestic Product (GDP)"], years)
    return out


def living():
    """{cc: {year: [cities, towns, rural areas]}} in per cent of the people, by one definition for the whole world."""
    out, years = {}, (1950, 1975, 2000, 2025, 2050)
    for i, sheet in enumerate(("Cities", "Towns", "Rural")):
        d = pd.read_excel(RAW / "un/settlements.xlsx", sheet_name=sheet, keep_default_na=False)
        d["cc"] = d.LocID.map({**M49, 900: "WLD"})
        for _, r in d[d.cc.isin([*PLACES, "WLD"])].iterrows():
            for y in years: out.setdefault(r["cc"], {}).setdefault(y, [None] * 3)[i] = round(float(r[str(y)] if str(y) in r else r[y]), 1)
    return out


HAZARDS = {"Earthquake": "Earthquakes", "River Flood": "River floods", "Tsunami": "Tsunamis", "Tropical Cyclone": "Tropical storms", "Coastal flood": "Coastal floods", "Drought": "Droughts", "Epidemic": "Epidemics"}


def hazards():
    """{cc: [[hazard, score from 0 to 10], …]}, the highest score first."""
    d = pd.read_excel(RAW / "inform/risk2025.xlsx", sheet_name="INFORM Risk 2025 (a-z)", header=None); head = [str(x).strip() for x in d.iloc[1]]; three = {v: k for k, v in iso3().items()} | {"KSV": "XK", "XKX": "XK", "PSE": "PS"}
    at, out = {name: next(i for i, h in enumerate(head) if h.lower().startswith(key.lower())) for key, name in HAZARDS.items()}, {}
    for row in d.iloc[3:].itertuples(index=False):
        if (cc := three.get(str(row[1]).strip())) in PLACES:
            out[cc] = sorted(([name, round(float(row[i]), 1)] for name, i in at.items() if isinstance(row[i], (int, float)) and row[i] == row[i]), key=lambda h: -h[1])
    return out


def uprooted():
    """Refugees from abroad and people displaced inside the country: {"refugees" | "displaced": {cc: {year: people}}}."""
    out, three = {"refugees": {}, "displaced": {}}, {v: k for k, v in iso3().items()} | {"XKX": "XK", "PSE": "PS"}
    for r in json.loads((RAW / "unhcr/population.json").read_text())["items"]:
        cc = three.get(r["coa_iso"])
        for key, field in (("refugees", "refugees"), ("displaced", "idps")):
            if cc in PLACES and str(r[field]).isdigit(): out[key].setdefault(cc, {})[int(r["year"])] = int(r[field])
    return out


def regimes():
    """{cc: [kind of political regime, year]}: the latest classification by the V-Dem Institute."""
    d = pd.read_csv(RAW / "owid/regime.csv"); three = {v: k for k, v in iso3().items()} | {"OWID_KOS": "XK"}
    d = d[d.code.isin(three) & (d.year == d.year.max())]
    return {three[r.code]: [r.regime_row_owid, int(r.year)] for r in d.itertuples() if three[r.code] in PLACES}


def reserves():
    """Proved reserves: {"oil": {cc: (million barrels, year)}, "gas": {cc: (billion m³, year)}}."""
    out, three = {}, {v: k for k, v in iso3().items()} | {"OWID_KOS": "XK"}
    for fuel, scale in (("oil", 6.2898 / 1e6), ("gas", 1e-9)):
        d = pd.read_csv(RAW / f"owid/{fuel}_reserves.csv"); value = next(c for c in d.columns if c.endswith("_m3")); d = d[d.code.isin(three) & d[value].notna()].sort_values("year").groupby("code").tail(1)
        out[fuel] = {three[c]: (float(v) * scale, int(y)) for c, v, y in zip(d.code, d[value], d.year) if v > 0 and y >= 2010 and three[c] in PLACES}
    return out


if __name__ == "__main__":
    a = accounts(); print({k: (len(v), max(max(s) for s in v.values())) for k, v in a.items()}); print("CU", {k: {y: round(x, 1) for y, x in v.get("CU", {}).items() if y > 2021} for k, v in a.items()})
    l = living(); print("living", len(l), sorted(set(PLACES) - set(l)), l["BR"], l["WLD"], l["VA"]); h = hazards(); print("hazards", len(h), sorted(set(PLACES) - set(h))[:80], h["JP"], h["PH"], h["CH"])
    u = uprooted(); print("uprooted", {k: (len(v), sorted(((c, s[max(s)], max(s)) for c, s in v.items()), key=lambda r: -r[1])[:8]) for k, v in u.items()}); r = reserves(); print("reserves", {k: (len(v), sorted(v.items(), key=lambda x: -x[1][0])[:5]) for k, v in r.items()})
    got = areas(); measured = pd.read_parquet(RAW.parent / "work/countries.parquet", columns=["cc", "km2"]).set_index("cc").km2
    print(len(got), "without a UN area:", sorted(set(PLACES) - set(got)))
    for cc in sorted(got, key=lambda c: -abs(got[c] / measured[c] - 1)):
        if abs(got[cc] / measured[cc] - 1) > 0.02: print(cc, PLACES[cc].get("name"), "UN", got[cc], "measured", round(float(measured[cc]), 2), f"{(got[cc] / measured[cc] - 1) * 100:+.1f}%")
