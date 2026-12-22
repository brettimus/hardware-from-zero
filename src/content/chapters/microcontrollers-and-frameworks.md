Your first firmware choice is two choices: a chip and a framework. The chip fixes your memory, your radio and your power use. You cannot upgrade it later without a new board. The framework fixes which language, which examples and which tools you can use.

A wrong choice is expensive in different ways. The wrong framework costs you days of build errors. The wrong chip can cost you a board revision.

You do not need to compare every option. This site starts with the ESP32-S3, a chip from the Chinese company Espressif, and with Espressif's own framework, ESP-IDF. This chapter explains that choice, its weaknesses, and when to choose something else. Read it early, in week 1 or 2 of the [plan](/plan), before you study board design.

## Chip, module and board

People use "ESP32" for three different objects. You buy, program and design with them in different ways.

A **microcontroller (MCU)** is one chip that holds a processor, a small amount of RAM and hardware blocks called **peripherals**. Peripherals drive and read the pins. They include timers, serial ports and analog inputs. Many MCUs also hold their program storage, called **flash**. Flash keeps its content without power. On many ESP32 parts, the flash is a separate chip beside the MCU.

A **module** is a small circuit board that holds the MCU and the parts it needs. These are often flash, a clock crystal and an antenna. You solder the module onto your own board as one part.

A **development board** adds the things that make a module easy to use on a desk: a USB connector, a voltage regulator, buttons and pin headers.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="Nested boxes. A development board contains a module, a USB connector, a regulator, buttons and pin headers. The module contains a microcontroller chip, flash, a crystal and an antenna. The chip contains a processor, RAM, peripherals and a radio.">
<g stroke="currentColor" stroke-width="2">
<rect x="10" y="10" width="700" height="280" rx="8" fill="var(--paper)"/>
<rect x="30" y="50" width="450" height="225" rx="8" fill="var(--pink)"/>
<rect x="50" y="92" width="235" height="165" rx="6" fill="var(--paper)" stroke="var(--mat)" stroke-width="4"/>
</g>
<g stroke="currentColor" stroke-width="1.5" fill="var(--paper)">
<rect x="310" y="92" width="150" height="45" rx="4"/>
<rect x="310" y="152" width="150" height="45" rx="4"/>
<rect x="310" y="212" width="150" height="45" rx="4"/>
<rect x="505" y="50" width="180" height="45" rx="4"/>
<rect x="505" y="110" width="180" height="45" rx="4"/>
<rect x="505" y="170" width="180" height="45" rx="4"/>
<rect x="505" y="230" width="180" height="45" rx="4"/>
</g>
<g font-size="15" fill="currentColor">
<text x="30" y="36" font-weight="bold">Development board</text>
<text x="50" y="77" font-weight="bold">Module</text>
<text x="68" y="120" font-weight="bold">MCU: one chip</text>
<text x="68" y="153">processor</text>
<text x="68" y="180">RAM</text>
<text x="68" y="207">peripherals and pins</text>
<text x="68" y="234">radio (on many parts)</text>
</g>
<g font-size="15" fill="currentColor" text-anchor="middle">
<text x="385" y="120">flash</text>
<text x="385" y="180">clock crystal</text>
<text x="385" y="240">antenna</text>
<text x="595" y="78">USB connector</text>
<text x="595" y="138">voltage regulator</text>
<text x="595" y="198">buttons</text>
<text x="595" y="258">pin headers</text>
</g>
</svg>
<figcaption>A typical ESP32-S3 development board. You start with the outer box. Your first custom board will probably use the middle box.</figcaption>
</figure>

A module is similar to a managed service. Somebody else did the difficult radio design, and many modules also have radio certification. That can reduce the radio tests that your product needs, but it does not remove all product tests. The comparison fails in one place: a service provider can upgrade its machines. You cannot upgrade the silicon on a board that you have built.

### How small is small?

