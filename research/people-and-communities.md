Checked: 2026-12-22

# People, media and communities to follow in open hardware

For a software developer who starts hardware in 2027. Each entry says what was checked. "UNVERIFIED" means the claim was not confirmed on a current primary page. Activity and dates change, so check again before you travel or pay.

## Start here (a small feed list)

If you follow only a few sources, use these:

1. [bunnie's blog](https://www.bunniestudios.com/blog/): chips, teardowns, manufacturing, trust in hardware.
2. [Hackaday](https://hackaday.com/) and its [podcast page](https://hackaday.com/category/podcasts/): daily flow of projects.
3. [The Amp Hour](https://theamphour.com/): long interviews with working engineers.
4. [Strange Parts](https://www.strangeparts.com/category/videos/): video of factories and Shenzhen-style building.
5. [Crowd Supply](https://crowdsupply.com/events): small open hardware products and how their makers sell them.
6. [KiCad forum](https://forum.kicad.info/): help with the free PCB design tool you will probably use first.

A PCB is a printed circuit board: the flat board that holds and connects the parts.

## People

### Shenzhen and manufacturing

**Andrew "bunnie" Huang.** Active. His current work is the Baochip-1x, a mostly open microcontroller (a small computer on one chip), and its Dabao evaluation board ([blog category](https://www.bunniestudios.com/blog/category/baochip/), [Dabao crowdfunding coverage](https://www.hackster.io/news/andrew-bunnie-huang-opens-crowdfunding-for-the-radically-open-dabao-baochip-1x-dev-board-be3fc5add565.amp)). He also maintains Xous, an operating system, and the Precursor device ([Crowd Supply update](https://www.crowdsupply.com/sutajio-kosagi/precursor/updates/xous-0-10-0-introducing-baochip-1x-support)). He publishes teardowns such as a [Formlabs resin printer](https://www.bunniestudios.com/blog/) (November 2026) and a monthly "Name that Ware" board puzzle.

- Read first: [Where Have All the (Good) Pull Requests Gone?](https://www.bunniestudios.com/blog/2026/where-have-all-the-good-pull-requests-gone/) (2026-12-21). It is directly relevant to you. He used local and hosted AI models to write a USB host stack for his chip, with access to test equipment. He reports that some models solved it and others failed. He also argues that large AI-generated changes are hard to review and hard to merge upstream.
- His book [The Essential Guide to Electronics in Shenzhen](https://www.crowdsupply.com/sutajio-kosagi/the-essential-guide-to-electronics-in-shenzhen/updates/revised-for-2024) was first published in 2016 and has been [free online](https://boingboing.net/2019/12/16/xing-pian-hao.html). Much in Shenzhen has changed since then.

**The New Essential Guide to Electronics in Shenzhen** (Naomi Wu). An updated guide with new maps and chapters, sold through [Crowd Supply](https://crowdsupply.com/machinery-enchantress/the-new-essential-guide-to-electronics-in-shenzhen). The campaign dates from late 2023 ([coverage](https://www.fabbaloo.com/news/book-of-the-week-the-new-essential-guide-to-electronics-in-shenzhen)). Treat it as a book to buy. I found no 2026 public project activity to follow (UNVERIFIED).

**Scotty Allen / Strange Parts.** Active. The [video list](https://www.strangeparts.com/category/videos/) shows recent entries on a fast 3D printer (12 Dec), a metal 3D printer (8 Dec), and GM and Chevrolet car factory videos (November). The page gives no year, so "2026" is very likely but UNVERIFIED. Known older work includes [building his own iPhone from parts bought in Shenzhen](https://strangeparts.com/how-i-made-my-own-iphone-press). Recent topics lean toward 3D printers and factories more than phone modification.

**Eric Pan / Seeed Studio.** Seeed is a Shenzhen company that sells small development boards (XIAO) and sensor modules (Grove), and does board manufacturing and assembly. Listen to [The Amp Hour #736, "Seeed in Shenzhen"](https://theamphour.com/736-seeed-in-shenzhen-with-eric-pan/) (2026-10-07). Pan's points, paraphrased: Shenzhen's advantage is factory relationships and process knowledge; AI tools help his team with firmware (the software that runs on the device) but do not yet replace professional PCB design; many builders now do better by customizing existing products than by starting from nothing.

**Henk Werner / Trouble Maker.** A hardware incubator and workspace in Huaqiangbei, the Shenzhen electronics market district ([Seoul Economic Daily, July 2026](https://en.sedaily.com/international/2026/07/07/shenzhen-speed-from-design-to-launch-in-two-weeks)). A practical contact point if you visit.

### Educators and builders

**Mitxela.** Active. Small, very detailed electronics and mechanical builds, written up well. Recent entries on the [project list](https://mitxela.com/projects/hardware): Precision Clock XL (2026-12-18), a fluid simulation on flip-dot displays (2026-09-24), and an abandoned fake GPS module (2026-05-31), which is useful because he records failures too.

**Chris Gammell and Dave Jones / The Amp Hour.** Active; [episode #740](https://theamphour.com/) is dated 2026-12-18 and features Andy Haas, who makes KiCad Routing Tools (routing means drawing the copper connections on a board). Dave Jones also runs [EEVblog](https://www.eevblog.com/fundamentals/), which has video series on fundamentals and teardowns.

**Eric Migicovsky / Core Devices (Pebble).** Makes open, hackable wearables. The [Pebble Index 01](https://techcrunch.com/2025/12/09/pebbles-founder-introduces-a-75-ai-smart-ring-for-recording-brief-notes-with-a-press-of-a-button) is a ring with one button for voice notes, announced December 2025, with open-source software ([Techdirt](https://www.techdirt.com/2025/12/11/repebble-creates-an-open-source-99-voice-recorder-ring-you-can-hack/)). A good example of a product with one function.

**Older standbys** often recommended for learning: Ben Eater (computers on breadboards), GreatScott!, Phil's Lab (PCB design), Big Clive (teardowns of cheap products), Zack Freedman (3D printing, wearables), Aaron Christophel (reverse engineering cheap devices). I did not confirm 2026 uploads for any of them (all UNVERIFIED for current activity). Their back catalogues remain usable.

### The open smart ring the user asked about

The likely match is the **Aura Ring by HeyPCB**, covered in the press around 2026-12-21/22. Read the limits before you repeat the claim that someone "open-sourced an Oura clone":

- The [project page](https://heypcb.ai/ring) calls it "a concept", Rev B.4, with 109 fitted parts and design files for the ring and charging case. It states that HeyPCB is not affiliated with Oura.
- The same page shows the antenna match as awaiting tuning, so the radio is not finished.
- The page names no license and no firmware, and links to no GitHub repository.
- A [press summary](https://www.alextech.ai/en/news/aura-opens-up-a-smart-ring-design-anyone-can-customize) (2026-12-22) says the release covers design files, not a finished product. It uses the Nordic nRF54L15 Bluetooth chip.
- A Russian-language [news item](https://devfeed.tech/articles/heypcb-aura-ring-192533) or [a similar one](https://kiosknews.app/article/d47d9022d85fe4ea) appears to report an MIT license and no assembled prototype. I saw this only in a search summary and did not open either page (UNVERIFIED).
- HeyPCB sells an AI PCB design service. It publishes an [MCP server](https://github.com/HeyPCB/heypcb-mcp) (MIT, created 2026-10-12) that connects coding agents such as Claude Code to it. The ring is also a demonstration of that product.
- The design credits a related platform, [SensWear](https://embeddedcomputing.com/technology/open-source/sensera-launches-senswear-open-source-platform-for-smart-ring-and-wearable-device-development) by Sensera (announced August 2026).

Other open ring work that is further along as engineering reading: Memfault's [smart ring development series](https://interrupt.memfault.com/blog/smart-ring-development-part-1), and the research platform [tau-Ring](https://arxiv.org/html/2508.00778v1).

### Agents and hardware: what to watch

- Hackaday, [Can AI Now Design PCBs That Just Work?](https://hackaday.com/2026/09/05/can-ai-now-design-pcbs-that-just-work/) (2026-09-05). Read the comments too. One commenter reports three working boards from Claude editing KiCad files directly. Others report bad part suggestions and raise safety concerns for mains power. These are anecdotes.
- The [PrimePCB paper](https://arxiv.org/pdf/2612.31262) tests agents on real KiCad layout tasks. A [summary](https://geekiki.com/blog/primepcb-benchmark-agentes-ia-layout-placas-pcb-kicad?lang=en) reports 17.2% average success and frequent false claims of success by the agents. I did not open the paper itself.
- The practical lesson: let agents help, then check with the design rule checker, the datasheet (the manufacturer's specification for a part) and a measurement.

## Media

| Source | Type | Why | Status |
|---|---|---|---|
| [Hackaday](https://hackaday.com/) | Blog | Projects, explanations, event news | Active (posts through late 2026) |
| [Hackaday Podcast](https://hackaday.com/category/podcasts/) | Audio | Weekly review | Page loads; latest date not checked |
| [The Amp Hour](https://theamphour.com/) | Audio | Engineering interviews | Active, 2026-12-18 |
| [Adafruit blog](https://blog.adafruit.com/) | Blog | Beginner-friendly parts and news; broad, so much is off topic | Active, 2026-12-21 |
| [Hackster](https://www.hackster.io/) | News and projects | New boards, tutorials | Active |
| [bunnie's blog](https://www.bunniestudios.com/blog/) | Blog | Depth | Active, 2026-12-21 |
| [Interrupt (Memfault)](https://interrupt.memfault.com/blog/smart-ring-development-part-1) | Blog | Firmware engineering, good for software people | Current frequency UNVERIFIED |

I found no good newsletter that is specifically about Shenzhen hardware. Searches returned one-off founder guides, several of which read like marketing.

## Online communities

| Community | Use it for | Note |
|---|---|---|
| [KiCad forum](https://forum.kicad.info/) | Questions about KiCad | Off-topic posts [get closed](https://forum.kicad.info/t/off-topic-posts-will-be-closed-easily/44997) |
| [KiCad chat (Discord/IRC)](https://www.kicad.org/community/chat) | Quick help | Listed by the KiCad project |
| [EEVblog forum](https://www.eevblog.com/) | Test equipment, general electronics | Experienced members |
| [Hackaday.io](https://hackaday.io/) | Publish your build logs | |
| [Hackaday Discord](https://discord.gg/hackaday) | Chat | Invite link resolves; activity not checked |
| r/PrintedCircuitBoard | Board design reviews | Activity UNVERIFIED (Reddit blocked the check) |
| r/AskElectronics | Beginner circuit questions | UNVERIFIED |
| r/embedded, r/hardwarehacking | Firmware; reverse engineering | UNVERIFIED |
| [Electronics Stack Exchange](https://electronics.stackexchange.com/) | Precise questions | Suggested by KiCad forum users |

A design review is when others inspect your schematic and layout before you pay for boards. Ask for one on your first boards.

## Organizations and platforms

- [OSHWA](https://oshwa.org/) (Open Source Hardware Association): runs the Open Hardware Summit and a [certification directory](https://certification.oshwa.org/) of open hardware. The directory is a good place to study complete published designs.
- [Crowd Supply](https://crowdsupply.com/events): crowdfunding and store for open hardware; runs Teardown and livestreamed [Teardown Sessions](https://crowdsupply.com/the-teardown-sessions).
- [Seeed Studio](https://www.seeedstudio.com/) and [Chaihuo makerspace](https://github.com/chaihuo-makerspace): Chaihuo is Seeed's makerspace in Shenzhen and organizes Maker Faire Shenzhen. It announced a [maker residency](https://www.seeedstudio.com/blog/2025/05/29/chaihuo-maker-space-global-call%EF%BD%9Cmaker-residency-program/) of one to three months (2025 call; 2027 availability UNVERIFIED).
- [Hack Club Blueprint](https://blueprint.hackclub.com/): grants for teenagers only. Its public project guides are still worth reading.

## Local spaces

A hackerspace or makerspace gives you tools (soldering stations, oscilloscope, 3D printer) and people who can look at your board. For a beginner this is probably worth more than any feed. Find one with the [hackerspaces.org wiki](https://wiki.hackerspaces.org/) or the live map [mapall.space](https://mapall.space/).

## Events

### 2027 dates published

| Event | Date | Place | Notes |
|---|---|---|---|
| [FOSDEM](https://fosdem.org/2027/news/) | 30-31 Jan 2027 | Brussels | Free software conference. It had an [Open Hardware and CAD/CAM room in 2026](https://fosdem.org/2026/schedule/track/open-hardware-and-cadcam/); 2027 room UNVERIFIED |
| [FreeCAD Day](https://events.freecad.org/event/1/) | 29 Jan 2027 | Brussels | Mechanical CAD, the day before FOSDEM |
| [FOSSASIA Summit](https://eventyay.com/fossasia/summit2027/) | 7-9 Mar 2027 | Bangkok (inferred from the listed time zone) | Asia open tech conference, mostly software |
| [Open Hardware Summit](https://2027.oshwa.org/) | 7-8 May 2027 | Barcelona, with BAU design college | Best single event for this topic in Europe |
| [Maker Faire Bay Area](https://makerfaire.com/bay-area/) | 24-26 Sep 2027 | Mare Island, California | Large public show; [call for makers](https://makerfaire.com/bay-area/apply/) exists |

### Expected in 2027, dates not confirmed

| Event | What is known |
|---|---|
| [Chaos Communication Camp](https://wiki.milliways.info/index.php?title=CCCamp_2027) | A community wiki expects late July or August 2027, place unknown. A [third-party listing](https://edwardbetts.com/agenda/conference/2027-08-01/chaos-communication-camp-mildenberg) says Mildenberg, Germany (UNVERIFIED) |
| 41C3 | A [third-party calendar](https://calendify.com/event/WZBgWjk2M1R) lists 27-30 Dec 2027 (UNVERIFIED) |
| [Hackaday Europe](https://hackaday.io/europe2026/) | 2026 edition was in Lecco, Italy, in May. No 2027 announcement found |
| [Hackaday Supercon](https://hackaday.io/superconference/) | 2026 edition was 6-8 Nov in Pasadena. No 2027 announcement found. Strongest US hardware hacker event |
| [Teardown](https://www.crowdsupply.com/teardown/portland-2026) | 2026 was 24-26 Jul in Portland. No 2027 date found |
| Maker Faire Shenzhen | 2026 was [12-13 Dec in Nanshan](https://makezine.com/article/maker-news/the-maker-renaissance-at-maker-faire-shenzhen-2026/). No 2027 date found |
| [Maker Faire Tokyo](https://makezine.jp/event/mft2026/en/) | 2026 was 5-6 Sep. No 2027 date found |

### Not in 2027 or happening now

- **EMF Camp** (UK) is [held every two years](https://en.wikipedia.com/wiki/Electromagnetic_Field_(festival)). It ran in [July 2026](https://blog.emfcamp.org/2026/06/02/emf-2026-badge-cfp-and-other-information/), so the next is expected in 2028 (inference).
- **Dutch camps** (WHY2025 was the latest) run about every four years; no 2027 edition found (UNVERIFIED).
- **40C3** runs [27-30 December 2026 in Hamburg](https://wiki.openstreetmap.org/wiki/Chaos_Communication_Congress/40C3), five days after this check. Recordings usually appear on [media.ccc.de](https://media.ccc.de/). Watch the hardware talks in January.

## A suggested 2027 path

1. January: watch 40C3 and 2026 Supercon and Teardown talks online. Join one forum. Find a local space.
2. Spring: buy a development board, publish a small build log on Hackaday.io, ask for feedback.
3. May: Open Hardware Summit, if you can travel.
4. Summer or autumn: a camp or Maker Faire.
5. Shenzhen: go after you have made at least one board, so you have concrete questions. Read both Shenzhen guides first. This is a recommendation, not a sourced fact.

## Open questions

- Is Aura the ring the user meant? Are a license, firmware and a tested prototype going to appear?
- Do Ben Eater, GreatScott!, Phil's Lab, Big Clive, Zack Freedman and Aaron Christophel still publish in late 2026?
- 2027 dates for Hackaday Europe, Supercon, Teardown, Maker Faire Shenzhen and the CCC Camp.
- Will FOSDEM 2027 have an open hardware room?
- Which Chinese-language communities (for example on Bilibili, or the OSHWHub design-sharing site) should an English speaker follow? This pass did not research them.
- Which Discord servers are most active for beginners? Not checked.
- Entry rules (visa, customs) for a Shenzhen visit in 2027. Not checked.
