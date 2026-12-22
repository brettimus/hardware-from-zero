## Why a correct model can still not fit

You measure a circuit board. It is 25.0 mm wide. You model a pocket that is 25.0 mm wide, print it, and the board does not go in.

The model has no error. The printer made the pocket a little smaller than you asked, and the board is a little larger than its nominal size. Both are normal. Every physical part differs from its drawing, and a design must allow for that difference.

CAD (computer-aided design) will feel familiar in many ways. A model can be code, with variables, diffs and assertions. The difference between the model and the part has no good software equivalent. This chapter starts with the familiar part and then spends most of its effort on the unfamiliar one.

## Five questions before you draw

An enclosure is the case around your electronics. Answer these questions on paper first:

1. Where does the board sit, and what holds it?
2. What must pass through the wall: a USB plug, a button, light, sound, a sensor, a radio signal?
3. How does the case open and close?
4. How will the parts be made?
5. What happens with heat, water, drops and the human hand?

Question 4 changes the other answers. A desktop printer can make a hook inside a closed box. A mould for plastic parts must open and release the part, so the same hook can make the mould expensive. Changing a design so that a process can make it reliably and cheaply is called design for manufacturing (DFM). Choose the process for version 1 now. Write down what must change for version 100.

## How a CAD model works

**Parametric CAD** builds a model from dimensions and ordered operations. Think of a function with named arguments: `tray(board_width, wall, clearance)`. Change an argument, run the function again, and the shape rebuilds.

Most parts use four operations. You draw a flat **sketch**. You add **constraints**, which are rules such as "these lines are parallel" or "this edge is 25.5 mm". You **extrude** the sketch, which means that you pull it into a solid. Then you round an edge with a **fillet** or cut it at an angle with a **chamfer**.

Two more words appear in every enclosure. A **boss** is a raised cylinder that receives a screw. A **rib** is a thin wall that adds stiffness without a thicker case. The [enclosures chapter](/learn/enclosures) uses both.

### Exact shapes and triangles

A computer can store the result in two ways:

- **B-rep** (boundary representation) stores exact surfaces and edges. A hole is a true cylinder with a radius. The usual exchange file is **STEP**.
- A **mesh** stores triangles. A hole becomes a ring of flat faces. The usual file is **STL**.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="Source code with parameters builds an exact B-rep solid. The solid exports to a STEP file, which you keep and send to a factory, and to an STL mesh, which goes to the slicer and printer.">
<g stroke="currentColor" stroke-width="2">
<rect x="20" y="105" width="170" height="80" rx="4" fill="var(--paper)"/>
<rect x="250" y="105" width="170" height="80" rx="4" fill="var(--pink)"/>
<rect x="500" y="30" width="200" height="90" rx="4" fill="var(--yellow)"/>
<rect x="500" y="180" width="200" height="90" rx="4" fill="var(--paper)"/>
</g>
<g fill="none" stroke="var(--mat)" stroke-width="3">
<path d="M190 145 H238"/>
<path d="M420 130 L488 84"/>
<path d="M420 160 L488 212"/>
</g>
<g fill="var(--mat)">
<path d="M236 137 L250 145 L236 153 Z"/>
<path d="M482 78 L500 76 L491 92 Z"/>
<path d="M491 204 L500 221 L482 218 Z"/>
</g>
<g font-size="16" text-anchor="middle" fill="currentColor">
<text x="105" y="140" font-weight="700">Source</text>
<text x="105" y="164">named values</text>
<text x="335" y="140" font-weight="700">B-rep solid</text>
<text x="335" y="164">exact surfaces</text>
<text x="600" y="212" font-weight="700">STL: triangles</text>
<text x="600" y="236">for your printer</text>
<text x="600" y="258">hard to edit</text>
</g>
<g font-size="16" text-anchor="middle" fill="#1a1b3a">
<text x="600" y="62" font-weight="700">STEP: exact shape</text>
<text x="600" y="86">for factories</text>
<text x="600" y="108">keep it in the repo</text>
</g>
</svg>
<figcaption>Export both files from the same source. You cannot get the exact surfaces back from the triangles without manual work.</figcaption>
</figure>

