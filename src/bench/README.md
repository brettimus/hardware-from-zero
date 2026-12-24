# Solder Bench: map of the code

Solder Bench is the 3D soldering game at `/bench`. This file is for a person or an agent who changes the code. The [README of the site](../../README.md) explains how to run, test and deploy it.

## Layers

| Folder | Contents | Imports from |
|---|---|---|
| `contract.ts` | Types and a few constants that all other modules share | Nothing |
| `sim/` | The physical simulation: heat, solder, flux, bridges, grading. Also nets, the meter and footprints | `contract.ts` |
| `data/parts.ts` | The parts catalogue | `contract.ts` |
| `projects/` | One file for each project, and `index.ts` with the ordered list `PROJECTS` | `contract.ts`, `sim/`, `data/` |
| `game/` | The session, the shop rules, the coach messages, the score and the save file | `contract.ts`, `sim/`, `data/` |
| `render/` | Three.js: the bench, the camera, boards, parts, joints, tools and effects | `contract.ts`, `render/api.ts`, geometry from `sim/` |
| `ui/` | DOM panels and controls, in plain TypeScript | `contract.ts`, `data/`, `game/`, and the DOM helpers in `src/widgets/lib.js` |
| `audio/sfx.ts` | Sounds made with Web Audio. There are no audio files | Nothing |
| `app/` | Connects the modules: start, input, drawing, debug hooks | All |
| `harness/` | One page for each module, for checks by eye | All |

Three rules keep the layers separate:

- `sim/`, `data/`, `projects/` and `game/` do not use `three`, `window` or `document`. The tests run them in Node.
- `render/` and `ui/` do not change the simulation. `ui/` sends an `Action`, and the session handles it.
- All text of the interface is in the DOM. The canvas has only the markings on parts and the print on boards.

## The contract

`contract.ts` defines the data that passes between modules. `render/api.ts` does the same for the render modules. The main types are:

- `ProjectDef`: one project, with its board, shop, tools, coach messages and the function `evaluate()`.
- `IWorld`: the state of one board while the player solders it. `sim/world.ts` implements it.
- `ISession`: one play-through. `dispatch(action)` changes it, `step(dt)` moves time forward, `view()` returns the data for one frame, and `on()` reports events. `game/session.ts` implements it.
- `SessionView`: all that `render/` and `ui/` need to draw one frame.

Units are millimetres, seconds, °C, ohms, farads, volts and amperes. Names that end in `Ma` are in milliamperes. Money is in fen (1/100 yuan). A board point is `{ x, z }`, seen from the top side, with the origin at the board centre. The same point has the same numbers on both sides of the board.

The same seed and the same actions always give the same result. Do not use `Math.random` or `Date.now` in `sim/` or `game/`. All tuned constants of the heat model are in `TUNE` in `sim/thermal.ts`. The limits for the grades are in `GRADE` in `sim/grade.ts`.

## Add a project

1. Create `projects/<id>.ts`. `projects/light.ts` is a short example.
2. Build the board with `boardBuilder()` from `sim/footprints.ts`. Call `slot()` for each part, then add traces, print and probe points. `build()` throws an error that lists all problems. After `build()`, `unrouted` must be empty.
3. Give each slot a `want` text for the player and an `answer`, the catalogue id of one correct part. Set `given` for a part that the kit supplies.
4. Write `evaluate(ctx)`. It decides what the board does at power-on. Each symptom needs three texts: what the player sees, where to look, and the cause. The helpers `seriesPath()` and `results()` are in `sim/circuit.ts`.
5. Write the coach messages. The names for `when` are in `COACH_CONDITIONS` in `game/coach.ts`.
6. Start the object with `id: '<id>', n: <number>`. `scripts/validate.mjs` finds the project ids with this pattern.
7. Add the project to `PROJECTS` in `projects/index.ts`. The level list, the home page, the page of interactives and the site search read this list.
8. Add tests. The minimum is: a board that `solderAll()` solders works, each answer fits its slot, the budget is large enough, and each failure rule gives its symptom. Update the test of the project list in `projects/projects-a.test.ts`.

## Add a part

For a part in a package that exists, add one entry to `data/parts.ts`. The comment above `PartType` in `contract.ts` gives the rule for ids. Set `polarized` and `pinNames` when the direction matters. Add the part to a stall in a project, or the player cannot buy it.

A new package needs more changes:

1. Add the name to `PackageId` in `contract.ts`.
2. Add the pads and the outline to `sim/footprints.ts`. For a package with short pins, also check `needsTrim()` in `sim/world.ts`.
3. Add the 3D model to `render/parts.ts` and `render/parts/`. For a surface-mount package, also check the terminal sizes in `render/joints.ts`.
4. Add the shop picture to `ui/partIcon.ts`.

## Tests

Unit tests are next to the code, in files that end in `.test.ts`. `npx vitest run src/bench/sim` runs one folder.

| Files | What they check |
|---|---|
| `sim/world.test.ts` | Each player action gives the correct physical result, for example a cold lead or a bridge |
| `sim/grade.test.ts`, `sim/geometry.test.ts` | Grades and their order, and where the tip and the wire touch |
| `sim/netlist.test.ts`, `sim/circuit.test.ts`, `sim/footprints.test.ts` | Pin numbers, nets, the meter and the board builder |
| `data/parts.test.ts`, `game/*.test.ts` | The catalogue, the shop, the session, the score and the save file |
| `projects/*.test.ts` | Board data, budgets, and the result of each fault in `evaluate()` |

`sim/bots.ts` has simulated players for tests: `goodJoint()`, `badJoint()` and `solderAll()`.

`window.__bench` is there when a test robot controls the browser, or with `?debug=1`. Its bots play a project in this order, in one script:

1. `bot.buyAnswers()` and `bot.placeAnswers()`. A part for a socket stays in the bag.
2. `dispatch({ type: 'phase', phase: 'solder' })` and `bot.solderAll()`.
3. `bot.plugAnswers()` pushes the parts into their soldered sockets.
4. `dispatch` the phases `inspect` and `test`, then `{ type: 'power', on: true }`, then `{ type: 'finish' }`. Each project ends with 3 stars.

`render/` has few unit tests, and `ui/` has none. Check them by eye: open `/bench-harness?h=<name>`, where the name is a file in `harness/`, or save an image with `scripts/bench-shot.mjs`. The comment at the top of most harness files lists its parameters.
