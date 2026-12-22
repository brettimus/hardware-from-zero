Your board can pass every check on the bench and still lose its Bluetooth connection when you put it in a case. The firmware did not change. The case, the battery or your hand changed the antenna.

This surprises software developers because the schematic is still correct. At low frequency, a schematic describes a circuit well: a wire connects two points and its shape does not matter. At radio frequency, the shape of the copper and the objects near it are part of the circuit.

This chapter gives you enough to use a radio safely in your own design. It also explains why the radio and the charger are two of the hardest parts of a smart ring.

## Impedance: resistance that depends on frequency

An ideal resistor opposes current by the same amount at every frequency. Capacitors and inductors do not. **Impedance** is the opposition to a changing current. It is measured in ohms, and it depends on frequency.

For an ideal capacitor, the size of the impedance is:

`Z = 1 / (2 x pi x f x C)`

Take the 0.1 uF capacitor that sits beside most chips:

- At 1 kHz, Z is about 1,600 ohm. The capacitor passes very little current.
- At 1 MHz, Z is about 1.6 ohm. The capacitor is almost a short circuit.

An inductor does the opposite. Its impedance is `2 x pi x f x L`, so it rises with frequency. Every piece of copper has some inductance. A useful rough figure for a thin trace is 1 nH for each millimetre. At 1 MHz, 1 nH is about 0.006 ohm, and you can ignore it. At 2.4 GHz, the same 1 nH is about 15 ohm, and you cannot.

### Transmission lines

A signal needs time to travel along a trace. If the trace is short, both ends are at nearly the same voltage at any moment. If the trace is long compared with the signal's wavelength, or with the time its edge takes to rise, the two ends are at different voltages. The trace is then a **transmission line**.

A transmission line has a **characteristic impedance**. This is the ratio of voltage to current in a wave that travels along the line. It comes from geometry: the width of the trace, its distance to the ground copper below, and the board material between them.

If a wave meets a different impedance, part of it reflects back. The reflected part does not reach the load, and it can distort the signal. The remedy is to keep the same impedance from source to load.

