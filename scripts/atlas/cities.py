"""Step 4. Towns: which ones to show, what each one is, and a short text for towns and regions.

Sources: GeoNames, Overture Maps (seats of government), Wikidata, Wikipedia (CC BY-SA 4.0),
OurAirports, Natural Earth ports.
"""
import difflib
import io
import json
import math
import re
import urllib.parse
import zipfile

import geopandas as gpd
import numpy as np
import pandas as pd
import rasterio
import shapely
from scipy import ndimage
from scipy.spatial import cKDTree

from common import PLACES, RAW, WORK, database, fold, outlines
from links import REGION, TOWN, about_this_town, description, distance, exact, like, local_name, own_names, town_name
from more_cities import MORE
from names import TITLES
from town_people import settle
from wiki import by_geonames, entities, ids_of, intros, positions, sizes, tidy

COLS = "gid name ascii alt lat lng fclass fcode cc cc2 a1 a2 a3 a4 pop elev dem tz mod".split()
# Sections of towns, ruined, historical and abandoned places are not towns.
NOT_TOWNS = {"PPLX", "PPLH", "PPLQ", "PPLW", "PPLCH", "STLMT", "PPLR"}
JERUSALEM = 281184  # the seat of government of Israel; GeoNames does not call it a capital
CITY_STATES = {"SG", "HK", "MO"}  # the districts of these are the only places that they have
CITY_REGIONS = {"CN-SH", "MX-CMX", "JP-13", "TR-34", "BR-DF", "AO-LUA"}  # regions that are one city, or nearly
# Hecun in Hebei carries the people of Jiangshan in Zhejiang, Porto de Mós in the Algarve those of the one in Leiria, Água Rasa in Minas Gerais
# those of a district of São Paulo; Iztapalapa is a borough of Mexico City, Klinteby Frihed a hamlet, "Eglise Catholique, Centrale GIKO" a church.
# "Kalikot District" is a district, "Ol Kalau South Settlement" a farming scheme. The other records have no proper name, or repeat a town: "CPF",
# "gorod Solnetchnogorsk".
NOT_TOWNS_HERE = {2241954, 3351198, 2314935, 2962580,  # villages with the people of Cazombo, Calandula, Kenge in Kwango, and Moate
                  5992180, 1252608, 1252610, 380151,  # the township around King City, the district of Tsirang, second records of Mebisa and Ad-Dindar
                  1808747, 2264428, 3472898, 3526683, 2618741, 11610338, 12217890, 11776813, 11125823, 11125824, 12809070, 13631665, 8256270, 1283268, 11829943,
                  2422488, 1931681, 4903976,  # Camayenne, a quarter of Conakry with the people of the whole city; the old city of Victoria in Hong Kong; a part of Peoria
                  445694, 1650234, 13631407,  # second records of Akre, Banjar and Abu Al-Khaseeb; see PEOPLE_HERE
                  1259652, 1277539, 7302833, 10261509, 12501153, 1256409, 1265767, 7302856, 1258470,  # quarters in India: Pimpri, Bally, Gajuwaka, Burari, Kanayannur, Shyamnagar, Kukatpally, Serilingampally, Raniganj
                  12750654, 1732747, 1762110, 1732750, 12750652, 1733331, 13118225, 12514556, 13118362, 1735162, 7473418, 13100478, 12535033, 12648574,  # subdistricts and quarters of Johor Bahru, Kuala Lumpur, Ipoh and George Town
                  13060482, 7090987, 3125239, 2266940, 2266629, 2265432, 6930162, 11886964, 2271547, 2270148,  # quarters of Manila, Madrid and Lisbon
                  2634341, 2635608, 2638703, 8299617, 5405288, 4833505, 2219960, 13132452, 798210,  # Westminster, Tottenham, St Peter's, High Peak, Valencia in Santa Clarita, East Norwalk, Jadid, Ardamata, Haukilahti
                  4562832, 11189130, 1795196, 13527044, 8347657,  # second records of Bayamón, Kihihi, Tongchuan, Jomala and Majuro
                  630705, 3041732,  # Ytterby and Tjudö, villages of Åland with the people of a municipality
                  7302628, 101760, 1268295, 1262111,  # the Adelaide Hills; quarters of Medina, Kalyan-Dombivli and Delhi with too many people
                  5917781, 6138525, 6074123, 6053462, 5911715, 324859,  # quarters of Montreal, Saint John, Moncton and Halifax; the village of Akçapınar with the people of a town
                  # Second records of Namyang, Mocímboa da Praia, Gimja Bet Maryam, Khombole, Démette, Keur Babakar Toumbou, Thulamahashe, Rygge, Samoljica, Santa Maria and
                  # Picos in Cape Verde, Muhorro, Rissani, Al Arad, Saykyn, Hiran, Himi, Saint Catherine, Khairkot, Shoubak, Bir Moghrein and Daoura
                  2042503, 1037370, 12640455, 2250668, 2252564, 7118123, 949026, 3336590, 7577033, 13645896, 13398653, 228894, 12718664, 12470177, 608414, 7097617, 1862612, 12536488, 1437517, 13353995, 11748651, 2462955,
                  # A railway station in Abkhazia, and villages and farms with the people of a town in Paraguay, France, Spain, Portugal, Brazil, Russia and Mexico
                  615912, 3439032, 2978771, 2520425, 2521486, 2267131, 2266249, 2740174, 3924877, 7496732, 6853140, 3985129,
                  4839745, 5280822, 5950268, 13546322, 13546320, 6104319, 6128682, 2187404, 1855410,  # parts of Stamford, Weirton, Toronto, Montreal (four), Auckland and Niigata
                  1683013, 1855891, 401202, 2653558,  # a quarter of Navotas with the people of Tanza in Cavite, a second record of Shimanto, the ruins of Pasargadae, the suburbs of Belfast in Castlereagh
                  191797, 1359673, 1177064, 7566098, 13100439, 1512506}  # the same in Kenya, Pakistan and Malaysia; three places near Honolulu in one record; Uchquduq, 130 km from its place
