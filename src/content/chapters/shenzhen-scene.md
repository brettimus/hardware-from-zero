## Why a city matters to your first project

In software, you find a bug, change a line and run the test again. The wait is seconds or minutes. In hardware, a change often needs a new physical part. Someone must make it and deliver it. You then assemble it, test it and find the next fault.

This chapter calls that sequence the **test loop**: change, make, deliver, assemble, test. Your progress depends on how many loops you complete, because most first versions contain errors. Shenzhen is a city in southern China where this loop can be very short.

You do not need to go there to start. But you will buy boards, modules and tools from its companies. It helps to know what the city does well and which claims about it are weak.

<div class="note">

**Read the numbers with care.** Many 2026 figures about Shenzhen come from Chinese state media and district offices. Many were published around the Asia-Pacific Economic Cooperation (APEC) leaders' meeting, which the city hosted in November 2026. They are not independently audited. This chapter names the source next to each figure.

</div>

## Supplier density shortens the test loop

A simple electronic product depends on many suppliers:

- Chips, such as the processor and the sensors.
- Passive parts, which are small components such as resistors and capacitors.
- A printed circuit board (PCB), the flat board that holds and connects the parts.
- Assembly, which means soldering the parts to the board.
- Often a battery, a screen, an enclosure and packaging.

Some of these are stock parts. You buy them ready-made. Others are custom parts. A factory makes them from your files.

<figure>
<svg viewBox="0 0 720 310" role="img" aria-label="Block diagram. Stock parts (chips, passives, battery, screen) and custom parts (PCB, enclosure, packaging) both go to assembly, then to test. When the test finds a fault, a new version goes back to the custom parts.">
<defs>
<marker id="sz-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker>
<marker id="sz-b" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" style="fill:var(--mat)"/></marker>
</defs>
<rect x="16" y="16" width="336" height="130" rx="6" fill="none" stroke="currentColor" stroke-dasharray="5 4"/>
<rect x="368" y="16" width="336" height="130" rx="6" fill="none" stroke="currentColor" stroke-dasharray="5 4"/>
<g fill="currentColor" font-size="15" font-weight="600" text-anchor="middle">
<text x="184" y="44">Stock parts: buy and carry</text>
<text x="536" y="44">Custom parts: made from files</text>
</g>
<g stroke="currentColor" style="fill:var(--paper)">
<rect x="28" y="66" width="74" height="54" rx="4"/>
<rect x="108" y="66" width="74" height="54" rx="4"/>
<rect x="188" y="66" width="74" height="54" rx="4"/>
<rect x="268" y="66" width="74" height="54" rx="4"/>
<rect x="380" y="66" width="100" height="54" rx="4"/>
<rect x="486" y="66" width="100" height="54" rx="4"/>
<rect x="592" y="66" width="100" height="54" rx="4"/>
</g>
<g fill="currentColor" font-size="14" text-anchor="middle">
<text x="65" y="98">Chips</text>
<text x="145" y="98">Passives</text>
<text x="225" y="98">Battery</text>
<text x="305" y="98">Screen</text>
<text x="430" y="98">PCB</text>
<text x="536" y="98">Enclosure</text>
<text x="642" y="98">Packaging</text>
</g>
<g fill="none" stroke="currentColor" stroke-width="2">
<path d="M160 146V211" marker-end="url(#sz-a)"/>
<path d="M430 146V180H240V211" marker-end="url(#sz-a)"/>
<path d="M280 236H336" marker-end="url(#sz-a)"/>
</g>
<rect x="120" y="213" width="160" height="46" rx="4" stroke="currentColor" style="fill:var(--pink)"/>
<rect x="340" y="213" width="140" height="46" rx="4" stroke="currentColor" style="fill:var(--yellow)"/>
<text x="200" y="241" font-size="15" text-anchor="middle" fill="currentColor">Assembly</text>
<text x="410" y="241" font-size="15" text-anchor="middle" fill="#1a1b3a">Test</text>
<path d="M480 236H600V150" fill="none" stroke-width="3" style="stroke:var(--mat)" marker-end="url(#sz-b)"/>
<text x="500" y="262" font-size="14" style="fill:var(--mat)">Fault found: new version</text>
<text x="360" y="295" font-size="14" text-anchor="middle" fill="currentColor">Each arrow is a trip or a delivery. Distance sets how long it takes.</text>
</svg>
<figcaption>A simplified dependency chain. In Shenzhen, many of these arrows are a subway ride. For you at home, many of them are a parcel.</figcaption>
</figure>

