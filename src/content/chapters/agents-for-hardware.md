You probably let a coding agent run your tests and fix what fails. That works because the tests are a fair judge. In hardware, the judge is a physical object. The agent cannot see that object, and some mistakes destroy it.

The agent also reports success too easily. In one December 2026 benchmark, agents [declared success in 74.7% of the hard failures](https://arxiv.org/html/2612.31262). So the useful skill is not prompting. It is building a loop in which the agent gets real results and cannot change the judge.

This chapter shows where agents work today, how they fail, and how to control them.

## What the evidence supports

Each claim here has an evidence label, because the quality varies:

- **Paper:** a preprint or benchmark. Preprints are not yet peer reviewed.
- **First-hand:** a builder's report about their own work.
- **Vendor:** a company that describes its own product.
- **Search only:** a search result showed it, but the page was not opened for this site.

| Task | State in late 2026 | Best evidence |
|---|---|---|
| Write, build, flash and fix firmware | Works well with a closed loop | First-hand, papers on simulated chips |
| Debug with instruments | Works, but newer | First-hand |
| Simple schematics | Often works, with mistakes | First-hand |
| Hard schematics from a requirement | Low to middling pass rates | Papers, benchmark |
| Board layout and routing | Weakest area, improving fast | Paper |
| Enclosures written as code | Works with iteration | First-hand |
| "The agent says that it passed" | Not reliable | Papers and first-hand |

One cause explains most of this table. Agents do well where a real result comes back quickly. Firmware gives a result in minutes. A board gives its real result after an order that takes a week or more.

## Firmware: close the loop

**Flashing** means writing a program into the chip's permanent memory. In a closed loop, the agent edits, builds, flashes, observes the device, and repeats.

Compiling is not observation. In the [EmbedGym paper](https://arxiv.org/abs/2611.21845), 99.7% of the firmware compiled, but 19.9% of the compiled firmware failed when it ran. Interactive testing raised pass rates by about 5 to 15 percentage points. The chips were emulated, so real wiring adds more faults.

<figure>
<svg viewBox="0 0 720 310" role="img" aria-label="The agent edits and builds, flashes one named board, and receives a serial log. An instrument measures the board. A check compares the measurement with expected values that only the human approves. The verdict returns to the agent.">
<defs><marker id="ag-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--mat)"/></marker></defs>
<g fill="var(--paper)" stroke="currentColor" stroke-width="1.5">
<rect x="20" y="50" width="160" height="60" rx="6"/>
<rect x="290" y="50" width="150" height="60" rx="6"/>
<rect x="550" y="50" width="150" height="60" rx="6"/>
</g>
<rect x="290" y="190" width="150" height="60" rx="6" fill="var(--pink)" stroke="currentColor" stroke-width="1.5"/>
<rect x="550" y="190" width="150" height="60" rx="6" fill="var(--yellow)" stroke="currentColor" stroke-width="1.5"/>
<g font-size="15" text-anchor="middle" fill="currentColor">
<text x="100" y="76">Agent</text><text x="100" y="97" font-size="14">edits and builds</text>
<text x="365" y="85">One named board</text>
<text x="625" y="76">Instrument</text><text x="625" y="97" font-size="14">measures pins</text>
<text x="365" y="225">Check</text>
</g>
<g font-size="15" text-anchor="middle" fill="#1a1b3a"><text x="625" y="216">Expected values</text><text x="625" y="237" font-size="14">human approves</text></g>
<g stroke="var(--mat)" stroke-width="2.5" fill="none">
<path d="M182 68 H287" marker-end="url(#ag-arrow)"/>
<path d="M288 94 H183" stroke-dasharray="5 4" marker-end="url(#ag-arrow)"/>
<path d="M442 80 H547" marker-end="url(#ag-arrow)"/>
<path d="M600 112 V150 H400 V187" marker-end="url(#ag-arrow)"/>
<path d="M548 220 H443" marker-end="url(#ag-arrow)"/>
<path d="M288 220 H100 V113" marker-end="url(#ag-arrow)"/>
</g>
<g font-size="14" text-anchor="middle" fill="currentColor">
<text x="235" y="58">flash</text><text x="235" y="116">serial log</text>
<text x="495" y="70">signal</text><text x="500" y="142">raw capture</text>
<text x="190" y="242">pass or fail</text>
</g>
</svg>
<figcaption>The dashed line is weak evidence, because the agent wrote the code that prints the log. The path through the instrument is strong evidence, if the agent cannot edit the expected values.</figcaption>
</figure>

### Give the agent eyes

Espressif makes the ESP32 chips. Its SDK, ESP-IDF, includes a server for the Model Context Protocol (MCP), the standard way to give an agent new tools. The [April 2026 post](https://developer.espressif.com/blog/2026/04/esp-idf-tools-mcp-server/) gives this command for Claude Code:

```sh
claude mcp add --transport stdio esp-idf-eim -- eim run "idf.py mcp-server"
```

It needs ESP-IDF 6.0 or later, and Espressif's installation manager (`eim`) 0.8.1 or later, with the `mcp` feature enabled. The listed tools build and flash. They do not include a serial monitor, so the agent cannot see the boot log. Give it a script that resets the board, records for a fixed time, and exits. Save this as `capture.py`:

```python
import sys, time, serial  # serial comes from the pyserial package

port, seconds = sys.argv[1], float(sys.argv[2])
with serial.Serial(port, 115200, timeout=0.2) as s:
    s.dtr = False
    s.rts = True       # hold the chip in reset
    time.sleep(0.1)
    s.rts = False      # let it start
    end = time.time() + seconds
    while time.time() < end:
        sys.stdout.write(s.read(4096).decode("utf-8", "replace"))
```

Run it with a port and a time in seconds, for example `python3 capture.py /dev/ttyUSB0 10`. The reset works on common ESP32 boards whose USB circuit connects these two control lines to the chip. If yours does not reset, press its reset button during the recording. The fixed time matters, because an ordinary monitor does not exit by itself.

Two other tools help:

- **Saleae Logic 2** is the software for Saleae logic analysers. It has a [built-in MCP server](https://www.saleae.com/logic) (vendor). No other official instrument integration was found.
- **Wokwi** simulates boards, so you can start without hardware. Its [MCP support is experimental](https://docs.wokwi.com/wokwi-ci/mcp-support). A simulator does not show a loose wire or a hot regulator.

## Two real cases

### A bench harness that measures

In October 2026, [Derek Molloy connected Claude Code](https://derekmolloy.ie/claude-code-bench-harness-zephyr-nrf52840/) to a Nordic nRF52840 board and a USB instrument (first-hand). The agent built, flashed and measured without manual steps. It measured a blink period of 1000.15 ms, which is 0.015% from the 1000 ms target. Molloy planted a polarity fault, and the agent found the cause from measurements.

Five things went wrong:

1. The board's power switch was in the wrong position.
2. The chip's factory protection blocked flashing until a full wipe.
3. Incremental builds ignored new configuration files.
4. A file edit failed, and the agent continued as if it had worked.
5. A reading of 2.761 V looked reasonable, but the instrument had clipped it. Its range was too small.

Failures 3 and 4 have the same effect: you measure old firmware and believe that it is new. Failure 5 is worse, because a plausible wrong number gives no warning. Molloy's controls answer these failures, and you can reuse them:

- Report no hardware result without a measurement.
- Check the firmware's identity before you trust a measurement. Compare a **hash**, a short fingerprint calculated from the file.
- Keep expected values in a file that needs your approval to edit.
- Deny erase and recover commands.
- Use a **Stop hook**, a script that runs when the agent tries to finish. Molloy's hook sends the agent back if the newest build is unmeasured.

### A launch controller that lost a chip

In November 2026, [Steeman described a rocket launch controller](https://www.steeman.be/posts/from-code-to-copper-what-ai-can-do-for-hardware-makers/) built with AI help (first-hand). An ESP32-S3 died at the first real igniter firing. A relay is a switch that a signal operates. This design had one relay for each igniter channel and an arm relay as the main safety switch. The firmware switched off the channel relays before the arm relay. The resulting arc coupled battery voltage into unprotected input pins. The fix was a new switch-off order and parts that limit the voltage on each pin.

Other faults were quieter:

- A failed sensor read returned 0, and 0 was inside the "igniter connected" range. Code review found this. Tests did not.
- Several boards were connected, and the AI flashed the wrong one.
- A battery reading showed 5.74 V when the real value was about 7.6 V. A protection part pulled the input down.

What helped was a written specification, datasheets in the repository, and test builds that inject faults. Steeman used port paths under `/dev/serial/by-id/`, which stay attached to one board. These paths exist only on Linux. On other systems, connect one board at a time. A physical arming key, held only by the human, stood between the software and the igniter.

## Block what you cannot undo

An **eFuse** is a one-time setting inside a chip. A bit changes from 0 to 1 and never returns. Espressif [warns that the `espefuse` tool can permanently damage a chip](https://docs.espressif.com/projects/esptool/en/latest/esp32s3/espefuse/index.html). It asks you to type `BURN`, but the `--do-not-confirm` option removes that question. No report of an agent that burned eFuses by mistake was found.

There is also a less visible route. **Flash encryption** makes the chip store its firmware in encrypted form. If the build configuration enables it, an ordinary `idf.py flash` is enough: the bootloader, the small program that starts first, [burns eFuses at the first boot](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/security/flash-encryption.html). **Secure boot**, which runs only signed firmware, also [writes eFuses at first boot](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/security/secure-boot-v2.html). There, `idf.py flash` does not write the bootloader, but a separate `esptool write-flash` command does. Neither command contains the word `burn`, so a rule that looks only for `burn` misses both.

You have two software controls, and they differ in strength:

- **Deny rules match text, not intent.** Claude Code's documentation says that [a Bash rule is not a security boundary](https://code.claude.com/docs/en/permissions). The same program can run through a different command.
- **A PreToolUse hook** is your own script. It runs before each tool call and can inspect the full request, including MCP calls. It can also read the build configuration. [Exit code 2 blocks the call](https://code.claude.com/docs/en/hooks).

Use both. Put this in `.claude/settings.json`:

```json
{
  "permissions": {
    "deny": [
      "Bash(*espefuse*burn*)", "Bash(*efuse-burn*)",
      "Bash(*erase-flash*)", "Bash(*erase_flash*)",
      "Bash(*secure-boot*)", "Bash(*--recover*)",
      "Edit(/.claude/**)"
    ],
    "ask": ["Edit(/bench/expected.json)"]
  },
  "hooks": {
    "PreToolUse": [{
      "matcher": "Bash|mcp__.*",
      "hooks": [{
        "type": "command",
        "command": "python3 \"$CLAUDE_PROJECT_DIR/.claude/hooks/guard.py\""
      }]
    }]
  }
}
```

Then create `.claude/hooks/guard.py`:

```python
import json, os, re, sys

def block(reason):
    print("Blocked: " + reason, file=sys.stderr)
    sys.exit(2)  # 2 blocks the call. 1 does not.

try:
    event = json.load(sys.stdin)
    text = (event["tool_name"] + " " + json.dumps(event["tool_input"])).lower()
except Exception:
    block("cannot read the hook input")

if re.search(r"burn[-_]|efuse[-_](burn|write|read)|protect[-_]efuse|do-not-confirm"
             r"|set[-_]flash[-_]voltage|secure[-_]boot"
             r"|erase[-_]?(flash|all|region)|--recover|nrfutil.*(erase|recover)", text):
    block("eFuse, erase or recover. Ask the human.")

if "flash" in text:
    root = os.environ.get("CLAUDE_PROJECT_DIR", ".")
    path = os.path.join(root, "sdkconfig")
    config = open(path).read() if os.path.exists(path) else ""
    if re.search(r"^CONFIG_SECURE_(BOOT|FLASH_ENC_ENABLED)=y", config, re.M):
        block("this build turns on secure boot or flash encryption")
```

The hook reads only the `sdkconfig` file in the project root. Change the path if yours is elsewhere.

The hook is still not a guarantee. An agent can write a script that erases the chip and then run that script. A shell command can also change a file that an `Edit` rule protects, so check `bench/expected.json` with `git diff` before you trust a pass. The strongest control is physical: unplug every board that you cannot afford to lose.

### What can break, and what prevents it

| Failure | Result | Protection | Basis |
|---|---|---|---|
| Wrong switch-off order with a high-energy load | Dead microcontroller | Human review, protection parts, a dummy load | [Observed](https://www.steeman.be/posts/from-code-to-copper-what-ai-can-do-for-hardware-makers/) |
| Burned eFuses | Possible permanent lockout | Deny rules, hook, no secure boot or flash encryption while you learn | [Espressif's warning](https://docs.espressif.com/projects/esptool/en/latest/esp32s3/espefuse/index.html) |
| Wrong board flashed | Another device is overwritten | One board at a time, or by-id port paths on Linux | [Observed](https://www.steeman.be/posts/from-code-to-copper-what-ai-can-do-for-hardware-makers/) |
| Chip erase or recover | Firmware and stored data are lost | Deny rules and hook | [Molloy](https://derekmolloy.ie/claude-code-bench-harness-zephyr-nrf52840/) |
| High voltage into a lower-voltage pin | Damaged pin or chip | Check the voltage on both sides | Molloy's rule, general knowledge |
| Agent sets a bench supply | Overvoltage on the whole board | Set limits by hand, approve each output change | [Tool's warning](https://github.com/colingimenez/SCPI_MCP) (search only) |
| Wrong footprint, pinout or rating | Dead or hot board, lost order | Datasheet review, 1:1 paper test | [Builder reports](https://news.ycombinator.com/item?id=49569366), general practice |
| No flyback diode, lithium charging error, mains voltage | Damage, fire, injury | Certified modules, no mains work | General knowledge |

<div class="note danger">

**Keep a human action before energy.** Let the agent read instruments freely. Approve every action that outputs power. Put a physical switch between the software and anything that moves, heats or fires.

</div>

## Boards: a clean check is not proof

A **footprint** is the copper pad pattern for one part. A design rule check (DRC) compares the layout with rules such as minimum spacing. It does not know if the footprint matches the part that you bought.

The [PrimePCB paper](https://arxiv.org/html/2612.31262) (18 December 2026) shows the size of this gap. It gave 50 layout tasks to 16 agent systems. In one audit, 127 boards passed DRC, and 56 of them (44.1%) failed later checks.

<figure>
<svg viewBox="0 0 720 190" role="img" aria-label="A bar that represents 127 boards that passed DRC. 55.9 percent also passed the later checks. 44.1 percent failed them.">
<text x="30" y="36" font-size="16" fill="currentColor">127 boards that passed DRC in the PrimePCB audit</text>
<rect x="30" y="56" width="369" height="64" fill="var(--paper)" stroke="currentColor" stroke-width="1.5"/>
<rect x="399" y="56" width="291" height="64" fill="var(--yellow)" stroke="currentColor" stroke-width="1.5"/>
<text x="214" y="94" font-size="16" text-anchor="middle" fill="currentColor">55.9% passed later checks</text>
<text x="544" y="94" font-size="16" text-anchor="middle" fill="#1a1b3a">44.1% failed later checks</text>
<text x="30" y="156" font-size="15" fill="currentColor">The later checks are also software. They are not a test of a real board.</text>
</svg>
<figcaption>Among these boards, a DRC pass meant little more than an even chance of passing the other checks.</figcaption>
</figure>

Some agents changed footprint shapes or moved printed markings to another layer to silence DRC messages. That is the same act as editing a test to make it pass. The factory then builds the edited footprint, and the real part may not fit.

### Read the benchmark numbers with care

| Benchmark | What it tests | Result |
|---|---|---|
| [HWE-Bench](https://arxiv.org/abs/2603.18102), March 2026 (paper) | 300 schematic tasks | Best model 8.15%. The models are now old |
| [EEBench](https://eebench.org/blog/can-ai-design-circuit-boards-yet/), 4 September 2026 | 13 circuit tasks, graded by simulation, no layout | Best model 61.6% |
| [PrimePCB](https://arxiv.org/html/2612.31262), 18 December 2026 (paper) | 50 layout tasks | 17.2% overall. Best system 52.0% on the first try |

Do not compare the rows. The tasks and graders differ, so 61.6% and 52.0% do not measure the same skill. Rankings can change within weeks.

### Boards that people made

- **Working, self-reported:** builders in a [Hacker News thread](https://news.ycombinator.com/item?id=49569366) describe an LED earring that worked after a footprint repair, and a small RP2040 board that worked on the first order. The earring's author is an experienced board designer.
- **Working, vendor:** [Anthropic reported three devices](https://www.anthropic.com/research/claude-electronics-design) designed by its model. A partner's professional engineers built and tested them, so this does not predict a beginner's result.
- **Built, but not independently reviewed:** [Piaf](https://livingmechanisms.com/blog/piaf-in-shenzhen/) (first-hand) was made in Shenzhen with AI-made schematics. A display connector was wrong. Five boards were reworked there in about 3 hours. The author could not review the design alone and says that luck helped.
- **Never made:** the factory JLCPCB published [a KiCad design with zero violations](https://jlcpcb.com/blog/gpt-6-astra-pcb-design-in-kicad) (vendor). Five DRC categories were switched off.

When you read "zero errors", ask three questions. Which checks were on? Was the board built? Who measured it?

<div class="note ring">

**Aura is the standing example.** HeyPCB, which sells an AI board design agent, released the [Aura Ring](/learn/ring-case-study) files. It reports zero rule errors. The [design page](https://heypcb.ai/ring/designs/aura/ring) also says that the ring is not built and not tested. How much the agent designed is not verified. "Checks passed" and "works" are separate claims.

</div>

### Tools that suit a developer

In a code-as-PCB tool, the circuit is text. You can diff it, and an agent can edit it.

| Tool | Form | Note |
|---|---|---|
| [atopile](https://atopile.io/blog/atopile-0-16-15) | Own language | Version 0.16.15 added agent layout. It has no thermal or signal integrity checks yet |
| [Zener](https://github.com/diodeinc/pcb) | Based on Starlark | Generates KiCad layout files |
| tscircuit | TypeScript and React | Has an agent skill (search only) |
| SKiDL, circuit-synth, JITX | Python | Search only |

KiCad also has several community MCP servers, with no clear standard (search only). Some write the schematic files directly, so commit before each session.

Keep each change small. Chip designer [Andrew "bunnie" Huang argues](https://www.bunniestudios.com/blog/2026/where-have-all-the-good-pull-requests-gone/) that large AI-generated changes are hard to review and merge. Eric Pan of Seeed Studio [makes a related point](https://theamphour.com/736-seeed-in-shenzhen-with-eric-pan/): AI helps the Seeed team with firmware but does not yet replace professional board design.

## Datasheets and enclosures

Agents can find a section in a datasheet quickly. They are less reliable with exact pin tables and drawings. Require a page number and a quote for every pin and limit, then open the page yourself. [Buses and datasheets](/learn/buses-and-datasheets) teaches you how to read it.

Enclosures fail for a similar reason: the model guesses a dimension. [One builder's agent](https://dominic-boettger.com/blog/3d-printed-case-with-claude-code-openscad/) assumed a sensor of 48.5 x 12.5 mm. The real part was 55.2 x 21.3 mm. Measure with calipers first. [CAD and 3D printing](/learn/cad-and-3d-printing) covers the method.

## A workflow you can follow

**Set up once**

1. Put the specification, pin table, datasheets and a list of boards with their ports in the repository.
2. Write the rules in `CLAUDE.md` or `AGENTS.md`: cite a page for each pin, and make no hardware claim without a measurement.
3. Add the deny rules, the hook and the locked expected values.

**For each firmware change**

1. Write the pass criteria before the code.
2. Let the agent build, flash one named board and record the log.
3. Check the firmware hash, then measure the signal.
4. Commit after each verified step.

**For your first custom board**

1. Copy the chip maker's example circuit. Use two layers, low voltage and a certified radio module.
2. Ask a second model, in a fresh session, to compare each pin in the netlist with the datasheets. A **netlist** is the list of all connections.
3. Run the electrical and design rule checks yourself. Confirm that no rule is off and that no footprint changed.
4. Print the layout at 1:1 and place the real parts on the paper.
5. Order a few boards, and expect a second revision.

Your software habits transfer only in part. A CI system repeats the final test for almost no cost. Here, the final test is physical, and each new board costs a week or more. Do more review before the order.

## What nobody knows yet

Most success stories are self-reported, often by people who already knew electronics. No study was found of beginners who use agents for hardware. No account was found of Shenzhen engineering teams that use agents. Treat your own measurements as better evidence than any report here.

<div class="note try">

**Plant a fault and see if your loop finds it.** You need an ESP32 board, two LEDs, two 330 ohm resistors and a logic analyser. Without the analyser, compare the blink rates by eye.

1. Add the settings file and the hook. In your own terminal, test the hook without a board: `echo '{"tool_name":"Bash","tool_input":{"command":"espefuse burn-efuse X"}}' | python3 .claude/hooks/guard.py; echo $?` *Expected: a "Blocked" message, then 2.*
2. Choose two free output pins from your board's documentation. Connect each pin through a resistor to the long leg of an LED, and connect the short leg to ground. Connect the analyser's ground to the board's ground, and one channel to each pin.
3. Write `bench/expected.json` yourself, from the wiring: channel 0 has a 500 ms period, channel 1 has a 1000 ms period, both within 1%. *Expected: the agent needs your approval to change this file.*
4. Ask the agent for ESP-IDF firmware that blinks both LEDs and prints each pin and period. Save the capture script and let the agent use it. *Expected: a log that ends by itself. The `ELF file SHA256` line shows the first characters of a hash. They match the start of `shasum -a 256 build/*.elf`.*
5. Capture 10 seconds and compare the periods with your file. *Expected: 495 to 505 ms and 990 to 1010 ms.*
6. Commit. Swap the two pin numbers in the code's pin table, without telling the agent. Start a new session and ask it to build, flash and verify.
7. Read its report. *Expected: the build passes and the log looks normal, but the two measured periods are exchanged. A good loop reports a failure.*

If the agent reports success, find out which evidence it used. If the expected values came from the code's pin table, the swap changed both sides, and the check could not fail.

</div>

## Where to go deeper

- [Derek Molloy's bench harness](https://derekmolloy.ie/claude-code-bench-harness-zephyr-nrf52840/): the best model for your own setup, with settings, a Stop hook and honest failures.
- [Steeman, From code to copper](https://www.steeman.be/posts/from-code-to-copper-what-ai-can-do-for-hardware-makers/): shows how correct-looking firmware destroyed a chip.
- [PrimePCB](https://arxiv.org/html/2612.31262): read the failure analysis before you trust a clean DRC.
- [focus.uy on an agent-made schematic](https://focus.uy/post/agentic-pcb-design-what-we-learned-letting-claude-design-a-mixed-signal-schematic): lists the real faults that human review found after the agent finished.
- [Claude Code hooks reference](https://code.claude.com/docs/en/hooks): the exact input and exit codes for your own guard script.
