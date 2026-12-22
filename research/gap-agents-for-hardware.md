Checked: 2026-12-22

# Gap check: agents for hardware (follow-up to agents-for-hardware.md)

## 1. Short answers

| Question | Answer |
|---|---|
| Non-EE person, agent-designed board, fabricated and working | One close report, known only through two secondary summaries. No revision count. |
| Same, for an enclosure | None found |
| Independent fit test of an agent-designed enclosure | None found |
| Shenzhen or China account of engineers using agents | China hobby and media accounts found. No Shenzhen engineering-team account. Nothing on agents for factory communication. |
| Fusion built-in MCP server | Confirmed on Autodesk pages |
| Zoo text-to-CAD | Active. The conversational product is now called Zookeeper. |

"None found" means not found in a time-limited search.

## 2. Non-EE builders

### Closest match: a Reddit hobbyist (Sep 2026, second-hand)
[Original thread](https://www.reddit.com/r/ClaudeAI/comments/1wdgzue/my_first_ever_pcb_entirely_designed_by_claude/), "My first ever PCB, entirely designed by Claude". I could not open it.

- [Wccftech, 11 Sep 2026](https://wccftech.com/claude-fable-5-ai-custom-pcb-design-demonstration/): user a6m--zero, described as a hobbyist, used Claude Fable 5 with no manual edits or checks. Five assembled boards cost 130 EUR (about $150). API credits cost $450. The board drives a 1.54 inch e-ink display, and the software worked with it. Earlier attempts with Opus 4.5 and later models did not succeed.
- [ShawnOS summary, 12 Sep 2026](https://shawnos.ai/blog/claude-daily-2026-09-12): says the poster had no electronics background and the board works. Two wrong parts (an SPI flash and a transistor) were caught during the JLCPCB upload. It says the model was Opus 4.5, which conflicts with Wccftech.
- Revision count: **not stated**. Enclosure: none reported. Electrical measurements: none reported.

Treat this as UNVERIFIED until someone reads the thread. The useful number is that API cost was about three times board cost.

### China (media account)
[SMZDM article, 4 Nov, year 2026 inferred](https://post.smzdm.com/p/a5rp7e7k/): a marketing professional in Beijing, who had not worked with circuits for a long time, asked a desktop agent for a board. It made nine versions in about two hours, and ten boards arrived within about a week. The article reports errors (a missing resistor footprint, a USB-C short, logo text past its cutout). It reports **no electrical test** and no cost. Do not count it as a working board.

### Not beginners, or not built
- [SMZDM, 2 Dec, year inferred](https://post.smzdm.com/p/az8zmm8p/): AI-drawn board, three human review rounds, 279 yuan for two assembled boards. The author's background is not stated. Review found a ground-path fault and a narrowed driver trace that the automatic check did not flag.
- [StationX](https://app.stationx.net/articles/ai-pcb-design) (published Jul 2026): no stated electronics experience, but the board had not been ordered.
- [Nishioka, 11 Nov 2026](https://note.com/kenichiro/n/ne74e217e7db9?hl=en): a software writer with little hardware experience got a board, case and firmware design in about 30 minutes. **Nothing was manufactured.** A second agent's review found 9 items to fix, one of which could damage the microphone.

## 3. Important item missing from the earlier notes

[Anthropic research, 9 Nov 2026](https://www.anthropic.com/research/claude-electronics-design) (vendor, and Anthropic has a commercial relationship with the partner, Diode, per [this summary](https://entechonline.com/ai-circuit-board-design-claude-builds-three-working-electronic-gadgets/)):

- Claude Fable 5.2 designed three devices with enclosures: a USB speakerphone, a voice-assistant hub and a handheld virtual pet.
- Diode manufactured, assembled and tested them. All three worked without circuit fixes.
- Enclosure: Claude found in the model that the speakerphone board could not go straight in because of the mute switch, and specified a tilt of about 25 degrees for assembly. The article reports no separate fit check of finished units.
- No cost or total revision count. No electrical validation, thermal test or certification.
- Professional engineers did the physical work, so it says nothing about beginner results.

Also new: a [KiCad forum report, 16 Dec 2026](https://forum.kicad.info/t/4-layer-usb-bass-audio-interface-designed-by-ai-agents-through-kicads-python-api-and-kicad-cli-built-and-measured/72820) of an agent-designed 4-layer audio interface that was built and measured, and worked without circuit changes (author's claim; background not stated). Forum readers criticised the schematics and layout. A review agent found two decoupling capacitors routed 11 and 22 mm from their pins, which the design rule check did not flag.

## 4. Enclosures

No independent fit test of an agent-designed enclosure found. Available evidence is self-reported ([Boettger](https://dominic-boettger.com/blog/3d-printed-case-with-claude-code-openscad/), already in the earlier notes) or vendor-reported (Anthropic above). The site should tell the reader to print test pieces and check fit by hand.

## 5. Shenzhen and China

- No account found of Shenzhen engineers using agents for factory messages, quotes or DFM (design for manufacturing) discussion.
- [SMZDM, 21 Nov, year inferred](https://post.smzdm.com/p/al39o73p/): a roundup of Chinese users' tests of agents in EasyEDA (the JLC design tool). Schematic drafts were usable with manual checks. Layout and routing results ranged from a clean design rule check on a small STM32 board to failure on a 4-layer FPGA board. No fabrication confirmed.
- Chinese-language tooling exists, for example [NextBoard](https://github.com/LeoKemp223/NextBoard) for part selection and design proposals (seen in search only).

## 6. Fusion MCP server

**Confirmed.** The earlier "search only, UNVERIFIED" label can be removed.

- [Autodesk help](https://help.autodesk.com/cloudhelp/ENU/ADSKMCP-FusionDesktopMcp/files/ADSKMCP_FusionDesktopMcp_connecting_to_the_fusion_mcp_server_html.html): Fusion hosts the server. Enable it in Preferences > General > API. Endpoint `http://127.0.0.1:27182/mcp`. Fusion must be running. Works with Claude Desktop, Cursor, VS Code and other Streamable HTTP clients.
- [Autodesk overview](https://help.autodesk.com/cloudhelp/ENU/Fusion-MCP/files/FMCP-OVERVIEW.htm): the local server has no authentication. A separate cloud Data server handles project data.
- Status: [Autodesk Platform Services, 15 Apr 2026](https://aps.autodesk.com/blog/building-agentic-ai-whats-new-autodesk-platform-services) called the Fusion and Data servers **tech preview** and the Compute server private beta. The [release notes](https://help.autodesk.com/view/fusion360/ENU/?guid=FIC-REL-NOTES-INC) mention a new feature in the local server on 17 Jul 2026. Search results say Compute is now public beta. Whether the local server has left tech preview is UNVERIFIED.
- "Since May 2026" from the third-party guide is not supported: the April announcement is earlier. The exact first release date is UNVERIFIED.
- Licence tier needed: not stated on the pages opened.

## 7. Zoo

The earlier "not checked" is now resolved.

- [Zoo press release, 5 Feb 2026](https://zoo.dev/press/zoo-introduces-zookeeper): Zookeeper builds on Text-to-CAD. It is a conversational agent in Zoo Design Studio that produces editable parametric models. Its CAD tools are also exposed through a Zoo MCP server, so other agents can use them.
- [Zoo research page](https://zoo.dev/research/zookeeper): early stage; shipped January 2026. No image attachments and no STEP/STL reverse engineering at publication. No benchmarks.
- [Pricing](https://zoo.dev/pricing): Design Studio is free to access. Zookeeper and API or MCP calls use a monthly allowance, then paid credits. Dollar amounts did not load.
- [Docs](https://zoo.dev/docs/zoo-design-studio/zookeeper): the free plan has Auto mode only.

## 8. Effect on earlier claims

| Earlier claim | Verdict |
|---|---|
| Fusion built-in MCP server (UNVERIFIED) | Confirmed; "since May 2026" not supported |
| Zoo: no claim made | Active, see section 7 |
| No study of beginners using agents | Still holds. Only anecdotes found. |
| No China or Shenzhen evidence | Partly outdated: China anecdotes exist; no Shenzhen engineering account |
| PCB layout is the weakest area | Consistent with new China and KiCad forum reports; Anthropic reports working boards from a newer model with expert builders |
| Success stories mostly from experienced people | Still holds, with one possible exception (section 2) |
