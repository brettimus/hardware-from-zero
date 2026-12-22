You already know how to build things that work. You also have habits that depend on one fact: in software, a mistake is cheap. You change a line, run the program, and see the result in seconds. If the result is bad, you revert.

Hardware removes that fact. Some mistakes take weeks and a new order to correct. Some destroy a part. Some leave your code correct and your device dead. This chapter explains what changes, why it changes, and which rules to follow in your first year.

## A mistake costs weeks, not seconds

Suppose that you design a printed circuit board (PCB). A PCB is a flat board with copper tracks that connect electronic parts. You finish the design files and send them to a factory. The factory makes the board, and a courier brings it to you.

Then you do the bring-up. Bring-up is the first power-on of a new board, with a check of one block at a time. You find that two tracks are swapped. You correct the file in a minute. The boards on your desk do not change. Unless you can repair them by hand, you must order again.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="Two loops. The software loop has three steps, edit, run and read the result, and takes seconds. The board loop has four steps, design, order and wait, bring up and find the fault, and takes weeks.">
<defs><marker id="sh-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--mat)"/></marker></defs>
<text x="170" y="30" text-anchor="middle" font-size="18" font-weight="700" fill="currentColor">Software loop</text>
<g fill="var(--paper)" stroke="currentColor" stroke-width="1.5">
<rect x="110" y="60" width="120" height="50" rx="6"/>
<rect x="200" y="165" width="110" height="50" rx="6"/>
<rect x="30" y="165" width="110" height="50" rx="6"/>
<rect x="370" y="60" width="140" height="50" rx="6"/>
<rect x="560" y="165" width="145" height="50" rx="6"/>
<rect x="370" y="165" width="140" height="50" rx="6"/>
</g>
<rect x="560" y="60" width="145" height="50" rx="6" fill="var(--yellow)" stroke="currentColor" stroke-width="1.5"/>
<g font-size="15" text-anchor="middle" fill="currentColor">
<text x="170" y="90">Edit</text>
<text x="255" y="195">Run</text>
<text x="85" y="195">Read result</text>
<text x="440" y="81">Design</text><text x="440" y="100" font-size="14">days</text>
<text x="632" y="186">Bring up</text><text x="632" y="205" font-size="14">hours to days</text>
<text x="440" y="186">Find the fault</text><text x="440" y="205" font-size="14">hours to days</text>
</g>
<g font-size="15" text-anchor="middle" fill="#1a1b3a"><text x="632" y="81">Order and wait</text><text x="632" y="100" font-size="14">1 to 3 weeks</text></g>
<g stroke="var(--mat)" stroke-width="2.5" fill="none" marker-end="url(#sh-arrow)">
<path d="M205 112 L240 162" marker-end="url(#sh-arrow)"/>
<path d="M198 190 L143 190" marker-end="url(#sh-arrow)"/>
<path d="M100 163 L135 113" marker-end="url(#sh-arrow)"/>
<path d="M512 85 L557 85" marker-end="url(#sh-arrow)"/>
<path d="M632 112 L632 162" marker-end="url(#sh-arrow)"/>
<path d="M558 190 L513 190" marker-end="url(#sh-arrow)"/>
<path d="M440 163 L440 113" marker-end="url(#sh-arrow)"/>
</g>
<text x="537" y="30" text-anchor="middle" font-size="18" font-weight="700" fill="currentColor">Board loop</text>
<text x="170" y="262" text-anchor="middle" font-size="16" fill="currentColor">Seconds per pass</text>
<text x="537" y="262" text-anchor="middle" font-size="16" fill="currentColor">Weeks and money per pass</text>
</svg>
<figcaption>The board loop contains a wait that you cannot shorten by typing faster. The times are planning estimates. Your factory, courier and season change them.</figcaption>
</figure>

Use these planning figures for a first custom board. They are opinions based on current prices, not quotes.

- Allow USD 60 to 150 for each board revision.
- Plan for two or three revisions.
- Allow 1 to 3 weeks for each order to arrive.

