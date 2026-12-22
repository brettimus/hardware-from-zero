A board that works on your bench is not yet a device. A device must survive a pocket, a pulled cable and a person who presses the wrong place. The enclosure does that work.

The enclosure also affects the electronics. A case can block the radio, hold heat around the battery, or keep a USB plug from reaching its socket.

If you cannot yet model and print a simple part, read [CAD and 3D printing](/learn/cad-and-3d-printing) first.

## Design the board and the case together

The board and the case share an interface: the outline, the hole positions, the connector positions and the heights. It works like an API contract: if one side changes, the other must change too.

Fix these items before you draw a detailed case or route the board:

- The board outline and mounting holes.
- The position of each connector, button and light.
- The height of the tallest component, on both sides of the board.
- The size and position of the battery.

Next, move the real board geometry into your CAD (computer-aided design) tool. KiCad can export the board and its component models as STEP, the exchange format for exact 3D solids. The command-line version is:

```sh
kicad-cli pcb export step --subst-models -o board.step board.kicad_pcb
```

The [`--subst-models` flag](https://pcbsync.com/how-to-export-step-files-from-kicad/) uses STEP models in place of mesh models where it can. Check the current KiCad documentation for the flags. A KiCad forum user reports that you [cannot load a case STEP file into the board editor](https://forum.kicad.info/t/load-import-standalone-step-file-enclosure-in-the-pcb-editor-3d-viewer-to-check-fit/72282). So do the fit check in the CAD tool.

In [one voice assistant build](https://hackaday.io/project/206428-va5-a-20-voice-assistant-with-no-personality-un/log/252138-i-let-ai-design-the-pcb-for-my-device-i-never-opened-a-cad-tool), a coding agent generated both the board and the case from one Python file of dimensions. The author reported a good fit.

The API comparison has two limits. First, every real dimension differs a little from the drawn one. Second, cable plugs, fingers and screwdrivers need space, but they are in neither file.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="Cross-section of a case. A USB plug enters through the left wall. A plunger in the lid sits above a switch with a small gap. A light pipe sits above an LED. A screw goes through the lid into an insert in a boss.">
<g stroke="currentColor" stroke-width="1.5">
<path d="M150 98H168V160H150ZM150 218H168V252H602V98H620V270H150Z" fill="var(--paper)"/>
<path d="M150 80H303V98H150ZM327 80H401V98H327ZM415 80H620V98H415Z" fill="var(--paper)"/>
<rect x="550" y="98" width="52" height="154" fill="var(--paper)"/>
<rect x="205" y="210" width="15" height="42" fill="var(--paper)"/>
<rect x="500" y="210" width="15" height="42" fill="var(--paper)"/>
<rect x="180" y="200" width="350" height="10" fill="var(--mat)"/>
<rect x="174" y="180" width="52" height="20" fill="var(--paper)"/>
<rect x="45" y="167" width="110" height="44" rx="6" fill="var(--pink)"/>
<rect x="155" y="184" width="40" height="11" fill="var(--pink)"/>
<rect x="300" y="182" width="30" height="18" fill="var(--paper)"/>
<rect x="307" y="68" width="16" height="104" fill="var(--pink)"/>
<rect x="400" y="190" width="16" height="10" fill="var(--yellow)"/>
<rect x="403" y="80" width="10" height="104" fill="var(--yellow)"/>
<rect x="564" y="98" width="24" height="52" fill="var(--yellow)"/>
<rect x="571" y="78" width="10" height="66" fill="var(--paper)"/>
<rect x="563" y="68" width="26" height="12" fill="var(--paper)"/>
</g>
<g stroke="currentColor" stroke-width="1.5" fill="none">
<path d="M245 210V218M253 210V218M261 210V218"/>
<path d="M283 158L304 176"/>
<path d="M315 50V64M408 50V76M576 50V64"/>
</g>
<g font-size="15" fill="currentColor">
<text x="315" y="44" text-anchor="middle">plunger</text>
<text x="408" y="44" text-anchor="middle">light pipe</text>
<text x="576" y="44" text-anchor="middle">screw and insert</text>
<text x="20" y="154">plug overmould</text>
<text x="215" y="154">rest gap</text>
<text x="240" y="237">solder tails</text>
<text x="440" y="237" text-anchor="middle">board</text>
<text x="488" y="150" text-anchor="middle">boss</text>
<path d="M508 145H548" stroke="currentColor" stroke-width="1.5"/>
</g>
</svg>
<figcaption>A section cut shows problems that an outside view hides. Not to scale.</figcaption>
</figure>

Then check these points in section views:

- No component overlaps the case, and each port lines up with its opening.
- The plug fits, not only the socket.
- Screw heads and the screwdriver have space.
- Solder tails under the board do not touch the floor.
- Wires can bend without force on their joints.

<div class="note">

**Common mistake: you trust the 3D model.** Component models are often missing or wrong. Measure the real parts with digital callipers.

</div>

## Close the case

M2, M2.5 and M3 are common screw sizes in small electronics. The number is the thread diameter in millimetres. Plastic threads wear, so consider what the screw holds on to.

| Method | How it holds | Use it when |
|---|---|---|
| Self-tapping screw | The screw cuts its own thread in the plastic | You will open the case only a few times |
| Captive nut | A metal nut sits in a shaped pocket | You want metal threads without heat |
| Heat-set insert | A knurled brass sleeve is melted into a hole | You will open the case often |
| Snap fit | A flexible plastic arm hooks an edge | The shape is stable and you want no screws |

For version 1, use screws. If a snap arm breaks, you must print the part again.

### Size a heat-set insert

You press the insert into a slightly small hole with a soldering iron. The plastic melts around it and sets. The hole is in a boss, a raised cylinder of plastic.

Many M3 inserts are about 5.7 mm long and need a [4.0 mm hole](https://accu-components.com/us/brass-threaded-inserts/845141-HTFBI-M3-BR). Their outer diameter is near 4.6 mm. Advice for the plastic wall around the hole ranges from [about 1 mm to 1.8 mm or more](https://accu-components.com/au/p/488-threaded-insert-hole-size-charts-for-3d-printing-pla-petg-resin), and [another guide](https://qidi3d.com/blogs/guides/heat-set-inserts-3d-prints) suggests about 2 mm. With 2 mm of wall, the boss is 4.0 + 2 x 2.0 = 8.0 mm wide. Reserve this space before you fix the board outline.

Inserts differ, so use the drawing for the insert that you bought. Make the hole deeper than the insert, because melted plastic and the screw tip need space.

<div class="note danger">

**Hot metal and fumes.** The insert stays hot after you remove the iron. Do not touch it. Work with good airflow. Take the battery and the board out of the case first.

</div>

### If you use a snap fit

A snap arm needs a sloped lead-in, a rounded root and space to release. The slope bends the arm as you push. The round root spreads the stress, because cracks start at sharp corners. Print the arm lying down, so that it does not bend across the layer lines.

## Pass things through the wall

### Ports

Size the opening for the plug, not for the socket. The overmould is the plastic body around a cable's plug, and it is larger than the socket. If the opening is too small, the overmould hits the wall, and the plug stops before its contacts connect fully.

Measure your cable. Suppose that the overmould is 11.5 x 6.5 mm. With 0.5 mm clearance on each side, the opening is 12.5 x 7.5 mm. Bodies differ, so test several cables.

### Buttons

The usual button has two parts. A tactile switch, a small switch that clicks, is soldered to the board. A plastic plunger in the case presses it.

The plunger must [not load the switch when nobody presses it](https://3dsearch.net/model/customizable-arcade-button-for-tactile-switch-tv6052237). Start with a rest gap of about 0.2 to 0.5 mm and test it. This range is not verified.

An example with assumed numbers:

- The inside of the lid is 6.0 mm above the board.
- The switch is 4.3 mm high. The space above it is 6.0 - 4.3 = 1.7 mm.
- You want a rest gap of 0.3 mm. The plunger extends 1.7 - 0.3 = 1.4 mm below the lid.
- The switch needs 0.25 mm of travel. The user must move the plunger 0.3 + 0.25 = 0.55 mm.

If the total height error is plus or minus 0.3 mm, the real gap is between 0 and 0.6 mm. A little more error holds the switch down, and firmware sees a button that never releases. So print the button area as a separate test piece.

### Light

A light pipe is a clear rod that carries light from an LED on the board to the surface. Put the LED close to the pipe input. A gap loses light and lets it reach nearby indicators.

For a cheap first version, make a thin spot in a light-coloured wall, or put clear filament in a hole. Try wall thicknesses from 0.4 to 0.8 mm. This range is not verified, and the result depends on your material and LED.

### Radio

Metal, batteries and hands near an antenna change its tuning or absorb its signal. Find the keep-out drawing in your radio module's datasheet. For its ESP32-C6 modules, Espressif says to keep [at least 15 mm clear in all directions](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32c6/pcb-layout-design.html) around the module antenna inside the enclosure. [Radio and antennas](/learn/radio-and-antennas) explains why.

### Water

A gasket is a soft part that closes a gap when you compress it. One source gives [10 to 50% compression](https://www.elastoproxy.com/?p=3350). At 30%, a 2.0 mm gasket sits in a 1.4 mm gap. Use the seal maker's handbook for the correct value. Screws that are too far apart let the lid bow, and the seal opens.

An IP (ingress protection) rating, such as IP67, is a test result. You cannot claim it until the product passes the test.

## Get the heat out

Nearly all the electrical power that a device uses becomes heat inside it. The box warms up until it loses heat as fast as the electronics make it.

You can estimate the rise:

**temperature rise = power / (heat transfer coefficient x surface area)**

For a small box in still air, about 10 W per square metre per °C is a reasonable first value. It includes radiation. Consider a box of 60 x 40 x 20 mm that uses 1.5 W.

- Surface area: 2 x (60 x 40 + 60 x 20 + 40 x 20) = 8,800 mm², or 0.0088 m².
- Rise: 1.5 / (10 x 0.0088) = about 17 °C.
- In a 25 °C room, the average surface is about 42 °C. In a 35 °C room, it is about 52 °C.

This is an average with all sides open to the air. Hot spots are warmer. The air, the parts and the battery inside the box are also warmer than its surface.

Compare that with touch limits. A UL brief on the safety standard IEC 62368-1 gives [48 °C for a plastic surface that a user touches for more than one minute](https://japan.ul.com/wp-content/uploads/sites/27/2014/06/1_techbrief_touchtemp.pdf). The brief dates from about 2014, so check the current standard. The medical standard IEC 60601-1 gives [43 °C for patient contact of 10 minutes or more](https://www.advancedenergy.com/en-us/about/news/blog/design-considerations-for-maximum-temperature-per-iec-safety-standards/). Design a wearable well below both values.

If the estimate is too high, start with the simplest change. Reduce the power: sleep more, or replace a linear regulator with a [buck converter](/learn/power-and-batteries). Next, spread the heat with copper on the board, and move hot parts away from skin and the battery. Vents or a thermal pad to a metal part come last.

Then measure. Close the case and run the device at full load. Read the surface and the battery with a thermocouple (a temperature probe made of two joined wires) until the values stop rising. Then correct for the warmest room where the device will work.

<div class="note danger">

**Lithium cells need space.** A pouch cell can swell as it ages. Do not squeeze it. Keep screws, solder tails and sharp plastic edges away from it. Read its temperature limits.

</div>

## Test the shape on a person

Make a full-size model from foam, cardboard or a quick print before you add details. Wear it and give it to others. Check that a normal grip does not press a button.

Ask the material supplier about skin safety. Treat printed resin as unsafe for long skin contact unless its maker says otherwise for that exact process.

## Order parts from a factory

Each process has its own limits.

| Process | Good for | What changes in your design |
|---|---|---|
| Nylon powder printing (MJF or SLS) | Tough plastic cases in small numbers | Allow [plus or minus 0.3 mm under 100 mm](https://jlc3dp.com/capabilities/3d-printing-service/multi-jet-fusion). Hollow parts need holes to remove powder |
| CNC machining | Real metal or solid plastic | A round cutter leaves round inside corners. Metal blocks radio |
| Laser cutting | Flat panels and stacked boxes | The beam removes a width called the kerf, [about 0.18 to 0.25 mm at one vendor](https://pololu.com/docs/0J24/3) |
| Sheet metal bending | Brackets and chassis | Use the vendor's [bend radius and minimum flange](https://sendcutsend.com/guidelines/bending/) |

CNC (computer numerical control) machining cuts a part from a solid block with a computer-controlled tool. Always read the design guide of the factory that you use.

## What changes with injection moulding

Injection moulding pushes molten plastic into a metal mould. The plastic cools, the mould opens and pins push the part out. The mould is expensive, but each part is cheap.

A shape that prints often cannot be moulded. A mould must open, and the part must come out in one piece.

<figure>
<svg viewBox="0 0 720 270" role="img" aria-label="Three moulded boxes in section. With straight walls the metal core rubs as it lifts. With tapered walls the core comes free at once. A hole in the side wall needs a pin that slides out sideways first.">
<defs><marker id="en-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<g stroke="currentColor" stroke-width="1.5">
<path d="M50 100H66V194H174V100H190V210H50Z" fill="var(--paper)"/>
<rect x="66" y="80" width="108" height="94" fill="var(--pink)"/>
<path d="M280 100H296L310 194H410L424 100H440L426 210H294Z" fill="var(--paper)"/>
<path d="M296 80H424L410 174H310Z" fill="var(--pink)"/>
<path d="M530 100H546V130H530ZM530 154H546V194H654V100H670V210H530Z" fill="var(--paper)"/>
<rect x="546" y="100" width="108" height="94" fill="var(--pink)"/>
<rect x="506" y="130" width="40" height="24" fill="var(--yellow)"/>
</g>
<g stroke="currentColor" stroke-width="2.5" fill="none">
<path d="M120 76V38" marker-end="url(#en-arrow)"/>
<path d="M360 76V38" marker-end="url(#en-arrow)"/>
<path d="M600 96V38" marker-end="url(#en-arrow)"/>
<path d="M504 142H474" marker-end="url(#en-arrow)"/>
</g>
<g font-size="15" fill="currentColor" text-anchor="middle">
<text x="120" y="25">core lifts</text>
<text x="360" y="25">core lifts</text>
<text x="600" y="25">core lifts second</text>
<text x="475" y="122">pin first</text>
<text x="120" y="145">metal core</text>
<text x="120" y="235">no draft:</text>
<text x="120" y="254">walls rub</text>
<text x="360" y="235">draft: the core</text>
<text x="360" y="254">releases at once</text>
<text x="600" y="235">side hole: needs</text>
<text x="600" y="254">a sliding pin</text>
</g>
</svg>
<figcaption>The plastic part is the U shape. The metal core forms its inside. Taper is exaggerated.</figcaption>
</figure>

Four rules cause most of the redesign:

- **Draft.** Draft is a small taper on walls that are parallel to the opening direction. [Protolabs](https://www.protolabs.com/services/injection-molding/plastic-injection-molding/design-guidelines/) asks for at least 0.5 degrees, 2 degrees in most cases, and 3 degrees or more for textured faces. At 2 degrees, a wall 20 mm deep moves by 20 x tan(2°) = 0.7 mm. A box loses 1.4 mm of width at its floor, so your board may not fit.
- **Uniform walls.** Thick plastic cools later and shrinks more than the thin plastic near it. This causes [sink marks, warp and voids](https://www.protolabs.com/resources/design-tips/injection-molding-basics/). For ABS, a common case plastic, Protolabs lists 1.1 to 3.6 mm.
- **Ribs for stiffness.** Do not thicken the wall. Add thin supporting walls of [40 to 60% of the wall thickness](https://www.protolabs.com/resources/design-tips/injection-molding-basics/). For a 2.0 mm wall, that is 0.8 to 1.2 mm.
- **No undercuts, if possible.** An undercut is a feature that stops the mould from opening straight. A side USB hole and a snap hook are examples. Each can need a moving mould part, which adds cost. If you split the case at the height of the port, this often removes the undercut.

The plastic inlet (the gate) and the ejector pins leave marks. Agree with the factory where they can go.

### Mould cost and quantity

Published prices for simple moulds disagree. One vendor list gives [about USD 1,000 to 3,000](https://zetarmold.com/?p=52613) for a simple prototype mould. Others give [about USD 2,000 to 10,000](https://www.makerstage.com/resources/injection-molding-costs) for an aluminium prototype mould, or [about USD 3,000 to 20,000](https://anvol.dev/costs/) for a mould in a first production run.

The minimum order quantity (MOQ) is the smallest order that a supplier accepts. One source says that Chinese moulders usually quote [200 to 1,000 pieces](https://www.haizol.com/blog/injection-molding-china-faq). Another advertises [no minimum](https://www.rapiddirect.com/services/low-volume-injection-molding-service/). These are all vendor statements, so get your own quotes.

To choose between printing and moulding, calculate the break-even quantity:

**break-even quantity = mould cost / (printed cost per case - moulded cost per case)**

One vendor compares a USD 4,000 mould and USD 2 moulded parts with USD 15 printed cases. It gives a break-even at [about 308 units](https://anvol.dev/costs/), because 4,000 / (15 - 2) is about 308. The vendor calls this an illustration and not a quote.

Open the "Mould break-even" tab below. Set the moulded case to 2 to repeat this example. Then change the printed cost from 15 to 8, and watch the crossing move.

<hw-widget name="build-cost"></hw-widget>

At USD 8 per printed case, break-even moves to 4,000 / (8 - 2), or about 667 units.

### Expect several samples

T0 is usually the mould maker's own first trial, but definitions vary. T1 is usually [the first set of samples that you receive](https://www.fictiv.com/articles/fictivmade-part-6-mold-trials). Expect faults in it. Later trials contain corrections.

It is easy to cut more metal from a mould and difficult to add metal back. So make critical fits slightly loose at first. To make a hole in the part smaller, the factory cuts the metal pin that forms it. This approach is called [steel safe](https://protolabs.com/resources/design-tips/how-to-plan-for-design-changes-without-breaking-the-bank).

## A seven-point check before you order

Design for manufacturing (DFM) means that you change a design so that the chosen process can make it reliably. Ask these questions:

1. Which process makes version 1, and which makes version 100?
2. Is every wall at or above the process minimum?
3. Can each part come out of its printer, cutter or mould?
4. Can you remove any part or screw?
5. Can a person assemble it in only one way? If not, add asymmetry.
6. Can you open it to repair and reprogram it?
7. Are the critical dimensions on a 2D drawing? A factory works from the STEP file and the drawing.

An agent can measure the thinnest wall. It cannot feel a stiff button, so a person must test the printed part.

<div class="note ring">

**The ring: the case sets the size of everything else.** [Aura](https://heypcb.ai/ring/designs/aura/ring) has a 0.4 mm titanium shell. Metal blocks radio and absorbs energy from the charging field, so the shell has one insulated break. A clear epoxy window, 0.3 mm thick, lets light reach the skin.

HeyPCB's table lists a wall of 3.28 mm for Aura, about 2.88 mm for the Oura Ring 4 and 2.28 mm for the Oura Ring 5. The 1.0 mm difference between Aura and the Ring 5 occurs on both sides of the finger, so the outside is 2.0 mm wider for the same inner size. Aura has not been built, so its fit is untested.

[Onion Ring](https://github.com/oniondas/Onion-Ring) uses its titanium shell as the Bluetooth antenna and as one electrode for the heart signal. This exists only in simulation.

Commercial rings are often [filled with epoxy under vacuum](https://www.androidcentral.com/wearables/i-assembled-a-smart-ring-by-hand-and-learned-how-they-work). This prevents easy repair: iFixit [had to cut open the Oura Ring 5](https://www.notebookcheck.net/Oura-Ring-5-teardown-reveals-ARM-chip-384-KB-RAM-and-impossible-repairs.1326712.0.html). From 18 February 2027, EU rules in general require [portable batteries that users can remove and replace](https://ecocomply.ai/blog/eu-batteries-regulation-removability-2027), with exceptions. A 2026 [EU regulation](https://www.boe.es/doue/2026/1770/L00001-00003.pdf) (Spanish edition) lets some small or sealed wearables use a battery that only an independent professional can replace. It has conditions, and it does not name rings. See [prototype to product](/learn/prototype-to-product).

</div>

<div class="note try">

**Make a closed case for a real board.** Start with the tray from the CAD chapter.

1. Measure the board, switch, LED position and plug overmould. Write each value in your parameter file with its source.
2. Add four bosses and a lid. Use the hole size from your insert's drawing.
3. Add a USB opening for the overmould, one button plunger and one thin spot over an LED.
4. Print small test pieces first: one boss, the port wall and the button area. Expected result: the insert sits straight, the plug seats fully, and the switch clicks and releases.
5. Correct the parameters, then print the full case.
6. Install the inserts, let them cool, and fit the board. Close the lid. Expected result: the lid closes without force, and USB, button and light all work.
7. Record every dimension that you changed, with the old value, the new value and the reason.

</div>

## Where to go deeper

- [Protolabs: injection moulding basics](https://www.protolabs.com/resources/design-tips/injection-molding-basics/): a short explanation of walls, ribs and undercuts.
- [JLC3DP design guideline](https://jlc3dp.com/help/article/3D-Printing-Design-Guideline): wall and clearance values for several print processes.
- [Core77: introduction to button design](https://www.core77.com/posts/68745/Intro-to-Button-Design): advice on flexible printed buttons.
- [Fictiv: mould trials](https://www.fictiv.com/articles/fictivmade-part-6-mold-trials): what happens between the first sample and an accepted part.
