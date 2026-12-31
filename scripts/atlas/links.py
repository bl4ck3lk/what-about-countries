"""Checks of the links from towns and regions to Wikidata.

GeoNames and OpenStreetMap link some towns to an entry about something else: a place of the same name in another
country, the province around the town, a railway station, a footballer. Volunteers also write labels and
descriptions, and some of them are wrong. Nothing from such an entry may reach the atlas.
"""
import math
import re
import unicodedata

from rapidfuzz import fuzz

from common import PLACES, fold, neat

PAGE = re.compile(r"wikimedia|disambiguation|\bduplicate\b|\blist of\b|family name|given name|topics referred", re.I)
OTHER = re.compile(r"\b(?:metro|railway|subway) station\b|\belectoral\b|\bbridge\b|\bmountain pass\b", re.I)
TOWN = re.compile(r"\b(?:cit(?:y|ies)|towns?|villages?|municipalit(?:y|ies)|municipal|communes?|comune|capital|seat|settlements?|port|resort|suburb|exurb|(?<!autonomous )communit(?:y|ies)|townships?|hamlet|metropolis|place|locality|location|agrotown|kibbutz|moshav|barangay|borough|headquarters|conurbation|aul|corregimiento|parish)\b", re.I)
SMALL_AREA = re.compile(r"\b(?:district|county|sub-prefectures?|unit|upazila|thana|sum|banner|area|council|quarter|mahalle|wards?|islands?|atoll|oasis|gmina|division|subdivision|dzongkhag|tehsil|neighbou?rhood|barrio|zone|arrondissement)\b", re.I)
LARGE_AREA = re.compile(r"\b(?:province|governorate|regency|oblast|prefecture|comarca|canton|state|region|metropolitan area|territory|department)\b", re.I)
# Tarraco is an entry of its own beside Tarragona, and Katsuta one beside the city that it became a part of.
PAST = re.compile(r"^(?:former|dissolved|abolished|ancient|archaeological|historical? (?:city|town|site))\b|\bon the site of\b|\bancient (?:Greek|Roman|city|town)\b", re.I)
GENERIC = re.compile(r"^(?:human settlement|settlement|place|populated place|location|locality|inhabited place|municipal unit|zona urbana)\b(?: (?:in|of|on|at)\b.*)?$", re.I)
AREA_WORDS = r"municipality|municipio|taluka|district|county|commune|governorate|province|prefecture|region|région|parish|parroquia|gmina|tehsil|cercle|township|subdistrict|atoll|oasis|autonomous|arrondissement|barrio-pueblo|metropolitan area|metropolitan|city cent(?:re|er)|mukim|regency|constituency|island council|administrative post|upazila|thana|department|territory|diocese|banner|zona urbana"
AREA_NAME = re.compile(rf"\b(?:{AREA_WORDS}|town of|city of)\b", re.I)
AROUND = re.compile(rf"\s*\(.*?\)|,.*$|\.$|\b(?:{AREA_WORDS})(?: (?:of|de|du|d'))?\b|\b(?:town|city) of\b|(?<=\w) (?:city|town)$|(?<=\w)-shi$", re.I)
# Words that names of towns write in lower case ("Rio de Janeiro", "Stratford-upon-Avon").
SMALL_WORDS = set("a ad al an and am ar as ash at az auf aux bei bin d da das de degli dei del della den der des di do dos du e ech ed el en er es et ez i im in l la las le les lo los na nad ne o ob of on op pod por s sobre sul sur the to u um upon van vor von y zu zum zur".split())
# Countries where "City" or "Town" in an English label only says what kind of place it is.
PLAIN = set("BA CN ES JP KE RS TW UG".split())
# Countries where the sources add a word for the kind of place to plain names: "Makin Village", "Koror Town".
ENDINGS = {"Village": set("BZ FM GU HK KI MP SX TK TW YE".split()), "Town": {"BN", "EG", "FM", "PW"}}
# Names that are shorter on maps, or have a better known form.
ON_MAPS = {
    "AE:Al Shamkhah City": "Al Shamkhah", "AE:Bani Yas City": "Bani Yas", "AG:English Harbour Town": "English Harbour", "EG:New Bani Sewif City": "New Beni Suef",
    "HK:Tseung Kwan O Village": "Tseung Kwan O", "KR:Donghae City": "Donghae", "LR:Karnplay City": "Karnplay", "MX:Chihuahua City": "Chihuahua", "MX:Oaxaca City": "Oaxaca",
    "MY:Malacca City": "Malacca", "PA:Colón City": "Colón", "PK:Malakwal City": "Malakwal", "SA:Safwa City": "Safwa", "SG:Sengkang New Town": "Sengkang", "SG:Yishun New Town": "Yishun",
    "TC:Bottle Creek Settlements": "Bottle Creek", "TC:Five Cays Settlement": "Five Cays", "TH:Bang Bo District": "Bang Bo", "ZM:Chilanga Township": "Chilanga",
}
# The title of an article is the usual English name of a town. These towns keep their other name: the title is an outdated official name, takes
# a side in a dispute, belongs to the municipality around the town, or says less.
KEEP_NAME = set((
    "AM:Gai|AR:9 de Julio|AZ:Agdere|AZ:Khankendi|AZ:Khojavend|BA:Banovići|BZ:Independence|CO:Girón|CR:Bijagua|CR:Naranjo|CV:Mangue de Setes Ribeiras|CV:Porto Formoso|DK:Tranbjerg|GW:Madina do Boé|KG:Ak-Suu|KH:Koh Kong|"
    "KP:Sŏnbong|KZ:Zhalagash|KZ:Zhanatas|KZ:Zharkent|KZ:Zhitikara|KZ:Zhosaly|MG:Tôlanaro|MN:Urt|MT:Ħamrun|MX:Ciudad Benito Juárez|MX:Hidalgo del Parral|NG:Ile Ife|PA:Bocas del Toro|RS:Vranje|SV:Ciudad Delgado|"
    "TN:Sahline|TR:Şanlıurfa|UA:Dovzhansk|UA:Sokolohirsk|UA:Sorokyne|UA:Yany Kapu|UY:25 de Agosto|VE:San Juan de Colón|VN:Đà Lạt|ZA:Mahikeng|ZA:Tongaat|ZA:eSikhaleni|ZW:Binga|ZW:Gokwe"
).split("|"))
# Towns that GeoNames lists under an old name or in another spelling, which the title of their article does not match.
NEW_NAME = {"AF:Ḩukūmatī Dahanah-ye Ghōrī": "Dahaneh-ye Ghowri", "AZ:Martakert": "Agdere", "CD:Inkisi": "Kisantu", "ET:Ziway": "Batu", "ID:Klungkung": "Semarapura", "MH:Ebaye": "Ebeye", "PK:Chuhar Kana": "Farooqabad", "KP:Namyang-nodongjagu": "Namyang", "IL:Ar Rayna": "Reineh", "UZ:Novyy Turtkul’": "Toʻrtkoʻl", "ES:Zizur Mayor": "Zizur Mayor",
            "KR:Yangp'yŏng": "Yangpyeong", "KR:Naesŏ": "Naeseo", "KR:Chinch'ŏn": "Jincheon", "KR:Eisen": "Yeongcheon", "KR:Kurye": "Gurye", "KR:Changsu": "Jangsu", "KR:Neietsu": "Yeongwol", "KR:Kinzan": "Geumsan",
            "KR:Gaigeturi": "Aewol", "KR:Taesal-li": "Daesan", "KR:Jenzan": "Seonsan", "KR:Sintansin": "Sintanjin", "KR:Koch'ang": "Gochang", "KR:Koesan": "Goesan", "KR:Ponggae-dong": "Bonggae-dong",
            "KR:Kosong": "Goseong", "KR:Kunwi": "Gunwi", "KR:Cheongsong gun": "Cheongsong",
            "PW:Angaur State": "Ngeremasch", "PW:Ngchesar Hamlet": "Ngchesar", "TL:Vila": "Vila Maumeta", "VE:Los Roques": "Gran Roque",
            "EG:Al Minshāh": "El Mansha", "EG:Awsīm": "Ausim", "EG:Şān al Ḩajar al Qiblīyah": "San al-Hagar", "JO:Ţabaqat Faḩl": "Tabaqat Fahl"}  # Wikipedia writes about the ancient cities: Ptolemais Hermiou, Letopolis, Tanis, Pella
