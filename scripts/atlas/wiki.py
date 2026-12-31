"""Polite, cached access to Wikidata labels and Wikipedia introductions."""
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request

from common import CACHE, curly, neat

AGENT = {"User-Agent": "atlas-data-fetch/1.0"}


def read(request, tries=28):
    """Read one answer. When the server says how long to wait, wait that long."""
    for attempt in range(tries):
        wait, reason = min(60, 3 + 3 * attempt), "maxlag"
        try:
            with urllib.request.urlopen(request, timeout=90) as r:
                data = json.load(r)
            if data.get("error", {}).get("code") != "maxlag":
                return data
        except urllib.error.HTTPError as error:
            if error.code not in (429, 500, 502, 503, 504):
                raise
            wait, reason = max(wait, int(error.headers.get("Retry-After") or 0) + 1), f"HTTP {error.code}"
        except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError) as error:
            reason = f"{type(error).__name__}: {error}"
        if attempt > 2:
            print(f"waiting {wait} s, {reason}", flush=True)
        time.sleep(wait)
    raise RuntimeError("the Wikimedia service stayed busy")


def ask(host, **params):
    query = urllib.parse.urlencode({"format": "json", "formatversion": 2, "maxlag": 5, **params})
    return read(urllib.request.Request(f"https://{host}/w/api.php?{query}", headers=AGENT))


def sparql(query):
    body = urllib.parse.urlencode({"query": query}).encode()
    answer = read(urllib.request.Request("https://query.wikidata.org/sparql", data=body, headers={**AGENT, "Accept": "application/sparql-results+json"}))
    return [{k: v["value"] for k, v in row.items()} for row in answer["results"]["bindings"]]


class Store:
    """A JSON file of answers, so that a second run asks only for what is new."""

    def __init__(self, name):
        self.path = CACHE / "raw/wiki" / f"{name}.json"
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.data = json.loads(self.path.read_text()) if self.path.exists() else {}

    def save(self):
        self.path.write_text(json.dumps(self.data, ensure_ascii=False))


def entities(ids):
    """English label, short description and Wikipedia title for each Wikidata id."""
    store = Store("entities")
    todo = [i for i in dict.fromkeys(ids) if i and store.data.get(i, [None])[0] is None]
    for k in range(0, len(todo), 700):
        part = todo[k : k + 700]
        # "mul" is the label that Wikidata uses when a name is the same in many languages.
        rows = sparql(f"""SELECT ?i ?l ?m ?d ?t WHERE {{ VALUES ?i {{ {" ".join("wd:" + i for i in part)} }}
            OPTIONAL {{ ?i rdfs:label ?l FILTER(LANG(?l) = "en") }} OPTIONAL {{ ?i rdfs:label ?m FILTER(LANG(?m) = "mul") }} OPTIONAL {{ ?i schema:description ?d FILTER(LANG(?d) = "en") }}
            OPTIONAL {{ ?a schema:about ?i ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?t }} }}""")
        found = {r["i"].rsplit("/", 1)[1]: [r.get("l") or r.get("m") or "", r.get("d"), r.get("t")] for r in rows}
        for i in part:
            store.data[i] = found.get(i, ["", None, None])
        store.save(); print("wikidata", k + len(part), "/", len(todo), flush=True)
        time.sleep(1)
    store.save()
    return store.data


# Leaves out the statements ?s that quote the CIA World Factbook (Q11191) or a site that repeats it.
NO_FACTBOOK = """FILTER NOT EXISTS { ?s prov:wasDerivedFrom ?f . ?f pr:P248 wd:Q11191 }
    FILTER NOT EXISTS { ?s prov:wasDerivedFrom ?g . ?g pr:P854 ?u . FILTER(REGEX(STR(?u), "cia[.]gov|worldpopulationreview|indexmundi|worldatlas", "i")) }"""


