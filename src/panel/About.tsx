import { HERITAGE_READ } from '../atlas/data';
import { ESTIMATES } from '../atlas/regions';
import { Part, external } from './parts';

type SourceRow = [what: string, sources: [name: string, href: string, note: string][]];
const SOURCES: SourceRow[] = [
  ['Regions, borders and the names of regions', [['Overture Maps, December 2026', 'https://overturemaps.org/', 'with OpenStreetMap data, ODbL 1.0'], ['Natural Earth', 'https://www.naturalearthdata.com/', 'public domain: world view, rivers, lakes, railways, roads, ports'], ['Terrain Tiles by Mapzen', 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md', 'relief, from SRTM, GMTED2010, ETOPO1, EU-DEM and national height models']]],
  ['Cities and towns', [['UN table of city populations', 'https://data.un.org/Data.aspx?d=POP&f=tableCode%3a240', 'censuses and official estimates, free with a reference to UNdata'], ['GeoNames', 'https://www.geonames.org/', 'CC BY 4.0'], ['OpenStreetMap', 'https://www.openstreetmap.org/copyright', 'ODbL 1.0'], ['Wikidata', 'https://www.wikidata.org/', 'CC0'], ['Wikipedia', 'https://en.wikipedia.org/', 'texts about towns and regions, and the population of some cities and towns, CC BY-SA 4.0']]],
  ['History, government and other texts', [['Wikipedia', 'https://en.wikipedia.org/', 'introductions of articles, and the table of facts beside each article about a country, CC BY-SA 4.0'], ['Wikidata', 'https://www.wikidata.org/', 'official languages, calling codes, highest points, rivers and lakes, CC0'], ['V-Dem Institute, Democracy Report 2026', 'https://v-dem.net/', 'classes of democracy and autocracy, through Our World in Data, CC BY 4.0']]],
  ['Statistics by country', [['World Bank, World Development Indicators', 'https://data.worldbank.org/', 'CC BY 4.0'], ['IMF World Economic Outlook, October 2026', 'https://www.imf.org/external/datamapper/', 'used under the IMF’s terms; the atlas computes ranks'], ['UN World Population Prospects 2024', 'https://population.un.org/wpp/', 'CC BY 3.0 IGO'], ['UN Demographic Yearbook 2025', 'https://unstats.un.org/unsd/demographic-social/products/dyb/', 'areas of countries'], ['UN National Accounts', 'https://unstats.un.org/unsd/snaama/', 'for places that the IMF and the World Bank leave out'], ['UNDP Human Development Report 2026', 'https://hdr.undp.org/data-center', 'CC BY 3.0 IGO'], ['UNHCR Refugee Data', 'https://www.unhcr.org/refugee-statistics/', 'refugees and displaced people, CC BY 4.0']]],
  ['Languages, religions, ethnic groups and settlement', [['UN tables of national censuses', 'https://data.un.org/Explorer.aspx?d=POP', 'free with a reference to UNdata'], ['US Census Bureau, American Community Survey 2024', 'https://www.census.gov/programs-surveys/acs', 'languages in the United States, public domain'], ['Wikipedia', 'https://en.wikipedia.org/', 'where it names a census or a survey; the page names it too'], ['UN World Urbanization Prospects 2025', 'https://population.un.org/wup/', 'people in cities, towns and rural areas, CC BY 3.0 IGO']]],
  ['Natural hazards', [['INFORM Risk Index 2025, European Commission', 'https://drmkc.jrc.ec.europa.eu/inform-index', 'CC BY 4.0']]],
  ['Farming', [['FAOSTAT', 'https://www.fao.org/faostat/', 'CC BY 4.0'], ['CROPGRIDS', 'https://doi.org/10.6084/m9.figshare.22491997', 'crops by region, CC BY 4.0'], ['FAO Gridded Livestock of the World', 'https://www.fao.org/livestock-systems/global-distributions/en/', 'livestock by region, CC BY 4.0']]],
  ['Mining and energy', [['US Geological Survey', 'https://www.usgs.gov/centers/national-minerals-information-center', 'public domain: Mineral Commodity Summaries 2026, Minerals Yearbook 2024, regional maps'], ['Jasansky and others', 'https://doi.org/10.5281/zenodo.7369478', 'mines up to 2021, CC BY 4.0'], ['US Energy Information Administration', 'https://www.eia.gov/international/', 'public domain'], ['OpenStreetMap, December 2026', 'https://www.openstreetmap.org/copyright', 'power stations, ODbL 1.0'], ['US Energy Information Administration, Form EIA-860M, October 2026', 'https://www.eia.gov/electricity/data/eia860m/', 'power stations of the United States, public domain'], ['Global Power Plant Database, 2021', 'https://datasets.wri.org/datasets/global-power-plant-database', 'CC BY 4.0, and Wikidata, CC0, for power stations that OpenStreetMap lacks'], ['Our World in Data', 'https://ourworldindata.org/energy', 'electricity and emissions, CC BY 4.0'], ['Statistics Canada', 'https://www150.statcan.gc.ca/', 'Open Licence: figures by province']]],
  ['Trade', [['BACI by CEPII, 2024', 'https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37', 'from UN Comtrade, Etalab 2.0']]],
  ['Climate', [['World Bank, Climate Change Knowledge Portal', 'https://climateknowledgeportal.worldbank.org/', 'averages of countries, 1991 to 2020'], ['CHELSA', 'https://chelsa-climate.org/', 'climate maps and regions, 1981 to 2010, CC0']]],
  ['Population and income by region', [['Wikidata', 'https://www.wikidata.org/', 'censuses and official estimates, CC0'], ['Wikipedia', 'https://en.wikipedia.org/', 'censuses and official estimates where Wikidata has none, CC BY-SA 4.0'], ['WorldPop, 2025', 'https://hub.worldpop.org/', 'CC BY 4.0'], ['Kummu and others, 2024', 'https://doi.org/10.5281/zenodo.18429133', 'income, CC BY 4.0']]],
  ['Airports, heritage, holidays and visas', [['OurAirports', 'https://ourairports.com/', 'public domain'], [`UNESCO World Heritage List, ${HERITAGE_READ}`, 'https://data.unesco.org/explore/dataset/whc001/', 'sites and their descriptions, CC BY-SA 4.0'], ['Nager.Date', 'https://date.nager.at/', 'MIT'], ['Passport Index', 'https://www.passportindex.org/', 'visa rules']]],
];

export function About() {
  return (
    <>
      <h1>About the data</h1>
      <p className="lead">Every figure in this atlas comes from a public source that anyone can read without paying. The source and the year stand below each figure.</p>
      <Part title="What is measured and what is estimated" id="estimates">
        <p>Figures for a whole country come from the statistics of governments and international organisations. No such source covers the regions of all countries. Where a recent census or an official estimate for the people of each region is at hand, the atlas shows it with its year and its source: Wikidata, Wikipedia or, for India, Iran, Nigeria, Turkey and six smaller places, tables of the statistics office or the government. For the other countries, and for income, crops and livestock, it adds up world grids for each region: small squares that each hold an estimate. Every figure of this kind carries the label “estimate”. A region that is smaller than such a square has no figure, and neither have the parts of a few small places, such as Macau and Monaco, where the grids fail. Figures per km² leave out large lakes.</p>
        <p>We compared the estimates with official figures: people with all regions that have one, income with 173 regions in Brazil, the United States and the European Union, crops and cattle with the states of Brazil.</p>
        <dl className="facts wide">
          <div><dt>People</dt><dd>{ESTIMATES.pop.note}</dd></div>
          <div><dt>Income</dt><dd>{ESTIMATES.income.note}</dd></div>
          <div><dt>Crops</dt><dd>{ESTIMATES.crops.note}</dd></div>
          <div><dt>Livestock</dt><dd>{ESTIMATES.herds.note}</dd></div>
        </dl>
      </Part>
      <Part title="Which towns are shown, and how many people live there">
        <p>The atlas lists the capitals, the seats of the regions, every town for which GeoNames has 100,000 people or more, and the largest of the other towns of each country and region. About 360 more were added by hand, most of them in China, because GeoNames has no figure, an old one or another name for them. Districts of a larger city are left out where the sources make clear what they are. Hong Kong, Macau and Singapore keep theirs.</p>
        <p>Sources disagree about towns. Some count the city alone, others the whole municipality or the suburbs too, and some figures are old. Where the United Nations, Wikidata or the town’s article in Wikipedia have a census or an official estimate with its year, the atlas shows it, as long as it fits the people whom the WorldPop grid counts at that spot.</p>
        <p>For the other towns, the atlas compares GeoNames, OpenStreetMap and Wikidata with the grid. It keeps a figure that at least two sources support, or that fits the grid. These figures have no year. When no source fits, the atlas shows the people of the dense area as an estimate. That is so for about 250 cities of China, where the census counts the villages around a city too; their pages also give the people of the whole area. When a figure covers a large municipality or a whole urban area, the page of the town says so. A figure without a year that is much larger than that of the whole region is left out.</p>
      </Part>
      <Part title="Mines, wells and works">
        <p>The map shows the sites that the sources name. It is not complete: small quarries and new mines are missing, and a mine can have closed since the source was written. Each site names its source. Some stand at the named town, because the source gives no position; the label of the site says so.</p>
      </Part>
      <Part title="Borders and names">
        <p>The borders come from Overture Maps. The map hatches an area that more than one side claims, and says who holds it and who claims it. A few regions, such as Crimea and the north of Cyprus, are not governed by the country that they are listed under; their pages say so. None of this is a statement about who should own an area. National statistics follow the borders that their source uses.</p>
        <p>Regions and cities carry their usual English names. The page of a city also gives its name in the local script, and the page of a country its official name in its own languages. The lists of official divisions and of memberships in organisations, the key dates of Germany and Japan, and the form of government of 18 places, most of them territories, were written for this atlas in December 2026.</p>
      </Part>
      <Part title="What the atlas leaves out">
        <p>It does not name presidents, prime ministers or mayors in office, because no free source keeps them reliably up to date. Where no source gives a fact about a country, the page leaves it out. Credit ratings, company accounts and full lists of mines exist only in paid databases.</p>
        <p>Some values in the sources cannot be right, such as a tax revenue of 61,000% of GDP. The atlas leaves them out. Where a world average of the World Bank contains such values, the atlas calculates it again without them.</p>
      </Part>
      <Part title="Sources and licences">
        <dl className="facts wide">{SOURCES.map(([what, list]) => <div key={what}><dt>{what}</dt><dd><ul>{list.map(([name, href, note]) => <li key={name}><a {...external} className="text-link" href={href}>{name}</a>, {note}</li>)}</ul></dd></div>)}</dl>
        <p>The border files and the lists of power stations in this atlas are derived from OpenStreetMap. They are available under the <a {...external} className="text-link" href="https://opendatacommons.org/licenses/odbl/1-0/">Open Database License</a>.</p>
      </Part>
      <Part title="Privacy">
        <p>The atlas has no accounts or advertising. Your colour theme, the passport you choose for visas and the dated stamps in “<a className="text-link" href="/passport">My passport</a>” stay in your browser.</p>
        <p>We use <a {...external} className="text-link" href="https://umami.is/privacy">Umami</a> to count visits and see which pages people read. It uses your IP address to estimate your location. It also receives the referring page and details about your browser and device.</p>
        <p>We count country selections from the map and search, visits to the visa map, radio and pronunciation playback, and clicks on film, book and song links. We exclude search text and honour your browser’s Do Not Track setting.</p>
        <p>Maps and figures come from this site. On the Culture page, Metahub, Open Library and the Cover Art Archive supply cover images. Radio Browser supplies the station list when you ask for it. Your browser may use an online speech service to pronounce phrases.</p>
      </Part>
    </>
  );
}
