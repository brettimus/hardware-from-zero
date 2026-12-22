The chips on a board do not share memory. A sensor has a temperature, and your microcontroller (MCU) wants it. The value must travel along copper wires as a sequence of high and low voltages. A **bus** is a set of wires plus the rules for using them.

When a sensor "does not work", the cause is often on those wires, not in your code. Two things help you find it. One is a recording of the real signals. The other is the documentation: the schematic, which shows what is connected, and the datasheet, which states what each chip needs. This chapter teaches both.

## Four buses, four trade-offs

Each bus trades wire count against speed and simplicity.

| Bus | Signal wires (plus ground) | Typical use | Useful data rate |
|---|---|---|---|
| UART | TX, RX | Logs, GPS, modems | About 11.5 kB/s at 115200 baud |
| I2C | SDA, SCL, shared by all devices | Sensors, small displays | Under 44 kB/s at 400 kHz |
| SPI | SCK, MOSI, MISO, plus one CS per device | Displays, flash, SD cards | Up to 1.25 MB/s at 10 MHz |
| USB full speed | D+, D- | Flashing, console, keyboards | 12 Mbit/s before overhead |

You will also meet I2S, a bus that carries digital audio samples between chips.

All of these need a shared ground. A voltage exists only between two points, so a receiver without your ground has no reference for "high" or "low".

## UART: no clock, so both sides must agree

UART (universal asynchronous receiver-transmitter) sends bytes one bit at a time. Each side has a transmit pin (TX) and a receive pin (RX). Your TX goes to the other side's RX, and the reverse.

There is no clock wire. Both sides must use the same **baud rate**, which is the number of bit periods per second. The line rests high. A low start bit tells the receiver that a byte begins. The receiver then uses its own clock to sample the middle of each bit.

The common setting is "115200 8N1": 8 data bits, no parity bit, 1 stop bit. Each byte costs 10 bit periods, because the start and stop bits also take time. So 115200 / 10 = 11520 bytes per second.

This design explains the typical failure. The sample for the stop bit comes 9.5 bit periods after the start edge. If the two clocks differ by more than about 5%, that sample lands in the wrong bit. A small error is harmless. A wrong baud rate setting gives garbage characters.

## I2C: two shared wires with addresses

I2C (inter-integrated circuit) puts many chips on the same two wires. SDA carries data and SCL carries the clock. The MCU is normally the controller: it starts each transfer and sends the address of one device. The device with that address answers with an **acknowledge** bit (ACK): it holds SDA low for one clock. If nobody answers, SDA stays high. That is a NACK.

Every byte takes 9 clocks: 8 data bits plus the acknowledge bit. At 400 kHz that gives 44.4 kB/s at most. Addresses and register numbers use part of it.

You can think of a shared message bus where each message has an address. The analogy fails at the electrical level: no chip drives the high level.

### Why I2C needs pull-ups

