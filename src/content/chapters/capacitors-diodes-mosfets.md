## Why three small parts matter

You connect a dev board, a sensor and a small motor. The code is correct. The board still resets at random, or a pin stops working for good. In many cases the cause is one of three missing or wrong parts:

- A **capacitor** keeps the supply voltage steady during short bursts of current.
- A **diode** gives current a safe path in one direction and blocks it in the other.
- A **MOSFET** lets a pin that can supply a few milliamps control a load that needs an amp.

No compiler or unit test shows these faults. This chapter explains the cause of each one.

## Capacitors: voltage that cannot jump

A **capacitor** stores electric charge on two conductors with an insulator between them. Its size is its **capacitance**, measured in farads (F). Parts on a small board range from a few picofarads (pF) to about 1000 microfarads (µF). One µF is 1000 nanofarads (nF), and one nF is 1000 pF.

One equation describes it:

**I = C × dV/dt**

Current equals capacitance times the rate of change of voltage. A sudden jump in voltage would need infinite current. So the voltage across a capacitor cannot jump. It can only ramp up or down, and a larger capacitor ramps more slowly for the same current.

Rearranged, it gives the form you will use most: **voltage change = I × t / C**.

### Decoupling: a small supply next to the chip

A digital chip does not draw a smooth current. Each time its internal switches change state, it takes a very short pulse. The voltage regulator (the part that makes 3.3 V) is centimetres away. The copper between them has **inductance**, which is a property of every conductor that opposes a change in current. The pulse is over before the regulator can respond.

A **decoupling capacitor**, also called a bypass capacitor, sits next to the power pin. It supplies the pulse, then refills through the longer path.

If you know caching, compare it to a local cache in front of a slow upstream service. The comparison holds for the purpose: serve the burst locally, refill later. It fails on one point. In hardware, a few millimetres of distance change the result.

<figure>
<svg viewBox="0 0 720 280" role="img" aria-label="A regulator feeds a chip through a long trace. A 0.1 microfarad capacitor close to the chip power pin forms a small fast current loop." fill="none" stroke="currentColor" stroke-width="2" font-size="15">
<rect x="20" y="90" width="130" height="60" rx="4" fill="var(--paper)"/>
<text x="85" y="116" text-anchor="middle" fill="currentColor" stroke="none">Regulator</text>
<text x="85" y="137" text-anchor="middle" fill="currentColor" stroke="none">3.3 V</text>
<path d="M150 120 H240 a12 12 0 0 1 24 0 a12 12 0 0 1 24 0 a12 12 0 0 1 24 0 a12 12 0 0 1 24 0 H490"/>
<text x="288" y="86" text-anchor="middle" fill="currentColor" stroke="none">long trace: has inductance</text>
<path d="M85 150 V240 H490"/>
<rect x="540" y="90" width="160" height="60" rx="4" fill="var(--yellow)"/>
<text x="620" y="116" text-anchor="middle" fill="#1a1b3a" stroke="none">Chip</text>
<text x="620" y="137" text-anchor="middle" fill="#1a1b3a" stroke="none">power pin</text>
<path d="M490 180 V120 H540 M620 150 V240 H490 V190" stroke="var(--mat)" stroke-width="4"/>
<path d="M472 180 H508 M472 190 H508" stroke="var(--mat)" stroke-width="4"/>
<text x="460" y="190" text-anchor="end" fill="currentColor" stroke="none">0.1 µF, close to the pin</text>
<text x="555" y="266" text-anchor="middle" fill="currentColor" stroke="none">small, fast loop</text>
<text x="270" y="266" text-anchor="middle" fill="currentColor" stroke="none">large, slow loop</text>
</svg>
<figcaption>The short pulse flows round the thick loop. The regulator refills the capacitor through the long loop.</figcaption>
</figure>

### Why position matters more than value

Compare two effects. The numbers are assumed round values.

**The capacitor runs down.** A chip draws 100 mA for 10 ns from a 0.1 µF capacitor. The voltage falls by 0.1 A × 10 ns / 0.1 µF = **10 mV**.

**The connection resists the change.** The voltage across an inductance is **V = L × dI/dt**. Assume 5 nanohenries (nH) between the capacitor and the pin, and a current that rises to 100 mA in 1 ns. Then V = 5 nH × 0.1 A / 1 ns = **0.5 V**. On a 3.3 V supply, that can matter.