# Quarters, districts, suburbs and groups of towns whose people are in the figure of a city in the list
PARTS_HERE = {
    6691113, 8057551, 13118429, 13118430, 13118447, 285856, 289698, 246013, 113514,  # Palm Jumeirah, Khalifah A City, Dubai Motor City, DAMAC Hills, Mohammed Bin Zayed City; Ad Dasmah; Nuʻayjah; Wadi as-Seer; Tajrish
    7701354, 9827976, 7302826, 7302845, 1861164, 12277239, 1581364, 1586519,  # Azimpur, Paltan; Lal Bahadur Nagar, Quthbullapur; Iwatsuki; Yunlong; Hà Đông, Cái Răng
    1291451, 1309233, 1320944, 1321937, 1327995, 1480266, 8740157,  # Yangon: Thingangyun, Mingaladon, Kanbe, Insein, Botataung, Sanchaung, Hlaingthaya
    1602708, 1608236, 1608258, 1613549, 1620755, 6957690, 7026776, 7026817, 7026833, 7026886, 7026889, 13494069,  # districts of Bangkok
    1732746, 1734826, 1735077, 1770351, 1778252, 7858022, 10792382, 12750583, 12750606, 13061022, 13117827, 13118091, 13118228, 13118271, 13118272,  # Malaysia: Kempas, Taman Senawang Indah, Perai, Kampung Bukit Baharu, Bukit Tengah, Taman Universiti, Putra Heights, Bukit Indah, Wangsa Maju, Bandar Mahkota Cheras, Bandar Tun Hussein Onn, Setia Alam, Setia Tropika, Taman Scientex, Bandar Seri Alam
    743818, 747323, 6947641, 614520, 461064, 6615326, 3099654, 787607, 783920, 3190966, 833260, 863675,  # Kavaklı, Esenyurt, Büyükçekmece; Gldani; Berģi, Vecrīga; Fordon; New Belgrade, Zemun; Sesvete; Butel, Kisela Voda
    3066909, 3077700, 2778601, 2659873, 6295531, 2798873, 3124964, 12278193, 8555643, 8533870,  # Řepy, Chodov; Gfangen; Littau, Seen; Ekeren; Ciudad Lineal; Marne-la-Vallée, Cergy-Pontoise, Saint-Quentin-en-Yvelines
    2624427, 2664050, 3144631, 636375, 649523, 840724, 847408, 847417, 847422, 847432, 847518, 7521638,  # Avedøre; Västra Frölunda; Nesttun; Soukka, Laaksolahti, Kaitaa, Kivistö, Martinlaakso, Myyrmäki, Lintuvaara, Länsimäki, Pohjois-Tapiola
    2961305, 2961523, 2962543, 2965599, 3315282, 3315430,  # Dublin: Sutton, Shankill, Monkstown, Castleknock, Sallynoggin, Oldbawn
    2593460, 2285853, 2293521, 2233704, 7648070, 2421820, 187269, 195915, 11237575, 2595352, 2322733, 202572,  # Masina; Koumassi, Abobo; Bonabéri; Balbala; Dixinn; Matuga, Jomvu; Mabote; Ksar; Surulere in Lagos; Ndera
    5944528, 11838437, 12626120, 13546321, 7289169,  # Duvernay-Est, Neufchâtel-Est–Lebourgneuf, L'Île-Bizard–Sainte-Geneviève, Pierrefonds-Roxboro; the Tri-Cities in Washington
    3538803, 3558729, 9031040, 3708306, 3714734, 3937547, 12157065, 3481364, 3634184,  # San Miguel del Padrón, Fontanar; San Luis in Cúcuta; Juan Díaz, Ancón; Villa María del Triunfo's Villa Poeta José Gálvez, Cono Norte; Caricuao, Los Dos Caminos
    2145936, 2185548, 2192313, 2208329, 6231568, 8469230, 13631316, 13631341,  # Tuggeranong; Opaheke, Claudelands, Papakura, Takanini, Oteha Valley, Windsor Park, Rosedale
    1618177, 12680194, 1738412, 12157098, 741529, 847498, 847446, 5985934,  # Ban Khlong Prawet; Taman Melati, Ulu Kelang; Cono Norte in Arequipa; Mimarsinan; Asola, Ylästö; Jasper Park Lodge, a hotel
    11124382, 1176035, 1724933, 12358512,  # Nowshera Kalan, Jatoi Shimali, Binonga in Silay, Menghuan in Mangshi
}
# The seat of a larger area comes first among towns without people.
RANKS = ["PPLC", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLA5"]
PART_OF_TOWN = re.compile(r"^(?:(?:an?|the|former|administrative|urban|city|central|inner|outer|residential|large|affluent|special|municipal|suburban|metropolitan|historic|historical|northern|southern|eastern|western|southside|northside|cadastral) )*(?:borough|district|neighbou?rhood|quarter|suburb|ward|subdistrict|arrondissement|sector|area|section|locality|boroughs?)s?\b(?!.*\bcapital\b).*\b(?:of|in|within)\b", re.I)
QUARTER = re.compile(r"\b(?:borough|neighbou?rhood|quarter|ward|section|arrondissement)s?\b", re.I)
KM = 111.195


def radius(people):
    """Kilometres that a large city of that many people reaches from its centre, at 6,000 people per km²."""
    return math.sqrt(people / 18850)


def part_of_town(name, what, cc, code, larger, is_town):
    """True for a quarter of one of the larger towns nearby. `larger`: their names, each with its distance in radii of that town.

    A "neighbourhood of X" is always a part of X. A "district" or "suburb" of X is often a town of its own, and X is often
    the province around both. It counts as a part only near the area that X covers, or inside it when OpenStreetMap has a
    town of this name (`is_town`). In El Salvador and Paraguay a district is what other countries call a municipality."""
    if not what or code == "PPLA" or cc in ("PY", "SV") or not PART_OF_TOWN.search(what) or re.search(r"\band (?:town|city)\b|\bcapital\b|^suburb(?:an)? city\b", what):
        return False
    head, *rest = re.split(r"\b(?:of|in|within)\b", what, maxsplit=1); around = f" {fold(rest[0])} "
    reach = 1 if is_town else 3 if QUARTER.search(head) or cc in ("AU", "NZ", "ZA") and "suburb" in head else 1.5
    return f" {fold(name)} " not in around and any(d < reach and f" {n} " in around for n, d in larger)


def osm_towns():
    """Places that OpenStreetMap calls a city or a town, by country and name, and the local name for each Wikidata entry."""
    rows = database().execute(f"SELECT country, name, name_en, class, wikidata, population, lng, lat FROM read_parquet('{RAW}/overture/division_locality.parquet')").fetchall()
    places, local = {}, {}
    for cc, name, english, kind, qid, people, lng, lat in rows:
        # China, Japan and Turkey give the same rank to the districts of their cities.
        if kind in ("city", "town") and cc not in ("CN", "JP", "TR"):
            for n in {fold(name or ""), fold(english or "")} - {""}:
                places.setdefault((cc, n), []).append((lng, lat))
        if qid and name and (people or 0) >= local.get(qid, (0, ""))[0]:
            local[qid] = (people or 0, name)
    return places, {q: name for q, (_, name) in local.items()}


def xyz(lng, lat):
    a, b = np.radians(np.asarray(lng, float)), np.radians(np.asarray(lat, float))
    return np.column_stack([np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)]) * 6371.0


def towns():
    raw = zipfile.ZipFile(RAW / "geonames/cities500.zip").read("cities500.txt"); small = {str(n).encode() for n in {*SMALL_SEATS, *MORE}}
    with zipfile.ZipFile(RAW / "geonames/allCountries.zip").open("allCountries.txt") as f:
        raw += b"".join(line for line in f if line[: line.index(b"\t")] in small)
    g = pd.read_csv(io.BytesIO(raw), sep="\t", names=COLS, quoting=3, keep_default_na=False, dtype={"a1": str, "a2": str}).drop_duplicates("gid")
    links = json.loads((WORK / "gn_wikidata.json").read_text())
    g["qid"] = g.gid.astype(str).map(links)
    g["pop"] = g["pop"].astype("int64"); g["dem"] = pd.to_numeric(g.dem, errors="coerce")
    more = g.gid.isin(MORE); g.loc[more, "alt"] = g["name"] + "," + g["alt"]; g.loc[more, "name"] = g.gid.map({n: city[0] for n, city in MORE.items()})
    people = CITIES_HERE | PEOPLE_HERE | {n: city[2] for n, city in MORE.items() if city[2]}; g.loc[g.gid.isin(people), "pop"] = g.gid.map(people)
    # In the Cayman Islands the villages have the people of the area around them, four times the people of the country together. Only the district towns keep a figure.
    g.loc[(g.cc == "KY") & ~g.fcode.isin(["PPLC", "PPLA"]), "pop"] = 0
    g.loc[g.gid == 1859675, ["lng", "lat"]] = (135.411, 34.832)  # Kawanishi, whose mark in GeoNames lies across the border in Osaka
    g = g[~g["name"].str.endswith(" Parish")]  # GeoNames lists the parishes of Antigua, Bermuda and Guernsey as towns
    return g[(~g.fcode.isin(NOT_TOWNS) | g.gid.isin({*people, *SMALL_SEATS, *MORE})) & g.cc.isin(PLACES) & ~g.gid.isin(NOT_TOWNS_HERE | PARTS_HERE)].reset_index(drop=True)


