Checked: 2026-12-22

# The Shenzhen hardware scene, 2025-2026

Audience: a software developer with no electronics or manufacturing background who plans to start building hardware in 2027.

Source quality: many 2026 figures come from Chinese state media or district government offices. They are not independently audited. Claims marked UNVERIFIED rest on one weak source or could not be opened.

## 1. Summary

- Shenzhen's main advantage is that parts, board fabrication, assembly, enclosure makers and people who can fix problems are close together. A design change can be tested in days, not weeks.
- The 2026 theme is AI in physical products: glasses, toys, drones, robots, voice devices and robot arms. Agent software (OpenClaw in particular) has started to meet hardware at local events.
- There is no official start-up visa and no large public residency program that anyone can simply join. There are small makerspaces, paid memberships, university programs, tours and pop-ups.
- You do not need to go to Shenzhen to start. JLCPCB, Seeed and M5Stack sell and ship internationally, and it is sensible to learn at home first. A visit is most useful when you have a prototype and specific questions.

## 2. Why supplier density matters

A hardware project has a long chain of dependencies: chips, passive parts, a printed circuit board (PCB), assembly, a battery, a screen, an enclosure, a moulded or printed part, packaging. If each step is a week of shipping away, one mistake costs weeks. In Shenzhen many of the steps are a subway ride apart.

