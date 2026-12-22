Checked: 2026-12-22

# PCB design and fabrication for a beginner (late 2026)

For a software developer with no electronics or manufacturing background. Prices, fees and tariffs change often. Treat every number as a snapshot and use the live quote before you pay.

## 1. Basic vocabulary

- **PCB** (printed circuit board): the board itself. **PCBA**: the board with parts soldered on.
- **Schematic**: the logical diagram of which pins connect to which.
- **Footprint**: the copper pad pattern on the board that a physical part is soldered to.
- **Layout**: placing footprints and drawing copper traces between them.
- **ERC / DRC**: electrical rule check (schematic) and design rule check (layout).
- **Gerber and drill files**: the manufacturing files the factory reads.
- **BOM** (bill of materials): the parts list. **CPL** (also "pick-and-place" or "positions" file): where each part goes and at what rotation.
- **SMD / SMT**: parts that sit on the surface. **THT**: parts with legs that go through holes.
- **Via**: a plated hole that connects copper on different layers.

## 2. Design tools

### KiCad (suggested default)

- Free and open source. The current major version is 10. [KiCad 10.0.0](https://www.kicad.org/blog/2026/03/Version-10.0.0-Released/) was released in March 2026. The latest point release found is [10.0.9, dated 2026-12-12](https://www.kicad.org/blog/2026/12/KiCad-10.0.9-Release/).
- New in version 10 ([release notes](https://www.kicad.org/blog/2026/03/Version-10.0.0-Released/)): design variants (one project, several BOMs), a graphical DRC rule editor, suggested fixes for DRC errors, time-domain track tuning, Windows dark mode, and importers for Allegro, PADS and gEDA.
- It has a command line tool, `kicad-cli`, which can run DRC and export manufacturing files ([KiCad 10 CLI reference](https://docs.kicad.org/10.0/en/cli/cli.pdf)). Project files are text. Both properties make KiCad practical to use with Git and with coding agents.

### EasyEDA Pro

- Browser and desktop tool in the same group of companies as JLCPCB and LCSC. Part selection is tied to the LCSC catalogue.
- The Pro edition is the one under active development. The Standard edition gets maintenance only ([Standard vs Pro](https://prodocs.easyeda.com/en/introduction/std-vs-pro/)).
- Agents can drive it through an API bridge. A [JLCPCB test with Claude Code](https://jlcpcb.com/blog/claude-code-pcb-design) produced a two-layer, 47-part board: the agent placed the schematic, checked the netlist, placed footprints, and routed with the external tool Freerouting. It could not see the layout, the API returned DRC error counts without locations, and several items were still open at the end. The article says a passing DRC does not show that a board is correct. It also warns that the bridge had no authentication in the tested version. This is a vendor article.

**Suggestion (opinion):** learn KiCad. It is not tied to one factory, and most open boards you will study use it. Try EasyEDA Pro if you want the shortest path from a JLCPCB part to an ordered board.

## 3. Workflow from idea to assembled board

1. **Write requirements.** Power source, voltage, connectors, sensors, board size, enclosure.
2. **Choose parts first.** Check stock and price at [LCSC](https://www.lcsc.com/) / JLCPCB. Read each datasheet, especially the "typical application circuit".
3. **Schematic.** Copy the manufacturer's reference circuit. Run ERC.
4. **Assign footprints.** Compare each one with the datasheet drawing: pin numbers, pin 1, dimensions.
5. **Layout.** Set the factory's design rules first. Place connectors and mechanical items, then the main chip, then its capacitors close to its power pins. Route. Add a ground plane (a large copper area connected to ground).
6. **DRC**, including the schematic-to-board parity check.
7. **Review.** Look at the 3D view. Print the board at 1:1 on paper and put real parts on it. Ask an agent and a human to review.
8. **Export** Gerbers and drill files. For assembly, also export BOM and CPL. In KiCad, the [Fabrication Toolkit plugin](https://github.com/bennymeg/Fabrication-Toolkit) makes JLCPCB-format files and reads the LCSC part number from a symbol field.
9. **Order.** Check the Gerber preview and the assembly placement preview. Rotation errors are visible there.
10. **Bring up** (section 9).

## 4. Where to order

| Fab | Where | Price signal | Minimum | Notes |
|---|---|---|---|---|
| JLCPCB | China | 1-2 layer [from $2 for 5](https://jlcpcb.com/) | 5 | Cheapest entry, large assembly parts library |
| PCBWay | China | Quote-based; get your own quote | 5 (UNVERIFIED) | Also does assembly; reported as dearer than JLCPCB for simple boards in a [competitor's comparison](https://www.nextpcb.com/blog/jlcpcb-vs-pcbway-vs-nextpcb-comparison-2026) |
| NextPCB | China | Quote-based (no price verified) | 5 (UNVERIFIED) | Same type of service |
| AISLER | Germany | [from EUR 14.20](https://aisler.net/products/boards?lang=en-US) | 3, in multiples of 3 | Free standard shipping, electrically tested, no import step for EU buyers |
| OSH Park | US | [$5 per square inch for 3 copies](https://docs.oshpark.com/services/two-layer/) (2-layer); [$10 for 4-layer](https://docs.oshpark.com/services/four-layer) | 3 | Purple, gold finish, ships in 9-12 calendar days |

- JLCPCB's $2 figure is a promotional entry price for small boards. One source says it now requires the vendor's desktop app (UNVERIFIED). A price check dated 2026-11-04 found [$4.00 for five 2-layer 100 x 100 mm boards, plus $7.04 shipping to Germany](https://protoship.dev/compare/order-pcb-yourself-or-have-it-built).
- The same page found AISLER at EUR 40.50 for three boards of that size including VAT.
- JLCPCB announced FR4 price changes during 2026 ([FR4 notice](https://jlcpcb.com/news/jlcpcb-fr4-pcb-price-adjustment-august2026), [August notice](https://jlcpcb.com/news/pcb-lead-time-and-price-adjustment-august2026)).

## 5. Assembly at JLCPCB

You can have the factory solder most parts. This is the usual way to avoid hand-soldering very small components.

### Part classes ([JLCPCB FAQ](https://jlcpcb.com/help/article/pcb-assembly-faqs))

- **Basic**: common resistors, capacitors and so on that stay loaded on the machines. No loading fee on Economic assembly. The FAQ cites 698 types.
- **Preferred Extended**: loaded by hand, but the loading fee is waived on Economic assembly.
- **Extended**: everything else. A loading fee applies per part type (not per piece).

**Design consequence:** choose Basic or Preferred resistors and capacitors. Reuse values. Ten different extended parts cost about $31 in fees before you buy any part.

### Fees ([price page](https://jlcpcb.com/help/article/pcb-assembly-price), USD)

| Item | Economic | Standard |
|---|---|---|
| Setup | 8.18 | 25.56 one side / 51.12 two sides |
| Stencil | 1.53 | 8.21 / 16.42 |
| Feeder loading, per part type | 3.07 (extended) | 1.53 (basic and extended) |
| SMT placement, per joint | 0.0016 | 0.0016 |
| Hand-soldering labour (through-hole), per order | 3.58 | 3.58 |

The page also lists per-joint charges for manual and "pre-reflow" soldering and several surcharges. Read it before you order.

### Economic constraints ([capability page](https://jlcpcb.com/capabilities/pcb-assembly-capabilities))

- One side only. Put all SMD parts on the top.
- 2, 4 or 6 layers; 0.8 to 1.6 mm thick; limited colours; HASL or ENIG finish.
- 2 to 50 boards. You can fabricate 5 and assemble only 2.
- Smallest package 0402; IC pin pitch down to 0.4 mm; BGA down to 0.5 mm.
- Build time 1 to 3 days.

For parts that JLCPCB does not stock, there is a [pre-order service](https://jlcpcb.com/help/article/what-is-jlcpcb-parts-pre-order-service) and consigned parts. **LCSC** is the related component distributor. Its free-shipping thresholds are [time-limited promotions](https://www.lcsc.com/blog/free-shipping-at-lcsc/), so check at checkout.

## 6. Physical board concepts

### Layer stackups

- **2-layer**: copper on top and bottom of an FR4 (fibreglass-epoxy) core, normally 1.6 mm total. Enough for most first boards. Example numbers: [OSH Park 2-layer](https://docs.oshpark.com/services/two-layer/) uses 35 um copper on a 1.524 mm core.
- **4-layer**: signal, ground, power, signal is a common arrangement. The solid ground layer directly under the signals makes routing easier and reduces noise. Use it for radio, USB with a dense chip, or when 2-layer routing gets difficult.
- JLCPCB's [JLC04161H-7628 stackup](https://jlcpcb.com/impedance): 0.035 mm outer copper, 0.2104 mm prepreg, 0.0152 mm inner copper, 1.065 mm core, then mirrored. Dielectric constant 4.4 (prepreg) and 4.6 (core). You need these values only for controlled impedance, which means traces sized for fast signals (USB, RF).
- Economic assembly uses the [standard stackup only](https://jlcpcb.com/capabilities/pcb-assembly-capabilities).

### Design rules

Factory limits and suggested beginner values. The beginner column is my recommendation, not a factory rule.

| Rule | [JLCPCB limit](https://jlcpcb.com/capabilities/pcb-capabilities) | [OSH Park limit](https://docs.oshpark.com/services/two-layer/) | Suggested first board |
|---|---|---|---|
| Trace / space | 0.10 mm (1-2 layer, 1 oz) | 0.152 mm | 0.2 mm or more |
| Drill | 0.15 mm | 0.254 mm | 0.3 mm via hole, 0.6 mm via diameter |
| Annular ring (copper around a hole), 2-layer through-hole | 0.18 mm min, 0.25 mm recommended | 0.127 mm | 0.25 mm |
| Copper to board edge | 0.2 mm (routed), 0.4 mm (V-cut) | 0.381 mm | 0.5 mm |

- Do not design at the factory minimum unless a part forces it.
- Power traces must be wider than signal traces. KiCad's calculator tool gives a width for a given current.
- **Surface finish**: HASL is a solder coating and is cheap. ENIG is gold over nickel, flatter and better for fine-pitch parts.

## 7. Common first-board mistakes

Footprint and pin 1 errors are a main cause of first-run failures ([Altium](https://resources.altium.com/p/diabolical-footprint-mistakes-and-how-avoid-them-altiumlive-2022), [Elektor](https://www.elektormagazine.com/index.php/articles/error-analysis-triple-check-footprints-twice)). Check these:

- Footprint does not match the datasheet: wrong package variant, mirrored pinout, pin 1 reversed.
- Wrong rotation in the assembly file. Check polarized parts (diodes, LEDs, ICs) in the placement preview.
- Connector mirrored, or too far from the board edge for the cable to fit.
- UART TX connected to TX. TX must go to the other device's RX.
- USB-C device without **its own 5.1 kOhm resistor from each of CC1 and CC2 to ground** ([Espressif forum](https://esp32.com/viewtopic.php?p=152085), and the USB Type-C convention). Without them, a C-to-C cable supplies no power.
- Missing decoupling capacitors (small capacitors next to each chip power pin that supply short current peaks).
- Regulator too small. For ESP32-S3, Espressif asks for a [3.3 V supply of at least 500 mA](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html).
- Boot and reset pins left floating. On ESP32-S3 the strapping pins (read at reset to select a mode) are GPIO0, GPIO3, GPIO45 and GPIO46. CHIP_PU needs an RC network, typically 10 kOhm and 1 uF ([checklist](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html)).
- No way to program or measure: no debug header, no test points.
- Antenna area covered with copper or metal.
- Mounting holes and part heights not checked against the enclosure.

**For a first board:** use a pre-certified radio module (for example an ESP32 module), not a bare radio chip. Crystal tuning and antenna matching are then already done. Compare the bare-chip requirements in the same Espressif checklist.

## 8. Soldering it yourself: stencil and hot plate

1. Order a stainless **stencil** with the boards (JLCPCB advertises them [from $3](https://jlcpcb.com/); AISLER offers them [as an option](https://aisler.net/products/boards?lang=en-US)).
2. Tape the board in place, align the stencil, pull **solder paste** across once with a flat card, lift straight up.
3. Place parts with tweezers.
4. Heat on a hot plate until all paste turns shiny and liquid, then stop heating. Let it cool without moving it.
5. Inspect under magnification. Remove solder bridges with flux and braid.

Paste types:

- **Sn42Bi58** (low temperature): melts at about 138 C, typical peak 165-180 C ([guide](https://jlcpcb.com/blog/low-temperature-solder-paste-sn-bi-guide)). Gentle, but the joints are more brittle.
- **SAC305** (standard lead-free): liquid at about 217 C, typical peak about 235-250 C ([guide](https://jlcpcb.com/blog/solder-melting-point-guide)).

Follow the paste datasheet. A general description of the method is in [JLCPCB's hot plate article](https://jlcpcb.com/blog/how-to-master-pcb-reflow-soldering). Safety: heat-proof surface, ventilation, never unattended, wash hands after paste. Do not reflow batteries.

A hot plate works for one-sided boards. A hot air station is the tool for rework.

## 9. Bring-up procedure

Bring-up means the first power-on and checks of a new board. This is general practice, not a formal standard.

1. **No power.** Inspect for bridges, missing parts and rotation.
2. **Multimeter continuity.** Check that each power rail is not shorted to ground.
3. **Power with a current limit.** Use a bench supply set to the input voltage and a low limit (for example 100 mA; a radio transmitting needs more).
4. **Watch current and heat.** If the limit trips or a part gets hot, remove power.
5. **Measure every rail** with the multimeter.
6. **Connect the programmer or USB.** Read the chip ID before writing your own firmware.
7. **Test one block at a time** with small programs: LED, button, I2C scan, sensor, radio.
8. **Record** each fault and fix, then update the schematic for revision 2.

Design for this: test points on each rail, a power LED, and a removable link (0 Ohm resistor or solder jumper) after the regulator so that you can test the supply alone ([test point guidance](https://resources.altium.com/p/avoid-first-pass-perils-prototyping-runs-your-electronics)). A multimeter can miss very short voltage drops; an oscilloscope shows them.

**Agent use:** good for reading datasheets, reviewing the schematic against a checklist, writing test firmware and running `kicad-cli`. Verify pin numbers and footprints yourself.

## 10. Shipping, customs and tariffs

### EU

- Since **1 July 2026** the duty-free limit for parcels up to EUR 150 is gone. A temporary **EUR 3 duty applies per tariff classification**, not per piece. Five identical items cost EUR 3; items in two classifications cost EUR 6 ([European Commission](https://commission.europa.eu/news-and-media/news/ensuring-fairness-and-safety-eur3-customs-duty-low-value-parcels-2026-06-29_en)). It runs until 1 July 2028 ([guidance](https://taxation-customs.ec.europa.eu/news/guidance-and-legal-text-temporary-flat-fee-low-value-imports-which-will-apply-until-1-july-2028-2026-06-08_en)).
- Import VAT applies as before.
- Since **1 November 2026** there is also a **EUR 2 handling fee per declaration line** on consumer distance sales ([JLCPCB EU FAQ](https://jlcpcb.com/help/article/eu-customs-reform-faq)). Some countries add national fees.
- Carriers can charge a **disbursement fee** for advancing duty and tax. JLCPCB lists, for France, DHL at a minimum of EUR 16.67. This fee can be far larger than the boards. Compare shipping methods at checkout ([same FAQ](https://jlcpcb.com/help/article/eu-customs-reform-faq)).
- Business buyers pay the normal tariff rate instead of the flat duty.
- AISLER ships from inside the EU, so none of the import charges apply for EU buyers.

### US

- **De minimis** (duty-free entry under $800) remains suspended ([CBP bulletin, July 2026](https://www.cbp.gov/sites/default/files/2026-07/260708_bulletin_vol_60_no_18.pdf)). Small parcels from China pay duty.
- The tariff layers changed several times in 2026. The IEEPA tariffs ended in February, a 10% temporary surcharge (Section 122) [expired on 24 July](https://www.hklaw.com/en/insights/publications/2026/07/and-the-tariff-beat-goes-on), and new Section 301 tariffs of 10-12.5% started the same day. The older China-specific Section 301 tariffs remain.
- For bare PCBs (HTS 8534), secondary sources mostly give **about 37.5% in total** (0% base + 25% + 12.5%) ([example](https://www.tariffstool.com/tariffs-on-electronics-from-china)). UNVERIFIED against the official tariff schedule. Assembled boards can fall under other codes with other rates.
- JLCPCB collects duty in advance on **DDP** ("delivered duty paid") shipping. US individual orders under $800 are DDP only. Its [US tariff FAQ](https://jlcpcb.com/help/article/us-tariff-policy-faq) gives a range of about 35% to 92.5%, still mentions the expired surcharge, and elsewhere mentions 175%. Use the amount shown at checkout.
- A user's [April 2026 EEVblog post](https://www.eevblog.com/forum/manufacture/jlc-tarriffs-etc-to-us/) reports $479 customs on a $2,155 order of 50 assembled boards. It predates the July changes.
- OSH Park manufactures in the US.

## 11. Example costs for 5 boards

### Bare boards

| Case | Cost | Source |
|---|---|---|
| JLCPCB, 5 x 100 x 100 mm, to Germany | $4.00 + $7.04 shipping, before VAT, duty and fees | [Checked 2026-11-04](https://protoship.dev/compare/order-pcb-yourself-or-have-it-built) |
| AISLER, 3 x 100 x 100 mm (6 boards = two sets) | EUR 40.50 per set incl. VAT, free shipping | same |
| OSH Park, 6 boards of 50 x 50 mm (two sets of 3; 3.88 sq in each) | about $39 | my arithmetic from the [$5 rate](https://docs.oshpark.com/services/two-layer/) |

### Assembled, JLCPCB Economic (worked estimate, my arithmetic)

Assumptions: 5 small 2-layer boards, 8 extended part types, 150 joints per board, parts $5 per board.

| Item | USD |
|---|---|
| Boards | about 4 |
| Setup | 8.18 |
| Stencil | 1.53 |
| 8 extended types x 3.07 | 24.56 |
| Placement, 750 joints x 0.0016 | 1.20 |
| Parts | 25.00 |
| **Subtotal** | **about 64** |

Add shipping, VAT or tariffs, and carrier fees. Minor per-joint or confirmation charges can also apply. With no extended parts, the subtotal falls to about $40.

Outside reports vary widely. An [April 2026 blog](https://dilder.dev/blog/pcb-fab-pricing-research/) estimates $35-50 for 5 simple assembled boards. A [tool's quote](https://github.com/Team-Micras/jlcpick/pull/5) for a 4-layer 50 x 90 mm board with 39 extended parts was about $371. Part count and part choice drive the price.

**Budget for a first project (opinion):** $60-150 per revision, and plan for two or three revisions.

## 12. Open boards to study

| Board | Why study it |
|---|---|
| [Raspberry Pi "Hardware design with RP2350"](https://pip-assets.raspberrypi.com/categories/1214-rp2350/documents/RP-008280-DS-2-hardware-design-with-rp2350.pdf) | Official minimal KiCad design with each decision explained. Best first study |
| [Olimex RP2350-PICO2](https://www.cnx-software.com/2025/09/29/olimex-rp2350-pico2-open-hardware-boards-expose-all-48-gpios-for-breadboard-prototyping/) | Open KiCad files for a real commercial dev board |
| [Watchy](https://github.com/sqfmi/Watchy) | ESP32 e-paper watch: battery, display, buttons, enclosure in one small product |
| [MNT Reform](https://kicad.org/made-with-kicad/page/4) | Open laptop with several KiCad boards. A later, advanced study |

Method: open the schematic, explain each component's purpose (ask an agent, then check the datasheet), then compare the layout with the schematic. Check each project's licence before reuse.

## 13. Suggested learning order

1. Buy a dev board, multimeter, soldering iron and breadboard. Learn voltage, current, resistance, pull-ups.
2. KiCad tutorial: an LED board. Do not rely on autorouting.
3. Study the RP2350 minimal design.
4. First order: a simple carrier board for a ready-made module, bare boards, hand-soldered.
5. Second: the same with JLCPCB assembly and SMD parts.
6. Third: chip-down design (the microcontroller directly on your board), 4 layers if needed.

## Open questions

- Which country will the boards ship to? This decides whether AISLER/OSH Park or a China fab is sensible.
- Exact US duty on assembled boards from China after July 2026: needs a check of the HTS schedule and a live checkout quote.
- Whether the EUR 2 handling fee applies to a specific JLCPCB shipping method (the vendor FAQ lists exceptions).
- JLCPCB's current $2 offer terms (website versus desktop app).
- Current PCBWay and NextPCB prices for 5 boards: not verified, get live quotes.
- Loading fee discrepancy: the FAQ says $3 per extended part, the price page says $3.07; one JLCPCB page also shows $1.53.
- Whether the Fabrication Toolkit plugin is fully current with KiCad 10.0.9.
- Radio certification (FCC, CE/RED) if a design is ever sold: not covered here.