def sizes(ids):
    """The population and the area in km² that Wikidata gives for each entry (None when it gives none): the preferred or the newest figure."""
    store = Store("sizes")
    todo = [i for i in dict.fromkeys(ids) if i and i not in store.data]
    asked = (("P1082", "psv", 1), ("P2046", "psn", 1e-6))  # psn: the same amount in square metres
    for k in range(0, len(todo), 300):
        part = todo[k : k + 300]; best = {}
        for prop, form, unit in asked:
            for r in sparql(f"""SELECT ?i ?v ?r ?t WHERE {{ VALUES ?i {{ {" ".join("wd:" + i for i in part)} }}
                ?i p:{prop} ?s . ?s {form}:{prop} ?n ; wikibase:rank ?r . ?n wikibase:quantityAmount ?v . OPTIONAL {{ ?s pq:P585 ?t }} {NO_FACTBOOK} }}"""):
                key, order = (r["i"].rsplit("/", 1)[1], prop), (r["r"].endswith("PreferredRank"), r.get("t", ""))
                if float(r["v"]) > 0 and not r["r"].endswith("DeprecatedRank") and (key not in best or order > best[key][0]):
                    best[key] = (order, float(r["v"]) * unit)
            time.sleep(1)
        for i in part:
            store.data[i] = [best[i, prop][1] if (i, prop) in best else None for prop, _, _ in asked]
        store.save()
    return store.data


def people(ids):
    """All dated population figures that Wikidata gives for each entry: [[people, "2022-08-01", True for the preferred figure], …]."""
    store = Store("people")
    todo = [i for i in dict.fromkeys(ids) if i not in store.data]
    for k in range(0, len(todo), 200):
        part = todo[k : k + 200]; found = {}
        for r in sparql(f"""SELECT ?i ?v ?t ?r WHERE {{ VALUES ?i {{ {" ".join("wd:" + i for i in part)} }}
            ?i p:P1082 ?s . ?s ps:P1082 ?v ; pq:P585 ?t ; wikibase:rank ?r . {NO_FACTBOOK} }}"""):
            if float(r["v"]) > 0 and not r["r"].endswith("DeprecatedRank"):
                found.setdefault(r["i"].rsplit("/", 1)[1], []).append([int(float(r["v"])), r["t"][:10], r["r"].endswith("PreferredRank")])
        for i in part:
            store.data[i] = sorted(found.get(i, []), key=lambda x: (x[1], x[2]))
        store.save(); time.sleep(1)
    return {i: [f for f in rows if f[1][:1].isdigit()] for i, rows in store.data.items()}  # an unknown date is a web address, a year before our era starts with a minus


def positions(ids):
    """The position [lng, lat] and the country codes that Wikidata gives for each entry."""
    store = Store("where")
    todo = [i for i in dict.fromkeys(ids) if i and i not in store.data]
    for k in range(0, len(todo), 600):
        part = todo[k : k + 600]
        rows = sparql(f"""SELECT ?i (SAMPLE(?c) AS ?at) (GROUP_CONCAT(DISTINCT ?p; separator=" ") AS ?cc) WHERE {{ VALUES ?i {{ {" ".join("wd:" + i for i in part)} }}
            OPTIONAL {{ ?i wdt:P625 ?c }} OPTIONAL {{ ?i wdt:P17 ?n . ?n wdt:P297 ?p }} }} GROUP BY ?i""")
        found = {r["i"].rsplit("/", 1)[1]: [[*map(float, r["at"][6:-1].split())] if r.get("at", "").startswith("Point(") else None, r.get("cc", "").split()] for r in rows}
        for i in part:
            store.data[i] = found.get(i, [None, []])
        store.save(); time.sleep(1)
    return store.data


def by_geonames(numbers):
    """The Wikidata entries that carry each GeoNames number."""
    store = Store("geonames")
    todo = [n for n in dict.fromkeys(map(str, numbers)) if n not in store.data]
    for k in range(0, len(todo), 1500):
        part = todo[k : k + 1500]
        found = {}
        for r in sparql(f"SELECT ?g ?i WHERE {{ VALUES ?g {{ {' '.join(json.dumps(n) for n in part)} }} ?i wdt:P1566 ?g }}"):
            found.setdefault(r["g"], []).append(r["i"].rsplit("/", 1)[1])
        for n in part:
            store.data[n] = sorted(found.get(n, []))
        store.save(); time.sleep(1)
    return store.data


