"""Facts and texts about every country: from Wikipedia, Wikidata, the census tables of the United Nations and measurements on the outlines of the atlas."""
import json
import math
import re
from copy import deepcopy
from html import unescape

import geopandas as gpd
import numpy as np
import pandas as pd
import shapely
from lxml import html
from pyproj import Geod

import agencies
import wiki
from agencies import un_place
from common import PLACES, RAW, REPO, WORK, curly, fold, outlines
from names import CAPITALS, DIVISIONS, KIND_OF, KINDS, LOCAL_NAMES, MEMBER_NOTES, MEMBERS, OFFICIAL_NAMES

# Names that English writes with "the": "History of the Netherlands".
WITH_THE = set("AE BS CC CD CF CG CK CZ DO FK FO GB GM IM KM KY MH MP MV NL PH SB TC US VG VI".split())
# subject: (titles that the article can have, a word that the title must contain)
TOPICS = {
    "history": (["History of {}"], "history"), "politics": (["Politics of {}", "Government of {}"], "politics|government"), "geography": (["Geography of {}"], "geography"),
    "climate": (["Climate of {}"], "climate"), "economy": (["Economy of {}"], "economy|economic"), "demographics": (["Demographics of {}"], "demograph|population"),
    "languages": (["Languages of {}"], "language"), "religion": (["Religion in {}"], "religion"), "culture": (["Culture of {}"], "culture"), "farming": (["Agriculture in {}"], "agricult|farming"),
    "mining": (["Mining in {}", "Mining industry of {}"], "mining|mineral"), "energy": (["Energy in {}"], "energy|electricity"), "transport": (["Transport in {}"], "transport"), "flag": (["Flag of {}"], "flag"),
}


def names():
    """The title of the country's article, and the name as other titles use it."""
    almanac = json.loads((REPO / "src/data/almanac.json").read_text())
    return {cc: (almanac[cc]["wiki"], ("the " if cc in WITH_THE else "") + almanac[cc]["wiki"]) for cc in PLACES}


def topics():
    """{cc: {subject: [title, introduction]}} of the articles about one side of a country."""
    names_ = names(); out = {cc: {} for cc in PLACES}
    def ask(todo):
        found = wiki.articles([t for titles in todo.values() for t in titles])
        for (cc, key), titles in todo.items():
            for t in titles:
                end, text = found[t]
                if len(text) >= 120 and re.search(TOPICS[key][1], end, flags=re.I) and end != names_[cc][0]:
                    out[cc][key] = [end, text]; break
    ask({(cc, key): [t.format(n) for t in titles[:1]] for cc, (_, n) in names_.items() for key, (titles, _) in TOPICS.items()})
    other = lambda n: n[4:] if n.startswith("the ") else "the " + n
    ask({(cc, key): [t.format(n) for t in titles[1:]] + [t.format(other(n)) for t in titles] for cc, (_, n) in names_.items() for key, (titles, _) in TOPICS.items() if key not in out[cc]})
    return out


# ---------------------------------------------------------------- country boxes

# Its tables also stand on sites that only repeat it.
CIA = re.compile(r"cia\.gov|world.?factbook|\bCIA\b|Central Intelligence Agency|index.?mundi|world.?population.?review|world.?atlas\b", re.I)
SPACE = re.compile(r"[\s\u200b\u2060\ufeff]+")


def text_of(node, skip=()):
    """The words of a piece of the box, without reference marks. Line breaks and list items end with a line feed."""
    if not isinstance(node.tag, str) or node.tag in ("style", "script", "img", "link", *skip) or node.tag == "sup" and (re.search("reference|Inline-Template", node.get("class") or "") or re.fullmatch(r"\s*\[?[a-z\d]{1,2}\]?\s*", "".join(node.itertext()))) or "display:none" in (node.get("style") or "").replace(" ", ""):
        return ""
    if node.tag == "br":
        return "\n"
    inner = (node.text or "") + "".join(text_of(child, skip) + (child.tail or "") for child in node)
    return f"\n{inner}\n" if node.tag in ("li", "div", "tr", "p") else inner


def flat(text):
    """One line, without the notes that editors leave for each other: [needs update]."""
    text = re.sub(r"\s*\[(?:citation|update|clarification|verification|page|year|better source|dubious|needs|when|who|which|according)[^\]]*\]", "", text, flags=re.I)
    return SPACE.sub(" ", text.replace("\n", " ")).strip(" ,;:•*–")


class Row:
    """One line of a country box: its label, its content and the sources that the box names for it."""

    def __init__(self, box, head, label, cell):
        self.head, self.cell, self.raw = head, cell, text_of(label).replace("\xa0", " ") if label is not None else ""
        self.title = flat(self.raw)
        self.label = flat(re.sub(r"\([^()]*\)|\[[^\]]*\]", " ", self.title))
        marks = [a.get("href", "")[1:] for part in (label, cell) if part is not None for a in part.xpath('.//sup[contains(@class,"reference")]//a')]
        self.sources = [s for s in (box.note(m) for m in dict.fromkeys(marks)) if s]

    def text(self):
        return flat(re.sub(r"\n+", ", ", text_of(self.cell).strip()))

    def lines(self):
        return [t for t in (flat(x) for x in text_of(self.cell).split("\n")) if t]

    def usable(self, strict=False):
        """False when the World Factbook of the CIA is the only source. Strict: when it is one of the sources."""
        return not self.sources or not (any if strict else all)(CIA.search(s) for s in self.sources)

    def year(self):
        found = re.findall(r"\b(?:19|20)\d\d\b", self.title)
        return int(found[-1]) if found else None

    def source(self):
        return next((s for s in self.sources if not CIA.search(s)), None)


class Box:
    def __init__(self, record):
        self.refs, self.rows = record["refs"], []
        self.notes, self.official = html.fromstring("<div>" + (record["notes"] or " ") + "</div>"), None
        if not record["box"]:
            return
        table, head = html.fromstring(record["box"]), ""
        if named := table.xpath('.//*[contains(@class,"country-name")]'): self.official = flat(text_of(named[0]))
        for tr in table.xpath("./tbody/tr|./tr"):
            label, cell = tr.find("th"), tr.find("td")
            if label is not None and cell is None:
                head = flat(text_of(label)); self.rows.append(Row(self, head, label, label))
            elif cell is not None:
                self.rows.append(Row(self, head, label, cell))

    def note(self, mark):
        """The text of a reference. Nothing for a remark, which has a letter instead of a number."""
        if '"' in mark:  # a short reference that has the title of its source in its name
            return flat(re.sub(r"-\d+$", "", mark.split("FOOTNOTE")[-1]).replace("_", " "))
        found = self.notes.xpath(f'.//li[@id="{mark}"]')
        text = citation(found[0]) if found else ""
        broken = re.search(r"The named reference (.+?) was invoked but never defined", text)
        if broken:
            return citation_source(self.refs.get(broken[1], ""))
        links = found[0].xpath(".//a/@href") if found else []
        if any("cia.gov" in x for x in links) and not CIA.search(text):
            return text + " cia.gov"
        return text + site(next((x for x in links if x.startswith("http")), "")) if re.fullmatch(r'"[^"]+"\.?', text) else text

    def all(self, pattern):
        """The lines whose label fits. The headings between them have no content of their own."""
        return [r for r in self.rows if r.label and r.cell.tag == "td" and re.search(pattern, r.label, flags=re.I)]

    def dates(self):
        """The dates that made the country: [[event, date], …]. In a country box they stand before the area."""
        end = next((i for i, r in enumerate(self.rows) if r.label == "Area" or r.label.startswith("Area ")), None)
        found = []
        for r in reversed(self.rows[: end or 0]):
            if not r.label and not r.text(): continue
            if not r.raw.lstrip().startswith("•"): break
            if re.search(r"\d{3}|century", r.text()) and not re.search(r"\b(?:senators?|seats?|delegates?|deputies|members|included in)\b", r.text()): found.append(r)
        return found[::-1] or [r for r in self.rows if r.label and re.fullmatch(r"\d{1,2} [A-Z][a-z]+ \d{4}(?: (?:to|–) \d{1,2} [A-Z][a-z]+ \d{4})?", r.text())]


def site(link):
    """The address of the site behind a link, for a source that has only a title."""
    found = re.match(r"(?:https?://web\.archive\.org/web/\w+/)?https?://(?:www\.)?([^/:]+)", link or "")
    return f" {found[1]}" if found else ""


