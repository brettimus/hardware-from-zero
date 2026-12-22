Checked: 2026-12-22

# Hardware security and reverse engineering: research notes

Scope: study and modification of devices that you own, at overview level. Nothing here is legal advice. Items marked UNVERIFIED are from background knowledge or from a source that could not be opened. Many prices come from search result summaries, so check them before you buy.

## 1. What this field is

Hardware reverse engineering means working out how a product was built and what its software does, then sometimes changing it. A software developer already has half of the skills. The new half is physical: opening cases, reading circuit boards, and connecting wires to the correct points without damage.

The usual sequence on a cheap connected gadget:

1. Research the product before you open it.
2. Open it and identify the chips.
3. Find a debug or serial connection.
4. Get a copy of the firmware (the software stored in the device).
5. Analyze the firmware.
6. Watch its radio or network traffic.
7. Change it, and write up what you found.

The [OWASP Firmware Security Testing Methodology](https://scriptingxss.gitbook.io/firmware-security-testing-methodology) is a good written structure for this. It has nine stages, from information gathering and firmware extraction through filesystem analysis, emulation and binary exploitation.

## 2. Physical and EE concepts to learn first

This list is UNVERIFIED as a curriculum. It is a judgment about what the tools below require.

- **Voltage, current, resistance.** Enough to know that a 5 V signal can destroy a 3.3 V or 1.8 V chip.
- **Ground.** Two devices that exchange signals need a shared ground wire.
- **Multimeter use.** Continuity mode shows whether two points are connected. Voltage mode shows what a pin carries.
- **Digital signals.** A wire switches between high and low. A protocol defines the meaning of the timing.
- **PCB basics.** Copper traces, pads, vias (holes that connect layers), test points, silkscreen labels.
- **Chip packages.** A 2 mm pitch connector is easy to probe. A chip with contacts hidden underneath is not.
- **Datasheets.** The manufacturer's document for a chip: pinout, voltage limits, memory layout.
- **Soldering.** Attaching header pins and thin wires.
- **Electrical safety.** Do not probe a device while it is connected to mains power. Smart plugs and chargers contain mains voltage inside. Lithium cells can catch fire if shorted or punctured.

Recommended first targets are battery or USB powered devices at 5 V or less.

## 3. Teardown and chip identification

Photograph both sides of the board before you touch it. Read the text on each large chip and search for the datasheet. Typical parts are a microcontroller or system-on-chip (the processor), a flash memory chip (often 8 pins), a power regulator and a radio with an antenna.

In the US, devices with radios carry an FCC ID. The public filing often includes internal photos, so you can look inside before you buy (UNVERIFIED in this research pass, but a long-standing practice).

The November 2026 [digital badge project on Hackaday](https://hackaday.com/2026/11/19/digital-badge-gets-reverse-engineered/) is a readable example. A teardown of a roughly $10 badge found a JieLi system-on-chip, a round display, a touch controller and 4 MB of flash.

## 4. The connections: UART, SPI flash, SWD and JTAG

Introductions: [Rapid7 on embedded hardware hacking](https://blog.rapid7.com/2019/02/20/iot-security-introduction-to-embedded-hardware-hacking) (2019, the basics still apply), [Bugcrowd on UART](https://www.bugcrowd.com/blog/introduction-to-uart-hardware-hacking/), [DigiKey maker article](https://www.digikey.com/en/maker/blogs/2025/all-your-bytes-are-belong-to-us) (2025).

**UART** is a serial port with a transmit line, a receive line and ground. It often prints the boot log and sometimes gives a shell. Try it first. Connect your adapter's RX to the device's TX and the reverse. Measure the voltage first. The speed (baud rate) must match; 115200 is common (UNVERIFIED). See also [CyberArk on dumping firmware through UART](https://www.cyberark.com/resources/all-blog-posts/accessing-and-dumping-firmware-through-uart).

**SPI flash** is a separate memory chip that holds firmware. If the serial console is locked, you can read the chip directly with a clip or by removing it. [flashrom](https://www.flashrom.org/) identifies, reads, writes and verifies these chips and supports many programmers. Two practical rules: read the chip more than once and compare the files, and keep an untouched backup before any write. In-circuit reading can fail because the rest of the board also draws power from the clip (UNVERIFIED).

**SWD and JTAG** are debug interfaces built into processors. They let you halt the CPU, read memory and program it. SWD is ARM's two-wire alternative to the four-or-more-wire JTAG. You need a debug adapter and software such as OpenOCD. Many production chips enable read-out protection that blocks this (UNVERIFIED as to how many).

**Firmware without wires.** Often the easiest route is to download the vendor's update file or inspect the companion phone app. In the badge project above, the researcher decompiled the Android app, found that firmware could be downloaded without authentication, and then flashed [custom firmware](https://github.com/ElectronicCats/jieli-ble-badge-research) onto unused badges.

## 5. Firmware analysis

- **binwalk** scans a firmware file and extracts the parts inside it (bootloader, kernel, filesystem). Version 3 is a Rust rewrite; [3.1.0](https://docs.rs/crate/binwalk/latest) was the newest version found.
- **Ghidra** is the NSA's free disassembler and decompiler. [Wikipedia](https://en.wikipedia.org/wiki/Ghidra) and a [November 2026 newsletter](https://buttondown.com/devirt/archive/ghidra/) give 12.2 (October 2026) as current, requiring JDK 25. Confirm on the project's release page.
- **Encryption check.** If the whole file looks random and binwalk finds nothing, the image is probably encrypted or compressed in an unknown format.

For a developer, this stage is the most familiar: strings, symbols, config files, hard-coded credentials, update logic.

## 6. Radio: Bluetooth LE and SDR

**BLE sniffing.** The [nRF Sniffer](https://docs.nordicsemi.com/r/bundle/nrfutil/page/nrfutil-ble-sniffer/guides/overview.html) is a Wireshark capture plugin that runs on an inexpensive Nordic nRF52840 dongle. [Adafruit has a tutorial](https://learn.adafruit.com/ble-sniffer-with-nrf52840/overview). A second method is to log Bluetooth traffic on your own phone while the vendor app runs (UNVERIFIED for current phone versions). A [2026 Dash robot project](https://hackaday.com/2026/02/14/reverse-engineering-a-dash-robot-with-ghidra/) shows Ghidra used to recover a BLE protocol.

**SDR** (software-defined radio) means a radio whose signal processing is done in software. The cheap entry device is the receive-only RTL-SDR dongle. The popular [RTL-SDR Blog V4](https://rtl-sdr.com/tag/rtl-sdr-blog-v4) was about $35 to $45 and is reported to be ending production, replaced by a V4L model. Check availability.

**RF law.** Transmitting is regulated. In the US, operating, selling or importing a jammer is illegal, including on private property: [FCC jammer enforcement](https://www.fcc.gov/general/jammer-enforcement). Transmitting with an SDR outside unlicensed limits or without an amateur licence is also not allowed, and some kinds of reception of others' communications are restricted (UNVERIFIED in detail). Start with receive only, and only capture your own devices.

## 7. Fault injection (advanced, overview only)

A fault injection attack disturbs a chip for a very short time so that it skips or corrupts an operation, for example a security check. **Voltage glitching** drops the supply briefly. **Electromagnetic fault injection (EMFI)** uses a pulse from a coil near the chip. **Side-channel analysis** is related but passive: it measures power use or emissions to infer secrets. See [Synacktiv's voltage fault injection guide](https://synacktiv.com/publications/how-to-voltage-fault-injection).

Tools:
- [PicoEMP](https://hackaday.com/tag/picoemp/), a low-cost EMFI tool by Colin O'Flynn. It produces high voltage and needs care.
- [PicoGlitcher](https://www.hackster.io/news/matthias-kesenheimer-s-picoglitcher-turns-a-raspberry-pi-pico-into-a-python-powered-fault-injector-d1633e6a4b3a), a Pico-based voltage glitcher.
- ChipWhisperer (below).

The public case to read is the **RP2350 Hacking Challenge**. Raspberry Pi offered a prize for extracting a secret from its new microcontroller, and several researchers broke it in different ways. See [the results](https://www.raspberrypi.com/news/security-through-transparency-rp2350-hacking-challenge-results-are-in/), the [WOOT 2025 paper talk](https://www.usenix.org/conference/woot25/presentation/muench), a [39C3 talk on double glitches](https://media.ccc.de/v/39c3-of-boot-vectors-and-double-glitches-bypassing-rp2350-s-secure-boot) (December 2025), and the [second, side-channel challenge](https://www.raspberrypi.com/news/rp2350-hacking-challenge-2-less-randomisation-more-correlation/). Raspberry Pi later revised the chip to fix most of the breaks.

## 8. Tools and approximate prices

| Tool | What it does | Price seen | Buy first? |
|---|---|---|---|
| Multimeter | Voltage and continuity | not checked | Yes |
| USB-UART adapter | Serial console | not checked | Yes |
| [Bus Pirate 5](https://cnx-software.com/?p=135833) | Talks UART, SPI, I2C and more from a terminal | about $42.50; 5XL $63.50; 6 $82.50; [£38.10 in the UK](https://thepihut.com/products/bus-pirate-5-rev10-with-enclosure) | Good first multi-tool |
| [Tigard](https://crowdsupply.com/securinghw/tigard) | FT2232H board for UART, SPI, JTAG, SWD | $49 plus shipping | Good alternative |
| [Glasgow](https://www.crowdsupply.com/1bitsquared/glasgow) | FPGA-based, scriptable in Python, many protocols | about $179 | Later |
| [nRF52840 dongle](https://learn.adafruit.com/ble-sniffer-with-nrf52840/overview) | BLE sniffer | not checked | When you reach BLE |
| RTL-SDR | Radio receiver | about $35 to $45 | Optional |
| [ChipWhisperer-Nano](https://chipwhisperer.readthedocs.io/en/latest/Starter%20Kits/index.html) | Entry power analysis and glitching trainer | $60 | When studying faults |
| [ChipWhisperer-Husky](https://www.newae.com/products/nae-cwhusky) | Research-grade version | about $600 to $650 | No |
| Flipper Zero | Handheld for sub-GHz, NFC, RFID, infrared, GPIO | not checked | Optional |

**Flipper.** Flipper Zero is convenient for exploring access cards, remotes and infrared. It does not replace a meter, a serial adapter or a debug probe. The company announced [Flipper One](https://www.theregister.com/personal-tech/2026/05/21/flipper-one-wants-to-be-the-linux-multi-tool-in-your-pocket/5244165) in May 2026, a Debian-based Linux computer for networking work. It was [crowdfunded in late 2026 at $399](https://www.bleepingcomputer.com/news/hardware/flipper-devices-launches-399-flipper-one-linux-based-multi-tool/), with shipping reported for mid-2027. It is a different product from the Zero, not an upgrade you need.

A soldering iron, fine wire, test clips and a cheap logic analyzer complete a starter kit. A logic analyzer records digital signals so you can decode the protocol.

## 9. How AI agents are used (2026)

This is changing quickly.

**A detailed account.** Quentin Kaiser's [July 2026 post](https://quentinkaiser.be/security/2026/07/18/ia-assisted-vuln-research/) describes giving a coding agent (Codex) a Netgear cable modem, a serial console, network and Wi-Fi access, Ghidra tooling and written role prompts.
- Static analysis was largely autonomous once the work was broken into clear tasks. The agent rediscovered a known CVE and reported new bugs.
- The agent built a RAM-resident debugger stub in about four hours.
- Exploit development needed much human steering. The human supplied target knowledge, enforced experimental rigor and rejected plausible but wrong paths.
- The author ran the agent without sandbox prompts inside a VM, limited wireless work to his own network and checked every finding by hand. He used coordinated disclosure.

**Physical work stays human.** An author who [built "PwnRing" with an agent](https://innerfirez.github.io/posts/automating-reverse-engineering-pwnring/) (December 2026) had the agent run power cycles on a USB-controlled supply, capture boot logs, build and flash firmware over BLE and iterate overnight. The human opened the rings, identified pads with a multimeter and soldered. The author required saved evidence and verified readbacks for each step. The result is a covert keystroke device. It is a useful example of the workflow, but running such a thing against another person's phone would be an attack.

**Tooling that connects agents to hardware.** These are community projects found in search results and not tested. Read the code before you let one control power pins.
- [glasgow-mcp](https://glama.ai/mcp/servers/Erik-k/glasgow_mcp): Glasgow UART, SPI, I2C and power as agent tools.
- [buspirate-mcp](https://github.com/mplogas/buspirate-mcp) and [ltchiptool-mcp](https://github.com/mplogas/ltchiptool-mcp) (firmware dumps from Tuya-type BK7231 chips).
- [AgentLA](https://github.com/rambros3d/AgentLA): logic analyzer and bring-up tool with an MCP server.
- [LoopHIL](https://arxiv.org/pdf/2610.24231): research paper on agents with hardware in the loop through typed, safety-checked tools.
- [Faraday](https://faradaysec.com/ai-reverse-engineering-firmware-isa-recovery/): using AI to recover unknown instruction sets for Ghidra.

**Cautions.** An agent can state a wrong pinout or voltage with confidence. A wrong software guess costs time; a wrong wiring guess destroys a board. Verify voltages with a meter. Some hosted models refuse parts of security work, as the PwnRing author reported.

## 10. Repurposing cheap gadgets (good first projects)

- **GeekMagic SmallTV** (a tiny desktop screen). A [July 2026 project](https://hackaday.com/2026/07/10/a-super-cheap-desk-toy-becomes-a-hackable-desktop-notifier/) provides [replacement firmware](https://github.com/giovi321/smalltv-mod) that installs over Wi-Fi without opening the case. Hardware varies (ESP8266 or ESP32-C2).
- **Electronic shelf labels.** [OpenEPaperLink](https://github.com/OpenEPaperLink) replaces the vendor firmware on several e-paper price tags. You need an access point as well as tags. Ongoing work on other models: [VusionGroup label reverse engineering](https://github.com/tenofnine/imagotag-vusion-esl-reverse-engineering). Only use tags you bought, never ones taken from a shop.
- **Tuya smart plugs.** Many use Beken or Realtek chips and can run OpenBeken or ESPHome through LibreTiny. [Guide](https://www.privacysmarthome.com/guides/how-to-flash-openbeken-tuya-bk7231-smart-plugs-2026/). Chip support varies, especially BK7238 ([issue thread](https://github.com/libretiny-eu/libretiny/issues/342)). These are mains devices: never flash one while it is plugged into the wall.
- **Colmi smart rings** (about $20). Accessible to custom firmware over Bluetooth; see [Hackaday's smart ring coverage](https://hackaday.com/tag/smart-ring/) and [Aaron Christophel's work as reported by Hackster](https://hackster.io/news/fixing-a-smart-ring-with-dumb-software-8293fdcdf12a).
- **$10 digital badges.** See section 4. Another badge project: [znp-re](https://github.com/devniz/znp-re).

Product revisions change chips without notice. Buy two or three units: one to destroy, one to work on, one to keep stock.

## 11. Practice targets and CTFs

A CTF (capture the flag) is a legal puzzle competition.

- [Microcorruption](https://microcorruption.com/): browser-based embedded security CTF, no hardware needed. [NCC Group added levels](https://research.nccgroup.com/2022/10/31/check-out-our-new-microcorruption-challenges/) in 2022. Start here.
- [OWASP IoTGoat](https://github.com/imays11/IoTGoat) (a fork link; find the OWASP original): deliberately insecure OpenWrt-based firmware.
- [DVRF](https://github.com/praetorian-code/DVRF): vulnerable router firmware, archived in 2024.
- [MITRE eCTF](https://ectf.mitre.org/): annual embedded competition, mainly for students. The [2026 rules](https://rules.ectf.mitre.org/) are public.
- [Hardwear.io hardware CTF](https://hwctf.quarkslab.com): runs at its conferences. The 2026 events are over.
- [CTFtime](https://ctftime.org/event/3174) lists events.
- A spare router, or a development board that you program and then attack yourself.

## 12. Legal basics

### United States

[DMCA section 1201](https://www.copyright.gov/1201/) prohibits bypassing technical access controls on copyrighted works, including firmware. The Librarian of Congress grants temporary exemptions every three years. The current set is the [2024 final rule](https://www.govinfo.gov/content/pkg/FR-2024-10-28/pdf/2024-24563.pdf) (37 CFR 201.40). Relevant items:

- **(b)(9) to (b)(12):** installing lawfully obtained software on smartphones and portable computing devices, smart TVs, voice assistants, and routers and network devices. These are specific device classes. Not every gadget is covered.
- **(b)(15):** diagnosis, maintenance and repair of lawfully acquired consumer devices. Repair means restoring original specifications, which does not by itself cover adding new features.
- **(b)(18):** good-faith security research, with the authorization of the owner of the computer, in an environment designed to avoid harm, with results used mainly to improve security. The rule states that it is not a defence under other laws such as the Computer Fraud and Abuse Act.

The exemptions permit the act of bypassing. They [cannot exempt the ban on distributing circumvention tools](https://www.copyright.gov/1201/background.pdf). Think before publishing a tool that defeats a copy protection.

The [tenth triennial proceeding](https://www.copyright.gov/1201/2027/) started in June 2026. Renewed exemptions would run from October 2027 to October 2030.

Also relevant: contracts and terms of service, trade secrets, and copyright in vendor firmware. Do not republish dumped firmware.

### European Union

- The Software Directive (2009/24/EC) allows some decompilation for interoperability. In [Top System (C-13/20, October 2021)](https://cms.law/en/gbr/legal-updates/Decompilation-defences-and-copyright-CJEU-Top-System-Decision), the EU Court held that a lawful user may also decompile to correct errors, within limits. This is not a general permission for security research.
- Criminal law differs by country. **Belgium** has a [legal framework for coordinated disclosure](https://ccb.belgium.be/regulation/cvdp) with conditions that protect reporters. **Germany** has not reformed its "hacker paragraph" (section 202c); calls for a research safe harbour [continued in 2026](https://www.heise.de/en/news/Computer-scientists-demand-legal-protection-for-security-researchers-11424330.html).
- **Cyber Resilience Act.** Since 11 September 2026, manufacturers must [report actively exploited vulnerabilities and severe incidents](https://digital-strategy.ec.europa.eu/en/policies/cra-reporting). Most other duties apply from December 2027. This affects you if you later sell hardware in the EU.

### Practical rules

Work only on hardware you bought. Stay away from vendor cloud servers: owning the gadget gives you no permission to test the server it talks to. Do not test neighbours' networks, building access systems, vehicles on the road or medical devices. Keep research devices on an isolated network.

## 13. Responsible disclosure

Coordinated vulnerability disclosure (CVD) means gathering reports, coordinating with affected parties and then publishing fixes and details. Read the [CERT/CC guide](https://certcc.github.io/CERT-Guide-to-CVD/).

A simple procedure:
1. Look for the vendor's security contact or policy.
2. Send clear reproduction steps, affected versions and impact.
3. State a publication date. 90 days is a common convention (UNVERIFIED as a universal norm); Kaiser used 30 days.
4. If there is no response, contact a coordinator (CERT/CC, or your national CSIRT in the EU). ENISA runs the [EU Vulnerability Database](https://helpnetsecurity.com/2026/04/15/nuno-rodrigues-carvalho-enisa-cve-program-vulnerability-disclosure).
5. Publish without giving others a ready-made weapon.

Cheap white-label products often have no contact and no update path. Kaiser notes that fixes for end-of-life devices are slow or partial.

## 14. Suggested learning order

1. Multimeter, voltages, soldering practice on a kit.
2. Microcorruption, in the browser, in parallel.
3. Flash your own firmware onto an ESP32 board.
4. Replace firmware on a documented gadget (SmallTV or shelf label).
5. Find UART on an old router and read the boot log.
6. Dump an SPI flash chip and explore it with binwalk and Ghidra.
7. Capture BLE traffic from a cheap ring or badge and write your own client.
8. Reverse an undocumented device, with an agent doing analysis and you doing the wiring.
9. Fault injection with a ChipWhisperer-Nano, if still interested.

## Open questions

- Current list prices for Flipper Zero, multimeter, USB-UART adapter and nRF52840 dongle were not checked. Glasgow, Tigard and Bus Pirate prices need confirmation on the store pages (Crowd Supply blocked direct access).
- Is the RTL-SDR Blog V4 still sold in early 2027?
- Which good beginner books or courses are current? Not researched here.
- What is the OWASP IoTGoat canonical repository and is it maintained?
- US rules on radio reception and SDR transmission need a primary source.
- Which EU country does the learner live in or ship to, if any? This changes the legal section.
- How well do current agent-to-hardware MCP servers work in practice? None was tested.
- Which hardware CTFs run in 2027?
