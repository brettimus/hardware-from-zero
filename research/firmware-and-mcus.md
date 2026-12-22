Checked: 2026-12-22

# Firmware and microcontrollers for a software developer (2026)

Reading notes. Links show where a claim came from. "UNVERIFIED" means the claim was not confirmed on a primary page. Explanations of basic concepts with no link are standard background knowledge, simplified for a first read. Prices are list prices in USD on the check date or from the linked page, without shipping, tax or tariffs.

## 1. Short recommendation

- **First board:** an ESP32-S3 board. It has Wi-Fi, Bluetooth Low Energy (BLE), two cores, native USB and built-in debugging over that USB cable.
- **First framework:** ESP-IDF (Espressif's official C/C++ SDK), driven by your coding agent. If you want an LED blinking and a sensor printing in the first hour, spend that first weekend in MicroPython, then move.
- **Second board, later:** a Nordic nRF52840 or nRF54L15 board with Zephyr, when you want something that runs for weeks on a small battery (wearables, rings, tags).
- **Buy early:** a cheap logic analyzer and a multimeter. Buy a power profiler when you start caring about battery life.

The reasons are in section 10.

## 2. What a microcontroller is, and how it differs from your usual work

A microcontroller (MCU) is one chip with a CPU, a little RAM, flash storage and hardware blocks ("peripherals") that drive electrical pins. A **module** is the MCU plus flash, antenna and supporting parts on a small certified board. A **dev board** is a module or MCU plus USB, buttons and pin headers.

Differences from web and backend work:

| Web or backend | Firmware |
|---|---|
| Gigabytes of RAM | Hundreds of kilobytes. The ESP32-S31, a high-end new part, has [512 KB of on-chip SRAM](https://www.espressif.com/en/news/ESP32_S31_Mass_Production) |
| An OS isolates processes | Often no memory protection in use; one bad pointer can reset or corrupt the whole device |
| Deploy in seconds, roll back easily | A bad update can leave a device unusable unless you designed rollback |
| Logs and traces are cheap | Printing changes timing; you may need a debug probe or logic analyzer |
| Scale out | One fixed chip; you budget RAM, flash, pins and current |
| Bugs are in code | Bugs can be in code, wiring, power supply, soldering or a chip revision |

The last row is the largest change. Chips have published hardware bugs ("errata"). Two current examples:

- The RP2350 had a GPIO bug called E9 that affected pull resistors. [Raspberry Pi says it is fixed in the A4 stepping](https://www.raspberrypi.com/news/rp2350-a4-rp2354-and-a-new-hacking-challenge/) (July 2025). A stepping is a silicon revision. Old stock can still carry the older one.
- The ESP32-P4 moved to chip revision v3.x in 2026. Espressif [asked users to update firmware and hardware designs](https://www.espressif.com/en/news/ESP32_P4_v3.x_Upgrade), and [planned end of life for revision v1.3](https://documentation.espressif.com/en/PCN202600801_ESP32-P4_Chip_Revision_v3.2_Upgrade_Chip_Revision_v1.3_Demand_Collection_and_EOL_Plan_Description.html). The [v3.x user guide](https://documentation.espressif.com/esp32-p4-chip-revision-v3.x_user_guide_en.html) says firmware must be rebuilt with a recent ESP-IDF.

So tell your agent the exact chip, chip revision, board name and SDK version at the start of a project.

## 3. Choosing a chip

### Espressif ESP32 family

The default choice when you want Wi-Fi at low cost. The names are confusing because "ESP32" means both the original 2016-era chip and the whole family.

| Chip | What it is for | Notes |
|---|---|---|
| ESP32-S3 | General purpose, camera, audio, small displays, USB | Good first choice |
| ESP32-C3 | Small, cheap Wi-Fi + BLE | Single RISC-V core; XIAO board has [4 MB flash and 400 KB SRAM](https://www.seeedstudio.com/XIAO-Series-and-accessories.html) |
| ESP32-C6 | Adds Wi-Fi 6 and 802.15.4 (Thread, Zigbee) | Smart-home work |
| ESP32-C5, C61 | Newer C-series parts | [Stable support arrived in ESP-IDF v6.0](https://www.cnx-software.com/2026/03/24/esp-idf-v6-0-framework-adds-support-for-esp32-c5-and-esp32-c61-preview-for-esp32-h21-and-esp32-h4/) (March 2026) |
| ESP32-P4 | Fast application-class MCU for screens and video | No built-in radio (background knowledge; check the datasheet). Mind the chip revision |
| ESP32-S31 | New high-end part: dual RISC-V up to 320 MHz, Wi-Fi 6, Bluetooth 5.4, gigabit Ethernet MAC | [Mass production announced 27 July 2026](https://www.espressif.com/en/news/ESP32_S31_Mass_Production). Too new for a first project; one site [found no stock at major distributors in October 2026](https://nexteverything.io/guides/esp32-s31-vs-esp32-s3-price-availability/) (UNVERIFIED) |
| ESP32-H4, H21 | Low-power, no Wi-Fi focus | [Preview support only in ESP-IDF v6.0](https://developer.espressif.com/blog/2026/03/idf-v6-0-release/) |

### Raspberry Pi RP2350 (Pico 2, Pico 2 W)

Well-documented, cheap, and pleasant to learn on. The distinctive feature is PIO: small programmable state machines that generate or read pin signals with exact timing, independently of the CPU. List prices are [$5 for Pico 2 and $7 for Pico 2 W](https://pip-assets.raspberrypi.com/categories/1005-raspberry-pi-pico-2/documents/RP-008302-DS-2-pico-2-product-brief.pdf?disposition=inline), with production promised to at least January 2040. The W adds Wi-Fi and Bluetooth through a separate radio chip.

Choose it if you want to understand the hardware, or if you need unusual signal protocols.

### Nordic nRF52840 and nRF54 series

The common choice for battery-powered BLE products. There is no Wi-Fi. nRF52840 is older, with many tutorials and libraries. The nRF54L15 is the newer low-power line; the nRF54LM20 is a larger variant, and the [LM20B has a small neural processor](https://www.digikey.com/en/product-highlight/n/nordic-semi/nrf54lm20b-ultra-low-power-multiprotocol-wireless-soc). Official dev kits cost about [$39 (nRF54L15-DK)](https://www.digikey.com/en/products/detail/nordic-semiconductor-asa/NRF54L15-DK/25601516) and [$45 (nRF54LM20-DK)](https://www.digikey.com/en/product-highlight/n/nordic-semi/nrf54lm20b-ultra-low-power-multiprotocol-wireless-soc) (distributor prices vary).

Choose it for wearables and sensors. Expect a steeper toolchain: Nordic's SDK is built on Zephyr.

### STM32 (STMicroelectronics)

A very large family of Arm MCUs that is common in industrial and commercial products, motor control and flight controllers. Nucleo boards include an ST-Link debugger. It is worth learning to read, but it is not the easiest first step: you must choose among many parts, and most have no radio. No current STM32 prices or new parts were checked for these notes (UNVERIFIED). [probe-rs supports ST chips and ST-Link probes](https://probe.rs/). The Arduino VENTUNO Q uses an [STM32H5 as its real-time co-processor](https://blog.arduino.cc/2026/03/09/introducing-arduino-ventuno-q-your-new-ai-robotics-and-actuation-platform/) next to a Qualcomm processor.

### WCH CH32V003 and relatives

A RISC-V MCU that costs [about $0.25 per chip](https://siliconjunction.top/2026/01/30/getting-started-with-the-ch32v003/) (early 2026). It has 16 KB flash and 2 KB RAM (background knowledge; check the datasheet). This is the "put a brain in a product for almost nothing" part that appears often in Chinese-made electronics and open hardware. The open-source [ch32fun](https://github.com/cnlohr/ch32fun) toolkit supports the CH32V00x family, larger CH32V parts and CH5xx wireless parts. You need a programmer such as the WCH-LinkE for most of them. A newer sibling, CH32V006, has an [$11 evaluation board from Olimex](https://www.olimex.com/Products/RISC-V/WCH-CH32V006EVT/).

Do not start here. It is a good third project, when you want to feel real resource limits and design your own board.

## 4. Dev boards and prices

[Seeed Studio XIAO boards](https://www.seeedstudio.com/XIAO-Series-and-accessories.html) are thumb-sized, share one footprint, and come from a Shenzhen company. Prices seen 2026-12-22 (pre-soldered headers unless stated):

| Board | Price |
|---|---|
| XIAO ESP32-C3 | $5.90 |
| XIAO RP2350 | $5.90 |
| XIAO ESP32-C6 | $6.20 |
| XIAO ESP32-C5 | $7.11 |
| XIAO ESP32-S3 | $8.49 |
| XIAO ESP32-S3 Sense (camera, microphone) | $19.90 |
| XIAO nRF52840 | $10.90 |
| XIAO nRF54L15 | $10.90 |
| XIAO nRF54L15 Sense | $16.90 |
| XIAO Debug Mate (debugger accessory) | $22.90 |

Other options:

- **Espressif ESP32-S3-DevKitC-1:** the reference board. About [$13 to $17 at DigiKey](https://www.digikey.com/en/products/detail/espressif-systems/ESP32-S3-DEVKITC-1-N16/22320677) depending on memory size; check the live page. It exposes many more pins than a XIAO. This is the better first board. Names like N8R8 mean 8 MB flash and 8 MB PSRAM (extra external RAM).
- **Pico 2 W:** $7 (see above).
- **Starter kits** add a breadboard, wires, LEDs and sensors. Convenient, but check which MCU is included.

Buy two of whatever you choose. You will eventually damage one or want to test two devices talking.

A rough first order, about $50 to $90 before shipping: two ESP32-S3 boards, breadboard, jumper wires, resistor assortment, LEDs, buttons, an I2C temperature sensor, a small OLED display, a multimeter, a cheap logic analyzer, and USB cables that carry data (charge-only cables are a common cause of "the board does not appear").

## 5. Frameworks

### ESP-IDF
Espressif's own SDK: C/C++, CMake, the `idf.py` command line, FreeRTOS included. [v6.0 shipped in March 2026](https://developer.espressif.com/blog/2026/03/idf-v6-0-release/) with a new installation manager (EIM), PicolibC as the default C library, removal of old drivers, stricter warnings and [a built-in MCP server](https://www.hackster.io/news/espressif-s-esp-idf-6-0-brings-a-new-installation-manager-mcp-server-and-a-new-standard-c-library-b4258de71662). Later 6.x releases exist. Because v6 removed old APIs, agents and tutorials often produce v4 or v5 code that fails to build. Pin the version and give the agent the matching docs.

### Arduino
A simple C++ API (`setup()`, `loop()`, `digitalWrite`) with a very large set of libraries. On ESP32 it runs on top of ESP-IDF. Good for trying a sensor quickly. Library quality varies a lot.

Context: Qualcomm announced it would acquire Arduino in October 2025. New terms of service in November 2025 [drew strong criticism](https://www.theregister.com/2025/11/21/adafruit_makers_unhappy_with_arduino), and [Arduino replied that open items stay open](https://www.hackster.io/news/arduino-clarifies-terms-and-conditions-following-backlash-anything-that-was-open-stays-open-645e9ee9a51e), with the restrictions aimed at its cloud services.

### PlatformIO (situation as of late 2026)
PlatformIO is a multi-platform build and library tool, often used inside VS Code. For about two years its official ESP32 platform stayed on Arduino core 2.x, and many projects moved to a community fork called **pioarduino**. On 16 October 2026 PlatformIO [announced official Arduino core 3 support](https://community.platformio.org/t/platformio-adds-esp32-arduino-core-v3-support-sets-direction-for-ai-driven-development/54355) and said it is preparing for v4. One article says [v4 support followed on 30 November](https://arai.dev/embedded-systems/platformio-vs-esp-idf) (UNVERIFIED). Practical effect: old GitHub projects may point at either one. Read `platformio.ini` before assuming which. A beginner starting today does not need PlatformIO.

### MicroPython and CircuitPython
Python running on the MCU. You copy a file to the board and it runs; there is an interactive prompt. Very good for learning what a sensor does. The costs are speed, RAM, battery life and less control over timing.

- MicroPython: [v1.28.0 in April 2026](https://blog.adafruit.com/2026/04/07/micropython-v1-28-0-released/), and a [newsletter reports v1.29 in August](https://www.adafruitdaily.com/2026/08/31/python-on-microcontrollers-newsletter-micropython-v1-29-is-out-linux-on-esp32-s31-makecode-to-micropython-and-more/).
- CircuitPython: Adafruit's beginner-oriented variant; the board appears as a USB drive on many models. [10.3 released around September 2026](https://www.adafruitdaily.com/2026/09/07/python-on-microcontrollers-newsletter-circuitpython-10-3-0-out-pymcu-ros-for-micropython-and-more/).

### Zephyr
A Linux Foundation RTOS with drivers, networking and a hardware description system (devicetree) plus a configuration system (Kconfig). It supports many vendors. [4.4 shipped in April 2026](https://www.zephyrproject.org/zephyr-rtos-4-4-now-available-wireguard-wi-fi-direct-openrisc-and-more/) and the [docs list 4.5.0, dated 28 October 2026](https://docs.zephyrproject.org/latest/releases/index.html), with releases now twice a year. It is the professional path, especially on Nordic. The first week is mostly configuration, which is frustrating. Learn it second.

### Embassy and Rust
[Embassy](https://embassy.dev/blog/embassy-hals-released/) brings `async`/`await` to MCUs, with hardware libraries for nRF, STM32 and RP chips. For Espressif, [`esp-hal` reached 1.0 in October 2025](https://github.com/espressif/developer-portal/pull/589/files) with vendor backing. A [mid-2026 review](https://derekmolloy.ie/the-state-of-rust-for-embedded-development-in-mid-2026/) describes the state of the ecosystem. It is a good choice if you already like Rust. As a first path it adds two new subjects at once, and there are fewer examples for your agent to draw on.

### TinyGo
Go for MCUs. It moved quickly in 2026: Wi-Fi and then Bluetooth on ESP32-S3 and C3 ([0.41](https://tinygo.org/blog/2026/tinygo-0-41-the-big-release/), [0.42](https://tinygo.org/blog/2026/tinygo-0.42-recover-is-real/)), then [multicore and USB device support on S3 in 0.44](https://tinygo.org/blog/2026/tinygo-0.44-smaller-faster-better/) (29 October 2026). Reasonable for a Go developer doing hobby work; smaller driver set than C.

## 6. Concepts to learn

In the order you will meet them.

**GPIO.** A pin you can set high or low, or read. Learn: output, input, pull-up and pull-down resistors (they give an unconnected input a defined value), and voltage levels. Most modern MCUs use 3.3 V and many are damaged by 5 V on a pin. A pin can supply only a few milliamps to tens of milliamps, so motors need a transistor or driver.

**Registers and the memory map.** Peripherals are controlled by reading and writing fixed memory addresses. The memory map is the table of what lives at each address: flash, RAM, peripheral registers. SDKs hide this, but you need it to read a datasheet or a crash address. Look at one GPIO register once; then use the SDK.

**Buses.** I2C (two shared wires, many addressed devices, typical for sensors), SPI (faster, more wires, displays and flash), UART (two-wire serial, console and GPS), I2S (audio), USB.

**Timers and PWM.** A timer counts clock ticks in hardware. PWM switches a pin rapidly with a chosen on-fraction to dim LEDs or set motor speed.

**Interrupts.** Hardware calls your function when something happens. An interrupt service routine (ISR) must be short, must not block, and must not allocate or print. Set a flag or send to a queue, and do the work elsewhere. Data shared with an ISR needs care; this is concurrency without the usual safety tools.

**DMA.** A hardware block that copies data between a peripheral and memory without the CPU. Needed for audio, cameras and displays. The buffer must stay valid until the transfer finishes, and some chips restrict which RAM DMA can use.

**RTOS.** A small real-time operating system (FreeRTOS in ESP-IDF, Zephyr elsewhere). It gives tasks with priorities, queues, semaphores and mutexes. Each task has a fixed stack size you choose; too small causes crashes. Unlike a server thread pool, priority decides what runs, and a busy high-priority task can starve others.

**Watchdog.** A hardware timer that resets the chip unless the program regularly proves it is alive. If you see "watchdog triggered", a task or ISR ran too long without yielding. Do not just disable it.

**Bootloader and partitions.** At power-up, ROM code starts a bootloader, which picks an application image in flash. Flash is divided into partitions (bootloader, partition table, app slots, settings storage). Most ESP32 boards can be recovered by holding BOOT while resetting, which enters the ROM download mode (background knowledge).

**OTA (over-the-air update).** ESP-IDF uses [two app slots and a small record of which to boot](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/system/ota.html): write the inactive slot, verify, switch. With rollback enabled, a new image must mark itself valid or the previous one returns after reset. Updating the bootloader or partition table is not power-loss safe. Anti-rollback writes a version into one-time fuses (eFuses), which cannot be undone. **Do not let an agent burn eFuses or enable secure boot or flash encryption without your explicit review.**

**Sleep and power budget.** [Light sleep keeps RAM and resumes in place; deep sleep loses most state and restarts the program](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/system/sleep_modes.html), woken by a timer, pin, touch or the low-power coprocessor. Wi-Fi connections are not kept without specific power-save modes.

A power budget is average current over time. Invented example to show the method, not a real measurement: a device draws 100 mA for 2 seconds every 10 minutes and 0.02 mA otherwise. Average = (100 x 2 + 0.02 x 598) / 600 = about 0.35 mA. A 500 mAh battery would then last about 1400 hours, or about 8 weeks, before losses. A dev board usually draws much more in sleep than the bare chip because of its regulator, USB chip and LEDs.

**Battery safety.** Lithium cells can catch fire if shorted, punctured or charged wrongly. Use protected cells and a proper charger circuit, check connector polarity with a meter, and do not leave early prototypes charging unattended.

## 7. Debugging

Climb this list only as far as you need.

1. **Serial output.** `printf` or the ESP-IDF log macros over USB. Read the whole boot log and crash dump. `idf.py monitor` decodes crash addresses to source lines (background knowledge).
2. **Multimeter.** Is there power? Is the ground shared? Is the wire connected? Many "software bugs" end here.
3. **Logic analyzer.** Records digital signals on several pins over time and decodes I2C, SPI and UART. It shows what was actually sent. Clones at 24 MHz and 8 channels cost about [$9](https://www.jameco.com/z/LA-USB-Hiletgo-24MHz-8-Channel-USB-Logic-Analyzer_2319143.html?CID=MERCH) to [$27](https://sparkfun.com/products/18627) and work with [sigrok PulseView](https://learn.sparkfun.com/tutorials/using-the-usb-logic-analyzer-with-sigrok-pulseview/introduction). A genuine Saleae Logic 8 is [$499](https://www.github.com/saleae/gitbook-docs/blob/master/ordering-and-shipping/faq/saleae-part-numbers.md). Start cheap.
4. **SWD / JTAG.** A hardware debug link: breakpoints, memory inspection, flashing. SWD is Arm's two-wire form; JTAG is the older, more general one. The ESP32-S3 has [JTAG over its USB pins, with no external adapter](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-guides/jtag-debugging/index.html). For RP2350 and other Arm boards, the [Raspberry Pi Debug Probe](https://www.raspberrypi.com/products/debug-probe/) provides SWD plus a serial port (commonly about $12, UNVERIFIED).
5. **probe-rs.** An [open-source debugging toolkit](https://probe.rs/) for Arm and RISC-V: flashing, log streaming (RTT and defmt), VS Code debugging. It works with CMSIS-DAP, J-Link, ST-Link and FTDI probes. Most used in Rust projects. It does not cover the Xtensa core in the S3 as broadly as OpenOCD does in Espressif's flow (UNVERIFIED; check current probe-rs target list).
6. **Power profiler.** Measures current over time so you can see sleep current and radio bursts. The Nordic Power Profiler Kit II costs about [$90 to $100](https://www.adafruit.com/product/5048) and works on non-Nordic boards too.

## 8. BLE and Wi-Fi basics

**Wi-Fi.** The device joins a network and speaks TCP/IP, so your web knowledge applies: HTTP, WebSocket, MQTT (a light publish/subscribe protocol common in IoT), TLS. New problems: getting the network password onto a device with no keyboard ("provisioning"), reconnection logic, certificate storage, RAM cost of TLS, and high current draw.

**BLE.** A different, low-power protocol, not "slow Wi-Fi". Terms to learn:

- **Peripheral and central:** the sensor advertises; the phone scans and connects.
- **Advertising:** small periodic broadcasts, usable without a connection.
- **GATT:** the data model. A device has services; services have characteristics, which you read, write or subscribe to (notifications). Each has a UUID.
- **Connection interval:** how often the two sides talk. Longer saves power and adds delay.
- **Pairing and bonding:** setting up encryption and remembering the peer.

A phone app such as nRF Connect for Mobile lets you inspect your device's services (background knowledge). Web Bluetooth works in Chromium browsers but not in Safari on iOS (background knowledge; check before relying on it).

**Also:** Thread and Zigbee (mesh radios used by smart-home devices and Matter, on C6/C5/nRF), ESP-NOW (Espressif's simple direct radio link between ESP boards), LoRa (long range, very low data rate, needs a separate radio). Use a pre-certified module for anything you might sell; radio certification of your own antenna design is a separate, costly step.

## 9. Coding agents and firmware

You already use agents. Three things change with hardware.

**The agent can drive the toolchain.** ESP-IDF v6.0+ includes a local MCP server. Espressif's [April 2026 post](https://developer.espressif.com/blog/2026/04/esp-idf-tools-mcp-server/) lists tools to set the target, build, flash and clean, and gives this Claude Code setup (needs EIM 0.8.1+ with the `mcp` feature):

```
claude mcp add --transport stdio esp-idf-eim -- eim run "idf.py mcp-server"
```

The listed tools do **not** include a serial monitor. Give the agent a way to capture serial output (for example, a script that resets the board, records for N seconds and exits), or it cannot see whether the code worked.

For other chips there are community debugger servers, for example [embedded-debugger-mcp](https://docs.rs/embedded-debugger-mcp/latest/embedded_debugger_mcp/) built on probe-rs. It was not audited here. Treat third-party tools that can write to hardware with care.

**Compiling is not evidence.** The [EmbedGym paper](https://arxiv.org/abs/2611.21845) (November 2026, preprint) tested agents on emulated MCUs: 99.7% of firmware compiled, but 19.9% of compiled firmware failed at runtime, and interactive testing raised pass rates by about 5 to 15 percentage points depending on model. A [second study](https://arxiv.org/abs/2610.11447) (October 2026) judged agents by simulated ESP32 device behavior across different feedback setups. Both used simulation, so real wiring adds further failure modes.

**The agent cannot see your desk.** It does not know that a wire is in the wrong row. A practical routine:

- Keep a `HARDWARE.md` with board, chip revision, SDK version, and a pin table. Tell the agent to read it.
- Give it datasheets and the schematic for your board. Ask it to cite the section for register values and pin limits.
- Ask it to list pin assignments and voltages before you connect anything. Check them yourself. Some ESP32 pins are reserved for flash, PSRAM, USB or boot mode.
- Add self-test logging with clear pass/fail lines.
- Have it analyze logic analyzer captures exported as CSV.
- Keep host-side unit tests for pure logic (parsing, state machines).
- Require confirmation before erase-flash, eFuse, bootloader or power-related changes.

Also write some code yourself early. Otherwise you will not have the model needed to judge the agent's explanation of a fault.

## 10. Starter path and why

**Why ESP32-S3 + ESP-IDF first**

- One cheap board gives Wi-Fi, BLE, USB, camera and audio capability, and debugging with no extra probe.
- Vendor-supported SDK with a command line and an official MCP server, which suits agent work.
- Very common in Chinese-made and open-source consumer gadgets, so there are many designs to read (general observation, not measured).
- What you learn (RTOS tasks, partitions, OTA, sleep) carries over.

**Its weaknesses:** higher sleep and radio current than Nordic parts in typical wearables; ESP-IDF is larger and more complex than Arduino; chip-specific features do not transfer.

**Alternatives**

- **RP2350 + Pico SDK or MicroPython:** best for understanding hardware and timing. Weaker if your projects are radio-centred.
- **XIAO nRF52840 + Arduino, later Zephyr:** best if the goal is a ring or wearable from the start. Harder tooling.
- **Arduino on anything:** fastest first result, weakest habits for product work.

**Suggested first ten weeks**

| Weeks | Goal | New ideas |
|---|---|---|
| 1 | Blink, button, serial log (MicroPython is fine) | GPIO, pull resistors, flashing |
| 2 | Same in ESP-IDF, built and flashed by your agent | Toolchain, boot log, FreeRTOS tasks |
| 3 | I2C sensor and OLED; capture the bus with the logic analyzer | Buses, datasheets |
| 4 | Button interrupt, PWM, timer | ISRs, queues, watchdog |
| 5 | Wi-Fi: post readings to a server you write | Provisioning, TLS, reconnect |
| 6 | BLE: expose the sensor as a GATT service | Advertising, notifications |
| 7 | OTA with rollback; deliberately ship a broken build | Partitions, recovery |
| 8 | Battery and deep sleep; measure current | Power budget |
| 9-10 | One real small device you will use; then draw its schematic | Path to a custom PCB |

After that: Zephyr on an nRF54L15, then a board of your own with an ESP32 module or a CH32V part.

## Open questions

- What is the first device you want to build? A wearable argues for starting with Nordic; a camera, display or home gadget argues for ESP32-S3.
- What laptop will you use, and do USB serial and JTAG work on it without extra drivers? Not checked.
- Current STM32 and Nucleo prices and 2026 STM32 releases: not researched.
- Real-hardware results for coding agents: the two studies found used simulation.
- ESP32 module and flash price trends during the 2026 memory shortage: not researched.
- Exact current patch versions of ESP-IDF, the Arduino ESP32 core, MicroPython and CircuitPython: check the release pages on the day you install.
- Whether ESP32-S31 boards can be bought easily by early 2027.
- Radio certification (FCC, CE) rules if you later sell a device: separate topic.