def link(g, flat):
    """Links each town to its Wikidata entry, and moves towns that GeoNames puts in a wrong place.

    The candidates come from GeoNames (links to Wikidata and to Wikipedia), from the GeoNames numbers in Wikidata
    and from Overture towns of the same name nearby. The entry that fits best wins; none is better than a wrong one.
    A town moves only when OpenStreetMap and Wikidata agree on another place and OpenStreetMap has no town
    of that name where GeoNames puts it. Returns all candidates that are near, for the check for quarters.
    """
    rows = database().execute(f"SELECT country, name, name_en, wikidata, lng, lat FROM read_parquet('{RAW}/overture/division_locality.parquet')").fetchall()
    book, linked = {}, {}
    for cc, name, name_en, qid, lng, lat in rows:
        for n in {fold(name or ""), fold(name_en or "")} - {""}:
            book.setdefault((cc, n), []).append((lng, lat, qid))
        if qid:
            linked.setdefault(qid, []).append((lng, lat))
    wiki = {k: urllib.parse.unquote(t).replace("_", " ").split("#")[0] for k, t in json.loads((WORK / "gn_enwiki.json").read_text()).items()}
    numbers = by_geonames(g.gid[flat])
    moved, dropped, close, options = [], [], {}, {}; g["moved"] = False

    def choose(some):
        """Takes the entry that fits best for each of these towns. Returns the towns that have none yet."""
        every = [q for i in some for q in options[i]]; facts, where, none = entities(every), positions(every), []
        for i in some:
            row, best = g.loc[i], (0, None, None); here, names = (row.lng, row.lat), own_names(row)
            for q in options[i]:
                fact, (at, codes), move = facts[q], where[q], None
                if any(distance(p, here) < 10 for p in linked.get(q, [])):
                    at = here  # OpenStreetMap links the town at this place to the same entry
                elif at and distance(at, here) > 10 and like(fact[0] or "", names):
                    same = [p[:2] for n in names | {fold(fact[0])} for p in book.get((row.cc, n), [])]
                    spot = min(same, key=lambda p: distance(p, at), default=None)
                    if spot and distance(spot, at) < 6 and min(distance(p, here) for p in same) > 6:
                        move = at = spot
                fit = about_this_town(row, fact, at, codes, move or here)
                if fit is not None and fit > best[0]:
                    best = (fit, q, move)
                if at and distance(at, here) < 15:
                    close.setdefault(i, []).append(q)
            g.at[i, "qid"] = best[1]
            if not best[1]:
                none.append(i)
            if best[2]:
                moved.append((int(row["pop"]), f"{row.cc} {row['name']} {distance(here, best[2]):.0f} km"))
                g.loc[i, ["lng", "lat"]] = best[2]; g.at[i, "dem"] = np.nan; g.at[i, "moved"] = True
                if len(zone := outlines("units", row.cc)):
                    g.at[i, "region"] = zone.key[int(np.argmin(shapely.distance(zone.geometry.values, shapely.Point(*best[2]))))]
        for i in none:
            if options[i]:
                dropped.append((int(g["pop"][i]), f"{g.cc[i]} {g.name[i]}: " + " / ".join(f"{facts[q][0]}, {facts[q][1]}" for q in options[i])))
        return none

    for i in flat:
        r = g.loc[i]; here = (r.lng, r.lat)
        near = sorted((distance(p, here), p[2]) for n in own_names(r) for p in book.get((r.cc, n), []) if p[2] and abs(p[1] - r.lat) < 0.15)
        options[i] = list(dict.fromkeys(q for q in (r.qid, *numbers.get(str(r.gid), []), *(q for d, q in near if d < 13)) if isinstance(q, str)))
    none = [i for i in choose(flat) if str(g.gid[i]) in wiki]
    pages = ids_of([wiki[str(g.gid[i])] for i in none])
    for i in none:
        options[i] = [q for q in [pages.get(wiki[str(g.gid[i])])] if q and q not in options[i]]
    choose(none)
    for title, found in (("moved", moved), ("no link fits", dropped)):
        print(title, len(found), "|", "; ".join(t for _, t in sorted(found, reverse=True)[:90]), flush=True)
    return close


# Words in the title of an article that is about the area around a town.
AREA_TITLE = re.compile(r"\b(?:municipality|district|township|village|county|tehsil|taluka?|upazila|subdistrict|barrio-pueblo|commune|parish|freguesia|suburb)\b", re.I)


def articles_of(g, some, facts, region_name, seats):
    """The English Wikipedia article of each town, {row: title}, and what the entry of an article found by name says about it, {row: text}.

    It is the article of the Wikidata entry. Some of these entries stand for the settlement and have no article, because it belongs
    to the entry of the municipality. For these towns, for towns without an entry and for articles about the area around a town,
    the article with the name of the town counts when its own Wikidata entry fits the town."""
    page = {i: facts[g.qid[i]][2] for i in some if isinstance(g.qid[i], str) and facts[g.qid[i]][2]}
    # "Gorakhpur, Haryana" is not the article of the city of Gorakhpur in Uttar Pradesh.
    plain_name = lambda key: fold(re.sub(r"^City of |\(.*?\)| (?:County|District|Province|State|Region)$", "", region_name.get(key) or "")); regions = {(key[:2], plain_name(key)) for key in region_name}
    far = [i for i, title in page.items() if ", " in title and i not in seats and (g.cc[i], end := fold(title.rsplit(", ", 1)[1])) in regions and end not in (plain_name(g.region[i]), fold(PLACES[g.cc[i]]["name"]), fold(g.name[i]))]
    print("article of a town in another region:", [f"{g.cc[i]} {page.pop(i)}: {region_name.get(g.region[i])}" for i in far], flush=True)
    for i in far: g.at[i, "qid"] = None
    poor = [i for i in some if i not in page or AREA_TITLE.search(page[i]) and not AREA_TITLE.search(g.name[i])]
    names = {i: town_name(g.loc[i], *((facts[g.qid[i]][0], facts[g.qid[i]][2]) if isinstance(g.qid[i], str) else (None, None))) for i in poor}
    asked = {i: [f"{n}, {region_name.get(g.region[i], '')}", f"{n}, {PLACES[g.cc[i]]['name']}", n] for i, n in names.items()}
    ids = ids_of([t for v in asked.values() for t in v]); found = {i: list(dict.fromkeys(q for t in v if (q := ids.get(t)))) for i, v in asked.items()}
    every = [q for v in found.values() for q in v]; entity, where, better = entities(every), positions(every), []; about = {}
    for i in poor:
        row = g.loc[i]; fits = []
        for q in found[i]:
            fact, (at, codes) = entity[q], where[q]
            fit = about_this_town(row, fact, at, codes, (row.lng, row.lat)) if fact[2] and at else None
            if fit is not None and (i not in page or TOWN.search(fact[1] or "") and not AREA_TITLE.search(fact[2])): fits.append((fit, q))
        if fits:
            _, about[i], title = entity[max(fits)[1]]
            better.append((int(row["pop"]), f"{row.cc} {names[i]}: {page.get(i)} -> {title}")); page[i] = title
    print("article found by the name of the town", len(better), "|", "; ".join(t for _, t in sorted(better, reverse=True)[:150]), flush=True)
    return page, about


