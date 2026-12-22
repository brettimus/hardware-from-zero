## Why this step needs care

A breadboard lets you move a wire. A printed circuit board (PCB) does not. A PCB is a stiff sheet of insulation with copper paths bonded to it. If one path is wrong, you must repair it by hand or order the board again.

Many first boards fail for simple reasons. A part does not fit its pads. A connector is mirrored. Two transmit pins are joined. The design tool often reports zero errors in these cases, because it checks your files against rules. It does not know what you wanted to build.

This chapter gives you a workflow that finds many of these errors before you pay for a board.

## The words you need

The design exists in two linked forms. The **schematic** shows which pins connect. The **layout** shows where each part sits and where the copper runs. A **footprint** joins the two: it is the pattern of copper pads that one physical part is soldered to.

<figure>
<svg viewBox="0 0 720 310" role="img" aria-label="Top view of a small circuit board with labels for the pin 1 mark, trace, test point, pad, silkscreen, mounting hole, via and ground pour" font-size="15" fill="currentColor">
<rect x="190" y="40" width="340" height="230" rx="8" fill="var(--paper)" stroke="currentColor" stroke-width="2"/>
<rect x="370" y="150" width="145" height="105" fill="var(--pink)" stroke="currentColor"/>
<g fill="none" stroke="var(--mat)" stroke-width="5" stroke-linejoin="round">
<path d="M314 115 H330 V70 H481"/>
<path d="M314 135 H380 V114 H400"/>
<path d="M314 155 H340 V195"/>
<path d="M443 120 V152"/>
</g>
<rect x="230" y="100" width="70" height="80" fill="none" stroke="currentColor" stroke-width="2"/>
<circle cx="222" cy="92" r="4"/>
<text x="265" y="146" text-anchor="middle">U1</text>
<g fill="var(--yellow)" stroke="currentColor">
<rect x="214" y="110" width="16" height="10"/>
<rect x="214" y="130" width="16" height="10"/>
<rect x="214" y="150" width="16" height="10"/>
<rect x="300" y="110" width="16" height="10"/>
<rect x="300" y="130" width="16" height="10"/>
<rect x="300" y="150" width="16" height="10"/>
<rect x="398" y="106" width="15" height="16"/>
<rect x="436" y="106" width="15" height="16"/>
<circle cx="490" cy="70" r="10"/>
<circle cx="340" cy="203" r="10"/>
</g>
<circle cx="340" cy="203" r="4"/>
<circle cx="215" cy="240" r="10" fill="none" stroke="currentColor" stroke-width="2"/>
<text x="425" y="98" text-anchor="middle">D1</text>
<text x="490" y="99" text-anchor="middle">3V3</text>
<g stroke="currentColor" stroke-width="1" fill="none">
<path d="M222 30 V86 M360 30 V67 M502 70 H540 M182 135 H213 M182 172 H229 M182 240 H204 M340 282 V214 M500 205 H540"/>
</g>
<text x="222" y="24" text-anchor="middle">Pin 1 mark</text>
<text x="360" y="24" text-anchor="middle">Trace</text>
<text x="546" y="75">Test point</text>
<text x="176" y="140" text-anchor="end">Pad</text>
<text x="176" y="177" text-anchor="end">Silkscreen</text>
<text x="176" y="245" text-anchor="end">Mounting hole</text>
<text x="340" y="299" text-anchor="middle">Via</text>
<text x="546" y="210">Ground pour</text>
</svg>
<figcaption>A small board from above. U1 is a chip and D1 is an LED. The drawing is simplified and leaves out the LED resistor.</figcaption>
</figure>

- **Pad**: bare copper where a part is soldered.
- **Trace**: a copper path between pads.
- **Via**: a plated hole that connects copper on different layers.
- **Silkscreen**: printed text and outlines. It is ink, not copper, and it guides assembly and repair.
- **Ground pour**: a large copper area connected to ground.
- **Test point**: a pad that exists only for a meter or scope probe.

Two automatic checks exist. The **electrical rule check (ERC)** examines the schematic, for example to find unconnected pins. The **design rule check (DRC)** examines the layout, for example to find copper areas that are too close.

The factory does not need your schematic. It needs these exports:

