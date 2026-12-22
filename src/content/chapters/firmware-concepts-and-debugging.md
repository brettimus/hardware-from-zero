In a web service, a failed process restarts, a bad deploy rolls back, and the logs are one command away. On a microcontroller, you must build each of those protections yourself. If you leave one out, one bad update can stop a device that is glued shut in another city.

Firmware also fails in ways that code review cannot see. The code can be correct while a wire is loose or a power switch is off. This chapter first explains the ideas that are new to a web developer. It then shows which tool to use when the device does not do what the code says.

The examples use the ESP32-S3 and ESP-IDF, Espressif's software development kit (SDK).

## How code reaches the hardware

A peripheral is a hardware block inside the chip, such as a pin controller, a timer or a radio. The CPU controls it through registers. A register is a fixed memory address that is connected to hardware. The memory map is the list of what exists at each address.

On the ESP32-S3, this line sets pin 4 high, if the pin is already configured as an output:

```c
*(volatile uint32_t *)0x60004008 = 1u << 4;
```

The address comes from the [ESP-IDF register header](https://github.com/espressif/esp-idf/blob/master/components/soc/esp32s3/register/soc/gpio_reg.h). A write to it sets the pins whose bits are 1. `volatile` tells the compiler that the write has an effect and must stay in the program. Try it once. Then use the SDK function `gpio_set_level()`.

Some peripherals work without the CPU after you configure them. A timer counts clock ticks in hardware. PWM uses a timer to switch a pin at a chosen on-fraction, as you saw in [the pins chapter](/learn/digital-and-analog-pins).

## Interrupts: hardware calls your function

Your code could read a button in a loop. That wastes CPU time, and it can miss a short press. An interrupt solves this. The hardware sees the event, pauses the current code and calls your function. That function is an interrupt service routine (ISR).

You know this idea from Unix signal handlers. The same restrictions apply. The ISR can stop the program at almost any instruction. If the paused code holds a lock and the ISR waits for the same lock, both wait forever. While the ISR runs, it also delays other work on that CPU core, including other interrupts of the same or lower priority.

So an ISR must be short. It must not block, allocate memory or print. It records the event, and normal code does the work:

```c
static QueueHandle_t events;

static void IRAM_ATTR on_button(void *arg) {
    uint32_t pin = (uint32_t)arg;
    BaseType_t woken = pdFALSE;
    xQueueSendFromISR(events, &pin, &woken);
    portYIELD_FROM_ISR(woken);
}

static void button_task(void *arg) {
    uint32_t pin;
    while (xQueueReceive(events, &pin, portMAX_DELAY)) {
        ESP_LOGI("button", "pin %lu", (unsigned long)pin);
    }
}
```

The setup code is not shown. It creates the queue, starts the task and registers `on_button` for the pin.

The queue copies the value safely from the ISR to the task. The `FromISR` function never waits. The last line of the ISR asks for an immediate switch if a more important task is now ready. `IRAM_ATTR` places the function in internal RAM.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="Timeline with four rows. A button edge starts a short interrupt routine, which pauses the display task and sends an event to a queue. The high-priority button task then handles the event. After that the display task continues.">
<defs><marker id="fw-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--mat)"/></marker></defs>
<g stroke="currentColor" stroke-width="1" stroke-dasharray="3 5" opacity="0.5">
<path d="M150 125H700M150 185H700M150 245H700"/>
</g>
<path d="M150 35H290V65H700" fill="none" stroke="var(--mat)" stroke-width="3"/>
<g stroke="currentColor" stroke-width="1.5">
<rect x="294" y="105" width="30" height="40" fill="var(--pink)"/>
<rect x="330" y="165" width="150" height="40" fill="var(--yellow)"/>
<rect x="150" y="225" width="140" height="40" fill="var(--paper)"/>
<rect x="486" y="225" width="214" height="40" fill="var(--paper)"/>
</g>
<path d="M309 145V185H328" fill="none" stroke="var(--mat)" stroke-width="2.5" marker-end="url(#fw-a)"/>
<g font-size="15" fill="currentColor">
<text x="10" y="55">Button pin</text>
<text x="10" y="130">ISR</text>
<text x="10" y="182">Button task</text>
<text x="10" y="200">(high priority)</text>
<text x="10" y="242">Display task</text>
<text x="10" y="260">(low priority)</text>
<text x="302" y="55">press</text>
<text x="334" y="116">sends one event to the queue</text>
<text x="405" y="190" text-anchor="middle" fill="#1a1b3a">handles event</text>
<text x="220" y="250" text-anchor="middle">runs</text>
<text x="593" y="250" text-anchor="middle">continues</text>
<text x="700" y="290" text-anchor="end">time (not to scale)</text>
</g>
</svg>
<figcaption>One CPU core. The ISR only records the press. The task does the slow work, and then the paused task continues.</figcaption>
</figure>

Why is printing so bad? A serial port at 115,200 baud sends about 11,520 characters per second. A 40-character message needs about 3.5 ms. If a sensor interrupts every 1 ms and the print waits for the port, you lose events.

### DMA: copies without the CPU

Direct memory access (DMA) is a hardware block that copies data between a peripheral and memory. The CPU starts the transfer and does other work. You need DMA for audio, cameras and fast displays.

One rule causes many bugs: the buffer must stay valid until the transfer finishes. If you pass a local array and return from the function, the hardware continues to read that memory after other code reuses it.

## Tasks: threads with strict rules

A real-time operating system (RTOS) is a small scheduler that runs several tasks on one chip. ESP-IDF includes FreeRTOS. Zephyr is common on Nordic chips.

A task is similar to a thread. You also get queues to pass data and mutexes to protect shared data. Three differences matter:

- **Priority decides what runs.** A server scheduler tries to be fair. An RTOS core runs the most important ready task. If a high-priority task loops without waiting, lower-priority tasks on that core never run. This is called starvation.
- **Each stack has a fixed size.** You choose it when you create the task. In ESP-IDF the [size is in bytes](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/system/freertos_idf.html). If a task has 4,096 bytes and calls a function with a 6,000-byte local array, the stack overflows.
- **Tasks usually share all memory.** One bad pointer in one task can damage another task or reset the whole chip.

The ESP32-S3 has two cores. A second core can hide starvation, because a waiting task may be able to run there. The bug then appears when load or core assignment changes.

A good task waits most of the time, for a queue, a timer or a delay. Waiting gives the core to other tasks.

### The watchdog

A watchdog is a hardware timer that acts when the program stops proving that it is alive.

Do not assume that every watchdog resets the chip. ESP-IDF has [several watchdogs with different defaults](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/system/wdts.html). The interrupt watchdog detects blocked interrupts and starts the crash handler. The task watchdog detects a task that runs too long without waiting. By default, the task watchdog only prints a warning, and the program continues. If you want it to reset the chip, enable `CONFIG_ESP_TASK_WDT_PANIC`.

If a watchdog message appears, find the task that does not wait. If you disable the watchdog, the loop still blocks the other tasks. You only remove the report.

## From power-on to your code

At power-on, no operating system is there to load your program. The chip starts in [three steps](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-guides/startup.html):

1. Code in ROM runs. ROM is permanent memory inside the chip, and you cannot change it. It loads the bootloader from flash.
2. The bootloader reads the partition table and selects an app image. The partition table lists the areas of the flash: apps, settings and other data.
3. The app image starts, and ESP-IDF calls your `app_main()`.

The first step gives you a recovery path. On most ESP32 boards, hold BOOT, press and release RESET, then release BOOT. The ROM code then waits for new firmware over USB or serial. A bad app cannot break this path, because the app never runs. Security settings can restrict it.

### Updates that can fail safely

An over-the-air (OTA) update replaces the firmware through a radio link. ESP-IDF uses [two app slots and a small data area](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/system/ota.html) that records which slot to start. The running app writes the new image to the other slot, verifies it, changes the record and restarts.

This is a blue-green deployment inside one chip. If power fails during the download, the old app is still complete and still selected.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="ROM code starts the bootloader in flash. Flash also holds the partition table, the OTA data and two app slots. The OTA data first selects the new image in slot B. If that image does not confirm itself, the device goes back to the old image in slot A.">
<defs><marker id="fw-b" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--mat)"/></marker></defs>
<g stroke="currentColor" stroke-width="1.5">
<rect x="10" y="20" width="110" height="50" fill="var(--paper)"/>
<rect x="10" y="150" width="110" height="65" fill="var(--pink)"/>
<rect x="120" y="150" width="110" height="65" fill="var(--paper)"/>
<rect x="230" y="150" width="110" height="65" fill="var(--paper)"/>
<rect x="340" y="150" width="180" height="65" fill="var(--paper)"/>
<rect x="520" y="150" width="190" height="65" fill="var(--yellow)"/>
</g>
<g fill="none" stroke="var(--mat)" stroke-width="2.5">
<path d="M65 70V148" marker-end="url(#fw-b)"/>
<path d="M285 150V110H615V148" marker-end="url(#fw-b)"/>
<path d="M615 215V250H430V217" stroke-dasharray="6 4" marker-end="url(#fw-b)"/>
</g>
<g font-size="15" fill="currentColor" text-anchor="middle">
<text x="65" y="50">ROM code</text>
<text x="65" y="188">Bootloader</text>
<text x="175" y="179">Partition</text>
<text x="175" y="198">table</text>
<text x="285" y="188">OTA data</text>
<text x="430" y="179">App slot A</text>
<text x="430" y="198">old, confirmed</text>
<text x="615" y="179" fill="#1a1b3a">App slot B</text>
<text x="615" y="198" fill="#1a1b3a">new, not confirmed</text>
<text x="450" y="98">1. Start the new image once</text>
<text x="522" y="274">2. No confirmation: go back</text>
<text x="110" y="246">Flash memory</text>
</g>
</svg>
<figcaption>Two app slots with rollback. Sizes are not to scale, and other partitions are not shown.</figcaption>
</figure>