I2C pins are open-drain. They can pull the wire to ground or release it. They cannot push it high. This is why many chips can share a wire safely: no chip can drive high while another drives low. A pull-up resistor from each wire to the supply creates the high level.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="An I2C bus. Two pull-up resistors connect the SDA and SCL wires to 3.3 volts. A microcontroller and two sensors share both wires." font-size="14" fill="currentColor">
<text x="60" y="30">3.3 V</text>
<g stroke="currentColor" stroke-width="2" fill="none">
<path d="M60 40H180M90 40V60M150 40V60"/>
</g>
<g stroke="var(--mat)" stroke-width="3" fill="none">
<path d="M150 100V130H690M90 100V165H690"/>
<path d="M220 130V205M400 130V205M580 130V205M290 165V205M470 165V205M650 165V205"/>
</g>
<g stroke="currentColor" stroke-width="2">
<rect x="80" y="60" width="20" height="40" fill="var(--yellow)"/>
<rect x="140" y="60" width="20" height="40" fill="var(--yellow)"/>
<rect x="180" y="205" width="150" height="70" fill="var(--paper)"/>
<rect x="360" y="205" width="150" height="70" fill="var(--paper)"/>
<rect x="540" y="205" width="150" height="70" fill="var(--paper)"/>
</g>
<g fill="var(--mat)">
<circle cx="220" cy="130" r="5"/><circle cx="400" cy="130" r="5"/><circle cx="580" cy="130" r="5"/>
<circle cx="290" cy="165" r="5"/><circle cx="470" cy="165" r="5"/><circle cx="650" cy="165" r="5"/>
</g>
<text x="176" y="85">Pull-up resistors create the high level</text>
<text x="594" y="120">SDA, data</text>
<text x="594" y="155">SCL, clock</text>
<g text-anchor="middle">
<text x="255" y="237">MCU</text><text x="255" y="259">controller</text>
<text x="435" y="237">Temperature</text><text x="435" y="259">address 0x48</text>
<text x="615" y="237">Fuel gauge</text><text x="615" y="259">address 0x36</text>
</g>
<text x="30" y="237">Chips can only</text>
<text x="30" y="259">pull low.</text>
</svg>
<figcaption>All devices share both wires. A dot marks a connection. Lines that cross without a dot are not connected. Ground is not drawn, but every device needs it.</figcaption>
</figure>

The resistor value matters because the wires, pins and connectors have capacitance. The pull-up must charge that capacitance on each rising edge. A large resistor charges it slowly, so the edge arrives too late. A small resistor makes the chip sink too much current when it pulls low.

### A worked pull-up calculation