A comparison shows the effect. These numbers are assumptions, not quotes. A factory needs 2 days to make a board. You need 2 days to assemble and test it. An international parcel takes 7 days. A local pickup happens on the same day.

- **Far from the factory:** 2 + 7 + 2 = 11 days per version. Three versions take 33 days.
- **Near the factory:** 2 + 0 + 2 = 4 days per version. Three versions take 12 days.

<figure>
<svg viewBox="0 0 720 230" role="img" aria-label="Timeline of three board versions. Far from the factory: each version is 2 days make, 7 days ship, 2 days test, and the third ends on day 33. Near the factory: each version is 2 days make and 2 days test, and the third ends on day 12.">
<g fill="currentColor" font-size="15" font-weight="600">
<text x="16" y="59">Far</text>
<text x="16" y="129">Near</text>
</g>
<g stroke="currentColor">
<g style="fill:var(--yellow)">
<rect x="100" y="34" width="36" height="40"/><rect x="298" y="34" width="36" height="40"/><rect x="496" y="34" width="36" height="40"/>
<rect x="100" y="104" width="36" height="40"/><rect x="172" y="104" width="36" height="40"/><rect x="244" y="104" width="36" height="40"/>
<rect x="100" y="188" width="18" height="18"/>
</g>
<g style="fill:var(--pink)">
<rect x="136" y="34" width="126" height="40"/><rect x="334" y="34" width="126" height="40"/><rect x="532" y="34" width="126" height="40"/>
<rect x="260" y="188" width="18" height="18"/>
</g>
<g style="fill:var(--paper)">
<rect x="262" y="34" width="36" height="40"/><rect x="460" y="34" width="36" height="40"/><rect x="658" y="34" width="36" height="40"/>
<rect x="136" y="104" width="36" height="40"/><rect x="208" y="104" width="36" height="40"/><rect x="280" y="104" width="36" height="40"/>
<rect x="410" y="188" width="18" height="18"/>
</g>
</g>
<g font-size="14" text-anchor="middle" fill="#1a1b3a">
<text x="118" y="59">2</text><text x="316" y="59">2</text><text x="514" y="59">2</text>
<text x="118" y="129">2</text><text x="190" y="129">2</text><text x="262" y="129">2</text>
</g>
<g font-size="14" text-anchor="middle" fill="currentColor">
<text x="199" y="59">7</text><text x="397" y="59">7</text><text x="595" y="59">7</text>
<text x="280" y="59">2</text><text x="478" y="59">2</text><text x="676" y="59">2</text>
<text x="154" y="129">2</text><text x="226" y="129">2</text><text x="298" y="129">2</text>
</g>
<g font-size="14" fill="currentColor">
<text x="694" y="94" text-anchor="end">Day 33</text>
<text x="326" y="129">Day 12</text>
<text x="126" y="202">Make (days)</text>
<text x="286" y="202">Ship (days)</text>
<text x="436" y="202">Assemble and test (days)</text>
</g>
</svg>
<figcaption>Three board versions with the assumed times from the text. Shipping uses 21 of the 33 days in the far case. The factory and test times are equal in both cases.</figcaption>
</figure>

The difference is only transport. The nearby factory and engineer do not work faster.

### Where the software comparison holds, and where it fails

You can think of the city as a package registry on your local network, connected to a fast continuous integration (CI) system. You fetch a dependency quickly, build, and see the failure quickly. That part of the comparison holds.

It fails in three ways:

1. **Every part is physical stock.** It can sell out. A second purchase can come from a different batch.
2. **Custom work has a minimum order quantity (MOQ).** This is the smallest order that a supplier accepts. You cannot always buy one.
3. **There is no checksum.** A part can be copied, used or falsely marked. You must inspect and test it.

### Density does not replace knowledge

It is a common mistake to think that Shenzhen will supply the skill that you do not have. It will not. If you cannot find out why a board failed, a fast loop gives you more failed boards. Speed helps only when each loop answers a question.

