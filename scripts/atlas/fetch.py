"""Step 0. Download every source into .atlas-cache/raw. Files that are already there are kept.

Run `scripts/atlas/build.sh`, or this file alone: `python scripts/atlas/fetch.py`.
About 5 GB. No source needs an account or a key.
"""
import io
import json
import os
import subprocess
import time
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote

import numpy as np

import census
import facts
import wiki
from common import FINE_COAST, OVERTURE, RAW, SEA_INSIDE, WORK
from indicators import FALLBACK, T

AGENT = "atlas-data-fetch/1.0"
WPP = "https://population.un.org/wpp/assets/Excel%20Files/1_Indicator%20(Standard)/CSV_FILES/WPP2024_"
GEONAMES = "https://download.geonames.org/export/dump/"
ZENODO = "https://zenodo.org/api/records/"

FILES = {
    # Towns and the gazetteer. CC BY 4.0
    **{f"geonames/{n}": GEONAMES + n for n in ("cities500.zip", "allCountries.zip", "alternateNamesV2.zip", "countryInfo.txt")},
    # Population grid 2025, 1 km, adjusted to UN totals. CC BY 4.0
    "worldpop/pop2025.tif": "https://data.worldpop.org/GIS/Population/Global_2015_2030/R2025A/2025/0_Mosaicked/v1/1km_ua/constrained/global_pop_2025_CN_1km_R2025A_UA_v1.tif",
    # Income per person by area, 1990-2024. CC BY 4.0
    "kummu/rast_adm2_gdp_perCapita_1990_2024.tif": ZENODO + "18429133/files/rast_adm2_gdp_perCapita_1990_2024.tif/content",
    # Harvested area of 173 crops around 2020 (CROPGRIDS 1.08). CC BY 4.0
    "cropgrids/nc_maps.zip": "https://ndownloader.figshare.com/files/44950942",
    # Farm output by country. CC BY 4.0
    "faostat/crops_livestock.zip": "https://bulks-faostat.fao.org/production/Production_Crops_Livestock_E_All_Data_(Normalized).zip",
    # Livestock density 2020 (Gridded Livestock of the World 4). CC BY 4.0
    **{f"glw/{s}.tif": f"https://storage.googleapis.com/fao-gismgr-glw4-2020-data/DATA/GLW4-2020/MAPSET/D-DA/GLW4-2020.D-DA.{s}.tif" for s in ("CTL", "SHP", "GTS", "PGS", "CHK")},
    # Trade by product and partner. Etalab 2.0
    "baci/baci22.zip": "https://www.cepii.fr/DATA_DOWNLOAD/baci/data/BACI_HS22_V202601.zip",
    # Power stations of OpenStreetMap, asked from its Overpass service. ODbL 1.0
    "osm/plants.json": "https://overpass-api.de/api/interpreter?data=" + quote('[out:json][timeout:800][maxsize:1500000000];nwr["power"="plant"];out tags center qt;'),
    # Power stations up to 2021. CC BY 4.0
    "gppd/gppd.zip": "https://wri-dataportal-prod.s3.amazonaws.com/manual/global_power_plant_database_v_1_3.zip",
    # Mines with coordinates. CC BY 4.0
    "jasansky/mines.zip": ZENODO + "7369478/files/open_database_mine_production.zip/content",
    # United States: every generator, mines, and energy output by state. Public domain
    "eia/generators.xlsx": "https://www.eia.gov/electricity/data/eia860m/archive/xls/october_generator2026.xlsx",
    "msha/Mines.zip": "https://arlweb.msha.gov/OpenGovernmentData/DataSets/Mines.zip",
    "eia/prod.xlsx": "https://www.eia.gov/state/seds/sep_prod/xls/Prod_dataset.xlsx",
    "eia/INTL.zip": "https://api.eia.gov/bulk/INTL.zip",
    # Mines and plants of the USGS regional maps. Public domain
    "usgs/nceura.zip": "https://pubs.usgs.gov/of/2010/1255/NCEURA_DD/nceura_shape.zip",
    "usgs/europe.zip": "https://pubs.usgs.gov/of/2010/1257/EUROPE_DD/eur_shape.zip",
    "usgs/asia.zip": "https://pubs.usgs.gov/of/2010/1254/ASIA_DD/asia_shape.zip",
    # Energy and emissions. CC BY 4.0
    "owid/energy.csv": "https://raw.githubusercontent.com/owid/energy-data/master/owid-energy-data.csv",
    "owid/co2.csv": "https://raw.githubusercontent.com/owid/co2-data/master/owid-co2-data.csv",
    "owid/regime.csv": "https://ourworldindata.org/grapher/political-regime.csv?v=1&csvType=full&useColumnShortNames=true",
    # Human Development Index and UN population prospects. CC BY 3.0 IGO
    "hdr/hdr26.csv": "https://hdr.undp.org/sites/default/files/2026_HDR/HDR26_Composite_indices_complete_time_series.csv",
    "wpp/age5.csv.gz": WPP + "PopulationByAge5GroupSex_Medium.csv.gz",
    "wpp/demo.csv.gz": WPP + "Demographic_Indicators_Medium.csv.gz",
    # Area of every country and territory (Demographic Yearbook 2025, table 3) and national accounts. Free to reuse when the United Nations are named
    "un/yearbook_table03.xml": "https://unstats.un.org/unsd/demographic-social/products/dyb/documents/DYB2025/table03.xls",
    **{f"un/{n}.xlsx": f"https://unstats.un.org/unsd/amaapi/api/file/{i}" for n, i in (("gdp", 2), ("gdp_person", 9), ("growth", 16))},
    # Share of the people in cities, towns and rural areas (World Urbanization Prospects 2025). CC BY 3.0 IGO
    "un/settlements.xlsx": "https://population.un.org/wup/assets/Download/Countries%20and%20Aggregates/WUP2025-F02-Degree-of-Urbanization_percPop_by_category.xlsx",
    # Natural hazards on a scale from 0 to 10 (INFORM Risk Index 2025). CC BY 4.0
    "inform/risk2025.xlsx": "https://data.humdata.org/dataset/f5ec2ee7-8a1b-49b4-864b-70bdb582a022/resource/11a789fc-e9b3-48c6-b1e6-260959799220/download/inform_risk_2025_v070.xlsx",
    # Refugees and displaced people. CC BY 4.0
    "unhcr/population.json": "https://api.unhcr.org/population/v1/population/?limit=10000&yearFrom=2015&yearTo=2026&coa_all=true&cf_type=ISO",
    # Reserves of oil and gas. CC BY 4.0
    **{f"owid/{n}_reserves.csv": f"https://ourworldindata.org/grapher/{slug}.csv?v=1&csvType=full&useColumnShortNames=true" for n, slug in (("oil", "oil-proved-reserves"), ("gas", "natural-gas-proved-reserves"))},
    # World Heritage sites. CC BY-SA 4.0
    "unesco/whc.json": "https://data.unesco.org/api/explore/v2.1/catalog/datasets/whc001/exports/json?select=id_no%2Cname_en%2Cshort_description_en%2Cdate_inscribed%2Cdanger%2Ccategory%2Ciso_codes%2Ccoordinates%2Ccomponents_list",
    # Airports. Public domain
    "ourairports/airports.csv": "https://davidmegginson.github.io/ourairports-data/airports.csv",
    # Languages that people in the United States speak at home (American Community Survey 2024). Public domain
    "official/us_languages.dat": "https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/1YRData/acsdt1y2024-c16001.dat",
    # Oil, gas and coal by province of Canada. Statistics Canada Open Licence
    **{f"statcan/{t}.zip": f"https://www150.statcan.gc.ca/n1/tbl/csv/{t}-eng.zip" for t in ("25100063", "25100055", "25100046")},
}

