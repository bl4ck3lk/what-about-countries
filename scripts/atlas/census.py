"""Tables of the United Nations: religion, national or ethnic group, and language of the people, and the population of cities.

UNdata shows them as web pages of 50 rows; its download service has stopped. Free to copy when UNdata is named as the source.
"""
import html
import json
import re
import time
import urllib.error
import urllib.request

from common import RAW

AGENT = {"User-Agent": "atlas-data-fetch/1.0"}
CENSUS, CITY = "2,3,6,8,10,12,14,15,16", "2,3,6,8,10,12,14,16,17,18"  # the columns of a table
TABLES = {"religion": (28, CENSUS), "ethnic": (26, CENSUS), "language": (27, CENSUS), "cities": (240, CITY)}
PAGE = "https://data.un.org/Data.aspx?d=POP&f=tableCode%3a{}%3bareaCode%3a0%3bsexCode%3a0&c={}&s=_countryEnglishNameOrderBy:asc,refYear:desc,areaCode:asc&v={}"


def page(table, number):
    code, columns = table; wide = columns.count(",") + 1
    for attempt in range(8):
        try:
            with urllib.request.urlopen(urllib.request.Request(PAGE.format(code, columns, number), headers=AGENT), timeout=90) as answer:
                text = answer.read().decode("utf-8", "replace")
            rows = [[html.unescape(re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", r, flags=re.S)] for r in re.findall(r"<tr[^>]*>(.*?)</tr>", text, flags=re.S)]
            rows = [r[:wide] for r in rows if len(r) >= wide and re.fullmatch(r"\d{4}", r[1])]
            if rows:
                return rows, int(re.search(r'spanPageCountB">(\d+)', text)[1])
        except (urllib.error.URLError, TimeoutError, ConnectionError) as error:
            print(f"UNdata: {error}", flush=True)
        time.sleep(5 + 10 * attempt)
    raise RuntimeError("UNdata did not answer")


def fetch():
    """[place, year, area, sex, group, record type, reliability, source year, people] for each census table,
    [place, year, area, sex, city, kind of city, record type, reliability, source year, people] for the cities."""
    for name, table in TABLES.items():
        path = RAW / f"undata/{name}.json"
        if path.exists():
            continue
        rows, pages = page(table, 1)
        for number in range(2, pages + 1):
            time.sleep(0.6)
            rows += page(table, number)[0]
            if number % 25 == 0: print("UNdata", name, number, "/", pages, flush=True)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(rows, ensure_ascii=False))
        print("UNdata", name, len(rows), "rows,", len({r[0] for r in rows}), "places", flush=True)


if __name__ == "__main__":
    fetch()