A thin trace adds very roughly 1 nH for each millimetre. If you double the capacitance, the 10 mV becomes 5 mV and the 0.5 V does not change. If you halve the connection length, the 0.5 V roughly halves. Analog Devices gives the same advice: [keep the fast capacitor close to the pin, with a short path to ground](https://www.analog.com/en/resources/analog-dialogue/studentzone/studentzone-may-2017.html).

Automatic checks do not catch this. In one agent-designed audio board, a review found [two decoupling capacitors 11 mm and 22 mm from their pins](https://forum.kicad.info/t/4-layer-usb-bass-audio-interface-designed-by-ai-agents-through-kicads-python-api-and-kicad-cli-built-and-measured/72820). The design rule check had not flagged them, because the wires were connected correctly.

### Slower bursts need a larger capacitor

A radio transmission lasts far longer than 10 ns. The ESP32-S3 datasheet lists a [Wi-Fi transmit peak of 340 mA](https://documentation.espressif.com/esp32-s3_datasheet_en.pdf). Espressif therefore asks for [0.1 µF at the digital supply pins, at least 10 µF at the power entrance, and a supply that can give at least 500 mA](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html).

Suppose that you can accept a drop of 0.3 V. A 10 µF capacitor can supply 340 mA for 10 µF × 0.3 V / 0.34 A, which is about 9 microseconds. That gives the regulator time to respond. It does not replace a supply that is too weak.

<div class="note">

**Common mistake: random resets when Wi-Fi starts.** Check the power before you debug the code. Look for a weak supply, a long thin cable, or capacitors that are missing or far from the pin.

</div>

## RC circuits: a delay from two parts

Put a **resistor** in series with a capacitor and connect a voltage. The capacitor charges fast at first. As its voltage rises, less voltage is left across the resistor, so the current falls and the charging slows down.

The **RC time constant** is **R × C**, in seconds. After one time constant, the capacitor reaches about 63% of the final voltage. After five, it is above 99%.

Chips use this for a clean start. The reset pin must stay low until the supply is stable. Espressif's usual network for the ESP32-S3 is [10 kΩ and 1 µF](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html):

- Time constant: 10,000 Ω × 0.000001 F = 0.01 s = 10 ms.
- Time to reach a fraction f: t = −RC × ln(1 − f).
- Time to 75% of the supply: 10 ms × 1.39 = about 14 ms.

The 75% level is useful because it is the [lowest voltage that a normal ESP32-S3 input is specified to read as high](https://documentation.espressif.com/esp32-s3_datasheet_en.pdf).

In the first panel, set C to 100 nF and watch the delay fall by a factor of ten. In the second panel, double the capacitor and then halve the inductance. See which bar changes the larger problem.

<hw-widget name="rc-curve"></hw-widget>

A button uses the same circuit. Metal contacts bounce, so one press can look like several. An RC filter smooths the bounce. With 10 kΩ and 100 nF, the time constant is 1 ms. Some buttons bounce for longer than that, so many designs filter in firmware instead.

## The capacitance on the label is not what you get

Most small capacitors on a modern board are ceramic. In the common high-capacitance types, such as X5R and X7R, the material responds less as the DC voltage across it rises. So the part loses capacitance when you use it. This is called **DC bias loss**. The loss depends on the part, its physical size and the voltage.

EEBench, a test of coding agents on circuit tasks, published a real example. An agent used a capacitor [labelled 22 µF. At 4.7 V it gave only 11.4 µF](https://eebench.org/blog/can-ai-design-circuit-boards-yet/), about half. The design source built without errors. The circuit still failed: it could not hold the supply up for the required time, because its total capacitance was far too low. The task needed 545 µF.

This is a known agent failure. The label looks correct, and the real value is in a graph on the manufacturer's page. A successful build does not check it.

<div class="note">

**Ask your agent for the operating value.** Ask: "What is the effective capacitance of this exact part number at my working voltage? Name the datasheet figure that you read it from." Then open the figure yourself.

</div>

## Diodes: one direction only

A **diode** conducts from its **anode** to its **cathode** and blocks the other way. The stripe on the package marks the cathode.

While it conducts, it drops some voltage. This **forward voltage** is about [0.6 to 1 V for a normal silicon diode](https://learn.sparkfun.com/tutorials/diodes). A **Schottky diode** drops less, often around 0.3 V at low current. The exact value rises with current, so read the datasheet curve.

You will see diodes in four jobs:

- **Reverse-polarity protection.** A series diode blocks current if someone connects the battery the wrong way round. It costs power all the time. With a 0.3 V drop at 500 mA, you lose 0.15 W, and a 5 V input becomes 4.7 V.
- **Light.** An LED is a diode that emits light. Its forward voltage is higher.
- **Clamping.** A clamp diode conducts when a pin goes above or below its safe range, and so limits the voltage. A **transient voltage suppressor (TVS)** is a diode made to clamp fast pulses such as static discharge. [Radio and antennas](/learn/radio-and-antennas) covers this use.
- **Flyback.** This is the one that protects your switch from a motor.

### Flyback: a coil does not stop at once

A motor, relay or solenoid contains a coil of wire, and a coil has a large inductance. Use V = L × dI/dt again. Assume a 1 mH coil that carries 100 mA. You switch it off in 1 microsecond. The equation gives 1 mH × 0.1 A / 1 µs = **100 V**, from a circuit that runs on 5 V. In practice the voltage rises until something conducts, and that can be the inside of your transistor.

A **flyback diode** gives the current another path. Connect it across the coil, with the **cathode to the positive supply**. In normal operation the diode is reversed and does nothing. When the switch opens, the coil current flows round through the diode and fades away. The voltage at the switch stays about one diode drop above the supply.

<div class="note danger">

**The diode direction is critical.** If you connect the flyback diode backwards, it conducts across the supply as soon as the switch turns on. That is close to a short circuit. The diode, the switch or the supply can overheat. Check the stripe before you apply power: stripe to positive.

</div>

A real case shows how much damage a power switch can do. A developer built a rocket launch controller on an ESP32-S3 with AI help. In April 2026 the chip [died on the first real igniter firing](https://www.steeman.be/posts/from-code-to-copper-what-ai-can-do-for-hardware-makers/). The firmware opened the relays in the wrong order, while about 6 A was flowing. An arc formed, and it coupled battery voltage into unprotected input pins. The repair had two parts: a new switch-off order in firmware, and clamp diodes on the pins.

## MOSFETs: a switch that a pin can control

A microcontroller pin supplies milliamps. A small motor can need hundreds of milliamps, and more at start-up. You need a switch between them.

A **metal-oxide-semiconductor field-effect transistor (MOSFET)** is that switch. It has three terminals. In an **N-channel** MOSFET, a positive voltage on the **gate**, measured from the **source**, lets current flow from the **drain** to the source.

The usual circuit is the **low-side switch**. The load sits between the positive supply and the drain. The source goes to ground. The pin drives the gate.

<figure>
<svg viewBox="0 0 720 345" role="img" aria-label="Low-side switch. A microcontroller pin drives a MOSFET gate through a 1 kilohm resistor. A 100 kilohm resistor pulls the gate to ground. A motor sits between plus 5 volts and the drain, with a flyback diode across it, cathode to plus." fill="none" stroke="currentColor" stroke-width="2" font-size="15">
<text x="405" y="26" text-anchor="middle" fill="currentColor" stroke="none">+5 V motor supply</text>
<path d="M330 90 V40 H480 V180 H330 M330 150 V210"/>
<rect x="280" y="90" width="100" height="60" rx="4" fill="var(--pink)"/>
<text x="330" y="125" text-anchor="middle" fill="currentColor" stroke="none">Motor</text>
<path d="M465 125 H495 L480 100 Z" fill="var(--yellow)"/>
<path d="M463 100 H497" stroke-width="4"/>
<text x="510" y="105" fill="currentColor" stroke="none">Flyback diode:</text>
<text x="510" y="126" fill="currentColor" stroke="none">stripe (cathode) to +</text>
<path d="M398 164 H446 V58 H404" stroke="var(--mat)" stroke-width="3" stroke-dasharray="6 5"/>
<path d="M392 58 L406 51 V65 Z" fill="var(--mat)" stroke="none"/>
<text x="510" y="164" fill="currentColor" stroke="none">Dashed: current path</text>
<text x="510" y="185" fill="currentColor" stroke="none">just after switch-off</text>
<rect x="20" y="205" width="130" height="50" rx="4" fill="var(--paper)"/>
<text x="85" y="235" text-anchor="middle" fill="currentColor" stroke="none">3.3 V pin</text>
<path d="M150 230 H170 M215 230 H300"/>
<rect x="170" y="221" width="45" height="18" fill="var(--paper)"/>
<text x="192" y="211" text-anchor="middle" fill="currentColor" stroke="none">1 kΩ</text>
<path d="M240 230 V262 M240 300 V320"/>
<circle cx="240" cy="230" r="4" fill="currentColor"/>
<rect x="231" y="262" width="18" height="38" fill="var(--paper)"/>
<text x="222" y="279" text-anchor="end" fill="currentColor" stroke="none">100 kΩ</text>
<text x="222" y="298" text-anchor="end" fill="currentColor" stroke="none">pull-down</text>
<path d="M300 205 V255" stroke-width="3"/>
<path d="M309 203 V217 M309 223 V237 M309 243 V257" stroke-width="3"/>
<path d="M309 210 H330 M309 250 H330 V320 M330 250 V230 H318"/>
<path d="M310 230 L320 225 V235 Z" fill="currentColor" stroke="none"/>
<text x="254" y="222" fill="currentColor" stroke="none">gate</text>
<text x="342" y="214" fill="currentColor" stroke="none">drain</text>
<text x="342" y="256" fill="currentColor" stroke="none">source</text>
<path d="M85 255 V320 H330"/>
<text x="342" y="325" fill="currentColor" stroke="none">shared ground</text>
</svg>
<figcaption>An N-channel MOSFET as a low-side switch. The pin and the motor supply must share ground.</figcaption>
</figure>

### The gate is a small capacitor

The gate is insulated from the rest of the part. It takes a short burst of charge when it switches, and almost no steady current after that. So a weak pin can hold a large load on.

But a gate that nothing drives keeps whatever charge is on it. At power-up your firmware has not configured the pin yet, so the gate floats. The motor can start by itself, or the MOSFET can turn half on and get hot. Add a **pull-down resistor** of 10 to 100 kΩ from the gate to ground. It holds the switch off until your code decides.

A pull-down cannot override a pin that drives high. On the ESP32-S3, GPIO18, GPIO19 and GPIO20 [drive high for about 60 microseconds at power-up](https://documentation.espressif.com/esp32-s3_datasheet_en.pdf) (table 2-2). Do not use them for a gate.

### Read the resistance at your gate voltage

A MOSFET that is on behaves like a small resistor. Its value is the **drain-source on-resistance (RDS(on))**. The heat is I² × RDS(on). At 1 A through 50 mΩ, the heat is 50 mW and the drop is 50 mV.

RDS(on) depends on the gate voltage. This is where people choose the wrong part, for two reasons:

- **The first page can show the best case.** Classic parts such as the IRF520 [need about 10 V on the gate](https://forum.digikey.com/t/guide-to-selecting-and-controlling-a-mosfet-for-3-3-vdc-logic-applications/42606) to reach the resistance in the datasheet. A 3.3 V pin cannot supply that.
- **The threshold voltage looks like the answer.** The **gate threshold voltage (VGS(th))** is where the part barely starts to conduct. It is not the voltage for "on".

Read a real datasheet. The [AO3400A](https://www.aosmd.com/sites/default/files/res/datasheets/AO3400A.pdf) is a small N-channel MOSFET. It lists:

| Gate voltage | What the datasheet promises |
|---|---|
| 0.65 to 1.45 V (threshold) | Only 0.25 mA flows |
| 2.5 V | At most 48 mΩ |
| 4.5 V | At most 32 mΩ |
| 10 V | At most 26.5 mΩ |

Your pin gives 3.3 V or a little less. There is no 3.3 V row, so use the nearest lower one: 48 mΩ at 2.5 V. At 1 A, that is at most 48 mW. The datasheet gives up to 125 °C of temperature rise per watt on its test board, so expect about 6 °C. RDS(on) also rises with temperature, so leave some margin.

A MOSFET with RDS(on) specified at a gate voltage that a logic pin can reach is called a **logic-level MOSFET**. Check which voltage the seller means. Some "logic-level" parts are specified at 4.5 V or 5 V, not at 3.3 V.

<div class="note">

**Ask your agent for the row, not the name.** Ask: "What is the maximum RDS(on) at a gate voltage of 2.5 V or 3.3 V? Give the datasheet table row or figure number." Reject an answer that quotes the 10 V value or the threshold voltage.

</div>

<div class="note try">

**Build this circuit in the game.** In the Solder Bench project [Fan switch](/bench?level=switch) you choose a MOSFET for a 3.3 V signal by the gate voltage in its data sheet, place the flyback diode the correct way round, and solder both. Some pads join a large copper area, so you also practise with a chisel tip.

</div>

## All three parts in one ring

<div class="note ring">

**A vibration motor in a smart ring uses the whole chapter.** The Open Ring team found that a motor like this [often needs 100 mA or more to start, which a 17 mAh cell cannot supply](https://interrupt.nordicsemi.com/blog/smart-ring-development-part-2). They added 940 µF of capacitors, at about USD 5.

Check the size with I × t / C. If the capacitors must supply 100 mA for 5 ms (the time is assumed), the voltage across 940 µF falls by about 0.53 V. The formula gives a fall of 50 V for 10 µF, so 10 µF cannot supply this burst. The newer [Onion Ring](https://github.com/oniondas/Onion-Ring) design also includes a vibration motor.

</div>

## Try it: switch a motor from a pin

<div class="note try">

**Drive a load that the pin cannot drive.** You need a dev board, a logic-level N-channel MOSFET, a small DC motor (3 to 6 V), a 1N4001 diode, 1 kΩ and 100 kΩ resistors, a 3 × AA battery box and a multimeter. See [the kit](/kit). Many good 3.3 V parts are tiny surface-mount parts, so buy one on a breakout board, or a through-hole part whose datasheet fits.

1. Measure the motor resistance. Divide the battery voltage by it. **Expect** the start-up current: for example 4.5 V / 9 Ω = 0.5 A. Stay below 1 A, the rating of the diode. If the motor needs more, choose a smaller motor.
2. Open the MOSFET datasheet. Write down the absolute maximum drain-source voltage, gate-source voltage, drain current and power. Then find RDS(on) at 2.5 V or 3.3 V. Find which leg is gate, drain and source, because the order differs between parts. **Expect** every limit to be well above your circuit's values.
3. With no power connected, build the circuit from the diagram. Use the battery box in place of the 5 V supply. Connect the battery negative to the board's ground. Do not connect the battery positive to the board. Check the diode stripe: it goes to battery positive.
4. Connect the battery before you load any code. **Expect** the motor to stay still, because the pull-down holds the gate low.
5. Power the board from USB. Use a pin that is not a boot-mode pin, such as D0 on a XIAO ESP32-S3. Write code that switches it on for one second and off for one second. **Expect** the motor to follow. The 1N4001 is suitable for this slow switching. For fast PWM, use a Schottky or fast-recovery diode, because a 1N4001 turns off slowly.
6. Set the pin high and keep it high. Measure from gate to source, then from drain to source. **Expect** about 3.3 V, then a few tens of millivolts or less. If the second reading is several hundred millivolts, the MOSFET is not fully on. Disconnect the battery and check the part.
7. Hold the reset button. **Expect** the motor to stop and stay off.

</div>

You can now read the power and switching parts of most small schematics. Next, [Power and batteries](/learn/power-and-batteries) explains where the 3.3 V comes from and how long a cell can supply it.

## Where to go deeper

- [SparkFun: Capacitors](https://learn.sparkfun.com/tutorials/capacitors): capacitor types, units and uses, written for beginners.
- [Analog Devices: decoupling, part 2](https://www.analog.com/en/resources/analog-dialogue/studentzone/studentzone-april-2017.html): more detail on why the short path matters.
- [SparkFun: Diodes](https://learn.sparkfun.com/tutorials/diodes): diode types and how to read their curves.
- [DigiKey: choosing a MOSFET for 3.3 V logic](https://forum.digikey.com/t/guide-to-selecting-and-controlling-a-mosfet-for-3-3-vdc-logic-applications/42606): compares real parts with their datasheet curves.
- [Falstad circuit simulator](https://www.falstad.com/circuit/): build the RC and flyback circuits and watch the current, with no parts to damage.
- [ESP32-S3 schematic checklist](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html): see how a chip maker states its capacitor and reset rules.