def ids_of(titles):
    """Wikidata id for each English Wikipedia title."""
    store = Store("titles")
    todo = [t for t in dict.fromkeys(titles) if t and t not in store.data]
    for k in range(0, len(todo), 50):
        part = todo[k : k + 50]
        query = ask("en.wikipedia.org", action="query", prop="pageprops", ppprop="wikibase_item", redirects=1, titles="|".join(part)).get("query", {})
        moved = {m["from"]: m["to"] for step in ("normalized", "redirects") for m in query.get(step, [])}
        found = {p["title"]: p.get("pageprops", {}).get("wikibase_item") for p in query.get("pages", [])}
        for t in part:
            end = t
            for _ in range(3):
                end = moved.get(end, end)
            store.data[t] = found.get(end)
        if k % 500 == 0:
            store.save(); print("titles", k, "/", len(todo), flush=True)
        time.sleep(1)
    store.save()
    return store.data


def intros(titles):
    """The introduction of each English Wikipedia article, as plain text."""
    store = Store("intros")
    todo = [t for t in dict.fromkeys(titles) if t and t not in store.data]
    for k in range(0, len(todo), 20):
        part = todo[k : k + 20]
        query = ask("en.wikipedia.org", action="query", prop="extracts", exintro=1, explaintext=1, exlimit=20, redirects=1, titles="|".join(part)).get("query", {})
        moved = {}
        for step in ("normalized", "redirects"):
            for m in query.get(step, []):
                moved[m["from"]] = m["to"]
        text = {p["title"]: p.get("extract", "") for p in query.get("pages", [])}
        for t in part:
            end = t
            for _ in range(3):
                end = moved.get(end, end)
            store.data[t] = text.get(end, "")
        if k % 500 == 0:
            store.save(); print("wikipedia", k, "/", len(todo), flush=True)
        time.sleep(1)
    store.save()
    return store.data


def articles(titles):
    """The title and the introduction of the article that each title leads to: {asked: [title, text]}. Without an article the text is empty."""
    store = Store("articles")
    todo = [t for t in dict.fromkeys(titles) if t and t not in store.data]
    for k in range(0, len(todo), 20):
        part = todo[k : k + 20]
        query = ask("en.wikipedia.org", action="query", prop="extracts", exintro=1, explaintext=1, exlimit=20, redirects=1, titles="|".join(part)).get("query", {})
        moved = {m["from"]: m["to"] for step in ("normalized", "redirects") for m in query.get(step, [])}
        text = {p["title"]: p.get("extract", "") for p in query.get("pages", [])}
        for t in part:
            end = t
            for _ in range(3):
                end = moved.get(end, end)
            store.data[t] = [end, text.get(end, "")]
        if k % 500 == 0:
            store.save(); print("topic articles", k, "/", len(todo), flush=True)
        time.sleep(1)
    store.save()
    return store.data


def origins(titles):
    """The section about the name of the place in each article, as plain text."""
    store = Store("origins")
    todo = [t for t in dict.fromkeys(titles) if t and t not in store.data]
    for n, title in enumerate(todo):
        page = ask("en.wikipedia.org", action="query", prop="extracts", explaintext=1, exsectionformat="wiki", redirects=1, titles=title)["query"]["pages"][0]
        found = re.search(r"^==\s*(?:Etymology|Names?|Toponymy|Etymology and (?:names?|terminology)|Names? and etymology|Origin of the name)[^=\n]*==\s*$(.*?)(?=^==[^=]|\Z)", page.get("extract", ""), flags=re.M | re.S | re.I)
        store.data[title] = re.sub(r"^=+.*=+\s*$", "", found[1], flags=re.M).strip()[:4000] if found else ""
        if n % 25 == 24:
            store.save(); print("names", n + 1, "/", len(todo), flush=True)
        time.sleep(0.8)
    store.save()
    return store.data


