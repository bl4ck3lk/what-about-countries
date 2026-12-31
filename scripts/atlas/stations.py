"""Reads the lists of power stations: OpenStreetMap, the official list of the United States and the 2021 database.

Every list gives rows {n: name, fuel, mw, at: (lng, lat)}. Names are cut to the part that identifies the station:
"Centrale nucléaire de Gravelines" -> "Gravelines", because the atlas shows the fuel next to the name.
"""
import collections
import json
import re
import zipfile

import pandas as pd
from rapidfuzz import fuzz

from common import PLACES, RAW, WORK, fold, iso3
from links import distance
from wiki import entities

SOURCES = {"coal": "Coal", "lignite": "Coal", "brown_coal": "Coal", "gas": "Gas", "natural_gas": "Gas", "lng": "Gas", "coal gas": "Gas", "methane": "Gas", "blast furnace gas": "Gas", "oil": "Oil", "diesel": "Oil", "fuel_oil": "Oil", "petroleum coke": "Oil", "nuclear": "Nuclear", "hydro": "Hydro", "water": "Hydro", "tidal": "Hydro", "wave": "Hydro",
           "wind": "Wind", "solar": "Solar", "biomass": "Biomass", "biogas": "Biomass", "biofuel": "Biomass", "wood": "Biomass", "landfill_gas": "Biomass", "waste": "Waste", "geothermal": "Geothermal", "peat": "Other", "oil_shale": "Other", "waste_heat": "Other", "steam": "Other"}
