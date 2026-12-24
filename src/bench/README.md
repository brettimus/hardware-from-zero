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

Some fields of `SessionView` drive the interface directly:

| Field | Meaning |
|---|---|
| `prompt` | One line that says what the player does next |
| `mainAction` | The action that the prompt asks for, for example `wipe`, `rest`, `turn:D1` or `finish`. `ui/next.ts` makes the button of this action blue, and no other button. When the field is absent, the player must wait, and no button is blue in the solder and inspect steps |
| `focusPart` | The part that the place step is about: the part last placed or turned, or the first part of `repair`. "Check direction" shows it |
| `card` | The joint whose result card shows and offers "Try again" |
| `progress` | Joints with solder, joints in total, and the next joint |
| `seen` | Joints whose result card the player saw. The inspection does not ask about them again. In a project with no free retry, the prompt asks for the repair of these joints before the test |
| `untrimmed` | Joints with a long lead. A long lead does not change the grade, but it costs star 2 |
| `plug` | The IC that can go into its socket now, or null |
| `repair` | The parts or the pads (for example `J1.4`) and the text of the first symptom after a failed test. A change of the board clears it |
| `removing` | The part that the player takes off in a project with `rules.desolderFirst`, and the joints that still hold it. When no joint holds it, the action `turn` also works in the solder step. The result card stays hidden for these joints |
| `inputs` | Positions of the controls of the board, for example the switch S1 in project 4 |
| `power.last` | The latest result. It stays after power-off |
| `power.battery` | True after the action `battery` |
| `canReopen` | True in the phase `done` when a star is missing. The player can go back to an earlier step |

`Stage.setAngles({ yaw, pitch })` in `render/api.ts` sets the direction of the close view, and `setAngles(null)` gives the default direction back. `app/framing.ts` uses it to show the direction of an LED from above and to look into a side connector.

Units are millimetres, seconds, °C, ohms, farads, volts and amperes. Names that end in `Ma` are in milliamperes. Money is in fen (1/100 yuan). A board point is `{ x, z }`, seen from the top side, with the origin at the board centre. The same point has the same numbers on both sides of the board.

The same seed and the same actions always give the same result. Do not use `Math.random` or `Date.now` in `sim/` or `game/`. All tuned constants of the heat model are in `TUNE` in `sim/thermal.ts`. The limits for the grades are in `GRADE` in `sim/grade.ts`.

## Add a project

1. Create `projects/<id>.ts`. `projects/light.ts` is a short example.
2. Build the board with `boardBuilder()` from `sim/footprints.ts`. Call `slot()` for each part, then add traces, print and probe points. `build()` throws an error that lists all problems. After `build()`, `unrouted` must be empty.
3. Give each slot a `want` text for the player and an `answer`, the catalogue id of one correct part. Set `given` for a part that the kit supplies.
4. Write `evaluate(ctx)`. It decides what the board does at power-on. Each symptom needs three texts: what the player sees, where to look, and the cause. The helpers `seriesPath()` and `results()` are in `sim/circuit.ts`.
5. Write the coach messages. The names for `when` are in `COACH_CONDITIONS` in `game/coach.ts`. The app hides coach messages while the iron is on a joint, so a message for `first-contact` or `both-hot` often does not show.
   Optional fields: `inputs` for controls of the board that `evaluate()` reads, `battery` for a last step after a good test, `startTip` for a tip that starts dirty, and `rules.desolderFirst` when solder must come off before a part turns.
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

`window.__bench` is there when a test robot controls the browser, or with `?debug=1`. A link to a locked project shows the level list. With `debug=1` in the address, or with the setting "Unlock all projects", the link opens the project. `test=1` stops the clock: time moves only with `__bench.step(seconds)`.

The game asks before a link or a reload discards a board with work on it (`app/main.ts`). Playwright accepts the question of the browser when a test has no `dialog` listener.

The bots play a project in this order, in one script:

1. `bot.buyAnswers()` and `bot.placeAnswers()`. A part for a socket stays in the bag. In project 5, `placeAnswers()` also takes the solder off the parts that must turn.
2. `dispatch({ type: 'phase', phase: 'solder' })` and `bot.solderAll()`. The bot cleans the tip first. For single joints in project 1, send `{ type: 'wipe' }`, `step(0.7)`, `{ type: 'tin' }` and `step(0.7)` first, because the tip starts dark.
3. `bot.plugAnswers()` pushes the parts into their soldered sockets.
4. `dispatch` the phases `inspect` and `test`.
5. `dispatch` each action in `bot.inputs()`. It slides S1 to on in project 4, and the list is empty in the other projects.
6. `dispatch({ type: 'power', on: true })`.
7. Only for the battery in project 7: `dispatch({ type: 'power', on: false })` and `dispatch({ type: 'battery' })`. The stars do not need it.
8. `dispatch({ type: 'finish' })`. Each project ends with 3 stars.

`__bench.state()` also has `progress`, `plug`, `removing`, `repair`, `untrimmed`, `seen` and `inputs` from `SessionView`.

The end-to-end tests are in `e2e/`. `e2e/decisions.spec.ts` checks the decisions of the third playtest, `e2e/decisions4.spec.ts` checks those of the fourth, with the rules for the keyboard focus, and `e2e/decisions5.spec.ts` checks the findings of the fifth. A prompt change needs a new text in these tests.

In the build, the CSS of the game loads before `src/styles/global.css`. In the dev server it loads after it. A game rule with the same specificity as a site rule then gives a different result. Use the root class in the selector, and run `npm run check:css` after a CSS change. It compares the two servers in both themes.

`scripts/postbuild.mjs` removes the harness page from `dist/`, and then each file in `dist/_astro` that no page, script or style names.

`render/` has few unit tests. In `ui/`, only `next.ts` has tests. Check the rest by eye: open `/bench-harness?h=<name>`, where the name is a file in `harness/`, or save an image with `scripts/bench-shot.mjs`. The comment at the top of most harness files lists its parameters.