The ESP32-S3 has 512 KB of RAM on the chip. That is large for an MCU. The CH32V003, a chip that costs [about USD 0.25](https://siliconjunction.top/2026/01/30/getting-started-with-the-ch32v003/), has 2 KB of RAM and 16 KB of flash.

Compare both with a real task. A small colour display has 240 × 240 pixels, and each pixel uses 2 bytes. One full image needs 240 × 240 × 2 = 115,200 bytes, or about 115 KB. The ESP32-S3 can hold that image, but it uses more than a fifth of the RAM. The CH32V003 cannot. One line of the image is 480 bytes, so only four lines would fill almost all its RAM.

This is why chip choice comes before code. No optimisation makes a full image fit in 2 KB. You must change the design, for example by drawing one line at a time.

## Choose a chip by goal

Ask three questions in this order:

1. Which radio do you need: Wi-Fi, Bluetooth Low Energy (BLE), or none?
2. Does the device run from USB or from a small battery?
3. Does the design need something special, such as a camera, a display or exact signal timing?

| Your goal | Start with | Main reason | Main cost |
|---|---|---|---|
| A desk or home gadget with Wi-Fi | ESP32-S3 | Wi-Fi, BLE and USB on one chip | High current when the radio is on |
| A ring, tag or sensor on a tiny battery | Nordic nRF54L15 or nRF52840 | Low-power BLE | No Wi-Fi, harder tools |
| Learning timing and unusual signals | RP2350 | Programmable pin hardware | No radio in the chip itself |
| Reading or changing industrial products | STM32 | Very common there | Hundreds of parts, most without a radio |
| Simple logic at the lowest price | CH32V003 | About USD 0.25 for each chip | Very little memory |

### The ESP32 family

"ESP32" is not one chip. It is the name of one early chip and also the name of the whole family. The members have different processors, pins and radios. Code or pin numbers for one member can be wrong for another.

- **ESP32-S3:** general purpose, with two processor cores. It suits cameras, audio and small displays.
- **ESP32-C3:** small and cheap, with one core. The Seeed XIAO version has [4 MB of flash and 400 KB of RAM](https://www.seeedstudio.com/XIAO-Series-and-accessories.html).
- **ESP32-C6:** adds Wi-Fi 6 and the radio for Thread and Zigbee, which are smart-home networks.
- **ESP32-C5 and C61:** newer parts. [Stable support arrived in ESP-IDF v6.0](https://www.cnx-software.com/2026/03/24/esp-idf-v6-0-framework-adds-support-for-esp32-c5-and-esp32-c61-preview-for-esp32-h21-and-esp32-h4/).
- **ESP32-P4:** a fast chip for screens and video. It has no radio.
- **ESP32-S31:** a new high-end part. [Mass production was announced in July 2026](https://www.espressif.com/en/news/ESP32_S31_Mass_Production). There are few examples yet, so do not use it for a first project.
- **ESP32-H4 and H21:** support in ESP-IDF v6.0 was [preview only](https://developer.espressif.com/blog/2026/03/idf-v6-0-release/).

### The other families

**RP2350** is the chip on the Raspberry Pi Pico 2. Its special feature is programmable input/output (PIO). PIO blocks are tiny processors that only move pin signals. They keep exact time while the main processor does other work. The [list prices](https://pip-assets.raspberrypi.com/categories/1005-raspberry-pi-pico-2/documents/RP-008302-DS-2-pico-2-product-brief.pdf?disposition=inline) are USD 5 for the Pico 2 and USD 7 for the Pico 2 W. The W adds a separate radio chip.

**Nordic nRF** chips are a common choice for battery-powered BLE products. The nRF52840 is older and has many tutorials. The nRF54L15 is a newer low-power part, and its official kit costs [about USD 39](https://www.digikey.com/en/products/detail/nordic-semiconductor-asa/NRF54L15-DK/25601516).

**STM32** is a very large family from STMicroelectronics. You will see it in industrial products and motor controllers. This site did not check its current parts and prices, so treat this entry as a pointer only.

**CH32V** chips come from the Chinese company WCH. They are a good third project, when you want to feel hard memory limits on a board of your own.

## Why this site starts with the ESP32-S3

- One cheap board gives you Wi-Fi, BLE and USB.
- You can [debug it through its USB pins](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-guides/jtag-debugging/index.html), without an external adapter.
- The maker supports a command-line SDK, which a coding agent can run.
- The concepts transfer. You will meet tasks, flash layout, updates and sleep modes on other chips.

The choice also has weaknesses. ESP-IDF is larger and more complex than Arduino. Some skills apply only to Espressif chips. The most important weakness is radio current.

At the same radio output level, 0 dBm, the [ESP32-S3 datasheet](https://documentation.espressif.com/esp32-s3_datasheet_en.pdf) gives 176 mA for a BLE transmission. Nordic gives [4.8 mA for the nRF54L15](https://www.nordicsemi.com/Products/nRF54L15). That is about 37 times less. The makers do not measure under identical conditions, but the difference is too large to ignore.

For a USB-powered desk light, this difference does not matter. For a ring, it does.

<div class="note ring">

**Why no ring here uses an ESP32**

The Aura design has an 18 mAh cell. In theory, an ESP32-S3 that transmitted continuously at 176 mA would empty it in 18 / 176 = 0.10 hours, or about 6 minutes. In practice, a cell this small may not be able to supply that current at all. A real device transmits only in short bursts, but each burst still takes charge from the same small cell.

The ring designs all use low-power Bluetooth chips. Aura uses the nRF54L15. [Onion Ring](https://github.com/oniondas/Onion-Ring) uses the nRF54LM20B, a larger relative with a [small neural processor](https://www.digikey.com/en/product-highlight/n/nordic-semi/nrf54lm20b-ultra-low-power-multiprotocol-wireless-soc). HeyPCB's [comparison table](https://heypcb.ai/ring/designs/aura/ring) lists an Infineon PSoC 63 in the Oura Ring 4 and an Ambiq Apollo3 Blue in the Ring 5. That table is HeyPCB's reading of teardowns and filings, not a statement from Oura.

If a ring is your goal, learn the basics on the ESP32-S3. Then buy a Nordic board as your second board. The [ring case study](/learn/ring-case-study) describes the complete design.

</div>

## Choose a development board

For your first board, get an Espressif **ESP32-S3-DevKitC-1**. It costs [about USD 13 to 17](https://www.digikey.com/en/products/detail/espressif-systems/ESP32-S3-DEVKITC-1-N16/22320677), depending on memory. It brings out many pins, so you can add parts without conflicts.

Buy two. When a circuit fails, you can swap the board and learn in one minute whether the board is the cause.

Suffixes such as **N8R8** describe memory. N8 means 8 MB of flash. R8 means 8 MB of **PSRAM**, which is extra RAM on a separate piece of silicon. It is slower than the MCU's own RAM. No R in the name means no PSRAM. The extra memory can also use pins: on boards with the fast octal type, [GPIO35, 36 and 37 are not available](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html) to you.

When size matters, look at Seeed's XIAO boards. They are about as large as a thumb and share one outline. These are [prices seen on 2026-12-22](https://www.seeedstudio.com/XIAO-Series-and-accessories.html), before shipping and tax:

| XIAO board | Price (USD) |
|---|---|
| ESP32-C3 | 5.90 |
| RP2350 | 5.90 |
| ESP32-C6 | 6.20 |
| ESP32-S3 | 8.49 |
| nRF52840 | 10.90 |
| nRF54L15 | 10.90 |

Use a USB cable that carries data. Some cables only charge. With such a cable, the board gets power and its light comes on, but your computer does not see it. The [kit page](/kit) has the complete list.

## What a framework gives you

A framework is the set of libraries and tools between your code and the chip. The choice is similar to the choice of a runtime. MicroPython is an interpreter. ESP-IDF is the native SDK. The usual exchange applies: an interpreter gives you faster experiments, and native code gives you more speed, more free memory and more control.

On an ESP32, these options are layers more than rivals. Arduino and MicroPython both use ESP-IDF underneath. If you learn ESP-IDF, you can understand errors that come from below the other two.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="Three columns of software on an ESP32-S3. A Python script runs on MicroPython. An Arduino sketch runs on the Arduino core. A C application uses ESP-IDF directly. MicroPython and the Arduino core also sit on ESP-IDF, which sits on the chip.">
<g stroke="currentColor" stroke-width="1.5">
<rect x="20" y="15" width="210" height="55" rx="5" fill="var(--paper)"/>
<rect x="255" y="15" width="210" height="55" rx="5" fill="var(--paper)"/>
<rect x="490" y="15" width="210" height="125" rx="5" fill="var(--paper)"/>
<rect x="20" y="85" width="210" height="55" rx="5" fill="var(--pink)"/>
<rect x="255" y="85" width="210" height="55" rx="5" fill="var(--pink)"/>
<rect x="20" y="155" width="680" height="60" rx="5" fill="var(--yellow)"/>
<rect x="20" y="230" width="680" height="55" rx="5" fill="var(--paper)" stroke="var(--mat)" stroke-width="4"/>
</g>
<g font-size="15" fill="currentColor" text-anchor="middle">
<text x="125" y="48">your Python script</text>
<text x="360" y="48">your Arduino sketch</text>
<text x="595" y="74">your C or C++</text>
<text x="595" y="94">application</text>
<text x="125" y="118">MicroPython</text>
<text x="360" y="118">Arduino core</text>
<text x="360" y="263">ESP32-S3 chip</text>
</g>
<text x="360" y="191" font-size="15" text-anchor="middle" fill="#1a1b3a">ESP-IDF: drivers, Wi-Fi and BLE, FreeRTOS, bootloader</text>
</svg>
<figcaption>Three ways to program the same chip. FreeRTOS is the small operating system that switches between tasks.</figcaption>
</figure>

### The options, one line each

- **ESP-IDF:** Espressif's C and C++ SDK, with a command-line tool named `idf.py`.
- **Arduino:** a simple C++ interface with a very large set of libraries, whose quality varies.
- **PlatformIO:** a build and library tool that works with many chips and frameworks.
- **MicroPython:** a Python interpreter on the chip, with an interactive prompt.
- **Zephyr:** a professional real-time operating system for chips from many makers. Nordic's SDK uses it.
- **Embassy:** a Rust framework that brings `async` and `await` to MCUs.
- **TinyGo:** a Go compiler for small devices, with fewer drivers than the C options.

### Which one, and when

**In the first hour, MicroPython is a good choice.** You type a line, and a pin changes. The [ESP32-S3 download page](https://micropython.org/download/ESP32_GENERIC_S3/) lists version 1.29.0 from August 2026. CircuitPython is a related project from Adafruit, also made for beginners.

**Then move to ESP-IDF.** You will need its control over tasks, memory, sleep and updates. Your agent also gets a clear command-line loop.

**Use Arduino to test a sensor quickly.** Check the library before you put it in a product. Qualcomm announced in October 2025 that it would acquire Arduino, and [new terms then drew criticism](https://www.theregister.com/2025/11/21/adafruit_makers_unhappy_with_arduino). Arduino replied that [what was open stays open](https://www.hackster.io/news/arduino-clarifies-terms-and-conditions-following-backlash-anything-that-was-open-stays-open-645e9ee9a51e).

**You can skip PlatformIO at the start.** You will still see it in other people's projects. Its official ESP32 support stayed on an old Arduino version for about two years, so many projects moved to a community fork named pioarduino. In October 2026, PlatformIO [announced official support for Arduino core 3](https://community.platformio.org/t/platformio-adds-esp32-arduino-core-v3-support-sets-direction-for-ai-driven-development/54355). Before you build an old project, read `platformio.ini` to see which platform it uses.

**Learn Zephyr second.** Much of the first week is configuration, not firmware. It becomes worth the time when you move to Nordic chips.

**Choose Embassy if you already know Rust.** Espressif's own Rust library, `esp-hal`, [reached 1.0 in October 2025](https://github.com/espressif/developer-portal/pull/589/files). If Rust is new to you, you learn two difficult subjects at the same time.

**Choose TinyGo for hobby work if you like Go.** Version 0.44 [added multicore support on the ESP32-S3](https://tinygo.org/blog/2026/tinygo-0.44-smaller-faster-better/).

## Pin the versions, including the hardware

You already pin your software dependencies. Here, the physical board is a dependency too.

### The SDK version

[ESP-IDF v6.0 arrived in March 2026](https://developer.espressif.com/blog/2026/03/idf-v6-0-release/). It added a new installer (EIM) and a built-in server that lets agents build and flash. It also removed old drivers and made default compiler warnings into errors.

Most tutorials describe versions 4 and 5. Agents learned from them. An agent may therefore write `#include "driver/adc.h"` to read an analog pin. That header was [removed in v6.0](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/migration-guides/release-6.x/6.0/peripherals.html), so the build fails. The replacement is in `esp_adc/adc_oneshot.h`.

The bad fix is to keep asking the agent to try again. The good fix is to give it the installed version, plus the link to the matching documentation. On 2026-12-22, the [stable documentation](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/get-started/index.html) was for v6.1.1.

### The board version

The ESP32-S3-DevKitC-1 exists in two versions. The first has its colour LED on GPIO48. Version 1.1 has it [on GPIO38](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html). The product name is the same, and both are on sale. Correct code for one board leaves the LED dark on the other.

### The chip revision

Chips have bugs too. The maker publishes them in a list called **errata**, and fixes some of them in a new silicon revision, or **stepping**.

- The RP2350 had a fault named E9, which affected its pull resistors. Raspberry Pi says that it is [fixed in the A4 stepping](https://www.raspberrypi.com/news/rp2350-a4-rp2354-and-a-new-hacking-challenge/). Old stock can still have the fault.
- For revision v3.x of the ESP32-P4, firmware [must be rebuilt with a recent ESP-IDF](https://documentation.espressif.com/esp32-p4-chip-revision-v3.x_user_guide_en.html).

So "it runs on my board" is evidence for one chip revision, one board version and one SDK version. Write all three down.

<div class="note">

**Common mistake: "It is for an ESP32, so it will work"**

An example for the original ESP32 may use pins that do not exist on your ESP32-S3. It may also need Bluetooth Classic, which the S3 does not have. Check that an example names your exact chip before you give it to your agent.

</div>

## Read your board's identity

<div class="note try">

**Try it: hello world and the complete boot log**

You need the ESP32-S3-DevKitC-1 and a data-capable USB cable. Connect nothing else to the board. This task replaces any program that is on it.

1. Install ESP-IDF with the [official guide](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/get-started/index.html). Open the terminal that the installer sets up. Run `idf.py --version` and write down the result.
2. Copy the `examples/get-started/hello_world` folder from ESP-IDF into your project. Open a terminal in the copy.
3. Connect the USB port marked UART. If the board is not detected, try a different cable first.
4. Build, flash and watch the output. If automatic detection fails, add `-p PORT` after `idf.py`, with your own port name.

   ```bash
   idf.py set-target esp32s3
   idf.py flash monitor
   ```

5. Read the log from the first line. Find the reset reason (`rst:`), the ESP-IDF version, the chip or silicon revision, and the flash size. Press Ctrl+] to exit.
6. Read the true flash size from the flash chip:

   ```bash
   esptool flash-id
   ```

7. Record the results in `HARDWARE.md`:

   ```markdown
   - Board: ESP32-S3-DevKitC-1, version: ..., memory code: N..R..
   - Chip: ESP32-S3, revision: ...
   - Flash: ... MB (from esptool flash-id)
   - SDK: ESP-IDF v...
   - SDK docs: link to the pages for this version
   ```

**Expected result:** the log shows `Hello world!`, the chip name, 2 cores and a countdown. Then the chip restarts and the log repeats.

The two flash sizes may differ. The program reports the size in its build settings, which is often 2 MB by default. `esptool` reads the flash chip itself. If they differ, the boot log also shows a warning. This is not a hardware fault. It means that your settings do not match your board.

</div>

Do you want only a quick start this week? Follow the installation steps on the MicroPython page instead, and record the same facts. The next chapter, [firmware concepts and debugging](/learn/firmware-concepts-and-debugging), explains what the boot log describes.

## Where to go deeper

- [ESP-IDF getting started for the ESP32-S3](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/get-started/index.html): the official installation path. Check the version at the top of the page.
- [ESP32-S3-DevKitC-1 user guide](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html): the pin table and ports of the recommended board.
- [ESP-IDF v6.0 release post](https://developer.espressif.com/blog/2026/03/idf-v6-0-release/): what changed, and why older examples fail.
- [Espressif's MCP server guide](https://developer.espressif.com/blog/2026/04/esp-idf-tools-mcp-server/): how to let your agent build and flash. Its listed tools do not include a serial monitor.
- [Zephyr release documentation](https://docs.zephyrproject.org/latest/releases/index.html): current versions, for when you move to a Nordic board.