# Corrections to entries of OpenStreetMap, by its id or by the Wikidata id. None: no working station. mw 0: the capacity
# in the entry cannot be right and the right one is not known.
FIXES = {
    # planned or being built
    "w1366235894": None,  # Caculo Cabaça
    "w880625927": None,  # Akkuyu: first electricity expected in 2027
    "w1374645274": None,  # Dasu
    "w1549168646": None,  # Jizzakh, nuclear
    "w1353362513": None,  # Kambarata-1
    "w1347997568": None,  # Lianjiang, nuclear
    "w446260467": None,  # Gilgel Gibe V
    # closed for good
    "w103783431": None, "Q838816": None,  # Fukushima I and II
    "Q1331046": None,  # Monju
    "w933948968": None,  # Oi, oil
    "w15642023": None, "w171506467": None, "w93172457": None,  # Kardia, Amyntaio, Ptolemais
    "w28346040": None,  # Dětmarovice
    "w31289685": None,  # Dürnrohr
    "w236712763": None,  # Suomenoja
    "w231258311": None,  # Talcher
    "r11932702": None, "w1085380566": None, "w940602493": None,  # Mintia, Brăila, Borzești
    "n7979139377": None,  # Kafue Gorge a second time
    "w514718570": None,  # reactors for research only
    # a part of the station works
    "Q1739399": {"mw": 1039},  # Doel 4
    "Q1739481": {"mw": 1038},  # Tihange 3
    "Q85817090": {"mw": 2424},  # Zhangzhou 1 and 2
    "w572748372": {"mw": 1260},  # Rogun: two of six units
    "Q1629859": {"mw": 2595},  # Drax burns only biomass now
    "Q4210760": {"mw": 120},  # Kambarata-2: one of three units
    "Q1633906": {"mw": 2360}, "Q1513575": {"mw": 2360}, "Q1067623": {"mw": 1650}, "Q1201465": {"mw": 890},  # Ōi, Genkai, Onagawa and Ikata without the reactors that are given up
    # wrong capacity, fuel or name
    "r12112609": {"mw": 5150}, "w522803086": {"mw": 120}, "w886778582": {"mw": 0}, "w1316462781": {"mw": 0}, "w1368995583": {"mw": 0},
    "w1414584010": {"mw": 0}, "w1519513492": {"mw": 0}, "w1395911511": {"mw": 0}, "w1052858580": {"mw": 0},
    "Q795104": {"n": "Bruce"}, "Q946058": {"n": "Metsamor"}, "Q2639309": {"n": "Astravets"}, "Q82404": {"n": "Chashma"},
    "w753793100": {"n": "Empalme I & II"}, "r11748234": {"n": "Governador José Richa"},
    "Q3379438": {"n": "Kremenchuk"}, "Q11982263": {"n": "Kryvyi Rih"}, "Q3443767": {"n": "Sloviansk"}, "Q3443779": {"n": "Kyiv"},
    "w1428221503": {"fuel": "Gas", "n": "Ghadir Lamerd"}, "r19755638": {"fuel": "Gas"},
    "w1315379794": {"n": "Guayepo I & II"}, "w1366377718": {"n": "Mohammed bin Rashid Al Maktoum, phase 6"},
    "w192095882": {"n": "Coloane"}, "w1105678337": {"n": "Daguan No. 2 (Minghu)"}, "w292500014": {"n": "Dajia River"},
    "w1528457905": {"n": "Shidao Bay (Guohe One)"}, "w1528435632": {"n": "Shidao Bay (HTR-PM)"},
    "w1062311236": {"n": "Waigaoqiao No. 3"}, "w1447171020": {"n": "Beilun"}, "w1062976222": {"n": "Ligang"},
    "w1236559645": {"n": "Zhengning"}, "w1448134649": {"n": "Binhai Port"}, "w1449700560": {"n": "Boxing"},
    "w884641937": {"n": "Muju"}, "w246750093": {"n": "Shiroyama"}, "w619569840": {"n": "JFE Ogishima"}, "w1148368554": {"n": "Nakoso IGCC"}, "w640622567": {"n": "Kyogoku"}, "w414985496": {"n": "Takami"},
}
GONE = re.compile(r"(?:^|\| )(?:ex|former|old|旧)\b|\b(?:proposed|planned|under construction|defunct|decommissioned|demolished|disused|closed|cerrada|stillgelegt)\b", re.I)
STORES = {"battery", "flywheel", "compressed_air"}
BURNED = {"Coal", "Gas", "Oil", "Thermal", "Biomass", "Other", "Waste"}
UNITS = {"gw": 1000, "mw": 1, "mva": 1, "kw": 1e-3, "w": 1e-6}
CYRILLIC = dict(zip("абвгдеёжзийклмнопрстуфхцчшщъыьэюяіїєґўјљњћђџѓќѕ", "a b v g d e yo zh z i y k l m n o p r s t u f kh ts ch sh shch _ y _ e yu ya i i ye g w j lj nj ć đ dž gj kj dz".replace("_", "|").split()))
CYRILLIC = {k: v.replace("|", "") for k, v in CYRILLIC.items()}
GREEK = dict(zip("αβγδεζηθικλμνξοπρσςτυφχψωάέήίόύώϊϋ", "a v g d e z i th i k l m n x o p r s s t y f ch ps o a e i i o y o i y".split()))
LOCAL = {"UA": {"г": "h", "и": "y"}, "BG": {"щ": "sht", "ъ": "a", "х": "h"}, "RS": {"ж": "ž", "ч": "č", "ш": "š", "ц": "c", "х": "h"}, "MK": {"ж": "ž", "ч": "č", "ш": "š", "ц": "c", "х": "h"}, "BA": {"ж": "ž", "ч": "č", "ш": "š", "ц": "c", "х": "h"}, "MN": {"ө": "ö", "ү": "ü", "х": "kh"}, "KZ": {"қ": "q", "ң": "ng", "ғ": "gh", "ү": "ü", "ұ": "u", "ө": "ö", "ә": "ä", "һ": "h"}, "KG": {"ң": "ng", "ү": "ü", "ө": "ö"}}
LATIN = re.compile(r"[ -\u024f\u1e00-\u1eff’‘–—“”]+$")

