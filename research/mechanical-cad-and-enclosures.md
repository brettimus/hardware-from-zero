Checked: 2026-12-22

# Mechanical design and enclosures: notes for a software developer

## How to read these notes

- "UNVERIFIED" means that no source that was opened or seen in search results confirms the claim. Treat it as a starting point to test.
- Many numbers come from vendors. A vendor's number describes that vendor's process. Get the current number from the supplier you use.
- Prices and versions change. Each has the date it was checked: 2026-12-22.

## 1. The mental model

Mechanical design for a small electronic product answers five questions:

1. Where does the circuit board (PCB) sit, and what holds it?
2. What must pass through the wall: USB port, buttons, light, sound, sensor, antenna signal?
3. How does the case open and close?
4. How will the parts be made?
5. What happens with heat, water, drops and the human hand?

The answer to question 4 changes the answers to the others. A shape that prints well on a desktop printer can be impossible or expensive to injection mould.

Terms that appear often:

| Term | Meaning |
|---|---|
| Parametric CAD | The model is built from dimensions and ordered operations. Change a dimension and the model rebuilds. |
| B-rep | "Boundary representation": exact surfaces and edges. The normal form for engineering CAD. |
| Mesh (STL, 3MF) | Triangles. Good for printing, poor for later editing. |
| STEP | The neutral exchange format for B-rep solids. Factories ask for it. |
| Tolerance | How far a made dimension may differ from the drawn one. |
| Clearance | A deliberate gap so that two parts fit or move. |
| Boss | A raised cylinder that receives a screw or insert. |
| Rib | A thin wall that adds stiffness without adding thickness. |
| Fillet, chamfer | Rounded edge, bevelled edge. |
| DFM | Design for manufacturing: changing the design so the chosen process can make it reliably and cheaply. |

## 2. CAD tools in 2026

| Tool | Type | Cost | Main catch |
|---|---|---|---|
| Autodesk Fusion (Personal) | GUI parametric, CAM, electronics | Free | Non-commercial; document and feature limits |
| Onshape Free | Browser parametric | Free | All documents public; non-commercial |
| FreeCAD 1.1 | Desktop parametric, open source | Free | Harder to learn (UNVERIFIED, common opinion) |
| build123d | Python code, B-rep | Free, open source | You write code; no drag-and-drop editing |
| OpenSCAD | Own script language | Free, open source | Mesh output, no STEP |
| Plasticity | GUI direct modelling | $175 or $299 once | Not parametric in the same sense (UNVERIFIED) |

### Fusion for Personal Use