def built_up(places):
    """People in the dense area around each town: connected cells of the WorldPop 2025 grid with 1,500 people per km² or more."""
    out, km = [0.0] * len(places), KM / 120
    # Only the cells around each town: the whole grid needs several GB. The file is read in blocks, so neighbours follow each other.
    with rasterio.Env(GDAL_CACHEMAX=512), rasterio.open(RAW / "worldpop/pop2025.tif") as src:
        high, wide = src.shape
        for at in sorted(range(len(places)), key=lambda i: (places[i][1] // 4, places[i][0])):
            lng, lat, people = places[at]
            reach = max(12, 3 * math.sqrt(people / 3000 / math.pi)); k = max(math.cos(math.radians(lat)), 0.05)
            dy = int(reach / km) + 1; dx = int(dy / k) + 1; row, col = int((84 - lat) * 120), int((lng + 180) * 120); top, end = max(0, row - dy), min(high, row + dy + 1)
            if top >= end: continue  # south of the grid
            west, east = col - dx, col + dx + 1  # a window across the 180° line has two parts
            sides = [(west + wide, wide)] * (west < 0) + [(max(west, 0), min(east, wide))] + [(0, east - wide)] * (east > wide)
            block = np.concatenate([src.read(1, window=((top, end), side)) for side in sides], axis=1); block = np.where(block > 0, block, 0)
            marks, n = ndimage.label(block >= 1500 * km * km * k, structure=np.ones((3, 3)))
            y, x = np.nonzero(marks); near = np.hypot((y + top - row) * km, (x - dx) * km * k) < 9
            sums = ndimage.sum(block, marks, np.arange(1, n + 1)) if n else []
            out[at] = max((float(sums[i - 1]) for i in np.unique(marks[y[near], x[near]])), default=0.0)
    return out


# Cities that GeoNames files as a section of their larger neighbour, with their people from OpenStreetMap.
CITIES_HERE = {
    6619347: 1120547, 8504423: 902086, 11837657: 496676, 1277082: 248466, 1085510: 206365,  # Navi Mumbai, Subang Jaya, Ichikawa, Baranagar, Epworth
    1732745: 203420, 288789: 130000, 1277557: 89450, 4671524: 88174, 3670475: 82375,  # Skudai, Barka, Ballarpur, Atascocita, Sabaneta
}
# Towns whose people GeoNames gives to a second record beside them, or in a wrong place
REGION_HERE = {367644: "SD-SI"}  # Sennar lies at the border of its state
PEOPLE_HERE = {98822: 105370, 1650233: 209791, 100050: 357771, 2162644: 232930, 2411397: 479, 3370726: 246, 3041760: 5789, 660567: 0, 250290: 4275, 346201: 0, 1737247: 0, 2166143: 37331, 1538231: 26800, 1683014: 312116, 173334: 153, 146767: 0,
               2611307: 0, 4300488: 0, 4206830: 0}  # Akre, Banjar in West Java, Abu Al-Khaseeb; Ipswich in Queensland, where GeoNames counts the central suburb only; Georgetown on Ascension; Edinburgh of the Seven Seas; Jomala; Bomarsund, which has the people of its municipality; Shoubak; Zaafarana and Niah, with the people of a large area; Frankston; Uchquduq; Tanza in Cavite; Quneitra and Achna, destroyed or abandoned since 1974; Tranekær, Meads and Lost Mountain, with the people of an area around them
# The seats of regions for which Overture and GeoNames have none, an old one, or the largest town instead: from the Wikipedia articles of the regions.
# None stands where the sources contradict each other or the region has no seat.
SEATS_HERE = {
    "AG-03": "Fitches Creek", "AG-05": "Old Road", "AG-06": "Falmouth", "AG-08": "St. Philip's", "AS-eastern": None, "AS-western": None, "AO-MLE": "Cazombo", "AZ-AGD": "Martakert", "BJ-CO": "Dassa-Zoumé",
    "BJ-PL": "Pobè", "BT-12": "Mebisa", "BT-21": "Damphu", "CD-KG": "Kenge", "CF-MP": "Boali", "DM-02": "Marigot", "DZ-50": "Bordj Badji Mokhtar", "DZ-61": "El Kantara", "DZ-65": "Aïn Oussera", "DZ-el-aricha": "El Aricha",
    "ET-OR": None, "GA-1": "Akanda", "HK-wan-chai": None, "IE-DL": "Lifford", "IE-LS": "Portlaoise", "IE-WD": "Waterford", "IN-LA": "Leh", "IR-02": "Sari", "KE-15": "Kutus", "KG-C": "Bishkek", "KG-O": "Osh",
    "LY-JG": "Gharyan", "LY-WS": "Brak", "MV-02": "Rasdhoo", "MW-Nxxxx": "Karonga", "MW-Sxxx": "Zomba", "NG-LA": "Ikeja", "NP-P7": "Dhangadhi", "PW-002": None, "QA-ZA": "Umm Qarn", "SD-SI": "Singa", "SG-central": None,
    "SS-greater-pibor-administrative-area": "Pibor", "SS-ruweng-administrative-area": "Pariang", "SY-RD": "Damascus", "TL-atauro": "Vila", "TR-41": "İzmit", "TW-ILA": "Yilan", "TZ-10": "Mkoani", "VE-W": "Los Roques",
    "VN-25": "Đồng Hới", "VN-44": "Rạch Giá", "VN-56": "Bắc Giang",
}
# Seats that are not in the short list of GeoNames, because it knows no people there: GeoNames number and Wikidata entry
SMALL_SEATS = {
    3576249: "Q15965134", 3576256: "Q110235765", 587379: "Q794712", 1337372: "Q2253073", 2314937: "Q186056", 2596771: "Q2535214", 2498629: "Q3049715", 2497979: "Q3050002",  # Fitches Creek, St. Philip's, Martakert, Damphu, Kenge, Bordj Badji Mokhtar, El Aricha, El Kantara
    9179518: "Q2053471", 289532: "Q7881643", 368552: "Q2092053", 10123653: "Q96398422", 1944140: None,  # Rasdhoo, Umm Qarn, Pibor, Pariang, Vila Maumeta
}
SEAT_OUTSIDE = {"KG-C", "KG-O", "SY-RD"}  # these three are governed from the city beside them, which is a region of its own
# The Wikidata entry of these towns. Their entries have a wrong description, label or position, stand for the area around the town, or lose against a neighbour.
LINKS_HERE = {
    2881085: "Q4048", 1513092: "Q1027623", 2166143: "Q1136771", 2184155: "Q733057",  # Langenfeld in the Rhineland, To‘rtko‘l, Frankston, Pukekohe
    281109: "Q2918829", 281161: "Q2928440", 284890: "Q775087", 295174: "Q2655682", 295341: "Q612599", 3590389: "Q1113394", 13513215: "Q4429986", 3577150: "Q14217403", 3124955: "Q1228466", 3127451: "Q732730",  # Nuseirat, Bureij, Al-Ram, Reineh, Deir al-Asad, San Benito, Sofiivska Borshchahivka, Paradera, Zizur Mayor, Burlada
    601339: "Q1400173", 829960: "Q1073108", 1346489: "Q798021", 1346492: "Q4536706", 1346493: "Q798259", 1538223: "Q2455238", 1538231: "Q6364", 1538232: "Q9017250",  # Xoʻjayli, Chimboy, Qamashi, Yakkabogʻ, Yangi Nishon, Boʻston, Uchquduq, Karmana
    3871336: "Q2887", 13118085: "Q7436035", 7304467: "Q486670", 3041798: "Q51914",  # Santiago, not the commune in its centre; Sibu Jaya, Ebeye, Finström
    1276014: "Q1006343", 1273294: "Q1353", 752850: "Q175323", 314903: "Q1921294", 81584: "Q3646460", 2734074: "Q1003140",  # Mira-Bhayandar, Delhi, Adapazarı, Foça, Susa in Libya, Sernancelhe
    1819400: "Q2074929", 1819283: "Q2914815", 109353: "Q2162128", 288764: "Q2892151", 98822: "Q421302", 1650233: "Q10391", 100050: "Q2618523",  # Ma On Shan, Tung Chung, Al-Kharj, Bawshar, Akre, Banjar, Abu Al-Khaseeb
    2319133: "Q574593", 2323675: "Q3495356", 2349019: "Q4812785", 2334674: "Q6380928", 2323411: "Q2276423", 2322794: "Q3505231", 2344082: "Q1658159", 2325457: "Q3320817",  # Warri, Sapele, Atani, Kazaure, Sagamu, Suleja, Ikorodu, Ota
    367644: "Q611867", 1279228: "Q223517", 90532: "Q1724848", 128321: "Q721060", 2249222: "Q280243", 3631412: "Q1972757", 1646494: "Q401434", 8594709: "Q2460295",  # Sennar, Ahilyanagar, Simele, Kazerun, Louga, Ocumare del Tuy, Cileungsi, Bà Rịa
    1639850: "Q7449126", 91057: "Q4523051", 1176241: "Q3243452", 12451089: "Q4120190", 99100: "Q2618734", 2315419: "Q3140976", 1213500: "Q5989",  # Semarapura, Al-Shirqat, Jampur, Obour, Mahmoudiyah, Kisantu, Tebing Tinggi
    2036595: "Q11075879", 8310663: "Q2944411", 1580400: "Q10772154", 13608002: "Q662694", 10303650: "Q1724848",  # Jalainur, Central Coast, Hồng Ngự, Fengxian, Simele
    2063523: "Q3183", 2067119: "Q595542", 2176187: "Q497793", 2172710: "Q536567", 1270927: "Q5584396", 2521978: "Q11959", 2800866: "Q240", 1580240: "Q36399",  # Perth, Mandurah, Bendigo, Caloundra, Gorakhpur, Alicante, Brussels, Huế
    2270503: "Q135212649", 325579: "Q2570767", 1179331: "Q3321376", 1180983: "Q4518335", 3437918: "Q1093634", 2367164: "Q970904", 359304: "Q2510445", 92430: "Q2995584",  # Cacém, Batu, Fateh Jang, Farooqabad, Itauguá, Dapaong, Baltim, Qaraqosh
    3592237: "Q537812", 1150533: "Q986737", 1683014: "Q63115",  # the towns of Nebaj and Sukhothai, not the ruins; Tanza in Cavite
    163808: "Q938457", 2266977: "Q917535", 2265467: "Q850837", 2269282: "Q1067624", 1812101: "Q372414", 2162644: "Q1009253",  # Palmyra, Loures, Odivelas, Charneca de Caparica, Dongying, Ipswich
}
# Countries where GeoNames often gives a small town the people of the district around it.
DISTRICTS = set("BD CN IN KH KP KR LA MM MY PH PK TH VN".split())
# Countries where a "city" is also the name of a whole prefecture or province.
CITIES = set("CN KH LA MM MN VN".split())
# Countries where OpenStreetMap or the English Wikipedia has nearly every town.
WELL_COVERED = set("AR AT AU BE BG BR BY CA CH CL CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT JP KR LT LU LV MT MX NL NO NZ PL PT RO RU SE SI SK UA US UY".split())
# New towns that the population grid does not show yet.
NEW_TOWNS = {"6th of October City", "Nusantara", "Timika"}


def correct_populations(g, flat, tree, seat_of, is_town):
    """GeoNames sometimes gives a town the people of the whole district around it, or an old or wrong figure.

    The population grid shows which figures are suspicious: far more, or far fewer, people than live in the
    dense area around the town. OpenStreetMap and Wikidata then decide. The grid gives the figure itself
    (an estimate) only when both are silent or also mean the district, because it misses thinly built towns.
    Cities in the United States, Canada, Australia and New Zealand spread thinly inside their legal limits
    and keep their census figure.

    Sets `guess` (the figure is an estimate), `wide` (people in the whole district) and `land` (km² of the
    municipality that a kept figure covers). Returns the entries that stand where no town is.
    """
    g["wide"] = 0; g["guess"] = False; g["land"] = 0
    check = [i for i in flat if g.cc[i] not in ("US", "CA", "AU", "NZ")]
    dense = dict(zip(flat, built_up([(g.lng[i], g.lat[i], max(g["pop"][i], 1000)) for i in flat]))); g["dense"] = pd.Series(dense).reindex(g.index).fillna(0)
    high = [i for i in check if g["pop"][i] >= 20000 and g["pop"][i] > 2.5 * dense[i]]
    low = [i for i in check if dense[i] >= 100000 and g["pop"][i] < 0.25 * dense[i] and g.fcode[i] in ("PPLC", "PPLA", "PPLA2")
           and not any(j != i and g.cc[j] == g.cc[i] and g["pop"][j] >= g["pop"][i] for j in tree.query_ball_point(xyz([g.lng[i]], [g.lat[i]])[0], 25))]
    twins, book = [], {}  # GeoNames has some figures twice: for neighbours, for one town under two names, or for one town at two places
    for i in flat:
        if g["pop"][i] >= 5000 and g["pop"][i] % 100: book.setdefault((g.cc[i], g["pop"][i]), []).append(i)
    for same in book.values():
        twins += [(i, j) for n, i in enumerate(same) for j in same[:n] if distance((g.lng[i], g.lat[i]), (g.lng[j], g.lat[j])) < 60 or fold(g.name[i]) == fold(g.name[j])]
    known = sizes([g.qid[i] for i in high + low + [i for pair in twins for i in pair] + [i for i in flat if g.cc[i] == "CN"] if isinstance(g.qid[i], str)])
    rows = database().execute(f"SELECT country, name, name_en, wikidata, population, lng, lat FROM read_parquet('{RAW}/overture/division_locality.parquet') WHERE population > 0").fetchall()
    osm, by_qid = cKDTree(xyz([r[5] for r in rows], [r[6] for r in rows])), {}
    for r in rows:
        if r[3]: by_qid[r[3]] = max(r[4], by_qid.get(r[3], 0))
    def figures(i):
        """People and km² in Wikidata, people in OpenStreetMap."""
        people, area = known.get(g.qid[i], [None, None]) if isinstance(g.qid[i], str) else (None, None)
        other = by_qid.get(g.qid[i]) if isinstance(g.qid[i], str) else None
        if not other:
            same = [rows[k][4] for k in osm.query_ball_point(xyz([g.lng[i]], [g.lat[i]])[0], 12) if rows[k][0] == g.cc[i] and fold(g.name[i]) in (fold(rows[k][1] or ""), fold(rows[k][2] or ""))]
            other = max(same, default=None)
        return people, area, other
    def credible(people, near):
        """The grid counts large towns well, so a figure five times as high is not the town either."""
        return people >= max(1000, 0.25 * near) and (near < 20000 or people < 5 * near)
    count, shown, gone = {}, [], set()
    def change(i, new, why, guess=False, wide=0):
        count[why] = count.get(why, 0) + 1; shown.append((max(new, int(g["pop"][i])), f"{g.cc[i]} {g.name[i]} {int(g['pop'][i]):,} -> {int(new):,} ({why})"))
        g.at[i, "pop"] = int(float(f"{new:.2g}")) if guess else int(new); g.at[i, "guess"] = guess; g.at[i, "wide"] = int(wide)
    for pair in twins:
        rank = lambda i: (i in seat_of or g.fcode[i] == "PPLC", is_town(i), isinstance(g.qid[i], str), g.fcode[i].startswith("PPLA"), -len(g.name[i]))
        first, second = sorted(pair, key=rank, reverse=True); stated = int(g["pop"][first])
        if g["pop"][second] != stated or gone & {first, second}:
            continue  # settled with an earlier neighbour
        own = {i: min(found, key=lambda x: abs(math.log(x / stated))) for i in (first, second) for people, _, other in [figures(i)] if (found := [x for x in (people, other) if x])}
        one = distance((g.lng[first], g.lat[first]), (g.lng[second], g.lat[second])) < 4 and not is_town(second)
        # The figure belongs to the town whose own sources come closest to it.
        owner = min(own, key=lambda i: abs(math.log(own[i] / stated))) if own and not one else first
        copy = second if owner == first else first
        if owner in own and not 0.6 < own[owner] / stated < 1.67:
            change(owner, own[owner], "figure of a neighbour, other source")
        if copy not in seat_of and (one or copy not in own and not isinstance(g.qid[copy], str)):
            gone.add(copy); shown.append((stated, f"{g.cc[copy]} {g.name[copy]} {stated:,} (the figure of {g.name[owner]})")); count["figure of a neighbour, left out"] = count.get("figure of a neighbour, left out", 0) + 1
        elif copy in own:
            if own[copy] != stated: change(copy, own[copy], "figure of a neighbour, other source")
        else:
            change(copy, min(dense.get(copy, stated), stated), "figure of a neighbour, estimate", True)
    changed = {i for pair in twins for i in pair}
    # For most cities of China below 300,000 people GeoNames has a figure of the 1990s or none. The grid counts the town, and Wikidata has the census of the whole city with its villages.
    # The largest record of a city stands for it, not a second one beside it.
    largest = {}
    for i in flat: largest[g.qid[i]] = max(largest.get(g.qid[i], 0), g["pop"][i])
    for i in flat:
        if i in changed or g.gid[i] not in MORE and g["pop"][i] < largest.get(g.qid[i], 0): continue
        people, area, _ = figures(i) if g.cc[i] == "CN" else (None, None, None); near = dense[i]
        old, most = (0.35, 0.5) if g.fcode[i] == "PPLA2" else (0.5, 1)  # GeoNames knows the seats of prefectures better
        if people and g["pop"][i] < min(old * near, 300000) and near <= most * people: change(i, near, "China, estimate", True, people)
        elif people and not g["pop"][i] and near > people: change(i, people, "China, the whole city"); g.at[i, "land"] = round(area or 0)
        elif g.gid[i] in MORE and not g["pop"][i]: change(i, near, "estimate", True)
        else: continue
        changed.add(i)
    for i in high:
        if i in changed: continue
        people, area, other = figures(i); stated, near, cc = int(g["pop"][i]), dense[i], g.cc[i]
        found = [x for x in (people, other) if x]; gap = lambda x: abs(math.log(x / max(near, 1000)))
        if cc in CITIES and area and area > 1000 and stated / area < 900 and stated >= 300000 and near >= 50000:
            town = [x for x in found if x < 0.6 * stated and 0.4 * near < x < 3 * near]
            change(i, min(town, key=gap) if town else near, "whole district", not town, stated)
        elif any(x >= 0.6 * stated for x in found):
            count["kept"] = count.get("kept", 0) + 1
            if people and 0.6 < people / stated < 1.67 and area and area > 150 and stated / area < 900:
                g.at[i, "land"] = round(area)
        elif [x for x in found if credible(x, near)]:
            change(i, min((x for x in found if credible(x, near)), key=gap), "other source")
        elif not found and near < 2000 and stated >= 100000 and g.fcode[i] == "PPL" and g.name[i] not in NEW_TOWNS:
            gone.add(i); shown.append((stated, f"{cc} {g.name[i]} {stated:,} (no town at this place)"))
        elif near >= 1000 and stated > 5 * near and (stated >= 150000 or (cc in DISTRICTS and stated >= 30000) or (stated >= 100000 and stated > 25 * near)):
            change(i, near, "estimate", True, stated if cc in DISTRICTS else 0)
        else:
            count["kept"] = count.get("kept", 0) + 1
    for i in low:
        if i in changed: continue
        people, _, other = figures(i); stated, near = int(g["pop"][i]), dense[i]
        found = [x for x in (people, other) if x]
        if any(x < 1.67 * stated for x in found):
            continue  # the figure of the town itself, inside a larger conurbation
        if g.cc[i] == "CN":  # both sources give the whole prefecture
            if found and stated < 0.15 * near and near < 1.5e6:
                change(i, near, "too low, estimate", True)
            continue
        town = [x for x in found if x < 1.6 * near]
        if town:
            change(i, min(town, key=lambda x: abs(math.log(x / near))), "too low, other source")
        elif found and stated < 0.1 * near:
            change(i, near, "too low, estimate", True)
    print("populations far from the dense area:", len(high), len(low), count, "| left out", len(gone), "|", "; ".join(t for _, t in sorted(shown, reverse=True)[:60]), flush=True)
    return gone


def seats(units):
    """The seat of each region, from Overture, then from GeoNames codes."""
    con = database(); O = RAW / "overture"
    local = con.execute(f"SELECT id, name, name_en, country cc, wikidata qid, population pop, lng, lat FROM read_parquet('{O}/division_locality.parquet')").df().set_index("id")
    rows = con.execute(f"SELECT id, wikidata, capital_division_ids caps, population pop, local_type FROM read_parquet('{O}/division_admin.parquet')").fetchall()
    rows += con.execute(f"SELECT id, wikidata, capital_division_ids, population, NULL FROM read_parquet('{O}/division_county.parquet')").fetchall()
    info = {r[0]: r[1:] for r in rows}
    out, own = [], ids_of([t for t in TITLES.values() if t])
    for u in units.itertuples():
        qid, caps, pop, kind = info.get(u.id, (None, None, None, None))
        cap = next((local.loc[c] for c in (caps or []) if c in local.index), None)
        kind = (kind or {}).get("en") if isinstance(kind, dict) else None
        out.append({"key": u.key, "qid": None if TITLES.get(u.key, "") is None else own.get(TITLES.get(u.key)) or qid, "kind": kind, "cap": None if cap is None else {k: None if isinstance(v, float) and math.isnan(v) or v is pd.NA else v for k, v in cap.to_dict().items()}})
    return out


def names_town(text, names, *spellings):
    """True when a text has one of the names, or begins with another spelling of it: "Thumrait is a small town" for Thamarit."""
    text = f" {fold(text)} "; spellings = [fold(re.sub(r",.*| \(.*", "", s)) for s in spellings]
    return any(f" {n} " in text for n in {*names, *spellings}) or any(difflib.get_close_matches(w, text.split()[:10], 1, 0.7) for s in spellings for w in s.split() if len(w) > 3)


def main():
    units = pd.read_parquet(WORK / "units.parquet", columns=["cc", "key", "id", "name", "km2"])  # without the outlines, which are large
    g = towns(); region = np.full(len(g), None, dtype=object); points = shapely.STRtree(shapely.points(g.lng, g.lat))
    for cc in units.cc.unique():
        zone = outlines("units", cc)
        for k, i in zip(*points.query(zone.geometry.values, predicate="contains")):
            if region[i] is None: region[i] = zone.key[k]
        # The position of a town can lie a little outside the small region that carries its name, such as a council of Malta.
        for k, i in zip(*points.query(zone.geometry.values, predicate="dwithin", distance=0.005)):
            if region[i] != zone.key[k] and g.cc[i] == cc and fold(g.name[i]) == fold(zone.name[k]): region[i] = zone.key[k]
        for i in g.index[g.gid.isin([n for n, key in REGION_HERE.items() if key[:2] == cc])]: region[i] = REGION_HERE[g.gid[i]]
    g["region"] = region
    # A town on a quay or an island that the outline misses belongs to the nearest region of its own country.
    for cc, part in g[g.region.isna()].groupby("cc"):
        if len(zone := outlines("units", cc)):
            tree = shapely.STRtree(zone.geometry.values)
            idx, dist = tree.query_nearest(shapely.points(part.lng, part.lat), return_distance=True, all_matches=False)
            ok = dist < 0.3
            g.loc[part.index[idx[0][ok]], "region"] = zone.key.values[idx[1][ok]]
    # Drop towns that GeoNames files under another country than the outline does (disputed areas keep their own rule).
    own = g.region.isna() | (g.region.map(units.set_index("key").cc) == g.cc)
    print("towns", len(g), "outside every region", int(g.region.isna().sum()), "filed under another country", int((~own).sum()), flush=True)
    g = g[own].reset_index(drop=True)

    regions = seats(units)
    by_qid = {(r.cc, r.qid): i for i, r in enumerate(g.itertuples()) if isinstance(r.qid, str)}
    tree = cKDTree(xyz(g.lng, g.lat))
    seat_of, extra = {}, []
    for r in regions:
        cap, cc = r["cap"], r["key"][:2]
        if r["key"] in SEATS_HERE:
            name, part = SEATS_HERE[r["key"]], g[g.cc == cc] if r["key"] in SEAT_OUTSIDE else g[g.region == r["key"]]
            same = [i for i, own, other in zip(part.index, part.name, part.alt) if name and fold(name) in {fold(own), *map(fold, other.split(","))}]
            r["seat"] = max(same, key=lambda i: (fold(g.name[i]) == fold(name), g["pop"][i]), default=None)
            if same: seat_of.setdefault(int(r["seat"]), []).append(r["key"])
            elif name: print("no town for the seat", r["key"], name, flush=True)
            continue
        if not cap:
            continue
        i = by_qid.get((units.set_index("key").cc[r["key"]], cap["qid"]))
        if i is None:
            mark = fold(cap["name_en"] or cap["name"] or "x"); at = xyz([cap["lng"]], [cap["lat"]])[0]
            named = lambda km: [j for j in tree.query_ball_point(at, km) if mark in map(fold, g.alt[j].split(","))]
            near = [j for j in tree.query_ball_point(at, 12) if fold(g.name[j]) in (fold(cap["name"] or ""), mark)] or named(4)
            near = near or [j for j in tree.query_ball_point(at, 4) if g.fcode[j] in ("PPLA", "PPLC", "PPLA2") and g.region[j] == r["key"]] or named(12)  # not the seat of the neighbour
            i = max(near, key=lambda j: g["pop"][j]) if near else None
        if i is not None:
            seat_of.setdefault(int(i), []).append(r["key"]); r["seat"] = int(i)
    lone = [r for r in regions if "seat" not in r]
    for r in lone:  # GeoNames marks first-level seats as PPLA; take the largest one inside the region
        inside = g[(g.region == r["key"]) & g.fcode.isin(["PPLA", "PPLC"])]
        if len(inside):
            i = int(inside["pop"].idxmax()); seat_of.setdefault(i, []).append(r["key"]); r["seat"] = i
    print("regions with a seat", sum(r.get("seat") is not None for r in regions), "of", len(regions), flush=True)

    kept = {*seat_of, *g.index[g.gid.isin(MORE)]}  # always in the list, and never taken for a part of another town
    g["rank"] = [RANKS.index(code) if code in RANKS else len(RANKS) for code in g.fcode]; g["known"] = g["alt"].str.count(",")
    # OpenStreetMap knows the people of a few towns for which GeoNames has none. In China it counts the whole county.
    osm_people = dict(database().execute(f"SELECT wikidata, max(population) FROM read_parquet('{RAW}/overture/division_locality.parquet') WHERE population > 0 AND wikidata IS NOT NULL AND country <> 'CN' GROUP BY 1").fetchall())
    g["other"] = g.qid.map(osm_people).where(g["pop"] == 0).fillna(0)
    area = units.groupby("cc").km2.sum().to_dict()
    chosen = {}
    for cc, part in g.groupby("cc"):
        room = int(min(750, 90 + 0.22 * math.sqrt(area.get(cc, 100))))
        # Without people: by the area that the town governs, then by the number of its names. The cities added by hand take no place from another town.
        order = part[~part.gid.isin(MORE)].sort_values(["pop", "rank", "known", "gid"], ascending=[False, True, False, True]); least = max(5000, order["pop"].iloc[:room].min())
        must = [i for i in part.index if i in kept or part.fcode[i] == "PPLC" or part.other[i] >= least]
        large = [i for n, i in enumerate(order.index) if n < room or part["pop"][i] >= 100000]
        # Then the largest of each region, so that thinly settled regions are not blank: first one town for every region, then the second ones.
        local = [i for _, i in sorted((n, i) for _, sub in order.groupby("region") for n, i in enumerate(sub.index[: max(3, min(12, 400 // max(1, part.region.nunique())))]))]
        first = dict.fromkeys(must + large); chosen[cc] = list(first | dict.fromkeys(local))[: len(first) + room]
    flat = [i for v in chosen.values() for i in v]
    close = link(g, flat); g["qid"] = g.gid.map(LINKS_HERE | SMALL_SEATS | {n: city[1] for n, city in MORE.items()}).fillna(g.qid); tree = cKDTree(xyz(g.lng, g.lat))
    osm, local_names = osm_towns()
    is_town = lambda i: any(distance((g.lng[i], g.lat[i]), at) < 8 for at in osm.get((g.cc[i], fold(g.name[i])), []))
    gone = correct_populations(g, flat, tree, seat_of, is_town)
    chosen = {cc: [i for i in pick if i not in gone] for cc, pick in chosen.items()}; flat = [i for v in chosen.values() for i in v]
    print("chosen", len(flat), "towns; with a Wikidata id", int(g.qid[flat].notna().sum()), flush=True)

    facts = entities([q for q in g.qid[flat] if isinstance(q, str)] + [r["qid"] for r in regions if r["qid"]])
    def larger(i):
        here = (g.lng[i], g.lat[i])
        return [(n, distance(here, (g.lng[j], g.lat[j])) / radius(g["pop"][j])) for j in tree.query_ball_point(xyz([here[0]], [here[1]])[0], 45) if g.cc[j] == g.cc[i] and g["pop"][j] > 1.5 * g["pop"][i] for n in own_names(g.loc[j]) if len(n) > 2]
    entity = entities([q for v in close.values() for q in v])
    quarters = {i for i in flat if i not in kept and g.fcode[i] != "PPLC" and (names := larger(i)) and any(part_of_town(g.name[i], entity[q][1], g.cc[i], g.fcode[i], names, is_town(i)) for q in {*close.get(i, []), g.qid[i]} if isinstance(q, str))}
    shown = set(flat)
    def inside(i):
        """True for a place inside a much larger city that no source describes as a town."""
        if i in kept or g.fcode[i] == "PPLC" or g.cc[i] in CITY_STATES:
            return False
        here, linked = (g.lng[i], g.lat[i]), isinstance(g.qid[i], str)
        cities = [j for j in tree.query_ball_point(xyz([here[0]], [here[1]])[0], 45) if j in shown and g.cc[j] == g.cc[i] and g["pop"][j] >= 100000 and g["pop"][j] > 3 * g["pop"][i]
                  and distance(here, (g.lng[j], g.lat[j])) < radius(g["pop"][j])]
        what = facts[g.qid[i]][1] or "" if linked else ""
        return bool(cities) and (not linked or any(re.match(rf"{re.escape(g.name[j])} \d", g.name[i]) for j in cities) or g.region[i] in CITY_REGIONS and not re.search(r"\b(?:city|town|village) (?:in|near)\b", what))
    def merged(i):
        """True for a town of Japan that became a part of the city beside it."""
        what = facts[g.qid[i]][1] or "" if isinstance(g.qid[i], str) else ""
        return what.startswith("dissolved municipality") and any(j != i and g.cc[j] == g.cc[i] and g.fcode[j].startswith("PPLA") and g["pop"][j] > g["pop"][i] for j in tree.query_ball_point(xyz([g.lng[i]], [g.lat[i]])[0], 8))
    lost = {i for i in flat if i not in quarters and (inside(i) or merged(i))}
    quarters |= lost
    print("left out as parts of larger towns:", len(quarters), "of them without a description:", len(lost), [f"{g.cc[i]} {g.name[i]} ({g.fcode[i]})" for i in sorted(quarters, key=lambda i: -g["pop"][i])[:90]], flush=True)

    titles, about = articles_of(g, [i for i in flat if i not in quarters], facts, units.set_index("key").name.to_dict(), kept)
    # Records without an article need a second look: GeoNames has quarters and second records that carry the people of a whole town.
    spots = {i: xyz([g.lng[i]], [g.lat[i]])[0] for i in flat if i not in quarters}
    mapped = lambda i, near=8: any(distance(at, (g.lng[i], g.lat[i])) < near for n in own_names(g.loc[i]) for at in osm.get((g.cc[i], n), []))
    plain = [i for i in spots if i not in titles and i not in kept and g.fcode[i] != "PPLC" and g.cc[i] not in CITY_STATES]
    neighbours = lambda i, km, share: [j for j in tree.query_ball_point(spots[i], km) if j in spots and j != i and g.cc[j] == g.cc[i] and g["pop"][j] >= share * g["pop"][i]]
    # One that stands beside a town with an article is a part of that town, or the same town again: a large one, or a seat without people. A town of its own has a
    # description in Wikidata, or an entry that somebody wrote. Most entries from Q20,000,000 on are copies of GeoNames and only say "human settlement in Japan".
    own_entry = lambda i: isinstance(g.qid[i], str) and bool(int(g.qid[i][1:]) < 20_000_000 or description(facts[g.qid[i]][1], g.cc[i]))
    again = {i for i in plain if (g["pop"][i] >= 10000 or not g["pop"][i]) and not own_entry(i) and any(j in titles and not mapped(i, distance((g.lng[i], g.lat[i]), (g.lng[j], g.lat[j])) / 2) for j in neighbours(i, 2.5, 0.4))}
    print("beside a town with an article:", len(again), [f"{g.cc[i]} {g.name[i]} {g['pop'][i]:.0f}" for i in sorted(again, key=lambda i: -g["pop"][i])], flush=True)
    quarters |= again
    # One that has many people, and that OpenStreetMap does not know either, goes when a large town is near. Alone, it stays with the people that the grid finds there.
    unknown = [i for i in plain if i not in again and g["pop"][i] >= (15000 if g.cc[i] in WELL_COVERED else 100000) and not mapped(i)]
    beside = {i for i in unknown if any(j not in quarters and j not in unknown for j in neighbours(i, 10, 0.5))}
    alone = [i for i in unknown if i not in beside]; there = built_up([(g.lng[i], g.lat[i], g["pop"][i]) for i in alone]); fewer = []
    for i, people in zip(alone, there):
        if g.cc[i] in ("US", "CA", "AU", "NZ") or g["pop"][i] <= 2.5 * people: continue
        if people < (20000 if g["pop"][i] >= 100000 else 1000): beside.add(i); continue
        if g["pop"][i] < 100000 and people < 0.2 * g["pop"][i]: continue  # its position is not exact
        fewer.append(f"{g.cc[i]} {g.name[i]} {g['pop'][i]:.0f} -> {people:.0f}"); g.at[i, "wide"] = int(g["pop"][i]); g.at[i, "pop"] = int(float(f"{people:.2g}")); g.at[i, "guess"] = True
    print("large, but unknown to the other sources:", len(unknown), "| left out", len(beside), [f"{g.cc[i]} {g.name[i]} {g['pop'][i]:.0f}" for i in sorted(beside, key=lambda i: -g["pop"][i])], "| fewer people", fewer, flush=True)
    quarters |= beside
    # An article or an entry stands for one town. Two records side by side are one town: the capital, the seat, the one that link() did not move, or the larger one stays.
    # Two records far apart are two towns, and the article belongs to the one with its name that lies nearer.
    order = sorted((i for i in flat if i not in quarters), key=lambda i: (g.fcode[i] != "PPLC", i not in kept, g.moved[i], -g["pop"][i])); holders, twice = {}, []
    for i in order:
        for mark in dict.fromkeys(m for m in (titles.get(i), g.qid[i]) if isinstance(m, str)): holders.setdefault((g.cc[i], mark), []).append(i)
    shared = {k: v for k, v in holders.items() if len(v) > 1}; ids = ids_of([m for _, m in shared if not re.fullmatch(r"Q\d+", m)]); entry = {m: ids.get(m) or m for _, m in shared}
    spot, fact_of = positions(list(entry.values())), entities(list(entry.values()))
    for (cc, mark), rows in shared.items():
        rows = [i for i in rows if i not in quarters]; at = spot[entry[mark]][0]; label = fact_of[entry[mark]][0] or ""
        for i in rows[1:]:
            j = rows[0]; here = lambda k: (g.lng[k], g.lat[k])
            if distance(here(i), here(j)) < 15:
                if not g["pop"][j]: g.at[j, "pop"] = g["pop"][i]
                if i not in seat_of: quarters.add(i); twice.append(f"{cc} {mark}: {g.name[j]} {g['pop'][j]:.0f}, without {g.name[i]} {g['pop'][i]:.0f}")
                continue
            fit = lambda k: (g.gid[k] not in LINKS_HERE, not (exact(label, own_names(g.loc[k])) or exact(mark, own_names(g.loc[k]))), distance(at, here(k)) if at else 0)
            loser = max((i, j), key=fit); rows[0] = j if loser == i else i
            if titles.get(loser) == mark or titles.get(loser) and g.qid[loser] == mark: titles.pop(loser)
            if g.qid[loser] == mark: g.at[loser, "qid"] = None
            twice.append(f"{cc} {mark}: belongs to {g.name[rows[0]]} {g['pop'][rows[0]]:.0f}, not to {g.name[loser]} {g['pop'][loser]:.0f}, {distance(here(i), here(j)):.0f} km away")
    print("one article for two records:", len(twice), "|", "; ".join(twice), flush=True)
    region_title = {r["key"]: facts.get(r["qid"], [None] * 3)[2] for r in regions if r["qid"]}
    text = intros(list(titles.values()) + [t for t in region_title.values() if t])
    # Without a description, the first sentence of the article can still say that a place is a district of a larger town.
    for i, title in titles.items():
        first = re.search(r"\b(?:is|was) ([^.]{0,160})", tidy(text.get(title, "")))
        what = facts[g.qid[i]][1] if isinstance(g.qid[i], str) else about.get(i)
        if first and i not in kept and g.cc[i] not in CITY_STATES and not description(what, g.cc[i]) and part_of_town(g.name[i], first[1], g.cc[i], g.fcode[i], larger(i), is_town(i)):
            quarters.add(i); print("a part of a larger town by its article:", g.cc[i], g.name[i], "|", first[1][:90], flush=True)
    # A title can lead to the article of a province or of a neighbour. Such a text names the town nowhere, and it has an entry of its own.
    strange = {i for i, title in titles.items() if i not in quarters and isinstance(g.qid[i], str) and (body := tidy(text.get(title, ""))) and not names_town(body, own_names(g.loc[i]), g.name[i], title)}
    entry = ids_of([titles[i] for i in strange]); strange = {i for i in strange if (entry.get(titles[i]) or g.qid[i]) != g.qid[i]}
    print("texts about something else:", len(strange), [f"{g.cc[i]} {g.name[i]}" for i in strange], flush=True)

    airports = pd.read_csv(RAW / "ourairports/airports.csv", keep_default_na=False)
    big = airports[(airports.type == "large_airport") & (airports.iata_code != "")].reset_index(drop=True)
    ports = gpd.read_file(RAW / "ne/ne_10m_ports.geojson")
    near = {
        "air": (cKDTree(xyz(big.longitude_deg, big.latitude_deg)), 45, [f"{n} ({c})" for n, c in zip(big.name, big.iata_code)]),
        "port": (cKDTree(xyz(ports.geometry.x, ports.geometry.y)), 14, list(ports["name"])),
    }
    result = {}
    for cc, pick in chosen.items():
        ranked = sorted((i for i in pick if i not in quarters), key=lambda i: -g["pop"][i])
        rows, texts, taken = [], {}, []
        for i in ranked:
            r = g.loc[i]
            fact = facts.get(r.qid, [None] * 3) if isinstance(r.qid, str) else [None] * 3
            name = MORE[r.gid][0] if r.gid in MORE else town_name(r, fact[0], titles.get(i))
            # Two records of one town (town and commune) are often a few kilometres apart with the same name.
            # In the United States they can also be two towns that face each other across a state border, such as Kansas City.
            if any(fold(n) == fold(name) and abs(a - r.lat) < 0.12 and abs(b - r.lng) < 0.15 and (cc != "US" or region == r.region) for n, a, b, region in taken) and i not in seat_of:
                continue
            taken.append((name, r.lat, r.lng, r.region))
            here = xyz([r.lng], [r.lat])[0]
            around = {}
            for key, (spots, reach, labels) in near.items():
                d, j = spots.query(here)
                if d <= reach and (key != "air" or r["pop"] >= 50000 or i in seat_of) and (key != "port" or r["pop"] >= 3000):
                    around[key] = labels[j]
            rows.append({"name": name, "local": local_name(local_names.get(r.qid), name, cc) or (r["name"] if fold(r["name"]) != fold(name) else None), "lng": round(r.lng, 4), "lat": round(r.lat, 4), "pop": int(r["pop"]), "guess": bool(r.guess), "wide": int(r.wide), "land": int(r.land), "region": None if pd.isna(r.region) else r.region,
                         "capital": bool(r.fcode == "PPLC" or r.gid == JERUSALEM), "seat": seat_of.get(i, []), "elev": None if pd.isna(r.dem) or r.dem < -500 else int(r.dem), "tz": r.tz, "names": sorted(own_names(r)), "dense": int(r.dense), "qid": r.qid if isinstance(r.qid, str) else None, "what": description(fact[1] or about.get(i), cc), **around})
            if i in titles and i not in strange:
                body = tidy(text.get(titles[i], ""), name=name)
                if len(body) > 40:
                    rows[-1]["text"], rows[-1]["wiki"] = body, titles[i]
        result[cc] = rows
    (WORK / "towns_before.json").write_text(json.dumps(result, ensure_ascii=False))
    settle(result, units.set_index("key").name.to_dict(), {r["key"]: r["qid"] for r in regions if r["qid"]}, units.set_index("key").km2.to_dict())
    for rows in result.values():
        for t in rows: del t["names"], t["dense"]
    cc_of = units.set_index("key").cc
    out = {"towns": result, "regions": {r["key"]: {"qid": r["qid"], "kind": r["kind"], "seat": None, "what": description(facts.get(r["qid"], [None] * 3)[1], cc_of[r["key"]], REGION) if r["qid"] else None, "label": facts.get(r["qid"], [None])[0] if r["qid"] else None,
           "wiki": region_title.get(r["key"]), "text": tidy(text.get(region_title.get(r["key"]) or "", ""))} for r in regions}}
    for cc, rows in result.items():
        for t in rows:
            for key in t["seat"]:
                out["regions"][key]["seat"] = t["name"]
    (WORK / "towns.json").write_text(json.dumps(out, ensure_ascii=False))
    print("written", sum(map(len, result.values())), "towns,", sum("text" in t for v in result.values() for t in v), "with text;", sum(bool(r["text"]) for r in out["regions"].values()), "regions with text")


if __name__ == "__main__":
    main()