# Official figures by region. The atlas does not show them: check_estimates.py compares the world grids with them.
OFFICIAL = {
    "br_pop.json": "https://apisidra.ibge.gov.br/values/t/6579/n3/all/v/9324/p/last",
    "br_cattle.json": "https://apisidra.ibge.gov.br/values/t/3939/n3/all/v/105/p/last/c79/2670",
    "br_crops.json": "https://apisidra.ibge.gov.br/values/t/5457/n3/all/v/216/p/2020/c782/40124,40122,40106,40139,40112,40127",
    "br_gdp.json": "https://apisidra.ibge.gov.br/values/t/5938/n3/all/v/37/p/last",
    "us_pop.csv": "https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/state/totals/NST-EST2025-ALLDATA.csv",
    "us_gdp.zip": "https://apps.bea.gov/regional/zip/SAGDP.zip",
    "eu_pop.json": "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/demo_r_d2jan?format=JSON&lang=EN&sex=T&age=TOTAL&lastTimePeriod=1",
    "eu_gdp.json": "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/nama_10r_2gdp?format=JSON&lang=EN&unit=PPS_EU27_2020_HAB&lastTimePeriod=2",
}

# Files of USGS data releases, found by name in the ScienceBase record. Public domain
SCIENCEBASE = {
    "6a8490171ba49b3133cd8055": {"2024MYBv3_Facilities_table.csv": "myb/2024MYBv3_Facilities_table.csv", "2024MYBv3_Production_table.csv": "myb/2024MYBv3_Production_table.csv"},
    "696a75d5d4be0228872d3bf8": {"MCS2026_Commodities_Data.csv": "mcs/world.csv", "MCS2026_T3_State_Value_Rank.csv": "mcs/states.csv"},
    "65caa1aed34ef4b119cb3427": {"INDOPAC_GIS.gdb.zip": "usgs/indopac.gdb.zip"},
    "607611a9d34e018b3201cbbf": {"Africa_GIS.gdb.zip": "usgs/africa.gdb.zip"},
    "64348094d34ee8d4add91365": {"CHN_GIS.gdb.zip": "usgs/china.gdb.zip"},
    "63891269d34ed907bf78e9cc": {"SWAsia_GIS.gdb.zip": "usgs/swasia.gdb.zip"},
    "5809354ee4b0f497e78f3f02": {"MINFAC_LAC.csv": "usgs/lac.csv"},
}

