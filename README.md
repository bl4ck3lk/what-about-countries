# What About Countries?

Explore 250 countries and territories on a 3D globe. Learn a greeting, read a local story, or find a film, book or song. Six guided journeys connect places through music, food, language and cinema, and nine more follow a shared language.

Each place also shows the local time, the next public holiday, key figures, World Heritage sites and live radio. The globe shades the night side of the Earth. A daily challenge asks which place a greeting comes from. You can lay the outline of one country over another to compare sizes, and colour the globe by where your passport goes without a visa. Each place has its own link, such as `/#/JP`.

## Run locally

Install [Bun](https://bun.sh/) and a current Node.js LTS release. From the project root, run

```sh
bun install --frozen-lockfile
bun run dev
```

Open the local address printed by Vite in a WebGL 2 browser. Drag the globe to rotate it, select a place, or press `/` to search. Search also knows common other names, such as USA and Holland. Press `R` for a surprise and `Esc` to close the panel.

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

- Your stamps, your daily challenge streak, the passport you chose for the visa map and your last used music service stay in the browser's local storage. Clearing site data removes them all.
- The site serves its own fonts and flags. Optional pronunciation uses the browser's speech service. Some voices may use a network service. The phonetic guide remains available without audio.
- Local radio contacts the [Radio Browser](https://www.radio-browser.info/) directory only after you select Find stations. A station receives a request from your browser when you play it.
- The atlas loads posters from Metahub, book covers from Open Library and album art from the Cover Art Archive. These services receive image requests from your browser. Original illustrations remain visible when artwork is missing.
- Watch, Read and Listen open matched titles or searches on external sites. Playback depends on the service and region. When you change a pick, update or remove its catalog IDs in `src/data/media.json`.
- Time zones, figures, holidays, World Heritage sites and visa rules are baked into the build. The site does not call those services. Visa rules change often; the panel shows the date of the data and tells readers to check official advice.
- The map uses [Natural Earth](https://www.naturalearthdata.com/) boundaries. The relief and the ocean depth in `public/data/relief.webp` come from the Natural Earth shaded relief and ocean bottom images, which are in the public domain. Day and night follow the real position of the sun. The city lights are illustrative. The bundled map is ready to use. Run `bun run fetch:topo` only to refresh it.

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
