# Atlas data

`scripts/atlas/build.sh` makes every file in `public/data/atlas/`, and also `src/data/indicators.json` and `src/data/goods.json`. All of them are committed. A build of the site does not run these scripts.

## Rebuild

You need [uv](https://docs.astral.sh/uv/), Node.js and about 10 GB of free disk space. No source needs an account or a key.

```sh
scripts/atlas/build.sh            # all steps, several hours the first time
scripts/atlas/build.sh places     # one step
bun scripts/validate-data.ts      # checks the result
```

Downloads and intermediate files stay in `.atlas-cache/`, which Git ignores. A file that is there is not downloaded again. Delete it to get a newer one. The addresses of the sources and their editions are in `fetch.py`.

**Memory.** All outlines together, or a world grid, need several GB. So each step is one process and reads one place, or one part of a grid, at a time (`outlines()` and `each()` in `common.py`). The largest needs are 6 GB for `grids` and for the world picture in `relief`, 4 GB for `units`, `power` and `sites` and at most 3 GB for the others. On macOS, `build.sh` ends a step that needs more than 8 GB; `ATLAS_MEMORY` changes the limit. Measure a new step on one place first, for example `python scripts/atlas/places.py SB`: the Solomon Islands have one of the most detailed coasts.

Look at the output of `cities`, `power` and `places` after a rebuild. They print what they corrected and what they left out.

## Monthly figures

`monthly.py` renews the figures whose sources publish at fixed addresses all through the year: the World Bank, energy and emissions, refugees (UNHCR) and World Heritage. It starts from the published files, leaves everything else in them as it is, and needs about two minutes and 0.5 GB of memory.

The workflow `monthly figures` runs it on the 5th of each month, checks the result and opens a pull request that lists the changes. Look at the part "Unusually large changes" before you merge. A merge publishes the site. To start a run by hand, use "Run workflow" on GitHub, or here:

```sh
ATLAS_CACHE=/tmp/atlas scripts/atlas/build.sh monthly   # an empty folder; the report is /tmp/atlas/report.md
```

- **A source fails.** A statistic keeps its published figures when its source does not answer, has less than nine tenths of the places, or ends in an earlier year. The report names it. When more than ten fail, the run stops.
- **New year.** `NOW` in `nation.py` moves on in July, when the World Bank adds a year.
- **IMF.** Its terms forbid automated bulk downloads, so the job leaves its nine statistics alone and reminds you in May and November. `until` in `indicators.json` is the last year with results of the loaded edition. After you load a new one, change its name in `SOURCES` (`indicators.py`) and run `nation`.
- **Pull requests by workflows** must be allowed in the settings of the repository: Settings, Actions, General, "Allow GitHub Actions to create and approve pull requests".
- **Pause.** GitHub turns a schedule off after 60 days without activity in a public repository.

## Files in `public/data/atlas/`

| Path | Content |
| --- | --- |
| `geo/CC.json` | TopoJSON: regions, neighbours, borders, disputed areas, coast, rivers, lakes |
| `places/CC.json` | Regions with their figures, towns, mines and works, power stations, World Heritage, airports, ports, peaks |
| `profile/CC.json` | Facts and texts, latest figures with rank, yearly series, population by age, climate, farming, minerals, energy, trade |
| `text/CC.json` | Short texts about regions, towns and World Heritage |
| `world/ID.json` | One statistic for all countries and years |
| `farm/CC.json`, `transport/CC.json` | Crops by map square, railways and main roads |
| `relief/`, `density/`, `rain/`, `warmth/`, `tiles/` | Map images |
| `world.json`, `search.json` | Position and size of each country, the free corner for the map key, and the names for the search |

`CC` is the two-letter ISO code of a place. `src/atlas/data.ts` describes the fields.

## Which figures are estimates

Figures for a whole country come from governments and international organisations. No source covers the regions of all countries. So `grids.py` adds up world grids for each region: people (WorldPop 2025), income (Kummu et al. 2024), crops (CROPGRIDS 2020), livestock (FAO GLW4 2020) and climate (CHELSA). The record of the income grid says dollars of 2021, but its values match the figures of the World Bank at the prices of each year. So the app calls them that.

`check_estimates.py` compares the result with official figures:

| Figure | Compared with | Half of the regions within | Nine in ten within |
| --- | --- | --- | --- |
| People | 2,598 regions with an official figure, in 155 places | 1.8% | 12.8% |
| People | 173 regions in Brazil, the United States and the EU | 1.6% | 8.4% |
| Income, as a share of the national average | the same 173 regions | 2.4% | 10.5% |
| Harvested area of six crops | states of Brazil | 20% | 95% |
| Cattle | states of Brazil | 26% | 38% |

Population and income by region are mostly close to official figures. Crops and livestock by region are rough and can be wrong by a factor of two. Show all four as estimates.

The population grid is weak in small regions. Nine in ten regions are within 10% from 1,000 km² on, but only within 36% under 30 km². It is also far off in single large regions, such as Sirdaryo in Uzbekistan and New Valley in Egypt. `check_estimates.py` prints the worst ones.

The cells of the grids are 1 to 10 km wide, so a very small region gets no figure: no population under 4 km² of land, no crops under about 30 km², no income and no livestock under about 85 km². A place also gets no income by region when the source has one value for all of it. `km2` is the whole area of a region and `lakes` the part of it that large lakes cover; the app divides by the land that is left.

Regions in 160 places have an official population instead, from a census or a statistics office. `people.py` takes it from Wikidata. Where Wikidata has too few figures, or most are older than 2021, those in the info boxes of the regions' articles in the English Wikipedia join them. A place gets official figures only when one year between 2016 and today covers at least 85% of the people, the sum fits the national figure, and the country has changed by less than 10% since then. Where this fails, `counted.py` holds one complete table for the place, entered by hand after a check of its sum: a census, the figures of a statistics office or, for India and Nigeria, a projection of the government. `popYear` in `places/CC.json` holds the year and `popFrom` the source, as the app shows it. A region without `popYear` has an estimate. The provinces of Thailand keep the estimate (`REGISTERED`), because their official figures count registrations and miss many people in and around Bangkok. Macau, Monaco and Svalbard have no figures by region, because the grid is wrong there.

## Figures for whole countries

`nation.py` reads them. `indicators.py` lists every statistic with its source and the order in which the sources count.

- **Total area** comes from the Demographic Yearbook of the United Nations. The World Bank adds the territorial sea of Canada, Norway and others. `OWN_AREA` lists the places where the area of the outline counts instead, and why.
- **Age.** A figure from before 2000 is not used. A figure gets a rank only when it is at most 12 years older than the newest one.
- **Errors of the sources.** `clean()` takes out values that cannot be right. The World Bank gives Somalia a tax revenue of 61,000% of GDP, and Venezuela industry of 0% from 1991 to 2011. `LIMITS`, `NO_ZERO`, `STEADY` and `WRONG` in `indicators.py` hold the rules, and the log of the step names every value left out. The world averages of the World Bank contain these errors. Where they change an average by more than 3%, `clean()` calculates it again from the other countries.
- **Electricity.** Use per person comes from the World Bank, and for places without it from Our World in Data. Production by source comes from Our World in Data. Its figures have steps of 0.01 TWh, so 12 places that never made 0.1 TWh in a year have no such figures.
- **Minerals.** The output comes from the tables of world production in the USGS Mineral Commodity Summaries. The USGS Minerals Yearbook fills in the countries that these leave out. The yearbook lists an ore beside the concentrate made from it, and ammonia beside the urea made from it. `one_stage()` counts only one of the two. It also leaves out other products, such as synthetic gypsum and pellets from imported ore.

## Facts and texts about countries

`facts.py` collects them. The atlas takes nothing from the CIA World Factbook, which closed in February 2026. Statements in Wikidata that quote it, or a site that repeats it, are left out too (`NO_FACTBOOK` in `wiki.py`).

- **Country boxes.** Government, parliament, key dates, currency, languages, religions and ethnic groups come from the box of the country's article in the English Wikipedia. A row whose sources name or link only the CIA is left out. Sites that repeat the Factbook (IndexMundi, World Population Review, WorldAtlas) count as the CIA. Shares of religions and ethnic groups are left out as soon as the CIA is one of the sources, and also when they have no year or Wikipedia marks them as doubtful. Rows that name people in office are never read. `GOVERNMENT` holds the form of government of places where the box gives none or an unclear one. `DEMONYM` holds names of peoples from Wikidata.
- **Kind of rule.** Wikipedia also calls some governments dictatorships or authoritarian. `JUDGED` cuts these words. The atlas shows the classification of the V-Dem Institute instead (`agencies.regimes()`).
- **Calling codes, side of the road, official languages** come from Wikidata. `CALLING` holds corrections.
- **Census tables.** Where the box has no shares, or shares without a year, the newest census table of the United Nations since 2000 counts. `census()` skips tables that cover only a part of the people or count a group and its parts. `NO_TONGUES` and `NOT_ETHNIC` list tables that show something else, such as citizenship. `SPELLED` and `PEOPLES` replace the words of the census offices with the usual English names.
- **Texts.** Each subject opens with the introduction of the matching article, such as "Geography of Peru". `wiki.py` drops sentences that name people in office and sentences that quote the Factbook. `paragraphs()` leaves out lists. `read` in `indicators.json` is the month in which Wikipedia was read, and the app shows it under each text.
- **Borders and coasts** are measured on the outlines of the atlas, with islands and bays. Other sources give other lengths, because the length depends on the detail of the map. `LOOSE` lists neighbours whose outlines leave a gap.
- **Highest and lowest points, rivers and lakes** come from Wikidata. `HIGHEST`, `LOWEST`, `NOT_LISTED` and `ELSEWHERE` hold the corrections. A height with the mark 1 comes from the terrain model of the map. The other peaks on the map come from Natural Earth and GeoNames; `NO_PEAK` and `BEYOND` in `places.py` leave out wrong ones and those of a neighbour.
- **Own lists.** `names.py` holds the members of the main organisations in December 2026 (`MEMBERS`), the official names in the languages of each place (`LOCAL_NAMES`), the capitals that need an explanation (`CAPITALS`) and the official division of each country (`DIVISIONS`). Check these tables once a year, and when a country changes its name, its capital or its division.

## Towns

`cities.py` starts from GeoNames and checks it against Wikidata, OpenStreetMap and the population grid. The atlas shows the capitals, the seats of the regions, every town for which GeoNames has 100,000 people or more, and the largest of the other towns of each country and of each region. Among towns without a figure, those that govern a larger area come first, then those with more names. `more_cities.py` adds about 360 cities and towns by hand, because GeoNames has no figure, an old one or another name for them. They take no place from another town.

- **People.** GeoNames has a figure for most towns, but no year. Some of its figures are old, cover a whole district, or belong to a neighbouring town. `town_people.py` replaces them with a dated figure from the city table of the United Nations, from Wikidata or, for capitals and cities from 300,000 people, from the info box of the article in the English Wikipedia. A figure from 2010 or later that the text of an article gives for the town itself comes before one without a year (`told()`), but not in the countries of `NOT_TOLD`, where the articles often count another area. The figure must fit the population grid, or two sources must agree. The figure is that of the city itself, and a second one gives the people of the urban area. Some cities, such as Harbin or Brasília, include a wide area with villages. `municipality()` finds the large ones, and `places/CC.json` gives the area that the figure covers. Each country fills in the UN table in its own way: `PROVINCES`, `COUNCILS`, `SAME`, `CAPITAL_ONLY` and `WRONG` say how. `HERE` holds figures that were read by hand. Where no source fits, the town gets the people in the dense area around it. That figure is an estimate and is marked as one. In China this is so for cities below 300,000 people in GeoNames whose figure is less than half of what the grid counts; `wide` then has the people of the whole city with its villages. A town that would have many more people than its whole region gets no figure (`too_many()` in `places.py`).
- **Links.** A Wikidata entry counts only when its position, country and name fit the town. An entry about the past, such as Tarraco beside Tarragona, loses against the one for the town of today (`PAST` in `links.py`). An entry and an article stand for one town only. `LINKS_HERE` in `cities.py` names the entry of towns where these rules choose a wrong one or none.
- **Names.** A town has the name that its article in the English Wikipedia uses, otherwise the English label in Wikidata, otherwise the name in GeoNames. `links.py` lists the exceptions. Names from another script are written in plain letters, and the local name stands beside them.
- **Texts.** A town has the introduction of its article in the English Wikipedia. Some Wikidata entries stand for the settlement only, and the article belongs to the municipality. Then `articles_of()` looks for the article with the name of the town and checks the entry of that article too. A text that names the town nowhere and belongs to another entry is left out. `tidy()` in `wiki.py` removes pronunciations, reference numbers and editors' marks.
- **Seats of regions.** Overture names them, GeoNames fills gaps. Where the Wikipedia article of a region names another town, `SEATS_HERE` in `cities.py` has the corrected one, or none where the sources contradict each other (Oromia, Aimeliik in Palau).
- **Districts and second records.** A place inside a larger city is left out when no source calls it a town. Hong Kong, Singapore and Macau keep their districts. A record with 10,000 people or more, or a seat without people, that neither Wikipedia nor Wikidata describes is left out within 2.5 km of a town with an article, because it is mostly a part of that town or the same town again. A large place that neither Wikipedia nor OpenStreetMap knows is left out beside another large town. Alone, it stays with the people that the grid finds there. "Large" means 100,000 people, or 15,000 in the countries of `WELL_COVERED`. `NOT_TOWNS_HERE` lists the wrong records that these rules do not find, and `PARTS_HERE` the quarters, districts and groups of towns whose people are in the figures of listed cities.

## Power stations

OpenStreetMap is the main source. `stations.py` holds the corrections made by hand: closed, planned and double entries, and wrong capacities. The United States come from the official list of the EIA. Wikidata and the Global Power Plant Database fill gaps, but only up to the capacity that the EIA reports for the country. In large countries `places/CC.json` lists only the largest stations: the 220 largest, and more of each fuel that has fewer than 25 among them. The sums by region count all of them. `cover` gives the capacity of the listed stations in percent of the national one, and `known` that of all stations where the list is cut. `cover` is low for wind and solar in many countries. It is above 100 where stations are newer than the statistics, idle, damaged or closed.

## Mines, oil and gas fields

Mines and works come from the USGS and from the database of Jasansky et al. Oil and gas fields come from Wikidata and the USGS. A field stands at the position in its Wikipedia article, if it has one. The sources put some fields at the centre of a city or of a basin: `sites.py` holds about 40 corrected positions (`FIELD_AT`, `FIELD_NEAR`) and the records that are left out (`FIELD_WRONG`, `NO_FIELD`). A site with `q` stands near the named place, not at the exact position, and the app says so.

## Borders

The outlines come from Overture Maps. `units.py` lists the disputed areas (`DISPUTED`), with their claimants. `names.py` holds the names that differ from Overture Maps (`RENAME`), notes on regions that others govern or claim (`NOTES`) and notes on places with a disputed status (`STATUS`). Crimea and the north of Cyprus, for example, are listed under Ukraine and Cyprus, and their notes say who governs them. National statistics follow the borders of their source.

Some regions of the source overlap, include sea or leave land out. `units.py` corrects them:

- It cuts the regions to the land. For the places in `FINE_COAST` and the regions in `SEA_INSIDE` (`common.py`), which are small or have a coarse outline, it uses the detailed coast of OpenStreetMap. On the maps of the places in `FINE_COAST` that are at most 90 km wide, the neighbours get the detailed coast too.
- `settle()` gives each piece of land to one region. `JOIN`, `REST` and `GAPS` name the land that the source files under no region or under a wrong one.
- The British bases in Cyprus, the UN buffer zone and similar strips belong to no region. The map shows them hatched, with a note.

Natural Earth gives the names of lakes in halves, such as "Great Bear" and "Nyanza". `lake_name()` in `geometry.py` makes "Great Bear Lake" and "Lake Victoria" of them, and `LAKES` holds the exceptions.

## Sources and licences

The files `geo/`, `places/`, `world.json` and `search.json` contain OpenStreetMap data. They are available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). The texts in `text/` and `profile/` are available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). A site that uses the files must name the sources below.