LINK = r"(?:de la|de los|de las|de les|de l['’]|dell['’]|della|delle|dello|degli|del|dels|dei|di|des|de|du|do|da|dos|das|d['’]|i|e|la|el|the|of)"
KIND = r"(?:hidro-?el[eéè]ctric[ao]|hidrel[eé]tric[ao]|hidroel[eé]tric[ao]|hydro-?[ée]lectrique|idro-?elettrica|nuclear|nucl[ée]aire|nucleare|t[eé]rmic[ao]|thermique|termo-?el[eé]ctric[ao]|termo?el[eé]tric[ao]|thermo-?[ée]lectrique|termoelettrica|termosolar|e[oóò]lic[ao]|[ée]olien(?:ne)?|solar(?:es)?|solaire|solare|foto-?volt[aáà]ic[ao]|photovolta[iï]que|fotovoltaico|geot[eé]rmic[ao]|g[ée]othermique|geotermica|[ée]lectrique|el[eé]ctrica|el[eé]trica|elettrica|turbog[aá]s|de ciclo combinado|ciclo combinado|a ciclo combinato|[àa] cycle combin[ée]|combin[ée]e?|[àa] gas|[àa] charbon|au gaz|de pasada|de bombeo|reversible|de biomasa|de biomassa|mar[eé]motrice|en mer|marina|offshore|nuclearoelectric[aă]|hidroelectric[aă]|termoelectric[aă]|eolian[aă]?|fotovoltaic)"
ROMANCE = re.compile(rf"^(?:(?:mini|micro)?-?(?:central|centrale|centrala|usina|usine|geot[eé]r?moel[eé]ctrica|sub-?parque|sub-?parc|barrage|barragem|presa|represa|embalse|planta|complexo|complejo|conjunto|parque|parc|parcul|parco|impianto|huerto|huerta|granja|campo|ferme|champ|centro|aproveitamento|unidad|pequena central|minicentral|hidrocentrala|termocentrala|hidroel[eé]ctrica|hidrel[eé]trica|termoel[eé]ctrica|termoel[eé]trica|termel[eé]trica|hidrocentrali)(?:\s+{KIND})*|(?:pch|uhe|ute|cgh|ufv|eol|ctcc|cc|psfv?|pfv|psf|chp|che|cte|cne|cet|c\.\s?h\.|c\.\s?t\.|c\.\s?n\.|p\.\s?e\.|pe|ct|ch|cn|cs|fv|pv))\s+(?:{LINK}\s*(?<=['’])|{LINK}\s+)?(?=\S)", re.I)
GERMAN = re.compile(r"^(?i:(?:gemeinschafts|gro(?:ß|ss)|heiz|kern|kohle|braunkohle|steinkohle|gas|erdgas|gud-?|wasser|laufwasser|fluss|pumpspeicher|speicher|wärme|dampf|müllheiz|biomasse|abfall|kavernen|industrie|solar|photovoltaik|sonnen|donau|trianel |gas- und dampf(?:turbinen)?|gasturbinen)*(?:kraftwerke?|(?:pump)?speicherwerk|kraft- und wärmewerk|heizwerk)|(?:offshore-?|bürger)?-?windparks?|offshore|solarpark|solarfeld|solaranlage|photovoltaikanlage|photovoltaikpark|pv-?anlage|pv-?park|pva|pv|energiepark|zonnepark|zonneweide|elektriciteitscentrale|energiecentrale|kerncentrale|warmtekrachtcentrale|spaarbekkencentrale|hkw|mhkw|kw|psw|akw|gud|gtkw)\s+(?=[^\Wa-z_])")
SLAVIC = re.compile(r"^(?i:elektrownia|elektrociepłownia|farma|mała elektrownia|mew|ec|ew|fw|ff|(?:(?:jaderná|vodní|vodná|malá|větrná|veterná|fotovoltaická|fotovoltická|solární|solárna|tepelná|přečerpávací|prečerpávacia|paroplynová|uhelná|atómová|atómové)\s+)*(?:elektrárna|elektráreň|elektrárne|teplárna|tepláreň)|fve|mve|pve|ve|he|te|te-to|rhe|mhe|se|ne|(?:reverzibilna )?hidroelektrana|termoelektrana(?:-toplana)?|(?:mala )?hidroelektrarna|termoelektrarna|vjetroelektrana|vetroelektrana|vjetropark|vetropark|(?:nuklearna|solarna|sunčana) elektrana|sončna elektrarna)(?i:\s+(?:wodna|wiatrowa|słoneczna|fotowoltaiczna|jądrowa|szczytowo-pompowa|gazowa))*\s+(?=[^\Wa-z_])")
ASIAN = re.compile(r"^(?:plt[a-z]{1,3}|pembangkit listrik tenaga \w+|stesen jana(?:kuasa)?(?: elektrik)?(?: hidro)?|(?:nhà máy|trung tâm|cụm)?\s*(?:nhiệt điện|th[uủ][yỷ] điện|điện gió|điện mặt trời|điện)|nhà máy|trang trại điện (?:gió|mặt trời))\s+(?=\S)", re.I)
TURKISH = re.compile(r"\s+(?:baraj[ıi](?:\s+ve)?|ve|hes|res|ges|jes|tes|dgk[cç]s|regülatörü|santral[ıi]|santralleri|hidroelektrik|termik|doğalgaz|doğal gaz|rüzgar|rüzgâr|güneş|jeotermal|biyokütle|biyogaz|nükleer|kombine çevrim|gaz türbinli|enerji|elektrik|güç|üretim|çöp gazı)$", re.I)
NORDIC = re.compile(r"\s+(?:kraftverk|kraftstasjon|kraftværk|(?:vind|vatten|kärn|kjerne|kraftvärme|värme|pump|sol)-?(?:kraftverk|kraftpark|kraftanlegg)|kraftvärmeverk|värmeverk|vindpark|vindmølle ?park|havmølle ?park|solcelle ?park|solpark|energipark)$", re.I)
ENGLISH = re.compile(r",?\s+(?:power|generating|generation|energy|electric(?:ity|al)?|hydro(?:-?electric(?:ity)?)?|hydro-?power|thermal|thermo-?electric|nuclear|atomic|coal(?:-fired)?|gas(?:-fired)?|natural gas|gas turbine|oil(?:-fired)?|diesel|steam|geothermal|biomass|bio-?energy|waste-to-energy|ccgt|ocgt|ccpp|icpp|chp|cogen(?:eration)?|combined[- ]cycle|combined heat and power|ipp|iwpp|tpp|tps|stps|stpp|cccp|hpp|npp|wpp|spp|pumped[- ]storage|storage|run-of-river|offshore|onshore|wind(?:park)?|solar(?:park)?|pv|photovoltaic|csp|ultra|mega|super|plants?|powerplants?|stations?|project|cent(?:er|re)|complex|facility|farms?|parks?|works|power ?house|phase|ltd\.?|limited|llc|l\.l\.c\.|inc\.?|gmbh|ag|s\.?a\.?|co\.?|company|site|hybrid|qes|ies|shes)$", re.I)
COUNTRY = re.compile(r"((?:plant|station|dam|project|project )\)?)\s+(?:Slovakia|Costa Rica|Croatia|Bolivia|Bosnia and Herzegovina|Georgia|Syria|Nicaragua|Panama|Belarus|Macedonia|Nepal|Qatar|Singapore|Jordan|Kyrgyzstan|El Salvador|Afghanistan|Lithuania|Turkmenistan|Bhutan|C[oô]te d['’]?Ivoire|Luxembourg|Venezuela)$", re.I)
WEAK = {"mitte", "sud", "nord", "west", "ost", "nordwest", "zentrum", "alt", "neu", "north", "south", "east", "central", "centro", "norte", "sur", "sul", "new", "old", "the", "no", "unit", "phase", "stage", "block", "main", "city", "i", "ii", "iii", "iv", "v", "a", "b", "c", "d", "one", "two", "three", "big", "green", "de", "del", "san", "santa", "la", "el", "los", "las", "power", "solar", "wind", "hydro", "thermal", "nuclear", "gas", "coal", "steam", "energy", "electric", "generation", "generating", "biomass", "cogeneration", "chp", "plant", "station", "complex", "site", "project", "field", "zone", "part"}
SMALL = set("de del la las los el y e do da dos das di du des le les et und am an der den dem von zu of and the on in sur sous sul sulla alla al d l".split())
SHOUTED = {"VINDH_CHAL": "Vindhyachal", "R_GUNDEM": "Ramagundam", "K_GUDEM": "Kothagudem", "K_KHEDA": "Khaperkheda", "F_BAD": "Faridabad"}