def boxes(titles):
    """The country box of each English Wikipedia article as HTML, the references of the article by name, and the main article that each section points to."""
    store = Store("boxes")
    todo = [t for t in dict.fromkeys(titles) if t and t not in store.data]
    for n, title in enumerate(todo):
        page = ask("en.wikipedia.org", action="parse", page=title, prop="text|revid", section=0, redirects=1, disablelimitreport=1)["parse"]
        text, at, depth, end = page["text"], page["text"].find('<table class="infobox'), 0, 0
        for tag in re.finditer(r"<(/?)table\b[^>]*>", text[at:]) if at >= 0 else ():
            depth += -1 if tag[1] else 1
            if not depth:
                end = at + tag.end(); break
        source = ask("en.wikipedia.org", action="query", prop="revisions", rvprop="content", rvslots="main", redirects=1, titles=title)["query"]["pages"][0]["revisions"][0]["slots"]["main"]["content"]
        main = {}
        for section, body in re.findall(r"^==\s*([^=].*?)\s*==\s*$(.*?)(?=^==[^=]|\Z)", source, flags=re.M | re.S):
            found = re.search(r"\{\{\s*(?:main|main article|see also|further)\s*\|([^|}#]+)", body[:900], flags=re.I)
            main[section] = found[1].strip() if found else None
        store.data[title] = {"rev": page["revid"], "box": text[at:end], "notes": text[end:], "main": main,
                             "refs": {name.strip(): re.sub(r"\s+", " ", body)[:900] for name, body in re.findall(r"<ref[^>/]*?name\s*=\s*[\"']?([^\"'/>]+)[\"']?[^>/]*>(.*?)</ref>", source, flags=re.S)}}
        if n % 25 == 24:
            store.save(); print("country boxes", n + 1, "/", len(todo), flush=True)
        time.sleep(0.8)
    store.save()
    return store.data


CITY_FIELD = re.compile(r"\|\s*(population_total|population_as_of|population_est|pop_est_as_of|population_urban|population_metro|population_footnotes)\s*=(.*?)(?=\n\s*\||\n\s*\}\}|\Z)", re.S)


def city_boxes(titles):
    """The people in the info box of each article about a city or a region, as written there and with the references: {title: {"population_total": "1,234,567<ref>…</ref>", …}}."""
    store = Store("cityboxes")
    todo = [t for t in dict.fromkeys(titles) if t and t not in store.data]
    for k in range(0, len(todo), 15):
        part = todo[k : k + 15]; answer = ask("en.wikipedia.org", action="query", prop="revisions", rvprop="content", rvslots="main", redirects=1, titles="|".join(part))["query"]
        moved = {m["from"]: m["to"] for m in answer.get("normalized", []) + answer.get("redirects", [])}; found = {}
        for page in answer.get("pages", []):
            text = page["revisions"][0]["slots"]["main"]["content"] if page.get("revisions") else ""
            notes = {name.strip(): body for name, body in re.findall(r"<ref[^>/]*?name\s*=\s*[\"']?([^\"'/>]+)[\"']?[^>/]*>(.*?)</ref>", text, flags=re.S)}; fields = {}
            for field, value in CITY_FIELD.findall(text[:60000]):  # "<ref name=x/>" stands for the note with that name
                fields.setdefault(field, re.sub(r"\s+", " ", re.sub(r"<ref[^>]*?name\s*=\s*[\"']?([^\"'/>]+?)[\"']?\s*/>", lambda m: f"<ref>{notes.get(m[1].strip(), '')}</ref>", value)).strip()[:1500])
            found[page["title"]] = {f: v for f, v in fields.items() if v}
        for t in part: store.data[t] = found.get(moved.get(moved.get(t, t), moved.get(t, t)), {})
        store.save(); time.sleep(3)
        if k % 300 == 285: print("city boxes", k + 15, "/", len(todo), flush=True)
    return store.data


ABBREVIATION = re.compile(r"(?:\b(?:St|Mt|Ste|Dr|Mr|Mrs|No|Nr|Jr|Sr|vs|ca?|approx|est|lit|Gen|Col|Lt|Capt|Pres|Prof|Fr|Bros|Co|Inc|Ltd|Hon|Rev|Sen|Rep|al|e\.g|i\.e|U\.S|U\.K|sq|pop)|(?<!°)\b[A-Z])\.$")


