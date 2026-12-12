# What About Countries?

Explore 250 countries and territories on a 3D globe. Learn a greeting, read a local story, or find a film, book or song. Six guided journeys connect places through music, food, language and cinema.

## Run locally

Install [Bun](https://bun.sh/) and a current Node.js LTS release. From the project root, run

```sh
bun install --frozen-lockfile
bun run dev
```

Open the local address printed by Vite in a WebGL 2 browser. Drag the globe to rotate it, select a place, or press `/` to search. Press `R` for a surprise and `Esc` to close the panel.

## Checks and production build

```sh
bun run test
bun scripts/validate-data.ts
bun run build
bun run preview
```

Serve the generated `dist/` directory at the root of a static site. The atlas needs no application server, database or API keys.

## Cloudflare Workers Static Assets

After installing dependencies, run `bun run deploy --dry-run` to test the release locally. The command checks the data, runs the tests and rebuilds `dist/`. Keep personal files outside that directory.

To publish, sign in to the intended Cloudflare account with `npx wrangler@4.152.0 login` and run `bun run deploy`. Wrangler uploads only the static build and prints the public URL.

For automatic builds, connect the repository to Workers Builds. Use `main` as the production branch, `bun run build:cloudflare` as the build command and `npx wrangler@4.152.0 deploy` as the deploy command. Enable preview builds for other branches and keep the default preview command. Keep Cloudflare credentials out of the repository.

## Data and privacy

- Your passport and last used music service stay in the browser's local storage. Clearing site data removes both.
- The site requests fonts from Google Fonts. Optional pronunciation uses the browser's speech service. Some voices may use a network service. The phonetic guide remains available without audio.
- The atlas loads posters from Metahub, book covers from Open Library and album art from the Cover Art Archive. These services receive image requests from your browser. Original illustrations remain visible when artwork is missing.
- Watch, Read and Listen open matched titles or searches on external sites. Playback depends on the service and region. When you change a pick, update or remove its catalog IDs in `src/data/media.json`.
- The map uses [Natural Earth](https://www.naturalearthdata.com/) boundaries. The relief and lighting are illustrative. The bundled map is ready to use. Run `bun run fetch:topo` only to refresh it.