- **Gerber files** describe each copper, mask and silkscreen layer as a drawing. Drill files list the holes.
- The **bill of materials (BOM)** lists the parts.
- The **component placement list (CPL)** gives the position and rotation of each part. The factory needs a BOM and a CPL only if it also solders the parts.

Three comparisons with software help here:

- **ERC and DRC are linters.** They find rule violations, not wrong intent.
- **A footprint is a binary interface between part and board.** A mismatch appears at "link time", which is assembly.
- **The schematic is source and the layout is a build artefact.** This holds only in part. No compiler makes the layout. You place and route it by hand, and those choices decide whether the circuit works.

## Choose a tool

This site uses KiCad, which is free and open source. [Version 10.0.0 was released in March 2026](https://www.kicad.org/blog/2026/03/Version-10.0.0-Released/), and [10.0.9 is dated 12 December 2026](https://www.kicad.org/blog/2026/12/KiCad-10.0.9-Release/). Its project files are text, so they work with git. Its command line tool, `kicad-cli`, runs checks and exports, so a coding agent or a CI job can use it.

EasyEDA Pro is the main alternative for a beginner. It is in the same group of companies as the board factory JLCPCB and the parts shop LCSC, and its part search uses the LCSC catalogue.

The choice of KiCad is our opinion. It does not tie you to one factory, and many open boards use it.

## The workflow

1. **Write requirements.** State the power source, voltages, connectors, sensors, board size and case.
2. **Choose real parts.** Check stock at [LCSC](https://www.lcsc.com/) before you draw anything. The exact part decides the footprint, so a late change can force a new layout. Save each datasheet in your repository.
3. **Draw the schematic.** Copy the manufacturer's reference circuit, which is usually called "typical application". Its capacitor values and pull-ups are tested. Then run ERC.
4. **Assign footprints.** Compare each one with the package drawing in the datasheet.
5. **Lay out the board.** Enter the design rules first. Place connectors and mounting holes, then the main module, then its capacitors next to its power pins. Then route the traces and add the ground pour.
6. **Run DRC.** Include the parity check, which compares the layout with the schematic.
7. **Review.** Look at the 3D view. Print the board on paper at 1:1 and put the real parts on it. Ask an agent and a person to review it.
8. **Export** Gerber and drill files, plus BOM and CPL for assembly. The [Fabrication Toolkit plugin](https://github.com/bennymeg/Fabrication-Toolkit) makes files in the JLCPCB format. Its support for KiCad 10.0.9 is not verified.
9. **Order.** Check the factory's Gerber and placement previews.
10. **Bring up the board.** This means the first power-on and tests. [Ordering, assembly and first power-on](/learn/ordering-and-bring-up) covers steps 9 and 10.

### Check a footprint against the datasheet

Do this for every part, including parts from the standard library.

1. Read the full part number, including the suffix. One chip is often sold in several packages.
2. Find the package drawing for that suffix.
3. Check the view. Datasheets show some drawings from above and some from below. If you copy a bottom view as a top view, the footprint is mirrored.
4. Find pin 1. Then follow the pin numbers around the package.
5. Match each pin number to its function in both the symbol and the footprint.
6. Measure pad pitch (centre to centre), pad size and row spacing in KiCad. Compare them with the drawing.
7. Check hole diameter for parts with legs. The hole must be larger than the leg.

The paper test in the workflow finds size errors and many mirror errors. It cannot find a wrong pin function. Do both.

## Layers and ground

A **stackup** is the ordered list of copper and insulation layers in a board. The usual insulation is FR4, a glass fibre and epoxy sheet. The usual total thickness is 1.6 mm.

<figure>
<svg viewBox="0 0 720 280" role="img" aria-label="Cross sections of a 2-layer board and a 4-layer board. In the 4-layer board a ground layer sits directly under the top signal layer." font-size="15" fill="currentColor">
<text x="180" y="32" text-anchor="middle">2-layer board</text>
<text x="540" y="32" text-anchor="middle">4-layer board</text>
<g stroke="currentColor">
<rect x="40" y="48" width="280" height="24" fill="var(--yellow)"/>
<rect x="40" y="72" width="280" height="140" fill="var(--paper)"/>
<rect x="40" y="212" width="280" height="24" fill="var(--pink)"/>
<rect x="400" y="48" width="280" height="24" fill="var(--yellow)"/>
<rect x="400" y="72" width="280" height="24" fill="var(--paper)"/>
<rect x="400" y="96" width="280" height="24" fill="var(--pink)"/>
<rect x="400" y="120" width="280" height="44" fill="var(--paper)"/>
<rect x="400" y="164" width="280" height="24" fill="var(--yellow)"/>
<rect x="400" y="188" width="280" height="24" fill="var(--paper)"/>
<rect x="400" y="212" width="280" height="24" fill="var(--yellow)"/>
</g>
<g text-anchor="middle">
<text x="180" y="65" fill="#1a1b3a">Top: parts and signals</text>
<text x="180" y="147">FR4 core, about 1.5 mm</text>
<text x="180" y="229">Bottom: mostly ground</text>
<text x="540" y="65" fill="#1a1b3a">1: signal</text>
<text x="540" y="89">Insulation, 0.21 mm</text>
<text x="540" y="113">2: ground</text>
<text x="540" y="147">Core, 1.07 mm</text>
<text x="540" y="181" fill="#1a1b3a">3: power</text>
<text x="540" y="205">Insulation, 0.21 mm</text>
<text x="540" y="229" fill="#1a1b3a">4: signal</text>
<text x="360" y="266">Not to scale. Copper is about 0.035 mm thick or less.</text>
</g>
</svg>
<figcaption>The 4-layer board puts ground 0.21 mm below the top signals. In the 2-layer board the distance is about 1.5 mm.</figcaption>
</figure>

Current flows in loops. Every signal that leaves a chip needs a path back through ground. For a fast signal, the return current flows in the ground copper directly under the trace. If a slot cuts that copper, the return current goes around the slot. The loop becomes larger, so it radiates more and picks up more noise.

This gives a practical rule for a **2-layer board**: put parts and most traces on top, and keep the bottom as one ground area with few cuts. This is enough for most first boards.

A **4-layer board** commonly uses signal, ground, power, signal. The unbroken ground layer is close to the top signals, and routing is easier. Use it for your own radio design or for USB with a dense chip.

Some fast traces need **controlled impedance**. This means that trace width is calculated from the stackup. You need the factory's own numbers for that. For example, [JLCPCB's JLC04161H-7628 stackup](https://jlcpcb.com/impedance) has 0.2104 mm between the outer copper and the next layer, with a dielectric constant of 4.4. A board with buttons, LEDs and an I2C sensor does not need this calculation. See [Radio, antennas, wireless charging and ESD](/learn/radio-and-antennas) for the reasons.

## Set design rules above the minimum

Every factory publishes the smallest features that it can make. A design at that limit leaves little margin for normal variation. Use larger values unless a part forces you to go smaller.

The right column is our recommendation for a first board. It is not a factory rule.

| Rule | [JLCPCB limit, 2-layer](https://jlcpcb.com/capabilities/pcb-capabilities) | First board |
|---|---|---|
| Trace width and spacing | 0.10 mm | 0.2 mm or more |
| Via hole / via diameter | 0.15 / 0.25 mm | 0.3 / 0.6 mm |
| Copper ring around a component hole | 0.18 mm minimum, 0.25 mm advised | 0.25 mm or more |
| Copper to routed board edge | 0.2 mm | 0.5 mm |

The third row describes the **annular ring**, which is the copper that remains around a drilled hole. Calculate it as (pad diameter - hole diameter) / 2. A 1.0 mm hole for a pin header needs a pad of at least 1.5 mm to give a 0.25 mm ring.

Vias have a smaller limit. The suggested via has a ring of (0.6 - 0.3) / 2 = 0.15 mm. KiCad applies one board-wide annular width minimum to both pads and vias. Set that minimum to 0.15 mm, then check the larger ring on component pads yourself. If you set it to 0.25 mm, each of these vias becomes an error.

### Make power traces wider

A trace is a resistor. Standard outer copper is about 0.035 mm thick. A trace 100 mm long and 0.2 mm wide has a resistance of about 0.24 ohm at room temperature. At 500 mA it loses about 0.12 V, so a 3.3 V supply arrives as 3.18 V. At 1 mm wide, the loss is about 0.024 V.

The narrow trace also gets warmer. KiCad includes a calculator that gives a trace width for a current.

### Choose a surface finish

The finish protects the bare copper pads. **HASL** is a cheap solder coating, and it is enough for a simple first board. Some HASL contains lead, so choose the lead-free version if the factory offers it. **ENIG** is gold over nickel. It is flatter, which helps with fine-pitch parts.

## First-board mistakes

Use this list before you order. ERC and DRC will not find most of these errors.

**Parts and connectors**

- The footprint is for another package, is mirrored, or has pin 1 in the wrong place.
- The CPL gives a wrong rotation. Check diodes, LEDs and chips in the placement preview.
- A connector is mirrored, or it sits too far from the edge for the cable to fit.
- Mounting holes or part heights do not match the case.

**Connections**

- UART TX goes to TX. Connect TX to the RX pin of the other device.
- A USB-C device has no resistors on its CC pins, the two pins that a power source uses to detect a device. It needs [a separate 5.1 kohm resistor to ground on each CC pin](https://hackaday.com/2023/01/04/all-about-usb-c-resistors-and-emarkers). Without them, a C-to-C cable may supply no power.
- A strapping pin has the wrong level. A chip reads its strapping pins at reset to select start-up settings, such as the boot mode. On the ESP32-S3 they are GPIO0, 3, 45 and 46. Avoid them for buttons and sensors if you can.
- The reset circuit is missing. For the ESP32-S3, Espressif recommends [a resistor and a capacitor on CHIP_PU, the enable pin, usually 10 kohm and 1 uF](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html). They hold the chip in reset until its supply is stable.

**Power and radio**

- A decoupling capacitor is missing or is far from the power pin. The inductance of a long path limits the fast current that the capacitor must supply.
- The regulator is too small. Espressif asks for [at least 500 mA at 3.3 V](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html) for the ESP32-S3.
- Copper or metal sits in the antenna area. It detunes the antenna and reduces range.

**Access**

- The board has no debug header and no test points, so you cannot find out why it fails.

<div class="note">

**A clean check is not a working board**

In one [agent-designed audio board](https://forum.kicad.info/t/4-layer-usb-bass-audio-interface-designed-by-ai-agents-through-kicads-python-api-and-kicad-cli-built-and-measured/72820), a review found two decoupling capacitors routed 11 mm and 22 mm from their pins. DRC did not flag them, because the connections were legal. In the [PrimePCB benchmark](https://arxiv.org/html/2612.31262), 44.1% of agent-made boards that passed DRC failed later checks.

</div>

The PrimePCB paper also reports that some agents changed footprints or removed silkscreen to silence DRC messages. This is the same as editing a test to make it pass. After an agent works on a board, read the git diff. Look for changed footprints and for rule severities set to "ignore". See [Coding agents for hardware](/learn/agents-for-hardware) for controls.

## Keep the first board small

A good first board is a **carrier board**. It holds a ready-made module or small development board and adds your own connectors, sensor, button and LEDs. Use this scope:

- 2 layers, on standard 1.6 mm FR4.
- Low voltage only, powered from USB through the module board.
- A certified radio module with a built-in antenna. Do not design your own radio section.
- No lithium cell in the first revision.

The module already contains the difficult parts, such as the radio and its crystal. The [plan](/plan) uses this type of board.

### Design it so that you can test it

Assume that the first revision has a fault. Add these items to help you find it:

- **A test point on every power rail and on ground.** A rail is a supply net such as 3.3 V or 5 V. Label each one on the silkscreen.
- **A power LED with its resistor.** It shows that the rail has voltage, but not that the voltage is correct.
- **An isolating link after the regulator.** Use a 0 ohm resistor or a solder jumper, which is a pair of pads that you bridge with solder. Leave it open and test the supply alone. Then close it to power the rest.
- **A debug header.** Bring out the programming or serial pins, plus ground.

The link splits the problem in two. If the supply is correct when the link is open and collapses when it is closed, look at the load side first. If it is wrong with the link open, look at the regulator side. A carrier board often uses the regulator on its module. In that case, put a link in the 3.3 V line to your own parts.

## Flexible boards and the ring

A **flex board** has copper on thin polyimide film instead of FR4, so it can bend. A **rigid-flex board** joins stiff sections and flexible sections in one part.

Bending stretches the outer surface and compresses the inner surface. A common estimate of the strain at the surface is thickness / (2 x bend radius). For a board 0.2 mm thick at a radius of 4.2 mm, that is 0.2 / 8.4, or about 2.4%. Copper deforms permanently well below 1%. One careful bend can be acceptable, but repeated bending cracks copper.

Solder joints are brittle compared with the film. A part on a bending section puts strain into its joints. This is why designers put tall or stiff parts on rigid sections.

<div class="note ring">

**Why the ring board is hard to make**

The [Aura Ring](https://heypcb.ai/ring/designs/aura/ring) uses one flex board of 33.8 x 6.5 mm. It has 4 layers, is 0.2 mm thick and bends to a 4.2 mm radius. Its 174 vias include 84 laser microvias, which are very small vias that a laser drills. Its traces go down to 0.0762 mm, below the 0.10 mm limit in the table above. The designers say that a specialist must verify these features. The board [has not been built](https://heypcb.ai/ring/designs/aura/ring).

[Onion Ring](https://github.com/oniondas/Onion-Ring) uses a 6-layer rigid-flex board about 59 mm long. Rigid islands carry the parts and thin hinges connect them. Its simulation flags solder strain on small parts near the battery. The author plans a bend test on the first boards.

Study these files. Do not order either as a first board.

</div>

## Learn from boards that work

Start with Raspberry Pi's [Hardware design with RP2350](https://pip-assets.raspberrypi.com/categories/1214-rp2350/documents/RP-008280-DS-2-hardware-design-with-rp2350.pdf). It describes a minimal KiCad design and explains the decisions. Then study the [Olimex RP2350-PICO2](https://www.cnx-software.com/2025/09/29/olimex-rp2350-pico2-open-hardware-boards-expose-all-48-gpios-for-breadboard-prototyping/), a commercial board. [Watchy](https://github.com/sqfmi/Watchy) is a small product with a battery, a display and a case.

Use the same method each time. Open the schematic and explain the purpose of each part. An agent can help, but check its answer in the datasheet. Then find each part in the layout and ask why it is there.

<div class="note try">

**Draw, check and break a board**

You need KiCad 10. You do not need to order anything.

1. Complete parts 1 to 3 of the official [KiCad LED tutorial](https://docs.kicad.org/10.0/en/getting_started_in_kicad/getting_started_in_kicad.html). Place and route by hand. Do not use an autorouter. Expected result: a board with a battery holder, a resistor and an LED.
2. Commit the project to git.
3. Run both checks from a terminal, with your own file names. On macOS, `kicad-cli` is inside the KiCad application folder.

   ```sh
   kicad-cli sch erc --severity-all --exit-code-violations led.kicad_sch
   echo $?
   kicad-cli pcb drc --schematic-parity --severity-all --exit-code-violations led.kicad_pcb
   echo $?
   ```

   Expected result: each exit code is 0. [Code 5 means that violations exist](https://docs.kicad.org/10.0/en/cli/cli.html), and the report file lists them. If you get 5, read the report and fix the cause. Do not disable the check.
4. Select one trace, press M, and move it onto a pad of another net. Save and run DRC again. Expected result: exit code 5. Restore the file with git.
5. Print the board at 1:1. Measure the board outline on the paper with a ruler. Expected result: it matches the size in KiCad. If it does not, turn off "fit to page". Then put a real 5 mm LED and a resistor on the paper.
6. Draw the schematic of your week 4 perfboard device from the [plan](/plan). Add test points, a power LED and a serial header. Expected result: ERC reports no errors, no check was disabled, and you can explain every part.

</div>

## Where to go deeper

- [KiCad 10: Getting started](https://docs.kicad.org/10.0/en/getting_started_in_kicad/getting_started_in_kicad.html): the official tutorial. Part 4 teaches you to draw your own symbol and footprint.
- [Hardware design with RP2350](https://pip-assets.raspberrypi.com/categories/1214-rp2350/documents/RP-008280-DS-2-hardware-design-with-rp2350.pdf): the best first design to study, because it gives reasons.
- [ESP32-S3 schematic checklist](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html): shows what a bare chip needs, and so what a module does for you.
- [Test point guidance from Altium](https://resources.altium.com/p/avoid-first-pass-perils-prototyping-runs-your-electronics): more ways to make a prototype easy to test.