# Who is mayor or governor now goes out of date, and anybody can write a wrong name there.
OFFICE = r"(?:(?:deputy|vice|lord|chief|city|town|district|state|county|provincial|municipal|local government) )*(?:mayor|governor|w[aā]li|prefect|chair(?:man|person|woman)|commissioner|administrator|councill?or|president|member of parliament)\b(?!['’]s)"
LEADER = r"(?:President|Prime Minister|Chancellor|Premier|King|Queen|Emir|Sultan|Emperor|Crown Prince)"
PERSON = rf"(?:{LEADER} )?[A-Z][\w’'-]+(?: (?:[A-Z][\w’'-]*|bin|al))*"
CLAUSE = re.compile(rf", currently {PERSON}(?: since \d{{4}})?(?:, who [^.]*(?=\.$)|,|(?=\.$))|, {LEADER} {PERSON}(?=\.$)| and led by {LEADER} {PERSON}(?=\.$)|, (?:and )?(?:its|the) (?i:{OFFICE}) (?:is|being) [^\W\d_a-z].*$|, and [^\W\d_a-z][\w.’'-]+(?: [^\W\d_a-z][\w.’'-]+)+ (?:is|has been) the (?:current )?(?i:{OFFICE}).*$")
HOLDER = re.compile(
    rf"\b(?:[Cc]urrent|[Pp]resent|[Ii]ncumbent|[Ll]ast) (?i:{OFFICE})|(?:^|\b(?:[Tt]he|[Ii]ts|[Ii]t's) |['’]s )(?i:{OFFICE})[^.]{{0,90}}? (?:is|was|has been) (?!(?:The|A|An)\b)[^\W\d_a-z]"
    rf"|^[^\W\d_a-z][\w.’'-]+(?: [\w.’'-]+){{1,6}} (?:is|was|serves as|has been) (?:the |its |a )?(?:[\w-]+['’]s )?(?i:{OFFICE})(?! of (?:the )?[A-Z]\w+ (?:from|until|between))"
    rf"|\belected (?:as )?(?:the )?(?i:{OFFICE})|\b(?:led|headed|governed|run) by (?:its |the )?(?:[Mm]ayor|[Gg]overnor) [A-Z]|\bmayoralty\b|https?://"
    rf"|\b(?:is|are|monarchy|republic) (?:led|headed|governed|ruled|run) by (?:its |the )?(?:current )?{LEADER} [A-Z]|\b[Hh]ead of (?:the )?(?:government|state) since \d{{4}} is\b|^{LEADER} [A-Z]\w+(?: [A-Z]\w*)* is the head of state")


# The atlas takes nothing from the World Factbook of the CIA, also not through a sentence in Wikipedia that quotes it or a site that repeats it.
FACTBOOK = re.compile(r"World Factbook|World Population Review|Index ?Mundi|World ?Atlas\b|(?:according to|estimated? by|estimates (?:of|from)|data (?:of|from)|figures (?:of|from)|reported by) (?:the )?(?:U\.?S\.? )?(?:CIA|Central Intelligence Agency)\b|\bCIA(?:['’]s)? (?:estimate|figure|data\b|World)")


# Sentences that only say what the article is about.
EMPTY = re.compile(r"\bmay (?:also )?refer to\b|\b[Tt]his (?:article|page|list|section)\b|^All figures are from\b|^(?:The )?[Dd]emographic(?:s| features| statistics)\b.* includes? .*\b(?:population density|other aspects)\b|^\w+(?: use)? in [^.]* describes\b"
                   r"|^(?:The )?demographics of [^.]* is about the demographic features\b|^This is a list\b|\bis the main article of\b|^(?:The demographic s|S)tatistics are from\b"
                   r"|\brefers to (?:the various forms of|the transportation networks|all agricultural)\b|\breflects energy policy and\b")

# Sentences that contradict the country box, the constitution or the same article, or that point to a list that is not shown.
WRONG = {"The two official languages are English and French.",
         "Bébédjia was a town in Logone Oriental Prefecture in Chad which was hit by a tornado on May 9, 2007, killing 14 people and injuring over 100.",
         "Legislative power is vested in the National Diet, which consists of the House of Representatives and the Senate.",
         "The House of Representatives has eighteen standing committees ranging in size from 20 to 50 members and the Senate has sixteen ranging from 10 to 45 members.", "Each of the above periods is marked by a dramatic change from the preceding time period, providing a way to define the history."}


