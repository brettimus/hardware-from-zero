Every chip on a board needs a steady voltage. The sources that you have are not steady, or they are the wrong value. USB gives about 5 V. A lithium cell starts near 4.2 V and falls as it empties. Your microcontroller wants 3.3 V all the time.

If the supply is wrong, the symptoms look like software bugs. The board resets when Wi-Fi transmits. A sensor returns bad data when the battery is low. A device that should run for weeks stops after two days.

This chapter answers three questions. How do you get a steady voltage? How do you use a lithium cell safely? How long will the device run?

## Regulators: how to get a steady voltage

A voltage regulator is a circuit that holds its output at a fixed voltage while its input and its load change. You will meet two main types.

### The LDO

A low-dropout regulator (LDO) sits in series between the source and the load. It adjusts itself so that the extra voltage appears across the regulator. The same current flows through the regulator and the load. The regulator turns the extra voltage into heat:

**heat = (input voltage - output voltage) x current**

Assume that you convert 5 V to 3.3 V, and the load draws 350 mA.

- Heat: (5 - 3.3) x 0.35 = 0.595 W, or about 0.6 W.
- Best possible efficiency: 3.3 / 5 = 66%.

Is 0.6 W a problem? That depends on the package. Thermal resistance tells you how many degrees a part heats up for each watt. Assume a small package at 100 °C per watt. The part then runs about 60 °C above the air around it. In a 25 °C room it reaches about 85 °C. That is hot, but many parts permit it.

Now change the input to 12 V. The heat becomes (12 - 3.3) x 0.35, or about 3 W. The calculated rise is about 300 °C. The part shuts down or fails long before that. The output voltage and current did not change. Only the input voltage changed.

An LDO still has good properties. It is small, cheap and electrically quiet. It suits a small voltage difference or a small current.

### The buck converter

A buck converter steps a voltage down in a different way. It switches the input on and off very quickly and sends the pulses through an inductor. An inductor is a coil that stores energy in a magnetic field and resists changes in current. The inductor and a capacitor smooth the pulses into a steady lower voltage. The switches are almost fully on or fully off, so they waste little power.

Use the same example, 5 V to 3.3 V at 350 mA, and assume 90% efficiency. The output power is 3.3 x 0.35 = 1.155 W. The loss is 1.155 x (1 / 0.9 - 1), or about 0.13 W. That is less than a quarter of the LDO heat.

The buck has costs:

- It needs more parts, usually an inductor and capacitors.
- Its output has ripple, a small repeated voltage variation from the switching.
- Its board layout needs care, because fast currents flow in a small loop.

Try the "5 V USB to 3.3 V" preset first, then the "12 V to 3.3 V" preset. Watch which bar changes most, and note that the load current is the same in both.

<hw-widget name="regulator-heat"></hw-widget>

<div class="note">

**Common mistake: you check only the current rating.** An LDO rated for 500 mA does not supply 500 mA from every input voltage. Calculate the heat for your input voltage. Then multiply it by the thermal resistance in the datasheet.

</div>

### Dropout: when the input is too low