| Source | Used for | Licence |
| --- | --- | --- |
| [Overture Maps](https://overturemaps.org/), December 2026, with © OpenStreetMap contributors | regions, borders, coasts, town names and figures | ODbL 1.0, parts CC BY 4.0 |
| [OpenStreetMap](https://www.openstreetmap.org/copyright), December 2026 | power stations | ODbL 1.0 |
| [Natural Earth](https://www.naturalearthdata.com/) | rivers, lakes, railways, roads, ports, physical names | public domain |
| [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) by Mapzen | relief | [several sources](https://github.com/tilezen/joerd/blob/master/docs/attribution.md), attribution |
| [GeoNames](https://www.geonames.org/) | towns, peaks | CC BY 4.0 |
| [Wikidata](https://www.wikidata.org/) | names, descriptions, mines, power stations, highest points, rivers, lakes, people by region and in towns | CC0 |
| [Wikipedia](https://en.wikipedia.org/) | texts about countries, regions and towns; country boxes; people in some cities, towns and regions; positions of oil and gas fields | CC BY-SA 4.0 |
| [UNESCO World Heritage List](https://data.unesco.org/explore/dataset/whc001/) | World Heritage sites and texts | CC BY-SA 4.0 |
| [World Bank](https://data.worldbank.org/) | most statistics; climate of countries | CC BY 4.0 |
| [IMF World Economic Outlook](https://www.imf.org/external/datamapper/), October 2026 | national accounts, public finance | [IMF terms](https://www.imf.org/external/terms.htm): attribution; ask the IMF before commercial use |
| [UN World Population Prospects 2024](https://population.un.org/wpp/) | population by age, forecasts | CC BY 3.0 IGO |
| [UNDP Human Development Report](https://hdr.undp.org/data-center) | Human Development Index | CC BY 3.0 IGO |
| [UN Demographic Yearbook 2025](https://unstats.un.org/unsd/demographic-social/products/dyb/) and [census tables](https://data.un.org/) | area, religions, ethnic groups, languages | free reuse with attribution |
| [UN city populations](https://data.un.org/Data.aspx?d=POP&f=tableCode%3a240) | people in cities of 100,000 or more and in capitals | free reuse with attribution |
| [UN National Accounts](https://unstats.un.org/unsd/snaama/) | output of places that the World Bank and the IMF leave out | free reuse with attribution |
| [UN World Urbanization Prospects 2025](https://population.un.org/wup/) | people in cities, towns and rural areas | CC BY 3.0 IGO |
| [UNHCR](https://www.unhcr.org/refugee-statistics/) | refugees and displaced people | CC BY 4.0 |
| [INFORM Risk Index 2025](https://drmkc.jrc.ec.europa.eu/inform-index) by the European Commission | natural hazards | CC BY 4.0 |
| [US Census Bureau](https://www.census.gov/programs-surveys/acs) | languages in the United States | public domain |
| [FAOSTAT](https://www.fao.org/faostat/) and [Gridded Livestock of the World](https://www.fao.org/livestock-systems/global-distributions/en/) | farming, livestock | CC BY 4.0 |
| [CROPGRIDS](https://doi.org/10.6084/m9.figshare.22491997) | crops by region | CC BY 4.0 |
| Statistics offices and governments of India, Iran, the Isle of Man, Jordan, Nigeria, Oman, French Polynesia, Qatar, Seychelles and Turkey, named in `counted.py` | people by region | published figures, with attribution |
| [WorldPop](https://hub.worldpop.org/) | people by region where no recent official figure exists | CC BY 4.0 |
| [Kummu et al.](https://doi.org/10.5281/zenodo.18429133) | income by region | CC BY 4.0 |
| [CHELSA](https://chelsa-climate.org/) | climate by region | CC0 |
| [US Geological Survey](https://www.usgs.gov/centers/national-minerals-information-center) | minerals, mines, works | public domain |
| [Jasansky et al.](https://doi.org/10.5281/zenodo.7369478) | mines | CC BY 4.0 |
| [Mine Safety and Health Administration](https://www.msha.gov/) | mines in the United States | public domain |
| [US Energy Information Administration](https://www.eia.gov/) | energy, power stations in the United States | public domain |
| [Global Power Plant Database](https://datasets.wri.org/datasets/global-power-plant-database), 2021 | power stations | CC BY 4.0 |
| [Our World in Data](https://ourworldindata.org/energy) | electricity, emissions, oil and gas reserves | CC BY 4.0 |
| [V-Dem Institute](https://www.v-dem.net/), Democracy Report 2026, through [Our World in Data](https://ourworldindata.org/grapher/political-regime) | kind of rule | CC BY 4.0 |
| [BACI](https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37) by CEPII, 2024 | trade by product and partner | Etalab 2.0 |
| [Statistics Canada](https://www150.statcan.gc.ca/) | energy output of provinces | Open Licence |
| [OurAirports](https://ourairports.com/data/) | airports | public domain |
