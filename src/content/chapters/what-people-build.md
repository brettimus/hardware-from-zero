You will learn faster from a real project than from a parts list. But you must choose a project that you can finish, and you must know what its authors published. Both are easy to misjudge.

In software, a public repository usually contains the thing itself. You clone it, build it, and run it. A hardware repository can contain only one part of the thing. It can hold the code but not the circuit, or the circuit but no working code. It can also describe an object that nobody has built.

This chapter gives you a method to read any project in a few minutes. The [project gallery](/projects) holds the longer list. Use the method on it.

## Five patterns in 2026

Most of the projects that you will see fit one of five patterns. Each pattern puts the difficult work in a different place.

### 1. The model is in the cloud, and the device is the input and output

A small board records your voice and sends it to a server. The server recognises the speech, runs a language model, and returns audio. The board needs a microphone, a speaker, a screen and Wi-Fi. It does not need to run the model.

The main example is [xiaozhi-esp32](https://github.com/78/xiaozhi-esp32), a voice assistant with an MIT licence. It had about 35,000 stars and support for more than 100 boards on 2026-12-22. It runs on the ESP32, a family of low-cost microcontrollers with built-in radios. A microcontroller is a small computer on one chip that usually runs one program.

You can flash a prebuilt image without a development environment. "Flash" means to write firmware into the memory of the chip. To change the code, you need ESP-IDF, the C and C++ toolkit from Espressif, in version 6.0.1 or later. Older tutorials that use version 5 do not match the current code.

### 2. The device is a physical front end for a coding agent

Here the device shows the state of an agent on your computer, or sends it a button press. [Claude Desktop Buddy](https://github.com/anthropics/claude-desktop-buddy) is a reference design. It shows permission prompts on a small screen, and you approve or deny with a button. The connection is Bluetooth Low Energy. It needs Developer Mode in the desktop app, and the repository says that it is not an officially supported product feature. It can change.

[Clawdmeter](https://github.com/HermannBjorgvin/Clawdmeter) is a desk display for Claude Code usage limits. These projects suit a software developer, because you buy a finished board and most of the work is code.

### 3. The agent loop runs on the microcontroller

An agent loop sends context to a model, receives a tool call, runs the tool, and repeats. [MimiClaw](https://github.com/memovai/mimiclaw) and [ESP-Claw](https://github.com/espressif/esp-claw) run this loop on the chip. The model itself is normally remote. The loop is small, so a microcontroller can hold it. A large language model is not.

### 4. Robot arms and desk robots use machine learning tools

The [SO-101](https://github.com/TheRobotStudio/SO-ARM100) is a 3D printed arm with six servos. A servo is a motor that moves to a commanded position and holds it. You move one arm by hand, the leader, and a second arm copies it, the follower. The recorded movements become training data.

The parts list gives about USD 122 for one follower arm and USD 230 for the pair, without printing, on US prices. Look at where the money goes. Six servos at USD 13.89 cost USD 83.34, which is 68 percent of the follower arm. A cheaper controller board would change the total very little.

[Reachy Mini](https://github.com/pollen-robotics/reachy_mini) is a desk robot that you buy as a kit and program in Python.

### 5. Wearables publish very different amounts

Pendants, rings, glasses and watches often use the word "open". [Omi](https://github.com/BasedHardware/omi), the [Aura ring](https://heypcb.ai/ring), [Pebble Index 01](https://github.com/coredevices/hardware) and [MentraOS](https://github.com/Mentra-Community/MentraOS) all publish something. They do not publish the same thing. That is the subject of the next section.

## Four layers of "open"

Check four layers separately. One open layer tells you nothing about the others.

- **Firmware:** the code that runs on the device.
- **App and server:** the phone app, the desktop app and the cloud service.
- **Electronics:** the schematic (the circuit diagram), the PCB layout (the drawing of the physical board) and the parts list.
- **Mechanics:** the CAD models of the case and moving parts.

You know the software version of this problem. A client can be open source while its server is closed. You can read the client, but you cannot run the service. Hardware has the same split, with two more layers.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="Grid of four layers and four projects. Omi publishes all four layers. Aura publishes electronics and mechanics, but only diagnostic firmware and no app. Halo publishes firmware, and its repository has no electronics or mechanics. Pebble Time 2 publishes firmware, a pinout and a 3D model.">
<text x="213" y="32" text-anchor="middle" font-size="15" font-weight="600" fill="currentColor">Omi pendant</text>
<text x="353" y="32" text-anchor="middle" font-size="15" font-weight="600" fill="currentColor">Aura ring</text>
<text x="493" y="32" text-anchor="middle" font-size="15" font-weight="600" fill="currentColor">Brilliant Halo</text>
<text x="633" y="32" text-anchor="middle" font-size="15" font-weight="600" fill="currentColor">Pebble Time 2</text>
<text x="12" y="79" font-size="15" font-weight="600" fill="currentColor">Firmware</text>
<rect x="148" y="48" width="130" height="50" rx="5" fill="var(--yellow)" stroke="currentColor"/><text x="213" y="78" text-anchor="middle" font-size="14" fill="#1a1b3a">yes</text>
<rect x="288" y="48" width="130" height="50" rx="5" fill="var(--pink)" stroke="currentColor"/><text x="353" y="78" text-anchor="middle" font-size="14" fill="currentColor">diagnostic only</text>
<rect x="428" y="48" width="130" height="50" rx="5" fill="var(--yellow)" stroke="currentColor"/><text x="493" y="78" text-anchor="middle" font-size="14" fill="#1a1b3a">yes</text>
<rect x="568" y="48" width="130" height="50" rx="5" fill="var(--yellow)" stroke="currentColor"/><text x="633" y="78" text-anchor="middle" font-size="14" fill="#1a1b3a">yes</text>
<text x="12" y="139" font-size="15" font-weight="600" fill="currentColor">App and server</text>
<rect x="148" y="108" width="130" height="50" rx="5" fill="var(--yellow)" stroke="currentColor"/><text x="213" y="138" text-anchor="middle" font-size="14" fill="#1a1b3a">yes</text>
<rect x="288" y="108" width="130" height="50" rx="5" fill="var(--paper)" stroke="currentColor" stroke-dasharray="4 4"/><text x="353" y="138" text-anchor="middle" font-size="14" fill="currentColor">none</text>
<rect x="428" y="108" width="130" height="50" rx="5" fill="var(--paper)" stroke="currentColor" stroke-dasharray="4 4"/><text x="493" y="138" text-anchor="middle" font-size="14" fill="currentColor">not checked</text>
<rect x="568" y="108" width="130" height="50" rx="5" fill="var(--paper)" stroke="currentColor" stroke-dasharray="4 4"/><text x="633" y="138" text-anchor="middle" font-size="14" fill="currentColor">not checked</text>
<text x="12" y="199" font-size="15" font-weight="600" fill="currentColor">Electronics</text>
<rect x="148" y="168" width="130" height="50" rx="5" fill="var(--yellow)" stroke="currentColor"/><text x="213" y="198" text-anchor="middle" font-size="14" fill="#1a1b3a">yes</text>
<rect x="288" y="168" width="130" height="50" rx="5" fill="var(--yellow)" stroke="currentColor"/><text x="353" y="198" text-anchor="middle" font-size="14" fill="#1a1b3a">yes, unbuilt</text>
<rect x="428" y="168" width="130" height="50" rx="5" fill="var(--paper)" stroke="currentColor" stroke-dasharray="4 4"/><text x="493" y="198" text-anchor="middle" font-size="14" fill="currentColor">not in repo</text>
<rect x="568" y="168" width="130" height="50" rx="5" fill="var(--pink)" stroke="currentColor"/><text x="633" y="198" text-anchor="middle" font-size="14" fill="currentColor">pinout only</text>
<text x="12" y="259" font-size="15" font-weight="600" fill="currentColor">Mechanics</text>
<rect x="148" y="228" width="130" height="50" rx="5" fill="var(--yellow)" stroke="currentColor"/><text x="213" y="258" text-anchor="middle" font-size="14" fill="#1a1b3a">yes</text>
<rect x="288" y="228" width="130" height="50" rx="5" fill="var(--yellow)" stroke="currentColor"/><text x="353" y="258" text-anchor="middle" font-size="14" fill="#1a1b3a">yes, unbuilt</text>
<rect x="428" y="228" width="130" height="50" rx="5" fill="var(--paper)" stroke="currentColor" stroke-dasharray="4 4"/><text x="493" y="258" text-anchor="middle" font-size="14" fill="currentColor">not in repo</text>
<rect x="568" y="228" width="130" height="50" rx="5" fill="var(--pink)" stroke="currentColor"/><text x="633" y="258" text-anchor="middle" font-size="14" fill="currentColor">3D model only</text>
</svg>
<figcaption>What each project publishes, layer by layer, on 2026-12-22. Yellow is published, pink is partial, and a dashed box is absent or not checked. "Unbuilt" means that no report of a working unit was found.</figcaption>
</figure>

**Omi is open in all four layers.** Its [README](https://github.com/BasedHardware/omi) puts the apps, backend, firmware and hardware designs under MIT. The [hardware docs](https://docs.omi.me/doc/hardware/consumer/index.md) cover the PCB files, parts list and 3D models. You can study how one decision affects the other layers.

**Halo is open in the firmware.** Halo is a pair of smart glasses from Brilliant Labs. Its [firmware repository](https://github.com/brilliantlabsAR/halo-firmware) lets an owner build and flash modified code. It contains no schematics or CAD. You can change the behaviour of glasses that you bought. You cannot make the glasses.

**Pebble Time 2 has open firmware and partly published hardware.** The operating system, [PebbleOS](https://github.com/coredevices/PebbleOS), uses Apache-2.0. IEEE Spectrum reports that the [hardware is not fully open](https://spectrum.ieee.org/open-source-pebble-watch-ces), and that the company does not plan to make it so. The company's [hardware repository](https://github.com/coredevices/hardware) has a 3D model, a block diagram and a pinout for this watch. That is enough to design a strap or a dock. It is not enough to make the circuit. The same repository holds a schematic and a KiCad project for a different model, Pebble 2 Duo. So check the exact product, not only the company.

### Source files and output files

Next, check whether the files are source or output. An output file is similar to a compiled binary: you can use it, but it is difficult to change.

| Layer | Source, which you can edit | Output, which you can use or read |
|---|---|---|
| Electronics | KiCad or Altium project | PDF schematic, Gerber files for the factory |
| Mechanics | Native CAD file, or STEP | STL mesh for a 3D printer |

STEP stores exact surfaces, so other CAD programs can modify the shape. It normally loses the design history. STL stores only triangles. The file is good for printing and poor for editing.

### Open does not mean built

A design file is a claim. A working unit is evidence. The Aura ring shows the difference. HeyPCB publishes the board and case files, with an MIT licence for its original design. But its [design page](https://heypcb.ai/ring/designs/aura/ring) says "Not built and not tested". The included program only does diagnostics. It does not do charging, radio or health tracking.

<div class="note ring">

**An open ring is not a ring that you can build today**

It is a common mistake to read "open source ring" as "I can order one and wear it". Aura has a very small flexible board, an antenna that is not tuned, and a lithium cell whose fit is not tested. Use it to learn how the parts work together. The [ring case study](/learn/ring-case-study) does that in detail.

</div>

So ask one more question about each project: is there a photo, a measurement or a report from a person who built it? A report from someone other than the author is stronger evidence.

## Read the licence before you reuse

If you can see a file, you do not automatically have permission to use it. The licence gives that permission. One project can use different licences for code and hardware.

| Licence | What it lets you do, in short | Main condition |
|---|---|---|
| MIT | Use, change and sell | Keep the copyright and licence notice |
| Apache-2.0 | Use, change and sell, with a patent grant | Keep notices, and mark the files that you changed |
| GPL-3.0 | Use, change and sell | If you distribute the firmware, also in a device, offer its source under GPL |
| CERN-OHL-P | Use, change, make and sell hardware | Keep notices |
| CERN-OHL-W | The same | Share your changes to the licensed part, but not your separate parts |
| CERN-OHL-S | The same | Share the complete source of a design that includes it |
| CC BY-SA-NC | Copy and change for noncommercial use | Give credit, use the same licence, no commercial use |

This table is a summary, not legal advice. Three cases show why it matters:

- **Reachy Mini has two licences.** Its [README](https://github.com/pollen-robotics/reachy_mini) puts the software under Apache-2.0 and the hardware design files under Creative Commons BY-SA-NC. You can sell a product that uses the code. You cannot sell robots made from the hardware files without separate permission.
- **The Pebble hardware repository has its own permission text.** It lets you "research, learn about, code and hack". It has no standard licence, so do not assume a right to sell.
- **Clawdmeter has no formal licence.** Without one, normal copyright applies. Its author also warns that the repository includes proprietary fonts and mascot artwork.

<div class="note">

**Read the LICENSE file, not the badge**

Read the file before you reuse or sell anything. Then look for a separate notice in the hardware folder. If you find no licence, ask the author. A licence also does not give you radio certification or battery approval. [From one prototype to a small batch](/learn/prototype-to-product) explains those.

</div>

## Rate the difficulty

This scale is a judgment for a person who writes software and has no electronics background. The projects do not publish it.

| Level | What you do | What can go wrong | Example |
|---|---|---|---|
| 1 | Buy a finished board, flash it, change code | Wrong board, wrong toolkit version, bad cable | xiaozhi on a supported board, Claude Desktop Buddy |
| 2 | Add modules or build a kit, with some wiring, printing or easy soldering | Reversed wires, weak supply, poor joints | SO-101, Corne keyboard |
| 3 | Order a PCB or assemble a mechanism from design files, then debug it | Wrong part, wrong footprint, a fault with no error message | Omi pendant from its files |
| 4 | Work with flexible boards, tiny parts, radio tuning or optics | Faults that need special instruments to see | Aura ring |

The levels increase in difficulty because the feedback changes. At level 1, the hardware is known to work, so a fault is almost always in your software or setup. At level 3, the fault can be in the code, the solder, the layout or the part. You must find out which. At level 4, you may not be able to see the fault with normal tools.

The level belongs to a task, not to a product. To flash firmware on a finished Omi is a much smaller task than to make its board. The gallery uses three wider labels, from "First month" to "Hard". Use this scale to make your own estimate.

## Choose a project for the concept that it teaches

Choose by the concept that you want to learn next.

| You want to learn | Project that needs it | Chapter |
|---|---|---|
| Flashing and serial logs | xiaozhi, Claude Desktop Buddy | [Firmware and debugging](/learn/firmware-concepts-and-debugging) |
| Pins that read and drive signals | A sensor or a low-voltage relay (an electrically controlled switch) with [ESPHome](https://github.com/esphome) | [Pins](/learn/digital-and-analog-pins) |
| Voltage, current and ground | SO-101, because servos need their own supply | [Voltage and current](/learn/voltage-current-power) |
| Wire protocols between chips | [Watchy](https://github.com/sqfmi/Watchy), xiaozhi | [Buses and datasheets](/learn/buses-and-datasheets) |
| Sleep and battery life | [TRMNL](https://github.com/usetrmnl/trmnl-firmware), an e-ink display, and Watchy | [Power and batteries](/learn/power-and-batteries) |
| Soldering | [Corne](https://github.com/foostan/crkbd) | [Your bench](/learn/bench-and-safety) |
| Circuit diagram compared with board layout | Corne, Omi | [PCB design](/learn/pcb-design) |
| Cases and printed parts | [StackChan](https://github.com/stack-chan/stack-chan), SO-101 | [CAD and 3D printing](/learn/cad-and-3d-printing) |
| Antennas | [Meshtastic](https://github.com/meshtastic/firmware) | [Radio and antennas](/learn/radio-and-antennas) |

A good order starts with software-heavy work. Flash a finished board. Then change its code. Then wire one sensor and one servo. Then build a kit. Design your own board after that. Each step adds one new source of faults. The [plan](/plan) uses the same idea.

## Three ways that agents appear

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="Three roles for an agent. As the brain, a model calls tools on the device and receives speech and sensor data. With the device as control surface, a coding agent sends a prompt and receives a button press. As firmware author, a coding agent writes and flashes code and reads the serial log.">
<defs><marker id="wpb-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--mat)"/></marker></defs>
<text x="12" y="55" font-size="15" font-weight="600" fill="currentColor">Device brain</text>
<rect x="160" y="18" width="140" height="64" rx="5" fill="var(--pink)" stroke="currentColor"/><text x="230" y="55" text-anchor="middle" font-size="15" fill="currentColor">Model</text>
<rect x="560" y="18" width="140" height="64" rx="5" fill="var(--yellow)" stroke="currentColor"/><text x="630" y="55" text-anchor="middle" font-size="15" fill="#1a1b3a">Your device</text>
<text x="430" y="30" text-anchor="middle" font-size="14" fill="currentColor">call: move the servo</text>
<line x1="306" y1="40" x2="554" y2="40" stroke="var(--mat)" stroke-width="2" marker-end="url(#wpb-arrow)"/>
<line x1="554" y1="60" x2="306" y2="60" stroke="var(--mat)" stroke-width="2" marker-end="url(#wpb-arrow)"/>
<text x="430" y="80" text-anchor="middle" font-size="14" fill="currentColor">speech, sensor values</text>
<text x="12" y="152" font-size="15" font-weight="600" fill="currentColor">Control surface</text>
<rect x="160" y="115" width="140" height="64" rx="5" fill="var(--pink)" stroke="currentColor"/><text x="230" y="152" text-anchor="middle" font-size="15" fill="currentColor">Coding agent</text>
<rect x="560" y="115" width="140" height="64" rx="5" fill="var(--yellow)" stroke="currentColor"/><text x="630" y="152" text-anchor="middle" font-size="15" fill="#1a1b3a">Your device</text>
<text x="430" y="127" text-anchor="middle" font-size="14" fill="currentColor">prompt: approve this?</text>
<line x1="306" y1="137" x2="554" y2="137" stroke="var(--mat)" stroke-width="2" marker-end="url(#wpb-arrow)"/>
<line x1="554" y1="157" x2="306" y2="157" stroke="var(--mat)" stroke-width="2" marker-end="url(#wpb-arrow)"/>
<text x="430" y="177" text-anchor="middle" font-size="14" fill="currentColor">button press: yes or no</text>
<text x="12" y="249" font-size="15" font-weight="600" fill="currentColor">Firmware author</text>
<rect x="160" y="212" width="140" height="64" rx="5" fill="var(--pink)" stroke="currentColor"/><text x="230" y="249" text-anchor="middle" font-size="15" fill="currentColor">Coding agent</text>
<rect x="560" y="212" width="140" height="64" rx="5" fill="var(--yellow)" stroke="currentColor"/><text x="630" y="249" text-anchor="middle" font-size="15" fill="#1a1b3a">Your device</text>
<text x="430" y="224" text-anchor="middle" font-size="14" fill="currentColor">new code, flashed by USB</text>
<line x1="306" y1="234" x2="554" y2="234" stroke="var(--mat)" stroke-width="2" marker-end="url(#wpb-arrow)"/>
<line x1="554" y1="254" x2="306" y2="254" stroke="var(--mat)" stroke-width="2" marker-end="url(#wpb-arrow)"/>
<text x="430" y="274" text-anchor="middle" font-size="14" fill="currentColor">serial log, test results</text>
</svg>
<figcaption>The same two boxes, with three different jobs for the agent. The arrows show what crosses between them.</figcaption>
</figure>

**The agent is the brain of the device.** The firmware offers functions such as "set the volume" or "move the servo", and a model decides when to call them. xiaozhi does this with the Model Context Protocol (MCP), a standard way to offer tools to a model. The firmware must still check each call. A model can request a servo angle that breaks the mechanism, so put the limit in the firmware.

**The device is a control surface for the agent.** Claude Desktop Buddy and Clawdmeter work this way. The device needs little intelligence. It must show the correct state and send the correct button press.

**The agent writes the firmware.** ESP-Claw calls its version "Chat Coding": you describe a behaviour in a chat, and it loads a Lua script on the device. A coding agent on your computer can also edit, build, flash and read the serial log.

There is also a data connection. [oura-hub](https://github.com/KenWuqianghao/oura-hub) and Omi offer MCP servers, so an agent can query data from a wearable.

All these uses have one limit. An agent reads files and logs. It cannot see a loose wire, a reversed battery or a bad solder joint. Many sensors share two wires, called an I2C bus, and each one answers to its own number, called an address. If a sensor does not answer, the log looks the same for a wrong address and for a missing wire. You must measure, then tell the agent what you measured. [Coding agents for hardware](/learn/agents-for-hardware) gives a full method.

## Other fields to know

**Cyberdecks** are personal portable computers. Most use a Raspberry Pi, a small Linux computer on one board, with a screen, a keyboard and a battery in a custom case. The work is mainly mechanical and power design. [dinodeck-2026](https://github.com/therebelrobot/dinodeck-2026) documents one build with a parts list and schematics.

**LoRa mesh** devices send short text messages without a phone network. LoRa is a radio method with long range and a very low data rate. In a mesh, each device can forward messages for others. Meshtastic is the common starting point, and a ready-made board makes it level 1.

**Keyboards** such as Corne teach soldering with many repeated, simple joints. They also teach the switch matrix. Switches share row and column wires, so a chip needs fewer pins. For example, 40 keys as 4 rows and 10 columns need 14 pins, not 40.

**Drones** teach motors, sensors and control loops. Leave them for later. They add propeller injuries, battery fires and flight law to the usual problems.

<div class="note danger">

**Attach the antenna before you power a LoRa board**

A transmitter without an antenna can reflect power into its own output stage and damage it. Attach the antenna first. Also buy the version for the frequency band of your region. The wrong band can be illegal to use, and it does not communicate with local devices.

</div>

Cameras and always-on microphones need one more check. They record other people, who did not choose your project. Consent laws differ between places. Read the law where you live, tell people, and make the recording state easy to see.

<div class="note try">

**Read three projects and choose one**

You need a browser and about 45 minutes. You buy nothing.

1. Open the [project gallery](/projects). Pick one project that you want to own, one that looks easy, and one wearable.
2. Make a table with these columns: firmware, app and server, electronics, mechanics, licence, main chip, difficulty from 1 to 4.
3. Open each repository. For each layer, write "source", "output only", "not found" or "not needed". Write the folder name as evidence.
4. Open each LICENSE file. Look for a second licence for the hardware. Write "none found" if there is none.
5. Find the main chip in the README or build configuration. Find one sign that a person built it.
6. Rate the task that you would do, not the product.
7. Choose the project that you could flash this month. Write the exact board name and the toolkit version that it needs.

**Expected result:** three completed rows, with at least one "not found". You also have one level 1 project with a named board. If no project is level 1, replace the easy one with Claude Desktop Buddy or xiaozhi. Check the board against the [kit](/kit) before you buy.

</div>

## Where to go deeper

- [xiaozhi-esp32](https://github.com/78/xiaozhi-esp32): the best entry to the Chinese AI device scene. Read the board list and the MCP documents first.
- [Claude Desktop Buddy](https://github.com/anthropics/claude-desktop-buddy): read `REFERENCE.md`. You can write your own device from the protocol and ignore the example code.
- [Omi hardware docs](https://docs.omi.me/doc/hardware/consumer/index.md): one wearable with its board, parts and case files together.
- [Aura ring design files](https://heypcb.ai/ring/designs/aura/ring): a clear example of a detailed design with an honest list of what is not tested.
- [SO-101](https://github.com/TheRobotStudio/SO-ARM100): a full parts list with prices, print files and assembly links for a first robot.