SAME_LETTERS = {"EC", "KZ", "MX", "NE"}  # here the other name has the better spelling when only accents differ
# Names from another script are written in plain letters: "Al Hawamidiyah", not "Al Ḩawāmidīyah".
OTHER_SCRIPT = set("AE AF AM BG BH CN CY EG ER ET GE GR IL IQ IR JO KH KP KR KW KZ LA LY MM MN OM PS QA RU SA SD SY TH TJ UA YE".split())
LATIN_TOO = set("BD BT DJ DZ EH IN LB LK MA MK MR MV NP PK TN".split())  # names here can have an é, ï or š of their own


def countries():
    """Name in lower case -> code, for every country and territory."""
    book = {n.lower(): cc for cc, p in PLACES.items() for n in (p["name"], *p.get("aliases", [])) if len(n) > 3}
    return book | {"united states": "US", "u.s.": "US", "england": "GB", "scotland": "GB", "wales": "GB", "northern ireland": "GB", "ivory coast": "CI", "democratic republic of the congo": "CD",
                   "democratic republic of congo": "CD", "dr congo": "CD", "republic of the congo": "CG", "burma": "MM", "united kingdom": "GB", "people's republic of china": "CN", "republic of china": "TW"}


NAMES = countries()
NAMED = re.compile(r"(?<!\w)(" + "|".join(sorted(map(re.escape, NAMES), key=len, reverse=True)) + r")(?!\w)", re.I)
# Not countries: "New South Wales", "New Jersey", "the U.S. state of Georgia", "the Gulf of Oman"
NOT_COUNTRIES = re.compile(r"New (?:South Wales|Jersey|Mexico|Guinea)|(?:state of|South|in) Georgia|Gulf of \w+|\w+ Sea\b|\w+ Ocean\b", re.I)
# The state that a territory belongs to.
STATES = {cc: {NAMES[n.lower()] for n in NAMED.findall(p["sovereignty"].replace("British", "United Kingdom"))} - {cc} for cc, p in PLACES.items()}
PARENTS = {cc: set(states) for cc, states in STATES.items()}
PARENTS["PS"] |= {"IL", "JO"}; PARENTS["EH"] |= {"MA"}; PARENTS["UA"] |= {"RU"}; PARENTS["GS"] |= {"GB"}


