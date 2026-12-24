A smart ring puts most of the topics on this site into one object. It has a processor, a radio, light sensors, a battery, a wireless charger, a circuit board that bends, and a metal case that must fit a finger. Each part limits the others. If you can explain why a ring is hard, you understand what hardware engineers spend their time on.

You also have something to read. On 21 December 2026 a company published the design files for a ring modelled on the Oura Ring. Headlines called it an open-source ring. It is open. It is also a design that nobody is known to have built.

This chapter separates those two facts. It then introduces the nine subsystems of a ring. Later chapters explain each one, so you do not need to understand every part name today.

## Which ring is "the open-source Oura clone"?

The most likely answer is the **Aura Ring** by HeyPCB. [One widely shared post](https://agihunt.info/p/1a29672c9daf2ac3eaf98551006) called it an Oura clone, and [news coverage](https://www.newsbreak.com/news/5084197855792-this-open-source-smart-ring-is-inspired-by-the-oura-ring-4) called it inspired by the Oura Ring 4. HeyPCB is a company and is not affiliated with Oura. [Justin Kim published the ring board](https://heypcb.ai/world/b/843104ae94ac) on HeyPCB's site.

This match is a judgment, not a proven fact. If you heard that one person made an open ring, that could also describe the Onion Ring.

| Project | Who | Date | What it is |
|---|---|---|---|
| [Aura Ring](https://heypcb.ai/ring) | HeyPCB, a company | Released 2026-12-21 | Design files for a ring and a charging case. Not built |
| [Onion Ring](https://github.com/oniondas/Onion-Ring) | Shounak Das, one developer | Repository created 2026-12-12 | Board, firmware, CAD and web app. Simulated, not built |
| [open_oura](https://github.com/Th0rgal/open_oura) | Th0rgal | Active in December 2026 | Software that reads real Oura rings. Not a ring |
| [smart-ring](https://github.com/josearruticuanda/smart-ring) | josearruticuanda, one developer | Repository created September 2026 | Ring electronics that work on a bench. No case yet |

## What Aura publishes

The [design-files page](https://heypcb.ai/ring/designs/aura/ring) offers revision B.4 in two formats. KiCad is a free program for circuit diagrams and board layouts. STEP is a standard file format for 3D parts. The download also holds a parts list, check reports and a small diagnostic program.

HeyPCB releases its own design files under the MIT licence. That licence does not cover everything in the download, because the KiCad library parts keep their own terms. Read the `LICENSE` and `NOTICE.md` files in the package before you reuse anything.

You may see two different part counts. The ring board has 59 fitted parts. The [main project page](https://heypcb.ai/ring) says 109, which matches the ring plus its charging dock: 59 on the ring, 49 on the [dock board](https://heypcb.ai/ring/designs/aura/case) and 1 indicator LED.

## What is missing

The design page says "Not built and not tested". These things do not exist yet, or are not published:

- **A working unit.** No report of a fabricated or assembled Aura board was found as of 22 December 2026.
- **Product firmware.** The [package](https://heypcb.ai/ring/source/aura-ring-heypcb.zip) has only a diagnostic that runs from RAM. It reads sensor IDs, temperature and battery registers. It does not do radio, charging or health tracking.
- **An app and a cost.** No app, price or build cost is published.
- **Physical proof.** Coil tuning, antenna matching, optical isolation and battery fit all [need prototype tests](https://heypcb.ai/ring/designs/aura/ring).

The package README also tells you to keep the battery disconnected. Take that instruction literally.

The files do pass their automated checks. An electrical rule check (ERC) looks for errors in the circuit diagram, such as an unconnected pin. A design rule check (DRC) looks for errors in the layout, such as two copper tracks that are too close. HeyPCB reports no errors in either.

For a software developer, Aura today is a repository that passes lint and has never been run. The comparison holds because both checks inspect the source and not the behaviour. It fails on cost: you can run a program in seconds, but you must pay for a board and wait for it.

<figure>
<svg viewBox="0 0 720 215" role="img" aria-label="Five steps of evidence. Aura is at step 2, rule checks. Onion Ring is at step 3, simulation. The smart-ring project is at step 4, bench. Oura products are at step 5, worn and tested." font-size="14" fill="currentColor">
<defs><marker id="rcs-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<text x="360" y="26" text-anchor="middle">Each step needs evidence that the earlier steps do not give</text>
<g stroke="currentColor" stroke-width="1.5" fill="var(--paper)">
<rect x="12" y="48" width="128" height="62" rx="5"/>
<rect x="154" y="48" width="128" height="62" rx="5"/>
<rect x="296" y="48" width="128" height="62" rx="5"/>
<rect x="438" y="48" width="128" height="62" rx="5"/>
<rect x="580" y="48" width="128" height="62" rx="5"/>
</g>
<g text-anchor="middle">
<text x="76" y="75">1 Files are</text><text x="76" y="95">published</text>
<text x="218" y="75">2 Rule checks</text><text x="218" y="95">pass</text>
<text x="360" y="75">3 Simulation</text><text x="360" y="95">gives results</text>
<text x="502" y="75">4 Works on</text><text x="502" y="95">a bench</text>
<text x="644" y="75">5 Worn and</text><text x="644" y="95">tested</text>
</g>
<g stroke="currentColor" stroke-width="1.5">
<line x1="218" y1="150" x2="218" y2="114" marker-end="url(#rcs-a)"/>
<line x1="360" y1="150" x2="360" y2="114" marker-end="url(#rcs-a)"/>
<line x1="502" y1="150" x2="502" y2="114" marker-end="url(#rcs-a)"/>
<line x1="644" y1="150" x2="644" y2="114" marker-end="url(#rcs-a)"/>
</g>
<rect x="154" y="152" width="128" height="36" rx="5" fill="var(--yellow)"/>
<rect x="296" y="152" width="128" height="36" rx="5" fill="var(--pink)"/>
<rect x="438" y="152" width="128" height="36" rx="5" fill="var(--pink)"/>
<rect x="580" y="152" width="128" height="36" rx="5" fill="var(--pink)"/>
<g text-anchor="middle">
<text x="218" y="175" fill="#1a1b3a">Aura</text>
<text x="360" y="175">Onion Ring</text>
<text x="502" y="175">smart-ring</text>
<text x="644" y="175">Oura products</text>
</g>
</svg>
<figcaption>The highest level of evidence found for each project on 22 December 2026.</figcaption>
</figure>

## The nine subsystems

The drawing shows the parts as separate layers, from the outside of the ring to the finger. The numbers match the sections below it.

<figure>
<svg viewBox="0 0 720 420" role="img" aria-label="Exploded block diagram of a smart ring. From outside to inside: titanium shell, lithium cell and charging coil, flex PCB with six blocks, epoxy window, finger. A charging dock sends a 13.56 MHz field to the coil. A phone connects to the antenna by Bluetooth." font-size="14" fill="currentColor">
<defs><marker id="rcs-b" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--mat)"/></marker></defs>
<g stroke="currentColor" stroke-width="1.5">
<rect x="20" y="16" width="450" height="44" rx="5" fill="var(--paper)"/>
<rect x="20" y="80" width="215" height="44" rx="5" fill="var(--yellow)"/>
<rect x="255" y="80" width="215" height="44" rx="5" fill="var(--pink)"/>
<rect x="20" y="144" width="450" height="154" rx="5" fill="none" stroke-width="2.5"/>
<rect x="35" y="180" width="135" height="44" rx="5" fill="var(--paper)"/>
<rect x="182" y="180" width="123" height="44" rx="5" fill="var(--yellow)"/>
<rect x="317" y="180" width="138" height="44" rx="5" fill="var(--pink)"/>
<rect x="35" y="238" width="135" height="44" rx="5" fill="var(--paper)"/>
<rect x="182" y="238" width="123" height="44" rx="5" fill="var(--paper)"/>
<rect x="317" y="238" width="138" height="44" rx="5" fill="var(--paper)"/>
<rect x="20" y="318" width="450" height="36" rx="5" fill="var(--paper)"/>
<rect x="20" y="374" width="450" height="36" rx="5" fill="var(--pink)"/>
<rect x="540" y="68" width="165" height="70" rx="5" fill="var(--paper)"/>
<rect x="540" y="172" width="165" height="60" rx="5" fill="var(--paper)"/>
</g>
<g text-anchor="middle">
<text x="245" y="43">9 Enclosure: titanium shell, insulated break</text>
<text x="127" y="107" fill="#1a1b3a">5 Curved lithium cell</text>
<text x="362" y="107">6 Charging coil, ferrite</text>
<text x="245" y="168">8 Flex PCB, 33.8 x 6.5 x 0.2 mm</text>
<text x="102" y="207">1 MCU, radio</text>
<text x="243" y="207" fill="#1a1b3a">5 Power chips</text>
<text x="386" y="207">7 Antenna</text>
<text x="102" y="265">2 PPG optics</text>
<text x="243" y="265">3 Motion</text>
<text x="386" y="265">4 Temperature</text>
<text x="245" y="341">9 Enclosure: clear epoxy window</text>
<text x="245" y="397">Finger: blood flow, motion, heat</text>
<text x="622" y="97">Charging dock</text>
<text x="622" y="121">13.56 MHz field</text>
<text x="622" y="198">Phone</text>
<text x="622" y="219">Bluetooth LE</text>
</g>
<g stroke="var(--mat)" stroke-width="2.5">
<line x1="538" y1="102" x2="474" y2="102" marker-end="url(#rcs-b)"/>
<line x1="538" y1="202" x2="459" y2="202" marker-start="url(#rcs-b)" marker-end="url(#rcs-b)"/>
<line x1="60" y1="284" x2="60" y2="372" marker-start="url(#rcs-b)" marker-end="url(#rcs-b)"/>
</g>
</svg>
<figcaption>The nine subsystems of a ring, with Aura's dimensions. The left arrow is light that goes to the finger and back. The drawing is not to scale and does not show the exact positions of the parts.</figcaption>
</figure>

### 1. Microcontroller and radio

A microcontroller (MCU) is a small computer on one chip. It has kilobytes of RAM and does not run a system like Linux. Aura uses the Nordic nRF54L15, which has the Bluetooth Low Energy radio on the same chip. The firmware must keep this chip asleep for most of the time. See [microcontrollers](/learn/microcontrollers-and-frameworks) and [firmware concepts](/learn/firmware-concepts-and-debugging).

### 2. Optical pulse sensing

Photoplethysmography (PPG) measures the pulse with light. An LED shines into the skin, and a photodiode measures the light that returns. The blood volume changes with each heartbeat, so the returned light changes too. An analog front end (AFE) is the chip that drives the LEDs and turns the tiny photodiode current into numbers.

The pulse signal is small, and finger movement can create a larger one. Light can also go directly from the LED to the photodiode inside the case. That light never enters the skin, so it carries no pulse. See [sensors and signals](/learn/sensors-and-signals).

### 3. Motion

An accelerometer measures acceleration, including gravity. It counts movement, and its signal also helps to remove motion noise from the pulse signal. Aura has only an accelerometer. An inertial measurement unit (IMU) adds a gyroscope, which measures rotation and uses more power.

### 4. Temperature

A digital sensor reports a number to the MCU over two wires. Reading that number is easy. The hard part is to make the sensor follow the skin and not the heat of the ring's own electronics. See [buses and datasheets](/learn/buses-and-datasheets) for the wires.

### 5. Power

A lithium cell gives a voltage that falls as it empties. A regulator turns it into a steady lower voltage, 1.8 V in Aura. A charger controls the current into the cell. A fuel gauge estimates the charge that remains.

Aura reserves space for an 18 mAh cell. To last 6 days, or 144 hours, the average current must be 18 / 144 = 0.125 mA. This is an ideal figure without losses. At a constant 5 mA the same cell is empty in 3.6 hours, so sleep current and short active periods decide the battery life. See [power and batteries](/learn/power-and-batteries).

### 6. Wireless charging

A coil in the dock makes a changing magnetic field. A coil in the ring turns that field back into current. Both sides are tuned to one frequency, which is 13.56 MHz here. Nearby metal changes the tuning and absorbs energy, so a metal ring makes the job harder. Aura adds a sheet of ferrite, a magnetic ceramic material that guides the field, and a break in the shell. See [radio and antennas](/learn/radio-and-antennas).

### 7. Antenna

Bluetooth uses radio waves near 2.4 GHz. Metal blocks or detunes them, and the body absorbs them. Aura puts a small chip antenna inside a titanium shell, and its [project page](https://heypcb.ai/ring) lists the antenna match as awaiting tuning. The Onion Ring uses the shell itself as the antenna. Its [simulated efficiency](https://github.com/oniondas/Onion-Ring) is -8.1 to -9.3 dB, which means that about 12% to 15% of the power is radiated. A decibel (dB) is a logarithmic way to write a ratio.

### 8. Flexible circuit board

A flex PCB is copper on a thin plastic film, so it can bend. Aura has one 4-layer board, 0.2 mm thick. It has 174 vias, which are plated holes that connect layers. Of these, 84 are microvias, which are very small holes made with a laser. Its copper tracks are as narrow as 0.0762 mm.

The board bends at a radius of 4.2 mm, which is 21 times its thickness. A tighter bend puts more strain on the copper and the solder joints. HeyPCB says that a specialist must verify these features. See [PCB design](/learn/pcb-design).

### 9. Enclosure

The case sets the size limit for everything else. It must fit the finger, keep water out, let light through and let radio through. Aura has a 0.4 mm titanium shell with one insulated break and a 0.3 mm epoxy window. In HeyPCB's model, the smallest gap between a part and the housing is 0.14 mm. A small error in the shell, the board or the assembly can use all of that. See [enclosures](/learn/enclosures).

## Parts and where to learn them

Use this table as an index. The [part names come from HeyPCB's design pages](https://heypcb.ai/ring/designs/aura/ring).

| Subsystem | Part in Aura | Chapter |
|---|---|---|
| MCU and radio | nRF54L15 | [Microcontrollers](/learn/microcontrollers-and-frameworks) |
| Pulse sensing | ADPD4101 front end, 2 x SFH 7016 LEDs, 3 x SFH 2704A photodiodes | [Sensors](/learn/sensors-and-signals) |
| Motion | BMA530 accelerometer | [Sensors](/learn/sensors-and-signals) |
| Temperature | TMP117, plus a thermistor (a resistor that changes with temperature) at the cell | [Sensors](/learn/sensors-and-signals) |
| Power | 18 mAh cell (not finally chosen), TPS62840 regulator, MAX17262H fuel gauge | [Power](/learn/power-and-batteries) |
| Wireless charging | PTX30W in the ring, PTX130W in the dock | [Radio](/learn/radio-and-antennas) |
| Antenna | Chip antenna | [Radio](/learn/radio-and-antennas) |
| Board | 4-layer flex | [PCB design](/learn/pcb-design) |
| Enclosure | Titanium shell, epoxy window | [Enclosures](/learn/enclosures) |

## Why a ring is not a first build

This site rates projects from 1 to 4. Level 1 means that you flash a finished board. Level 4 means a flexible board, very small parts, radio tuning or optics. A ring has all of these. The rating is our judgment, not an industry standard.

The parts are not the main problem. You can learn each subsystem alone. The problem is that a ring has no spare space, so one change affects the others:

- A larger cell gives more battery life, but it makes the ring thicker.
- A metal shell is strong, but it disturbs the antenna and the charging field.
- A brighter LED gives a better pulse signal, but it uses more of the 0.125 mA budget.

On a desk project you can add a wire, probe a signal or use a larger battery. In a sealed ring you can do none of these.

HeyPCB's [comparison with Oura](https://heypcb.ai/ring/designs/aura/ring) shows the result. It is HeyPCB's own reading of support pages, filings and teardowns, so treat it as a secondary source.

| Item | Oura Ring 4 | Oura Ring 5 | Aura |
|---|---|---|---|
| Width | 7.9 mm | 6.09 mm | 7.98 mm |
| Thickness | about 2.88 mm | 2.28 mm | 3.28 mm |
| Cell | 12 to 23 mAh | 7 to 12 mAh | 18 mAh |
| Battery life | 5 to 8 days | 6 to 9 days | not measured |

Aura is about 14% thicker than the Ring 4 and about 44% thicker than the Ring 5. A first design is usually larger than a mature product. The last row matters more. The Ring 5 has a smaller cell than the Ring 4 but a similar battery life, so cell size alone does not predict it. You must measure the current.

<div class="note danger">

**A lithium cell on a finger is a safety risk.** In 2025 a [swollen Samsung Galaxy Ring battery](https://9to5google.com/2025/09/29/swollen-galaxy-ring-battery/) trapped a wearer's finger. That was a finished product from a large company. Do not make a lithium-powered ring your first project, and do not wear an untested one. Start with projects that take power from USB.

</div>

## What the other open rings teach

### Onion Ring: write down how it can fail

The [Onion Ring](https://github.com/oniondas/Onion-Ring) is "simulation-verified" at revision E3. Its author reports that 24 of 25 automated checks pass. The open check is bending strain on parts near the battery. The board is rigid-flex: stiff sections hold the parts, and thin flexible sections join them.

The unit prices in its [parts list](https://github.com/oniondas/Onion-Ring/tree/main/hardware/bom) add up to about USD 174 per ring for prototypes and USD 64 at 1,000 units. Many of those lines are estimates, so use the totals only as a rough scale. The dock is extra.

Its most useful file is the [failure modes and effects analysis (FMEA)](https://github.com/oniondas/Onion-Ring/blob/main/docs/fmea.md). This table lists what can break, what the user would notice, what limits the damage and which test covers it. One row describes a partial short circuit that draws too little current to trip the battery protector. The simulated inner surface reaches 58 to 71 °C on a finger. The table admits that no hardware stops this fault. A design that states its open risks is easier to trust than one that lists only features.

### smart-ring: expect several revisions

The [smart-ring](https://github.com/josearruticuanda/smart-ring) project is less polished, but its electronics have worked on a bench. The author needed several board revisions to get the position of the optics right. The author reports that a filter made heart rate usable during movement. The filter uses the accelerometer as a noise reference. The enclosure, power measurement and wear test were still to do.

### Open Ring: one choice causes the next

[Open Ring](https://github.com/stawiski/open-ring) is an older design with a detailed [hardware article](https://interrupt.nordicsemi.com/blog/smart-ring-development-part-2). Three of its lessons apply to many small devices:

- The team chose sealed wireless charging because exposed contacts are hard to protect from sweat, water and static electricity.
- The vibration motor needed more start-up current than the 17 mAh cell could supply. The team added about 940 µF of capacitors, at a cost of about USD 5.
- Two microcontrollers made firmware updates more complex.

## What Aura says about agents

HeyPCB sells an AI tool for circuit board design. Its agent is called Inky, and the company says that it [picks parts, draws the schematic, routes the board and runs checks](https://github.com/HeyPCB). The company also has an [MCP server for coding agents](https://github.com/HeyPCB/heypcb-mcp), created in October 2026. Aura is therefore also a product demonstration.

No statement was found about how much of Aura the agent designed. Do not assume that an agent designed the ring. Do not assume the opposite either.

The general lesson is safer. An agent can work until the rule checks pass, but those checks do not know if the antenna is tuned or if light leaks inside the case. [Agents for hardware](/learn/agents-for-hardware) explains how to give an agent real measurements.

## A safer path to the same skills

You can learn most of what a ring needs without building a ring:

1. Buy a Colmi R02 ring for about USD 20. Read its data with the [Python client](https://github.com/tahnok/colmi_r02_client). You need no soldering. Sellers can change the chip without notice, so check compatibility first.
2. Connect a PPG sensor board to a development board. Write the pulse detector yourself.
3. Measure the current, then make the board sleep.
4. Design a simple 2-layer rigid board with one sensor.
5. Print a case for it.
6. Read the Aura and Onion Ring files again. Do not order them as a first build.

The [12-week plan](/plan) covers most of these skills with a desk device powered from USB.

<div class="note try">

**Solder a large version in the game.** In the Solder Bench project [Ring development board](/bench?level=ring) you solder a flat board with a radio module, a charger and a pulse sensor, and you choose the resistor that sets the charge current. A real ring is much smaller, uses a flexible board and is assembled by machine.

</div>

<div class="note try">

**Write your list of nine unknowns.** You need a browser and a text file. Do not run or order anything. Allow about 30 minutes.

1. Open the [Aura design page](https://heypcb.ai/ring/designs/aura/ring). Find the sentence that says what still needs prototype tests.
2. Open the [Onion Ring FMEA](https://github.com/oniondas/Onion-Ring/blob/main/docs/fmea.md). Read three rows that have severity 5.
3. Write the nine subsystem names in a text file.
4. Next to each name, write one thing that you do not understand yet. Make it a specific question, such as "Why does the coil need tuning?"
5. Save the file with today's date.

**Expected result:** nine questions, one for each subsystem. Return to the list in week 12 of the plan and answer them. Any question that you still cannot answer is a good next topic.

</div>

## Where to go deeper

- [Aura design-files page](https://heypcb.ai/ring/designs/aura/ring): short, with a clear list of what is not tested.
- [Onion Ring repository](https://github.com/oniondas/Onion-Ring): the most detailed look at how one person checks a design before building it.
- [Smart ring development, part 2](https://interrupt.nordicsemi.com/blog/smart-ring-development-part-2): explains the reasons for the hardware choices in Open Ring.
- [smart-ring repository](https://github.com/josearruticuanda/smart-ring): notes from hardware that has worked on a bench.
- [Assembling a smart ring by hand](https://www.androidcentral.com/wearables/i-assembled-a-smart-ring-by-hand-and-learned-how-they-work): shows how a commercial ring is put together and filled with epoxy.