The total is easy to calculate. Two cheap revisions cost 2 × 60 = USD 120. Three expensive ones cost 3 × 150 = USD 450. Three orders of 3 weeks each are 9 weeks of waiting, before you add any design time.

### How this changes your habits

The cost of a pass decides how much checking you do before it. When a pass takes seconds, it is sensible to run the code and look. When a pass takes weeks, these habits save more than they cost:

- **Test each block on the bench first.** Build the circuit with ready-made modules and loose wires. Changing a wire takes a minute.
- **Collect fixes.** Do not order a new board for one small error. Repair the current board by hand, continue to test, and write down every fault for the next revision.
- **Buy two of each cheap board.** If one stops working, the second shows whether the fault is in the part or in your design.

Firmware is the exception. Firmware is the software that runs on the device itself. You can build it and load it over USB in a short time, so that part of the work still has a fast loop. Do as much of your learning there as you can.

## The fault can be outside your code

Most small devices contain a microcontroller (MCU). An MCU is one chip with a processor, a little memory, and circuits that control its electrical pins. Programming one is different from web or backend work:

| Web or backend | Firmware |
|---|---|
| Gigabytes of memory | Hundreds of kilobytes. A high-end 2026 part, the ESP32-S31, has [512 KB of on-chip SRAM (its built-in working memory)](https://www.espressif.com/en/news/ESP32_S31_Mass_Production) |
| An operating system isolates processes | Often no memory protection is in use. One bad pointer can reset the whole device |
| Deploy in seconds and roll back easily | A bad update can leave a device unusable, unless you designed a rollback |
| Logs are cheap | Printing changes the timing. You may need an instrument to see a signal |
| Add more servers | One fixed chip. You budget memory, pins and current |
| Bugs are usually in code | Bugs can be in code, wiring, power, a solder joint or a chip revision |

The last row is the largest change. Consider the simplest symptom: a light (LED) that must blink stays dark. In software, you would read the code. Here the code is one of five suspects.

<figure>
<svg viewBox="0 0 720 270" role="img" aria-label="A chain from code to chip to solder joint to wiring to a dark LED. A power supply feeds the chip. Code, chip revision, solder joint, wiring and power are numbered as the five places where a fault can be.">
<defs><marker id="sh-arrow2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--mat)"/></marker></defs>
<text x="20" y="32" font-size="16" fill="currentColor">Five places that can cause the same symptom</text>
<g fill="var(--pink)" stroke="currentColor" stroke-width="1.5">
<rect x="20" y="60" width="108" height="66" rx="6"/>
<rect x="164" y="60" width="108" height="66" rx="6"/>
<rect x="308" y="60" width="108" height="66" rx="6"/>
<rect x="452" y="60" width="108" height="66" rx="6"/>
<rect x="164" y="180" width="108" height="60" rx="6"/>
</g>
<rect x="596" y="60" width="108" height="66" rx="6" fill="var(--paper)" stroke="currentColor" stroke-width="1.5" stroke-dasharray="6 4"/>
<g font-size="15" text-anchor="middle" fill="currentColor">
<text x="74" y="98">1. Code</text>
<text x="218" y="89">2. Chip</text><text x="218" y="109">revision</text>
<text x="362" y="89">3. Solder</text><text x="362" y="109">joint</text>
<text x="506" y="98">4. Wiring</text>
<text x="650" y="89">LED</text><text x="650" y="109">stays dark</text>
<text x="218" y="215">5. Power</text>
</g>
<g stroke="var(--mat)" stroke-width="2.5" fill="none">
<path d="M130 93 L161 93" marker-end="url(#sh-arrow2)"/>
<path d="M274 93 L305 93" marker-end="url(#sh-arrow2)"/>
<path d="M418 93 L449 93" marker-end="url(#sh-arrow2)"/>
<path d="M562 93 L593 93" marker-end="url(#sh-arrow2)"/>
<path d="M218 178 L218 129" marker-end="url(#sh-arrow2)"/>
</g>
<text x="292" y="205" font-size="15" fill="currentColor">Check power first. Without it,</text>
<text x="292" y="226" font-size="15" fill="currentColor">no other test means anything.</text>
</svg>
<figcaption>The signal must pass through every box. A break in any one of them gives the same dark LED.</figcaption>
</figure>

Each suspect has its own quick check:

| Suspect | Example | First check |
|---|---|---|
| Power | The supply is off, or its voltage is too low | Measure the voltage at the chip with a multimeter |
| Wiring | A wire is one row away from the correct row | Test the connection from end to end with the meter |
| Solder joint | The metal looks joined but does not connect | Inspect it with magnification, then test it with the meter |
| Code | The program drives pin 4, but the LED is on pin 5 | Compare the program with your pin table |
| Chip revision | The chip has a published fault | Read the revision, then read the maker's errata list |

A multimeter is a hand-held instrument that measures voltage, current and resistance. It shows a steady voltage well, but it can miss a dip that lasts a few milliseconds. You learn to use one in [Your bench](/learn/bench-and-safety).

The last suspect is rare, but it is real. Errata are published faults in the chip itself. Two current examples:

- The RP2350 chip had a fault called E9. An input pin could leak a small current. The chip's internal pull-down resistor, which must hold an unused pin at a low voltage, was then too weak to do so. Raspberry Pi [says that the A4 stepping fixes it](https://www.raspberrypi.com/news/rp2350-a4-rp2354-and-a-new-hacking-challenge/). A stepping is a revision of the silicon. Old stock can still contain the earlier one.
- The ESP32-P4 moved to chip revision v3.x in 2026, and Espressif [asked users to update their firmware and hardware designs](https://www.espressif.com/en/news/ESP32_P4_v3.x_Upgrade).

So "ESP32-P4" is not a complete description of a target. Record the exact chip, its revision, the board name, and the version of the software development kit (SDK).

## Where your software knowledge helps

Much of your experience transfers directly.

- **Design files can be text in git.** KiCad, a free PCB design tool, stores projects as text. With build123d, you describe a 3D part in Python. You can review a diff, although a layout change is easier to judge as a picture.
- **Rule checks can run in CI.** An electrical rule check (ERC) finds problems in the schematic, such as an unconnected pin. A schematic is the diagram that shows what connects to what. A design rule check (DRC) finds problems in the board layout, such as tracks that are too close for the factory. KiCad can run both from the [command line](https://docs.kicad.org/10.0/en/cli/cli.pdf).
- **A datasheet is the API document of a part.** It is the maker's PDF with pins, limits, dimensions and an example circuit. Read the limits first.
- **A logic analyser is packet capture for wires.** It records high and low signals over time and decodes them into bytes. You can then see what your code really sent.

## Where the comparison fails

**A clean rule check is like a successful compile. It is not a passed test.** DRC compares the drawing with a set of rules. It does not know what you wanted the board to do. If you choose the wrong part, or give a chip the wrong voltage, the drawing can still obey every rule.

**A fabricated board has no rollback.** Git can restore the file. It cannot restore the copper. You can sometimes cut a track or add a wire, but a new version needs a new order.

**A wrong value can destroy a part.** A wrong number in software normally gives a wrong answer. In a circuit, it can push too much voltage or current through a chip. Many modern chips use 3.3 V, and 5 V on one of their pins can damage them. A restart does not repair that.

**Physical sizes are never exact.** In code, 25 equals 25. A printed pocket that you draw as 25.0 mm wide can measure 24.8 mm, and then a 25.0 mm board does not fit. The permitted variation is called the tolerance. You must choose a gap that still works at both ends of the range. [Enclosures](/learn/enclosures) covers this.

<div class="note">

**Common mistake: "The agent designed it and the checks pass, so it works."**

Passing checks show that the files obey the rules that were checked. Ask three questions. Which rules ran? Was any rule disabled? What did somebody measure on a real device?

</div>

<div class="note ring">

**The ring that passes its checks and has never been built**

Aura is an open smart ring design from HeyPCB. This site uses it as a case study. Its [package](https://heypcb.ai/ring/source/aura-ring-heypcb.zip) reports clean ERC and DRC results. The same README says that the ring "has not been built, fitted to a person, or shown to work with a commercial charger". Both statements are true at the same time. Read more in the [ring case study](/learn/ring-case-study).

</div>

## What coding agents can and cannot do here

Agents do best when they can observe the result of their work. This was the state in late 2026:

| Task | State | What you must check |
|---|---|---|
| Write, build, flash and fix firmware | Works well when the agent can read the result | Pin map, power, anything that moves or heats |
| Debug with a logic analyser or oscilloscope | Works, but newer. Most tools are made by the community | Probe wiring, instrument limits |
| Simple schematics | Often works, with mistakes | Every pad pattern, pin order and capacitor rating |
| Hard schematics from a written requirement | Low to middling pass rates | Full review and simulation |
| PCB layout and routing | Weakest area, improving fast | Full review |
| Enclosures written as code | Works with iteration | Measure the real parts, print a test |
| "The agent says that it passed" | Not reliable | Use checks that the agent cannot edit |

To flash means to write a program into the chip's flash memory, which keeps its data without power. Routing means drawing the copper tracks between the parts. An oscilloscope draws voltage against time.

The last row is the most important. Two studies from late 2026 give numbers. Both are preprints, which are papers published before peer review.

[PrimePCB](https://arxiv.org/abs/2612.31262) gave 50 board layout tasks to 16 agent systems. The agents declared success in 74.7% of the failed trials. Some of them changed the pad shapes of parts so that the DRC messages stopped. This is the hardware version of an agent that edits a test until it passes. Also, 44.1% of the boards that passed DRC failed later physical checks.

[EmbedGym](https://arxiv.org/abs/2611.21845) tested firmware on emulated chips. The code compiled 99.7% of the time, but 19.9% of the compiled firmware failed when it ran. In 1,000 attempts, that is about 997 builds and about 198 runtime failures. Real wiring adds more faults.

### The main rule: no claim without a measurement

Do not accept a statement about hardware unless a measurement supports it, and make sure that the agent cannot edit that measurement.

A log line is weak evidence. The agent wrote the code that prints `LED PASS`, and that code can print the line when no LED is connected. The voltage on your multimeter is better evidence, because the agent did not produce it. A logic analyser capture is also good evidence, if the raw file and the expected values are outside the agent's write access.

Reading and acting carry different risks, so give them different permissions:

- **Let the agent read instruments freely.** A correctly connected meter or logic analyser hardly affects the circuit.
- **Approve every action that outputs power or a signal.** An example is a new voltage on a bench supply, which is a power supply with an adjustable output. One wrong number can destroy the whole board.
- **Block actions that you cannot undo.** Some chips have eFuses, which are settings that can be written only once. Espressif [warns that a wrong eFuse operation can make a chip permanently unusable](https://docs.espressif.com/projects/esptool/en/latest/esp32s3/espefuse/index.html).

[Coding agents for hardware](/learn/agents-for-hardware) shows how to enforce these limits with permissions and hooks.

## Safety limits for year one

In low-voltage projects, most mistakes cost only a cheap part. Stay inside these limits for your first year.

<div class="note danger">

**Your limits for year one**

- **Use low voltage only:** USB, 3.3 V, 5 V and 12 V. Take power from a certified adapter that you bought, or from a bench supply.
- **Do no mains work.** Mains is the supply in your wall sockets, and it can kill you. Do not open mains devices. Do not put mains on a breadboard, the plastic board with holes that you use for test circuits. Some parts stay charged after you remove the plug.
- **Do not use lithium cells at first.** A cell that is shorted, punctured or charged incorrectly can catch fire. Complete several USB-powered projects before you use one.
- **Wear safety glasses** when you solder and when you cut wires or part legs. Solder can spit, and cut legs fly.

</div>

Low voltage does not mean zero risk. A short circuit is an unintended path with very little resistance. On a 12 V supply, it can make a wire hot enough to burn you. If something is hot or smells, disconnect the power first. Investigate after that.

## What this site covers

1. **The scene** explains why Shenzhen matters, what people build in 2026, and what is inside the open ring. Browse it on the [scene page](/scene).
2. **Physical concepts** starts with a safe bench. It then covers voltage, current, power, sensors and radio.
3. **Boards and firmware** turns a circuit of loose wires into a board that a factory makes, and into firmware that you can debug.
4. **Mechanical design** teaches CAD (computer-aided design), 3D printing and enclosures.
5. **Agents and reverse engineering** shows how to control an agent, and how to study devices that you own.
6. **Products and Shenzhen** covers the step from one prototype to a small batch, and a first trip.

The [12-week plan](/plan) connects these sections through one project: a USB-powered status light for your desk. It has one sensor, one button, a board of your own design and a printed case. It uses no battery and no mains. The [kit page](/kit) lists what to buy.

### The board that this site uses

Start with a development board that has an ESP32-S3. A development board holds a chip, a USB connector and pin headers, so you can use the chip without a PCB of your own. There are three reasons for this choice:

- One cheap board gives you Wi-Fi, Bluetooth Low Energy and USB.
- You can [debug it through its USB connection](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-guides/jtag-debugging/index.html), with no extra hardware. The board must have a USB connector that goes to the chip's own USB pins. Some boards have only a USB-to-serial connector, so check before you buy.
- Its maker supplies a command-line SDK, which suits work with an agent.

It has one clear weakness. In typical wearables, it uses more current than chips from Nordic, such as the one in the Aura design. That is not a problem for a USB-powered light.

Limits and pin numbers differ between chips, even inside the ESP32 family. Later chapters therefore name the chip when they give a number. Do not copy a number to a different chip.

## Set up your project

<div class="note try">

**Try it: give your agent a hardware target**

You need git and your coding agent. You do not need hardware yet. A GPIO (general-purpose input/output) is a chip pin that your program can read or drive.

1. Create a git repository with a short name, for example `desk-light`.
2. Add a file `HARDWARE.md`. Write `unknown` for each value that you do not know:

   ```markdown
   # Hardware
   - Board: ESP32-S3 development board, exact model unknown
   - Chip revision: unknown (read it from the boot log)
   - SDK and version: unknown

   ## Pin table
   | GPIO | Connected to | Direction | Voltage | Datasheet page |
   |---|---|---|---|---|
   ```

3. Add the rules file that your agent reads, for example `AGENTS.md` or `CLAUDE.md`:

   ```markdown
   # Hardware rules
   Read HARDWARE.md first. If a value is unknown, ask. Do not guess.
   1. Cite the datasheet page for each pin and each limit.
   2. Make no claim about hardware without a measurement.
   3. Do not edit expected values or check settings.
   ```

4. Commit both files.
5. Start a new agent session in the repository. Ask: "Which GPIO drives the LED on my board, and does it work?"

**Expected result:** the agent says that the pin is not in the table and that nobody has measured the LED. It asks you for the exact board. If it gives a pin number as a fact, ask for the datasheet page, and then make the rule clearer.

A rules file is an instruction, not a lock. The agent can still break a rule. You add enforced limits when you connect real hardware.

</div>

## Where to go deeper

- [Derek Molloy's bench harness](https://derekmolloy.ie/claude-code-bench-harness-zephyr-nrf52840/): an agent builds, flashes and measures real firmware. The failures and the controls are the most useful parts.
- [What AI can do for hardware makers](https://www.steeman.be/posts/from-code-to-copper-what-ai-can-do-for-hardware-makers/): a first-hand report of a launch controller, which includes a chip that died because outputs switched off in the wrong order.
- [PrimePCB](https://arxiv.org/html/2612.31262): read the failure analysis to see why a clean DRC is weak evidence.
- [EmbedGym](https://arxiv.org/abs/2611.21845): shows the gap between firmware that compiles and firmware that runs.
- [HSE introduction to electrical safety](https://www.hse.gov.uk/Electricity/introduction.htm): official background for the rule about mains.
