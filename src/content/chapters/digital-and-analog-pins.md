Your firmware touches the outside world only through pins. In software, a wrong value gives you an error or a bad result. On a pin, a wrong voltage can destroy the chip, and the compiler does not warn you. A correct program can also fail because the pin was never given a clear high or low.

In this chapter you learn what a pin accepts, what it can supply, and how to convert between voltages and numbers. The examples use the ESP32-S3, the main chip on this site. The ideas apply to all microcontrollers, but you must look up the numbers for each chip.

## What a pin can do

A microcontroller (MCU) is a chip with a processor, memory and pins that software controls. A pin that software can use for general purposes is a **GPIO** (general-purpose input/output) pin. It has two basic modes:

- **Output.** The chip connects the pin to its supply voltage (high) or to ground (low).
- **Input.** The chip measures the pin and reports 1 or 0. An input draws almost no current: [at most 50 nA](https://documentation.espressif.com/esp32-s3_datasheet_en.pdf) on the ESP32-S3.

An output pin is a signal source, not a power source. It can supply only milliamps. The [ESP32-S3 datasheet](https://documentation.espressif.com/esp32-s3_datasheet_en.pdf) lists 40 mA as the *typical* source current at the strongest drive setting. Most pins start at a setting of about 20 mA. These figures are not a safe limit to design to. For an LED, aim for 10 mA or less (this site's advice, not an Espressif number).

## Logic levels: a pin is not a boolean

Software sees 1 or 0. The wire carries a voltage, and it can have any value. The chip uses **logic thresholds** to convert one to the other.

The electrical characteristics table in the datasheet gives them. VDD is the name for the chip's supply voltage. For the ESP32-S3 with a 3.3 V supply, [table 5-4](https://documentation.espressif.com/esp32-s3_datasheet_en.pdf) says:

| Datasheet name | Meaning | Rule | At 3.3 V |
|---|---|---|---|
| VIL, maximum | Highest voltage that always reads as 0 | 0.25 × VDD | 0.83 V |
| VIH, minimum | Lowest voltage that always reads as 1 | 0.75 × VDD | 2.48 V |
| VIH, maximum | Highest voltage permitted on the pin | VDD + 0.3 V | 3.6 V |

<figure>
<svg viewBox="0 0 720 220" role="img" aria-label="Voltage scale from 0 to 5 volts for an ESP32-S3 input. 0 to 0.83 volts reads 0. 0.83 to 2.48 volts is undefined. 2.48 to 3.6 volts reads 1. Above 3.6 volts can damage the pin.">
<text x="456" y="40" font-size="14" text-anchor="middle" fill="currentColor">3.3 V supply</text>
<line x1="456" y1="48" x2="456" y2="80" stroke="var(--mat)" stroke-width="3"/>
<text x="650" y="40" font-size="14" text-anchor="middle" fill="currentColor">5 V signal</text>
<line x1="660" y1="48" x2="660" y2="80" stroke="var(--mat)" stroke-width="3"/>
<rect x="60" y="80" width="99" height="60" fill="var(--paper)" stroke="currentColor" stroke-width="1.5"/>
<rect x="159" y="80" width="198" height="60" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="6 5"/>
<rect x="357" y="80" width="135" height="60" fill="var(--pink)" stroke="currentColor" stroke-width="1.5"/>
<rect x="492" y="80" width="168" height="60" fill="var(--yellow)" stroke="currentColor" stroke-width="1.5"/>
<text x="109" y="115" font-size="15" text-anchor="middle" fill="currentColor">reads 0</text>
<text x="258" y="115" font-size="15" text-anchor="middle" fill="currentColor">undefined: 0 or 1</text>
<text x="424" y="115" font-size="15" text-anchor="middle" fill="currentColor">reads 1</text>
<text x="576" y="115" font-size="15" text-anchor="middle" fill="#1a1b3a">can cause damage</text>
<text x="60" y="164" font-size="14" text-anchor="middle" fill="currentColor">0 V</text>
<text x="159" y="164" font-size="14" text-anchor="middle" fill="currentColor">0.83 V</text>
<text x="357" y="164" font-size="14" text-anchor="middle" fill="currentColor">2.48 V</text>
<text x="492" y="164" font-size="14" text-anchor="middle" fill="currentColor">3.6 V</text>
<text x="660" y="164" font-size="14" text-anchor="middle" fill="currentColor">5 V</text>
<text x="360" y="200" font-size="14" text-anchor="middle" fill="currentColor">Voltage on the input pin (ESP32-S3, 3.3 V supply)</text>
</svg>
<figcaption>One input pin has four voltage regions. Your program sees only 0 or 1.</figcaption>
</figure>

Between 0.83 V and 2.48 V, the datasheet promises nothing. The pin can read 0, read 1, or change between them. A design is correct only if each signal stays out of this region, except for the short time when it changes level.

### Two kinds of limit in a datasheet

**Recommended operating conditions** are the values at which the chip works as specified. **Absolute maximum ratings** are stress limits. Beyond them, the chip can be damaged permanently. They are not design targets.

In the ESP32-S3 datasheet, the absolute maximum table gives a voltage for the *power* pins only (-0.3 to 3.6 V). The limit for signal pins is the VDD + 0.3 V figure in table 5-4.

That limit depends on VDD. If the MCU has no power, VDD is 0 V, and the limit is only 0.3 V. A powered sensor that drives an unpowered MCU breaks the rule even at 3.3 V.

<div class="note danger">

**Do not connect 5 V to a 3.3 V pin.**

Most modern MCUs use 3.3 V, and 5 V on a pin damages many of them. Treat all ESP32-S3 pins as not 5 V tolerant. Many modules have a 5 V power input but also send 5 V signals. Check the signal voltage, not only the supply voltage.

</div>

## Floating inputs and pull resistors

Connect a button between a pin and ground. When you press it, the pin is at 0 V. When you release it, the pin is connected to nothing. What does it read?

There is no correct answer. An input that nothing drives is a **floating input**. It draws so little current that very small charges move its voltage. Your finger, a nearby wire or mains wiring in the wall can change it.

A floating input is like an uninitialised variable. The value is whatever was there. The solution is also similar: give it a default.

A **pull-up resistor** connects the pin to the supply, so the default is high. A **pull-down resistor** connects it to ground, so the default is low. The resistor must be weak enough that the button can override it.

<figure>
<svg viewBox="0 0 720 320" role="img" aria-label="Three button circuits. Without a resistor and with the button open, the pin value is unknown. With a 10 kilohm pull-up and the button open, the pin reads 1. With the button pressed, 0.33 milliamps flows to ground and the pin reads 0.">
<g fill="none" stroke="currentColor" stroke-width="2">
<line x1="240" y1="20" x2="240" y2="300" stroke-width="1" stroke-dasharray="4 5"/>
<line x1="480" y1="20" x2="480" y2="300" stroke-width="1" stroke-dasharray="4 5"/>
<path d="M150 170 H90 V200 M90 232 L110 204 M90 232 V256 M76 256 H104 M81 262 H99 M86 268 H94"/>
<path d="M330 70 V90 M330 140 V200 M330 170 H390 M330 232 L350 204 M330 232 V256 M316 256 H344 M321 262 H339 M326 268 H334"/>
<path d="M570 170 H630 M556 256 H584 M561 262 H579 M566 268 H574"/>
<path d="M570 70 V90 M570 140 V256" stroke="var(--mat)" stroke-width="4"/>
<rect x="320" y="90" width="20" height="50" fill="var(--paper)"/>
<rect x="560" y="90" width="20" height="50" fill="var(--paper)"/>
<rect x="150" y="152" width="70" height="36" fill="var(--yellow)"/>
<rect x="390" y="152" width="70" height="36" fill="var(--pink)"/>
<rect x="630" y="152" width="70" height="36" fill="var(--pink)"/>
</g>
<g fill="currentColor">
<circle cx="90" cy="200" r="4"/><circle cx="90" cy="232" r="4"/>
<circle cx="330" cy="170" r="4"/><circle cx="330" cy="200" r="4"/><circle cx="330" cy="232" r="4"/>
<circle cx="570" cy="170" r="4"/><circle cx="570" cy="200" r="4"/><circle cx="570" cy="232" r="4"/>
</g>
<g font-size="14" fill="currentColor" text-anchor="middle">
<text x="120" y="32">No resistor, open</text>
<text x="360" y="32">Pull-up, open</text>
<text x="600" y="32">Pull-up, pressed</text>
<text x="330" y="62">3.3 V</text>
<text x="570" y="62">3.3 V</text>
<text x="185" y="175" fill="#1a1b3a">pin</text>
<text x="425" y="175">pin</text>
<text x="665" y="175">pin</text>
<text x="120" y="300">Reads 0 or 1</text>
<text x="360" y="300">Reads 1</text>
<text x="600" y="300">Reads 0</text>
</g>
<g font-size="14" fill="currentColor" text-anchor="end">
<text x="310" y="120">10 kΩ</text>
<text x="550" y="120">10 kΩ</text>
<text x="74" y="221">button</text>
<text x="314" y="221">button</text>
<text x="554" y="221">button</text>
</g>
<text x="590" y="120" font-size="14" fill="currentColor">0.33 mA</text>
</svg>
<figcaption>The resistor sets the default level. The pressed button overrides it, and a small current flows.</figcaption>
</figure>

Check the 10 kΩ example with numbers:

- **Pressed:** the full 3.3 V is across the resistor. The current is 3.3 V / 10 kΩ = 0.33 mA.
- **Released:** at most 50 nA of leakage flows through the resistor. It causes a drop of 50 nA × 10 kΩ = 0.5 mV. The pin stays at almost exactly 3.3 V, far above 2.48 V.

A smaller resistor wastes more current while the button is pressed. With a much larger resistor, noise can move the level more easily.

The logic is inverted: pressed reads 0. This is called **active low**. Name the variable for it, for example `button_n`.

The ESP32-S3 also has internal pull resistors that software can switch on. They are [about 45 kΩ, typical](https://documentation.espressif.com/esp32-s3_datasheet_en.pdf). They are enough for many buttons with short wires.

### Open-drain outputs

Some outputs can only pull a line low or let it go. This type is called **open-drain**. It never drives the line high. A pull-up resistor must make the high level.

This lets several chips share one wire safely. If one normal output drives high and another drives low, they make a short circuit. Two open-drain outputs cannot. The I2C sensor bus uses this method. See [Buses, schematics and datasheets](/learn/buses-and-datasheets).

## Pins with a second job at reset

Before your code runs, the chip must decide some things, for example whether to run your program or wait for a new one. It reads the voltage on a few **strapping pins** at reset to decide.

After the reset, these pins work as normal GPIO, so the mistake is easy to make. You connect a part to such a pin, and the part holds it at the wrong level at reset.

The [ESP32-S3 has four](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html):

| Pin | What it selects |
|---|---|
| GPIO0 | Start mode. High runs your program from flash memory. Low, with GPIO46 low, enters download mode. |
| GPIO46 | Used with GPIO0 for the start mode. Also controls start messages. |
| GPIO45 | Supply voltage for the flash memory. |
| GPIO3 | Source of the JTAG debug signals. |

Other chips in the same family use other pins. A [developer's list of mistakes on the original ESP32](https://dev.to/esmailsarhadi/your-ai-agent-writes-esp32-firmware-that-compiles-then-it-kills-the-board-1bgd) gives three examples. GPIO6 is wired to the flash memory, so the module does not start if you use it. GPIO12 is a strapping pin that stops the start if it is held high. GPIO34 is input only, so a relay on it never moves.

All of that code compiles. The compiler does not know what the pin is connected to.

<div class="note">

**Ask your agent for evidence on each pin.**

Ask for a pin table before any code. Each row needs the pin, its function, its voltage, its level at reset, and the datasheet page that proves the limit. Then open the datasheet and check each row yourself. See [Coding agents for hardware](/learn/agents-for-hardware).

</div>

## Voltage dividers

Sometimes a voltage is too high for a pin. A lithium cell reaches 4.2 V, and the pin accepts 3.6 V. A **voltage divider** makes a smaller voltage that is a fixed fraction of the input. It is two resistors in series, and you take the output from the point between them.

Both resistors carry the same current: I = Vin / (R1 + R2). The output is the voltage across the lower resistor, R2:

**Vout = Vin × R2 / (R1 + R2)**

For a battery monitor, use 1 MΩ over 1 MΩ. At 4.2 V, the output is 4.2 × 1 / 2 = 2.1 V. The divider draws 4.2 V / 2 MΩ = 2.1 µA. It draws this all the time, also while the MCU sleeps. So the resistors must be large.

### The load changes the answer

The formula assumes that nothing draws current from the output. A load is a second path to ground, in parallel with R2. The lower half then has less resistance, so Vout falls.

This is why a divider is not a power supply. Take 5 V with 1 kΩ over 2 kΩ. With no load, the output is 3.33 V. Now connect a load that needs 100 mA at 3.3 V, which is about 33 Ω. The output falls to about 0.16 V.

All the load current must pass through R1. Even with the output shorted to ground, 1 kΩ passes only 5 V / 1 kΩ = 5 mA. Use a [voltage regulator](/learn/power-and-batteries) for power.

As a rule of thumb, the load should have at least 100 times the resistance of R2. The error is then 1% or less.

Try the "Battery monitor" preset first. Then connect a load and reduce its resistance until the error passes 10%. Finish with the "Divider as power supply (wrong)" preset and watch the output fall.

<hw-widget name="voltage-divider"></hw-widget>

## Level shifting: connect 5 V parts to 3.3 V parts

**Level shifting** converts a signal from one logic voltage to another. The right method depends on the direction and the type of signal.

| Signal | Method | Why |
|---|---|---|
| 5 V output to 3.3 V input, one direction | Divider, for example [1 kΩ and 2 kΩ](https://learn.sparkfun.com/tutorials/logic-levels/all) | Gives 3.33 V. The input is a light load. |
| I2C, both directions | MOSFET shifter as in [AN10441](https://www.mouser.com/pdfDocs/AN10441.pdf), sold as a [BSS138 board](https://www.adafruit.com/product/757) | Works with open-drain lines and pull-ups. |
| Fast signals that drive both high and low, such as SPI | Level translator chip | Drives both edges actively. |

The divider for a signal uses small resistors, not megohms. Each input and wire behaves like a small capacitor, and the resistors must charge it. Large resistors charge it slowly, so a fast signal never reaches its full level.

The BSS138 board makes its high level through pull-up resistors, so its rising edges are slow. Do not use it for fast SPI. The exact speed limit is not verified here.

A 3.3 V output often drives a 5 V input directly, but the input type decides. TTL-type 5 V inputs accept [2.0 V or more as high](https://learn.sparkfun.com/tutorials/logic-levels/all), so 3.3 V is enough. Many CMOS-type inputs need more, often about 0.7 × 5 V = 3.5 V. That figure is a common value, not verified for any specific part. Find VIH in the part's datasheet.

In all cases, connect the grounds of both boards. Without a shared ground, a voltage on the signal wire [has no reference](/learn/voltage-current-power).

## ADC: from voltage to number

An **ADC** (analog-to-digital converter) measures a voltage and returns an integer, called a code. A 12-bit ADC has 2¹² = 4096 codes, from 0 to 4095. If the range is 3.3 V, one step is 3.3 V / 4096 = 0.8 mV.

To convert a code to volts in this ideal case: **V = code / 4095 × range**. Code 2606 gives 2606 / 4095 × 3.3 V = 2.10 V.

### Resolution is not accuracy

Resolution is the size of one step. Accuracy is the distance between the result and the true voltage. A number with 12 decimal places is not more correct than one with 2.

The [ESP32-S3 datasheet](https://documentation.espressif.com/esp32-s3_datasheet_en.pdf) (table 5-6) gives the total error *after* calibration:

| Input range | Error |
|---|---|
| 0 to 850 mV | ±5 mV |
| 0 to 1100 mV | ±6 mV |
| 0 to 1600 mV | ±10 mV |
| 0 to 2900 mV | ±50 mV |

The widest specified range ends at 2.9 V, so do not trust a reading near 3.3 V. Also, ±50 mV is about 60 steps of 0.8 mV, so do not trust all 12 bits.

In the battery monitor, the pin sees 2.1 V, which is in the ±50 mV range. You multiply by 2 to get the battery voltage, so the error also doubles, to about ±100 mV. Resistor tolerance adds more. Pin leakage adds more too. The two 1 MΩ resistors act like 500 kΩ in series with the pin, so 50 nA can move the pin by 25 mV. That is 50 mV at the battery.

For a better reading on an ESP32-S3:

- Use the calibrated reading function of your framework. It returns millivolts. Do not scale the raw code yourself.
- Use a pin on ADC1 (GPIO1 to GPIO10). ADC2 is shared with Wi-Fi, and a read [can fail with a timeout](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/peripherals/adc/adc_oneshot.html).
- Add a 0.1 µF capacitor from the pin to ground, as the [Espressif checklist](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html) recommends. It supplies the short burst of current that each sample takes. This is important after a high-resistance divider.
- Check the voltage at start-up. The same checklist says to keep ADC pins at or below 1.4 V, or above 2.0 V, for the first 5 ms of each chip start. The 1 MΩ over 1 MΩ divider breaks this rule when the cell is between 2.8 V and 4.0 V. With 470 kΩ over 1 MΩ, a cell from 3.0 V to 4.2 V gives 2.04 V to 2.86 V. That is above 2.0 V and inside the 2.9 V range.

<div class="note ring">

**In the smart ring.**

The open Aura ring design has [a thermistor at the battery](https://heypcb.ai/ring/designs/aura/ring). A thermistor is a resistor whose value changes with temperature. The usual way to read one is with a voltage divider and an ADC. Which chip does this in Aura is not verified here.

The design also has a [separate fuel gauge chip, the MAX17262H](https://heypcb.ai/ring), to estimate the remaining charge. A divider and an ADC give only the voltage. The voltage of a lithium cell changes little over much of its discharge, and it drops when the load increases. A small voltage error can thus mean a large error in remaining charge.

Aura's regulator supplies 1.8 V, not 3.3 V. If you connect a 3.3 V debug tool to a 1.8 V chip, you have the same problem as 5 V into a 3.3 V pin.

</div>

## PWM: from number to average

Most output pins can make only two voltages. To get a value between them, switch the pin on and off quickly. This is **PWM** (pulse-width modulation). The **duty cycle** is the fraction of time that the pin is high. A hardware timer does the switching.

Average voltage = duty cycle × supply. At 25% on a 3.3 V pin, the average is 0.25 × 3.3 V = 0.83 V.

<figure>
<svg viewBox="0 0 720 270" role="img" aria-label="Two PWM waveforms between 0 and 3.3 volts. At 25 percent duty the average is 0.83 volts. At 75 percent duty the average is 2.48 volts.">
<g font-size="15" fill="currentColor" text-anchor="middle">
<text x="190" y="40">25% duty cycle</text>
<text x="540" y="40">75% duty cycle</text>
<text x="190" y="240">Average 0.83 V</text>
<text x="540" y="240">Average 2.48 V</text>
</g>
<g font-size="14" fill="currentColor" text-anchor="end">
<text x="43" y="85">3.3 V</text>
<text x="43" y="205">0 V</text>
</g>
<rect x="50" y="170" width="280" height="30" fill="var(--pink)"/>
<rect x="400" y="110" width="280" height="90" fill="var(--pink)"/>
<g fill="none" stroke="var(--mat)" stroke-width="3">
<path d="M50 200 V80 H67.5 V200 H120 V80 H137.5 V200 H190 V80 H207.5 V200 H260 V80 H277.5 V200 H330"/>
<path d="M400 200 V80 H452.5 V200 H470 V80 H522.5 V200 H540 V80 H592.5 V200 H610 V80 H662.5 V200 H680"/>
</g>
<g stroke="currentColor" stroke-width="2" stroke-dasharray="7 5">
<line x1="50" y1="170" x2="330" y2="170"/>
<line x1="400" y1="110" x2="680" y2="110"/>
</g>
</svg>
<figcaption>The pin is always at 0 V or 3.3 V. Only the average (dashed line) changes.</figcaption>
</figure>

The pin never has 0.83 V on it. Something else must do the averaging:

- **Your eye** averages an LED that blinks faster than you can see.
- **A motor** averages because its coil and its mass resist fast changes.
- **A resistor and a capacitor** together average the voltage. See [Capacitors, diodes and MOSFET switches](/learn/capacitors-diodes-mosfets).

A digital chip that receives this signal does no averaging. It sees fast pulses of a full 3.3 V.

### Why a pin cannot drive a motor

PWM can set the speed of a motor, but the pin must not supply the motor current. Assume a small motor that needs 200 mA. That is ten times the 20 mA default drive of the pin, and a motor takes much more when it starts or is blocked. The pin voltage collapses, or the pin overheats. The motor coil also makes a voltage spike when the current stops, and the spike can damage the pin.

Let the pin control a transistor, and let the transistor switch the motor current from the supply. That is the subject of [the next chapter](/learn/capacitors-diodes-mosfets).

## Build it and measure it

<div class="note try">

**Predict, measure, then break it.**

You need an ESP32-S3 board, a breadboard, a multimeter, three 10 kΩ resistors, a 10 kΩ potentiometer and a button. Use the 3.3 V pin of the board, never the 5 V pin. Remove USB power before you change the wiring. Check that GPIO1 and GPIO4 are free on your board. On the XIAO ESP32-S3 they are [D0 and D3](https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/).

1. **Divider.** Connect 10 kΩ over 10 kΩ from 3.3 V to ground. Write down your prediction, then measure the middle. Expected: about 1.65 V, within a few percent.
2. **Load.** Connect the third 10 kΩ resistor from the middle to ground. Predict first. The lower half is now 5 kΩ. Expected: 3.3 × 5 / 15 = about 1.10 V.
3. **Potentiometer.** Remove the resistors. A potentiometer is a divider with a movable middle contact. Connect its outer pins to 3.3 V and ground, and its middle pin to GPIO1. Run the first part of the code below. Compare the printed value with your meter at five positions. Expected: close agreement up to about 2.9 V, and unreliable values above that.
4. **Button with pull-up.** Connect 10 kΩ from GPIO4 to 3.3 V, and the button from GPIO4 to ground. If the button has four legs, use two diagonally opposite legs, because some legs are always connected in pairs. Run the second part. Expected: 1 when released, 0 when pressed, every time.
5. **Remove the pull-up.** Take out the 10 kΩ resistor and keep the button. Release the button, then touch the insulation of the wire. Expected: the value can stay at 0, or change without a press. Even if it looks stable, the input is still floating.
6. **Repair it in software.** Change `None` to `Pin.PULL_UP`. Expected: the button is reliable again, now with the internal resistor.

```python
# MicroPython on ESP32-S3. Part 1: potentiometer
from machine import Pin, ADC
import time

adc = ADC(Pin(1), atten=ADC.ATTN_11DB)  # widest input range
for _ in range(50):
    print(adc.read_u16() >> 4, adc.read_uv() / 1_000_000)  # code, volts
    time.sleep(0.5)

# Part 2: button
button_n = Pin(4, Pin.IN, None)  # None: no internal pull
while True:
    print(button_n.value())
    time.sleep(0.1)
```

A difference of more than 5% in steps 1 or 2 has a cause. Find it before you continue.

</div>

## Where to go deeper

- [ESP32-S3 datasheet](https://documentation.espressif.com/esp32-s3_datasheet_en.pdf): find tables 5-1, 5-4 and 5-6 yourself.
- [SparkFun: Logic Levels](https://learn.sparkfun.com/tutorials/logic-levels): shows TTL and CMOS thresholds next to each other.
- [SparkFun: Pull-up Resistors](https://learn.sparkfun.com/tutorials/pull-up-resistors): more detail on how to choose the value.
- [SparkFun: Voltage Dividers](https://learn.sparkfun.com/tutorials/voltage-dividers): more examples, including sensors that change resistance.
- SparkFun: [ADC](https://learn.sparkfun.com/tutorials/analog-to-digital-conversion) and [PWM](https://learn.sparkfun.com/tutorials/pulse-width-modulation): short introductions to both conversions.
- [Falstad circuit simulator](https://www.falstad.com/circuit/): build a divider, add a load and watch the current move.