def names_another_country(text, cc):
    """True when a text names a country, but neither this place nor the state that it belongs to."""
    found = {NAMES[n.lower()] for n in NAMED.findall(NOT_COUNTRIES.sub(" ", text))}
    return bool(found) and not found & ({cc} | PARENTS[cc])


def distance(a, b):
    """Kilometres between two points [lng, lat]."""
    r = math.pi / 180
    h = math.sin((b[1] - a[1]) * r / 2) ** 2 + math.cos(a[1] * r) * math.cos(b[1] * r) * math.sin((b[0] - a[0]) * r / 2) ** 2
    return 12742 * math.asin(min(1, math.sqrt(h)))


def own_names(row):
    return {fold(n) for n in (row["name"], row["ascii"], *row["alt"].split(","))} - {""}


def bare(label):
    """A label without the word for the area: "Bornova district" -> "Bornova"."""
    return re.sub(r"\s+", " ", AROUND.sub("", label)).strip(" -")


def exact(label, names):
    return fold(label) in names or fold(bare(label)) in names


def like(label, names):
    """True when a label is one of the names of a town, a longer or shorter form of one, or another spelling."""
    if exact(label, names):
        return True
    f = fold(bare(label)); words = set(f.split())
    if not f:
        return False
    if max(max(fuzz.ratio(f, n), fuzz.ratio(f.replace(" ", ""), n.replace(" ", ""))) for n in names) >= 75:
        return True
    return any(len(a) and max(map(len, a)) > 3 and a <= b for n in names for w in [set(n.split())] for a, b in ((words, w), (w, words)))