NATURAL_EARTH = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
NE = """10m_admin_0_boundary_lines_disputed_areas 10m_admin_0_countries 10m_admin_0_disputed_areas 10m_admin_1_states_provinces 10m_airports 10m_geography_marine_polys
10m_geography_regions_elevation_points 10m_geography_regions_polys 10m_glaciated_areas 10m_lakes 10m_ports 10m_railroads 10m_rivers_lake_centerlines 10m_roads
50m_admin_0_countries 50m_lakes 50m_rivers_lake_centerlines""".split()

# The indicators of the World Bank and the IMF that the atlas shows.
WDI = sorted({row[-2].lstrip("-") for row in T.values() if row[-3] == "wb"} | set(FALLBACK.values()))
IMF = sorted({row[-2].lstrip("-") for row in T.values() if row[-3] == "imf"})


def read(url, tries=5):
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": AGENT}), timeout=180) as r:
                return r.read()
        except Exception as error:
            last = error; time.sleep(3 * (attempt + 1))
    raise last


def save(name, url):
    path = RAW / name
    if path.exists():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(path.name + ".part")
    for wait in (5, 30, 120, None):  # the curl of macOS can crash in its own --retry
        if not subprocess.run(["curl", "-sS", "-L", "--fail", "--max-time", "3600", "-A", AGENT, "-o", str(part), url]).returncode:
            break
        if wait is None:
            raise SystemExit(f"{name} did not load from {url}")
        time.sleep(wait)
    os.replace(part, path)
    print("ok", name, f"{path.stat().st_size / 1e6:.1f} MB", flush=True)