Two slots protect you from a bad download. They do not protect you from a complete image with a bug. For that you need rollback, which is off by default. Set `CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE`. The new image then has one start in which to call `esp_ota_mark_app_valid_cancel_rollback()`. If the chip resets before that call, the bootloader returns to the old image.

Two design errors make rollback useless:

- **You confirm too early.** If the first line of the app confirms the image, a crash one second later repeats forever. First check what you need for the next update: the network connection and the update server.
- **The new image stops but does not reset.** The rollback decision happens at the next start. A stuck task that only prints a watchdog warning never gets there. Make the watchdog reset the chip.

The bootloader performs the rollback, and a normal app update does not replace the bootloader. So enable rollback before you flash the device by USB for the first time.

The blue-green comparison fails for the bootloader itself. An update of the bootloader or partition table is [not safe against power loss](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/system/ota.html). You have no second bootloader slot to go back to.

### Commands that need your review

An eFuse is a one-time programmable bit inside the chip. After you set it, you cannot clear it. Security features store keys and settings there. Anti-rollback also uses eFuses, so that the chip refuses app versions below a stored security version.

<div class="note danger">

**Do not let an agent run these without your explicit review.** Some of these actions are permanent, and Espressif warns that eFuse tools can [permanently "brick" the chip](https://docs.espressif.com/projects/esptool/en/latest/esp32s3/espefuse/index.html).

- Any `espefuse` burn command, and any use of `--do-not-confirm`.
- Secure boot, flash encryption or anti-rollback. Review configuration changes too: a build with these options can burn eFuses when it first runs.
- Bootloader or partition-table updates over the air.
- Full flash erase, or a chip "recover" command. These delete the firmware and the stored data.

The [agents chapter](/learn/agents-for-hardware) shows how to block such commands with rules and hooks.

</div>

### Sleep changes the program flow

[Light sleep keeps RAM and continues at the same point. Deep sleep loses most state and restarts the program](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/system/sleep_modes.html). After deep sleep, `app_main()` runs again from the start. Store what you need in the small memory that stays on, or in flash. The [power chapter](/learn/power-and-batteries) shows how sleep current sets battery life.

## Debugging: use the simplest tool that answers the question

Start with one precise question. Use the first tool in this list that can answer it, and stop there. Later tools cost more money or time.

| Step | Tool | Question that it answers | Typical price |
|---|---|---|---|
| 1 | Serial output | What does the program think happened? | Free |
| 2 | Multimeter | Is there power, common ground and a connection? | See [the kit](/kit) |
| 3 | Logic analyser | Which bits were really on the wire? | Clones from [$9](https://www.jameco.com/z/LA-USB-Hiletgo-24MHz-8-Channel-USB-Logic-Analyzer_2319143.html?CID=MERCH) to [$27](https://sparkfun.com/products/18627) |
| 4 | Debug link | Where is the program stopped, and what is in memory? | No extra hardware on the S3 |
| 5 | Power profiler | Why is the battery life shorter than calculated? | About [$90 to $100](https://www.adafruit.com/product/5048) |

**Serial output.** Read the complete boot log, not only the last line. It shows the reason for the last reset. After a crash, `idf.py monitor` [converts addresses into source lines](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-guides/tools/idf-monitor.html).

**Multimeter.** Measure the supply at the chip that fails, not at the USB socket. Many apparent software bugs end here.

**Logic analyser.** It records digital signals and decodes I2C, SPI and UART. A cheap model is enough to start. A professional [Saleae Logic 8 costs $499](https://www.saleae.com/products/logic-8).

**Debug link.** Breakpoints need a hardware connection to the CPU. JTAG is the older, general standard. SWD is a two-wire alternative for Arm chips. The ESP32-S3 has [JTAG over its USB pins](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-guides/jtag-debugging/index.html), so you need no adapter. On the ESP32-S3-DevKitC-1, use the port marked USB, not the one marked UART. For Arm chips, a separate probe such as the [Raspberry Pi Debug Probe](https://www.raspberrypi.com/products/debug-probe/) does this job (often about $12, price not verified). [probe-rs](https://probe.rs/) is an open-source tool that works with many probes and is common in Rust projects.

### A log is a claim, not proof

If the log says "LED on", you know that the program reached that line. You do not know that the LED is lit. The next tool must observe the result from outside the program.

Real projects show why. In October 2026, Derek Molloy [connected a coding agent to a board and a measuring instrument](https://derekmolloy.ie/claude-code-bench-harness-zephyr-nrf52840/). Molloy reported these faults, among others:

- The board had no power, because a switch was in the wrong position.
- The debugger could not attach, because the chip came with memory protection enabled. The fix erased the complete chip.
- An incremental build ignored a new configuration file, with no warning. A clean build fixed it.
- A supply reading of 2.761 V looked normal. In fact, the signal was above the instrument's range, and the value was only the limit of that range.

In another project, a [launch controller](https://www.steeman.be/posts/from-code-to-copper-what-ai-can-do-for-hardware-makers/), a failed sensor read returned 0. That value was in the range for "igniter connected". Tests missed the fault, and a code review found it. Always return an error separately from the value. Zero is often a valid measurement.

## Wi-Fi: your knowledge applies, with four new problems

A device on Wi-Fi uses TCP/IP. HTTP, WebSocket and TLS work as you expect. You will also meet MQTT, a small publish and subscribe protocol that is common in connected devices. Four things are new:

- **Provisioning.** A device with no keyboard needs the network password. A phone app usually sends it over Bluetooth or a temporary Wi-Fi network.
- **Reconnection.** Routers restart and signals fade. Write the retry logic at the start, with increasing delays.
- **TLS cost.** TLS needs RAM for its buffers. The device also needs stored certificates and a correct clock to check their dates.
- **Current.** The ESP32-S3 can draw [340 mA at its transmit peak](https://documentation.espressif.com/esp32-s3_datasheet_en.pdf). A weak supply can then cause a reset that looks like a crash.

## BLE: a small API with subscriptions

Bluetooth Low Energy (BLE) is a different radio protocol, not a slow form of Wi-Fi. It suits small amounts of data and small batteries.

The device is usually the peripheral. In BLE this word means a role, not a hardware block inside a chip. The peripheral sends short broadcasts, called advertising, that say "I am here". The phone is the central. It scans for these broadcasts and connects.

After the connection, both sides use the Generic Attribute Profile (GATT). A device has services. Each service groups characteristics, and each characteristic holds a small value. Services and characteristics have an identifier called a UUID. You can treat GATT as a small key-value API. You read a key, write a key, or subscribe to it. The device then sends each new value as a notification.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="A phone, the central, connects to a device, the peripheral. The device has one service with two characteristics. The temperature characteristic sends notifications to the phone. The phone writes to the LED characteristic.">
<defs><marker id="fw-c" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--mat)"/></marker></defs>
<g stroke="currentColor" stroke-width="1.5">
<rect x="10" y="100" width="160" height="135" rx="8" fill="var(--paper)"/>
<rect x="320" y="15" width="390" height="270" rx="8" fill="var(--paper)"/>
<rect x="340" y="60" width="350" height="205" rx="6" fill="var(--pink)"/>
<rect x="360" y="105" width="310" height="60" rx="5" fill="var(--yellow)"/>
<rect x="360" y="185" width="310" height="60" rx="5" fill="var(--yellow)"/>
</g>
<g fill="none" stroke="var(--mat)" stroke-width="3">
<path d="M358 135H173" marker-end="url(#fw-c)"/>
<path d="M171 215H357" marker-end="url(#fw-c)"/>
</g>
<g font-size="15" fill="currentColor" text-anchor="middle">
<text x="90" y="163">Phone</text>
<text x="90" y="184">central, client</text>
<text x="515" y="42">Device: peripheral, server</text>
<text x="515" y="88">Service: room sensor</text>
<text x="515" y="131" fill="#1a1b3a">Characteristic: temperature</text>
<text x="515" y="152" fill="#1a1b3a">read, notify</text>
<text x="515" y="211" fill="#1a1b3a">Characteristic: LED</text>
<text x="515" y="232" fill="#1a1b3a">write</text>
<text x="245" y="125">notification</text>
<text x="245" y="205">write</text>
</g>
</svg>
<figcaption>The GATT data model. The device holds the data. The phone reads, writes and subscribes.</figcaption>
</figure>

A characteristic holds bytes, not JSON, so both sides must agree on the format. A standard temperature value is a signed 16-bit integer in steps of 0.01 °C, with the low byte first. A value of 23.50 °C is 2350, or 0x092E. The phone receives `2E 09`.

The connection interval is the time between radio exchanges. A longer interval saves power and adds delay. Pairing sets up encryption. Bonding stores the keys so that the devices can reconnect without a new pairing. A characteristic that needs no encryption can be open to any nearby device, so set its permissions on purpose.

Browser support is limited. Web Bluetooth works in Chrome and Edge, but [Safari does not support it natively on macOS or iOS](https://caniuse.com/web-bluetooth).

You will see other radio names. Thread and Zigbee are mesh networks for home devices. ESP-NOW is Espressif's direct link between ESP boards. LoRa sends very little data over a long distance.

<div class="note ring">

**A ring is a BLE peripheral.** The ring advertises, and the phone is the central. The [Colmi R02 Python client](https://github.com/tahnok/colmi_r02_client) and [open_oura](https://github.com/Th0rgal/open_oura) take the place of the phone app and speak to the ring from a computer. [Aura](https://heypcb.ai/ring/designs/aura/ring) has no product firmware. Its package contains only a [diagnostic program that runs from RAM](https://heypcb.ai/ring/source/aura-ring-heypcb.zip), without radio or health functions. The [Open Ring](https://github.com/stawiski/open-ring) project found that two microcontrollers made updates more complex. The reason is general: two images must arrive, match and recover together. A sealed ring has no BOOT button, so its rollback must work.

</div>

<div class="note">

**Four common mistakes.** You print inside an ISR. You give a task a small stack and then add logging or TLS to it. You disable a watchdog to stop its messages. You accept "OK" in the log as proof.

</div>

<div class="note try">

**Publish a sensor over BLE, then break an update on purpose.** Use a development board with no eFuse security features. Do the two parts on different days, as separate projects.

1. Build and flash the [NimBLE GATT server example](https://github.com/espressif/esp-idf/tree/master/examples/bluetooth/ble_get_started/nimble/NimBLE_GATT_Server) from your installed ESP-IDF version. Expected: the board appears in a scan with the phone app nRF Connect for Mobile.
2. Replace the simulated heart rate with your I2C temperature sensor. Use one characteristic with read and notify. The example uses "indicate", a notification that the phone must acknowledge, so change that flag and the send call. If a sensor read fails, log the error and send nothing.
3. Subscribe in the app and warm the sensor with your finger. Expected: the bytes change, and your decoded value matches the serial log.
4. Open the [native OTA example](https://github.com/espressif/esp-idf/tree/master/examples/system/ota/native_ota_example). Enable rollback, print the app version at start, and flash version 1 by USB. Follow the example's instructions for a local HTTPS server. Give each build a new version number, because the example refuses an image with the same version as the running one.
5. Send a good version 2 over Wi-Fi. Expected: after the restart, the log shows version 2 and a confirmed image.
6. Build version 3 with a call to `abort()` before the confirmation. Send it over Wi-Fi. Expected: version 3 starts once and crashes. The next start shows version 2 again.
7. Save the complete log as proof.

If version 3 restarts again and again, check that rollback was enabled in the bootloader that you flashed in step 4.

</div>

## Where to go deeper

- [ESP-IDF: Over the air updates](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/system/ota.html). Read the rollback section before you design any update process.
- [ESP-IDF: Watchdogs](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/system/wdts.html). It explains which watchdog acts, when, and what each message means.
- [ESP-IDF: FreeRTOS](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/system/freertos_idf.html). It covers priorities and two cores.
- [SparkFun: Logic analyser with PulseView](https://learn.sparkfun.com/tutorials/using-the-usb-logic-analyzer-with-sigrok-pulseview/introduction). It takes you to a first decoded capture.
- [Derek Molloy: Giving Claude Code a logic analyser](https://derekmolloy.ie/claude-code-bench-harness-zephyr-nrf52840/). It shows firmware tests with real measurements, including the failures.