An LDO can only lower a voltage. It also needs a minimum difference between input and output. This minimum is the dropout voltage. One example part in a TI guide needs [350 mV at 1 A](https://www.ti.com/lit/pdf/slva079). Dropout is usually smaller at lower current.

Consider a lithium cell that feeds this LDO at 1 A, with a 3.3 V output. The LDO needs at least 3.3 + 0.35 = 3.65 V. The cell falls below 3.65 V while it still holds useful charge. From that point the output is no longer regulated. It falls together with the cell.

<figure>
<svg viewBox="0 0 720 290" role="img" aria-label="Illustrative graph of cell voltage falling from 4.2 volts to 3.0 volts. It crosses the 3.65 volt LDO limit before the cell is empty.">
<rect x="419" y="40" width="141" height="190" fill="var(--pink)"/>
<path d="M90 30V230H560" fill="none" stroke="currentColor" stroke-width="2"/>
<path d="M90 127H560" stroke="currentColor" stroke-width="1.5" stroke-dasharray="6 5"/>
<path d="M90 182H560" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2 5"/>
<path d="M90 40C110 50 118 58 137 64C190 83 230 95 278 103C330 113 375 122 419 127C450 131 490 138 513 151C535 164 550 190 560 230" fill="none" stroke="var(--mat)" stroke-width="4"/>
<circle cx="419" cy="127" r="6" fill="var(--mat)"/>
<g font-size="15" fill="currentColor">
<text x="80" y="45" text-anchor="end">4.2 V</text>
<text x="80" y="235" text-anchor="end">3.0 V</text>
<text x="205" y="68">cell voltage</text>
<text x="490" y="68" text-anchor="middle">output falls</text>
<text x="490" y="88" text-anchor="middle">below 3.3 V</text>
<text x="570" y="132">3.65 V: LDO limit</text>
<text x="570" y="187">3.3 V: target</text>
<text x="90" y="254">full</text>
<text x="560" y="254" text-anchor="end">empty</text>
<text x="325" y="272" text-anchor="middle">charge used</text>
</g>
</svg>
<figcaption>An LDO with 0.35 V dropout cannot use the full charge of the cell for a 3.3 V output. The curve shape is illustrative. Real curves depend on the cell, the load and the temperature.</figcaption>
</figure>

You have three common solutions. Choose an LDO with a much smaller dropout at your current. Choose chips that run at a lower voltage, such as 1.8 V. Or use a buck-boost converter, which can step a voltage down or up.

## The lithium cell

The small flat cells in gadgets are lithium-ion (Li-ion) or lithium-polymer (LiPo) cells. A typical cell is [3.7 V nominal, 4.2 V when full and about 3.0 V when empty](https://learn.adafruit.com/li-ion-and-lipoly-batteries). Nominal means a typical middle value, used as a label. Some cells have different limits, so read the cell datasheet.

Capacity is given in milliamp-hours (mAh). A 500 mAh cell can ideally supply 500 mA for one hour, or 50 mA for ten hours.

### Charging has two phases

A charger must control both current and voltage. The method is constant current, then constant voltage (CC/CV):

1. The charger supplies a fixed current. The cell voltage rises.
2. The voltage reaches the limit, usually 4.2 V. The charger holds that voltage, and the current falls.
3. The charger stops when the current is small.

If a charger continues past the voltage limit, it damages the cell and can start a fire. A dedicated charger chip does this control.

The charge current is often given as a C-rate, which is current relative to capacity. A rate of 1C fills the capacity in a nominal hour. The [usual limit is about 1C](https://learn.sparkfun.com/tutorials/single-cell-lipo-battery-care/charging-lipo-batteries-safely). For a 500 mAh cell, 1C is 500 mA. For an 18 mAh ring cell, 1C is only 18 mA.

This matters when you combine boards and cells. The [XIAO ESP32-S3 schematic](https://files.seeedstudio.com/wiki/SeeedStudio-XIAO-ESP32S3/new-res/202003751_XIAO%20ESP32S3_v1.4_SCH_260226.pdf.pdf) sets a charge current of about 100 mA. That is 0.2C for a 500 mAh cell. For an 18 mAh cell it is more than 5C, which is far too high.

### Five blocks, five jobs

A battery device has five power blocks. One chip can contain several of them, but the jobs remain separate.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="Power flows from USB or a coil through a charger to a shared battery line. The line connects through protection to the cell, and through a regulator to the chips. A fuel gauge measures the battery and reports to the chips. A temperature sensor on the cell informs the charger.">
<defs><marker id="pb-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<g fill="none" stroke="currentColor" stroke-width="2">
<path d="M135 70H173" marker-end="url(#pb-arrow)"/>
<path d="M285 70H403" marker-end="url(#pb-arrow)"/>
<path d="M530 70H583" marker-end="url(#pb-arrow)"/>
<path d="M345 70V150M345 205V235"/>
<path d="M530 150V125H345" stroke-dasharray="5 4"/>
<path d="M595 177H645V102" stroke-dasharray="5 4" marker-end="url(#pb-arrow)"/>
<path d="M215 260H275" stroke-dasharray="5 4"/>
<path d="M195 235V102" stroke-dasharray="5 4" marker-end="url(#pb-arrow)"/>
</g>
<circle cx="345" cy="70" r="5" fill="currentColor"/>
<g stroke="currentColor" stroke-width="1.5">
<rect x="15" y="40" width="120" height="60" rx="5" fill="var(--paper)"/>
<rect x="175" y="40" width="110" height="60" rx="5" fill="var(--pink)"/>
<rect x="405" y="40" width="125" height="60" rx="5" fill="var(--pink)"/>
<rect x="585" y="40" width="120" height="60" rx="5" fill="var(--paper)"/>
<rect x="275" y="150" width="140" height="55" rx="5" fill="var(--pink)"/>
<rect x="465" y="150" width="130" height="55" rx="5" fill="var(--pink)"/>
<rect x="275" y="235" width="140" height="50" rx="5" fill="var(--yellow)"/>
<rect x="85" y="235" width="130" height="50" rx="5" fill="var(--paper)"/>
</g>
<g font-size="15" fill="currentColor" text-anchor="middle">
<text x="75" y="75">USB or coil</text>
<text x="230" y="75">Charger</text>
<text x="467" y="75">Regulator</text>
<text x="645" y="75">Chips</text>
<text x="345" y="182">Protection</text>
<text x="530" y="182">Fuel gauge</text>
<text x="345" y="265" fill="#1a1b3a">Cell</text>
<text x="150" y="256">Temperature</text>
<text x="150" y="274">sensor</text>
<text x="345" y="28">3.0 to 4.2 V</text>
<text x="557" y="28">steady 1.8 V</text>
<text x="410" y="118">measures</text>
<text x="657" y="199">charge level</text>
</g>
</svg>
<figcaption>A simplified power design. Solid lines carry power. Dashed lines carry measurements. The five blocks are the charger, protection, cell, fuel gauge and regulator.</figcaption>
</figure>

- **Cell.** It stores the energy.
- **Protection.** It disconnects the cell if the voltage is too high or too low, or if the current is too high.
- **Charger.** It controls current and voltage during charging.
- **Regulator.** It makes the steady voltage for the chips.
- **Fuel gauge.** It estimates the remaining charge. Voltage alone is a poor guide, because the curve is quite flat in the middle and moves with load.

The charger and the protection circuit are different things. The charger runs normal operation. The protection acts when something goes wrong. You need both, and Adafruit says [not to use unprotected cells](https://learn.adafruit.com/li-ion-and-lipoly-batteries).

<div class="note ring">

**Two open rings, two power designs.** [Aura](https://heypcb.ai/ring) uses a TPS62840 regulator for 1.8 V, a MAX17262H fuel gauge and a temperature sensor at the battery. The 1.8 V output is far below the 3.0 V of an empty cell, so dropout is not a problem. [Onion Ring](https://github.com/oniondas/Onion-Ring) uses an nPM1304 power chip, a BQ29704 protector and a separate thermal cut-off at 55 °C. The two parts detect different faults. The protector acts on voltage and current, and the cut-off acts on temperature. Neither replaces the other. Neither project has published a tested physical build.

</div>

## The power budget

Many devices sleep most of the time. They wake, do some work and sleep again. Battery life depends on the average current over the full cycle:

**average current = (active current x active time + sleep current x sleep time) / period**

**battery life in hours = usable capacity in mAh / average current in mA**

Here is an invented example. A sensor draws 100 mA for 2 seconds in every 10 minutes. It draws 0.02 mA for the other 598 seconds.

- Active part: 100 x 2 = 200 mA-seconds.
- Sleep part: 0.02 x 598 = about 12 mA-seconds.
- Average: 212 / 600 = about 0.35 mA.
- Life from 500 mAh: about 1,400 hours, or about 8 weeks, before losses.

Now change only the sleep current. All values are still invented.

| Sleep current | Average current | Ideal life from 500 mAh |
|---|---|---|
| 0.02 mA | 0.35 mA | about 59 days |
| 1 mA | 1.33 mA | about 16 days |
| 10 mA | 10.3 mA | about 2 days |

At 0.02 mA, the active part uses 94% of the charge. You gain most if you shorten the 2 seconds. At 10 mA, the sleep part uses about 97%. Faster code then gains almost nothing. Always find the larger term first.

A device that never sleeps is simpler. Assume a board that draws 80 mA all the time, and assume that you can use 80% of a 500 mAh cell. It runs for 400 / 80 = 5 hours.

Start with the "Sensor example" preset. Raise the sleep current until sleep uses half of the charge. Then switch to "Ring target" to calculate in the other direction.

<hw-widget name="power-budget"></hw-widget>

You can treat the power budget like a latency budget. You have a fixed total, each part spends some of it, and you optimize the largest part. That comparison works well. Do not treat the battery like a storage quota. Its usable capacity changes with temperature, load and age, and misuse can cause a fire.

### The ring: 18 mAh for 6 days

Aura reserves space for an 18 mAh cell. Assume a target of 6 days. Six days are 144 hours, so the average current must be 18 / 144 = 0.125 mA. That small average must cover the processor, radio, motion sensor and light pulses, day and night. Aura's real battery life has not been measured.

The Oura Ring 5 has less room. A teardown found a [10.2 mAh cell](https://www.notebookcheck.net/Oura-Ring-5-teardown-reveals-ARM-chip-384-KB-RAM-and-impossible-repairs.1326712.0.html). For the same 6 days, the average is only about 0.071 mA.

Compare this with a chip that you may own. The bare ESP32-S3 typically draws [0.24 mA in light sleep](https://documentation.espressif.com/esp32-s3_datasheet_en.pdf). That alone is almost twice the 0.125 mA budget. An 18 mAh cell would last about 75 hours, with no useful work done. This is why sleep current controls ring design. It limits which chips you can choose, and how often you can measure.

## Sleep modes and hidden drains

The [ESP-IDF documentation](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/system/sleep_modes.html) describes two main sleep modes:

- **Light sleep** keeps the memory. The program continues from the same place.
- **Deep sleep** turns off most of the chip and loses most of its state. After wake-up, the program starts again from the beginning. Save the state that you need before you sleep.

Deep sleep uses much less current. The bare ESP32-S3 typically draws about 7 to 8 µA (0.007 to 0.008 mA). But your battery feeds the complete board, not only the chip. These parts can continue to draw current:

- The regulator. The current that it uses for itself is its quiescent current.
- A USB interface chip.
- A power LED. One LED at 1 mA uses 24 mAh each day, which is more than a full ring cell.
- A charger chip or a sensor that the firmware did not turn off.
- Resistors that connect the battery to ground, such as a [voltage divider](/learn/digital-and-analog-pins).

Boards differ a lot. The small XIAO ESP32-S3 was [measured at 13.4 µA](https://www.qoitech.com/?p=19961) in deep sleep at its battery pads, with nothing attached. Many development boards draw much more. Do not use the chip datasheet value for a board.

### Measure it

A multimeter in current mode shows a slowly updated value. It can show a stable sleep current if its range is suitable. It cannot show a radio burst that lasts a few milliseconds.

A power profiler records current many times per second and draws it against time. The Nordic Power Profiler Kit II costs [about USD 90 to 100](https://www.adafruit.com/product/5048) and also works with boards from other makers. You do not need it for USB-powered projects. Get one when battery life becomes a requirement.

<div class="note">

**Ask your coding agent for a measurement, not a claim.** Agent-written firmware can leave radios, sensors and LEDs on, and still pass every functional test. Put the sleep-current limit in your specification. Accept the work only after you measure the current on the real board.

</div>

## Lithium safety, and why you start with USB

A lithium cell stores a lot of energy in a small volume, and many cells contain a flammable liquid. A short circuit, a puncture or a wrong charge can release that energy as heat and fire. The damage is permanent and can injure you.

<div class="note danger">

**Rules for lithium cells.**

- Use a protected cell from a known seller, and a charger made for that cell type.
- Keep the charge current at or below the cell's limit. Use 1C at most if the datasheet does not permit more.
- Measure the connector polarity with a meter before the first connection. The same plug does not mean the same wiring. A [reversed battery can destroy a charger](https://learn.adafruit.com/adafruit-microlipo-and-minilipo-battery-chargers.md?view=all).
- Do not short, puncture, bend, crush or solder directly to a cell.
- Do not leave a charging cell unattended. The NFPA, a US fire safety body, [collects lithium battery advice](https://www.nfpa.org/education-and-research/home-fire-safety/lithium-ion-batteries).
- Stop using a cell that swells, smells, heats up or changes shape. Do not charge it. Take it to battery recycling.
- Do not charge a cell that is below 0 °C or below its minimum voltage, unless its datasheet and your charger permit it.

</div>

Commercial products also fail. In 2025 a Samsung Galaxy Ring battery swelled and [trapped the ring on a wearer's finger](https://9to5google.com/2025/09/29/swollen-galaxy-ring-battery/). A ring leaves little space for a cell to expand, and you cannot always remove it quickly.

For this reason, the [12-week project](/plan) uses USB power. A certified USB adapter gives you a regulated 5 V and limits the fault current. You still learn regulators, current measurement and sleep modes. You can make wiring mistakes without a lithium cell on the desk. Add a battery after several USB projects work. Do not make a lithium-powered ring your first project.

<div class="note try">

**Try it: a power budget with no battery.**

1. Open your development board's schematic. Find the regulator between the 5 V line and the 3.3 V line, and read its part number.
2. Decide which type it is. An inductor connected to the regulator usually means a switching converter. The XIAO ESP32-S3 uses a buck converter.
3. Connect a USB current meter and run your week-3 sensor firmware. Write down the current. If you have no meter, use 80 mA and label it "assumed".
4. Enter 5 V, 3.3 V and your current in the regulator widget. Read the result for your regulator type. Expected result: at 80 mA, an LDO makes about 0.14 W of heat, and a 90% buck makes about 0.03 W. The widget needs the current on the 3.3 V side. For an LDO this is almost equal to the USB current. For a buck it is higher, about 109 mA for 80 mA from USB at 90%, so your buck heat is a low estimate.
5. In the power-budget widget, choose the "Dev board always on" preset. It sets 500 mAh, a usable part of 80% and an active time equal to the period. Enter your current as the active current. Expected result: 5 hours at 80 mA. This is an estimate, because a buck draws more current from a 3.7 V cell than from 5 V USB.
6. Press "Find the current limit" and enter 30 days, with the same cell and usable part. Expected result: 400 / 720 = about 0.56 mA average.
7. Assume your device needs 100 mA for 2 seconds every 10 minutes. Press "Find the battery life", enter these three values, and keep 500 mAh and 80%. Change the sleep current until the life is 30 days. Expected result: about 0.22 mA.

Save the numbers in your project notes. Mark each one as measured, assumed or from a datasheet.

</div>

## Where to go deeper

- [Adafruit: Li-Ion and LiPoly batteries](https://learn.adafruit.com/li-ion-and-lipoly-batteries). Read this before you buy a cell. It covers voltages, protection and safe use.
- [TI: LDO terms and definitions](https://www.ti.com/lit/pdf/slva079). A 1999 document that still explains dropout, quiescent current and efficiency well.
- [TI: buck power stage calculation](https://www.ti.com/lit/pdf/slva477). Use it when you must choose an inductor and capacitors.
- [SparkFun: LiPo USB charger guide](https://learn.sparkfun.com/tutorials/lipo-usb-charger-hookup-guide). It shows a real charger circuit and how to connect it.
- [ESP-IDF: sleep modes](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/system/sleep_modes.html). The reference for wake-up sources and for what each mode keeps.
- [Onion Ring failure-mode table](https://github.com/oniondas/Onion-Ring/blob/main/docs/fmea.md). It lists what can break in a battery ring and which test covers each case.