def world_bank(code):
    path = RAW / f"wdi/{code}.json"
    if path.exists():
        return
    source = "&source=3" if code.startswith("GOV_") else ""
    head, *body = json.loads(read(f"https://api.worldbank.org/v2/country/all/indicator/{code}?format=json&per_page=20000&date=1960:2026{source}"))
    if not body or not body[0]:
        print("NO DATA", code, str(head)[:120], flush=True); return
    assert head["pages"] == 1, code
    rows = [[r["countryiso3code"], int(r["date"]), r["value"]] for r in body[0] if r["value"] is not None]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"id": code, "name": body[0][0]["indicator"]["value"], "updated": head.get("lastupdated"), "rows": rows}))
    print("ok", code, len(rows), flush=True)


def overture():
    """Current regions, borders and towns. ODbL 1.0 (OpenStreetMap) and CC BY 4.0."""
    import duckdb
    base = f"s3://overturemaps-us-west-2/release/{OVERTURE}/theme=divisions"
    names = "names.\"primary\" AS name, names.common['en'] AS name_en"
    boxes = {"BE": (2, 49, 7, 52), "GB": (-9, 49.5, 2.5, 61.5), "RS": (18, 41.5, 23.5, 46.5), "MW": (32, -18, 36.5, -9)}
    county = " UNION ALL ".join(
        f"SELECT id, division_id, subtype, class, country, region, {names}, geometry FROM read_parquet('{base}/type=division_area/*') WHERE subtype='county' AND class='land' AND country='{cc}' AND bbox.xmin>{b[0]} AND bbox.xmax<{b[2]} AND bbox.ymin>{b[1]} AND bbox.ymax<{b[3]}"
        for cc, b in boxes.items())
    tables = {
        "division_admin": f"SELECT * EXCLUDE (geometry), ST_X(geometry) lng, ST_Y(geometry) lat FROM read_parquet('{base}/type=division/*') WHERE subtype IN ('country','dependency','region','macroregion')",
        "division_county": f"SELECT id, country, {names}, wikidata, population, capital_division_ids FROM read_parquet('{base}/type=division/*') WHERE subtype='county' AND country IN ('RS','BE','MW')",
        "division_locality": f"SELECT id, country, region, class, {names}, wikidata, population, capital_of_divisions, local_type, ST_X(geometry) lng, ST_Y(geometry) lat FROM read_parquet('{base}/type=division/*') WHERE subtype='locality' AND (population >= 5000 OR len(capital_of_divisions) > 0 OR class IN ('megacity','city'))",
        "area_admin": f"SELECT id, division_id, subtype, class, country, region, {names}, sources, geometry FROM read_parquet('{base}/type=division_area/*') WHERE subtype IN ('region','country','dependency') AND class='land'",
        "area_county": county,
        "boundary_admin": f"SELECT * FROM read_parquet('{base}/type=division_boundary/*') WHERE subtype IN ('region','country','dependency') AND class='land'",
    }
    missing = {n: q for n, q in tables.items() if not (RAW / f"overture/{n}.parquet").exists()}
    if not missing:
        return
    con = duckdb.connect()
    con.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region='us-west-2'; SET http_retries=6; SET preserve_insertion_order=false; SET geometry_always_xy=true;")
    (RAW / "overture").mkdir(parents=True, exist_ok=True)
    for name, query in missing.items():
        path = RAW / f"overture/{name}.parquet"
        con.execute(f"COPY ({query}) TO '{path}.part' (FORMAT parquet, COMPRESSION zstd)")
        os.replace(f"{path}.part", path); print("ok overture", name, flush=True)


