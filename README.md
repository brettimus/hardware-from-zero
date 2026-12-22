# Hardware From Zero

A local website that teaches hardware to people who write software. It assumes no knowledge of electronics, mechanical design or manufacturing.

It contains:

- Chapters on the Shenzhen scene, electronics, circuit boards, firmware, enclosures, coding agents for hardware, reverse engineering, and small-batch products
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
| `research/` | Research notes with source links |

`npm run check` checks the content for structure errors. `npm run check:links` tests all external links.

## How it was made

AI agents researched, wrote and reviewed this content on 22 December 2026. No human expert has reviewed it. Read the linked source before you rely on a price, a date, a rule or a safety limit.