You will meet two controlled values on a hobby board. [Espressif's layout guide for the ESP32-S3](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/pcb-layout-design.html) specifies both:

- **50 ohm** for the trace between a radio chip and its antenna.
- **90 ohm differential** for the two USB data wires. Differential means that the signal is the voltage between the two wires.

You cannot choose the trace width from the impedance alone. You also need the **stackup**: the list of copper and insulation layers in the board, with their thicknesses. Your board factory publishes it. JLCPCB, for example, has [an impedance page](https://jlcpcb.com/impedance) with its stackups. You enter the stackup in a calculator, and the calculator gives the width.

<div class="note">

**Common mistake: measuring 50 ohm with a multimeter.** Characteristic impedance is not a resistance from one end of the trace to the other. A multimeter uses direct current and shows almost 0 ohm along a good 50 ohm trace. That reading is correct, but it says nothing about characteristic impedance.

</div>

## What an antenna needs

An antenna converts current in metal into a radio wave, and a radio wave back into current. It works well only near the frequency for which it is tuned.

Size sets the frequency. Radio waves travel at about 300,000 km per second, so the wavelength at 2.4 GHz is 12.5 cm. Many small antennas are based on a quarter of a wavelength, which is about 3 cm in free space. The zigzag of copper at the end of a radio module is a folded antenna that fits in less space.

Nearby objects change the tuning:

- **Metal and copper** carry currents that the antenna induces. Those currents shift the tuning and can cancel part of the wave. A battery counts as metal.
- **Plastic** slows the wave slightly, so the antenna tunes to a lower frequency.
- **Your body** contains water and salt. It shifts the tuning and absorbs energy at 2.4 GHz.

If you want one software analogy, a tuned antenna is like a parser for one exact format, and the enclosure is part of the input. Radio design has few other accurate parallels in software. Treat it as a specialist subject.

### Decibels in one minute

Radio loss is given in **decibels (dB)**, a logarithmic ratio. For power, -3 dB is half, -10 dB is one tenth, and -20 dB is one hundredth. Decibels add where ratios multiply. A loss of 3 dB followed by a loss of 10 dB is 13 dB, which leaves one twentieth of the power.

Your board reports **received signal strength (RSSI)** in **dBm**, which means decibels relative to 1 milliwatt. The values are negative because the received power is tiny. A reading of -60 dBm is one millionth of a milliwatt. A reading of -70 dBm is ten times weaker than -60 dBm.

## Use a certified module

You can put a bare radio chip on your board. You then have to design the 50 ohm trace, the antenna and the **matching network**. A matching network is a few small capacitors and inductors that make the antenna look like the impedance the chip needs. You tune it with a **vector network analyser (VNA)**, an instrument that measures how much of a signal reflects back at each frequency. Espressif also recommends a [four-layer board for this kind of design](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/pcb-layout-design.html).

A **radio module** is a small board that already contains the chip, the crystal and the matching. Many modules also contain the antenna. The maker did the tuning and paid for radio tests. Our rule: use a pre-certified module with a built-in antenna, or with the exact antenna that its maker supplies or approves.

### Where the module goes

The module maker tuned the antenna for open space. Your job is to keep the space open. The area that must stay free of copper and parts is the **antenna keep-out**.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="Three module positions. Best: the antenna extends past the board edge. Acceptable: the antenna is at the edge and the board is cut away around it. Bad: the module is in the middle of the board, surrounded by copper and a battery." font-size="14" fill="currentColor">
<text x="110" y="30" text-anchor="middle" font-weight="bold">Best: past the edge</text>
<rect x="20" y="110" width="180" height="140" fill="var(--paper)" stroke="currentColor" stroke-width="2"/>
<rect x="75" y="70" width="70" height="120" fill="var(--yellow)" stroke="currentColor" stroke-width="2"/>
<polyline points="82,102 82,78 94,78 94,102 106,102 106,78 118,78 118,102 130,102 130,78 138,78" fill="none" stroke="#1a1b3a" stroke-width="4"/>
<text x="110" y="155" text-anchor="middle" style="fill:#1a1b3a">module</text>
<text x="154" y="95">antenna</text>
<text x="110" y="230" text-anchor="middle">your board</text>
<text x="360" y="30" text-anchor="middle" font-weight="bold">Second: board cut away</text>
<path d="M270 70 H310 V110 H410 V70 H450 V250 H270 Z" fill="var(--paper)" stroke="currentColor" stroke-width="2"/>
<rect x="325" y="70" width="70" height="120" fill="var(--yellow)" stroke="currentColor" stroke-width="2"/>
<polyline points="332,102 332,78 344,78 344,102 356,102 356,78 368,78 368,102 380,102 380,78 388,78" fill="none" stroke="#1a1b3a" stroke-width="4"/>
<text x="360" y="155" text-anchor="middle" style="fill:#1a1b3a">module</text>
<text x="360" y="230" text-anchor="middle">your board</text>
<text x="610" y="30" text-anchor="middle" font-weight="bold">Bad: in the middle</text>
<rect x="510" y="50" width="200" height="200" fill="var(--paper)" stroke="currentColor" stroke-width="2"/>
<rect x="575" y="75" width="70" height="115" fill="var(--yellow)" stroke="currentColor" stroke-width="2"/>
<polyline points="582,107 582,83 594,83 594,107 606,107 606,83 618,83 618,107 630,107 630,83 638,83" fill="none" stroke="#1a1b3a" stroke-width="4"/>
<text x="610" y="158" text-anchor="middle" style="fill:#1a1b3a">module</text>
<text x="542" y="100" text-anchor="middle">copper</text>
<text x="678" y="100" text-anchor="middle">copper</text>
<rect x="530" y="205" width="160" height="32" fill="var(--pink)" stroke="currentColor" stroke-width="2"/>
<text x="610" y="226" text-anchor="middle">battery</text>
<text x="360" y="285" text-anchor="middle">In the case, also keep at least 15 mm free around the antenna.</text>
</svg>
<figcaption>Module positions seen from above. The zigzag is the antenna. The drawing is not to scale.</figcaption>
</figure>

Espressif gives [these rules for its modules](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/pcb-layout-design.html):

- Put the antenna outside the edge of your board if you can.
- If you cannot, put its connection point as close to the edge as possible. Cut away your board on both sides of the antenna and below it.
- Do not put the module in the middle of the board with a hole around the antenna.
- Leave at least 15 mm of clearance in all directions inside the enclosure.
- Test range and data rate in the final product.

A clean design rule check does not prove that these rules are met. The check knows about the keep-out only if someone drew it as a rule area. A coding agent can read a datasheet and copy a keep-out into your layout. It cannot tune a match, because tuning needs a measurement of the real object. See [PCB design](/learn/pcb-design) for how to draw the area.

<div class="note">

**Check which antenna your board has.** Boards with similar names can differ. The [ESP32-S3-WROOM-1 module](https://www.espressif.com/sites/default/files/documentation/esp32-s3-wroom-1_wroom-1u_datasheet_en.pdf) has an antenna on the module, and the WROOM-1U version has a connector for an external one. The [XIAO ESP32-S3](https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/) also uses a separate antenna. It comes in the package, and you must attach it to the small connector. If you do not, Wi-Fi and Bluetooth will be weak.

</div>

### What certification covers

Sending radio signals is regulated almost everywhere, and each region has its own bands and power limits. For example, LoRa (a long-range, low-data radio) uses different bands in different regions, so buy the board version for the place where you will use it.

A certified module helps, but it does not certify your product:

- **The conditions apply to you.** Follow the module's antenna and layout instructions, or its approval may not cover your use. For the WROOM-1U, the [datasheet](https://www.espressif.com/sites/default/files/documentation/esp32-s3-wroom-1_wroom-1u_datasheet_en.pdf) says that an antenna of a different type or gain may need more tests.
- **In the US, the rest of your circuit is still your responsibility.** The module's grant covers its intended transmissions. It does not cover unintentional emissions from your own circuit, which fall under FCC Part 15 Subpart B. The [FCC's module guidance](https://fcc.gov/sites/default/files/32-KDB-996369-Modules-TCB_Oct_2023.pdf) and [this guide from Ezurio](https://www.ezurio.com/resources/white-papers/fcc-guidance-on-transmitter-modules) explain the split.
- **In the EU, you assess the whole product.** A module with a CE mark does not give your product a CE mark.

This matters when you sell a device. [From prototype to product](/learn/prototype-to-product) covers the process.

## Why a metal ring is a hard radio problem

A metal ring breaks most of the rules above. It has no 15 mm of clearance. It is full of copper and battery. Its shell is metal, and a finger goes through the middle.

The shell matters most. At 2.4 GHz, current flows only in a thin layer at the surface of a metal. In titanium that layer is roughly 10 micrometres deep. A shell of 0.4 mm is about 40 times thicker, so almost no signal goes through the metal. The signal must leave through a gap, a window or an edge, or the shell itself must send it.

Two published designs make opposite choices:

- **Aura Ring** puts a chip antenna, which is an antenna made as a small ceramic part, inside a titanium shell. Its [design page](https://heypcb.ai/ring/designs/aura/ring) lists antenna matching as work that needs prototype tests. The board is not built.
- **Onion Ring** uses the [titanium shell as the antenna](https://github.com/oniondas/Onion-Ring). The author's simulation gives a total efficiency of -8.1 to -9.3 dB. That means 12 to 15% of the power leaves as radio, and the rest is lost. The result passes the author's limit of -15 dB. It is a simulation, not a measurement.

A loss of 9 dB does not make the ring useless. In open space, received power falls with the square of distance. A loss of 9 dB therefore cuts range to about one third. A phone is usually close to your hand, so a poor antenna can be good enough.

## Wireless charging uses a field, not a radio wave

A sealed ring has no charging port. The [Open Ring team](https://interrupt.nordicsemi.com/blog/smart-ring-development-part-2) chose sealed wireless charging because exposed metal contacts are hard to protect from sweat, water and static.

The principle is a transformer with an air gap. The dock drives an alternating current through a coil. The current makes a changing magnetic field. The field passes through a second coil in the ring and creates a voltage there. A charger chip converts that voltage into a controlled current for the cell.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="A dock driver feeds the dock coil. A changing magnetic field links the dock coil to the ring coil. The ring coil feeds a charger chip. A ferrite sheet sits between the ring coil and the metal shell." font-size="14" fill="currentColor">
<rect x="10" y="122" width="130" height="56" fill="var(--paper)" stroke="currentColor" stroke-width="2"/>
<text x="75" y="155" text-anchor="middle">Dock driver</text>
<path d="M140 140 H198 M140 160 H198" fill="none" stroke="currentColor" stroke-width="2"/>
<ellipse cx="210" cy="150" rx="14" ry="60" fill="none" stroke="currentColor" stroke-width="5"/>
<text x="210" y="60" text-anchor="middle">dock coil</text>
<path d="M226 118 C300 90 350 90 424 118 M226 150 H424 M226 182 C300 210 350 210 424 182" fill="none" stroke="var(--mat)" stroke-width="3" stroke-dasharray="8 6"/>
<text x="325" y="245" text-anchor="middle">changing magnetic field</text>
<ellipse cx="440" cy="150" rx="14" ry="60" fill="none" stroke="currentColor" stroke-width="5"/>
<text x="425" y="60" text-anchor="middle">ring coil</text>
<rect x="468" y="85" width="12" height="130" fill="var(--pink)" stroke="currentColor" stroke-width="1"/>
<text x="482" y="236" text-anchor="middle">ferrite</text>
<rect x="490" y="85" width="12" height="130" fill="currentColor"/>
<text x="530" y="60" text-anchor="middle">metal shell</text>
<path d="M436 210 V270 H560 M444 210 V256 H560" fill="none" stroke="currentColor" stroke-width="2"/>
<rect x="560" y="235" width="150" height="50" fill="var(--yellow)" stroke="currentColor" stroke-width="2"/>
<text x="635" y="265" text-anchor="middle" style="fill:#1a1b3a">Charger chip</text>
</svg>
<figcaption>Inductive charging. The ferrite guides the field back past the coil, so less of it reaches the metal.</figcaption>
</figure>

### Resonance

Two small coils with a gap between them transfer little power. Designers add a capacitor to each coil to improve this. A coil and a capacitor exchange energy at one natural frequency, which is their **resonance**:

`f = 1 / (2 x pi x sqrt(L x C))`

When both sides are tuned near the drive frequency, far more power crosses the gap. For example, take a coil of 250 nH and a target of 13.56 MHz. The formula gives a capacitor of about 550 pF.

Now put metal near the coil. The field makes currents circulate in the metal. These **eddy currents** heat the metal and oppose the field, which lowers the coil's inductance. If L falls by 10%, the resonance rises by about 5%, to 14.3 MHz. The coil is now out of tune and the metal is warm. This is why the coil must be tuned inside the real shell, not on the bench.

Two design features help. A **ferrite** sheet is a magnetic material that conducts electricity poorly. It guides the field away from the metal. A break in the shell stops current from circulating all the way around the ring.

<div class="note ring">

**What real rings use.** [Aura](https://heypcb.ai/ring/designs/aura/ring) has a 5-turn flat coil in the ring, a 4-turn coil in the dock, a ferrite sheet and one insulated break in the shell. It uses Renesas PTX30W and PTX130W chips at 13.56 MHz, the frequency that NFC (the short-range radio in payment cards) also uses. HeyPCB's comparison table, which is a secondary source, lists 6.78 MHz for Oura Ring 4 and Ring 5. Open Ring also used 6.78 MHz, with coils made from circuit board traces. Aura's coil tuning is not tested. Without instruments, this is one of the hardest parts of a ring to get right.

</div>

## Static: protect the place where it enters

**Electrostatic discharge (ESD)** is the spark that jumps when a charged person or object touches something. You can damage a chip with a spark that you do not feel.

The [ESP32-S3 datasheet](https://documentation.espressif.com/esp32-s3_datasheet_en.pdf) gives two ratings: 2,000 V human body model (HBM) and 1,000 V charged device model (CDM). These describe how a bare chip survives handling in a factory with static control. They do not describe a finished product that people touch.

Product tests normally use another standard, IEC 61000-4-2. The voltages look similar, but the current does not:

- The human body model discharges through 1,500 ohm. At 2,000 V, the peak current is about 1.3 A.
- In the 8 kV product test, [TI's ESD layout guide](https://www.ti.com/lit/pdf/slva680) works with about 30 A that rises in 0.8 ns.

The voltage is 4 times higher, but the current is more than 20 times higher.

### Why placement decides the result

A **transient voltage suppressor (TVS)** is a diode that does nothing at normal voltage and conducts hard when the voltage is too high. It sends the pulse to ground before the pulse reaches the chip.

It works only if the path to ground is very short. An inductor opposes fast change: `V = L x (change in current / time)`. The TI example is 30 A in 0.8 ns. At that rate, only 0.25 nH adds about 10 V. With the rough figure of 1 nH per millimetre, 5 mm of thin trace between the diode and ground adds about 190 V. The chip still sees that extra voltage.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="Two layouts. Good: the TVS diode is beside the USB connector, so the pulse goes to ground at once. Poor: the TVS diode is near the chip, so the pulse crosses the board first." font-size="14" fill="currentColor">
<text x="20" y="25" font-weight="bold">Good: TVS at the connector</text>
<rect x="20" y="42" width="130" height="50" fill="var(--paper)" stroke="currentColor" stroke-width="2"/>
<text x="85" y="72" text-anchor="middle">USB connector</text>
<path d="M190 67 H580" fill="none" stroke="currentColor" stroke-width="2"/>
<path d="M150 67 H190 V122" fill="none" stroke="var(--mat)" stroke-width="6"/>
<rect x="165" y="86" width="50" height="28" fill="var(--yellow)" stroke="currentColor" stroke-width="2"/>
<text x="190" y="105" text-anchor="middle" style="fill:#1a1b3a">TVS</text>
<path d="M174 123 H206 M180 129 H200 M186 135 H194" fill="none" stroke="currentColor" stroke-width="2"/>
<text x="400" y="56" text-anchor="middle">only a small part continues</text>
<rect x="580" y="42" width="120" height="50" fill="var(--paper)" stroke="currentColor" stroke-width="2"/>
<text x="640" y="72" text-anchor="middle">Chip</text>
<text x="20" y="180" font-weight="bold">Poor: TVS near the chip</text>
<rect x="20" y="197" width="130" height="50" fill="var(--paper)" stroke="currentColor" stroke-width="2"/>
<text x="85" y="227" text-anchor="middle">USB connector</text>
<path d="M530 222 H580" fill="none" stroke="currentColor" stroke-width="2"/>
<path d="M150 222 H530 V277" fill="none" stroke="var(--mat)" stroke-width="6"/>
<rect x="505" y="241" width="50" height="28" fill="var(--yellow)" stroke="currentColor" stroke-width="2"/>
<text x="530" y="260" text-anchor="middle" style="fill:#1a1b3a">TVS</text>
<path d="M514 278 H546 M520 284 H540 M526 290 H534" fill="none" stroke="currentColor" stroke-width="2"/>
<text x="330" y="211" text-anchor="middle">the pulse crosses the board first</text>
<rect x="580" y="197" width="120" height="50" fill="var(--paper)" stroke="currentColor" stroke-width="2"/>
<text x="640" y="227" text-anchor="middle">Chip</text>
</svg>
<figcaption>The thick line is the path of the pulse. In the poor layout, it can couple into every trace that it passes.</figcaption>
</figure>

So use this order in your layout: connector, then TVS, then chip. Put the ground pad of the TVS directly on a **via**, a plated hole that connects copper layers, down to the ground plane. Do the same for buttons and other parts that people touch.

Choose the part with care for USB. A TVS has capacitance, and too much of it rounds the edges of the data signal. Choose one whose datasheet says it is for USB data lines.

## Try it

You need a dev board and its datasheet. The program below only listens for networks. It does not need your Wi-Fi password.

<div class="note try">

**Find the keep-out, then measure your hand.**

1. Open the documentation for your module and find the antenna keep-out drawing. For an ESP32-S3-WROOM-1, start with the pin layout in the [module datasheet](https://www.espressif.com/sites/default/files/documentation/esp32-s3-wroom-1_wroom-1u_datasheet_en.pdf). Expected result: you can point to the antenna on your real board.
2. Draw a rectangle for a board of your own. Mark the module, the board edge, the USB connector, the battery and any metal screws. Expected result: the antenna is at or past an edge, and all metal is outside the keep-out.
3. If your board has a separate antenna, disconnect USB and attach it. Reconnect USB. Then load this Arduino sketch, with the name of a 2.4 GHz network near you. A phone hotspot is a good choice, because one name then means one transmitter.

```cpp
#include <WiFi.h>
const char* NAME = "your-network-name";

void setup() {
  Serial.begin(115200);
  WiFi.mode(WIFI_STA);
}

void loop() {
  int n = WiFi.scanNetworks();
  for (int i = 0; i < n; i++) {
    if (WiFi.SSID(i) == NAME) Serial.println(WiFi.RSSI(i));
  }
  WiFi.scanDelete();
}
```

4. Put the board 2 to 3 m from the transmitter and do not move either one. Write down 10 readings and calculate the average. Expected result: negative numbers, often between -30 and -70, that vary by a few dB.
5. Close your hand around the antenna without touching bare pins. Take 10 more readings. Expected result: the average normally falls by several dB. A fall of 3 dB means half the power, and 10 dB means one tenth.
6. Remove your hand and measure again. Expected result: the average returns close to the first value. If it does not, something else in the room changed, so repeat the test.

</div>

Your hand covered the antenna for one minute. A ring is on a finger all the time.

## Where to go deeper

- [Espressif PCB layout guide for the ESP32-S3](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/pcb-layout-design.html): read the section on module placement before you draw your first board.
- [TI ESD layout guide](https://www.ti.com/lit/pdf/slva680): shows how small layout changes alter the voltage that a chip sees.
- [Falstad circuit simulator](https://www.falstad.com/circuit/): change the frequency on a coil and capacitor and watch resonance.
- [Open Ring hardware article](https://interrupt.nordicsemi.com/blog/smart-ring-development-part-2): explains the charging choice and other trade-offs in a small ring.
- [Onion Ring repository](https://github.com/oniondas/Onion-Ring): includes antenna and coil simulations that you can read, with clear limits on what they prove.