def coastline():
    """Detailed land shapes for the places in FINE_COAST and the regions in SEA_INSIDE. ODbL 1.0 (OpenStreetMap)."""
    import duckdb
    import geopandas as gpd
    import shapely
    folder = RAW / "overture/coast"; folder.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect(); con.execute("INSTALL httpfs; INSTALL spatial; LOAD spatial; SET geometry_always_xy=true;")
    jobs = {}
    for cc, subtype, name, shape in con.execute(f"SELECT country, subtype, coalesce(name_en, name), ST_AsWKB(geometry) FROM read_parquet('{RAW}/overture/area_admin.parquet')").fetchall():
        cc = {"XE": "BQ", "XS": "BQ", "XJ": "SJ"}.get(cc, cc)
        if (cc in FINE_COAST and subtype != "region" or name in SEA_INSIDE.get(cc, ())) and not (folder / f"{cc}.parquet").exists():
            # One box for each group of islands. Boxes of far-away groups together would hold half an ocean.
            groups = shapely.union_all(shapely.buffer(shapely.envelope(shapely.get_parts(shapely.from_wkb(bytes(shape)))), 0.3, quad_segs=1))
            jobs.setdefault(cc, []).extend(g.bounds for g in shapely.get_parts(groups))

    def ask(job):
        cc, boxes = job
        con = duckdb.connect()
        con.execute("LOAD httpfs; LOAD spatial; SET s3_region='us-west-2'; SET http_retries=6; SET enable_http_metadata_cache=true; SET geometry_always_xy=true;")
        base, found = f"s3://overturemaps-us-west-2/release/{OVERTURE}/theme=base/type=land/*", {}
        for x0, y0, x1, y1 in boxes:
            for id_, shape in con.execute(f"SELECT id, ST_AsWKB(geometry) FROM read_parquet('{base}') WHERE class='land' AND subtype='land' AND bbox.xmin<{x1} AND bbox.xmax>{x0} AND bbox.ymin<{y1} AND bbox.ymax>{y0}").fetchall():
                found[id_] = bytes(shape)
        part = folder / f"{cc}.part"
        gpd.GeoDataFrame({"cc": cc}, index=range(len(found)), geometry=shapely.from_wkb(list(found.values())), crs=4326).to_parquet(part)
        os.replace(part, folder / f"{cc}.parquet"); print("ok coast", cc, len(boxes), "boxes", len(found), "shapes", flush=True)

    with ThreadPoolExecutor(8) as pool:
        list(pool.map(ask, sorted(jobs.items(), key=lambda j: -len(j[1]))))


def chelsa():
    """Monthly temperature and rain 1981-2010 on a 4 km grid. CC0. Each file holds coarser copies of itself, and GDAL reads only the one it needs."""
    import rasterio
    from rasterio.enums import Resampling
    base = "/vsicurl/https://zhc-c.s3.cloud.switch.ch/chelsa02/chelsa/global/climatologies"
    polite = {"GDAL_DISABLE_READDIR_ON_OPEN": "EMPTY_DIR", "GDAL_HTTP_USERAGENT": AGENT, "GDAL_HTTP_MAX_RETRY": 6, "GDAL_HTTP_RETRY_DELAY": 5}
    (RAW / "chelsa").mkdir(parents=True, exist_ok=True)

    def month(job):
        kind, m = job; path = RAW / f"chelsa/{kind}_{m:02d}.tif"
        if path.exists():
            return
        with rasterio.Env(**polite), rasterio.open(f"{base}/{kind}/1981-2010/CHELSA_{kind}_{m:02d}_1981-2010_V.2.1.tif") as d:
            h, w = d.height // 5, d.width // 5
            a = d.read(1, out_shape=(h, w), resampling=Resampling.average, masked=True).astype("float32") * d.scales[0] + d.offsets[0]
            shape = d.transform * d.transform.scale(d.width / w, d.height / h)
        a = ((a - 273.15) if a.mean() > 100 else a) * 10 if kind == "tas" else a
        nodata, dtype = (-32768, "int16") if kind == "tas" else (65535, "uint16")
        part = path.with_suffix(".part")
        with rasterio.open(part, "w", driver="GTiff", height=h, width=w, count=1, dtype=dtype, crs="EPSG:4326", transform=shape, compress="deflate", predictor=2, tiled=True, nodata=nodata) as out:
            out.write(np.ma.filled(np.ma.round(np.ma.clip(a, -900, 65000)), nodata).astype(dtype), 1)
        os.replace(part, path); print("ok", f"chelsa/{path.name}", flush=True)

    with ThreadPoolExecutor(4) as pool:
        list(pool.map(month, [(kind, m) for kind in ("tas", "pr") for m in range(1, 13)]))


