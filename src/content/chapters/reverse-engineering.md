A finished product is a set of answers. Somebody chose the chips, the battery, the case and the update method. **Reverse engineering** means working out those answers from the product itself. It is a fast way to learn how real devices are built.

You already have many of the skills. Reading a binary and decoding a protocol are software work. The new skills are physical: you open a case, find the correct points on a board, and connect wires without damage.

The work is like debugging an undocumented binary API, with a debugger attached by wire. The analogy fails at the wire. A bad API request returns an error. A wrong voltage can destroy the target.

<div class="note">

**Scope of this chapter**

This is an overview for devices that you own. It covers only targets that run from a battery or USB at 5 V or less. It is not legal advice.

</div>

## The sequence

Most projects on a cheap connected gadget follow the same seven steps:

1. Research the product before you open it.
2. Open it and identify the chips.
3. Find a debug or serial connection.
4. Get a copy of the **firmware**, the software stored in the device.
5. Analyse the firmware.
6. Watch its radio or network traffic.
7. Change it, and write down what you found.

The order goes from cheap and reversible to risky. The [OWASP Firmware Security Testing Methodology](https://scriptingxss.gitbook.io/firmware-security-testing-methodology) gives a more formal version with nine stages.

## Look before you connect

Search for the exact model first. In the US, a device with a radio carries an FCC ID. The public filing often includes photos of the inside.

Then open the case. Photograph both sides of the board before you touch anything. Read the text on each large chip and search for its datasheet. Typical parts are:

- **The processor.** It is a microcontroller (MCU) or a **system-on-chip (SoC)**, which puts processor, memory and often a radio in one package.
- **A flash chip.** It often has 8 pins and holds the firmware. Some SoCs hold it inside instead.
- **A voltage regulator.** Its output tells you which supply voltage the chips use.
- **An antenna.** It is a small ceramic part or a copper shape.

One example is a [digital badge that costs about $10](https://hackaday.com/2026/11/19/digital-badge-gets-reverse-engineered/). Inside are a JieLi AC707N SoC, a round 360×360 display, a touch controller and 4 MB of flash.

Buy two or three units of any target: one to destroy, one to work on, one to keep unmodified. Buy them together, because sellers change the chips without notice.

## The serial console

A UART is a serial port with a transmit wire (TX), a receive wire (RX) and ground. [Buses and datasheets](/learn/buses-and-datasheets) explains how it works. Many products still have its pads. It often prints the boot log, and sometimes it gives a shell. Try it first, because listening needs only two wires and changes nothing in the device.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="A USB serial adapter connected to a target board. Ground goes to ground. Target TX goes to adapter RX. Adapter TX goes to target RX and is connected last. The supply pins are not connected." font-size="14" fill="currentColor">
<g stroke="currentColor" stroke-width="2" fill="var(--paper)">
<rect x="30" y="30" width="180" height="240"/>
<rect x="510" y="30" width="180" height="240"/>
</g>
<g stroke="currentColor" stroke-width="3" fill="none">
<path d="M210 110H510"/>
<path d="M210 210H510" stroke-dasharray="8 6"/>
</g>
<path d="M210 160H510" stroke="var(--mat)" stroke-width="4" fill="none"/>
<path d="M210 250H250M470 250H510" stroke="currentColor" stroke-width="2"/>
<g text-anchor="middle">
<text x="120" y="60">USB serial adapter</text>
<text x="600" y="60">Target board</text>
<text x="360" y="100">1. Ground to ground</text>
<text x="360" y="150">2. Listen: target sends</text>
<text x="360" y="200">3. Only if needed: you send</text>
<text x="360" y="255">Do not connect supplies</text>
</g>
<g text-anchor="end">
<text x="200" y="115">GND</text><text x="200" y="165">RX</text><text x="200" y="215">TX</text><text x="200" y="255">VCC</text>
</g>
<text x="520" y="115">GND</text><text x="520" y="165">TX</text><text x="520" y="215">RX</text><text x="520" y="255">VCC</text>
</svg>
<figcaption>Each TX goes to the other side's RX. The target runs from its own supply.</figcaption>
</figure>

Find the pads in this order:

1. **Find ground.** Turn the target off. Use the multimeter's continuity mode to find pads that connect to the metal shell of the USB connector or to battery negative.
2. **Measure voltages.** Turn the target on. Measure each pad against ground. A UART line rests high, so an idle TX pad reads close to the logic voltage, typically 3.3 V or 1.8 V. A supply pad can read the same, so step 3 is the real test.
3. **Listen.** Set the adapter to that same logic voltage. On some adapters the voltage switch changes only the supply pin, so measure the adapter's own TX pin against its ground first. Connect ground, then connect the target's TX to the adapter's RX. Restart the target.
4. **Send only if you need to.** Connect the adapter's TX last.

If you see garbage characters, the baud rate is probably wrong. 115200 is a common first try. If that fails, record the line with a logic analyser and measure the shortest pulse. That pulse is normally one bit, and baud rate = 1 / bit time. A pulse of 8.7 µs means about 115200 baud. A pulse of 0.5 µs means 2,000,000 baud, which is the rate that [one ring project](https://innerfirez.github.io/posts/automating-reverse-engineering-pwnring/) found for its boot log.

<div class="note danger">

**Check the voltage and the power source first**

A 5 V adapter can destroy a 3.3 V chip. A 3.3 V adapter can destroy a 1.8 V chip. Measure before you connect.

Never open or probe a device that is connected to mains power. Smart plugs and chargers contain mains voltage inside, and their low-voltage side may not be isolated from it. Do not bend, puncture or short a lithium cell. It can catch fire. Read [Your bench](/learn/bench-and-safety) first.

</div>

## Get the firmware

Try these three routes in order.

### Without wires

Look for an update file on the support site, or look inside the companion phone app. In the badge project, the researcher decompiled the Android app and found that the firmware could be downloaded without authentication. The [published project](https://github.com/ElectronicCats/jieli-ble-badge-research) installs custom firmware over Bluetooth without opening the case.

### From the flash chip

If the firmware is in a separate **SPI flash** chip, you can read it with a clip on its pins and a USB programmer. [flashrom](https://www.flashrom.org/) identifies, reads, writes and verifies more than 1000 flash chip types.

First check the chip's supply voltage in its datasheet, and set the programmer to that voltage. Check its signal pins too: some cheap programmers drive 5 V signals even when the supply pin is at 3.3 V. Turn the target off and disconnect its battery before you attach the clip. Then read the chip more than once and compare. Replace `<programmer>` with flashrom's name for your programmer:

```sh
flashrom -p <programmer> -r read1.bin
flashrom -p <programmer> -r read2.bin
shasum -a 256 read1.bin read2.bin
```

The two hashes must match. If they differ, at least one read is wrong. A loose clip, long wires or a fast clock can cause this, or the board itself can. A file with only 0xFF or 0x00 bytes usually means that the chip did not answer. An erased chip also reads as 0xFF.

The clip supplies power to the flash chip. That power can [partly start the rest of the board](https://www.flashrom.org/user_docs/in_system.html). The processor may then use the same wires while you read. Hold the processor in reset, or remove the flash chip.

Keep the matching file as an untouched backup before you write anything.

### Through the debug port

**SWD** and **JTAG** are debug interfaces inside processors. SWD is ARM's two-wire interface. JTAG uses four or more wires. With a debug probe and software such as OpenOCD, you can halt the processor, read memory and program it. [Firmware concepts and debugging](/learn/firmware-concepts-and-debugging) shows this on your own board.

On a commercial product it may fail. Many chips have **read-out protection**, a setting that blocks memory reads through the debug port. On many chips you can turn it off only by erasing the whole flash, which also destroys the firmware that you wanted.

## Analyse the image

Start with the simple tools. Run `strings`, and look for URLs, version numbers, log messages and hard-coded credentials.

**binwalk** searches the file for known formats and extracts them. Use [version 3](https://github.com/ReFirmLabs/binwalk/releases), a complete rewrite in Rust.

**Ghidra** is a free disassembler and decompiler from the NSA. It turns machine code into readable C-like code. [Version 12.2](https://github.com/NationalSecurityAgency/ghidra/releases/latest) is current and needs JDK 25. For raw MCU firmware you must tell it the processor type and the load address. With a wrong load address, the code decodes but pointers to strings and functions go to the wrong places.

If binwalk finds nothing, measure the **entropy**. This is how random the bytes look, from 0 to 8 bits per byte. Machine code and text are clearly below 8. Encrypted data is very close to 8 everywhere. Compressed data is also close to 8, so entropy alone does not prove encryption. A compressed section often has a header that binwalk knows. High entropy across the whole file, with no known header, suggests encryption or an unknown compression format.

Analyse files in a virtual machine. Firmware is untrusted input for your tools.

## Listen to the radio

Many gadgets use **Bluetooth Low Energy (BLE)**. A BLE device offers **services**, and each service contains **characteristics**: small values that you can read, write or subscribe to. This list is called the GATT table. You can read it with a phone app, without opening the device.

The table gives names and permissions, not meanings. To learn those, capture the traffic while the vendor's app runs. The [nRF Sniffer](https://docs.nordicsemi.com/r/bundle/nrfutil/page/nrfutil-ble-sniffer/guides/overview.html) uses a cheap nRF52840 dongle and shows packets in Wireshark. Adafruit has [a tutorial](https://learn.adafruit.com/ble-sniffer-with-nrf52840/overview). A phone can also log its own Bluetooth traffic. The method depends on the phone and was not verified for current models. If the link is encrypted, a sniffer without the key sees only encrypted data. A phone log records the data before encryption.

Change one thing at a time. For example, start a heart-rate reading and see which bytes change.

### A worked example

The Colmi R02 ring uses 16-byte packets for its basic commands. The [community protocol notes](https://colmi.puxtril.com/commands/) describe them: one command byte, 14 data bytes, and a checksum. The checksum is the sum of the first 15 bytes, limited to its lowest 8 bits.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="Two 16-byte packets. The request has command 03, fourteen zero bytes and checksum 03. The reply has command 03, battery level hexadecimal 40, charging flag 00, twelve zero bytes and checksum 43." font-size="14" fill="currentColor">
<text x="30" y="35">Request: phone to ring, write to 6E400002</text>
<g stroke="currentColor" stroke-width="2">
<rect x="30" y="50" width="110" height="50" fill="var(--yellow)"/>
<rect x="140" y="50" width="440" height="50" fill="var(--paper)"/>
<rect x="580" y="50" width="110" height="50" fill="var(--pink)"/>
<rect x="30" y="180" width="110" height="50" fill="var(--yellow)"/>
<rect x="140" y="180" width="110" height="50" fill="var(--paper)"/>
<rect x="250" y="180" width="110" height="50" fill="var(--paper)"/>
<rect x="360" y="180" width="220" height="50" fill="var(--paper)"/>
<rect x="580" y="180" width="110" height="50" fill="var(--pink)"/>
</g>
<g text-anchor="middle" font-size="16">
<text x="85" y="81" fill="#1a1b3a">03</text>
<text x="360" y="81">14 × 00</text>
<text x="635" y="81">03</text>
<text x="85" y="211" fill="#1a1b3a">03</text>
<text x="195" y="211">40</text>
<text x="305" y="211">00</text>
<text x="470" y="211">12 × 00</text>
<text x="635" y="211">43</text>
</g>
<g text-anchor="middle">
<text x="85" y="122">command</text>
<text x="360" y="122">data</text>
<text x="635" y="122">checksum</text>
<text x="85" y="252">command</text>
<text x="195" y="252">battery %</text>
<text x="305" y="252">charging</text>
<text x="470" y="252">unused</text>
<text x="635" y="252">checksum</text>
</g>
<text x="30" y="165">Reply: ring to phone, notification from 6E400003</text>
<text x="30" y="285">Check: 03 + 40 = 43 (hexadecimal)</text>
</svg>
<figcaption>The battery command of the Colmi R02. All bytes are hexadecimal. The example reply comes from the open Python client.</figcaption>
</figure>

The [open Python client](https://github.com/tahnok/colmi_r02_client) includes this example reply. The second byte is 0x40, which is 64 in decimal, so the battery is at 64%. The third byte is 0, so the ring is not charging. The checksum gives you a test: if your idea of the packet format predicts the last byte of every packet, it is probably right.

### Other radio signals

A **software-defined radio (SDR)** receives raw radio signals and processes them in software. An RTL-SDR dongle can only receive, so it cannot transmit by mistake.

Transmitting is regulated. In the US, [operating a jammer is illegal](https://www.fcc.gov/general/jammer-enforcement), even on private property. Start with receive only, and capture only your own devices.

<div class="note ring">

**Rings that you can study now**

A cheap ring gives you real sensor data with no soldering.

| | Colmi R02 | Aura |
|---|---|---|
| Status | On sale, about $20 | Design files only, not built |
| Processor | BlueX RF03 | Nordic nRF54L15 |
| Optical sensor | VCare VC30F | ADPD4101 with separate LEDs and photodiodes |
| Accelerometer | STK8321 | BMA530 |
| Battery | 17 mAh | 18 mAh (planned) |

The Colmi parts come from [ATC_RF03_Ring](https://github.com/atc1441/ATC_RF03_Ring), which also has a tool that installs custom firmware over Bluetooth. The Aura parts come from its [design notes](https://heypcb.ai/ring/designs/aura/ring). Both have the same functional blocks.

Do not assume that the ring you buy has these parts. Sellers change them, and current R02 units were not verified. A [2026 teardown of a Colmi R11C](https://innerfirez.github.io/posts/automating-reverse-engineering-pwnring/) found a Realtek chip. A wrong firmware image can leave the ring unusable.

If you own an Oura ring, [open_oura](https://github.com/Th0rgal/open_oura) reads it over Bluetooth without the Oura app. Its author tested it on Ring 3 and Ring 5.

</div>

## Fault injection, in short

**Fault injection** disturbs a chip for a very short time so that it skips or corrupts an instruction, for example a security check. One method drops the supply voltage. Another uses a pulse from a coil. **Side-channel analysis** is passive: it measures power use or emissions to infer a secret.

You do not need these methods here. They show that a locked chip is not an absolute barrier. A good public case is the [RP2350 Hacking Challenge](https://www.raspberrypi.com/news/security-through-transparency-rp2350-hacking-challenge-results-are-in/). Raspberry Pi offered a prize for extracting a secret from its own chip, and several researchers succeeded. Some tools for this work, such as PicoEMP, produce high voltage.

## Tools to buy, and when

The [kit page](/kit) covers the general bench tools and prices.

| Tool | Use | When |
|---|---|---|
| Multimeter | Ground, voltage, continuity | First |
| USB serial adapter with selectable voltage | UART console | First |
| Logic analyser | Unknown signals, baud rate | First |
| Bus Pirate or Tigard | UART, SPI, I2C from one tool | When you read flash chips |
| nRF52840 dongle | BLE capture | When you reach BLE |
| Flipper Zero | Access cards, remotes, infrared | Optional |

A Flipper Zero does not replace the first three tools. [Flipper One](https://www.bleepingcomputer.com/news/hardware/flipper-devices-launches-399-flipper-one-linux-based-multi-tool/) is a different product: a $399 Linux computer, not yet shipping.

## What agents can do here

Quentin Kaiser [gave a coding agent](https://quentinkaiser.be/security/2026/07/18/ia-assisted-vuln-research/) a cable modem, its serial console and Ghidra. Static analysis needed little steering once Kaiser defined the goal and the order of tasks. Exploit development needed much more. Kaiser rejected ideas that were plausible but wrong. The agent ran in a virtual machine that could reach only the test network and the public internet.

In the [PwnRing project](https://innerfirez.github.io/posts/automating-reverse-engineering-pwnring/), an agent ran power cycles, captured boot logs, and built and flashed firmware overnight. The human opened the rings, found the pads and soldered. Each step had to leave evidence, such as a hash of the firmware read back from the device. Copy that method, not the result. The finished ring types hidden keystrokes. Its use against another person's phone would be an attack.

Community projects such as [buspirate-mcp](https://github.com/mplogas/buspirate-mcp) let agents control bench tools. They were not tested for this chapter. Read the code before one controls a power pin, and check every voltage and pin yourself. See [Coding agents for hardware](/learn/agents-for-hardware).

## Good first targets

- **[Microcorruption](https://microcorruption.com/).** A browser game in which you debug a simulated lock. Start here.
- **GeekMagic SmallTV.** A small desktop screen. [Replacement firmware](https://github.com/giovi321/smalltv-mod) installs over Wi-Fi without opening the case. Check your hardware version first.
- **A Colmi ring or a $10 badge.** You can compare your results with published work.
- **[IoTGoat](https://github.com/OWASP/IoTGoat).** Firmware from OWASP that is insecure on purpose.

Skip smart plugs in your first year. They are mains devices.

## Legal limits

Owning a device does not make every action on it legal. The rules differ by country.

**United States.** [Section 1201 of the DMCA](https://www.copyright.gov/1201/) prohibits bypassing technical locks on copyrighted works, and firmware is one. Temporary exemptions are set every three years. The [2024 set](https://www.govinfo.gov/content/pkg/FR-2024-10-28/pdf/2024-24563.pdf) includes three useful groups:

- Installing lawfully obtained software on certain device classes, such as phones, smart TVs and routers. Not every gadget is covered.
- Diagnosis, maintenance and repair of consumer devices.
- Good-faith security research on a lawfully acquired device, in an environment designed to avoid harm. This is not a defence under other laws, such as the Computer Fraud and Abuse Act.

The exemptions cover the act of bypassing. They [do not permit you to distribute tools](https://www.copyright.gov/1201/background.pdf) made for it. The [next review](https://www.copyright.gov/1201/2027/) started in June 2026, for the period from October 2027.

**European Union.** The Software Directive allows some decompilation for interoperability. In the [Top System case](https://cms.law/en/gbr/legal-updates/Decompilation-defences-and-copyright-CJEU-Top-System-Decision), the EU court also allowed a lawful user to decompile to correct errors, within limits. Neither is a general permission for security research. Criminal law differs by country. Belgium has a [framework that protects people who report](https://ccb.belgium.be/regulation/cvdp) under set conditions. Germany has [not reformed](https://www.heise.de/en/news/Computer-scientists-demand-legal-protection-for-security-researchers-11424330.html) its "hacker paragraph", section 202c.

If you later sell connected products in the EU, you have duties too. Since 11 September 2026, manufacturers must [report actively exploited vulnerabilities](https://digital-strategy.ec.europa.eu/en/policies/cra-reporting).

These practical rules reduce your risk:

- Work only on hardware that you own.
- Do not test the vendor's servers. Owning the gadget gives you no permission there.
- Stay away from neighbours' networks, building access systems, vehicles on the road and medical devices.
- Keep test devices on an isolated network.
- Do not republish dumped firmware. The vendor still holds the copyright.

## If you find a vulnerability

**Coordinated disclosure** means that you tell the vendor privately, allow time for a fix, and then publish.

1. Look for the vendor's security contact or policy.
2. Send clear steps to reproduce, the affected versions and the impact.
3. State a publication date. 90 days is a common convention, not a law. Kaiser used 30 days.
4. If nobody answers, contact a coordinator: CERT/CC, or your national incident response team in the EU.
5. Publish what users need. Do not include a ready-made attack.

<div class="note try">

**From a simulated lock to a real device**

You need a browser, a phone and one BLE device that you own. A Colmi R02 is ideal.

1. Complete the first three levels of [Microcorruption](https://microcorruption.com/). For each one, write one sentence that explains why the lock opened. Expected result: you can set a breakpoint, step through code and read memory.
2. Close the vendor's app, because many BLE devices accept only one connection. Open a generic BLE scanner app, such as nRF Connect. Connect to your device. Expected result: a list of services and characteristics.
3. Find service `180A`, the standard Device Information service, if your device has it. Read `2A26`, the firmware version. Expected result: readable text.
4. On a Colmi R02, find the identifiers that start with `6E400002` and `6E400003`. Expected result: the first accepts writes and the second offers notifications, as in the diagram.
5. Subscribe to `6E400003`. Then write the battery request to `6E400002`: `03`, fourteen `00` bytes, `03`. Expected result: a 16-byte reply that starts with `03`. Calculate its checksum and decode the battery level.

With another device, match two characteristics to a published protocol or to the standard Bluetooth list. Do not write to a characteristic that you do not understand.

</div>

## Where to go deeper

- [Microcorruption](https://microcorruption.com/): the safest way to learn assembly, memory and debugging on a small processor.
- [OWASP Firmware Security Testing Methodology](https://scriptingxss.gitbook.io/firmware-security-testing-methodology): a full checklist for when you want more structure.
- [ATC_RF03_Ring](https://github.com/atc1441/ATC_RF03_Ring): chip findings, videos and custom firmware for a ring that you can buy.
- [CERT/CC guide to coordinated disclosure](https://certcc.github.io/CERT-Guide-to-CVD/): read it before you need it.