An STL file is like a compiled binary. It is good enough to run, which here means to print. It has lost the structure that you need for a clean edit. STEP keeps the exact shape, but not your variable names or your history. So keep both the source and the STEP file in your repository. Factories that cut metal or make moulds ask for STEP.

## Choose a tool with its licence in view

Tool choice is partly a legal decision. A free licence can forbid sales or make your design public. Prices and versions here are from December 2026.

| Tool | What it is | Main catch |
|---|---|---|
| Fusion, Personal | Desktop app with a graphical interface | [Non-commercial projects only](https://www.autodesk.com/products/fusion-360/blog/fusion-for-personal-use-vs-autodesk-fusion/), with [10 editable documents at a time](https://www.autodesk.com/products/fusion-360/blog/the-10-document-limit-for-personal-use-explained-in-7-steps/) |
| Onshape Free | CAD in the browser | [Public documents, non-commercial use](https://www.onshape.com/en/pricing). The Standard plan costs USD 1,500 per user per year. |
| FreeCAD | Open-source desktop app, [version 1.1.1](https://blog.freecad.org/2026/04/15/freecad-1-1-1-released/) | No licence limit on sales. Many users find it harder to learn (not verified). |
| build123d | [Python library](https://pypi.org/project/build123d/) for B-rep solids, version 0.15.0 | No drag-and-drop editing. Needs Python 3.12 or later. |
| OpenSCAD | Small language for solid shapes | [Exports STL and not STEP](https://druckworks.eu/guides/openscad-or-build123d-with-ai). The last stable release is from 2021, with [2026.11 release candidates](https://github.com/openscad/openscad/releases) available. |
| Plasticity | Direct modelling for sculpted shapes | [USD 175 or USD 299](https://www.plasticity.xyz/), paid once |

One [secondary summary](https://stacksheriff.com/3d-printing/fusion-360-free-personal-license/) also reports a revenue limit and board-size limits for Fusion Personal. These are not verified against Autodesk's current terms. If you might sell the design, read the terms yourself, or start with FreeCAD or build123d.

A suggested path, which is a judgment and not a measured result:

1. Spend a few evenings in one graphical tool. Learn sketch, constraint, extrude and fillet. You need this to read and check any model, including one that an agent wrote.
2. Then write parts in build123d with a coding agent.
3. Export STEP every time.

<div class="note">

**Check the package before you install it.** For version 0.15.0, the PyPI publishing source of build123d changed from the `gumyr/build123d` repository to `build123d/build123d`. A project can have good reasons to move. Look at the project page and confirm the move before you install or pin that version.

</div>

## Let an agent write the model, then measure it

Code CAD suits coding agents. The model is readable text, and a program can measure the result. The [build123d-mcp](https://github.com/pzfreo/build123d-mcp) server lets an agent run code, render views, measure geometry and export files. Its author [reports a benchmark score](https://experimentsin3d.substack.com/p/i-asked-claude-what-would-help-it) of 0.6391 with the server and 0.6268 without it. The author says that this is not a controlled comparison, so do not read it as proof of a benefit.

The larger risk is a wrong input. Dominic Böttger asked Claude Code to [design a sensor case](https://dominic-boettger.com/blog/3d-printed-case-with-claude-code-openscad/). The first model was clean and well commented. It was also made for a sensor of 48.5 × 12.5 mm. The real part measures 55.2 × 21.3 mm. The agent had invented the numbers. After that Böttger used real dimensions, checked renders and sent photos of failed prints to the agent. The final case took seven revisions and three prints.

The second risk is a false "done". In a [study with 13 CAD tasks](https://arxiv.org/html/2611.10063), 14.1% of single attempts produced a valid solid that was wrong, together with a claim that the task was complete. When the agent had to measure the part before it could claim success, this fell to 3.2%. The study is small, but the rule costs you little.

Use five rules for CAD that an agent writes:

1. Put each dimension in a named variable. Add its source: a datasheet page or a calliper reading.
2. Ask for assertions on facts: wall thickness, hole positions, and no overlap between the board solid and the case solid.
3. Look at cross-sections. An outside render hides a board that passes through a wall.
4. Print a small test piece of each risky feature before you print the whole case.
5. Test fit by hand. An agent does not know your printer's error.

Assertions check the model against your numbers. They cannot tell you that a number is wrong.

## Choose a process and a material

A 3D printer builds a part in layers. The processes differ in how they form each layer.

| Process | How it forms a layer | Use it for | Watch for |
|---|---|---|---|
| FDM (fused deposition modelling) | A nozzle lays down melted plastic filament | Cheap, fast first versions | Visible layers, weaker between layers |
| SLA (stereolithography) | Light hardens liquid resin | Fine detail, smooth surfaces | Washing, curing, resin handling |
| SLS and MJF (powder-bed fusion) | Heat fuses nylon powder | Tough parts and snap fits, no supports | Usually ordered from a service |
| Metal printing | A laser or a binder joins metal powder | Special cases | Cost and larger tolerances |

Start with FDM, on your own printer, at a makerspace or from a service. A [third-party price tracker](https://bambuhub.net/bambu-price-tracking) listed the Bambu Lab A1 mini at USD 199, the A1 at USD 259 and the P1S at USD 349 on 22 December 2026. The P1S is enclosed. An enclosure keeps the air around the part warm, which helps with plastics that warp as they cool, such as ASA and ABS. The [kit page](/kit) shows when a printer is worth the money.

<div class="note danger">

**Do not start with a resin printer.** Liquid resin can irritate skin and cause an allergy. You need gloves, eye protection, ventilation, and a wash and cure step. If you need resin detail, order the part from a service.

</div>

For FDM, the material choice often depends on heat. Data sheets give a **heat deflection temperature (HDT)**. This is the temperature at which a loaded test bar bends by a set amount.

| Material | Use | Published HDT |
|---|---|---|
| PLA | Fit checks and indoor parts | About [57 °C at 0.45 MPa](https://cdn.shopify.com/s/files/1/0380/5149/files/Bambu_PLA_Basic_Technical_Data_Sheet.pdf) |
| PETG | General parts, tougher than PLA | About [69 °C](https://cdn1.bambulab.com/filament/a5e185aed14e6/filament-guide-en-4.pdf), for one PETG HF grade, test load not confirmed |
| ASA | Outdoor parts | 100 °C at 0.45 MPa, heat-treated samples (Bambu data sheet, link no longer available) |
| TPU | Flexible bumpers and seals | Not listed for the grade checked |

HDT is a test value, not a safe working temperature. A part can bend slowly below it, so keep a margin. A PLA case in a hot car can deform. A practical default is PLA for fit checks and PETG for the version that you use.

## Tolerance: the idea without a software equivalent

**Tolerance** is how far a made dimension may differ from the drawn one. **Clearance** is a gap that you design on purpose so that two parts fit or move. Tolerance is a property of the process. Clearance is your decision.

If you model 21.0 mm and the tolerance is ±0.3 mm, the part can measure from 20.7 to 21.3 mm. A software test checks the 21.0. It cannot tell you which size comes out of the printer.

The print service JLC3DP publishes [values for its own processes](https://jlc3dp.com/help/article/3D-Printing-Design-Guideline):

| Process | Tolerance, parts under 100 mm | Minimum clearance for assembly | Minimum wall, part about 50 mm |
|---|---|---|---|
| FDM | ±0.3 mm | 0.5 mm | 1.6 mm |
| SLA resin | ±0.2 mm | 0.2 mm | 1.0 mm |
| SLS and MJF nylon | ±0.3 mm | 0.2 to 0.4 mm | 1.5 mm |

The guideline does not say if the assembly clearance is per side or in total. Ask before you depend on it.

Larger parts need more. Above 100 mm, the FDM tolerance is 0.4% of the length, so a 150 mm part can be 0.6 mm too long or too short.

### Calculate the worst case

Take a board that is 25.0 mm wide, with an assumed tolerance of ±0.1 mm. Design a clearance of 0.25 mm on each side. The pocket is 25.0 + 2 × 0.25 = 25.5 mm. The FDM tolerance is ±0.3 mm.

- **Tightest case:** the smallest pocket and the largest board. 25.2 − 25.1 = 0.1 mm of total gap.
- **Loosest case:** the largest pocket and the smallest board. 25.8 − 24.9 = 0.9 mm of total gap.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="Number line in millimetres. The board can be 24.9 to 25.1 wide. The pocket can be 25.2 to 25.8 wide. The smallest gap is 0.1 and the largest gap is 0.9.">
<g stroke="currentColor" stroke-width="2">
<rect x="195" y="60" width="90" height="36" fill="var(--pink)"/>
<rect x="330" y="120" width="270" height="36" fill="var(--yellow)"/>
</g>
<g stroke="currentColor" stroke-width="2" fill="none">
<path d="M150 250 H690"/>
<path d="M150 244 V256 M240 244 V256 M330 244 V256 M420 244 V256 M510 244 V256 M600 244 V256 M690 244 V256"/>
</g>
<g stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 4" fill="none">
<path d="M195 96 V215 M285 96 V180 M330 156 V180 M600 156 V215"/>
</g>
<g stroke="var(--mat)" stroke-width="4" fill="none">
<path d="M285 180 H330"/>
<path d="M195 215 H600"/>
</g>
<g fill="currentColor" font-size="16">
<text x="20" y="84">Board width</text>
<text x="20" y="144">Pocket width</text>
<text x="300" y="84">24.9 to 25.1 mm</text>
<text x="342" y="185">smallest gap: 0.1 mm</text>
<text x="400" y="207" text-anchor="middle">largest gap: 0.9 mm</text>
</g>
<text x="465" y="144" font-size="16" text-anchor="middle" fill="#1a1b3a">25.2 to 25.8 mm</text>
<g fill="currentColor" font-size="15" text-anchor="middle">
<text x="150" y="278">24.8</text>
<text x="240" y="278">25.0</text>
<text x="330" y="278">25.2</text>
<text x="420" y="278">25.4</text>
<text x="510" y="278">25.6</text>
<text x="600" y="278">25.8</text>
<text x="690" y="278">26.0</text>
</g>
</svg>
<figcaption>Each bar shows the sizes that you can receive. The board always goes in if the bars do not overlap.</figcaption>
</figure>

As formulas, with clearance *c* per side, pocket tolerance *th* and part tolerance *tp*:

- Smallest total gap = 2*c* − *th* − *tp*
- Largest total gap = 2*c* + *th* + *tp*

The difference between them is 2 × (*th* + *tp*). Here it is 0.8 mm, and *c* is not in that formula. More clearance moves the range. It does not make the range narrower. If you need a snug fit from a process with a wide range, change the design. A flexible rib can press on the board, or a screw can hold it.

Try the default values first. Then set the clearance to 0.10 mm and look at the smallest gap. Next, return to 0.25 mm and search for a clearance that avoids both interference and rattle with the FDM service. Switch to the tuned desktop setting and search again.

<hw-widget name="fit-clearance"></hw-widget>

With the FDM service values, no setting passes. You need at least 0.20 mm per side to avoid interference and at most 0.10 mm to stay inside the 0.60 mm rattle limit. With ±0.10 mm, any clearance between 0.10 and 0.20 mm passes.

### Find the number for your printer

Published values describe one supplier's process. A tuned desktop printer can often use total gaps of about 0.2 to 0.3 mm, but this is not verified. Measure your own.

A **test coupon** is a small print that answers one question. Here, print one loose 10.0 mm square plug and a plate with five square holes: 10.1, 10.2, 10.3, 10.4 and 10.5 mm. Holes tend to come out undersize, so the plug will probably not enter the smallest ones. Your total gap is the modelled width of the smallest hole that accepts the plug by hand, minus the measured width of the plug. Measure the plug, because it has a printing error too. Divide the gap by two for the clearance per side.

Write the result next to the printer, material, layer height and date. It is one sample, not a guarantee. Repeat it when you change one of these.

<div class="note">

**Common mistakes.** The first is a guessed dimension. The second is zero clearance, which makes the fit depend on luck. The third is a design that you judge only from the outside render. All three look correct on screen.

</div>

## Turn the part before you print it

Orientation is part of the design. The points below are general practice. Test them on your own printer.

**Strength.** An FDM part breaks most easily between layers. When an arm bends, one face stretches along its length. If the arm stands upright, that stretch pulls the layers apart. If it lies flat, the stretch runs along the layers.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="Two printed arms. The arm that lies flat has layers along its length, and bending stretches the layers lengthwise. The upright arm has layers across its length, and bending pulls the layers apart.">
<g stroke="currentColor" stroke-width="2">
<rect x="50" y="150" width="240" height="50" fill="var(--yellow)"/>
<rect x="500" y="60" width="50" height="170" fill="var(--pink)"/>
</g>
<g stroke="currentColor" stroke-width="1.5" fill="none">
<path d="M50 160 H290 M50 170 H290 M50 180 H290 M50 190 H290"/>
<path d="M500 77 H550 M500 94 H550 M500 111 H550 M500 128 H550 M500 145 H550 M500 162 H550 M500 179 H550 M500 196 H550"/>
</g>
<path d="M494 213 H556" stroke="var(--mat)" stroke-width="5"/>
<g stroke="currentColor" stroke-width="3">
<path d="M30 200 H310 M420 230 H640"/>
</g>
<g stroke="var(--mat)" stroke-width="3" fill="none">
<path d="M270 90 V134"/>
<path d="M430 75 H484"/>
</g>
<g fill="var(--mat)">
<path d="M262 132 L270 147 L278 132 Z"/>
<path d="M482 67 L497 75 L482 83 Z"/>
</g>
<g fill="currentColor" font-size="16">
<text x="170" y="40" text-anchor="middle" font-weight="700">Lying flat: stronger</text>
<text x="525" y="40" text-anchor="middle" font-weight="700">Upright: weaker</text>
<text x="256" y="112" text-anchor="end">bending force</text>
<text x="420" y="80" text-anchor="end">force</text>
<text x="170" y="228" text-anchor="middle">print bed</text>
<text x="568" y="208">splits here</text>
<text x="170" y="270" text-anchor="middle">layers run along the arm</text>
<text x="525" y="270" text-anchor="middle">layers run across the arm</text>
</g>
</svg>
<figcaption>The same arm in two print orientations. The horizontal lines are the layers.</figcaption>
</figure>

**Overhangs.** Each layer needs something below it. Walls that lean more than about 45 degrees from vertical usually need supports. These are extra structures that you remove later, and they leave a rough surface.

**Holes.** A hole with a vertical axis is drawn as a circle in each layer. A hole with a horizontal axis is built from steps, and its top can sag. Vertical holes come out rounder.

**First layer.** The first layer is pressed onto the bed and can spread outward. A small chamfer on the bottom edge makes space for this. Add one to your coupon plug too, or the flare can block the plug and give you a false result.

<div class="note ring">

**In the smart ring.** The open [Onion Ring](https://github.com/oniondas/Onion-Ring) design specifies a titanium shell, and its cost list includes a resin print for the prototype. The two parts do different jobs. A resin print can check size, comfort and assembly at low cost. It cannot test the radio, because the titanium shell is also the antenna. It is also not automatically safe on skin. Wear a printed ring only if the resin maker approves that use. The [enclosures chapter](/learn/enclosures) covers machined metal, and the [ring case study](/learn/ring-case-study) shows the whole product.

</div>

## Print a tray for your own board

This tray has a pocket for the board, a lower recess for solder joints and an open slot for USB. The code ran without errors on build123d 0.10.0.

```python
from build123d import Align, Box, Pos, export_step, export_stl

# Example values in mm. Replace them with your measurements.
BOARD_W = 25.4    # callipers, widest of 3 readings
BOARD_L = 52.0    # callipers, widest of 3 readings
BOARD_T = 1.6     # callipers, bare edge of the board
TAIL_H = 2.0      # callipers, longest joint below the board
USB_W = 11.5      # callipers, plastic body of the cable plug
USB_GAP = 0.5     # choice, space on each side
CLEARANCE = 0.25  # per side, from your coupon
LEDGE = 1.0       # choice, less than edge to nearest joint
WALL = 2.0        # choice, above the 1.6 mm guideline
FLOOR = 1.6       # choice

pocket_w = BOARD_W + 2 * CLEARANCE
pocket_l = BOARD_L + 2 * CLEARANCE
outer_w = pocket_w + 2 * WALL
outer_l = pocket_l + 2 * WALL
board_z = FLOOR + TAIL_H

def block(w, l, h, z=0, y=0):
    """A box centred in x and y, with its underside at z."""
    corner = (Align.CENTER, Align.CENTER, Align.MIN)
    return Pos(0, y, z) * Box(w, l, h, align=corner)

tray = block(outer_w, outer_l, board_z + BOARD_T)
tray -= block(pocket_w, pocket_l, BOARD_T + 1, z=board_z)
tray -= block(pocket_w - 2 * LEDGE, pocket_l - 2 * LEDGE,
              TAIL_H + 1, z=FLOOR)
tray -= block(USB_W + 2 * USB_GAP, 3 * WALL, BOARD_T + 1,
              z=board_z, y=outer_l / 2)

board = block(BOARD_W, BOARD_L, BOARD_T, z=board_z)
overlap = tray & board
assert WALL >= 1.6, "wall is below the FDM guideline"
assert not overlap or overlap.volume < 0.001, "board hits tray"

export_step(tray, "tray.step")
export_stl(tray, "tray.stl")
```

The `&` operator returns the volume that two solids share. If you set `CLEARANCE` to −0.2, the last assertion fails, as it should.

<div class="note try">

**Measure, model and print a tray.** You need callipers, a development board and access to an FDM printer.

1. Unplug the board. Measure its width, length and thickness three times each. *Expected:* the readings differ by a few hundredths of a millimetre. Use the largest.
2. Measure the longest solder joint or pin below the board, the plastic body of your USB cable plug, and the distance from the board edge to the nearest joint. *Expected:* every measured variable in the code now has your number.
3. Ask your agent for the coupon: a 10.0 mm plug with a bottom chamfer, and a plate with holes from 10.1 to 10.5 mm. Tell it to measure each hole in the model before it reports success. *Expected:* a list of five measured widths.
4. Print the coupon. Find the smallest hole that accepts the plug by hand. *Expected:* some holes refuse the plug. If all accept it, add smaller holes. If none do, add larger ones.
5. Measure the plug. Subtract its real width from the modelled width of that hole. Put half of the result in `CLEARANCE`. Run the code. *Expected:* no assertion error, one STEP file and one STL file.
6. Open the STEP file in a CAD tool and cut a section through it. *Expected:* a floor, a recess, a ledge and a wall.
7. Print the tray flat on its floor and insert the board without force. *Expected:* the board sits on the ledge. It can move a little, because nothing holds it down yet.
8. Measure the printed pocket. Record the modelled width, the real width and the difference. *Expected:* a small error, often undersize. Use it in your next design.

</div>

If the board does not fit, do not press harder. Find which dimension is wrong, change one value and print again. The next chapter adds a lid, screws and openings: [Enclosures](/learn/enclosures).

## Where to go deeper

- [JLC3DP design guideline](https://jlc3dp.com/help/article/3D-Printing-Design-Guideline) lists walls, clearances, holes and tolerances by process. Read it before you order a print.
- [build123d on PyPI](https://pypi.org/project/build123d/) gives the current version, the requirements and links to the project.
- [Dominic Böttger's sensor case](https://dominic-boettger.com/blog/3d-printed-case-with-claude-code-openscad/) shows how real dimensions and photos of failed prints corrected an agent.
- [The silent-failure study](https://arxiv.org/html/2611.10063) explains why an agent must measure before it claims success.
- [FreeCAD 1.1.1 release notes](https://blog.freecad.org/2026/04/15/freecad-1-1-1-released/) are a starting point if you want a graphical tool with no limit on sales.