- Autodesk states that the licence is for [personal, non-commercial projects](https://www.autodesk.com/products/fusion-360/blog/fusion-for-personal-use-vs-autodesk-fusion/), with limits on CAM, electronics, documentation, collaboration, file types and support.
- You get [10 editable documents at a time](https://www.autodesk.com/products/fusion-360/blog/the-10-document-limit-for-personal-use-explained-in-7-steps/). Others can be set to read-only.
- A [secondary summary](https://stacksheriff.com/3d-printing/fusion-360-free-personal-license/) reports: under $1,000 per year in revenue from Fusion work, renewal every 3 years, electronics limited to 2 schematic sheets, 2 layers and 80 cm2 of board, and no simulation or generative design. The electronics figures come from a forum thread. UNVERIFIED against current Autodesk terms (Autodesk's pages refused automated fetching).

### Onshape Free

- [Official pricing page](https://www.onshape.com/en/pricing): Free is non-commercial only, with public document storage. It excludes CAM, simulation, rendering and PCB Studio. It includes CAD, version control, collaboration and bill of materials.
- Standard is listed at $1,500 per user per year and Professional at $2,500, billed annually. The page also lists up to 5 free seats for one year for hardware startups.
- Do not put a design you might sell, or want to keep private, in a Free document.

### FreeCAD

- [1.1 was released in March 2026](https://blog.freecad.org/2026/03/25/freecad-version-1-1-released/) and [1.1.1 on 15 April 2026](https://blog.freecad.org/2026/04/15/freecad-1-1-1-released/).
- No licence restriction on selling what you design (it is open source).

### build123d

- A [Python framework for parametric B-rep modelling](https://pypi.org/project/build123d/) on the Open Cascade kernel. Latest is 0.15.0 (18 December 2026), and it needs Python 3.12 or later.
- PyPI shows a provenance change for 0.15.0: publishing moved from the `gumyr/build123d` repository to `build123d/build123d`. Check that before you install or pin.
- Exports STEP and STL. This is the most natural entry point for a developer: functions, variables, git diffs, tests.

### OpenSCAD

- The last stable release is still from 2021. [Release candidates for 2026.11](https://github.com/openscad/openscad/releases) appeared in November and December 2026.
- Simple language, good for boxes and brackets. It [gives STL and not STEP](https://druckworks.eu/guides/openscad-or-build123d-with-ai), which matters when you move to a factory.

### Plasticity

- [Perpetual licence](https://www.plasticity.xyz/): Indie $175, Studio $299, plus tax, with 12 months of updates and a 30-day trial. Commercial use is allowed on paid tiers. The trial does not export STEP.
- Latest seen: [26.2](https://doc.plasticity.xyz/release-notes/whats-new-2026.2) (October 2026).
- Suited to sculpted, hand-held shapes. For board-driven boxes, a parametric tool is a better first choice (UNVERIFIED, judgement).

### A suggested path (judgement, not sourced)

1. Learn sketch, constraint, extrude, fillet in one GUI tool (Fusion or FreeCAD) for a few evenings. You need this to read and check any model, including one an agent wrote.
2. Then write parametric parts in build123d with a coding agent.
3. Always export STEP and keep it in the repository next to the source.

## 3. Agents and CAD

- Code CAD is a good fit for coding agents because the model is readable text and can be checked by measurement.
- [build123d-mcp](https://github.com/pzfreo/build123d-mcp) is an MCP server that lets an agent run build123d code, render views, measure geometry, and export STEP or STL.
- Its author reports that on [CADGenBench](https://experimentsin3d.substack.com/p/i-asked-claude-what-would-help-it) (CAD from engineering drawings, plus edits), Opus 5 with the server scored 0.6391 with 80 of 81 outputs valid (verified, 11 August 2026). Without the server it scored 0.6268 (not yet verified). The author states that the runs are not a controlled comparison, and that human review is still needed for tolerances, materials and safety. This is the tool author reporting on the author's own tool.
- Another tool is [agentcad](https://github.com/jdilla1277/agentcad), a CLI and MCP server with a PCB enclosure recipe (board supports, connector openings).
- A [Hackaday.io log](https://hackaday.io/project/206428-va5-a-20-voice-assistant-with-no-personality-un/log/252138-i-let-ai-design-the-pcb-for-my-device-i-never-opened-a-cad-tool) describes a pipeline where Claude drives build123d for the case and KiCad for the board. It is one builder's account.
- A [2026 comparison](https://grandpacad.com/en/blog/openscad-vs-cadquery-vs-build123d) reports that most failures in its test came from code that used an undefined parameter, and that build123d cost more and ran slower per model than OpenSCAD there.

Practical rules for agent-written CAD:

1. Put every dimension in a named variable with its source (datasheet page, calliper measurement).
2. Ask the agent to assert facts: wall thickness, hole positions, no overlap between board solid and case solid.
3. Look at cross-sections, not only the outside render.
4. Print a small test piece of each risky feature before the whole case.
5. An agent cannot feel a snap fit or know your printer's error. Only a physical part tells you that.

## 4. 3D printing

### Processes

| Process | How it works | Good for | Limits |
|---|---|---|---|
| FDM/FFF | Melted filament, layer by layer | Cheap first prototypes | Visible layers; weaker between layers (UNVERIFIED, general knowledge) |
| Resin (SLA/MSLA) | Light cures liquid resin | Fine detail, smooth, clear parts | Messy; wash and cure; uncured resin is a skin hazard (UNVERIFIED, read the safety data sheet) |
| SLS / MJF | Nylon powder fused in layers | Tough functional parts, snap fits, no supports | Usually ordered from a service |
| Metal (SLM, binder jet) | Metal powder | Rare for beginners | Cost, larger tolerances |

### Desktop printers (Bambu Lab, US store, 2026-12-22)

From a [third-party price tracker](https://bambuhub.net/bambu-price-tracking), not from Bambu directly:

| Model | Price | Model | Price |
|---|---|---|---|
| A1 mini | $199 | X2D | $599 |
| A1 | $259 | H2S | $1,099 |
| P1S | $349 | H2D | $1,449 |
| P2S | $449 | H2C | $1,999 |

A1 and A1 mini are open-frame. P1S and P2S are enclosed, which helps with ASA and ABS. Prusa, Creality and others are valid choices; they were not price-checked here.

### Materials

| Material | Use | Heat | Notes |
|---|---|---|---|
| PLA | Fit checks, indoor parts | About [57 C HDT at 0.45 MPa](https://cdn.shopify.com/s/files/1/0380/5149/files/Bambu_PLA_Basic_Technical_Data_Sheet.pdf) for Bambu PLA Basic (seen via a hosted copy; check the sheet) | Easy. Softens in a hot car. |
| PETG | General functional parts | About [69 C for PETG HF](https://cdn1.bambulab.com/filament/a5e185aed14e6/filament-guide-en-4.pdf); test load not confirmed | Tougher than PLA |
| ASA | Outdoor | [100 C at 0.45 MPa, 92 C at 1.8 MPa](https://polyalkemi.no/wp-content/uploads/2024/01/Bambu_ASA_Technical_Data_Sheet.pdf), annealed specimens | [Better UV resistance than PETG](https://3dprinting.com/filament/engineering-filaments/). Wants an enclosed, ventilated printer. |
| TPU | Gaskets, bumpers, soft buttons | No HDT listed for [TPU 95A](https://cdn.shopify.com/s/files/1/0645/5876/0155/files/Bambu_TPU_95A_Technical_Data_Sheet.pdf) | Flexible; slower to print (UNVERIFIED) |

HDT (heat deflection temperature) is a test value. It is not a safe service temperature. Keep a margin.

### Tolerances and clearances

[JLC3DP design guideline](https://jlc3dp.com/help/article/3D-Printing-Design-Guideline) (service printing, checked today):

| Process | Dimension tolerance, parts under 100 mm | Assembly clearance | Moving clearance | Hole tolerance |
|---|---|---|---|---|
| Resin (SLA) | +/-0.2 mm | 0.2 mm | 0.5 mm | +/-0.3 mm |
| SLS / MJF nylon | +/-0.3 mm | 0.2 to 0.4 mm | 0.6 mm | +/-0.3 mm |
| FDM | +/-0.3 mm | 0.5 mm | 0.5 mm | +/-0.4 mm |

Above 100 mm, tolerance becomes a percentage: 0.3% for SLA, 0.4% for nylon and FDM.

Minimum wall from the same guide, for a part about 50 mm: SLA 1.0 mm, nylon 1.5 mm, FDM 1.6 mm. For 100 mm: SLA 1.5 mm, nylon and FDM 2.0 mm. Snaps and protrusions should be thicker than 1.5 mm. Holes tend to print undersize.

A tuned desktop printer can often fit parts with smaller gaps than 0.5 mm, about 0.2 to 0.3 mm (UNVERIFIED). Print a coupon: several pins and holes with gaps from 0.1 to 0.5 mm, and keep the result as your printer's number.

### Orientation

All of this is general practice and UNVERIFIED here:

- FDM parts break more easily along layer lines. Do not let a snap arm or hook bend across the layers. Print it lying down.
- Overhangs steeper than about 45 degrees and long bridges need supports, which leave rough surfaces.
- Holes with a vertical axis come out rounder than holes with a horizontal axis.
- Put the face people see on the side that gets the best finish.
- A chamfer on the bottom edge hides the first-layer flare ("elephant's foot").

## 5. Holding it together

### Screws

- M2, M2.5 and M3 are the usual metric sizes in small electronics (UNVERIFIED, general knowledge). "M3" means 3 mm thread diameter.
- Options, from cheapest to most durable: screw cutting its own thread into plastic, a captive nut in a pocket, a heat-set brass insert.
- Keep screw heads and metal inserts away from antennas and bare board traces.

### Heat-set inserts

A knurled brass insert is pressed into a slightly small hole with a soldering iron.

- For many M3 inserts about 5.7 mm long, the hole is [4.0 mm](https://accu-components.com/us/brass-threaded-inserts/845141-HTFBI-M3-BR), with outer diameter near 4.6 mm.
- Recommended plastic around the hole differs by supplier, from [about 1 mm to 1.8 mm or more](https://accu-components.com/au/p/488-threaded-insert-hole-size-charts-for-3d-printing-pla-petg-resin). [Another guide](https://qidi3d.com/blogs/guides/heat-set-inserts-3d-prints) suggests about 2 mm for M3 and M4.
- Use the drawing for the insert you bought. Example: [this M3 drawing](https://medesignlab.me.wisc.edu/wp-content/uploads/sites/2200/2024/08/M3-Inserts-Drawing.pdf).
- Make the hole deeper than the insert so that displaced plastic has space (UNVERIFIED).

### Snap fits

- A snap is a flexible arm with a hook. It needs a [sloped lead-in, a rounded root, and space to release](https://dev.to/samchenreviews/how-to-design-snap-fit-joints-for-3d-printing-2jo6).
- Longer and thinner arms bend further before breaking (basic beam behaviour).
- PLA is brittle and tends to crack or relax; PETG and nylon are better (UNVERIFIED).
- For version 1, use screws. Add snaps when the shape is stable.

## 6. Features through the wall

### Gaskets and water resistance

- A seal works by compressing a soft part by a controlled amount. Sources give [10 to 50% compression, with about 40% called ideal for rubber gaskets](https://www.elastoproxy.com/?p=3350); O-ring guidance is often [10 to 40%](https://engineeringproductdesign.com/knowledge-base/o-ring-compression-force). The right value depends on the material and the groove; use the seal maker's handbook.
- Screws too far apart can let the lid bow and the seal open (UNVERIFIED, common practice). Further reading: [Five Flute on waterproof design](https://fiveflute.com/guide/how-to-design-waterproof-products).
- IP ratings (for example IP67) are test results. A design does not have a rating until it is tested. FDM walls can leak between layers (UNVERIFIED).

### Buttons

- The usual arrangement: a tactile switch soldered on the PCB, and a plastic plunger or flexing tab in the case that presses it.
- The plunger [must not hold the switch under load when at rest](https://3dsearch.net/model/customizable-arcade-button-for-tactile-switch-tv6052237). Leave a small gap, about 0.2 to 0.5 mm (UNVERIFIED), and test.
- A button can be a cantilever cut into the case wall. [Core77's introduction](https://www.core77.com/posts/68745/Intro-to-Button-Design) recommends elastic materials such as ABS or nylon for printed springs.
- Get the switch height and travel from its datasheet. These drive the case height.

### Light pipes

- A light pipe is a clear rod that carries LED light to the surface.
- Put the LED [close to the pipe input](https://vcclite.com/?p=2280110); gaps lose light and let it bleed to other indicators. Curves lose less than sharp corners.
- Cheap first version: a thin spot in a light-coloured wall (about 0.4 to 0.8 mm, UNVERIFIED), or a piece of clear filament in a hole.

## 7. Outsourced processes

| Process | What you get | Design notes |
|---|---|---|
| Service printing (JLC3DP and others) | SLA, SLS, MJF, FDM, metal | Upload STEP or STL for an instant quote. JLC3DP advertises prices [from $0.30](https://jlc3dp.com/); this is a floor, not a typical price. |
| MJF / SLS nylon | Tough parts, no supports | [+/-0.3 mm under 100 mm, walls above 1.0 mm](https://jlc3dp.com/capabilities/3d-printing-service/multi-jet-fusion). Hollow parts need powder escape holes (guideline: at least 2.5 mm). |
| CNC machining | Real metal or plastic cut from a block | [JLCCNC states it typically reaches +/-0.05 mm on critical acrylic dimensions](https://jlccnc.com/blog/acrylic-and-pmma-cnc-machining). A round cutter cannot make a sharp inside corner, so add radii. Deep narrow pockets cost more. Metal blocks radio signals. |
| Laser cutting | Flat parts: acrylic, wood, sheet metal | The beam removes a width (kerf) of about [0.18 to 0.25 mm in Pololu's process](https://pololu.com/docs/0J24/3); [other vendors list up to 0.8 mm on thick acrylic](https://pro.sculpteo.com/en/lasercutting/laser-cutting-materials/acrylic-material/). Stacked or tab-and-slot boxes are possible. |
| Sheet metal bending | Folded brackets and chassis | Each material and thickness has a fixed [bend radius and minimum flange](https://sendcutsend.com/guidelines/bending/). SendCutSend's rule of thumb: flange at least 0.5 in (12.7 mm) or 4 times thickness, whichever is greater. Model with the vendor's values. |

## 8. Injection moulding basics

Molten plastic is injected into a metal mould, cooled, and ejected. The mould is expensive; each part is cheap. All your printing habits need review here.

### Design rules

- **Draft.** Walls parallel to the mould opening direction need a slight taper so that the part releases. [Protolabs](https://www.protolabs.com/services/injection-molding/plastic-injection-molding/design-guidelines/): at least 0.5 degrees on vertical faces, 2 degrees for most cases, 3 degrees or more for shut-offs and textured surfaces.
- **Uniform wall thickness.** Thick sections cause [sink marks, warp and voids](https://www.protolabs.com/resources/design-tips/injection-molding-basics/). Protolabs ranges: ABS 1.1 to 3.6 mm, polycarbonate 1.0 to 3.8 mm, polypropylene 0.9 to 3.8 mm, nylon 0.8 to 2.9 mm.
- **Ribs** instead of thickness: about [40 to 60% of the wall thickness](https://www.protolabs.com/resources/design-tips/injection-molding-basics/). Keep boss walls at about 60% or less for the same reason ([Stratasys guide](https://stratasys.com/siteassets/sdm/resources/design-guidelines/injection-molding/injection_molding_design_guidelines_2017.pdf)).
- **Undercuts** are features that stop the mould opening straight, for example a side USB hole or a snap hook. They need moving side actions or hand-placed inserts, which [add cost](https://www.protolabs.com/resources/design-tips/injection-molding-basics/). Splitting the case at the height of the port often removes the need (UNVERIFIED, common practice).
- **Gates and ejector pins** leave marks. Decide where the marks may go.

### Tooling types and cost

- "Soft" tooling is aluminium or mild steel, for prototypes and short runs. "Hard" tooling is hardened steel, for high volume.
- One [vendor price list](https://zetarmold.com/?p=52613) (Chinese shops, 2025 basis) gives: simple single-cavity prototype mould about $1,000 to $3,000; bridge mould $3,000 to $5,000; simple production mould $5,000 to $10,000. Other sources differ. A two-part enclosure needs two cavities or two moulds. Get quotes.
- Imports to the US can carry tariffs and freight on top of the mould price. One broker's [worked example](https://dewin-us.pages.dev/blog/injection-mold-tooling-cost-guide) adds a 25% Section 301 tariff and freight to an $18,000 mould. UNVERIFIED for current rates.

### MOQ

MOQ is the minimum order quantity. Sources disagree: [Haizol's FAQ](https://www.haizol.com/blog/injection-molding-china-faq) says Chinese moulders usually quote 200 to 1,000 pieces per batch, while [RapidDirect advertises no minimum](https://www.rapiddirect.com/services/low-volume-injection-molding-service/).

Below a few hundred units, printing in MJF or SLS, or vacuum casting (copies made in a silicone mould), is often more sensible. The break-even depends on your quotes.

### Samples: T0, T1 and later

- **T0**: the mould maker's own first trial. [Definitions vary](https://www.boxumold.com/blog/mold-trial-process-guide); some mean a dry run with no plastic.
- **T1**: usually the [first samples sent to the customer](https://www.fictiv.com/articles/fictivmade-part-6-mold-trials). Expect problems.
- **T2 and later**: fixes. Surface texture is usually applied after dimensions are accepted.
- **Steel safe**: cutting more metal from a mould is easy; adding it back needs welding. Design critical fits so that the likely correction removes metal ([Protolabs on planning changes](https://protolabs.com/resources/design-tips/how-to-plan-for-design-changes-without-breaking-the-bank)). Removing mould metal adds plastic to the part.

## 9. DFM checklist

1. Which process makes version 1, and which makes version 100? Design for the first, and know what must change for the second.
2. Is every wall at or above the process minimum?
3. Can each part be removed from its printer bed, cutter or mould?
4. How many unique parts and screws are there? Can any be removed?
5. Can one person assemble it in only one possible way? Add asymmetry.
6. Can it be opened for repair and reprogramming?
7. Are the critical dimensions written on a 2D drawing? Factories work from STEP plus a drawing.

## 10. Fitting the PCB into the case

Do the board outline and case together, not one after the other.

1. Fix early: board outline, mounting holes, connector positions, button and LED positions, tallest component, battery.
2. In KiCad, export the board as STEP with component models. KiCad's command line tool [can substitute STEP models](https://pcbsync.com/how-to-export-step-files-from-kicad/) (`kicad-cli pcb export step --subst-models`; check current KiCad documentation).
3. Import that STEP into your CAD model. A user on the KiCad forum reports that the reverse, [loading a case STEP file into the PCB editor](https://forum.kicad.info/t/load-import-standalone-step-file-enclosure-in-the-pcb-editor-3d-viewer-to-check-fit/72282), is not offered.
4. Check: overlap, port alignment, plug overmould clearance (the cable's plastic body is larger than the socket), screw head space, solder tails under the board, wire bend space.
5. Print the case and test with a real or dummy board before ordering many PCBs. A [build account](https://techberetpages.pages.dev/2024/06/17/export-from-kicad-to-3d-print) shows a connector being moved after test prints.

Missing or wrong 3D models are common. Measure real parts with digital callipers. Callipers are the first tool to buy after the printer.

Antennas: keep metal, batteries and hands away from the antenna area, and follow the radio module maker's keep-out drawing (UNVERIFIED here; see the module datasheet).

## 11. Heat

- Almost all electrical power a device uses ends as heat. A sealed plastic box holds it.
- Find the hot parts: regulators, battery chargers, radios, processors, LEDs.
- Options in order of simplicity: reduce power, spread heat with copper on the PCB, keep hot parts away from the skin and battery, add vents, add a pad to a metal part.
- Skin contact limits: a [UL brief on IEC 62368-1](https://japan.ul.com/wp-content/uploads/sites/27/2014/06/1_techbrief_touchtemp.pdf) gives 48 C for a plastic surface an ordinary user touches for more than one minute. A medical standard, [IEC 60601-1, gives 43 C for patient contact of 10 minutes or more](https://www.advancedenergy.com/en-us/about/news/blog/design-considerations-for-maximum-temperature-per-iec-safety-standards/). The UL brief is from about 2014; check the current standard. For a wearable, design well below these (judgement).
- Lithium batteries have their own temperature limits, especially when charging. Read the cell datasheet. Do not squeeze a pouch cell, and leave it room to swell (UNVERIFIED, common practice). No screw or sharp edge near it.
- Measure: run the device closed, at full load, and read the temperature with a thermocouple.

## 12. Ergonomics

This section is general practice and UNVERIFIED:

- Make a foam, cardboard or quick-print mock-up at full size before detailed CAD. Hold it, wear it, give it to other people.
- Round all edges a hand touches.
- Weight and balance matter as much as size.
- Put buttons where the grip does not press them by accident.
- A worn device touches skin for hours: check material skin safety with the supplier. Printed resin is not skin-safe unless its maker says so for that process.

## 13. Suggested learning projects

1. Measure a development board with callipers and model a tray for it. Learn clearance.
2. Add a lid with four M3 heat-set inserts and a USB opening. Learn bosses and ports.
3. Add a button plunger, a light pipe and a printed TPU gasket. Learn features through the wall.
4. Design your own simple PCB, export STEP, and build the case around it. Learn the joint workflow.
5. Order the same case in MJF nylon from a service and compare it with your print.
6. Take a moulded consumer product apart. Find draft, ribs, bosses, gate marks, ejector pin marks and the parting line. Then redesign your case on paper for moulding.

## Open questions

- What are Autodesk's current Fusion personal limits, read directly from Autodesk (revenue threshold, electronics limits, export formats)?
- What product is the first target: wearable, desk device or outdoor sensor? This decides material, sealing and thermal work.
- Is commercial sale intended? That rules out Onshape Free and Fusion Personal for that design.
- Which printer will be used, and what clearances does it achieve on a test coupon?
- What are real quotes for a small two-part mould and 500 parts, including current tariffs and freight?
- Are there independent reports of agent-designed enclosures printed and fit-tested against real boards? Searches found tools and benchmarks but few such reports.
- Regulatory topics (FCC, CE, battery shipping) are not covered here and affect enclosure design.
