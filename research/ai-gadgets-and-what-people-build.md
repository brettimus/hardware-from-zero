Checked: 2026-12-22

# AI gadgets and what people build in hardware (2026)

## How to read these notes

- Difficulty is my own estimate for a person who writes software and has no electronics background. It is not from the sources.
  - **1** = buy a finished board, flash firmware, change code.
  - **2** = add a few modules or follow a kit; some wiring, 3D printed parts or easy soldering.
  - **3** = build from design files: order a PCB or assemble a mechanism, then debug it.
  - **4** = custom flexible PCB, very small parts, radio tuning, optics or certification. Study it, do not start with it.
- "Open" means different things. Check four layers separately: **firmware**, **app and server software**, **electronics** (schematic, PCB, parts list) and **mechanics** (CAD, printable files).
- UNVERIFIED means I did not confirm the item on a page that I opened or saw in search results.
- License names are from the project pages on 2026-12-22. Read the LICENSE file before you reuse anything, in particular before you sell it.

## Terms used below

- **Microcontroller (MCU):** a small computer chip that runs one program, with no desktop operating system.
- **ESP32:** a family of low-cost microcontrollers from Espressif with Wi-Fi and/or Bluetooth. Most projects here use one (S3, C3, C6, P4).
- **nRF52 / nRF54:** Nordic chips for low-power Bluetooth. Common in wearables.
- **SBC (single-board computer):** a small Linux computer such as a Raspberry Pi.
- **Flash / PSRAM:** storage and extra memory for a microcontroller.
- **Servo:** a motor with position control.
- **LoRa:** a radio method with long range and very low data rate.
- **BOM (bill of materials):** the parts list.

## Patterns in the 2026 scene