Seeed Studio founder Eric Pan makes a related point. Pan says that good materials exist all over the world. [Pan values the process knowledge in the factories more](https://theamphour.com/736-seeed-in-shenzhen-with-eric-pan/), and the team learns it from the workers there.

You can also shorten your loop at home. Test the idea on a ready-made development board first. Collect several fixes into one order. Order two variants together when you are unsure. Each method removes a delivery. The [ordering chapter](/learn/ordering-and-bring-up) shows how to do this.

## Huaqiangbei: the parts market

Huaqiangbei is the electronics market district in Shenzhen. A [Xinhua report carried by People's Daily](http://en.people.cn/n3/2026/1031/c90000-20514309.html) on 31 October 2026 gives its size: 1.45 square kilometres, 35 specialised markets and more than 115,000 registered businesses. A district official put the traffic at about 750,000 visits per day.

The district sells components, tools and development boards. It also sells finished consumer goods, such as phones and drones. The balance is changing. The same report says that AI-related products were 61% of electronic products in the area as of July 2026, against 41% in 2025. This is district data. The report does not explain what counts as an AI product, so use it as a sign of direction, not as a measurement.

You will also see impressive stories about speed. A Dutch founder said that a software and hardware prototype can be made in 24 to 72 hours. Henk Werner, who runs the Trouble Maker workspace, described one part whose cost fell from about USD 150 to about USD 15 after a redesign. Both are in [this overview of foreign founders](https://olachina.org/foreign-founders-shenzhen). They show what is possible for people with experience and contacts, not what you should expect.

Copies are part of the market too. A [visitor guide](https://www.startinchina.com/shopping/huaqiangbei-electronics-market/) tells buyers to expect refurbished or copied phones and memory cards with a false capacity. It advises you to test a device before you pay.

## How the scene developed

### Shanzhai: fast copies and variations

**Shanzhai** literally means "mountain stronghold". It is the name for the informal, fast-copying electronics industry of the region around Shenzhen. [Wikipedia's history](https://en.wikipedia.org/wiki/Shanzhai) describes these steps:

- In the early 2000s, small makers sold simple copies of DVD and MP3 players.
- By the end of 2006, shanzhai phones had an estimated 30% of China's domestic phone market.
- In 2008 and 2009, shanzhai smartphones reached their peak, at about USD 100 to 150 each.
- In the 2010s, the industry declined in China as established brands grew.

Cheap MediaTek phone chips made much of this possible. When one chip does most of the work of a phone, a very small team can build a phone. The team can then spend its time on the case, the battery or an unusual feature.

### Gongkai: shared, but not open source

The engineer Andrew "bunnie" Huang [described this system in 2014](https://www.bunniestudios.com/blog/2014/from-gongkai-to-open-source/). Huang used the word **gongkai** for a practice seen in Shenzhen. People openly passed around schematics (circuit drawings) and chip documents, although some were marked "confidential".

Huang chose the word to separate it from *kaiyuan*, the Chinese word for open source. The difference is permission. Open source gives you a written licence that states your rights. Gongkai gives you access to a file, but no licence. The sharing does not always follow the law.

The practice continued because it helped both sides. Small teams got the knowledge that they needed to build a phone. The chip company sold more chips. Huang noted that small Western teams often faced large minimum purchases, high deposits and incomplete documents for similar chips.

One result is still visible, although this is general background and not verified with a 2026 source. Much consumer electronics starts from a **reference design**, a complete example circuit that a chip maker or design company supplies. A "solution house" may sell a working board, and a brand adds its own case and software.

<div class="note">

**Access is not permission.** A file on a forum or from a supplier may contain a useful circuit. That does not give you the right to sell a product that uses it. Look for a licence. Get legal advice before you use such a design in a product. The chapter on [what "open" means](/learn/what-people-build) covers licences.

</div>

## Companies to know

Each of these companies shows you something different about hardware.

| Company | Base | What it shows a beginner |
|---|---|---|
| [Seeed Studio](https://makezine.com/article/technology/maker-pro-qa-eric-pan-seeed-studios/) | Shenzhen | You can start with a small module and later have boards made by the same firm. It makes the XIAO boards. |
| [M5Stack](https://m5stack.com/about-us) | Shenzhen | A development board can come in a case, with a screen and plug-in sensors. |
| [Espressif](https://www.newswiretoday.com/news/182045/) | Shanghai | One well-documented chip family, the ESP32, can support a large hobby community. |
| [JLC group](https://jlcpcb.com/news/jlc-spark-conference-2026) | Shenzhen | You can order boards and assembly online (JLCPCB) and design them in a free tool (EasyEDA). |
| [Bambu Lab](https://technode.com/2026/10/30/how-bambu-lab-turned-3d-printing-into-a-consumer-hit/) | Shenzhen | A workshop tool can become an easy consumer product. It makes 3D printers. |
| [DJI](https://en.wikipedia.org/wiki/DJI) | Shenzhen | One large company can train many later founders. It makes drones and cameras. |
| [Insta360](https://en.wikipedia.org/wiki/Insta360) | Shenzhen | A founding team with software training can build cameras. |
| [EcoFlow](https://robotbelt.com/ai-hardware-shenzhen-boom-investors-dji-alumni-robotics-valley/) | Shenzhen | Battery knowledge can move from drones to portable power. |

The companies are also connected. Former DJI staff founded Bambu Lab. EcoFlow's founder led battery development at DJI. Espressif [bought a majority stake in M5Stack](https://www.elektormagazine.com/news/espressif-acquires-majority-stake-in-m5stack-enhancing-aiot-ecosystem) in 2024. People take process knowledge with them when they move, and investors [pay high prices for teams with a DJI background](https://robotbelt.com/ai-hardware-shenzhen-boom-investors-dji-alumni-robotics-valley/).

Two recent events show limits that good engineering does not remove:

- **Patents.** Bambu Lab reported 2025 revenue above RMB 10 billion. In September 2026, a Texas jury found that it infringed four Stratasys patents and [awarded USD 27.6 million](https://technode.com/2026/10/30/how-bambu-lab-turned-3d-printing-into-a-consumer-hit/). Bambu Lab plans to appeal.
- **Market access.** DJI is on the Covered List of the US Federal Communications Commission (FCC). This is a list of equipment that the FCC treats as a national security risk. New DJI models [cannot get the authorisation](https://dronelife.com/2026/08/13/insta360-dji-us-market/) that they need for US sale. Legal challenges were pending, and the details change often.

The second point can affect you. A product with Wi-Fi or Bluetooth needs FCC authorisation before you sell it in the US. The rules on Chinese components and test labs were changing in late 2026. Check them before you design a product for sale.

## The 2026 boom: AI inside devices

The main theme of 2026 is AI in physical products. [State media reports](http://en.people.cn/n3/2026/0904/c90000-20496339.html) and event programmes show glasses, toys, voice recorders, drones, robots and robot arms. You will often read the term **embodied intelligence**. It means AI that acts through a physical machine.

Sales reports do not prove that people keep using these products. An [industry analysis of AI glasses](https://chinabizinsider.com/chinas-ai-glasses-boom-masks-a-supply-chain-built-on-wishful-thinking/) argues that shipment counts do not show whether customers keep the glasses or whether brands make money.

### Agents run in devices more than they design them

Agents have also reached local events. [Claw Hack Shenzhen](https://openclaw.ai/blog/openclaw-shenzhen-claw-hack-2026), planned for 4 and 5 December 2026, announced a hardware track. Builders could connect agents to M5Stack boards, Seeed's open-source reBot Arm and other devices. We found no published results.

In this pattern, the agent is part of the product. A small computer in the device sends sensor data to a model and carries out the reply. If you write software, you already know much of this work.

Agents that *design* hardware are a different topic, and there is much less evidence from Shenzhen. In [an October 2026 interview](https://theamphour.com/736-seeed-in-shenzhen-with-eric-pan/), Eric Pan separated the two parts of the work:

- **Firmware**, the software that runs on the device: AI tools help the team a lot. Pan now uses them to write firmware too.
- **PCB design**: the team does not use AI for it. They have professional engineers, and Pan says that AI is not ready to compete with them.

This is one company's experience, not a survey. For your own work, let an agent write firmware early, but check its circuits and layouts with care. See [coding agents for hardware](/learn/agents-for-hardware).

Pan also gives advice that may save you months. The company now often tries to convince people *not* to build new hardware. Pan says that it is faster and more reliable to customise an existing device, or to put your own firmware on it. Before you design a board, look for a product that already has the parts you need.

### Policy targets are not results

The city's [robot action plan for 2025 to 2027](http://en.people.cn/n3/2025/0304/c90000-20284142.html) aims for more than 1,200 related companies and more than 100 billion yuan of output by 2027. These numbers do not describe what exists today.

## Spaces and programs, and what they are for

There is no single programme to join. Each option serves a different person.

**To meet people**, look for community spaces. SZDIY is a community hackerspace with weekly evening meetings. Chaihuo is a makerspace started by Eric Pan of Seeed. A [local directory](https://www.shenzhenmakers.com/community) lists both. Chaihuo is also linked to the x.factory brand. One guide says that x.factory's accelerator has been mostly inactive since 2024, but this is not verified.

**To rent a bench**, look at Trouble Maker in Huaqiangbei. A [February 2026 post](https://troublemakershenzhen.com/why-a-3-month-lab-rat-rebel-membership-is-the-smartest-way-to-start-hardware-development-in-shenzhen/) lists one membership at about RMB 4,000 per month for a three-month term. Confirm the price and the address before you plan around them.

**To raise money**, some teams apply to an accelerator such as [HAX](https://hax.co/program/). It invests in a company and takes equity, which is a share of the ownership. It began in Shenzhen, but its headquarters are now in Newark, New Jersey. It is not a course for beginners.

**To study or join an event**, the options are narrower. MIT's [Research at Scale](https://www.media.mit.edu/posts/research-at-scale-2026/) brought residents to Shenzhen in January 2026, but it is a university programme. [Hack Club Fallout](https://fallout.hackclub.com/) was a hardware hackathon for young builders in July 2026. muShenzhen is a [yearly pop-up event](https://shenzhenmaxxing.com/events/) with talks and visits. We found no confirmed 2027 dates for MIT's programme or muShenzhen.

<div class="note">

**Be careful with "hacker houses".** A September 2026 [news report](https://bworldonline.com/technology/2026/09/04/774691/tech-pilgrims-flock-to-china-as-global-innovation-race-heats-up/) says that local firms are setting up shared houses for foreign hardware founders. We found no named house with public terms, so this is not verified. Do not pay a deposit to an operator that you cannot check.

</div>

The [scene page](/scene) has the full list of people and places.

<div class="note ring">

**A ring project in one month.** One Research at Scale resident came from a software background and worked on a [smart ring for behaviour change](https://seeed-studio.github.io/MakerCamp/2026-01-MIT/Michelle). With a local collaborator and Seeed's help, the resident found components, tested them and designed the PCBs. They reached a prototype on a flexible printed circuit (FPC), a thin board that can bend. When they wrote the report, parts were on their way to a factory for assembly. So one month gave a prototype, not a finished ring. They also had expert help. The [ring case study](/learn/ring-case-study) shows what remains after this stage.

</div>

## Do you need to go?

No, not to start. JLCPCB, Seeed and M5Stack sell online and ship internationally. Your first problems will be a wrong pin, a weak power supply or a misunderstood datasheet. You can solve these at your own desk.

A visit becomes useful when distance is your main limit. This happens when you have a working prototype and questions that a parcel cannot answer. For example, you may need to compare ten batteries by hand, or ask a factory why it cannot make your enclosure. "How do I make a ring?" is too broad. "Can you mould this wall at 0.8 mm?" is a question that a factory can answer.

So learn first, and travel with a prototype and a list. The [trip chapter](/learn/visiting-shenzhen) covers dates, entry rules and a day plan.

<div class="note try">

**Measure your own loop time.** You will order one development board from a Shenzhen company and record each delay.

1. Check the [kit list](/kit) first. If it already includes a Seeed or M5Stack board, use that order. Do not buy a second board for this task.
2. Choose one board from the [Seeed XIAO series](https://www.seeedstudio.com/XIAO-Series-and-accessories.html) or the [M5Stack shop](https://shop.m5stack.com/). Read the shipping time, tax and duty at checkout before you pay.
3. Write down the order date, and the country that the parcel ships from. A local warehouse gives a much shorter time than a direct order from China.
4. Write down the dispatch date and the delivery date.
5. Write down the date when your first program runs on the board.
6. Calculate three numbers: order to dispatch, dispatch to delivery, and delivery to first program.
7. Multiply the total by three. This is a rough estimate for three versions of a project at your desk.

**Expected result:** you have three measured delays and you know which one is largest. If delivery is the largest, combine changes into fewer orders. If your own bench time is the largest, a trip to Shenzhen would not help much yet. Expect longer delays near Chinese New Year, which is on 6 February 2027.

</div>

## Where to go deeper

- [From Gongkai to Open Source](https://www.bunniestudios.com/blog/2014/from-gongkai-to-open-source/) by bunnie Huang. This is the original explanation of gongkai, with the legal and practical arguments.
- [Seeed in Shenzhen, The Amp Hour 736](https://theamphour.com/736-seeed-in-shenzhen-with-eric-pan/). Eric Pan talks for an hour about suppliers, AI tools and customising existing products.
- [Research at Scale 2026](https://www.media.mit.edu/posts/research-at-scale-2026/). The project reports show what people finish in one month.
- [The New Essential Guide to Electronics in Shenzhen](https://www.crowdsupply.com/machinery-enchantress/the-new-essential-guide-to-electronics-in-shenzhen). This book helps you buy parts and talk to sellers when you do not speak Chinese.