The I2C specification gives both limits in [section 7.1 of UM10204](https://www.pololu.com/file/0J435/UM10204.pdf) (revision 7.0, copy hosted by Pololu).

The maximum comes from the rise time: `Rp(max) = tr / (0.8473 × Cb)`. Here `tr` is the longest allowed rise time and `Cb` is the bus capacitance. The 400 kHz mode allows 300 ns. Assume a capacitance of 100 pF:

`300 ns / (0.8473 × 100 pF) = 3.5 kΩ`

The minimum comes from the current that a chip can sink: `Rp(min) = (VDD − VOL) / IOL`. The specified values are a low level of at most 0.4 V at 3 mA. With a 3.3 V supply:

`(3.3 V − 0.4 V) / 3 mA = 970 Ω`

Choose a standard value between the limits. 2.2 kΩ is a good choice here: its rise time is about 186 ns. At 100 kHz the allowed rise time is 1000 ns, so the maximum becomes 11.8 kΩ. A slower bus accepts weaker pull-ups.

<div class="note">

**Too many pull-ups**

Many breakout boards include their own pull-ups. On one bus, these resistors are in parallel, so the total value falls. Five boards with 4.7 kΩ each give 4.7 / 5 = 0.94 kΩ. That is below the 970 Ω minimum. Remove the pull-ups from some boards. Some boards have a small jumper for this, [as SparkFun explains](https://learn.sparkfun.com/tutorials/i2c/all).

The opposite error is no pull-ups. The ESP32-S3 has internal ones of [about 45 kΩ](https://documentation.espressif.com/esp32-s3_datasheet_en.pdf), which is far above both maximums in this example.

</div>

### One address, two spellings

An I2C address normally has 7 bits. On the wire, a read/write bit follows it to make a full byte. The [TMP117 temperature sensor datasheet](https://www.ti.com/lit/ds/symlink/tmp117.pdf) writes one address as `1001000x`, where `x` is the read/write bit. The 7-bit address is 0x48. The byte on the wire is 0x90 for a write and 0x91 for a read.

Some documents print the 8-bit form and call it the address. If a device does not answer at 0x90, try 0x48. Most code libraries expect the 7-bit form.

## SPI: more wires, more speed

SPI (serial peripheral interface) uses a clock (SCK) and one data wire for each direction. MOSI carries data from the controller to the device. MISO carries data back. Newer documents can use other names, such as SDO and SDI, or COPI and CIPO. Check the direction of each pin, not only its name.

SPI has no addresses. Each device has its own chip select wire (CS), which is normally active when low. Think of a point-to-point link that a select line turns on. Ten devices usually need ten select wires.

Chips drive SPI lines both high and low, so edges are fast and no pull-up sets the speed. That is why SPI can run at 10 MHz and more. The cost is pins.

The protocol has four **clock modes**. They define whether the clock rests low or high, and whether data is sampled on the first or second clock edge. The device datasheet states which modes it accepts. In the wrong mode you often read data that is shifted by one bit, or data that is right only sometimes. SPI also has no acknowledge bit. A missing device usually reads as all 0x00 or all 0xFF, without an error.

Compare the three buses for one byte. Set different baud rates for the UART sender and receiver, then clear "device present" on I2C and look at the ACK slot.

<hw-widget name="bus-waveform"></hw-widget>

## USB-C: two small resistors that matter

USB is much more complex than the other buses, but your MCU and its libraries do most of the work. Two hardware errors are very common.

**The missing CC resistors.** A USB-C connector has two configuration channel pins, CC1 and CC2. A device that takes 5 V needs [a 5.1 kΩ resistor from each CC pin to ground](https://hackaday.com/2023/01/04/all-about-usb-c-resistors-and-emarkers). The power source looks for this resistor. If it does not find one, a C-to-C cable supplies no power.

The error is easy to miss. A USB-A port has its 5 V on at all times, so an A-to-C cable still works. The board passes your test and fails with another person's cable. Use two separate resistors. If you join the CC pins to one shared resistor, some cables with a chip inside do not work.

**The charge-only cable.** Some cables contain only the power wires. The board's LED lights, but your computer sees no device. If a board does not appear, change the cable first.

If you draw your own board, route D+ and D- as a **differential pair**: two traces, side by side and equal in length, that carry opposite signals. Espressif specifies [90 Ω differential impedance, plus or minus 10%](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/pcb-layout-design.html). See [PCB design](/learn/pcb-design).

## See the traffic with a logic analyser

A **logic analyser** records several wires as high or low over time and decodes the protocol. It is a packet capture for wires. Your log shows what your code asked for. The analyser shows what was sent.

A basic 8-channel, 24 MHz clone costs [about $9](https://www.jameco.com/z/LA-USB-Hiletgo-24MHz-8-Channel-USB-Logic-Analyzer_2319143.html?CID=MERCH) to [$27](https://sparkfun.com/products/18627). It works with the free program PulseView, which has decoders for UART, I2C and SPI. [SparkFun's guide](https://learn.sparkfun.com/tutorials/using-the-usb-logic-analyzer-with-sigrok-pulseview/all) covers the setup.

Set a sample rate of at least four times the bus clock, and preferably ten times. A 24 MHz analyser is fast enough for I2C and UART at the speeds above. It is too slow for 10 MHz SPI, so slow that bus down when you debug.

The tool has one important limit. It reduces each voltage to high or low. It cannot show a slow edge, noise, or a high level that is barely high enough. For those you need an oscilloscope, which draws voltage against time.

<div class="note danger">

**Check the input rating first**

Connect the analyser's ground to your board's ground before the signal wires. Do not connect it to any signal above its input rating. Never connect it to mains voltage or to a circuit that is not isolated from mains. The analyser joins your circuit directly to your computer's USB port.

</div>

## Read a schematic by its nets

A **schematic** shows which pins are connected. It does not show where parts sit on the board. A **net** is a set of pins that are electrically the same point. Two wires with the same net label are connected, even with no line between them. The name makes the link, as with a variable.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="Schematic fragment. A USB-C connector has separate 5.1 kilohm resistors from CC1 and CC2 to ground. The labels VBUS_5V, USB_DP and USB_DN connect it to a regulator and a microcontroller with no drawn line." font-size="14" fill="currentColor">
<g stroke="currentColor" stroke-width="2">
<rect x="30" y="35" width="160" height="235" fill="var(--paper)"/>
<rect x="560" y="35" width="140" height="70" fill="var(--paper)"/>
<rect x="560" y="135" width="140" height="135" fill="var(--paper)"/>
<path d="M190 75H250M190 110H250M190 145H250M520 75H560M520 185H560M520 230H560M190 190H230M290 190H330M190 232H230M290 232H330M330 190V256M314 256H346M320 263H340M326 270H334" fill="none"/>
<rect x="230" y="183" width="60" height="14" fill="var(--yellow)"/>
<rect x="230" y="225" width="60" height="14" fill="var(--yellow)"/>
</g>
<g fill="var(--pink)" stroke="var(--mat)" stroke-width="2">
<rect x="250" y="63" width="90" height="24"/><rect x="250" y="98" width="90" height="24"/><rect x="250" y="133" width="90" height="24"/>
<rect x="430" y="63" width="90" height="24"/><rect x="430" y="173" width="90" height="24"/><rect x="430" y="218" width="90" height="24"/>
</g>
<circle cx="330" cy="232" r="4"/>
<g text-anchor="middle">
<text x="295" y="80">VBUS_5V</text><text x="295" y="115">USB_DP</text><text x="295" y="150">USB_DN</text>
<text x="475" y="80">VBUS_5V</text><text x="475" y="190">USB_DP</text><text x="475" y="235">USB_DN</text>
<text x="260" y="178">R1 5.1 kΩ</text><text x="260" y="219">R2 5.1 kΩ</text>
<text x="80" y="58">J1 USB-C</text><text x="645" y="58">U2 regulator</text><text x="640" y="158">U1 MCU</text>
</g>
<g text-anchor="end">
<text x="182" y="80">VBUS</text><text x="182" y="115">D+</text><text x="182" y="150">D-</text><text x="182" y="195">CC1</text><text x="182" y="237">CC2</text>
</g>
<text x="568" y="80">IN</text><text x="568" y="190">D+</text><text x="568" y="235">D-</text>
<text x="356" y="268">Ground</text>
</svg>
<figcaption>A simplified schematic fragment. Equal labels are one net. The stacked short lines are the ground symbol. Some connections and parts are left out.</figcaption>
</figure>

Read a full schematic in this order:

1. **Power.** Where does energy enter? Which regulator makes each supply voltage? Which parts use each one?
2. **The MCU.** Find its supply pins, reset circuit, boot pins and programming connection.
3. **Each peripheral.** For each chip, find its supply, its bus wires, its address or select pin, and its interrupt wire.

This order works because a chip without correct power cannot do anything else correctly. A good first document is [Espressif's ESP32-S3 schematic checklist](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html). It explains the reason for most parts around the chip.

## Read a datasheet in a useful order

A **datasheet** is the manufacturer's document for a part. Treat it as an API reference with rate limits, but remember two differences. The "API" has voltage, temperature and timing conditions. And if you exceed a limit, the part can be damaged permanently.

Do not read it from start to finish. Use this order:

1. **Absolute maximum ratings.** Above these limits, damage can occur. They are not operating values.
2. **Recommended operating conditions.** The part is specified to work inside this range. Design here.
3. **Electrical characteristics.** These are the promised values, each with test conditions.
4. **Pinout.** Check the exact package, because one part can have several pinouts.
5. **Typical application circuit.** This is the manufacturer's example. Start from it.
6. **Package drawing.** You need this for the copper pads on your board.
7. **Errata.** This is a list of known chip faults, often in a separate document. [Espressif publishes one for the ESP32-S3](https://docs.espressif.com/projects/esp-chip-errata/en/latest/esp32s3/index.html).

Compare two chips. The TMP117 has an absolute maximum supply of 6 V and a recommended maximum of 5.5 V. The [ESP32-S3](https://documentation.espressif.com/esp32-s3_datasheet_en.pdf) has an absolute maximum of 3.6 V on its power pins, and a recommended range of 3.0 to 3.6 V. On the ESP32-S3 the two upper limits are the same, so there is no margin above 3.6 V.

### Typical is not a promise

The next figure shows one row from the TMP117 datasheet.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="One datasheet row: temperature accuracy, minimum minus 0.1, typical plus or minus 0.05, maximum 0.1 degrees Celsius, from minus 20 to 50 degrees with 8 averages at 1 hertz. Design to the minimum and maximum, not the typical value." font-size="14" fill="currentColor">
<rect x="20" y="40" width="680" height="100" fill="var(--paper)" stroke="currentColor" stroke-width="2"/>
<rect x="470" y="40" width="80" height="100" fill="var(--yellow)"/>
<path d="M20 85H700M150 40V140M400 40V140M470 40V140M550 40V140M620 40V140" stroke="currentColor" stroke-width="1.5"/>
<g text-anchor="middle">
<text x="85" y="68">Parameter</text><text x="275" y="68">Test conditions</text><text x="435" y="68">MIN</text><text x="510" y="68" fill="#1a1b3a">TYP</text><text x="585" y="68">MAX</text><text x="660" y="68">UNIT</text>
<text x="85" y="118">Accuracy</text><text x="275" y="118">-20 to 50 °C, 8 averages, 1 Hz</text><text x="435" y="118">-0.1</text><text x="510" y="118" fill="#1a1b3a">±0.05</text><text x="585" y="118">0.1</text><text x="660" y="118">°C</text>
</g>
<path d="M275 140V190M510 140V190M585 140V170H635V190" stroke="var(--mat)" stroke-width="3" fill="none"/>
<g fill="var(--paper)" stroke="var(--mat)" stroke-width="2">
<rect x="165" y="190" width="220" height="70"/><rect x="435" y="190" width="125" height="70"/><rect x="575" y="190" width="125" height="70"/>
</g>
<g text-anchor="middle">
<text x="275" y="221">The numbers hold only</text><text x="275" y="243">under these conditions.</text>
<text x="497" y="221">Usual result,</text><text x="497" y="243">not a promise.</text>
<text x="637" y="221">Design to</text><text x="637" y="243">these limits.</text>
</g>
</svg>
<figcaption>Temperature accuracy of the TMP117, simplified from section 6.5 of its datasheet.</figcaption>
</figure>

The typical error is ±0.05 °C. The limit is ±0.1 °C, twice as large. If your product needs ±0.05 °C, this row does not promise it. The conditions matter too: a wider temperature range has a wider limit.

### Let an agent help, but check the page

Coding agents are good at finding the correct section and explaining a term. They are less reliable with exact tables and drawings.

- One [study of chip package drawings](https://arxiv.org/abs/2508.03725) found that the multimodal models it tested had poor geometric perception.
- One [datasheet parser](https://github.com/NaniBer/datasheet-parser-new/pull/24) returned a single-amplifier pinout for a dual-amplifier chip. It gave four different answers in four runs, and none was correct. The page with the pinout had not been sent to the model. The model invented a plausible answer instead of reporting the gap.

Use a rule from the [chipsnitch](https://github.com/SIDDHANTCOOKIE/chipsnitch) project: every extracted pin or limit must have a page number and an exact quote. You do not need the tool, and this site has not tested it. Ask your agent for the quotes, then open each page yourself. See [Coding agents for hardware](/learn/agents-for-hardware) for the full method.

<div class="note ring">

**The same bus in the ring**

In the Aura open ring design, the TMP117 (0x48), the MAX17262H battery fuel gauge (0x36) and the BMA530 accelerometer (0x18) share one I2C bus. The controller is an nRF54L15. The board uses 2.2 kΩ pull-ups.

The [design package](https://heypcb.ai/ring/source/aura-ring-heypcb.zip) includes a small diagnostic program. It reads sensor IDs, a temperature and the fuel gauge registers. You do the same kind of register read in the task below. The package states that this program has not run on physical hardware, so its results are simulated.

</div>

## Hands-on: read a sensor, then watch the wires

The example uses a XIAO ESP32-S3 with MicroPython and a TMP117 breakout board. For another board or sensor, change the pins, address and registers. The [kit page](/kit) lists the tools.

<div class="note try">

**Scan, read, break and capture**

1. Disconnect USB. Connect sensor VIN to 3V3, GND to GND, SDA to D4 (GPIO5) and SCL to D5 (GPIO6). Check that the breakout has pull-ups. [Adafruit's TMP117 board](https://learn.adafruit.com/adafruit-tmp117-high-accuracy-i2c-temperature-monitor/pinouts) has 10 kΩ on each wire, which suits 100 kHz.
2. Reconnect USB and scan the bus. Expected result: `['0x48']`.

   ```python
   from machine import I2C, Pin
   i2c = I2C(0, sda=Pin(5), scl=Pin(6), freq=100_000)
   print([hex(a) for a in i2c.scan()])
   ```

3. Find the device ID register in the datasheet, then read it. Expected result: `0x117` in the low 12 bits.

   ```python
   raw = i2c.readfrom_mem(0x48, 0x0F, 2)
   print(hex(int.from_bytes(raw, "big") & 0x0FFF))
   ```

4. Read the temperature from register 0x00. One step is 0.0078125 °C, so a raw value of 3200 means 25.0 °C. Expected result: a value near room temperature. Touch the sensor and it rises.

   ```python
   def temperature():
       v = int.from_bytes(i2c.readfrom_mem(0x48, 0x00, 2), "big")
       return (v - 65536 if v > 32767 else v) * 0.0078125
   print(temperature())
   ```

5. Pull out the SDA wire and read again. Expected result: an `OSError`, and a scan that does not find 0x48. Write down the exact message. Then disconnect USB and replace the wire.
6. Keep USB disconnected and connect the analyser: ground to GND, channel 0 to SDA, channel 1 to SCL, channel 2 to D0 (GPIO1). Reconnect USB. The board lost its variables, so run the code from steps 2 and 4 again. Then start this loop:

   ```python
   from machine import UART
   import time
   uart = UART(1, baudrate=115200, tx=Pin(1), rx=Pin(2))
   while True:
       print(temperature())
       uart.write("Hello\n")
       time.sleep_ms(100)
   ```

7. In PulseView, capture 1 M samples at 4 MHz. That is 0.25 seconds. Add the I2C decoder and find address 0x48, register 0x00 and two data bytes. Expected result: the bytes convert to the temperature that your program printed.
8. Add a UART decoder on channel 2 at 115200 baud. Expected result: `Hello`. Then set the decoder to 9600 baud. Expected result: wrong characters or framing errors. The recording did not change. Only the interpretation changed.

</div>

## Common mistakes

| Symptom | Check first |
|---|---|
| UART shows nothing | TX connected to TX, or no shared ground |
| UART shows garbage | Baud rate mismatch |
| I2C scan is empty | Power, swapped SDA and SCL, missing pull-ups |
| I2C device in the scan, but your code fails | 8-bit address used in place of the 7-bit address |
| I2C works alone, fails with more boards | Total pull-up too low, or two devices with one address |
| SPI data looks shifted | Wrong clock mode |
| SPI reads only 0x00 or 0xFF | Chip select, power, or MISO wiring |
| Works in one unit, fails in others | Design uses "typical" values |

## Where to go deeper

- [SparkFun: Serial communication](https://learn.sparkfun.com/tutorials/serial-communication). The clearest introduction to UART framing and wiring.
- [UM10204, the I2C specification](https://www.pololu.com/file/0J435/UM10204.pdf). Read section 7.1 for pull-ups.
- [SparkFun: How to read a schematic](https://learn.sparkfun.com/tutorials/how-to-read-a-schematic). It covers symbols, part names and net labels.
- [TMP117 datasheet](https://www.ti.com/lit/ds/symlink/tmp117.pdf). A manageable real datasheet to practise the reading order on.
- [Hackaday: USB-C resistors and e-markers](https://hackaday.com/2023/01/04/all-about-usb-c-resistors-and-emarkers). It explains how a power source reads the CC pins.