# Pronunciations, numbers of references and notes to the editors in square brackets, positions that stand there twice, the name of a picture:
# "Nikki [ni.ki] is", "in 2010.[1]", "the 2022 census [INDEC]", "at 33.3036°N 62.14°E / 33.3036; 62.14"
NOISE = re.compile(r"(?:\s*(?:[A-Z][a-z]+(?: pronunciation)?: ?|pronounced ))?\s*\[(?:[^\]]*[ˈˌː\u0250-\u02af\u0300-\u036f][^\]]*|[a-zæøœ]{1,4}(?:\.[a-zæøœ]{1,4})+|[\d\s¹²³]+|[a-c]|fr|fa|de|es|INDEC|link removed|disputed statement)\]"
                   r"|\ufeff?\s*/ ?-?\d+\.\d+; ?-?\d+\.\d+|\s*Archived \d{4}-\d\d-\d\d at the Wayback Machine|^.{0,80}\.(?:jpe?g|png|svg) (?=[A-Z])")


def commas(text):
    """People with a comma before the last three digits: "a population of 40.090" is 40,090, but "an area of 38.447 km²" stays."""
    out, end = "", 0
    for m in re.finditer(r"(?<![\d.,-])\d{1,3}(?:\.\d{3})+(?![\d.,]*\d)", text):
        out += text[end : m.start()]; end, after = m.end(), text[m.end() : m.end() + 24]
        people = re.match(r" (?:inhabitants|people|persons|residents|males|females|of them)\b", after) or re.search(r"\bpopulations?\b(?!.*\bdensity\b)[^.;]*$", out[-70:]) and not re.match(r"\s*(?:[mb]illion|k?m\b|k?m²|sq|hectare|%|/)", after)
        out += m[0].replace(".", ",") if people else m[0]
    return out + text[end:]


def paired(text):
    """Every bracket with its partner: a lone ")" goes, a lone "(" is closed before the next comma or at the end of the sentence."""
    out, opened = [], []
    for c in text:
        if c == ")" and not opened: continue
        if c == ")": opened.pop()
        if c == "(": opened.append(len(out))
        out.append(c)
    text = "".join(out)
    for at in reversed(opened):
        at += re.search(r",(?= )|\.(?= [A-Z]|$)|$", text[at:]).start(); text = f"{text[:at]}){text[at:]}"
    return text


def mend(text, name=None):
    """An introduction without the faults that lost templates leave in the plain text. `name` stands in when the subject is lost."""
    text = re.sub(r"^((?:(?! is | was | lies )[^()]){2,120}?)[ ,;]*\([^()]*?[,;]?(?= (?:is|was|lies) )", lambda m: m[1] + "," * ("," in m[1]), text)  # "Kushtia (Bengali: কুষ্টিয়া is a city"
    if name:
        text = re.sub(rf"^{re.escape(name)}(?=(?:is|was) )", lambda m: f"{name} ", text)  # "Emmeloordis the administrative centre"
        text = re.sub(r"^(?:(?:(?!\. )[^()]){0,200}?\),? )?(?=(?:is|was) )", lambda m: f"{name} ", text, count=1)  # "is a town in Norway", "Wynyard wi-nyuhd) is a town"
    text = re.sub(r"(\d) (\d{4} [Cc]ensus\))", r"\1 (\2", text.replace(" (a and ", " and "))
    text = re.sub(r"(?<=[a-z\d)])\.(?=[A-Z][a-z])", ". ", re.sub(r"(?<=[a-z]),(?=[A-Za-z])", ", ", text))
    return commas(re.sub(r"^((?:(?! is | was )[^,.;()]){2,60})[,;]+(?= (?:is|was) )", r"\1", text))  # "Ratlam, is a city"