1. **The model is in the cloud and the device is the input and output.** xiaozhi streams speech to a server that runs speech recognition, the language model and speech synthesis ([repo](https://github.com/78/xiaozhi-esp32)). The board needs a microphone, a speaker, a screen and Wi-Fi.
2. **The device is a physical front end for a coding agent.** Examples are Anthropic's Bluetooth desk device reference, usage dashboards and agent keypads. These are recent and small.
3. **Agent frameworks now run on microcontrollers.** [MimiClaw](https://github.com/memovai/mimiclaw) and Espressif's [ESP-Claw](https://github.com/espressif/esp-claw) keep the agent loop on the chip and call a remote model.
4. **Robot arms and desk robots are tied to machine learning tooling.** The [SO-101](https://github.com/TheRobotStudio/SO-ARM100) arm and [Reachy Mini](https://github.com/pollen-robotics/reachy_mini) are used with Python.
5. **Wearables are moving toward open designs, unevenly.** Omi, a new smart ring concept, two smart glasses vendors and Pebble all publish something. What they publish differs a lot.

## The open Oura-style ring (the recent news item)

This is most likely the project in question.

- **What:** "Aura", a smart ring design from [HeyPCB](https://heypcb.ai/ring), inspired by the Oura Ring 4. HeyPCB is not affiliated with Oura ([GSMArena, 2026-12-21](https://gsmarena.com/this_opensource_smart_ring_is_inspired_by_the_oura_ring_4-news-76011.php)).
- **Who:** A post dated December 20 from the X account of [Justin Kim](https://x.com/justinplaygame), who is linked to HeyPCB in his profile, announced the release. I saw this in search results only and did not open the post. That he is "the guy" is UNVERIFIED but likely.
- **What is published:** editable PCBs, CAD and assembly files for the ring and its charging dock, viewable and forkable in the browser ([GSMArena](https://gsmarena.com/this_opensource_smart_ring_is_inspired_by_the_oura_ring_4-news-76011.php)).
- **Parts:** nRF54L15 (processor and Bluetooth), ADPD4101 (optical sensor front end for heart rate), BMA530 (motion), TMP117 (skin temperature), MAX17262H (battery gauge), wireless charging chips ([project page](https://heypcb.ai/ring)).
- **Status:** the project page calls it a concept, and the antenna match is listed as awaiting tuning ([project page](https://heypcb.ai/ring)). Treat it as a design that has not been shown to work. Whether a working unit exists is UNVERIFIED.
- **License:** the project page states none. One secondary report says MIT; UNVERIFIED. I found no firmware and no GitHub repository.
- **For a beginner:** read it to see how much goes into a tiny wearable (flexible PCB, curved battery, optics, antenna, charging without a connector). Difficulty 4.

Related ring work:

- [open_oura](https://github.com/Th0rgal/open_oura) (MIT, Rust) is **software only**. It reads data from real Oura Gen 3/4/5 rings over Bluetooth without an account. A software developer can study it now.
- [Open Ring](https://github.com/stawiski/open-ring) is an older open hardware and firmware ring with a Dialog DA14531 chip, touch gestures, haptics and wireless charging ([Memfault design write-up](https://interrupt.memfault.com/blog/smart-ring-development-part-2)).
- [Onion Ring](https://www.hackster.io/sdsdj154/onion-ring-an-open-source-smart-ring-17e3ca) is a design-stage ring (CERN-OHL-P hardware, MIT software) with first bench tests pending at the time of the listing.

## Project catalogue

### A. AI companions, voice devices and agent front ends

| # | Project | Year | Main chip | License | What you learn | Diff. |
|---|---|---|---|---|---|---|
| 1 | [xiaozhi-esp32](https://github.com/78/xiaozhi-esp32) | before 2026 (start year UNVERIFIED), active | ESP32, C3, C5, C6, S3, P4 | MIT | audio in and out, wake word, streaming to a server, MCP device control | 1 |
| 2 | [StackChan](https://github.com/stack-chan/stack-chan) | community 2021; M5Stack product 2026 | ESP32-S3 (CoreS3) | Apache-2.0 | screen, two servos, printed case, JavaScript on a device | 1-2 |
| 3 | [Claude Desktop Buddy](https://github.com/anthropics/claude-desktop-buddy) | 2026 | ESP32 (M5StickC Plus) | LICENSE file present, name not checked | Bluetooth Low Energy, a simple JSON protocol, approval buttons | 1 |
| 4 | [Clawdmeter](https://github.com/HermannBjorgvin/Clawdmeter) | 2026 | ESP32-S3, C6 or classic ESP32 | no formal license | small dashboards, porting firmware across boards | 1 |
| 5 | [MimiClaw](https://github.com/memovai/mimiclaw) | 2026 | ESP32-S3 (16 MB flash, 8 MB PSRAM) | MIT | an agent loop in C, memory on device, scheduled tasks, over-the-air updates | 2 |
| 6 | [ESP-Claw](https://github.com/espressif/esp-claw) | 2026 (UNVERIFIED) | ESP32-S3, P4, C5, S31 | Apache-2.0 | agent-written Lua behaviour, sensors and actuators, chat app control | 2 |
| 7 | [Home Assistant Voice PE](https://github.com/esphome/home-assistant-voice-pe) | 2024 (UNVERIFIED) | ESP32-S3 plus XMOS audio chip ([secondary](https://tech.yahoo.com/home/articles/understanding-home-assistant-labs-voice-142338632.html)) | LICENSE file present, name not checked | how a finished voice product is structured; local versus cloud speech | 1 |

Notes:

- **xiaozhi** is the best entry to the Chinese AI toy scene. The repo showed about 35k stars, 8.6k forks and support for more than 100 boards on 2026-12-22. It requires ESP-IDF (Espressif's C/C++ toolkit) 6.0.1 or later. Third parties provide self-hosted servers, for example [xiaozhi-esp32-server](https://github.com/xinnan-tech/xiaozhi-esp32-server). Much of the documentation and community is in Chinese.
- **StackChan** publishes [schematics and printable case files](https://github.com/stack-chan/stack-chan). M5Stack sells a ready unit; listed retail was $99 or $125 with a remote ([CNX, 2026-01-13](https://www.cnx-software.com/2026/01/13/m5stack-stackchan-is-a-cute-open-source-ai-desktop-robot/)).
- **Claude Desktop Buddy:** the Bluetooth interface needs Developer Mode in the desktop app and is not an officially supported feature ([repo](https://github.com/anthropics/claude-desktop-buddy)). You can write your own device from the protocol reference without using the firmware. Community variants include an [ESP32-S31 touchscreen version](https://github.com/SmartArduino/esp32-s31-claude-buddy).
- **Clawdmeter** shows Claude Code usage limits. The author warns that the repo includes proprietary fonts and mascot artwork, so do not copy those into a product.
- **Voice PE** requires a Home Assistant server. Price sources disagree ($59 to $69); check the store.

### B. Wearables: pendants, glasses, rings, watches

| # | Project | Year | Main chip | License | What you learn | Diff. |
|---|---|---|---|---|---|---|
| 8 | [Omi pendant](https://github.com/BasedHardware/omi) | 2025-2026 | nRF (Zephyr) | MIT | battery, Bluetooth audio, phone app plus firmware, real PCB and case files | 3 |
| 9 | [Omi Glass](https://github.com/BasedHardware/omi) | 2025-2026 | ESP32-S3 | MIT | camera and microphone wearable | 2-3 |
| 10 | [Aura ring](https://heypcb.ai/ring) | 2026 | nRF54L15 | not stated | flexible PCB and sensor integration (study only) | 4 |
| 11 | [open_oura](https://github.com/Th0rgal/open_oura) | 2026 (UNVERIFIED) | none (software) | MIT | reverse engineering a Bluetooth protocol | 1-2 |
| 12 | [Open Ring](https://github.com/stawiski/open-ring) | older, pre-2026 | DA14531 | not checked | ultra-low-power design | 4 |
| 13 | [Pebble Index 01](https://github.com/coredevices/hardware) | announced 2025, shipping 2026 | UNVERIFIED | custom permission text, no LICENSE file | how little a useful AI device needs: microphone, button, battery | 3 (study) |
| 14 | [Watchy](https://github.com/sqfmi/Watchy) | pre-2026 | ESP32 (variant UNVERIFIED) | MIT | e-paper screen, deep sleep, battery life | 1-2 |
| 15 | [Brilliant Labs Halo](https://github.com/brilliantlabsAR/halo-firmware) | announced 2025 | Alif Balletto B1 | mixed: Apache-2.0 plus vendor license | firmware with an on-chip neural processor | 4 |
| 16 | [MentraOS / Mentra Live](https://github.com/Mentra-Community/MentraOS) | 2026 product | UNVERIFIED | Apache-2.0 or MIT, sources differ | writing apps for glasses without building hardware | 1 (apps) |
| 17 | [OpenGlass research glasses](https://arxiv.org/abs/2606.07431) | 2026 | GAP9 (RISC-V) | authors say open source; license not checked | very low power vision with an event camera | 4 |

Notes:

- **Omi** is the most complete open wearable here. The README says firmware and hardware designs are open under MIT, and the [hardware docs](https://docs.omi.me/doc/hardware/consumer/index.md) cover PCB files, parts list and 3D models.
- **Index 01:** the [hardware repo](https://github.com/coredevices/hardware) has a `ring/pebble-index-01` folder. I did not check which file types it holds. The README allows research and hacking; it is not a standard open license.
- **Halo:** the firmware repo contains no schematics or CAD. Claims that the whole device is open should be checked file by file.
- **Mentra Live:** the software is open; publication of the glasses' own schematics and mechanical design is not established ([comparison guide](https://oxivue.com/guides/open-source-smart-glasses)).
- Cameras and always-on microphones record other people. Check consent law where you live before you wear one.

### C. Robots

| # | Project | Year | Main compute and motors | License | What you learn | Diff. |
|---|---|---|---|---|---|---|
| 18 | [SO-101 arm](https://github.com/TheRobotStudio/SO-ARM100) | 2025 | your computer; 6 STS3215 servos per arm plus a motor board | Apache-2.0 | 3D printing, servos, calibration, teleoperation, imitation learning | 2 |
| 19 | [XLeRobot](https://github.com/Vector-Wangel/XLeRobot) | 2025, updated 2026 | your computer (Raspberry Pi optional) | Apache-2.0 | mobile two-arm robot built on SO-101 parts | 3 |
| 20 | [LeKiwi](https://github.com/SIGRobotics-UIUC/LeKiwi) | UNVERIFIED | SO-101 arm on a wheeled base | not checked | mobile base plus arm | 3 |
| 21 | [Reachy Mini](https://github.com/pollen-robotics/reachy_mini) | 2025 | Raspberry Pi CM4 (wireless) or your computer (Lite) | software Apache-2.0; hardware CC BY-SA-NC | Python robot apps, camera, audio, expressive motion | 1-2 |
| 22 | [Open Duck Mini](https://github.com/apirrone/Open_Duck_Mini) | 2025 | Raspberry Pi Zero 2W | Apache-2.0 | a walking robot; training in simulation and moving the policy to hardware | 4 |

Notes:

- **SO-101 parts cost** from the repo's parts list: about $122 for one follower arm and $230 for the leader and follower pair in the US, without printing. A pair is what you need to teach the arm by moving the second one by hand. Tariffs and kit vendors change the real price.
- **XLeRobot** basic build is about $660 in the US before printing, tools, shipping and tax ([repo](https://github.com/Vector-Wangel/XLeRobot)).
- **Reachy Mini** was $399 (Lite) and $499 (Wireless) before shipping and tax on the [product page](https://pollen-robotics.com/reachy-mini/), with shipping within 90 days. The hardware license forbids commercial use (NC).
- **Open Duck Mini** states a parts cost target of under $400.

### D. Screens, handhelds, keyboards, phones

| # | Project | Year | Main chip | License | What you learn | Diff. |
|---|---|---|---|---|---|---|
| 23 | [CrossPoint Reader](https://github.com/crosspoint-reader/crosspoint-reader) | 2026 activity | ESP32-C3 (Xteink X3/X4), S3, C61 | MIT ([search listing](https://github.com/crosspoint-reader/crosspoint-reader)); check LICENSE | replacing firmware on a cheap commercial e-reader | 1 |
| 24 | [TRMNL firmware](https://github.com/usetrmnl/trmnl-firmware) | 2025-2026 | ESP32-C3 (OG); C5 and S3 targets | GPL-3.0 | a battery e-ink display that wakes, fetches an image and sleeps | 1 |
| 25 | [Tanmatsu](https://docs.tanmatsu.cloud/) | 2025 (UNVERIFIED) | ESP32-P4 plus C6, LoRa module | hardware CERN-OHL-P; firmware MIT | a complete, documented pocket computer with keyboard | 1 to use, 3 to modify |
| 26 | [Flipper One](https://github.com/flipperdevices/flipperone-hardware) | 2026, in development | Linux device; chips not stated on the repo page | not stated | how a team designs hardware in public | 4 |
| 27 | [Corne keyboard (crkbd)](https://github.com/foostan/crkbd) | pre-2026 | UNVERIFIED, depends on version | MIT and CC-BY-4.0 | switch matrix, soldering, PCB and plate files, firmware | 2 |
| 28 | [Codex Micro style firmware for M5Stack Core2](https://www.cnx-software.com/2026/07/18/m5stack-core2-gets-open-source-firmware-to-reproduce-openais-codex-micro-features/) | 2026 | ESP32 | UNVERIFIED | a touchscreen control pad for coding agents | 1 |
| 29 | [agent-micro](https://github.com/Krypt0ph0ne/agent-micro) | 2026 (UNVERIFIED) | CH552/CH57x six-key pad | UNVERIFIED | reusing a very cheap keypad for agent control | 1-2 |
| 30 | [MAKERphone 2.0](https://linuxiac.com/makerphone-2-0-is-an-open-hackable-4g-phone-you-build-yourself/) | 2026 (UNVERIFIED) | ESP32-S3 plus 4G modem | described as open; license not checked | cellular modem, SIM, calls and SMS, solder-free assembly | 2 |

Notes:

- **Cyberdecks** are personal portable computers, usually a Raspberry Pi, screen, keyboard and battery in a custom case. They are mostly mechanical and power work. A June 2026 article reports growth in this area, including many women makers ([Open Source For You](https://www.opensourceforu.com/2026/06/women-led-cyberdeck-trend-puts-open-hardware-in-the-spotlight/)). One documented build with parts list and schematics is [dinodeck-2026](https://github.com/therebelrobot/dinodeck-2026).
- **Flipper One:** only boards placed in the public Altium space have open design files, according to the repo.
- **Homemade phones:** a [DIY ESP32-S3 4G phone](https://blog.adafruit.com/2026/03/03/homemade-4g-smartphone-esp32/) was shown in March 2026; its creator had not yet released the files.

### E. Radio, home automation, drones

| # | Project | Year | Main chip | License | What you learn | Diff. |
|---|---|---|---|---|---|---|
| 31 | [Meshtastic](https://github.com/meshtastic/firmware) | pre-2026, active | ESP32, nRF52, RP2040/RP2350, Linux | GPL-3.0 | LoRa radio, antennas, GPS, solar and battery power | 1 |
| 32 | [MeshCore](https://www.cnx-software.com/2025/07/19/meshcore-lightweight-alternative-to-meshtastic-for-lora-based-off-grid-messaging/) | 2025 onward | runs on Heltec, RAK and other LoRa boards | not checked | a lighter alternative mesh routing design | 1 |
| 33 | [ESPHome](https://github.com/esphome) with a sensor or relay | ongoing | ESP32 family | not checked | describe a device in a config file; home automation | 1 |
| 34 | [ESP-Drone](https://github.com/espressif/esp-drone) | older, still updated (check commits) | ESP32, S2, S3 | GPL-3.0 | motors, sensors, control loops (flight code from Crazyflie) | 3 |
| 35 | [cifertech ESP32-Drone](https://github.com/cifertech/ESP32-Drone) | UNVERIFIED | ESP32 | MIT | flight controller with a browser interface | 3 |

Notes:

- Buy the LoRa board for your region's frequency band and attach the antenna before you transmit (general practice, not from the sources above).
- Common starter boards in 2026 guides are Heltec and LILYGO units and the RAK and Seeed kits ([Seeed guide](https://www.seeedstudio.com/blog/2026/05/15/best-meshtastic-devices/), a vendor source).
- Drones add propeller injury risk, battery fire risk and flight law. Do them after you are comfortable with power and motors.

## How agents show up in this work

- **Agent as the product's brain:** xiaozhi, MimiClaw, ESP-Claw. The device exposes tools (move servo, read sensor) and a model calls them. xiaozhi uses MCP for this.
- **Device as the agent's control surface:** Desktop Buddy, Clawdmeter, keypads. Good first projects for a developer because most of the work is software.
- **Agent as the firmware author:** ESP-Claw describes this as "Chat Coding". Clawdmeter's firmware was reportedly written with Claude's help ([search summary of launch coverage](https://www.cnx-software.com/2026/05/14/clawdmeter-a-diy-esp32-s3-desk-dashboard-for-claude-code-token-usage-monitoring/)).
- **Agent access to device data:** [oura-hub](https://github.com/KenWuqianghao/oura-hub) adds an MCP server over ring data; Omi also offers an API and MCP server ([repo](https://github.com/BasedHardware/omi)).
- Limit: an agent cannot see a loose wire, a reversed battery or a bad solder joint. You must learn to measure with a multimeter and report what you see.

## Concepts these projects force you to learn

| Concept | Plain meaning | First project that teaches it |
|---|---|---|
| Flashing and serial logs | put firmware on a board, read its messages | xiaozhi, Desktop Buddy |
| GPIO | chip pins that read or drive signals | ESPHome |
| I2C, SPI, I2S, UART | standard wire protocols for sensors, screens, audio and serial | Watchy, xiaozhi |
| Voltage, current, ground | what powers parts and what damages them | SO-101 (servo supply) |
| LiPo battery and charging | rechargeable cells; fire risk if damaged or charged wrongly | Meshtastic kit, Omi |
| Sleep modes and power budget | how long a battery lasts | TRMNL, Watchy |
| Schematic versus PCB | the circuit diagram versus the physical board | Corne, Omi |
| Soldering | joining parts with molten metal | Corne |
| CAD and 3D printing | designing and making enclosures; STL is for printing, STEP is for editing | StackChan, SO-101 |
| Antennas | radio range depends on layout, tuning and case | Meshtastic; the Aura tuning note |
| Flexible PCB | a bendable circuit board | Aura (read only) |

## A possible learning order

1. **Week 1:** buy one ESP32-S3 board that xiaozhi supports (with microphone, speaker and screen). Flash it. Then change the firmware.
2. **Next:** write your own Bluetooth device for a coding agent from the Desktop Buddy protocol reference.
3. **Next:** wire one sensor and one servo to a bare dev board with ESPHome or your own code. Learn the multimeter here.
4. **Next:** print and assemble StackChan parts or an SO-101 arm.
5. **Next:** solder a Corne keyboard kit.
6. **Then:** design a small PCB of your own, using Omi's and Watchy's files as reading material, and order it from a PCB fab.

This order is my recommendation. It puts software-heavy work first and custom electronics last.

## Open questions

- Is Justin Kim the person meant by "the guy who open sourced an Oura ring clone"? Open the X post and the HeyPCB pages to confirm.
- Aura: what license applies, is there firmware, and has anyone built a working ring? A concept with untuned antenna is not a proven design.
- Which license covers the Claude Desktop Buddy, Home Assistant Voice PE, CrossPoint, LeKiwi and Open Ring repositories? Read each LICENSE file.
- Does `ring/pebble-index-01` contain full schematics and CAD, or only partial files?
- Does Brilliant Labs publish Halo schematics and CAD anywhere?
- Which xiaozhi-supported boards can be bought now with fast delivery to the reader's country, and at what price?
- What do tariffs add to Chinese parts and kits in early 2027? Not researched here.
- Start years for several projects are unconfirmed (marked UNVERIFIED).
- Not covered in depth: agent-driven PCB and CAD design tools, the Shenzhen supply chain (PCB fabs, component markets), and radio certification for selling a device.