Figures for the Huaqiangbei district alone, from [People's Daily Online (2026-10-31)](http://en.people.cn/n3/2026/1031/c90000-20514309.html): 1.45 square kilometres, 35 specialised markets, more than 115,000 registered businesses, more than a million kinds of parts and finished goods. An [overview of foreign founders](https://olachina.org/foreign-founders-shenzhen) cites a People's Daily piece of 2026-08-25 saying that over 90% of core parts for a smart device can be obtained within an hour, and custom samples in as little as two days.

Single examples, which show what is possible and are not typical guarantees: a Dutch founder told Global Times that a software and hardware prototype can be made in 24 to 72 hours, and Henk Werner of Trouble Maker said one redesigned solar part fell from about US$150 to about US$15 ([as reported here](https://olachina.org/foreign-founders-shenzhen)).

The practical point for a beginner: density does not replace knowledge. It shortens the loop between "I think this will work" and "it did not work, and here is why".

## 3. Huaqiangbei today

Huaqiangbei is the electronics market district in Futian. It is both a parts source and a consumer-goods bazaar.

### Buildings

From a [visitor guide updated 2026-12-01](https://www.startinchina.com/shopping/huaqiangbei-electronics-market/):

- **SEG Electronics Market**: components, development boards, tools, measuring instruments, used computer parts. Opens about 09:30 to 18:30.
- **Huaqiang Electronics World**: components, chips, LED products, cables, connectors, repair stalls.
- **Yuanwang Digital Mall**: phones, computers and accessories. Most tourists end up here.
- Stalls that sell the same category tend to be on the same floor. Buildings stay stable, individual stalls change often.

Visiting practice from the same guide: go on a weekday afternoon, set up Alipay or WeChat Pay before you go, test devices before you pay, photograph the stall number and receipt. Expect refurbished or copied brand-name phones, and fake high-capacity memory cards.

### What changed in 2026

- AI products were 61% of electronic products in the area as of July 2026, up from 41% in 2025. AI product sales rose more than 55% year on year in the first seven months, AI glasses sales doubled, and drone and robot sales rose 60% to 70% ([People's Daily](http://en.people.cn/n3/2026/1031/c90000-20514309.html), district data).
- About 750,000 visits a day, of which more than 8,000 are overseas business visitors ([same source](http://en.people.cn/n3/2026/1031/c90000-20514309.html)).
- One trader in that article says 70% to 80% of his orders now come from abroad.
- The APEC leaders' meeting was held in Shenzhen in November 2026, which produced a large amount of promotional coverage ([Global Times, August](https://www.globaltimes.cn/page/202608/1367705.shtml), [ECNS, November](http://www.ecns.cn/cns-wire/2026-11-17/detail-ihfneuqn7425003.shtml)). Read the autumn 2026 numbers with that in mind.

### Book

bunnie Huang's "Essential Guide to Electronics in Shenzhen" has a newer edition maintained by Naomi Wu, with updated maps and locations ([Crowd Supply](https://www.crowdsupply.com/machinery-enchantress/the-new-essential-guide-to-electronics-in-shenzhen), [Hackaday review, 2024-03](https://hackaday.com/2024/03/13/review-the-new-essential-guide-to-electronics-in-shenzhen)). It is a phrase-and-point reference for buying parts and talking to factories. I found no 2025 or 2026 edition.

## 4. History: shanzhai and gongkai

**Shanzhai** (literally "mountain stronghold") is the name for the informal, fast-copying electronics industry of the Pearl River Delta. According to [Wikipedia](https://en.wikipedia.org/wiki/Shanzhai):

- Early 2000s: simple copies of DVD and MP3 players.
- By the end of 2006: an estimated 30% of China's domestic phone market.
- 2008-2009: the peak of shanzhai smartphones, sold for about US$100 to US$150.
- Cheap, widely available MediaTek chips made it possible for very small teams to build phones.
- 2010s: decline in China as established brands grew.

**Gongkai** (公开, "openly public") is the term [bunnie Huang used in 2014](https://www.bunniestudios.com/blog/2014/from-gongkai-to-open-source/) for the practice of passing around schematics and datasheets that are often marked confidential. It is not the same as open source (开源, kaiyuan): there is no formal licence, and it is not always legal. The chip maker often benefits, because the documents help people build products with its chips. Huang's point is that this access let small teams modify existing designs quickly, while Western start-ups faced licence costs, minimum orders and missing documentation.

Why it matters now: the habits from this period (reference designs, ready-made modules, solution houses that sell a working board that you put your brand on) are still how much consumer electronics is made. This last sentence is general background and is UNVERIFIED by a 2026 source.

Legal caution: do not treat gongkai documents as free to use in a product you sell. Get advice on intellectual property.

## 5. Companies to know

| Company | Base | What it shows you | Source |
|---|---|---|---|
| DJI | Shenzhen (Nanshan), founded 2006 by Frank Wang | Drones and cameras. A major source of hardware founders. | [Wikipedia](https://en.wikipedia.org/wiki/DJI) |
| Insta360 | Shenzhen, founded 2015 by J. K. Liu; listed in Shanghai in June 2025 | Consumer cameras made by a software-trained founding team | [Wikipedia](https://en.wikipedia.org/wiki/Insta360) |
| Bambu Lab | Shenzhen, founded 2020 by former DJI staff | 3D printers that are easy to use | [TechNode 2026-10-30](https://technode.com/2026/10/30/how-bambu-lab-turned-3d-printing-into-a-consumer-hit/) |
| Seeed Studio | Shenzhen, founded 2008 by Eric Pan | Open hardware modules (XIAO, reSpeaker), small-batch manufacturing services, runs Maker Faire Shenzhen | [Make:](https://makezine.com/article/technology/maker-pro-qa-eric-pan-seeed-studios/) |
| M5Stack | Shenzhen (location UNVERIFIED in this research) | Stackable ESP32 modules in cases; very good for beginners. Espressif bought a majority stake in 2024. | [Elektor](https://www.elektormagazine.com/news/espressif-acquires-majority-stake-in-m5stack-enhancing-aiot-ecosystem) |
| Espressif | **Shanghai**, not Shenzhen | Makes the ESP32 chips used in a very large number of hobby and IoT devices | [announcement](https://www.newswiretoday.com/news/182045/) |
| EcoFlow | Shenzhen; founder led DJI battery R&D | Portable power | [RobotBelt](https://robotbelt.com/ai-hardware-shenzhen-boom-investors-dji-alumni-robotics-valley/) |
| JLC group (JLCPCB, EasyEDA) | Shenzhen | Cheap PCB fabrication and assembly ordered online, free design tool | [JLCPCB](https://jlcpcb.com/news/jlc-spark-conference-2026) |

### Recent items

- **Bambu Lab**: 2025 revenue reported above RMB 10 billion and a 37% share of shipments of printers under US$2,500. In September 2026 it released its first laser cutter, and a Texas jury awarded Stratasys US$27.6 million for infringement of four patents; Bambu planned to appeal ([TechNode](https://technode.com/2026/10/30/how-bambu-lab-turned-3d-printing-into-a-consumer-hit/)). In April 2026 it was criticised by the open-source community over legal demands to a developer of a slicer fork ([Wikipedia](https://en.wikipedia.org/wiki/Bambu_Lab)).
- **DJI and the US**: DJI is on the FCC Covered List, so new models cannot get the authorisation needed for US sale, and legal challenges were pending. Details differ between sources and change often ([DroneLife 2026-08](https://dronelife.com/2026/08/13/insta360-dji-us-market/), [Rest of World 2026](https://restofworld.org/2026/insta360-us-dji-sanctions-drones-cameras/)). Insta360 is not on the list.
- **DJI alumni**: investors are paying high prices for teams with DJI backgrounds. Examples include AgileX Robotics and FJDynamics ([RobotBelt, 2026-01-22](https://robotbelt.com/ai-hardware-shenzhen-boom-investors-dji-alumni-robotics-valley/)). The area near DJI has been nicknamed "Robot Valley".

The US point matters for you: if you plan to sell a product with a radio (Wi-Fi, Bluetooth) in the US, FCC authorisation rules apply, and the rules about Chinese components and test labs were changing in late 2026. Check the current rules before you design for sale.

## 6. Spaces, programs and communities

### Makerspaces and memberships

- **Chaihuo makerspace** (Nanshan): founded by Seeed's Eric Pan. Listed as hosting irregular workshops and hackathons in 2026 ([Shenzhen Makers directory](https://www.shenzhenmakers.com/community)).
  - **x.factory**: the Chaihuo-linked space and accelerator brand. One third-party guide says its accelerator has been largely dormant since 2024. UNVERIFIED.
  - **Maker Residency**: a [May 2025 global call](https://www.seeedstudio.com/blog/2025/05/29/chaihuo-maker-space-global-call%EF%BD%9Cmaker-residency-program/) offered 1 to 3 months (extendable to 6) in Shenzhen or Chengdu, with a ¥10,000 supply chain package. Seen only in search results; the page refused to open. I found no 2027 call.
- **Trouble Maker** (Huaqiangbei): a hardware makerspace and incubator started in 2016 by Dutch engineer Henk Werner. It has a lab, a machining workshop and coworking. A [2026-02 post](https://troublemakershenzhen.com/why-a-3-month-lab-rat-rebel-membership-is-the-smartest-way-to-start-hardware-development-in-shenzhen/) gives the "Rebel" membership as about ¥4,000 per month on a 3-month term and about ¥3,583 per month on a 6-month term, with some service hours; a cheaper lab-and-desk tier has no listed price. A [paid tour and Q&A](https://scheduler.troublemakershenzhen.com/services/meet-henk-at-troublemaker-huaqiangbei) was listed at US$49 (listing undated). It co-organised a Maker Day at Formnext Asia Shenzhen in August 2026 ([3DPrintingIndustry](https://3dprintingindustry.com/news/new-maker-day-and-dealer-matching-at-formnext-asia-shenzhen-252964/)). Confirm the current address before you go.
- **SZDIY**: a community hackerspace in Nanshan with weekly Thursday evening meetings ([directory](https://www.shenzhenmakers.com/community)). This is probably the cheapest way to meet local builders.

### Accelerators

- **HAX (SOSV)**: began as a Shenzhen hardware accelerator. The main program is now in Newark, New Jersey, and SOSV still has a Shenzhen facility that helps portfolio companies with design and prototyping ([SOSV](https://sosv.com/?p=13994), [HAX program](https://hax.co/program/); both seen in search results only). It is a venture program that takes equity, not a learning residency. Investment terms differ between third-party listings, so read hax.co.
- Others listed in the [directory](https://www.shenzhenmakers.com/community): XbotPark (Dongguan), Shenzhen Foundry, Brinc (Hong Kong). I did not check them.

### University and residency programs

- **MIT "Research at Scale"**: January 3 to 31, 2026, hosted by Chaihuo/Seeed, a CUHK-affiliated lab and SUSTech, with more than 30 students from several universities ([MIT Media Lab](https://www.media.mit.edu/posts/research-at-scale-2026/), [Chaihuo post](https://x.com/chaihuomaker/status/2008005695510393090)). It is a university program, not an open one. The project list is a good picture of one month of work: a LoRa soil sensor, a smart ring taken to a flexible PCB prototype, a small XIAO-based board, a multi-headed robot, a camera array. The [MakerCamp pages](https://seeed-studio.github.io/MakerCamp/2026-01-MIT/affiliates/Willa) hold participant write-ups. A January 2027 run is likely but UNVERIFIED.

### Hackathons, pop-ups and tours

- **Hack Club Fallout**: a free seven-day hardware hackathon in Shenzhen, July 1-7, 2026, for young builders who logged project hours beforehand; a separate "Fallen" program took teenagers to Maker Faire Shenzhen ([Fallout](https://fallout.hackclub.com/), [Fallen](https://fallen.hackclub.com/); details from search results, age rules UNVERIFIED).
- **muShenzhen "Maker City"**: an annual pop-up; the 2026 edition ran about November 20/29 to December 18 (sources give different start dates) with programs and visits across the city ([events list](https://shenzhenmaxxing.com/events/), [directory](https://www.shenzhenmakers.com/community)).
- **Claw Hack and ClawCon Shenzhen**: December 4-6, 2026. See section 7.
- **Tours**: SinovateX Tech Tours, Future Factory cohorts ([directory](https://www.shenzhenmakers.com/community)). Prices and quality not checked.
- **Hacker houses**: a US manufacturing consultant in Shenzhen told Reuters that local firms are setting up "hacker houses" for foreign robotics and AI hardware founders ([syndicated report, 2026-09](https://bworldonline.com/technology/2026/09/04/774691/tech-pilgrims-flock-to-china-as-global-innovation-race-heats-up/); seen in search results, page refused to open). No house was named. I found no public application for one. Treat as UNVERIFIED and do not pay a deposit to an unknown operator.

## 7. The AI hardware boom and agents

### What is being made

- AI glasses, AI plush toys and companions, translation devices, voice recorders and clips, drones, desktop and service robots, robot arms. Sources: [People's Daily](http://en.people.cn/n3/2026/0904/c90000-20496339.html), [ECNS](https://www.ecns.cn/cns-wire/2026-08-06/detail-ihfhziqh0063782.shtml).
- One toy industry source says about 90% of parts for AI toys can be bought around Shenzhen ([search result from the ECNS coverage](https://www.ecns.cn/cns-wire/2026-08-06/detail-ihfhziqh0063782.shtml); UNVERIFIED).
- [Maker Faire Shenzhen 2026](https://makezine.com/article/maker-news/the-maker-renaissance-at-maker-faire-shenzhen-2026/) (December 12-13, Nanshan) had the theme of making in the age of "embodied intelligence", meaning AI that acts through physical machines. Announced exhibits included a swimming robot pet, a restaurant robot, modular open-source servo robots, a cocktail machine with AI dialogue and Seeed's wearable voice devices. This is from a preview; I found no recap.

### How agents appear in the scene

- **Claw Hack Shenzhen** (December 4-5, 2026) had a hardware track about putting AI agents into devices, sensors and robots, using M5Stack boards, Seeed's open-source reBot Arm B601, Pamir's Lapis One and the Autonomous Lamp, with workshops by OpenClaw, M5Stack and Seeed ([OpenClaw announcement](https://openclaw.ai/blog/openclaw-shenzhen-claw-hack-2026)). Partners of the ClawCon conference included Tencent and NVIDIA. Outcomes were not reported in what I found.
- Earlier 2026 OpenClaw meetups and an "Embodied AI x OpenClaw" hackathon (April 12-13) are on the [events list](https://shenzhenmaxxing.com/events/).

So the visible pattern is agents as the software inside or in control of a device. I found little Shenzhen-specific evidence about agents used to **design** hardware (schematics, layout, firmware). That needs separate research.

### The other side

- Margins and competition are hard. Copycats, privacy risk and export compliance are repeated concerns ([industry newsletter, 2026-06](https://uniqueresearch.substack.com/p/src-20260602-01html); seen in search results).
- [China Biz Insider (2026-10-27, corrected 2026-11-17)](https://chinabizinsider.com/chinas-ai-glasses-boom-masks-a-supply-chain-built-on-wishful-thinking/) argues that AI glasses shipment counts do not show whether customers keep the product or whether brands make money. It removed an unsupported "60-70% returns" figure in its correction. Do not repeat that figure if you see it elsewhere.

## 8. Where it is going

- **City policy**: Shenzhen's [embodied intelligence robot action plan for 2025-2027](http://en.people.cn/n3/2025/0304/c90000-20284142.html) targets more than 100 billion yuan of output and more than 1,200 related companies by 2027. A separate [AI terminal plan for 2025-2026](https://www.yicaiglobal.com/star50news/2025_03_046800201005347635222) covers consumer AI devices. These are targets, not results.
- **Foreign builders**: Reuters-syndicated reporting in September 2026 described "tech pilgrims" visiting factories ([The Standard](https://www.thestandard.com.hk/innovation/article/341714/Tech-pilgrims-flock-to-China-as-global-innovation-race-heats-up), search result). No official count of foreign founders exists ([overview](https://olachina.org/foreign-founders-shenzhen)). The city's 2026 commerce work plan says it will "explore" a talent immigration system; no application route had been published ([same](https://olachina.org/foreign-founders-shenzhen)).
- **Likely direction (my judgement, not a sourced fact)**: more robot parts sold as hobby kits, more devices that act as a physical interface for a cloud agent, and more pressure from US and EU rules on radios and Chinese components.

## 9. Planning a 2027 visit

### Calendar

| When | What | Status | Source |
|---|---|---|---|
| Mid-January to early March 2027 | Chinese New Year disruption. New Year's Day is **February 6**. Factories wind down before it and restart slowly. | Date firm; closure length varies by supplier | [SEKO](https://www.sekologistics.com/en/resource-hub/knowledge-hub/china-to-uk-shipping-lunar-new-year-2027/), [Drip Capital](https://www.dripcapital.com/resources/blog/chinese-new-year-2027) |
| Until March 2027 | EasyEDA Spark Program 2026 applications (online, worldwide). Another listing says registration ends 2026-12-31. Check. | Conflicting | [JLCPCB](https://jlcpcb.com/news/jlc-spark-conference-2026), [OSHWLab](https://oshwlab.com/activities/easyeda-spark-2026) |
| April 15 - May 5, 2027 | Canton Fair, Guangzhou (phase 1, April 15-19, covers electronics). A trade sourcing fair, not a maker event. | Check organiser site | [guide](https://showsourcing.app/blog/canton-fair-guide/) |
| September 8-10, 2027 | ELEXCON electronics and embedded expo, Shenzhen | Announced | [listing](https://www.eventseye.com/fairs/f-elexcon-7889-1.html), [organiser account](https://x.com/elexconchina) |
| 2027, date not found | 5th JLC Spark Conference | Planned | [JLCPCB](https://jlcpcb.com/news/jlc-spark-conference-2026) |
| Late 2027, UNVERIFIED | Maker Faire Shenzhen, China Hi-Tech Fair (usually November), muShenzhen | Based on past pattern only | [directory](https://www.shenzhenmakers.com/community) |

A practical window for a first visit is March to May or September to December.

### Entry rules (verify before booking)

- China's 30-day visa-free list covers 50 countries; US citizens are not on it ([overview](https://olachina.org/foreign-founders-shenzhen), [US guide](https://firsttripchina.com/guide/visa/us)). Citizens of many European countries are.
- A 240-hour (10-day) visa-free **transit** policy covers 57 countries including the US at listed ports. It requires an onward ticket to a third country or region ([Klook](https://www.klook.com/en-US/blog/china-visa-free-us-citizens/); the official authority is the National Immigration Administration).
- Business visits are allowed under visa-free entry; work is not. Working in China needs a work permit, Z visa and residence permit ([overview](https://olachina.org/foreign-founders-shenzhen)).
- Set up mobile payment, a data connection and any VPN before you arrive. An MIT resident wrote a guide on these points ([Research at Scale](https://www.media.mit.edu/posts/research-at-scale-2026/)). Check the legal position of VPN use yourself.

## 10. Suggested path for this learner

This section is advice, not sourced fact.

1. January to March 2027, at home: get an M5Stack or Seeed XIAO ESP32 board, a multimeter and a breadboard. Learn voltage, current, resistance, power, digital versus analog pins, I2C and SPI, and battery safety. Let a coding agent write firmware, but read the wiring and datasheets yourself.
2. Spring: design one small PCB in EasyEDA or KiCad and order five from JLCPCB or Seeed. Expect the first revision to have an error.
3. Summer: print an enclosure and learn basic CAD.
4. Autumn: visit Shenzhen with a working prototype and a written list of questions. Book one tour or a short makerspace membership. Walk Huaqiangbei with a parts list.

## Open questions

- Is the Chaihuo Maker Residency open for 2027, and does x.factory still run any program?
- Are there real, named hacker houses for foreign hardware builders, with public terms and reviews?
- Will Maker Faire Shenzhen, muShenzhen and ClawCon have 2027 editions, and on what dates? Is there an electronica South China or TCT Asia Shenzhen date that matters? Not checked in enough depth.
- What did the December 2026 events (Claw Hack, Maker Faire) actually produce?
- How are Shenzhen engineers using agents for schematic, layout, firmware and factory communication?
- What does HAX's Shenzhen facility offer to teams that are not in its portfolio?
- What are the current Trouble Maker prices and address?
- Which FCC and tariff rules will apply in 2027 to a small US builder who imports boards and modules from Shenzhen? Tariffs were not researched here.
