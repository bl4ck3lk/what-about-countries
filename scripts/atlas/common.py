"""Paths, place list and small helpers shared by the atlas build steps."""
import json
import os
import re
import unicodedata
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
CACHE = Path(os.environ.get("ATLAS_CACHE", REPO / ".atlas-cache"))
RAW = CACHE / "raw"
WORK = CACHE / "work"
OUT = REPO / "public/data/atlas"

OVERTURE = "2026-12-16.0"

PLACES = {p["iso2"]: p for p in json.loads((REPO / "src/data/places.json").read_text())}

# The source draws these places with few points, or counts sea as land. Their coast comes from the detailed coastline.
FINE_COAST = "AE AI AS AW AX BH BL BQ BS BV CC CK CW CY FJ FK GI GS GU HK HM IO KI KW MC MF MO MP NF NU NZ PM PN PW SB SC SG SH SJ SO SX TF TK TO TV UM VI VU".split()
# Single regions that include the sea, by their name in the source.
SEA_INSIDE = {
    "AU": ["Jervis Bay Territory"], "BN": ["Temburong District"], "IE": ["County Clare", "County Limerick"], "LV": ["Liepāja"],
    "MR": ["Nouakchott-Ouest Region", "Nouakchott-Sud Region"], "NL": ["Groningen", "South Holland"], "NO": ["Akershus", "Oslo"], "PT": ["Setúbal"],
    "SN": ["Dakar Region"], "TW": ["Changhua County", "Chiayi County"],
}


def outlines(name, cc):
    """The rows of one place from "units" (its regions) or "countries". The files hold a few rows in each part, so a step can go through
    all places with the memory for one. All outlines together need several GB."""
    import geopandas as gpd
    return gpd.read_parquet(WORK / f"{name}.parquet", filters=[("cc", "==", cc)]).reset_index(drop=True)


def database():
    """A DuckDB connection that writes to disk above 3 GB. On its own it takes up to 80% of the memory of the computer."""
    import duckdb
    con = duckdb.connect(); con.execute(f"SET memory_limit='3GB'; SET temp_directory='{WORK / 'duckdb'}'")
    return con


def each(work, items):
    """Does the work for one item after the other. JOBS=3 starts three processes. Each one can need 2 GB, so the default is one."""
    jobs = int(os.environ.get("JOBS", 1))
    if jobs == 1:
        yield from map(work, items)
        return
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(jobs) as pool:
        yield from pool.map(work, items)


def iso3():
    """ISO 3166 two-letter code -> three-letter code, from GeoNames (Kosovo has the World Bank code XKX)."""
    rows = [r.split("\t") for r in (RAW / "geonames/countryInfo.txt").read_text().splitlines() if r and not r.startswith("#")]
    return {r[0]: r[1] for r in rows if r[0] in PLACES} | {"XK": "XKX"}


def fold(text):
    """Lower-case ASCII form used to match names from different sources."""
    text = unicodedata.normalize("NFKD", text.replace("ı", "i").replace("ß", "ss").replace("ø", "o").replace("đ", "d").replace("ł", "l").replace("ʻ", "").replace("’", "'"))
    text = "".join(c for c in text if not unicodedata.combining(c)).lower()
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def slug(text):
    return fold(text).replace(" ", "-") or "x"


def neat(text):
    """Text without small slips of its source: 'a town ,near the coast', 'Axum ( ) is', 'Sumqayit;; is'."""
    text = re.sub(r"\s*\([\s,;]*\)", "", text or "")
    text = re.sub(r"\b(in|of) ,\s*", r"\1 ", re.sub(r"\s*;{2,}", ",", re.sub(r"\s+\.(?=[a-z])", " ", text)))
    return re.sub(r"\s+", " ", re.sub(r"\s+([,;])\s*(?=\w)", r"\1 ", text)).strip()


def curly(value):
    """A text, or every text of a record, as in print: l’Aquila, workers’ party, “New World”, 450 km², no space before a comma."""
    if isinstance(value, dict):
        return {k: curly(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [curly(v) for v in value]
    if not isinstance(value, str):
        return value
    value = marks(value) if "'" in value or '"' in value else value
    value = re.sub(r"(?:(?<=\d )|(?<=per ))(k?m)([23])(?![\w²³])", lambda m: m[1] + "²³"[int(m[2]) - 2], value)
    value = re.sub(r"((?<!\w)‘|[“(]) +(?=\w)", r"\1", value)  # not after the letter ‘ in "Mazāri‘ al ‘Abdalī"
    value = re.sub(r"(?<=\w) +(?=[”)]|[,.:](?:\s|$))", "", value)
    return re.sub(r", *(?=\.(?:\s|$))", "", value)


def marks(value):
    """Straight apostrophes and quotation marks become curly ones."""
    value = re.sub(r"(?<=[^\W\d_])'(?=[^\W\d_])|(?<=\d)'(?=s\b)", "’", value)
    value = re.sub(r"(?<![\w'’])\"([^\"]{1,300})\"(?!\w)", r"“\1”", value)
    value = re.sub(r"(?<![\w'’])'([^'\n]{1,120})'(?!\w)", r"‘\1’", value)
    # What is left has no partner: the end of "K’iche’", the start of "’Ata", a quotation that goes on. Minutes and seconds of an angle stay.
    value = re.sub(r"(?<=[^\W\d_])'(?!\w)|(?<![\w°'’])'(?=[^\W\d_])", "’", value)
    return re.sub(r'(?<=[^\W\d_.,!?’])"(?!\w)', "”", re.sub(r'(?<![\w°\'"’])"(?=\w)', "“", value))


LEGAL = re.compile(r"\b(?:s\.r\.o|a\.s|s\.p|d\.o\.o|S\.p\.A|S\.A)\b\.?")
SHORT = {"AND", "THE", "OF", "KA", "JET", "MET", "MAC", "GEN", "RED", "OLD", "NEW", "BIG", "LO", "INC", "LTD", "CORP", "CO"}
KEEP = {"BASF", "SSAB", "MOIL", "EOOD", "MKPAO"}


def calm(name):
    """'OHIO COUNTY COAL RESOURCES, INC.' -> 'Ohio County Coal Resources, Inc.' Other names, and names of one short word, stay."""
    name = re.sub(r"(?<=\d)(?:ST|ND|RD|TH)\b", lambda m: m[0].lower(), (name or "").strip())
    words = re.findall(r"(?<!\w)[^\W\d_]+", LEGAL.sub("", name))
    change = {w for w in words if w not in KEEP and (w in SHORT or len(w) > 3 and re.search("[AEIOUY]", w))}
    if not words or any(not w.isupper() for w in words) or not (len(change - {"INC", "LTD", "CORP", "CO"}) > 1 or any(len(w) > 7 for w in change)):
        return name or None
    small = {"AND": "and", "THE": "the", "OF": "of", "KA": "ka"}
    return re.sub(r"(?<!\w)(?<!\.)[^\W\d_]+", lambda m: small.get(m[0], m[0].capitalize()) if m[0] in change else m[0], name)


def trimmed(row):
    """Drop empty values from the end of a list."""
    while row and row[-1] in (None, ""):
        row.pop()
    return row


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n")