def about_this_town(row, fact, at, codes, here):
    """How well a Wikidata entry fits a town, or None when it is about something else. `row` is the GeoNames record."""
    label, what, title = fact[0] or "", fact[1] or "", fact[2]; names = own_names(row)
    if codes and not set(codes) & ({row["cc"]} | PARENTS[row["cc"]]) or PAGE.search(what) or PAGE.search(label) or not label or not like(label, names):
        return None
    town, far = bool(TOWN.search(what)), distance(at, here) if at else None
    if far is not None and far > 25 or far is None and not town or OTHER.search(what) and not town:
        return None
    if what and not town and not SMALL_AREA.search(what) and not (exact(label, names) and (far or 0) < 10 and not LARGE_AREA.search(what) and re.search(r"[A-ZÀ-Þ]", what)):
        return None
    return 2 * exact(label, names) + 2 * (town and not GENERIC.match(what)) + bool(title) - (AREA_NAME.search(label) is not None) - 2.5 * (PAST.search(what) is not None) - (far or 0) / 25


# Belarusian names without an English form are in the national Latin alphabet: "Čarnaŭčycy" -> "Charnawchytsy".
BELARUSIAN = [("ch", "\0"), ("ć", "ts"), ("c", "ts"), ("č", "ch"), ("š", "sh"), ("ž", "zh"), ("ŭ", "w"), ("ł", "l"), ("ia", "ya"), ("ie", "ye"), ("io", "yo"), ("iu", "yu"), ("j", "y"), ("\0", "kh")]


def belarusian(name):
    out = unicodedata.normalize("NFC", name)
    for old, new in BELARUSIAN:
        out = out.replace(old, new).replace(old.capitalize(), new.capitalize())
    return "".join(c for c in unicodedata.normalize("NFD", out) if not unicodedata.combining(c))


def plain(name, cc, usual=False):
    """A name from another script without the marks of its transliteration: "‘Amrān" -> "Amran", "Paech’ŏn-ŭp" -> "Paechon-up".

    A name that is `usual` in English keeps other accents and an apostrophe between letters: "Kratié", "Be'er Ya'akov"."""
    if cc == "BY":
        return belarusian(name) if re.search("[čšžćŭłńśźĺČŠŽŁŚ]", name) else name.rstrip("ʹ")
    if cc not in OTHER_SCRIPT and cc not in LATIN_TOO:
        return name
    letters = re.sub(r"[\u0600-\u06ff]", "", unicodedata.normalize("NFD", name))
    if cc == "CN":  # the marks of the tones only: Tibetan and Uyghur names have an ê and an ü of their own
        letters = re.sub(r"[\u0300\u0301\u0304\u030c]", "", letters)
    elif usual or cc in LATIN_TOO:
        letters = re.sub(r"[\u0304\u0306\u0307\u0323\u0331]|(?<=[^cC])\u0327", "", letters)
    else:
        letters = re.sub(r"[\u0300-\u0307\u0309-\u036f]", "", letters).replace("œ", "oe")
    signs = "‘’ʻʼʽʿʾʹ`"
    letters = re.sub(rf"(?<!\w)[{signs}'](?=\w)|[{signs}](?!\w)", "", letters)
    return unicodedata.normalize("NFC", re.sub(f"[{signs}]", "'" if usual or cc in LATIN_TOO or cc in ("CN", "IL") else "", letters)).strip()


def short(name, cc, title):
    stem, _, kind = name.rpartition(" ")
    if stem and cc in ENDINGS.get(kind, ()) and not (title or "").startswith(name):
        return stem
    return ON_MAPS.get(f"{cc}:{name}", name)


