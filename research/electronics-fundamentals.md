Checked: 2026-12-22

# Electronics fundamentals for software developers

Scope: the ideas you need to build small battery or USB powered boards around a 3.3 V microcontroller. Examples use the ESP32-C6 where a real chip is needed. Numbers marked "assumed" are round values chosen for arithmetic, not specifications. Claims marked UNVERIFIED come from background knowledge and were not checked against an opened source. Links to SparkFun, TI and other tutorials were checked for a successful response on the date above; only some were read in full.

## Suggested order

1. Voltage, current, resistance, power, ground.
2. Digital pins: logic levels, pull-ups, dividers, level shifting.
3. Capacitors: decoupling and RC.
4. Switching loads: diodes and MOSFETs.
5. Power: regulators and batteries.
6. Buses, ADC, PWM.
7. Impedance, antennas, ESD (needed when you lay out your own PCB).

Datasheet and schematic reading run through all of these.

## 1. Voltage, current, resistance, power

**Explanation.** Voltage is the potential difference between two points. It is always measured between two points. Current is the rate of charge flow through a path. For a resistor, V = I x R. Power turned into heat or work is P = V x I, which for a resistor is also I²R or V²/R. A load draws the current it needs; a supply's current rating is the most it can deliver, not what it forces in.

**Example.** A red LED on a 3.3 V pin. Assume the LED drops 2.0 V and you want 5 mA. The resistor takes the other 1.3 V, so R = 1.3 / 0.005 = 260 ohm. Use the standard 270 ohm. Resistor power is 1.3 V x 4.8 mA, about 6 mW.

**Common mistake.** Treating an LED like a resistor and connecting it with no series resistor. LED current rises very steeply with voltage.

