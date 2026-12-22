Checked: 2026-12-22

# The open-source "Oura ring clone" and the open wearables around it

## Short answer

The best match is **Aura Ring by HeyPCB**, released on 2026-12-21. News coverage calls it inspired by the Oura Ring 4, and one widely shared post calls it an Oura Ring clone. It is a published design with editable files. **It has not been built.** Its own [README](https://heypcb.ai/ring/source/aura-ring-heypcb.zip) says it has not been built, fitted to a person, or shown to work with a charger, and tells you to keep the battery disconnected.

If you heard that "a guy" made it, there is a second real candidate: **Onion Ring** by Shounak Das. Read both.

## Candidates, ranked

| Rank | Project | Who | Date | What it is | Evidence for the match |
|---|---|---|---|---|---|
| 1 | [Aura Ring](https://heypcb.ai/ring) | HeyPCB (a company). The board is published by [Justin Kim](https://heypcb.ai/world/b/843104ae94ac) | 2026-12-21 | Ring and charging case design files, MIT | [Coverage calls it an Oura clone](https://agihunt.info/p/1a29672c9daf2ac3eaf98551006) and [inspired by Oura Ring 4](https://www.newsbreak.com/news/5084197855792-this-open-source-smart-ring-is-inspired-by-the-oura-ring-4) |
| 2 | [Onion Ring](https://github.com/oniondas/Onion-Ring) | [Shounak Das](https://github.com/oniondas), one person | Repo created 2026-12-12 | Full design: board, firmware, CAD, web app. Simulation only | Recent, one developer, titanium ring. It does not present itself as an Oura clone |
| 3 | [open_oura](https://github.com/Th0rgal/open_oura) | Th0rgal | Active in December 2026 | Software that reads real Oura rings. Not a ring | Matches "open source Oura", not "clone" |
| 4 | [josearruticuanda/smart-ring](https://github.com/josearruticuanda/smart-ring) | One developer | Repo created September 2026 | A working flex-PCB ring on the bench, no case | One person, working hardware, no Oura branding |

UNVERIFIED: which of these you saw. The ranking is a judgment from the evidence above.

## Candidate 1: Aura Ring

### What is open

- A [design page with an animation](https://heypcb.ai/ring) and a [design-files page](https://heypcb.ai/ring/designs/aura/ring) with KiCad and STEP downloads (revision B.4).
- KiCad is a free program for circuit schematics and board layout. STEP is a standard 3D CAD file format.
- The [ring package](https://heypcb.ai/ring/source/aura-ring-heypcb.zip) contains the schematic, board, libraries, parts list, check scripts, 3D models and a small diagnostic program.
- The [charging dock](https://heypcb.ai/world/b/e57f7e722ee6) is published too.
- License: [MIT for HeyPCB's original design and code](https://heypcb.ai/ring/designs/aura/ring). KiCad library parts keep their own terms. No Oura design files or firmware are included.
- I found no GitHub repository for Aura in the [HeyPCB organization](https://github.com/HeyPCB). The files are on heypcb.ai.

### What is not there

- No assembled or tested unit. [Coil tuning, antenna matching, optical isolation and battery fit all need prototype tests](https://heypcb.ai/ring/designs/aura/ring). Fabrication is on hold until testing and supplier review.
- No product firmware. The included program is a [diagnostic that runs from RAM](https://heypcb.ai/ring/source/aura-ring-heypcb.zip) and reads sensor IDs, temperature and battery gauge registers. It does not do radio, charging or health tracking.
- No app, no price, no sale date ([AlexTech](https://www.alextech.ai/en/news/aura-opens-up-a-smart-ring-design-anyone-can-customize)).
- No published cost. UNVERIFIED: any cost figure for Aura.

### Hardware facts

All from the [ring page](https://heypcb.ai/ring) and [design notes](https://heypcb.ai/ring/designs/aura/ring) unless marked.

| Function | Part |
|---|---|
| MCU and Bluetooth LE | Nordic nRF54L15 |
| Optical front end (drives LEDs, reads light) | Analog Devices ADPD4101 |
| LEDs and photodiodes | 2 x SFH 7016 LEDs, 3 x SFH 2704A photodiodes |
| Motion | Bosch BMA530. This is an accelerometer only, not a full IMU with gyroscope |
| Skin temperature | TI TMP117, plus a thermistor at the battery |
| Fuel gauge | MAX17262H |
| Voltage regulator | TI TPS62840, 1.8 V |
| Wireless charging | Renesas PTX30W in the ring, PTX130W in the dock, 13.56 MHz |
| Battery | 18 mAh curved cell (space reserved, [cell not finally chosen](https://heypcb.ai/ring/source/aura-ring-heypcb.zip)) |

- **PCB type:** one flexible board (flex, not rigid-flex), 33.8 x 6.5 mm, 4 layers, 0.2 mm thick, 59 fitted parts, 174 vias, 4.2 mm bend radius.
- **Manufacturing difficulty:** the 174 vias include 84 laser microvias, and traces are 0.0762 mm. The designers say a specialist must verify these.
- **Enclosure:** a 0.4 mm titanium shell with one insulated break, and a clear epoxy window 0.3 mm thick over the sensors. Inner diameter 18.9 mm, width 7.98 mm, wall 3.28 mm.
- **Weight:** about 1.7 g according to [a secondary source](https://agihunt.info/p/1a29672c9daf2ac3eaf98551006). UNVERIFIED: the package's mass model says it has no total yet.

### Earlier boards

HeyPCB's first ring boards were [SensWear's boards](https://heypcb.ai/ring/designs/aura/ring), converted to KiCad. SensWear is a separate MIT-licensed research platform ([original Altium files](https://github.com/Sens-Wear/hardware), [KiCad conversion](https://github.com/HeyPCB/senswear-kicad)).

### Aura compared with Oura

HeyPCB publishes a [comparison table with its sources](https://heypcb.ai/ring/designs/aura/ring). It is HeyPCB's reading of support pages, FCC filings and teardowns, so treat it as secondary.

| Item | Oura Ring 4 | Oura Ring 5 | Aura |
|---|---|---|---|
| Processor | Infineon PSoC 63 | Ambiq Apollo3 Blue | Nordic nRF54L15 |
| Optical front end | MAX86178 | not public | ADPD4101 |
| Charging | inductive, 6.78 MHz | inductive, 6.78 MHz | 13.56 MHz |
| Width x thickness | 7.9 x about 2.88 mm | 6.09 x 2.28 mm | 7.98 x 3.28 mm |
| Cell | 12 to 23 mAh | 7 to 12 mAh | 18 mAh |
| Battery life | 5 to 8 days | 6 to 9 days | not measured |

The lesson: a first design is usually thicker than the commercial product, and battery life is unknown until you measure it.

### How agents are involved

HeyPCB sells an AI PCB design tool. Its agent is called Inky, and it has an [MCP server for Claude Code, Codex and Cursor](https://github.com/HeyPCB/heypcb-mcp) (repo created October 2026). The company says Inky [picks parts, draws the schematic, routes the board and runs checks](https://github.com/HeyPCB). Aura is therefore also a product demonstration. UNVERIFIED: how much of Aura an agent designed and how much people did. I found no statement about this.

## Candidate 2: Onion Ring

Source for this section: the [README](https://github.com/oniondas/Onion-Ring).

- **Who and when:** Shounak Das. A first-generation ring started in 2025 (nRF52832, MAX30102 optical sensor, ICM-42670-P IMU). Version 2 is a new design.
- **License:** hardware under CERN-OHL-P v2, software under MIT.
- **Status:** "simulation-verified" at revision E3. The author states that bench measurements come with the first build. 24 of 25 automated checks pass. The open one is bending strain on parts near the battery.
- **Chips:** nRF54LM20B MCU; ams OSRAM AS7058A front end (pulse, ECG, skin conductance); ST LIS2DUX12 accelerometer and Bosch BMI323 IMU; two MAX30208 temperature sensors; Nordic nPM1304 power chip; TI BQ29704 battery protector and a separate 55 degree C thermal cut-off; 64 Mbit flash; vibration motor; RGB light ring.
- **Battery and charging:** 27 mAh curved Grepow cell (19 mAh for small sizes); 13.56 MHz wireless charging through a hand-wound 3-turn coil.
- **PCB:** six-layer rigid-flex, about 59 mm long, KiCad 9. Rigid islands hold parts and thin flexible hinges connect them.
- **Enclosure:** grade 5 titanium, 8.0 mm wide, 3.2 mm thick. The shell is also the Bluetooth antenna and one ECG electrode.
- **Cost:** the [bill of materials](https://github.com/oniondas/Onion-Ring/tree/main/hardware/bom) adds up to about **USD 174 per ring for prototypes and USD 64 at 1,000 units** (my sum of unit price x quantity). The dock adds about USD 31 or USD 9. Many lines are marked "estimate", the PCB (USD 60) and assembly (USD 50) among them.

**What worked, in simulation:** antenna, charging coil, power and signal integrity, heat, and firmware running against emulated sensors over simulated Bluetooth. Heart-rate error on a public ring dataset was 8.25 bpm mean and 2.2 bpm median, and the set includes movement.

**What is not solved:** motion noise in the heart-rate signal; the bend problem near the battery; slow short circuits far from the thermal sensor; no physical build. The author asks for sponsors to pay for the first build.

The repo is a good study object because its [failure-mode table](https://github.com/oniondas/Onion-Ring/blob/main/docs/fmea.md) lists what can break and which test covers it.

## Two other references worth reading

**[josearruticuanda/smart-ring](https://github.com/josearruticuanda/smart-ring)** is smaller and has worked on a bench. Flex PCB, nRF52832, TI AFE4404 optical front end, ICM-42670 IMU, TMP117. MIT. The author reports:

- Electronics validated across several board revisions. Several revisions were needed to get the optics placement right.
- A motion filter that uses the accelerometer as a noise reference made heart rate usable during movement.
- At start-up the firmware sweeps LED current and amplifier gain to find a good signal level.
- SpO2 is not calibrated. Enclosure, power measurement and wear test are still to do.

**[Open Ring](https://github.com/stawiski/open-ring)** is an older, well-documented design (last push July 2025) with a [hardware design article](https://interrupt.nordicsemi.com/blog/smart-ring-development-part-2). Its lessons:

- Sealed wireless charging was chosen because exposed metal contacts are hard to protect from sweat, water and static electricity.
- A vibration motor needs more start-up current than a 17 mAh cell can supply. The team added about 940 uF of capacitors, at about USD 5.
- Two microcontrollers made firmware updates more complex.
- Put tall or stiff parts on rigid sections, not on the bending parts.

**Also in this group:** [OpenZilo](https://arxiv.org/abs/2611.03410) (November 2026 paper, ring for gesture input and robotics; [CAD under CERN-OHL-W](https://github.com/ziloai/OpenZilo-Hardware)), [tau-Ring](https://arxiv.org/html/2508.00778v1) (2025 research ring with pulse, temperature and motion), and [OmniRing](https://par.nsf.gov/servlets/purl/10491789) (Penn State).

## The ring as a teaching case

Each subsystem below has the idea, the ring example, and what to learn. The explanations of concepts are general background. The examples are sourced above.

### 1. Microcontroller and radio

- **Idea:** an MCU is a small computer on one chip, with kilobytes of RAM and no operating system like Linux. Here the Bluetooth radio is on the same chip.
- **Example:** Aura uses the nRF54L15. Onion Ring uses a larger sibling. Oura Ring 5 uses an Ambiq part.
- **Learn:** firmware, flashing and debugging through SWD pins, sleep modes, Bluetooth LE services and characteristics. Zephyr is the operating system you will see often.

### 2. PPG (optical pulse sensing)

- **Idea:** an LED shines into the skin and a photodiode measures the light that returns. Blood volume changes with each heartbeat, so the signal pulses. Red and infrared light together can estimate oxygen saturation. The "analog front end" (AFE) chip drives the LEDs, subtracts room light and converts the tiny photodiode current to numbers.
- **Example:** ADPD4101, AS7058A and AFE4404 are three different AFEs in three rings.
- **Hard part:** finger movement creates noise larger than the pulse. Light can also leak straight from LED to photodiode inside the case, which is why Aura lists optical isolation as untested.
- **Learn:** sampling, filtering, signal-to-noise ratio. This area is mostly software, so it suits you.

### 3. IMU and accelerometer

- **Idea:** an accelerometer measures acceleration, including gravity. An IMU adds a gyroscope, which measures rotation. The gyroscope uses more power.
- **Example:** Onion Ring keeps a small accelerometer always on and powers the 6-axis IMU only when needed.
- **Learn:** I2C and SPI (the two common wire protocols between chips), interrupts, power switching.

### 4. Temperature

- **Idea:** a digital sensor reports a number over I2C. The chip is easy. Good thermal contact with skin, and isolation from the heat of your own electronics, are the hard parts.
- **Example:** TMP117 in Aura, two MAX30208 in Onion Ring.
- **Learn:** read a datasheet, read a register.

### 5. Power: battery, charger, regulator, fuel gauge

- **Idea:** a lithium cell gives about 3 to 4.4 V. A regulator makes a steady lower voltage for the chips. A charger controls current and voltage. A protection circuit disconnects the cell on short circuit or wrong voltage. A fuel gauge estimates the remaining charge.
- **Example:** an 18 mAh cell must last days. 18 mAh over 6 days is an average of about 0.125 mA. This is simple arithmetic, and it is why sleep current controls the whole design.
- **Learn:** voltage, current, power, mAh budgets, how to measure current (a Nordic PPK2 is the tool the small-ring author names).
- **Safety:** a swollen Samsung Galaxy Ring battery [trapped a wearer's finger in 2025](https://9to5google.com/2025/09/29/swollen-galaxy-ring-battery/). Onion Ring has two independent protections for this reason. Do not make a lithium-powered ring your first project.

### 6. Wireless charging

- **Idea:** a coil in the dock creates a changing magnetic field, and a coil in the ring turns it back into current. Both sides must be tuned to the same frequency. Metal nearby absorbs energy.
- **Example:** Aura has a 5-turn flat coil in the ring, a 4-turn coil in a dock post, and a ferrite sheet. It has a break in the titanium shell. Open Ring used 6.78 MHz with coils made from PCB traces.
- **Learn:** inductance, resonance, matching. This is one of the hardest parts to get right without instruments.

### 7. Antenna

- **Idea:** 2.4 GHz Bluetooth is sensitive to metal and to the human body, which absorbs it.
- **Example:** Aura uses a chip antenna inside titanium and lists the match as "awaiting tuning". Onion Ring turns the shell into the antenna and reports simulated efficiency of about -8 to -9 dB, meaning most power is lost but enough for its pass line.
- **Learn:** treat RF as a specialist topic. For early projects, buy a pre-certified radio module.

### 8. Flex and rigid-flex PCBs

- **Idea:** a flex board is copper on thin polyimide film and can bend. Rigid-flex joins stiff sections and bendable sections in one board.
- **Example:** Aura is flex only. Onion Ring is rigid-flex, and its simulation flags cracked-solder risk where small parts sit on a bending strip.
- **Learn:** bend radius, layer count, and design rules from the factory. Start with a plain 2-layer rigid board. Microvias and 6-layer rigid-flex cost much more.

### 9. Enclosure and mechanics

- **Idea:** the case sets the size of everything else. It must fit the finger, seal against water, pass light and pass radio.
- **Options seen:** CNC titanium (Aura, Onion Ring), resin print for prototypes (Onion Ring's cost list), cast epoxy or resin over the electronics (Colmi, Aura's window). Commercial rings [inject epoxy under vacuum](https://www.androidcentral.com/wearables/i-assembled-a-smart-ring-by-hand-and-learned-how-they-work).
- **Learn:** CAD, STEP files, tolerances (parts are never exactly the drawn size), 3D printing.
- **Repair:** iFixit [had to cut open the Oura Ring 5](https://www.notebookcheck.net/Oura-Ring-5-teardown-reveals-ARM-chip-384-KB-RAM-and-impossible-repairs.1326712.0.html) (June 2026). Inside are a flexible board and a 10.2 mAh cell.

## Hackable devices you can buy

### Colmi R02 ring (the cheap entry point)

A Bluetooth ring that costs about USD 20 ([client README](https://github.com/tahnok/colmi_r02_client)).

- [atc1441/ATC_RF03_Ring](https://github.com/atc1441/ATC_RF03_Ring) (GPL-3.0, last push March 2025): chip findings, custom firmware, a browser tool that flashes over the air, and videos. Hardware: BlueX RF03 SoC, VC30F heart sensor, STK8321 accelerometer, 17 mAh cell.
- [tahnok/colmi_r02_client](https://github.com/tahnok/colmi_r02_client) (MIT): a Python client. Real-time heart rate and SpO2 and history logs work. Sleep and stress are not decoded. It also lists R06 and R10 as compatible.
- [Edge Impulse example](https://github.com/edgeimpulse/example-data-collection-colmi-r02): collect ring motion data to train a model.
- [Puxtril/colmi-docs](https://github.com/Puxtril/colmi-docs): protocol notes.

UNVERIFIED: that rings sold today still use the same chip. Sellers change parts without notice.

Why this is a good first step: you write code against real sensor data with no soldering.

### Your own Oura ring, without the app

[open_oura](https://github.com/Th0rgal/open_oura) (MIT) is a Rust toolkit that reads Oura Ring 3 and Ring 5 directly over Bluetooth (designed for 3, 4 and 5). Oura's proprietary scoring models are not included. A related tool, [RingKeeper](https://github.com/Bluecollarlabs/ringkeeper), requires a factory reset and leaving the Oura app, so read the warnings before you try it.

### Watches

| Project | What is open | Notes |
|---|---|---|
| [ZSWatch](https://github.com/ZSWatch/ZSWatch) | Hardware and firmware, GPL-3.0, Zephyr | A [USD 99 development kit](https://www.elecrow.com/zswatch-development-kit.html) uses the same chip and sensors in a larger form. Good for learning |
| [PineTime](https://pine64.org/devices/pinetime/) | Community firmware such as [InfiniTime](https://github.com/InfiniTimeOrg/InfiniTime) | [About USD 27 to 35](https://pine64.com/product/pinetime-smartwatch-sealed/). A [Pro model was announced in March 2026](https://pine64.org/2026/03/28/pinetime_march_2026/) with no confirmed price |
| [Pebble Time 2](https://repebble.com/watch) | [PebbleOS](https://github.com/coredevices/PebbleOS) (Apache-2.0) | [USD 225](https://techcrunch.com/2026/08/21/the-225-pebble-time-2-is-a-refreshingly-fun-smartwatch/). [Hardware is not open](https://spectrum.ieee.org/open-source-pebble-watch-ces) |
| [Watchy](https://github.com/sqfmi/Watchy) | MIT e-ink watch | ESP32 based. Last push August 2025 |
| [LilyGo T-Watch](https://github.com/Xinyuan-LilyGO/LilyGoLib) | Library, MIT | Active in December 2026 |

Core Devices also sells the [Pebble Index 01](https://techcrunch.com/2025/12/09/pebbles-founder-introduces-a-75-ai-smart-ring-for-recording-brief-notes-with-a-press-of-a-button), a USD 75 ring with one button and a microphone for voice notes, with open software. People connect it to agents, for example [this MCP bridge to Obsidian](https://github.com/jcrabapple/pebble-index-mcp).

### Open health sensors

- [OpenEarable 2](https://github.com/OpenEarable/open-earable-2): an ear-worn research platform with many sensors. Firmware was updated in December 2026. Check the license before reuse.
- [EmotiBit](https://github.com/EmotiBit/EmotiBit_Docs): a biosignal sensor module with good documentation.
- [SensWear](https://github.com/Sens-Wear/hardware): modular ring and wearable boards with separate sensor, haptic, touch and debug boards. [Launch coverage](https://embeddedcomputing.com/technology/open-source/sensera-launches-senswear-open-source-platform-for-smart-ring-and-wearable-device-development) (2026).

### Smart glasses

- [MentraOS](https://github.com/Mentra-Community/MentraOS) (Apache-2.0 on GitHub, very active): an operating system and TypeScript SDK for camera and display glasses. [Coverage](https://hackaday.com/2025/12/13/mentra-brings-open-smart-glasses-os-with-cross-compat). You write apps, not hardware. This is the easiest wearable for a software developer.
- [Brilliant Labs Frame](https://github.com/brilliantlabsAR/frame-codebase): published codebase for display glasses. Last push October 2025.

## Suggested path for a software developer (my judgment)

1. Buy a Colmi ring. Read its data with the Python client. Plot the pulse and motion signals.
2. Buy a development board with an nRF or ESP32 chip and a PPG breakout. Write the pulse detector yourself.
3. Measure the current draw and make it sleep.
4. Design a simple 2-layer rigid board with one sensor. An agent can help, but you must check the datasheet pinouts and footprints.
5. Design a printed case for it.
6. Read the Aura and Onion Ring files as advanced examples. Do not order them as a first build.

A rule for agent-designed hardware: passing DRC (layout rule check) and ERC (schematic rule check) means the files are consistent. It does not mean the device works. Aura reports zero errors and is still untested.

## Open questions

- Which project did you see? If it was a video or a post by one person, a link would settle it.
- Has anyone built an Aura board since the release? I found no report as of 2026-12-22.
- How much of Aura did HeyPCB's agent design?
- What does one Aura board cost to fabricate and assemble with its microvias? No figure is published.
- Will Onion Ring get funding and bench results?
- Do current Colmi R02 units still use the RF03 chip?
- Wearing a self-built radio device or lithium cell has safety and legal limits that I did not research.