def tidy(text, limit=430, name=None):
    """First sentences of an introduction, without pronunciations and other names in brackets."""
    text = NOISE.sub("", re.sub(r"\s+", " ", text or "").strip())
    text = re.sub(r"\b(k?m|mi)([23])\b", lambda m: m[1] + "²³"[int(m[2]) - 2], text.strip())
    text = re.sub(r"\(\s*[;,]\s*", "(", re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", text))  # "Semey (; Kazakh: …", "[[Middle Mortlock Islands]]"
    head, tail = text[:700], text[700:]
    for _ in range(4):
        head = re.sub(r"\s*\((?:[^()])*\)", lambda m: m.group(0) if re.fullmatch(r"\s*\((?:[\d,.]+ (?:sq )?(?:mi|ft|km²?|m|miles|feet)|\d[\d,.\s–-]*)\)", m.group(0)) else "", head)
    text = mend(neat(re.sub(r"\s+([,.;:])", r"\1", re.sub(r",\s*,", ",", head) + tail)), name)
    text = curly(re.sub(r',(?=\.)|(?<=[^.]\.)(["”]?)\.(?!\.)', r"\1", text))
    sentences = []
    for piece in re.findall(r".+?(?:[.!?](?=\s+[A-Z0-9\"“‘(])|$)", text):
        if sentences and ABBREVIATION.search(sentences[-1]):
            sentences[-1] += piece
        else:
            sentences.append(piece)
    out, left = "", False
    for sentence in sentences:
        cut = CLAUSE.sub("", sentence.strip())
        if cut != sentence.strip() and not re.match(r"(?:As|In|Since)\b", cut):
            sentence = f" {cut.rstrip('. ')}."
        # A sentence that points back to one that was left out goes with it.
        left = bool(FACTBOOK.search(sentence) or EMPTY.search(sentence.strip()) or HOLDER.search(sentence.strip()) and "seat of" not in sentence or left and re.match(r"(?:This|These|Both|He|She|They|His|Her|Previous)\b", sentence.strip()))
        if left or sentence.strip() in WRONG:
            continue
        if out and len(out) + len(sentence) > limit:
            break
        out += sentence
    out = paired(out.strip())
    if len(out) <= limit + 160:
        return out
    stops = [m.start() for m in re.finditer(r"[;,] ", out[:limit])]
    return (out[: stops[-1]] if stops and stops[-1] > limit / 2 else out[:limit].rsplit(" ", 1)[0]) + "…"


def spots(titles):
    """The position [lng, lat] in the English Wikipedia, for each article that gives one."""
    out, titles = {}, list(dict.fromkeys(t for t in titles if t))
    for k in range(0, len(titles), 50):
        query = ask("en.wikipedia.org", action="query", prop="coordinates", colimit=500, redirects=1, titles="|".join(titles[k : k + 50])).get("query", {})
        moved = {m["from"]: m["to"] for step in ("normalized", "redirects") for m in query.get(step, [])}
        at = {p["title"]: [p["coordinates"][0]["lon"], p["coordinates"][0]["lat"]] for p in query.get("pages", []) if p.get("coordinates")}
        out |= {t: at[end] for t in titles[k : k + 50] if (end := moved.get(moved.get(t, t), moved.get(t, t))) in at}
        time.sleep(1)
    return out


def fields():
    """Oil and gas fields with a position, from Wikidata (CC0). `spot` is the position in the article, which is right more often."""
    path = CACHE / "raw/wiki/fields.json"
    if path.exists():
        return
    found, country = {}, {}
    for good, kinds in (("oil", ("Q211748", "Q4291415", "Q12132769")), ("gas", ("Q1349255", "Q4291415"))):
        for kind in kinds:
            for r in sparql(f"SELECT ?i ?c ?p WHERE {{ ?i wdt:P31 wd:{kind} ; wdt:P625 ?c ; wdt:P17 ?p }}"):
                f = found.setdefault(r["i"].rsplit("/", 1)[1], {"goods": [], "at": r["c"], "p": r["p"].rsplit("/", 1)[1]})
                f["goods"] = sorted({*f["goods"], good})
    for r in sparql("SELECT ?p ?c WHERE { ?p wdt:P297 ?c }"):
        country[r["p"].rsplit("/", 1)[1]] = r["c"]
    facts = entities(found); spot = spots([facts[q][2] for q in found])
    rows = [{"cc": country.get(f["p"]), "goods": f["goods"], "at": f["at"], "spot": spot.get(facts[q][2]), "name": facts[q][0], "title": facts[q][2]} for q, f in found.items() if f["at"].startswith("Point(")]
    path.write_text(json.dumps(rows, ensure_ascii=False))


def mines():
    """Mines with a position, from Wikidata (CC0). They give the place of yearbook sites that name only a region."""
    path = CACHE / "raw/wiki/mines.json"
    if path.exists():
        return
    kinds = {r["c"].rsplit("/", 1)[1]: r["l"] for step in ("wdt:P279", "wdt:P279/wdt:P279") for r in sparql(f'SELECT DISTINCT ?c ?l WHERE {{ ?c {step} wd:Q820477 . ?c rdfs:label ?l FILTER(LANG(?l) = "en") }}')}
    country = {r["p"]: r["c"] for r in sparql("SELECT ?p ?c WHERE { ?p wdt:P297 ?c }")}
    found = {}
    for kind in ["Q820477", *kinds]:
        for r in sparql(f"SELECT ?i ?c ?p WHERE {{ ?i wdt:P31 wd:{kind} ; wdt:P625 ?c ; wdt:P17 ?p }}"):
            if r["c"].startswith("Point(") and r["p"] in country:
                f = found.setdefault(r["i"].rsplit("/", 1)[1], {"cc": country[r["p"]], "at": r["c"], "kinds": []})
                f["kinds"].append(kinds.get(kind, "mine"))
        time.sleep(0.5)
    facts = entities(found)
    path.write_text(json.dumps([{**f, "name": facts[q][0], "what": facts[q][1], "title": facts[q][2]} for q, f in found.items() if facts[q][0]], ensure_ascii=False))
    print("mines from Wikidata", len(found))


def power():
    """Power stations of 300 MW and more, with position, class and state, from Wikidata (CC0)."""
    path = CACHE / "raw/wiki/power.json"
    if path.exists():
        return
    short = lambda rows: [{k: v.rsplit("/", 1)[1] if v.startswith("http://www.wikidata.org/entity/") else v for k, v in r.items()} for r in rows]
    size = short(sparql("""SELECT ?p ?w ?rank WHERE { hint:Query hint:optimizer "None" . ?p p:P2109 ?s . ?s psn:P2109 ?n ; wikibase:rank ?rank .
        ?n wikibase:quantityAmount ?w ; wikibase:quantityUnit wd:Q25236 . FILTER(?w >= 300000000) }"""))
    ids, facts = sorted({r["p"] for r in size}), []
    for k in range(0, len(ids), 250):
        facts += short(sparql("""SELECT ?p ?label ?cc ?at ?kind ?kindLabel ?open ?closed ?state ?links WHERE { VALUES ?p { %s } ?p wdt:P625 ?at ; wdt:P17/wdt:P297 ?cc ; wdt:P31 ?kind ; wikibase:sitelinks ?links .
            OPTIONAL { ?p wdt:P1619|wdt:P729 ?open } OPTIONAL { ?p wdt:P730|wdt:P3999|wdt:P576 ?closed } OPTIONAL { ?p wdt:P5817 ?state }
            OPTIONAL { ?p rdfs:label ?label FILTER(LANG(?label) = "en") } OPTIONAL { ?kind rdfs:label ?kindLabel FILTER(LANG(?kindLabel) = "en") } }""" % " ".join("wd:" + i for i in ids[k : k + 250])))
        time.sleep(1)
    path.write_text(json.dumps({"capacity": size, "facts": facts}, ensure_ascii=False))
    print("power stations from Wikidata", len(ids))


def summits():
    """The highest point of each country, from Wikidata (CC0): name, position, metres."""
    path = CACHE / "raw/wiki/summits.json"
    if not path.exists():
        rows = sparql(f"""SELECT ?cc ?l ?m ?c ?h WHERE {{ ?p wdt:P297 ?cc ; p:P610 ?s . ?s a wikibase:BestRank ; ps:P610 ?i . ?i wdt:P625 ?c . {NO_FACTBOOK}
            OPTIONAL {{ ?i rdfs:label ?l FILTER(LANG(?l) = "en") }} OPTIONAL {{ ?i rdfs:label ?m FILTER(LANG(?m) = "mul") }} OPTIONAL {{ ?i wdt:P2044 ?h }} }}""")
        path.write_text(json.dumps([[r["cc"], r.get("l") or r.get("m"), *map(float, r["c"][6:-1].split()), float(r["h"]) if "h" in r else None] for r in rows if r["c"].startswith("Point(")], ensure_ascii=False))
    out = {}
    for cc, name, lng, lat, metres in json.loads(path.read_text()):
        if name:
            out.setdefault(cc, []).append((name, lng, lat, metres))
    return out
