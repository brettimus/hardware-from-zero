# Hardware From Zero

A website that teaches hardware to people who write software. It assumes no knowledge of electronics, mechanical design or manufacturing.

It contains:

- Chapters on the Shenzhen scene, electronics, circuit boards, firmware, enclosures, coding agents for hardware, reverse engineering, and small-batch products
- Solder Bench, a 3D soldering game with seven projects
- A 12-week plan with checkboxes, from one LED to your own board in a printed case
- Interactives, such as a voltage divider, a bus timing diagram and a battery-life calculator
- A project gallery, a directory of people and events, a shopping list, and a glossary with flashcards

An open smart ring, the Aura Ring, is the case study in all sections.

## Run it

You need Node.js 22.12 or later.

```sh
npm install
npm run dev
```

The site opens at http://localhost:4747. Your progress stays in your browser.

## Where things are

| Path | Contents |
|---|---|
| `src/content/chapters/` | Chapter text, one Markdown file each |
| `src/data/curriculum.json` | Chapter order, summaries and the 12-week plan |
| `src/data/quiz/`, `src/data/glossary/` | Questions and terms for each chapter |
| `src/data/*.json` | Projects, people, events and kit |
| `src/widgets/` | Interactives, plain JavaScript |
| `src/bench/`, `src/pages/bench.astro` | Solder Bench, the soldering game |
| `public/_headers` | Response headers for the deployed site |
| `scripts/` | Content checks, build steps and the test of the deployed site |
| `research/` | Research notes with source links |

`npm run check` checks the content for structure errors. `npm run check:links` tests all external links. `npm run check:css` compares the styles of the game in the dev server with the styles in the build. It needs both servers: `npm run dev -- --port 4747`, and `npx astro preview --port 4848` after a build.

## Solder Bench

Solder Bench is a 3D soldering game at `/bench`. The player reads an order, buys the parts, places them, solders them, inspects each joint and tests the board. A simulation calculates the heat, the flux and the solder of each joint, and the result of the power test comes from the joints that the player made. There are seven projects, from a pin header to a flat development version of a smart-ring board.

The heat and solder constants are tuned for the game. They are not measured data. The game needs a browser with WebGL 2. It saves progress in `localStorage` under the key `hardware-notes-bench`.

[src/bench/README.md](src/bench/README.md) describes the code.

### Run and test it

| Command | What it does |
|---|---|
| `npm run dev` | Serves the site. The game is at http://localhost:4747/bench |
| `npm test` | Runs the unit tests of the simulation, the game rules, the parts and the projects |
| `npm run typecheck` | Checks the types |
| `npm run check` | Checks the chapters, including the links to game projects |
| `node scripts/bench-shot.mjs <url> <out.png>` | Saves a screenshot of the game or of one module in headless Chromium |

The browser scripts need Chromium for Playwright. Install it once with `npx playwright install chromium`.

In development, `/bench-harness?h=<name>` shows one module of the game alone. The build removes this page.

### URL parameters and debug hooks

| Name | Use |
|---|---|
| `/bench?level=<id>` | Opens one project: `practice`, `light`, `blinker`, `switch`, `repair`, `sensor` or `ring` |
| `/bench?debug=1` | Adds `window.__bench` to the page, for tests |
| `window.__bench.ready` | Is `true` when the game can take input |
| `window.__bench.open(id)` | Opens a project |

The code in `src/bench/app/` defines the hooks.

## Deploy

The site is a set of static files on Cloudflare Workers. `wrangler.jsonc` sets the Worker name and the domain, https://hardware.boots.lol. Wrangler needs `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in the environment, or a login with `npx wrangler login`. Do not commit these values.

```sh
npm run check && npm run typecheck && npm test
npm run deploy
npm run deploy:smoke
```

- `npm run build` runs Astro, removes the harness page from `dist/`, and prints the sizes of the largest JavaScript and CSS files.
- `npm run deploy` builds the site and uploads `dist/`.
- `npm run deploy:smoke` opens the deployed site in headless Chromium and prints a PASS or FAIL line for each check. To test another address, add it: `npm run deploy:smoke -- http://localhost:8787`. `npx wrangler dev` serves `dist/` at that address with the same headers as the deployed site.
- To go back to an earlier version, run `npx wrangler rollback`.

## How it was made

AI agents researched, wrote and reviewed this content on 22 December 2026. AI agents also wrote Solder Bench, on 23 December 2026. No human expert has reviewed it. Read the linked source before you rely on a price, a date, a rule or a safety limit.