def town_name(row, label, title=None):
    """The usual English name of a town: the title of its article or the label of Wikidata, if it is well formed, otherwise the name in GeoNames."""
    cc, own, names = row["cc"], re.sub(r"\s*\[.*?\]|,.*$", "", row["name"]).strip(), own_names(row)
    if title == "Washington, D.C.":
        return title
    if f"{cc}:{own}" in NEW_NAME:
        return NEW_NAME[f"{cc}:{own}"]
    if cc in ("JP", "UZ"):
        own = re.sub(r"-(?:shi|machi|chō|cho)$| Shahri$", "", own)
    if not re.search(r"[A-Za-zÀ-ɏ]", own):
        own = row["ascii"] or own

    def usable(text):
        text = re.sub(r"\s*\(.*?\)|,.*$|\.$", "", text or "").strip()
        if AREA_NAME.search(text) and not AREA_NAME.search(own) or cc in PLAIN or re.search(r" (?:city|town)$", text):
            text = bare(text)
        starts = [re.split(r"['’]", w.lstrip("'‘’ʻʼʽʿʾ"))[0] for w in re.split(r"[\s-]+", text)]
        if not fold(text) or not re.fullmatch(r"[\u0020-\u024f\u0300-\u036f\u1e00-\u1eff\u02b9-\u02bf\u2018\u2019\u2013./-]+", text):
            return None
        if any(w and w[0].islower() and w not in SMALL_WORDS for w in starts) or not text[0].isupper() and text[0].isalpha():
            return None
        return text if like(text, names) else None

    if cc == "CN":  # "Huanren Manchu Autonomous County", "Longling County"
        own, label, title = (re.sub(r" (?:[A-Z][\w’' ]*?(?:, [A-Z]\w+)*(?: and [A-Z]\w+)? Autonomous |)(?:County|District)$", "", n) if n else n for n in (own, label, title))
    label, title = usable(label), usable(title)
    name = label or own
    if title and f"{cc}:{name}" not in KEEP_NAME and bare(title) != bare(name) and not (cc in SAME_LETTERS and fold(title) == fold(name) or cc == "AZ" and not title.isascii()):
        return short(plain(title, cc, True), cc, title)
    if (name.isupper() or name.islower()) and len(name) > 4:
        name = name.title()
    elif name[0].islower() and name[1:2].islower():
        name = name[0].upper() + name[1:]
    return short(plain(name, cc, bool(title) and name == label), cc, title)


# Words for "city", "district" or "municipality" around a local name.
KIND_WORDS = {
    "CN": r"(?<=..)[市区县镇]$", "TW": r"(?<=..)[市區鎮鄉]$", "JP": r"(?<=東京)都$|(?<=.)[市町村]$|(?<=..)区$", "KR": r"(?:특별자치|특별|광역)시$|(?<=..)[시군읍]$", "KP": r"(?<=..)[시군]$",
    "IR": r"^شهر ", "AE": r"^مدينة ", "YE": r"^(?:مديرية )?مدينة ", "AF": r" ښار$", "TH": r"^เทศบาล(?:นคร|เมือง|ตำบล)", "KH": r"^(?:ក្រុង|រាជធានី)", "MM": r"မြို့$",
    "NP": r" (?:उप)?(?:महा)?नगरपालिका$", "EE": r"(?: vallasisene)? linn$| alev$", "UZ": r" shahri$", "KG": r" шаары$", "CY": r"^Δήμος ", "CM": r"(?i)^Communauté urbaine (?:de |d')", "DE": r"^(?:Universitäts- und )?Hansestadt ",
    "CH": r" [A-Z]{2}$", "MY": r"^Bandar(?:aya)? ", "TR": r" (?:İl|İlçe) Merkezi$", "PT": r" \(.*\)$", "VU": r" \(.*\)$",
}
OTHER_WORDS = re.compile(r"совет|поселени|\bdistrict\b| (?:City|Town(?: Council)?)$", re.I)