**Best free resource.** [SparkFun: Voltage, Current, Resistance, and Ohm's Law](https://learn.sparkfun.com/tutorials/voltage-current-resistance-and-ohms-law). For measuring: [How to use a multimeter](https://learn.sparkfun.com/tutorials/how-to-use-a-multimeter).

## 2. Ground and return paths

**Explanation.** Ground is the node you choose as the 0 V reference. It is also a physical conductor that carries current back to the source. All current flows in loops. Two boards that exchange a single-wire signal need a shared ground, or the receiver has no reference. On a PCB, fast signal return current flows in the plane next to the trace. A gap in that plane forces a detour and a larger loop, which radiates and picks up noise. TI's layout guidance says [not to route signals over a gap and to keep return loops small](https://web.pa.msu.edu/hep/atlas/l1calo/reference/other/high_speed_routing_references/ti_high_speed_layout_guide.pdf) (mirror of a TI report, seen as a search summary).

**Example.** Assume a motor draws 1 A and shares 0.1 ohm of ground wire with a sensor. The sensor's ground rises by 0.1 V whenever the motor runs. On an analog reading over a 3.3 V range, that is a 3% error.

**Common mistake.** Connecting only the signal wire between two boards. The second common one is cutting the ground plane into pieces on a first PCB.

**Best free resource.** [Ultimate Electronics, section 2.5 Ground](https://ultimateelectronicsbook.com/).

## 3. Pull-up and pull-down resistors

**Explanation.** A digital input that nothing drives is floating and can read either value. A resistor to the supply (pull-up) or to ground (pull-down) sets the default, and is weak enough that a switch or chip can override it. Open-drain outputs, used by I2C, can only pull low, so a pull-up is what creates the high level.

**Example.** Button to ground with a 10 kohm pull-up on 3.3 V: pressing it draws 0.33 mA. The ESP32-C6 also has [internal pulls of about 45 kohm](https://documentation.espressif.com/esp32-c6_datasheet_en.pdf) (datasheet v1.6, table 5-4), which are enough for many buttons.

**Common mistake.** Ignoring boot strapping pins. On the ESP32-C6, [GPIO8, GPIO9, GPIO15, MTMS and MTDI are sampled at reset](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32c6/schematic-checklist.html). Something that holds GPIO9 low makes the board enter download mode instead of running your code.

**Best free resource.** [SparkFun: Pull-up Resistors](https://learn.sparkfun.com/tutorials/pull-up-resistors).

## 4. Voltage dividers

**Explanation.** Two resistors in series split a voltage: Vout = Vin x R2 / (R1 + R2), where R2 is the lower resistor. This holds only if the load draws little current compared with the divider.

**Example.** Battery monitoring: 1 Mohm over 1 Mohm turns 4.2 V into 2.1 V and drains 2.1 microamps all the time. An ADC input behind such large resistors can read low or noisy; adding about 0.1 microfarad from the tap to ground is a usual fix (UNVERIFIED for any specific chip).

**Common mistake.** Using a divider as a power supply. A 5 V to 3.3 V divider cannot run a microcontroller, because the load changes the ratio and the output collapses.

**Best free resource.** [SparkFun: Voltage Dividers](https://learn.sparkfun.com/tutorials/voltage-dividers).

## 5. Logic levels and level shifting

**Explanation.** A chip defines which input voltages count as low and high, and what its outputs guarantee. On the ESP32-C6, [input high needs at least 0.75 x VDD, input low is at most 0.25 x VDD, and the input maximum is VDD + 0.3 V](https://documentation.espressif.com/esp32-c6_datasheet_en.pdf). At 3.3 V that is 2.48 V, 0.83 V and 3.6 V. So its pins are not 5 V tolerant. Classic 5 V TTL inputs accept [2.0 V as high](https://learn.sparkfun.com/tutorials/logic-levels/all), so a 3.3 V output can drive them. Many 5 V CMOS inputs need a higher level (often 0.7 x 5 = 3.5 V, UNVERIFIED per part), so check.

**Options.** One direction, 5 V to 3.3 V: a divider, for example [1 kohm and 2 kohm](https://learn.sparkfun.com/tutorials/logic-levels/all) gives 3.33 V. Bidirectional open-drain (I2C): a MOSFET shifter as in [AN10441](https://www.mouser.com/pdfDocs/AN10441.pdf), sold ready made as [Adafruit's BSS138 board](https://www.adafruit.com/product/757). Fast push-pull signals: a level translator chip.

**Common mistake.** Using the BSS138 board for fast SPI. Its edges rise through resistors and become too slow (general rule, UNVERIFIED speed limit).

**Best free resource.** [SparkFun: Logic Levels](https://learn.sparkfun.com/tutorials/logic-levels).

## 6. Capacitors, decoupling and RC time constants

**Explanation.** A capacitor stores charge; I = C x dV/dt. Its voltage cannot jump. A decoupling (bypass) capacitor next to a chip supplies brief current spikes that the distant regulator cannot deliver quickly through trace inductance. Small ceramics handle fast spikes and larger capacitors handle slower ones. [Analog Devices' guidance](https://www.analog.com/en/resources/analog-dialogue/studentzone/studentzone-may-2017.html) is to keep the fast capacitor close to the pin with a short, low-inductance path to ground.

**Numbers.** Assume a 100 mA spike lasting 10 ns. An ideal 0.1 microfarad capacitor sags by I x t / C = 10 mV. Now assume 5 nH of connection inductance and a 1 ns edge: V = L x dI/dt = 0.5 V. Placement matters more than the exact capacitance.

For the ESP32-C6, Espressif asks for [0.1 microfarad at the digital supply pins, at least 10 microfarad at the power entrance, and a supply able to give 500 mA](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32c6/schematic-checklist.html). Radio transmit [peaks reach 354 mA](https://documentation.espressif.com/esp32-c6_datasheet_en.pdf).

**RC.** The time constant is R x C; after one constant a step reaches 63%. The recommended reset delay on the C6 is [10 kohm and 1 microfarad](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32c6/schematic-checklist.html): 10 ms. Reaching 75% of the supply takes 1.39 constants, about 14 ms. A button debounce filter is the same circuit.

**Common mistake.** Omitting decoupling capacitors, or placing them far from the pin. The result is random resets, often when Wi-Fi transmits. A second one: ceramic capacitors lose capacitance under DC voltage, so a small 10 microfarad part may deliver much less (UNVERIFIED magnitude; read the maker's DC bias curve).

**Best free resource.** [SparkFun: Capacitors](https://learn.sparkfun.com/tutorials/capacitors), then the Analog Devices [decoupling article, part 2](https://www.analog.com/en/resources/analog-dialogue/studentzone/studentzone-april-2017.html).

## 7. Diodes

**Explanation.** A diode conducts mainly one way and drops some voltage while doing it (roughly 0.6 to 0.7 V for silicon, less for Schottky; UNVERIFIED typical values). Uses: reverse polarity protection, flyback clamping, LEDs, and ESD clamps (TVS diodes).

**Example.** Assume a Schottky with 0.3 V drop in series with a 5 V input at 500 mA: you lose 0.15 W and the circuit sees 4.7 V.

**Common mistake.** Switching a motor, relay or solenoid with no flyback diode. The coil tries to keep current flowing when switched off and produces a voltage spike. The diode goes across the coil, [cathode toward the positive supply](https://makerselectronics.com/2026/11/04/mosfet-as-a-switch-logic-level-gate-drive/).

**Best free resource.** [SparkFun: Diodes](https://learn.sparkfun.com/tutorials/diodes).

## 8. MOSFETs as switches

**Explanation.** For an N-channel MOSFET used on the low side, the load sits between supply and drain, the source goes to ground, and the gate voltage relative to source turns it on. The gate behaves like a capacitor and draws almost no steady current. Gate threshold voltage is where the part barely starts to conduct, not where it is fully on. Datasheet RDS(on) is often [specified at about 10 V gate drive](https://makerselectronics.com/2026/11/04/mosfet-as-a-switch-logic-level-gate-drive/), so look for a value at 2.5 V or 3.3 V.

**Example.** Assume 1 A and 50 milliohm at your gate voltage: loss is I²R = 50 mW and the drop is 50 mV.

**Common mistake.** Picking a part that is not logic level (the Arduino-era IRF parts are a frequent trap), or leaving the gate floating during boot. Add a pull-down of about 10 to 100 kohm.

**Best free resource.** [Digi-Key forum: choosing a MOSFET for 3.3 V logic](https://forum.digikey.com/t/guide-to-selecting-and-controlling-a-mosfet-for-3-3-vdc-logic-applications/42606).

## 9. Regulators: LDO and buck

**Explanation.** A linear regulator (LDO) drops the extra voltage as heat, so its efficiency is at most Vout / Vin. It is simple and quiet. It needs a minimum difference between input and output, called dropout; TI's example part has [350 mV at 1 A](https://www.ti.com/lit/pdf/slva079). A buck converter switches an inductor to step voltage down with much less loss, at the cost of more parts, ripple and layout care. See TI's [buck power stage calculation](https://www.ti.com/lit/pdf/slva477).

**Example.** 5 V to 3.3 V at 350 mA. LDO: heat is (5 - 3.3) x 0.35 = 0.6 W; efficiency 66%. Assume a small package at 100 C per watt: a 60 C rise. Buck at an assumed 90%: about 0.13 W of heat. From 12 V the LDO would dissipate 3 W, which a small package cannot handle.

**Common mistake.** Checking only the current rating of an LDO and not the heat. Also ignoring the required output capacitor type, and ignoring dropout when powering 3.3 V from a Li-ion cell that falls toward 3.0 V.

**Best free resource.** [TI: LDO terms and definitions](https://www.ti.com/lit/pdf/slva079) (1999, the concepts still apply).

## 10. ADC and PWM

**Explanation.** An ADC turns a voltage into a number. A 12-bit ADC has 4096 codes. Resolution is not accuracy. PWM switches a pin fully on and off; the duty cycle sets the average. A motor or your eye does the averaging, or an RC filter does.

**Example.** Over 3.3 V, one 12-bit step is about 0.8 mV. The ESP32-C6 datasheet lists [calibrated error of plus or minus 40 mV on the widest range (0 to 3300 mV) and 12 mV on the narrowest (0 to 1000 mV)](https://documentation.espressif.com/esp32-c6_datasheet_en.pdf). For PWM, 25% duty on 3.3 V averages 0.83 V.

**Common mistake.** Trusting all 12 bits and skipping calibration (see [ESP-IDF ADC docs](https://docs.espressif.com/projects/esp-idf/en/latest/esp32c6/api-reference/peripherals/adc_oneshot.html)). For PWM, driving a motor directly from a pin.

**Best free resource.** SparkFun: [ADC](https://learn.sparkfun.com/tutorials/analog-to-digital-conversion) and [PWM](https://learn.sparkfun.com/tutorials/pulse-width-modulation).

## 11. Buses: UART, I2C, SPI, USB

| Bus | Wires (plus ground) | Use | Rough payload rate |
|---|---|---|---|
| UART | TX, RX | logs, GPS, modems | 115200 baud 8N1 = 11.5 kB/s |
| I2C | SDA, SCL, shared, addressed | sensors, small displays | 400 kHz, 9 bits per byte, under 44 kB/s |
| SPI | SCK, MOSI, MISO, one CS per device | displays, flash, SD | 10 MHz = up to 1.25 MB/s |
| USB full speed | D+, D- | flashing, console, HID | 12 Mbit/s raw |

**I2C pull-up example.** The [I2C specification UM10204 rev. 7.0, section 7.1](https://www.nxp.com/docs/en/user-guide/UM10204.pdf) limits the resistor from both sides: Rp(max) = tr / (0.8473 x Cb), and Rp(min) = (VDD - VOL) / IOL. Fast mode allows 300 ns rise time. Assume 100 pF of bus capacitance: Rp(max) is 3.5 kohm. With VOL 0.4 V and 3 mA at 3.3 V, Rp(min) is about 970 ohm. Use 2.2 kohm. At 100 kHz (1000 ns) the maximum is 11.8 kohm.

**USB-C.** A device taking 5 V needs [a separate 5.1 kohm pull-down on each CC pin](https://hackaday.com/2023/01/04/all-about-usb-c-resistors-and-emarkers). Without them a C-to-C cable may supply no power. Route D+ and D- as a [90 ohm differential pair](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32c6/pcb-layout-design.html), with [22 or 33 ohm series resistors on the C6](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32c6/schematic-checklist.html).

**Common mistakes.** UART: TX wired to TX; baud mismatch. I2C: no pull-ups, or several breakout boards each adding pull-ups so the total is too low; 7-bit versus 8-bit address confusion. SPI: wrong clock mode. USB: a charge-only cable.

**Best free resource.** [SparkFun: Serial Communication](https://learn.sparkfun.com/tutorials/serial-communication), plus UM10204 for I2C.

## 12. Impedance basics

**Explanation.** Impedance is opposition to changing current, and it depends on frequency. A capacitor's magnitude is 1 / (2 x pi x f x C), so it falls as frequency rises; an inductor's rises. When a wire is long compared with the signal's edge or wavelength, it behaves as a transmission line with a characteristic impedance set by geometry, and mismatches cause reflections.

**Example.** An ideal 0.1 microfarad capacitor is 1.6 ohm at 1 MHz and 1.6 kohm at 1 kHz. In practice you will meet two controlled values on a hobby board: 50 ohm for an RF trace and 90 ohm differential for USB, both covered in [Espressif's layout guide](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32c6/pcb-layout-design.html). The trace width comes from your PCB maker's layer stack.

**Common mistake.** Reading 50 ohm as a DC resistance you can measure with a multimeter.

**Best free resource.** [Falstad circuit simulator](https://www.falstad.com/circuit/) to watch filters and transmission lines react.

## 13. Antennas

**Explanation.** An antenna is a tuned structure; nearby copper, metal, battery, plastic and your hand change it. A quarter wavelength at 2.4 GHz is about 3 cm in free space. Beginners should use a pre-certified module with a built-in antenna.

**Numbers.** Espressif says to [put the module antenna at the board edge, ideally beyond it, and keep at least 15 mm clearance in all directions inside the enclosure](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32c6/pcb-layout-design.html). A custom chip-level design needs a matching network tuned on a network analyzer, and a [four-layer board is recommended](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32c6/pcb-layout-design.html).

**Common mistake.** Copper pour, a battery or a metal case next to the antenna. Also assuming a module's certification covers any product without further testing (rules vary by country; UNVERIFIED).

**Best free resource.** The Espressif layout guide linked above.

## 14. ESD

**Explanation.** Static discharge from a person can damage pins. The ESP32-C6 is rated [2000 V human body model and 1000 V charged device model](https://documentation.espressif.com/esp32-c6_datasheet_en.pdf). Those are chip handling ratings, not product immunity. Product tests use IEC 61000-4-2; [TI's ESD layout guide](https://www.ti.com/lit/pdf/slva680) works an 8 kV case with about 30 A rising in under 1 ns.

**Example from that guide.** Even 0.25 nH of extra inductance adds 10 V. So the TVS diode goes right at the connector, with a very short path to ground.

**Common mistake.** No protection on USB and buttons, or a TVS placed near the chip instead of the connector. A high-capacitance TVS on USB data lines can also degrade the signal.

## 15. Batteries and charging

**Explanation.** A typical LiPo or Li-ion cell is [3.7 V nominal, 4.2 V full and about 3.0 V empty](https://learn.adafruit.com/li-ion-and-lipoly-batteries). Charging is constant current then constant voltage, with a gentle precharge for a deeply drained cell. Use a charger IC. A protection circuit (over-charge, over-discharge, over-current) is a separate thing from the charger; Adafruit says [not to use unprotected cells](https://learn.adafruit.com/li-ion-and-lipoly-batteries). The usual charge limit is [about 1C](https://learn.sparkfun.com/tutorials/single-cell-lipo-battery-care/charging-lipo-batteries-safely): 500 mA for a 500 mAh cell.

**Example.** 500 mAh at an assumed 80 mA average, using 80% of capacity: about 5 hours. At an assumed 0.2 mA average with deep sleep: about 2000 hours. Sleep design dominates battery life.

**Common mistake.** Assuming all battery connectors have the same polarity. [A reversed battery can destroy a charger](https://learn.adafruit.com/adafruit-microlipo-and-minilipo-battery-chargers.md?view=all). Also puncturing or bending pouch cells, charging unattended, and leaving a charger IC or power LED that drains the cell during sleep.

**Best free resource.** [Adafruit: Li-Ion and LiPoly Batteries](https://learn.adafruit.com/li-ion-and-lipoly-batteries). Charger wiring: [SparkFun LiPo charger guide](https://learn.sparkfun.com/tutorials/lipo-usb-charger-hookup-guide).

## 16. Reading schematics and datasheets

**Schematics.** Symbols show connections, not physical positions. Matching net labels are connected even with no drawn line. Read power first, then the microcontroller, then each peripheral. Resource: [SparkFun: How to Read a Schematic](https://learn.sparkfun.com/tutorials/how-to-read-a-schematic).

**Datasheets.** Read in this order: absolute maximum ratings (damage limits, not operating values), recommended operating conditions, electrical characteristics (note the test conditions under each number), pinout, typical application circuit, package drawing, then errata. For the C6, [absolute max on power pins is 3.6 V and recommended is 3.0 to 3.6 V](https://documentation.espressif.com/esp32-c6_datasheet_en.pdf). Espressif also publishes a [schematic checklist](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32c6/schematic-checklist.html), which is a good first real document to study.

**Common mistake.** Designing to the "typical" column or to absolute maximum values. Also choosing the wrong package variant of the right part.

## Books (status as found on 2026-12-22)

- Charles Platt, [Make: Electronics, 3rd edition](https://oreilly.com/library/view/make-electronics-3rd/9781680456868) (2021). Experiment-first and assumes nothing. Best first book. Paid. No newer edition found.
- Scherz and Monk, [Practical Electronics for Inventors, 4th edition](https://oreilly.com/library/view/practical-electronics-for/9781259587559) (2016). Broad reference. No newer edition found.
- Horowitz and Hill, [The Art of Electronics, 3rd edition](https://www.cambridge.org/us/academic/subjects/physics/electronics-physicists/art-electronics-3rd-edition) (2015). Deep reference; buy later. A 2nd edition of the [x-Chapters](https://x.artofelectronics.net/) was announced for summer 2026.
- Hayes, [Learning the Art of Electronics, 2nd edition](https://www.cambridge.org/us/universitypress/subjects/physics/electronics-physicists/learning-art-electronics-hands-lab-course-2nd-edition) (2025). Lab course version.
- Andrew "bunnie" Huang, [The Hardware Hacker](https://www.oreilly.com/library/view/the-hardware-hacker/9781492019169/xhtml/ch11.xhtml) and [The Essential Guide to Electronics in Shenzhen](https://www.allaboutcircuits.com/news/the-essential-guide-to-electronics-in-shenzhen-author-interview/). Manufacturing and scene context rather than circuit theory.

## Free courses, videos and simulators

- [Ultimate Electronics](https://ultimateelectronicsbook.com/): free book with interactive simulations. Good on DC basics; several later chapters still say "coming soon".
- [All About Circuits textbook](https://www.allaboutcircuits.com/textbook/): free, covers DC, AC, semiconductors, digital.
- [SparkFun Learn](https://www.sparkfun.com/tutorials): short practical tutorials.
- [Ben Eater, 8-bit computer](https://eater.net/8bit): digital logic on breadboards; very approachable for programmers.
- [Phil's Lab](https://www.youtube.com/@PhilsLab): PCB and hardware design videos, for after the basics (content description UNVERIFIED).
- [Falstad / CircuitJS](https://www.falstad.com/circuit/): free analog simulator that animates current. Best for intuition on RC, dividers, MOSFETs.
- [Wokwi](https://wokwi.com/): simulates microcontrollers including [ESP32-C6, RP2350 and STM32](https://docs.wokwi.com/getting-started/supported-hardware). Free community tier; [paid tiers exist](https://wokwi.com/pricing) (about 7 EUR per month for Hobby, less on annual terms; verify). Use it for firmware and wiring logic. Do not treat it as proof of electrical behavior.
- A [web breadboard simulator with a built-in oscilloscope](https://www.cnx-software.com/2026/11/18/web-based-breadboard-simulator-lets-you-build-circuits-fix-errors-and-monitor-designs-with-a-built-in-oscilloscope/) was covered in November 2026 (seen in search results only, not evaluated).

## How practitioners recommend learning, including with agents

Direct 2026 advice from named experts was thin in this pass. The consistent theme in what was found is to build things, not only read. Hackaday's older discussion warns that [wiring an LED to an Arduino alone does not teach electronics](https://hackaday.com/2017/09/14/whats-the-best-way-to-learn-electronics).

On agents, two 2026 accounts are useful:

- A team [letting Claude design a mixed-signal schematic](https://focus.uy/post/agentic-pcb-design-what-we-learned-letting-claude-design-a-mixed-signal-schematic) (November 2026) reported that it completed the tasks, but review still found real issues, including a reference voltage that could exceed the analog supply, plus obsolete and out-of-stock parts. They concluded review and specification are the main human work.
- A [StationX experiment](https://app.stationx.net/articles/ai-pcb-design) (July 2026), told in the agent's own account, logged a wrong timer chip for the battery voltage, rule violations and a broken simulation measurement. Each was caught by a datasheet check, a design-rule gate or a sanity test.

Research tools such as a [multi-agent schematic review system](https://arxiv.org/abs/2603.15672) check connections against datasheets; they assist a reviewer and do not replace one.

Practical rules (our suggestion): use the agent as a tutor and a second reviewer. Make it cite datasheet page numbers and open them yourself. Check every pin, footprint and voltage. A clean DRC or ERC does not show the circuit does what you intend.

## A first eight weeks (our suggestion, not sourced)

1. Multimeter, breadboard, ESP32-C6 dev board. LEDs, buttons, pull-ups. Simulate each in Falstad first.
2. Dividers, potentiometer on ADC, PWM dimming.
3. I2C sensor and SPI display from breakout boards. Get a cheap logic analyzer and look at the signals.
4. MOSFET driving a small motor, with flyback diode.
5. Battery plus charger board; measure sleep current.
6. Learn soldering.
7. Read a dev board schematic line by line.
8. Draw a small module-based board in KiCad, have it reviewed, order it.

## Open questions

- Which first board family does the site standardize on (ESP32-C6, RP2350, nRF)? Examples and values depend on it.
- Which single beginner resource is best in 2026? No reliable ranking or comparison was found.
- Tool buying list and prices (multimeter, iron, logic analyzer, bench supply) were not researched.
- Soldering, PCB design tools, DFM and Shenzhen ordering flow are outside this note.
- Radio certification rules (FCC, CE) for selling even small runs need separate research.
- Battery shipping and safety regulations were not researched.
- The values marked UNVERIFIED should be checked before they appear on a public page.
- The makerselectronics, StationX and focus.uy pages are not authoritative references; replace them with vendor documents where possible.
