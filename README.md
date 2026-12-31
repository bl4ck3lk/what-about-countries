# What About Countries?

A world atlas in the browser. It covers 250 countries and territories, with the source and the year of each figure.

Select a country to see its regions and cities on the map and its figures beside it. Ten subjects change both at once: overview, land and climate, people, economy, finance, farming, mining and energy, transport, regions and cities, and culture. For example, “Farming” shows what each region grows, and “Mining and energy” shows mines, wells and power stations. Each region and each city has a page of its own. “Compare countries” colours the world by any of 120 statistics, for any year on record.

Each page has its own link:

| Link | Page |
| --- | --- |
| `#/BR` | Brazil |
| `#/BR/farming` | farming in Brazil |
| `#/BR/farming/region/PA` | the state of Pará, on the farming map |
| `#/BR/city/recife` | the city of Recife |
| `#/world/gdppc` | GDP per person in all countries |
| `#/about` | sources, licences and methods |

## Run locally

Install [Bun](https://bun.sh/) and a current Node.js LTS release. From the project root, run

```sh
bun install --frozen-lockfile
bun run dev
```

Open the local address printed by Vite in a browser with WebGL 2. Drag the globe, select a country, then a region or a city. Press `/` to search for a country, region, city or statistic; other names such as Holland and München work too. Press `Esc` to go up one level. Without WebGL 2 the map is missing, and all figures and tables still work.

## Checks and production build

```sh
bun run test
bun scripts/validate-data.ts
bun run build
bun run preview
```

The `checks` workflow runs the first three commands on each pull request and on `main`.

Serve the generated `dist/` directory at the root of a static site. The atlas needs no application server, database or API keys.

## Deployment

The repository is connected to Cloudflare Pages. Each merge to `main` publishes the site at <https://what-about-countries.pages.dev>. The preview image address in `index.html` uses that address; change it there if the site moves.

The commands below publish the same build by hand as Cloudflare Workers static assets.

After installing dependencies, run `bun run deploy --dry-run` to test the release locally. The command checks the data, runs the tests and rebuilds `dist/`. Keep personal files outside that directory.

To publish, sign in to the intended Cloudflare account with `npx wrangler@4.152.0 login` and run `bun run deploy`. Wrangler uploads only the static build and prints the public URL.

To use Workers Builds in place of Pages, connect the repository to it. Use `main` as the production branch, `bun run build:cloudflare` as the build command and `npx wrangler@4.152.0 deploy` as the deploy command. Enable preview builds for other branches and keep the default preview command. Keep Cloudflare credentials out of the repository.

## Data and privacy

- The passport that you choose for the visa map stays in the browser's local storage. Clearing site data removes it.
- The site serves its own fonts and flags. Optional pronunciation uses the browser's speech service. Some voices may use a network service. The phonetic guide remains available without audio.
- Local radio contacts the [Radio Browser](https://www.radio-browser.info/) directory only after you select Find stations. A station receives a request from your browser when you play it.
- The page “Culture” loads posters from Metahub, book covers from Open Library and album art from the Cover Art Archive. These services receive image requests from your browser. A symbol stands in when a picture is missing.
- Links to films, books and songs open matched titles or searches on external sites. Playback depends on the service and region. When you change a pick, update or remove its catalog IDs in `src/data/media.json`.
- Time zones, figures, holidays, texts and visa rules are baked into the build. The site does not call those services. Visa rules change often; the panel shows the date of the data and tells readers to check official advice.
- The site serves all map data itself. The map contacts no other service, so no other service learns which country a reader opens.
- The world view uses [Natural Earth](https://www.naturalearthdata.com/) boundaries. Run `bun run fetch:topo` only to refresh them.

## Refresh the data

| File | Source | Command |
| --- | --- | --- |
| `src/data/places.json` | The region files and `aliases.json` | `bun run build:places` |
| `src/data/almanac.json` | IANA time zones, World Bank Open Data (CC BY 4.0), Wikidata (CC0) | `bun run fetch:almanac` |
| `src/data/holidays.json` | Nager.Date, this year and the next | `bun run fetch:almanac` |
| `src/data/visas.json` | Passport Index dataset | `bun run fetch:almanac` |

The atlas data in `public/data/atlas/`, `src/data/indicators.json` and `src/data/goods.json` comes from the scripts in `scripts/atlas/`. [Their README](scripts/atlas/README.md) lists every source with its licence, says which figures are estimates and how to rebuild the files. Parts of the data fall under the Open Database License and CC BY-SA 4.0.

Run `bun run build:places` after you edit a region file or an alias. The tests fail when the index is stale. Run `bun run fetch:almanac` at least once a year, because the holiday calendar ends with next year. Review the diff before you commit it.

The share preview uses `public/og.png`. Some services need a full address for the image. After you choose a domain, write the full address in the `og:image` tag in `index.html`.