def local_name(text, name, cc):
    """The name of a town in the language of the place, from OpenStreetMap, when it differs from the English name."""
    text = re.sub(r"[\u200e\u200f\u1800-\u18af\ua980-\ua9df]", "", unicodedata.normalize("NFC", text or "")).replace(";", " / ").replace("|", "/").strip()
    if cc == "PS" and re.search(r"[\u0590-\u05ff]", text) or OTHER_WORDS.search(text) or cc == "VN" and fold(text).replace(" ", "") != fold(name).replace(" ", "") and not text.startswith("Thành phố"):
        return None
    if cc == "CN" and re.search(r"[\u4e00-\u9fff]", text):
        text = re.sub(r"[^\u4e00-\u9fff]", "", text)  # without the Uyghur, Tibetan or Mongolian name behind it
    words = text.split(); latin = [w for w in words if re.search(r"[A-Za-zÀ-ɏḀ-ỿ]", w)]; others = [w for w in words if w not in latin and re.search(r"\w", w)]
    if latin and others:  # "Benghazi ⴱⵏⵖⴰⵣⵉ بنغازي" has the name in three scripts
        others = [w for w in others if not re.search(r"[\u2d30-\u2d7f]", w)]; first = " ".join(latin).strip(" /-")
        text = " / ".join(x for x in (None if fold(first) == fold(name) else first, " ".join(others)) if x)
    text = re.sub(KIND_WORDS.get(cc, r"^$"), "", text).strip()
    same = lambda t: re.sub(r"[\W_]+", "", t).casefold()
    return text if text and same(text) != same(name) and len(text) <= 60 else None


# A number of people without a source, which can contradict the figure beside it; postal codes; "(1949-)".
CLAIM = re.compile(r",? with (?:[a-z]+ )*[\d.,]+ (?:million |thousand )?(?:inhabitants|residents|people)\b| \([^()]*\d (?:million )?(?:inhabitants|residents|people)\b[^()]*\)|,? postal code:? \d+| \(\d{4}\s*[-–]\s*\)")
# "Moba is a town located in …", "formerly known as Fort Victoria until 1982, is a city in …"
SUBJECT = re.compile(r"^(?:formerly known as [^,]*,|[A-Za-z’' -]{2,30}) is (?:an?|the) (?=(?:city|town|village|capital)\b)", re.I)


# These describe the ancient city, not the town of today: El Mansha, Kerma.
ANCIENT = ("ancient city in Egypt", "Capital of the independent Nubian Kerma kingdom")


def description(what, cc, kind=TOWN):
    """A short description without its mistakes, or nothing when it says nothing."""
    text = re.sub(r",(?=[^\W\d])", ", ", SUBJECT.sub("", CLAIM.sub("", neat(what))))  # "Hebei,China"
    text = re.sub(r"^(?:is )?(?:an?|the) |^human settlement, ", "", re.sub(r"\b(?:the )?People[’']s Republic of China\b", "China", text), flags=re.I).rstrip(".")
    if not text or text.startswith(ANCIENT) or not kind.search(text) or GENERIC.match(text) or PAGE.search(text) or len(text) > 170 or names_another_country(text, cc):
        return None
    if kind is TOWN and (text.startswith(("in ", "located ")) or not re.search(r"[a-z]", text) or re.match(r"(?:former|dissolved|abolished)\b(?! capital of)", text, re.I)):
        return None  # "former provincial city of Vietnam" is still a city
    return text


REGION = re.compile(r"\b(?:provinces?|states?|regions?|districts?|islands?|atolls?|departments?|county|counties|parish|parishes|municipalit(?:y|ies)|city|cities|town|village|capital|commune|archipelago|group|territory|territories|divisions?|cantons?|emirates?|governorates?|prefectures?|oblast|krai|republic|okrug|subdivisions?|units?|areas?|quarters?|zones?|reef|constituency|council|kingdom|community|communities|settlement|land|raion|voblas\w*|mkhare|subject|entity|borough|arrondissement|administration|dzongkhag|peninsula|cay|key|nation)\b", re.I)