def links():
    """GeoNames ids with their Wikidata id and English Wikipedia title."""
    if (WORK / "gn_wikidata.json").exists() and (WORK / "gn_enwiki.json").exists():
        return
    WORK.mkdir(parents=True, exist_ok=True)
    wikidata, english = {}, {}
    with zipfile.ZipFile(RAW / "geonames/alternateNamesV2.zip").open("alternateNamesV2.txt") as f:
        for line in io.TextIOWrapper(f, "utf8"):
            _, place, kind, name, *_ = line.rstrip("\n").split("\t")
            if kind == "wkdt":
                wikidata[place] = name
            elif kind == "link" and "en.wikipedia.org/wiki/" in name:
                english[place] = name.split("/wiki/")[1]
    (WORK / "gn_wikidata.json").write_text(json.dumps(wikidata)); (WORK / "gn_enwiki.json").write_text(json.dumps(english))


def gazetteer():
    """Towns, districts, mines and oil fields of the full GeoNames file, as one compact table."""
    import duckdb
    path = WORK / "gazetteer.parquet"
    if path.exists():
        return
    text = WORK / "allCountries.txt"
    with zipfile.ZipFile(RAW / "geonames/allCountries.zip") as pack:
        pack.extract("allCountries.txt", WORK)
    duckdb.connect().execute(f"""COPY (SELECT column01 AS name, column02 AS ascii, column03 AS alt, column04::DOUBLE AS lat, column05::DOUBLE AS lng, column06 AS fclass, column07 AS fcode, column08 AS cc, TRY_CAST(column14 AS BIGINT) AS pop
        FROM read_csv('{text}', delim='\t', header=false, quote='', escape='', all_varchar=true, max_line_size=4000000, null_padding=true)
        WHERE column06 IN ('P', 'A') OR column07 LIKE 'MN%' OR column07 LIKE 'MFG%' OR column07 IN ('OILF', 'GASF', 'COLF', 'OILR')) TO '{path}' (FORMAT parquet, COMPRESSION zstd)""")
    text.unlink()


def main():
    with ThreadPoolExecutor(6) as pool:
        jobs = [pool.submit(chelsa), pool.submit(lambda: (overture(), coastline())), *(pool.submit(save, *f) for f in FILES.items())]
        jobs += [pool.submit(save, f"ne/ne_{layer}.geojson", f"{NATURAL_EARTH}ne_{layer}.geojson") for layer in NE]
        for job in jobs:
            job.result()
    for record, wanted in SCIENCEBASE.items():
        if all((RAW / p).exists() for p in wanted.values()):
            continue
        listed = {f["name"]: f["url"] for f in json.loads(read(f"https://www.sciencebase.gov/catalog/item/{record}?format=json&fields=files"))["files"]}
        for name, path in wanted.items():
            save(path, listed[name])
    with ThreadPoolExecutor(5) as pool:
        list(pool.map(world_bank, WDI))
    for code in IMF:
        save(f"imf/{code}.json", f"https://www.imf.org/external/datamapper/api/v1/{code}")
    for kind in ("tas", "pr", "tasmin", "tasmax"):
        save(f"cckp/{kind}.json", f"https://cckpapi.worldbank.org/cckp/v1/cru-x0.5_climatology_{kind}_climatology_monthly_1991-2020_mean_historical_cru_ts4.08_mean/all_countries?_format=json")
    for name, url in OFFICIAL.items():
        save(f"official/{name}", url)
    links(); gazetteer()
    wiki.fields(); wiki.mines(); wiki.power(); wiki.summits()
    census.fetch(); facts.fetch()
    print("all sources are ready in", RAW)


if __name__ == "__main__":
    main()