def alike(a, b):
    """How well two station names agree, 0 to 100. Names that differ only in their number are different stations."""
    a, b = fold(a or ""), fold(b or "")
    if min(len(a), len(b)) < 3: return 0
    word = {"i": "1", "ii": "2", "iii": "3", "iv": "4", "v": "5", "one": "1", "two": "2", "three": "3", "a": "1", "b": "2", "c": "3"}
    ours, theirs = ({word.get(w, w) for w in re.findall(r"\d+|[a-z]+", x) if w.isdigit() or w in word} for x in (a, b))
    if ours and theirs and ours != theirs: return 0
    return max(fuzz.token_set_ratio(a, b), fuzz.ratio(a.replace(" ", ""), b.replace(" ", "")))


def usable(name):
    """A name that still says which station it is: at least one word that is not general."""
    words = fold(name).split()
    return any(w not in WEAK and not w.isdigit() and len(w) > 1 for w in words)


def cut(name):
    """'Usina Hidrelétrica de Itaipu' -> 'Itaipu', 'Hornsea 2 Offshore Wind Farm' -> 'Hornsea 2'."""
    name = re.sub(r"\s+", " ", name).strip(" ,;-–*\"")
    name = re.sub(r"^\d+\s*MW\s+(?:PT\.?\s+)?", "", name)
    name = re.sub(r",\s*(?:KSA|UAE|USA)$|\.\.+$|\s+\d[\d.,]*\s*[MGk]W(?:p|h)?$", "", COUNTRY.sub(r"\1", name))
    for pattern in (ROMANCE, GERMAN, SLAVIC, ASIAN):
        rest = pattern.sub("", name, count=1).strip(" ,-–")
        if rest != name and usable(rest):
            name = rest[0].upper() + rest[1:]; break
    for pattern in (TURKISH, NORDIC, ENGLISH):
        while True:
            rest = pattern.sub("", name).strip(" ,-–&")
            if rest == name or not usable(rest) or re.search(r"\b(?:of|and|de|the|at|for)$", rest, re.I): break
            name = rest
    # "Cambambe Hydroelectric Power Plant II" -> "Cambambe II"
    if m := re.fullmatch(r"(.+?)((?:\s+(?:hydro-?electric|hydro|thermal|nuclear|atomic|coal|gas|solar|wind|power|generating|energy|electric))*\s+(?:plant|station|farm|park|project|complex))\s+(?:unit |stage |phase )?([IVX]+|\d|[A-D])", name, re.I):
        if usable(m[1]): name = f"{m[1]} {m[3]}"
    name = re.sub(r"\s*\((?:project|proposed)?\s*\)", "", name, flags=re.I)
    name = re.sub(r"\s*\([^)]{18,}\)$", "", name).strip(' "')
    short = re.split(r"\s*[,;(]|\s+[-–]\s+", name)[0]
    return short if len(name) > 44 and usable(short) else name