def citation(node):
    """A reference as one line: without the marks before it, the date of the visit and the archive."""
    text = re.sub(r"^\^\s*(?:(?:[a-z]{1,2}|Jump up to:?)\s+)*", "", flat(text_of(node)))
    text = re.sub(r"\.mw-parser-output.*?\}(?=[^{}]*$)", "", text)
    text = re.sub(r"\s*(?:Archived(?: \(PDF\))? from the original.*?(?:\.|$)|(?:Retrieved|retrieved|Accessed|accessed)(?: on)? [\w ,-]+\d{4}(?:-\d\d-\d\d)?\.?|\((?:PDF|in [A-Z][^()]*|Report|Press release)\)|\[(?:dead link|permanent dead link|better source needed|failed verification)\])", "", text)
    return flat(re.sub(r"\s+([.,])", r"\1", text))


def citation_source(source):
    """The same from the source text of a reference: title and publisher."""
    part = lambda *names: next((m[1].strip() for n in names if (m := re.search(rf"\|\s*{n}\s*=\s*([^|}}]+)", source)) and m[1].strip()), "")
    link = re.search(r"https?://[^\s|\]}]+", source)
    text = ". ".join(x for x in (part("title"), part("publisher", "website", "work", "agency", "journal", "newspaper") or site(link and link[0]).strip()) if x)
    if not text:
        text = re.sub(r"\{\{\s*(?:cite )?\w*\s*\||\}\}|https?://\S+|[\[\]']", " ", source)
    return flat(re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", text)) + (" cia.gov" if link and "cia.gov" in link[0] else "") or (link[0] if link else "")


NUMBER = re.compile(r"(?:(?<![\w.])(?:c\.|ca\.|about|approx\.|est\.)\s*)?[<>~≈≤≥]?\s*(\d+(?:[.,]\d+)?)\s*(?:(?:–|-|to)\s*(\d+(?:[.,]\d+)?)\s*)?%")


def shares(cell):
    """The entries of a list with percentages: [[name, share, [[name, share], …]], …]. Without percentages: names only."""
    def entry(text, inside):
        text = flat(text); m = NUMBER.search(text)
        if not text:
            return inside
        value = None
        if m:
            low, high = float(m[1].replace(",", ".")), float(m[2].replace(",", ".")) if m[2] else None
            value = round((low + high) / 2, 2) if high else low
            text = flat(text[: m.start()] + " " + text[m.end():])
        text = flat(re.sub(r"\(\s*\)|\[[^\]]*\]|\(official\)|^(?:of which|including)\s+", " ", text, flags=re.I)).strip("% ")
        text = re.sub(r"^\((.*)\)$", r"\1", text)
        return [[text[:1].upper() + text[1:], value, inside]] if text and not text.endswith(":") else inside

    def read(node):
        items = [li for li in node.xpath(".//li") if not any(a.tag == "li" for a in li.iterancestors() if a is not node and node in a.iterancestors())]
        # A second list counts the same people in another way when the first one covers all of them: "By race:", "By origin:".
        lists = [[li for li in items if li.getparent() is ul] for ul in dict.fromkeys(li.getparent() for li in items)]
        if len(lists) > 1 and 97 <= sum(float(m[1].replace(",", ".")) for li in lists[0] if (m := NUMBER.search(text_of(li, ("ul", "ol"))))) <= 103:
            items = lists[0]
        if items:
            out = []
            for li in items:
                out += entry(text_of(li, ("ul", "ol")), [x for sub in li.xpath("./ul|./ol|./div") for x in read(sub)] if li.xpath(".//li") else [])
            return out
        return [x for line in re.split(r"\n|\s[•·]\s", text_of(node)) for x in entry(line, [])]
    return nested(read(cell))


def nested(rows):
    """Some boxes list the parts of a group after the group itself, on the same level. The parts go inside the group when the rest then adds up to all people."""
    def split(i, left):
        """The rows from i on as [row, number of parts], so that the groups add up to what is left of 100%."""
        if i == len(rows):
            return [] if abs(left) <= 3.1 else None
        share, best = rows[i][1], None
        if share is None or share > left + 3.1:
            return None
        if (rest := split(i + 1, left - share)) is not None:
            return [(i, 0), *rest]
        added, options = 0, []
        for j in range(i + 1, len(rows)):
            added += rows[j][1] or 0
            if j > i + 1 and (abs(added - share) <= max(0.3, 0.015 * share) or abs(added - 100) <= 1.2):
                options.append((min(abs(added - share), abs(added - 100)), j))
        for _, j in sorted(options):
            if (rest := split(j + 1, left - share)) is not None:
                return [(i, j - i), *rest]
        return best
    if sum(r[1] or 0 for r in rows) <= 106 or any(r[2] for r in rows) or len(rows) > 24:
        return rows
    out = []
    for i, parts in split(0, 100.0) or [(i, 0) for i in range(len(rows))]:
        name, share, _ = rows[i]; inside = rows[i + 1 : i + 1 + parts]
        if parts and abs(sum(r[1] for r in inside) - share) > max(0.3, 0.015 * share):  # shares of the group, not of all people
            inside = [[n, round(v * share / 100, 1), []] for n, v, _ in inside]
        out.append([name, share, inside])
    return out


# ---------------------------------------------------------------- shares of religions, ethnic groups and languages

UNSTATED = re.compile(r"^(?:not (?:stated|specified|asked|declared|reported|applicable|available|indicated|known|disclosed)|unknown|undeclared|refus|no (?:answer|response|reply)|didn?.?t? (?:not )?answer|none? stated|undefined|unspecified|not classifiable|object|non-verbal)", re.I)
OTHERS = re.compile(r"^(?:all |any )?others?\b(?!\s+(?:christ|protest|evangel|catholic|muslim|asian|african|european|white|black))|^(?:mixed|ti|mestizo of the caribbean coast)$", re.I)
# The tables of the United Nations keep the words of the census offices. Here are the usual English names.
SPELLED = {old: new for line in """
Adventists: Adventist, Seventh Day Adventist | Seventh-day Adventists: Seventh Day Adventist | Animism: Animist | Armenian Apostolic Church: Armenian Apostolic, Armenian Orthodox, Armenian church, Armeno-Gregorian | Buddhism: Buddhist, Phat giao - Buddhist
Caodaism: Cao daii - Cao Dai | Catholic Church: Catholic, Roman Catholic, Roman Apostolic Catholic, Cong giao - Catholic | Christianity: Christian | Christianity, not specified: Christian nfd | Church of World Messianity: Messianica | Confucianism: Confucian
Hinduism: Hindu | Hòa Hảo: Hoa hao - Hoa Hao | Historic Protestant churches: Historics | Islam: Moslem, Muslim | Jainism: Jains | Jehovah's Witnesses: Jehovah Witness, Yeshiva's witness | Judaism: Jewish | Latter-day Saints: Latter Day Saints, Latter Day Saints (Mormon), Mormon, Church of Jesus Christ of Latter-day Saints
Lutheran: Evangelic of Augsburg Affiliation | No religion: No Religion, No Afiliation, No Religious Affiliation nie, None or Refused, Non-believers, Believers without denomination | Orthodox: Christian Orthodox | Protestant: Tin lanh - Protestant | Reformed: Reformat | Shamanism: Shaman
Sharfadin (Yazidi): Shar-fadinian | Sikhism: Sikh | Spiritism: Espiritia | Taoism: Taoist | Zionist churches: Saio/Zione
Afar: Affarigna | Amharic: Amharigna | Aromanian: Vlach | Asian languages: Asian | Azerbaijani: Azeris | Banjar: Banjarese | Belarusian: Belorussian | Bosnian: Bosniac | Bunong: Phnong | Cham: Chaam | Changana: Xichangana | Chuwabo: Echuwabo | Cook Islands Māori: Cook Islands Maori | Dargwa: Dargan
Dyula: Dioula | European languages: European | Filipino: Pilipino | Foreign languages: Foreign | Fula: Fulfuldé, Peul/ Foulfoulbé | Gamo: Gamogna | Gedeo: Gedeogina | Gourmanché: Gourmanchéma | Gurage: Guragigna | Hadiyya: Hadiyigna | Hassaniya Arabic: Maure | Herero: Otjiherero | Huastec: Huasteco | Indian languages: Indian
Indigenous languages: Indigenous, Autoctonos | Jarai: Chaaraay | Kafa: Keffigna | Kalanga: Kalagan | Kambaata: Kembatigna | Kashmiri: Kashimiri | Kemak: Kemek | Khassonké: Kassonke | Kreung: Krueng | Kurdish: Kurd | Kuy: Kuoy | Lobi: Lobiri | Madurese: Madurase | Maithili: Maithali | Makasae: Makasai | Makhuwa: Emakhuwa
Mandarin: Putonghua (Mandarin), Northern Chinese | Chinese, not specified: Sinitic nfd | Cantonese: Yue | Māori: Maori | Mazatec: Mazateco | Mbukushu: Sempukushu, Thimbukushu | Mina: Mine – Guin | Ife: Ana – Ifé | Mixtec: Mixtecas languages | Moldovan (Romanian): Moldavian | Mopan: Maya Mopan | Nahuatl: Náhuatl | Nawdm: Losso
Ndebele: Isindebele | Northern Sotho: Sepedi | Odia: Oriya | Oromo: Oromigna, Oromiffa | Oshikwambi: Otshikwambi | Pashto: Pushtu | Pohnpeian and related: Pohnpeian/Mwoakilloan/Pingelapese | Polynesian languages: Polynesian | Punjabi: Panjabi | Qʼeqchiʼ: Maya Ketchi | Romani: Romani (Gypsy), Romany
Romansh: Romanche | Rumanyo: Rumanyo(Rugciriku/Rusambyu) | Rusyn: Ruthenian | Serbo-Croatian: Croato-Serbian | Shona: Zezuru/Shona | Sidama: Sidamigna | Siltʼe: Shitagna | Somali: Somaligna | Songhay: Sonraï/ Djerma | Soninke: Maraka/ Soninké | Sotho: Sesotho | Spanish: Castellano | Sri Lankan languages: Sri Lankan | Swazi: Siswati
Talysh: Talyshi | Tamasheq: Tamachen | Tampuan: Tumpoon | Tem: Kotokoli | Tetum: Tetum Prasa | Tigrinya: Tigrigna | Totonac: Totonaca | Tsakhur: Sakhur | Tsonga: Xitsonga | Tswana: Setswana | Ulithian and related: Ulithian/Mwoakilloan/Pingelapese | Venda: Tshivenda | Waci: Ouatchi | Wolaytta: Wetawitgna | Xhosa: Isixhosa
Waimaʼa: Waima' a | Yazidi (Kurmanji): Ezidian | Yucatec Maya: Maya, Maya Yucateca | Zapotec: Zapotecas languages | Zulu: Isizulu
""".strip().split("\n") for entry in line.split(" | ") for new, olds in [entry.split(": ")] for old in re.split(r", (?=[A-ZÀ-Þ])", olds)}
# Language tables that show something else: ability to read (BN DZ LK MA RW SG YT), only one language (CL IE), or ethnic groups (GH MW). In South Africa's table of 2022 isiNdebele has the figure of English, and Hungary's leaves English out.
NO_TONGUES = {"BN", "CL", "DZ", "GH", "HU", "IE", "LK", "MA", "MW", "RW", "SG", "YT", ("ZA", 2022)}
# Groups of languages that stand beside their own members.
GROUPS = {"Semitic", "Iranian", "Native", "Spanish and native language"}


# The same for the names of peoples.
PEOPLES = {old: new for line in """
African: African or Negro | Afghan: Afgan | Ålander: Åland | American: United States | Asian: Asians | Azerbaijani: Azeris | Belarusian: Belarus, Byelorussian | Black: Black or African American | Bosniak: Bosniac | British: United Kingdom | Buryat: Buryat-Bouriates | Coloured: Coloured - Persons
Cook Islands Māori: Cook Island Maori | Cuban: Cubans | Damara: Damara, N.E.C. | Dörvöd: Dorvod | Falkland Islander: Falkland Islander/Kelper | Filipino: Philippine Native | Hoa (Chinese): Hoa | I-Kiribati: Kiribati | Part I-Kiribati: Kiribati/Other, Kiribati/Tuvalu | Indigenous: Amerindian | Kalinago (Carib): Carib
Kazakh: Kazak | Mixed: Multiple ethnicity | Mongol: Mongol | Montenegrin: Montenegrian | Mopan Maya: Maya Mopan | Mulatto or mestizo: Mulatto | Muslim: Moslem | Nama: Nama, N.E.C. | New Zealand Māori: New Zealand Maori | New Zealander: New Zealand | Ovakwanyama: Aakwanyama | Pacific Islander: Native Hawaiian and other Pacific Islander
Qʼeqchiʼ Maya: Ketchi Maya | Regional identity: Regional Affiliation | Roma: Romani (Gypsy) | Rusyn: Ruthenian | Saint Helenian: St. Helenian | Talysh: Talish | Thai: Thai | Turkish: Turks | Uuld (Ööld): Uuld | Vakavango: Vakavango, N.E.C. | Vlach: Valachis | White: Caucasian | Yazidi: Yezeds | Yucatec Maya: Maya Yucatec
Ni-Vanuatu: Vanuatu | Chuukese and Mortlockese: Chuukese/Mortlockese | Greek Cypriot: Greek-Cypriot | Irish Traveller: Irish traveller | Lipovan Russian: Russian-Lipoveni | Gia Rai: Giarai | Xơ Đăng: Xodan | Ba Na: Bana | Ê Đê: Ede | Tày: Tay | Mường: Muong | Nùng: Nung | Sán Chay: San Chay | Kinh (Vietnamese): Kinh
""".strip().split("\n") for entry in line.split(" | ") for new, olds in [entry.split(": ")] for old in re.split(r", (?=[A-ZÀ-Þ](?!\.))", olds)}
# Tables of "ethnic groups" that count citizens and foreigners, birthplaces or first answers, or (Ghana, Monaco) have their names in the wrong rows.
NOT_ETHNIC = {"AU", "AW", "AX", "BE", "BH", "EG", "GH", "IR", "KW", "MC", "MZ", "PF", "PK", "PS", "TG", "TH", "ZM"}
# Here the census table of the same year names more groups than the country box.
MORE_GROUPS = {"AL", "BG", "HR", "MN", "NA", "VN"}


def census(kind, living):
    """The newest census table of each place: {cc: {"year", "rows"}}. Shares are shares of all people who were counted."""
    tables = {}
    for name, year, _, _, group, record, _, source, people in json.loads((RAW / f"undata/{kind}.json").read_text()):
        cc = un_place(name)
        if cc in PLACES and int(year) >= 2000 and not (kind == "language" and (group in GROUPS or {cc, (cc, int(year))} & NO_TONGUES) or kind == "ethnic" and cc in NOT_ETHNIC):
            tables.setdefault(cc, {}).setdefault((int(year), source, record), {})[group] = float(people.replace(",", "") or 0)
    out = {}
    for cc, found in tables.items():
        for key in sorted(found, reverse=True):
            rows = dict(found[key]); total = rows.pop("Total", 0) or sum(rows.values()); added = sum(rows.values())
            # Tables that count a group and its parts side by side cannot be shown as shares. Of languages a person can name several.
            if len(rows) < 2 or not total or added < 0.6 * total or added > (1.03 if kind != "language" else 2.5) * total:
                continue
            # Some tables cover only minorities or a sample, and some totals count a group and its parts.
            everybody = living.get(cc, {}).get(key[0])
            if everybody and not 0.55 < total / everybody < (1.06 if everybody > 100_000 else 1.12):
                continue
            silent = sum(v for k, v in rows.items() if UNSTATED.match(k)); other = sum(v for k, v in rows.items() if OTHERS.match(k))
            named = sorted(((k, v) for k, v in rows.items() if not UNSTATED.match(k) and not OTHERS.match(k) and v > 0), key=lambda r: -r[1])
            shown = [r for i, r in enumerate(named) if i < 14 and r[1] >= (0.002 if kind == "language" else 0.001) * total]
            other += sum(v for _, v in named) - sum(v for _, v in shown)
            if other + silent > 0.7 * total or not shown:
                continue
            lines = {}
            for k, v in shown:
                name = {"religion": "No religion", "language": "None, mostly small children"}.get(kind, k) if k == "None" else (PEOPLES if kind == "ethnic" else SPELLED).get(k, k)
                lines[name] = lines.get(name, 0) + v
            lines = [[k, round(v / total * 100, 2), []] for k, v in sorted(lines.items(), key=lambda r: -r[1])]
            if other >= 0.0005 * total: lines.append(["Other", round(other / total * 100, 2), []])
            if silent >= 0.0005 * total: lines.append(["Not stated", round(silent / total * 100, 2), []])
            out[cc] = {"year": key[0], "src": "un", "rows": lines, **({"several": True} if added > 1.03 * total else {})}
            break
    return out


# The languages that people in the United States speak at home: columns of table C16001 of the American Community Survey.
AT_HOME = {2: "Only English", 3: "Spanish", 6: "French, Haitian Creole or Cajun", 9: "German and other West Germanic", 12: "Russian, Polish and other Slavic", 15: "Other Indo-European languages", 18: "Korean", 21: "Chinese", 24: "Vietnamese", 27: "Tagalog", 30: "Other Asian and Pacific languages", 33: "Arabic", 36: "Other"}


def languages_us():
    header, *lines = (RAW / "official/us_languages.dat").read_text().splitlines()
    row = dict(zip(header.split("|"), next(x for x in lines if x.startswith("0100000US|")).split("|"))); value = lambda n: int(row[f"C16001_E{n:03}"])
    rows = [[name, round(value(n) / value(1) * 100, 2), []] for n, name in AT_HOME.items()]
    return {"year": 2024, "src": "us", "rows": sorted(rows[:-1], key=lambda r: -r[1]) + rows[-1:]}


def short_source(text):
    """The original source of a figure, short enough for a line under a chart."""
    if not text or text.startswith("including "):  # a remark, not a source
        return None
    text = re.sub(r"\|p=", ", p. ", unescape(text)); text = re.sub(r"\s*\|\s*(?=\d)", " ", text); text = re.sub(r"\s+\|\s+", ", ", text)
    text = re.sub(r"[., ]+\d[\d.,]* respondents\b.*$", "", text)
    text = re.sub(r"https?://\S+|\s*\{\{.*|\s*Archived \d.*? at the Wayback Machine|^This article incorporates text from this source, which is in the public domain:\s*", "", text)
    text = re.sub(r"(?:[A-ZÀ-Þ'’]{2,}[ ,]+){2,}[A-ZÀ-Þ'’]{2,}", lambda m: m[0].capitalize(), text)
    text = re.sub(r",? retrieved \d{4}-\d\d-\d\d$", "", text)
    text = flat(re.sub(r"\s*\((?:\d{1,2} )?(?:[A-Z][a-z]+ )?\d{4}\)\.?", "", text)).strip(". ")
    text = re.sub(r'"([^"]*)"', r"“\1”", text)
    text = re.sub(r"(?<=\. )[\w-]+(?:\.[\w-]+)+\. (?=\w{4,} )|^USA (?=“)", "", text.replace("www.", ""))  # the address of a site before the name of its owner
    text = text.replace("gropus", "groups")
    if text.startswith("“National Profiles") and "Association" not in text: text += ". Association of Religion Data Archives"
    return text if len(text) <= 170 else text[:168].rsplit(" ", 1)[0].rstrip(" .,;:") + "…"


# The marks that readers of Wikipedia put beside a figure without good evidence.
DOUBTFUL = re.compile(r"\[(?:failed verification|(?:verification|citation|clarification|better source) needed|dubious|unreliable)")


def share_table(box, label, fallback):
    """The shares that the country box gives, without those that come from the CIA. The census table where the box has none, or none with a year."""
    for row in box.all(label):
        source = short_source(row.source())
        if DOUBTFUL.search(text_of(row.cell) + row.raw) or row.year() is None and (fallback and fallback["year"] >= 2010 or not re.search(r"\b20\d\d\b", source or "")):
            continue
        rows = [r for r in shares(row.cell) if len(r[0]) < 90]; labels = {r[0] for r in rows}
        rows = [r for r in rows if not (r[0].endswith(" people") and r[0][:-7] in labels)]
        valued = [r for r in rows if r[1] is not None]
        if len(valued) >= 2 and row.usable(strict=True) and (row.year() or 2000) >= 2000 and 60 <= sum(r[1] for r in valued) <= 200:
            lines = []
            for n, v, inside in valued:
                parts = [[a, b] for a, b, _ in inside if b is not None]; added = sum(b for _, b in parts)
                if added > v + min(1.2, 0.3 + v / 10):  # shares of the group, not of all people; or numbers that contradict each other
                    parts = [[a, round(b * v / 100, 1)] for a, b in parts] if abs(added - 100) <= 1.2 else []
                lines.append([n, v, [x for x in parts if not OTHERS.match(x[0])] if added < v - 1 else parts])  # "other" is wrong when the parts miss some people
            return {"year": row.year(), "src": source, "rows": lines,
                    **({"several": True} if sum(r[1] for r in valued) > 106 else {})}
    return fallback


# ---------------------------------------------------------------- facts from Wikidata and other tables

def wikidata():
    """What Wikidata (CC0) says about every country: currency, official languages, calling code, side of the road, lowest point, rivers and lakes."""
    path = RAW / "wiki/countries.json"; have = json.loads(path.read_text()) if path.exists() else {}
    label = 'rdfs:label ?l FILTER(LANG(?l) = "en")'
    now = lambda code, value: f"?p p:{code} ?s . ?s a wikibase:BestRank ; ps:{code} {value} . FILTER NOT EXISTS {{ ?s pq:P582 ?e }} {wiki.NO_FACTBOOK}"
    # Rivers and lakes of the Netherlands and Denmark are filed under the country without its other parts.
    home = '{ ?r wdt:P17/wdt:P297 ?cc } UNION { ?r wdt:P17 wd:Q55 BIND("NL" AS ?cc) } UNION { ?r wdt:P17 wd:Q35 BIND("DK" AS ?cc) }'
    size = lambda kind, code, least: f"SELECT ?cc ?r ?l ?m ?n WHERE {{ ?r wdt:P31/wdt:P279* wd:{kind} ; wikibase:sitelinks ?n . FILTER(?n >= 12) ?r p:{code} ?s . ?s a wikibase:BestRank ; psn:{code}/wikibase:quantityAmount ?m . FILTER(?m >= {least}) {home} ?r {label} }}"
    queries = {
        "currency": f"SELECT ?cc ?l ?code WHERE {{ ?p wdt:P297 ?cc . {now('P38', '?c')} ?c wdt:P498 ?code . ?c {label} }}",
        "official": f"SELECT ?cc ?l WHERE {{ ?p wdt:P297 ?cc . {now('P37', '?c')} ?c {label} }}",
        "calling": f"SELECT ?cc ?v WHERE {{ ?p wdt:P297 ?cc . {now('P474', '?v')} }}",
        "drives": f"SELECT ?cc ?l WHERE {{ ?p wdt:P297 ?cc . {now('P1622', '?c')} ?c {label} }}",
        "people": "SELECT ?cc ?n ?t WHERE { VALUES ?cc { 'AX' 'CC' 'CX' 'NF' 'PN' 'SJ' } ?p wdt:P297 ?cc ; p:P1082 ?s . ?s ps:P1082 ?n ; pq:P585 ?t . " + wiki.NO_FACTBOOK + " }",
        "lowest": f"SELECT ?cc ?l ?h WHERE {{ ?p wdt:P297 ?cc . {now('P1589', '?c')} ?c {label} OPTIONAL {{ ?c wdt:P2044 ?h }} }}",
        "rivers": size("Q4022", "P2043", 50_000), "lakes": size("Q23397", "P2046", 5_000_000),
    }
    if set(queries) - set(have):
        have = {k: have[k] if k in have else wiki.sparql(q) for k, q in queries.items()}
        path.write_text(json.dumps(have, ensure_ascii=False))
    return have


# Seas are at sea level. A river as the lowest point has no usable height in Wikidata: it can be the height of its source or its mouth.
SEA = re.compile(r"\b(?:Ocean|Sea|Gulf|Bay|Bight|Strait|Channel)\b")
# Points that Wikidata gives with a mistake, or that lie in a territory with a page of its own.
LOWEST = {"AF": ["Amu Darya", None], "CV": ["Atlantic Ocean", 0], "DE": ["Neuendorf-Sachsenbande", None], "ES": ["Atlantic Ocean", 0], "GB": ["The Fens", None], "GR": ["Mediterranean Sea", 0], "IL": ["Dead Sea", None], "JO": ["Dead Sea", None],
          "JP": ["Hachirōgata", None], "UZ": ["Sarygamysh Lake", None], "KH": ["Gulf of Thailand", 0], "OM": ["Arabian Sea", 0], "PS": ["Dead Sea", None], "EH": None, "SY": ["Shore of the Sea of Galilee", None], "TM": None, "UM": ["Pacific Ocean", 0],
          "FJ": ["Pacific Ocean", 0], "MP": ["Pacific Ocean", 0], "MN": ["Khökh Nuur", 560], "MX": ["Laguna Salada", -10], "TN": ["Shatt al Gharsah", -17]}  # the last three from their articles in the English Wikipedia
# Rivers and lakes with a wrong size in Wikidata, sections of a longer river, estuaries, salt flats, and lakes that have been drained or lost.
NOT_LISTED = set("""Cidacos|Odiel|Leza River|Alter Rhein|Upper Rhine|High Rhine|Solimões|Yarlung Tsangpo River|Nu River|Wadi Rum|Lake Agassiz|Lake Bonneville|Lake Missoula|Lake Michigan–Huron|Lop Nur|Obersee|Untersee|Gelmersee|Alpsee|
Salar de Uyuni|Makgadikgadi Pans|Etosha Pan|Novigrad Sea|Fucine Lake|Lake Texcocan|Lake Pátzcuaro|Aveiro Lagoon|Kakhovka Reservoir|Dnieper-Bug Estuary|Aral Sea|Lake Amatitlán|Bakhtegan Lake|Lake Nakuru|Lake Magadi|Mar Menor""".replace("\n", "").split("|"))
# Rivers and lakes that Wikidata also files under a country that they do not reach, or that belongs to another page.
ELSEWHERE = {
    "BI": {"Nile"}, "CD": {"White Nile"}, "CL": {"Viedma Lake"}, "ER": {"Shebelle River"}, "ET": {"Nile"}, "ID": {"Sepik", "Fly River"}, "KE": {"Lake Chew Bahir"}, "NP": {"Brahmaputra River"}, "RW": {"Nile", "White Nile"},
    "SS": {"Nile", "Mbomou River"}, "TZ": {"White Nile"}, "UG": {"White Nile"}, "VE": {"Essequibo River"}, "ZM": {"Congo River"},
    "FR": {"Maroni", "Mana River", "Oyapock", "Approuague River", "Oued Guir", "Sinnamary River", "Lawa River", "Inini", "Camopi"},
}
RIGHT_SIZE = {"Fraser River": 1375}


def waters(rows, unit, count=6):
    """{cc: [[name, size], …]}: the longest rivers or the largest lakes that many language editions of Wikipedia describe."""
    found = {}
    for r in rows:
        if r["cc"] in PLACES and r["l"] not in NOT_LISTED and r["l"] not in ELSEWHERE.get(r["cc"], ()):
            found.setdefault(r["cc"], {}).setdefault(r["r"], (flat(r["l"]), int(r["n"]), []))[2].append(float(r["m"]) / unit)
    out = {}
    for cc, items in found.items():
        middle = lambda v: sorted(v)[len(v) // 2]
        known = [(n, RIGHT_SIZE.get(n) or middle(v)) for n, links, v in items.values() if links >= 20] or [(n, middle(v)) for n, _, v in items.values()]
        longest = {}
        for n, v in sorted(known, key=lambda r: -r[1]): longest.setdefault(n, round(v))
        if out_ := [[n, v] for n, v in longest.items() if v >= 10][:count]: out[cc] = out_
    return out


def words(row):
    """The content of a row as one line, with the entries of a list separated by commas."""
    lines = [re.sub(r"\s+,", ",", x) for x in re.split(r"\n|\s[•·]\s", text_of(row.cell)) for x in [flat(x)] if x and x != "List"]
    return re.sub(r",(?= \()", "", ", ".join(dict.fromkeys(lines)))


def spoken(row):
    """The languages of a row as one line. Headings in the list and lists below an entry stay: "National language: Luxembourgish; administrative languages: German, French", "Berber (Tashelhit, Tarifit)"."""
    def entry(li):
        own = flat(text_of(li, ("ul",))); below = [entry(x) for ul in li.iter("ul") for x in ul.findall("li") if next(x.iterancestors("li")) is li]
        return f"{own} ({', '.join(below)})" if own and below else own or ", ".join(below)

    cell, out = deepcopy(row.cell), ""
    heads = {flat(text_of(x)) for x in cell.xpath('.//b[not(ancestor::li)]|.//div[contains(@class,"mw-collapsible")]/div[not(.//ul)]')}
    for ul in cell.xpath(".//ul[not(ancestor::li)]"):
        ul.text = "\n" + ", ".join(dict.fromkeys(e for li in ul.findall("li") if (e := entry(li)))) + "\n"; ul[:] = []
    for line in dict.fromkeys(SPACE.sub(" ", x).strip() for x in text_of(cell).split("\n")):
        x = flat(line)
        if not x or x == "List": continue
        if x in heads or line.endswith(":"): out += f"; {x[:1].lower()}{x[1:]}: " if out else f"{x}: "
        else: out += x if not out or out.endswith(": ") else f", {x}"
    out = re.sub(r"\s*\(see [^)]*\)|,(?= \()", "", re.sub(r", Other (?=\w)", " and other ", out)).strip(" :")
    out = re.sub(r"^[^:;]+: (?=[^,(]+ \([^)]+\), [^,(]+ \()", "", out)  # the entries with brackets say the same as the heading
    out = re.sub(r"\) (?=[A-Z])", "), ", out)
    return out if len(out) < 520 else out[:500].rsplit(", ", 1)[0] + " and others"


def split_equally(table):
    """The box of Oman divides the last 5% of its source into three equal parts. The source gives one figure for all of them."""
    return {**table, "rows": [r for r in table["rows"] if r[1] > 5] + [["Christianity, Hinduism and others", 5.0, []]]}


# Here the box runs two lists into one line.
SPOKEN = {("TN", "Local vernacular"): "Tunisian Arabic; minority dialects: Jerba Berber, Matmata Berber, Judeo-Tunisian Arabic"}


def gloss(note, translated):
    """What a note in brackets below a motto or an anthem adds to it: a translation, a reading or the word "regional". Sources and other notes add nothing."""
    if found := re.fullmatch(r"""(?:English:?|Latin for)?\s*["'“](.+)["'”]""", note): return f' ("{found[1]}")'
    if found := re.fullmatch(r"""([^;"“]+); ["“](.+)["”]""", note): return f' – {found[1]} – "{found[2]}"'
    if found := re.fullmatch(r"English: ([^\"“]+)", note) or not translated and re.fullmatch(r"([A-Z](?=\D*$)[^\"“:]+(?: [^\"“: ]+){3,})", note): return f' ("{found[1]}")'
    return f" ({note})" if note in ("regional", "official", "unofficial") else ""


def quoted(row, word):
    """A motto or an anthem: the original, its reading and its translation."""
    lines = [re.sub(rf"^{word}(?:s|\(s\))?\s*:?\s*", "", flat(re.sub(r"\((?:in )?[A-Z][\w ]*\)", " ", x))) for x in text_of(row.cell, ("audio", "video", "table")).split("\n")]
    joined = []
    for x in dict.fromkeys(flat(x) for x in lines):
        if not x or x == "noicon": continue
        if x.startswith("("):
            for note in re.findall(r"\(((?:[^()]|\([^()]*\))*)\)", x) if joined else ():
                joined[-1] += gloss(note.strip(), '"' in joined[-1] or "“" in joined[-1])
            continue
        if joined and re.fullmatch(r"(?:Flag anthem|March|Other .*)\W*", x): break  # a second one under its own heading
        if joined and joined[-1].count('"') % 2: joined[-1] += " " + x  # a translation in two lines
        else: joined.append(x)
    return re.sub(r'"([^"]*)"', r"“\1”", re.sub(r'English: (?=["“])', "", " – ".join(joined[:3])))[:260] or None


GOVERNMENT = {**dict.fromkeys(("GF", "GP", "MQ", "RE", "YT"), "Overseas department and region of France"), "AI": "Overseas territory of the United Kingdom with a parliament and a government of its own",
              "AQ": "No government. The Antarctic Treaty, in force since 1961, keeps the continent for peaceful use and science.", "BA": "Federal parliamentary republic with a presidency of three members", "BE": "Federal parliamentary constitutional monarchy",
              "BW": "Unitary parliamentary republic; the president leads the state and the government", "LA": "Unitary republic with one party, the Lao People's Revolutionary Party", "BQ": "Three special municipalities of the Netherlands", "GG": "Self-governing dependency of the British Crown; Alderney and Sark have assemblies of their own",
              "HM": "External territory of Australia", "SJ": "Part of Norway, with a governor for Svalbard", "TF": "Overseas territory of France, run from Réunion", "UM": "Territories of the United States, run by federal agencies",
              "EH": "Not settled. Morocco controls most of the territory. The Polisario Front, which proclaimed the Sahrawi Arab Democratic Republic in 1976, holds the rest."}


# Wikipedia also passes judgement on governments. The atlas leaves that to the classification of the V-Dem Institute.
JUDGED = re.compile(r" under an? (?:[\w-]+ )*(?:dictatorship|authoritarian government|Islamic state)\b| (?:dominant-party|totalitarian|authoritarian)(?= )| \(GNU\)")
# The domains of places that have a page of their own.
OWNERS = {".ax": "AX", ".bq": "BQ", ".hk": "HK", ".香港": "HK", ".mo": "MO", ".澳门": "MO", ".澳門": "MO"}
# Where the box also lists the money of the overseas parts, or nothing that fits on one line.
CURRENCY = {"FR": "Euro (€, EUR)", "MW": "Malawian kwacha (K, MWK)", "MO": "Macanese pataca (MOP); the Hong Kong dollar (HKD) is also accepted", "NL": "Euro (€, EUR)", "ZW": "Zimbabwe Gold (ZWG); foreign money is also legal, above all the United States dollar (USD)"}
CALLING = {"AX": ["+358 18"], "CC": ["+61"], "CW": ["+599 9"], "CX": ["+61"], "FJ": ["+679"], "IM": ["+44"], "MN": ["+976"], "NF": ["+672 3"], "SH": ["+290", "+247 on Ascension"], "SJ": ["+47"], "VA": ["+39 06 698"]}
# Also the names in Wikidata where the box of Wikipedia takes them from the World Factbook.
DEMONYM = {"AE": "Emirati", "BW": "Motswana, plural Batswana", "CG": "Congolese", "GW": "Bissau-Guinean", "JE": "Jerseyman, Jerseywoman", "MO": "Macau people", "NF": "Norfolk Islander", "SO": "Somali", "ST": "São Toméan", "TJ": "Tajikistani", "TW": "Taiwanese", "VA": None}
OFFICIAL = {"GF": "French", "GP": "French", "YT": "French", "TH": "Thai"}  # Wikidata also lists the regional languages, or quotes only the World Factbook (Thailand)
NO_ROADS = {"AQ", "BV", "GS", "HM", "TF", "UM"}


# Where the box names another body, or none of its dates.
PARLIAMENT = {"AE": {"name": "Federal National Council, an advisory body"}, "FO": {"name": "Løgting"}, "GL": {"name": "Inatsisartut"}, "JP": {"name": "National Diet", "houses": ["House of Councillors", "House of Representatives"]}}
DATES = {
    "DE": [["German Empire", "18 January 1871"], ["Republic proclaimed", "9 November 1918"], ["Nazi rule", "1933–1945"], ["Federal Republic established", "23 May 1949"], ["Reunification", "3 October 1990"]],
    "JP": [["Meiji Restoration", "3 January 1868"], ["First constitution in force", "29 November 1890"], ["Current constitution in force", "3 May 1947"], ["End of the Allied occupation", "28 April 1952"]],
}


def parliament(cc, box):
    """The name of the parliament, and of its houses."""
    if cc in PARLIAMENT: return PARLIAMENT[cc]
    own = "|".join(re.escape(n) for n in (names()[cc][0], PLACES[cc]["name"], *PLACES[cc].get("aliases", [])))
    short = lambda row: re.sub(rf"(?<!^Council) of (?:the )?(?:{own})$", "", re.sub(r"^(?:Bicameral|Beninese) p(?=arliament)", "P", words(row), flags=re.I))
    name = next((short(r) for r in box.all(r"^legislature$") if r.usable() and words(r)), "None")
    houses = [h for r in box.all(r"^(?:upper|lower) house$") if r.usable() and (h := short(r)) and not h.startswith("None")]
    return None if name.startswith("None") else {"name": name.replace(", ", " and "), **({"houses": houses} if houses else {})}


def domains(text, cc):
    """".cn, .中国 (Mainland), .hk (Hong Kong)" -> ".cn, .中国" for China. Names in Arabic script have their dot at the other end."""
    found = [t if t.startswith(".") else "." + t.strip(".") for x in re.split(r",| and ", re.sub(r"\s*\((?!proposed).*?\)", "", text)) if (t := x.strip())]
    return ", ".join(t for t in dict.fromkeys(found) if OWNERS.get(t, cc) == cc and t not in (".eu", ".co.cr"))


def day(text):
    """"July 4, 1776, 250 years ago" -> "4 July 1776"."""
    text = re.sub(r"[;,]?\s*\(?\d+ years ago\)?|\[[^\]]*\]", "", text)
    text = re.sub(r"\b([A-Z][a-z]{2,8}) (\d{1,2}), (\d{4})\b", r"\2 \1 \3", text)
    return flat(re.sub(r"\b0(\d) (?=[A-Z])", r"\1 ", re.sub(r"\s+-\s+", " – ", text)))


def events(cc, box):
    """The dates that made the country: {"about": "Independence from France", "rows": [[event, date], …]}."""
    if cc in DATES: return {"rows": DATES[cc], "own": 1}
    rows = [r for r in box.dates() if r.usable()]
    lines = [[r.label[:1].upper() + r.label[1:].replace("Rome Roman", "Rome, Roman"), day(words(r))] for r in rows if r.label]
    lines = [r for r in lines if len(r[1]) < 60 and len(r[0]) < 150]
    head = rows[0].head if rows and rows[0].head != box.rows[0].head else ""
    plain = re.fullmatch(r"(?:Formation|History|Establish(?:ed|ment)(?: history)?|Independence|Foundation)?", re.sub(r"\s*\(.*\)", "", head), flags=re.I)
    return {"rows": lines[:24], **({} if plain else {"about": head})} if lines else None


def one(cc, box, wd, tables):
    """The facts of one country."""
    line = lambda pattern: next((t for r in box.all(pattern) if r.usable() and (t := words(r))), None)
    plain = [r for r in box.rows if not r.title]
    said = lambda word: next((t for r in plain if text_of(r.cell).strip().startswith(word) and r.usable() and (t := quoted(r, word))), None)
    currency = [f"{r['l'][:1].upper()}{r['l'][1:]} ({r['code']})" for r in wd["currency"] if r["cc"] == cc]
    money = re.sub(r"\(([^();]{1,4})(?:\) \(|; )([A-Z]{3})\)", r"(\1, \2)", re.sub(r" \(\)| \(official\)$", "", line(r"^currenc") or ""))
    if currency and not re.search(r"\b[A-Z]{3}\)", money): money = ""  # Wikidata names the code
    codes = CALLING.get(cc) or sorted({re.sub(r"^\+1(?=\d{3}$)", "+1 ", r["v"]) for r in wd["calling"] if r["cc"] == cc})
    low = LOWEST.get(cc, 0)
    if low == 0:
        points = [(r["l"], float(r["h"]) if r.get("h") else None) for r in wd["lowest"] if r["cc"] == cc]
        name, h = min(points, key=lambda p: (p[1] is None, p[1] or 0)) if points else (None, None)
        sea = name and SEA.search(name) and (h is None or h > -20)
        low = [name, 0 if sea else h if h is not None and (h < 0 or re.search(r"Lake|Depression|Nuur|Kawal|Gyálarét", name)) else None] if name else None
    languages = [[r.label, SPOKEN.get((cc, r.label)) or t] for r in box.all(r"language|vernacular|lingua franca") if r.usable() and (t := spoken(r)) and not re.search(r"^see\b", t, re.I)]
    if not any(re.search(r"^(?:official|national language)", k, re.I) for k, _ in languages):
        official = [OFFICIAL[cc]] if cc in OFFICIAL else sorted({r["l"] for r in wd["official"] if r["cc"] == cc})
        if official: languages.insert(0, ["Official languages" if len(official) > 1 else "Official language", re.sub(r", Other ", " and other ", ", ".join(official))])
    religions = share_table(box, r"^religion", tables["religion"].get(cc))
    out = {
        "government": GOVERNMENT.get(cc) or re.sub(r"under (?=constitutional)", "under a ", re.sub(r"within (?=French)", "within the ", flat(JUDGED.sub("", line(r"^government$") or "")))), "parliament": parliament(cc, box), "dates": events(cc, box),
        "currency": CURRENCY.get(cc) or money or " and ".join(dict.fromkeys(currency)), "demonym": DEMONYM[cc] if cc in DEMONYM else re.sub(r", others$|\s*\(pronounced.*?\)", "", line(r"^demonym") or ""), "motto": said("Motto"), "anthem": said("Anthem") or said("National anthem"), "tld": domains(line(r"^internet tld") or "", cc),
        "calling": ", ".join(codes), "drives": next((r["l"] for r in wd["drives"] if r["cc"] == cc and cc not in NO_ROADS), None),
        "languages": languages[:6], "tongues": tables["language"].get(cc),
        # The box of North Korea gives religions without a source.
        "religions": None if cc == "KP" else split_equally(religions) if cc == "OM" else religions, "ethnic": tables["ethnic"][cc] if cc in MORE_GROUPS else share_table(box, r"^ethnic|^ancestr", tables["ethnic"].get(cc)), "lowest": low,
    }
    return {k: v for k, v in out.items() if v}


# ---------------------------------------------------------------- texts

LIMITS = {"about": 480, "history": 1500, "politics": 650, "geography": 650, "climate": 520, "economy": 700, "demographics": 520, "languages": 420, "religion": 420, "culture": 420,
          "farming": 520, "mining": 520, "energy": 520, "transport": 450, "flag": 420, "name": 620}


# The end of a sentence that only announces a list
ANNOUNCES = re.compile(r"\b(?:as follows|are|is|was|were|includes?|including|states?|stated|suggested|reads?|such as|(?:reported|produced) in \d{4}|following(?: \w+)*):$")
# Last entries of lists, and an old quotation that needs an explanation
ENTRIES = ("A contraction of uğuz", "In addition to smaller productions", "Lying on Cape Breton")
# Introductions that are tables of figures or half in Spanish
NO_TEXT = {("AS", "demographics"), ("BG", "demographics"), ("BI", "farming"), ("DK", "culture"), ("EG", "energy"), ("IN", "religion"), ("IQ", "demographics"), ("MS", "transport"), ("NP", "religion"), ("SV", "languages")}


def paragraphs(text):
    """The paragraphs of an article. A line break inside a sentence goes, and so does a list of short entries with the sentence that announces it."""
    lines, out, listing = [x.strip() for x in (text or "").split("\n") if x.strip()], [], False
    whole = lambda x: len(x) >= 40 and not x[0].islower() and not x.startswith(ENTRIES) and re.search(r"""[.!?]["”']?$""", x)
    for i, line in enumerate(lines):
        if listing and not whole(line): continue
        listing = False
        if line.endswith(":") and not (i + 1 < len(lines) and whole(lines[i + 1])):
            listing = True; line = re.sub(r"(?:(?<=[.!?]) |^)(?:(?![.!?] ).)*:$", "", line) if ANNOUNCES.search(line) else line[:-1] + "."
        if out and out[-1].endswith(","): out[-1] += " " + line
        elif line: out.append(line)
    return out


# The first paragraph falls away here, and the next one is a good start. Elsewhere it is often old or a table.
LATER = {("AT", "politics"), ("LU", "energy"), ("NL", "energy")}


def prose(text, limit, later=False):
    """The beginning of a text in its paragraphs, up to the end of a sentence."""
    out = []
    for paragraph in paragraphs(text):
        left = limit - sum(map(len, out))
        if len(paragraph.strip()) < 40 or left < 120:
            continue
        got = wiki.tidy(paragraph, left)
        if got.endswith("…") and out: break  # half a sentence after whole ones
        if not got and later: continue
        if got: out.append(got)
        if len(got) < 0.75 * len(paragraph.strip()): break  # the paragraph was cut
    return "\n".join(out)


def texts():
    """{cc: {subject: [title of the article, text]}}, shortened from Wikipedia."""
    names_, found = names(), topics(); intro, origin = wiki.articles([t for t, _ in names_.values()]), wiki.origins([t for t, _ in names_.values()]); out = {}
    for cc, (title, _) in names_.items():
        raw = {"about": [intro[title][0], intro[title][1]], **found[cc], "name": [title, origin[title]]}; used = set()
        out[cc] = {}
        for key, limit in LIMITS.items():
            if key not in raw or (cc, key) in NO_TEXT or key != "name" and raw[key][0] in used:
                continue
            used.add(raw[key][0]); text = prose(raw[key][1], limit, (cc, key) in LATER)
            if len(text) >= 60: out[cc][key] = [raw[key][0], text]
    return out


def fetch():
    """Everything that this file reads from Wikipedia and Wikidata. The answers stay in .atlas-cache/raw/wiki."""
    titles = [title for title, _ in names().values()]
    wikidata(); wiki.boxes(titles); topics(); wiki.articles(titles); wiki.origins(titles)


# ---------------------------------------------------------------- measured on the outlines

# Neighbours whose outlines do not follow exactly the same line: rivers that belong to both, or a border that was never marked.
LOOSE = [("AR", "CL"), ("BD", "MM"), ("DE", "LU"), ("DZ", "EH"), ("EH", "MA"), ("ER", "SD"), ("HR", "RS")]
ACROSS = {("IL", "SY"): "across the Golan Heights"}


def borders():
    """{cc: {"borders": [[neighbour, km], …], "coast": km}}, measured on the outlines of the atlas."""
    codes, extra = list(pd.read_parquet(WORK / "countries.parquet", columns=["cc"]).cc), gpd.read_parquet(WORK / "disputed.parquet").geometry.values
    starts, ends, owner = [], [], []
    def take(shape, i):
        xy, ring = shapely.get_coordinates(shapely.get_parts(shapely.boundary(shape)), return_index=True); same = ring[1:] == ring[:-1]
        starts.append(xy[:-1][same]); ends.append(xy[1:][same]); owner.append(np.full(same.sum(), i))
    spots = shapely.point_on_surface(extra); held = np.zeros(len(extra), bool)
    for i, cc in enumerate(codes):  # one outline after the other: all of them need several GB
        shape = outlines("countries", cc).geometry[0]; take(shape, i); held |= shapely.contains(shape, spots)
    # Areas such as the Golan Heights and Bir Tawil belong to no outline. Their edge is no coast.
    for i, shape in enumerate(extra[~held]): take(shape, len(codes) + i)
    a, b, own = np.concatenate(starts), np.concatenate(ends), np.concatenate(owner)
    km = Geod(ellps="WGS84").inv(a[:, 0], a[:, 1], b[:, 0], b[:, 1])[2] / 1000
    # Two neighbours share the same line, point by point. A segment that appears twice is a border, all others are coast.
    key = lambda p: np.round(p[:, 0] * 1e7).astype(np.int64) * 4_000_000_007 + np.round(p[:, 1] * 1e7).astype(np.int64)
    first, last = key(a), key(b); low, high = np.minimum(first, last), np.maximum(first, last); order = np.lexsort((high, low))
    twice = np.flatnonzero((low[order][1:] == low[order][:-1]) & (high[order][1:] == high[order][:-1]) & (own[order][1:] != own[order][:-1]))
    one, two = order[twice], order[twice + 1]; free = np.ones(len(own), bool); free[one] = free[two] = False
    pairs, at = np.unique(np.minimum(own[one], own[two]) * 1000 + np.maximum(own[one], own[two]), return_inverse=True)
    shared = {(int(p) // 1000, int(p) % 1000): k for p, k in zip(pairs, np.bincount(at, km[one]))}
    coast = np.bincount(own[free], km[free], len(codes) + (~held).sum())
    for x, y in ((codes.index(x), codes.index(y)) for x, y in LOOSE):
        found = []
        for i, j in ((x, y), (y, x)):
            mine = np.flatnonzero(free & (own == i)); other = outlines("countries", codes[j]).geometry[0]; shapely.prepare(other); beside = shapely.dwithin(shapely.points((a[mine] + b[mine]) / 2), other, 0.005)
            found.append(km[mine[beside]].sum()); coast[i] -= found[-1]
        shared[(x, y)] = shared.get((x, y), 0) + sum(found) / 2
    out = {cc: {"borders": [], "coast": float(coast[i]) if coast[i] > 1 else 0} for i, cc in enumerate(codes)}
    for (x, y), k in sorted(shared.items(), key=lambda r: -r[1]):
        if y < len(codes) and k > 0.02:
            out[codes[x]]["borders"].append([codes[y], float(k)]); out[codes[y]]["borders"].append([codes[x], float(k)])
    for (x, y), note in ACROSS.items():
        out[x]["borders"].append([y, None, note]); out[y]["borders"].append([x, None, note])
    # A country without a sea keeps only the small gaps between two outlines.
    for rec in out.values():
        if rec["coast"] < 0.02 * sum(r[1] or 0 for r in rec["borders"]) and rec["coast"] < 15: rec["coast"] = 0
    return out


# ---------------------------------------------------------------- the land

# The highest point where Wikidata has none, several heights or a wrong one, or a mountain of a territory with its own page: height, or name, height and position.
# A 1 at the end: nobody has named the place, and the height comes from the terrain model of the map.
HIGHEST = {
    "AS": 966, "AX": 129, "AZ": 4466, "DZ": 2908, "GG": 114, "GH": 885, "GU": 406, "IR": 5610, "SA": 3015, "SM": 739, "VN": 3147,
    "AI": ["Crocus Hill", 73, -63.0706, 18.2119], "AL": ["Mount Korab", 2764, 20.5467, 41.7903], "AU": ["Mount Kosciuszko", 2228, 148.2635, -36.4558], "BD": ["Mowdok Taung (Saka Haphong)", 1054, 92.6097, 21.7866], "BH": ["Jabal ad Dukhan", 134, 50.5444, 26.0389], "BM": ["Town Hill", 79, -64.7333, 32.3167],
    "CO": ["Pico Cristóbal Colón", 5775, -73.6867, 10.8383], "CW": ["Christoffelberg", 372, -69.1233, 12.3369], "CX": ["Murray Hill", 361, 105.5808, -10.4833], "FI": ["Halti", 1324, 21.265, 69.308], "GI": ["Rock of Gibraltar", 426, -5.3431, 36.1258],
    "GY": ["Mount Roraima", 2772, -60.7383, 5.2], "IL": ["Mount Meron", 1208, 35.4122, 32.9975], "JE": ["Les Platons", 143, -2.1055, 49.2479], "KY": ["The Bluff", 43, -79.7429, 19.7425], "MK": ["Mount Korab", 2764, 20.5467, 41.7903], "MS": ["Soufrière Hills", 1050, -62.1833, 16.7167], "MV": ["Mount Villingili, Addu Atoll", 5, 73.1936, -0.6786],
    "NC": ["Mont Panié", 1629, 164.7706, -20.5883], "NF": ["Mount Bates", 319, 167.94, -29.0112], "NL": ["Vaalserberg", 322, 6.0208, 50.7547], "PN": ["Pawala Valley Ridge", 347, -130.1133, -25.0683],
    "RS": ["Midžor", 2169, 22.6819, 43.3939], "SX": ["Mount Flagstaff", 383, -63.0528, 18.0644], "TW": ["Yushan", 3952, 120.9573, 23.47], "TZ": ["Kilimanjaro", 5895, 37.359, -3.0651], "VG": ["Mount Sage", 523, -64.65, 18.4],
    # In Wikidata only with the World Factbook as the source; these are from the Wikipedia articles of the mountains.
    "AF": ["Noshaq", 7492, 71.8283, 36.4317], "FJ": ["Mount Tomanivi", 1324, 178.0167, -17.6331], "MN": ["Khüiten Peak", 4356, 87.8189, 49.1458], "MX": ["Pico de Orizaba", 5636, -97.27, 19.03], "TN": ["Jebel ech Chambi", 1544, 8.6831, 35.2067], "VA": ["Vatican Hill", 75, 12.4503, 41.9036],
    "EH": ["Rise in the east, near Mauritania", 610, -10.817, 26.236, 1], "GM": ["Rise in the Upper River Region", 60, -13.9, 13.363, 1], "KW": ["Rise near the Al-Salmi border post", 290, 46.64, 29.1, 1],
    "SN": ["Hill near Népen Diakha", 600, -11.991, 12.405, 1], "NU": ["Rise near Mutalau", 68, -169.8278, -18.9686],
}


def highest():
    """{cc: [name, metres, lng, lat, 1 when the height comes from the terrain model]}."""
    out = {}
    for cc, points in wiki.summits().items():
        name, lng, lat, metres = max(points, key=lambda p: p[3] or 0)
        if metres: out[cc] = [name, round(metres), round(lng, 4), round(lat, 4)]
    for cc, own in HIGHEST.items():
        out[cc] = own if isinstance(own, list) else [out[cc][0], own, *out[cc][2:]]
    return out


def airports():
    """{cc: [airports with scheduled flights, all airports and airfields]}."""
    d = pd.read_csv(RAW / "ourairports/airports.csv", keep_default_na=False)
    d = d[~d.type.isin(["closed", "heliport", "balloonport"])]; cc = d.iso_country.where(d.iso_region != "FI-01", "AX")
    return {c: [int((g.scheduled_service == "yes").sum()), len(g)] for c, g in d.groupby(cc) if c in PLACES}


def settlers():
    """{cc: {year: people}} for the small territories that the tables of the United Nations leave out."""
    out = {}
    for r in wikidata()["people"]: out.setdefault(r["cc"], {})[int(r["t"][:4])] = float(r["n"])
    return out


def plural(word):
    return word[:-1] + "ies" if re.search(r"[^aeiou]y$", word) else word + ("es" if re.search(r"(?:s|x|ch|sh)$", word) else "s")


def divisions():
    """How each place is divided: "26 states and the Federal District", or the counted regions of the map: "16 states"."""
    units, towns = pd.read_parquet(WORK / "units.parquet", columns=["cc", "key"]), json.loads((WORK / "towns.json").read_text())["regions"]; out = {}
    for cc, keys in units.groupby("cc").key:
        words = [KIND_OF.get(k) or KINDS.get(cc) or (towns.get(k, {}).get("kind") or "").replace("_", " ").strip().lower() for k in keys]
        if len(words) > 1 and len(set(words)) == 1 and words[0]: out[cc] = f"{len(words)} {plural(words[0])}"
        elif cc not in DIVISIONS: print(f"  divisions: {cc} needs a text in names.py: {len(words)} regions, {sorted(set(words))}", flush=True)
    return {cc: t for cc in PLACES if (t := DIVISIONS.get(cc, out.get(cc, "")).strip("-"))}


def memberships(cc):
    """The main organisations of which a place is a member."""
    groups = [g for g in MEMBERS if cc in MEMBERS[g].split() or (cc, g) in MEMBER_NOTES]
    return ", ".join(g + (f" ({note})" if (note := MEMBER_NOTES.get((cc, g))) else "") for g in groups)


def digits(v, n=3):
    """A length with n digits that count: 15,734 km is 15,700 km."""
    return 0 if not v else round(v, max(0, n - 1 - int(math.floor(math.log10(abs(v)))))) if v < 100 else int(round(v, n - 1 - int(math.floor(math.log10(v)))))


def collect():
    """{cc: (facts, texts)} for every place."""
    titles, wd, living = names(), wikidata(), agencies.headcount(); tables = {k: census(k, living) for k in ("religion", "ethnic", "language")}; tables["language"]["US"] = languages_us()
    boxes, around, tops, risk, fields, parts, regimes, written = wiki.boxes([t for t, _ in titles.values()]), borders(), highest(), agencies.hazards(), airports(), divisions(), agencies.regimes(), texts()
    rivers, lakes, out = waters(wd["rivers"], 1e3), waters(wd["lakes"], 1e6), {}
    for cc, (title, _) in titles.items():
        box = Box(boxes[title]); edge = around.get(cc, {"borders": [], "coast": 0})
        rec = {
            "official": OFFICIAL_NAMES.get(cc) or box.official, "local": LOCAL_NAMES.get(cc), "capital": CAPITALS.get(cc), "divisions": parts.get(cc), "memberships": memberships(cc), **one(cc, box, wd, tables),
            "highest": tops.get(cc), "borders": [[c, km and digits(km), *note] for c, km, *note in edge["borders"]], "coast": digits(edge["coast"]), "rivers": rivers.get(cc), "lakes": lakes.get(cc),
            "hazards": risk.get(cc), "airports": fields.get(cc), "regime": regimes.get(cc),
        }
        out[cc] = (curly({k: v for k, v in rec.items() if v}), written.get(cc, {}))
    return out