def latin(name, cc):
    """'Омская ТЭЦ-5' -> 'Omskaya CHP-5'. None for scripts whose letters do not give the sound."""
    for words, short in ((r"ТЭЦ|ТЕЦ|ТЕ-ТО", "CHP"), (r"ГРЭС|ДРЕС", "GRES"), (r"(?:Плотина |МГ|ГТ|КГ|ПС)?(?:ГЭС|ГЕС|ТЭС|ТЕС|ВЭС|ВЕС|СЭС|СЕС|АЭС|АЕС|ЭС|ВЕЦ|ПАВЕЦ|ФЕЦ|ФтЕЦ)|[Сс]онячна електростанція|[Тт]еплова електростанція|[Гг]ідроелектростанція|Υδροηλεκτρικός [Σσ]ταθμός|Αιολικ[όo] [Ππ]άρκο|Φωτοβολταϊκ[όo] [Ππ]άρκο|ΥΗΣ|ΑΗΣ|ΘΗΣ", " ")):
        name = re.sub(rf"(?<!\w)(?:{words})(?!\w)", short, name)
    letters = {**CYRILLIC, **GREEK, **LOCAL.get(cc, {})}; out = "".join(letters.get(c, letters.get(c.lower(), c).capitalize() if c.lower() in letters else c) for c in name)
    out = re.sub(r"\s+", " ", re.sub(r"[«»„“”\"]", "", out)).strip(" -,")
    return out if LATIN.match(out) and usable(out) else None


def megawatts(text):
    """'850 kW', '12,5 MWp' or '2 x 300 MW' as MW. None when the text holds no capacity."""
    total = 0
    for part in re.split(r"[;+]", text):
        m = re.match(r"\s*~?\s*(?:(\d+)\s*[x×*]\s*)?(\d[\d.,\s]*)\s*([a-zA-Z]*)", part)
        if not m: continue
        digits, unit = re.sub(r"\s", "", m[2]).rstrip(".,"), re.sub(r"(?:p|c|e|el|ac|dc|th)$", "", m[3].lower())
        # A comma is a decimal sign, but "41,100 kW" is 41.1 MW.
        digits = digits.replace(",", "") if unit == "kw" and re.fullmatch(r"\d{1,3}(?:,\d{3})+(?:\.\d+)?", digits) else digits.replace(",", ".")
        try: value = float(digits) * int(m[1] or 1)
        except ValueError: continue
        if not unit: scale = 1 if "." in digits else 1e-6 if value >= 1e5 else 1e-3  # no unit: watts by the rules of OpenStreetMap, often something else
        elif unit in UNITS: scale = UNITS[unit]
        else: continue
        total += value * scale
    return total or None


def calm(name, words):
    """'CASTELLON 4' -> 'Castellón 4': normal case, with the accents that GeoNames uses in the same country."""
    out = []
    for i, w in enumerate(re.split(r"([\s\-/(),.&]+)", name)):
        low = fold(w)
        if not w or i % 2: out.append(w)
        elif re.fullmatch(r"[IVX]+|[A-Z]?\d+[A-Z]?|[^AEIOUYÁÉÍÓÚÄÖÜ]{2,5}", w) or w in ("AES", "EDF", "ENEL", "NTPC", "JSW", "GMR", "APC", "SEC", "UMPP"): out.append(w)
        elif low in SMALL and i: out.append(w.lower())
        else: out.append(words.get(low) or w.capitalize())
    return "".join(out)


def spellings(places):
    """How GeoNames writes each word in a country: {'ES': {'castellon': 'Castellón'}}."""
    g = pd.read_parquet(WORK / "gazetteer.parquet", columns=["name", "cc"]); out = {}
    for cc, names in g[g.cc.isin(places)].groupby("cc")["name"]:
        seen = collections.defaultdict(collections.Counter)
        for name in names:
            for w in re.split(r"[\s\-/(),.&'’]+", name):
                if len(w) > 3 and w[0].isupper() and not w.isupper(): seen[fold(w)][w] += 1
        out[cc] = {k: c.most_common(1)[0][0] for k, c in seen.items() if " " not in k}
    return out


def shouted(name):
    letters = [w for w in re.findall(r"[^\W\d_]+", name) if len(w) > 2]
    return bool(letters) and sum(w.isupper() for w in letters) > len(letters) / 2 and any(len(w) > 4 or re.search("[AEIOU]", w) for w in letters if w.isupper())


def database():
    """Global Power Plant Database: ends in June 2021, for many stations some years before that."""
    p = pd.read_csv(zipfile.ZipFile(RAW / "gppd/gppd.zip").open("global_power_plant_database.csv"), low_memory=False)
    iso, same = {v: k for k, v in iso3().items()}, {"Cogeneration": "Gas", "Petcoke": "Oil", "Wave and Tidal": "Hydro"}
    p["cc"] = p.country.map(lambda c: iso.get(c, {"KOS": "XK"}.get(c)))
    # "Dagestan Branch" is the sum of other rows. Karlshamn burns oil and is listed as a dam.
    p = p[(p.capacity_mw >= 1) & (p.primary_fuel != "Storage") & p.cc.isin(PLACES) & ~p.name.str.contains(r"\bBranch$") & (p.name != "Karlshamn")]
    words, out = spellings(set(p.cc[p.name.map(shouted)])), {}
    for r in p.itertuples():
        name = r.name
        if "Ã" in name: name = name.encode("cp1252", "ignore").decode("utf8", "ignore")
        for old, new in SHOUTED.items(): name = name.replace(old, new.upper())
        name = re.sub(r"^\w+\}\s*|_(?:Coal|Gas)$|''|#|\$+|\bGRUPO\b|\bGR(?= \d)|\(Parte Brasileira\)", " ", name).replace("_", " ").replace("\ufffd", "ß")
        if shouted(name): name = calm(name, words.get(r.cc, {}))
        out.setdefault(r.cc, []).append({"n": cut(name), "fuel": same.get(r.primary_fuel, r.primary_fuel), "mw": r.capacity_mw, "at": (r.longitude, r.latitude), "new": r.commissioning_year >= 2010})
    return out


def united_states():
    """Every generator that works in the United States and Puerto Rico (Form EIA-860M, October 2026). Public domain."""
    fuels = [("Solar", "Solar"), ("Hydro", "Hydro"), ("Petroleum", "Oil"), ("Coal", "Coal"), ("Gas", "Gas"), ("Wind", "Wind"), ("Biomass", "Biomass"), ("Municipal", "Waste"), ("Geothermal", "Geothermal"), ("Nuclear", "Nuclear"), ("All Other", "Other")]
    out = {}
    for cc, sheet in (("US", "Operating"), ("PR", "Operating_PR")):
        g = pd.read_excel(RAW / "eia/generators.xlsx", sheet, header=2)
        g = g[~g.Status.astype(str).str.startswith("(OS)") & g.Latitude.notna()]
        g["fuel"] = g.Technology.map(lambda t: "Biomass" if t == "Landfill Gas" else next((fuel for word, fuel in fuels if word in str(t)), None))
        g["mw"] = pd.to_numeric(g["Net Summer Capacity (MW)"], errors="coerce").fillna(0)
        for (_, fuel), x in g[g.fuel.notna()].groupby(["Plant ID", "fuel"]):
            if x.mw.sum() >= 1: out.setdefault(cc, []).append({"n": cut(x["Plant Name"].iloc[0]), "fuel": fuel, "mw": float(x.mw.sum()), "at": (float(x.Longitude.iloc[0]), float(x.Latitude.iloc[0]))})
    return out


def openstreetmap():
    """Power stations of OpenStreetMap (ODbL). The capacity is None when nobody has entered it."""
    rows = []
    for e in json.loads((RAW / "osm/plants.json").read_text())["elements"]:
        t = e["tags"]; spot = e if "lon" in e else e.get("center")
        kinds = [s.strip() for s in t.get("plant:source", "").lower().split(";")]
        title = " | ".join(t[k] for k in ("name:en", "name", "description") if t.get(k))
        key = f"{e['type'][0]}{e['id']}"; fix = FIXES.get(key, FIXES.get(t.get("wikidata"), {}))
        if not spot or kinds[0] in STORES or fix is None or GONE.search(title): continue
        rows.append({"fix": fix, "names": [t[k] for k in ("name:en", "int_name", "name") if t.get(k)], "q": t.get("wikidata", "").split(";")[0].strip(), "fuel": next((SOURCES[k] for k in kinds if k in SOURCES), None), "mw": megawatts(t.get("plant:output:electricity", "")), "at": (spot["lon"], spot["lat"])})
    shared = collections.Counter(r["q"] for r in rows)
    for r in rows:  # an id that many stations carry is their owner or a programme
        if not re.fullmatch(r"Q\d+", r["q"]) or shared[r["q"]] > 3: r["q"] = None
    known = entities([r["q"] for r in rows if r["q"] and (r["mw"] or 9) >= 5])
    for r in rows:
        label = known.get(r["q"], [None])[0]
        names = [re.sub(r"^Former ", "", n) for n in [r["names"][0] if r["names"] and len(r["names"]) > 1 else None, label, *r["names"]] if n and LATIN.match(n)]
        names = [n for n in names if len(n) < 45] or names
        r["n"] = next((c for c in map(cut, names) if usable(c)), names[0] if names else None)
        if r["n"] and shouted(r["n"]): r["n"] = calm(r["n"], {})
        r["local"] = next((n for n in r.pop("names") if not LATIN.match(n)), None)
        r.update(r.pop("fix"))
    # A research reactor has a heat output, but makes no electricity.
    return [r for r in rows if not (r["fuel"] == "Nuclear" and (r["mw"] or 0) < 100 and re.search(r"reactor|production|issledov", r["n"] or "", re.I))]


def merged(rows):
    """One row for each station: a wind farm often has an outline for the whole and one for each part."""
    kept = []
    grid = collections.defaultdict(list)
    for r in sorted((r for r in rows if r["mw"]), key=lambda r: -r["mw"]):
        cell = (round(r["at"][0] * 5), round(r["at"][1] * 5)); twin = None
        for k in (k for dx in (-1, 0, 1) for dy in (-1, 0, 1) for k in grid[(cell[0] + dx, cell[1] + dy)]):
            if k["fuel"] != r["fuel"]: continue
            km, one, two = distance(k["at"], r["at"]), fold(k["n"] or ""), fold(r["n"] or "")
            stem = re.sub(r"\b(?:\d+|[ivx]+|[a-d])\b", "", one).strip()
            whole = stem == one and one and two.startswith(one) and k["mw"] > 1.2 * r["mw"]  # "Hornsea" holds "Hornsea 1"
            equal, near = abs(k["mw"] / r["mw"] - 1), alike(re.sub(r"\bdam\b", "", one), re.sub(r"\bdam\b", "", two)) >= 85
            if one and one == two and equal < 0.03 or km < 12 and ((one == two and one) or (k["q"] and k["q"] == r["q"]) or whole) or km < 0.4 and equal < 0.03 and (not one or not two or one == two) \
                    or km < 12 and two and not usable(two) and k["mw"] > 2 * r["mw"] or km < 15 and near and equal < (0.12 if r["fuel"] == "Hydro" else 0.02):
                twin = k; break
        if twin: twin["n"] = twin["n"] or r["n"]; continue
        kept.append(r); grid[cell].append(r)
    return kept
