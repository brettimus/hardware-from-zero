Checked: 2026-12-22

# Prototype to small product, and a first trip to Shenzhen in 2027

How to read this: "Official" means a government or standards body page. "Vendor" means a company that sells the service it describes, so its prices are rough guides only. "UNVERIFIED" means the claim was not confirmed on a primary page. Some official links below were seen only as search results. Open them again before you spend money.

## Part A. From prototype to small product

### A1. The build stages

Factories and hardware teams use these names.

| Stage | Question it answers | What you have at the end |
|---|---|---|
| Proof of concept | Can the idea work at all? | Dev boards, wires, a rough printed case |
| EVT (engineering validation test) | Does the design function? | Your own PCB, close to the final parts |
| DVT (design validation test) | Does it survive real use and pass certification? | Final shape, final materials, test reports |
| PVT (production validation test) | Can the factory make it repeatably? | Production line, test fixtures, yield numbers |
| MP (mass production) | Ship | Product |

Build quantities depend on the company. Published ranges do not agree: EVT is often a few units to a few tens, while DVT and PVT range from tens to hundreds, and much more at large firms ([Instrumental's guide](https://instrumental.com/build-better-handbook/evt-dvt-pvt), [Embedded Artistry field manual](https://embeddedartistry.com/fieldmanual-terms/engineering-validation-and-test/)). For a first product of 100 to 500 units, you can run small versions: 5 boards, then 10 to 20, then a pilot of 20 to 50. That scaling is a suggestion, not a standard.

A "golden sample" is an approved reference unit. The factory and the inspector compare production units against it. Keep one, and leave a signed one at the factory.

### A2. Money words

- **BOM (bill of materials):** every part in one unit, with price and supplier. Include the battery, screws, cable, label and box.
- **COGS / landed cost:** BOM plus assembly, test, scrap, packaging, freight, duty and platform fees. This is the number that matters.
- **NRE (non-recurring engineering):** one-time costs. Design work, moulds, test fixtures, stencils, certification.
- **MOQ (minimum order quantity):** the smallest order a supplier accepts. It applies to custom parts (displays, batteries, moulded parts, printed boxes) more than to standard chips.
- **Tooling:** the injection mould. One vendor range is about $2,000 to $10,000 for aluminium prototype moulds and far more for hardened steel ([MakerStage](https://www.makerstage.com/resources/injection-molding-costs)). Another guide gives about $3,000 to $12,000 for a single-cavity aluminium mould ([anvol.dev](https://anvol.dev/costs/)). Vendor figures.

A practical rule for unit economics (a rule of thumb, not sourced data): if you sell direct, aim for a price of at least 2.5 to 3 times landed cost. If a distributor takes part of the sale, you need more. The case study below shows why.

Cheaper paths for small runs: 3D printing or CNC instead of a mould, an off-the-shelf enclosure, or a bare board. One vendor example puts the break-even between a $4,000 mould and $15 printed cases near 300 units ([anvol.dev](https://anvol.dev/costs/)). Your break-even will differ.

### A3. Case studies with real numbers

**1. ESP32 Rainbow (atomic14), Crowd Supply, 2025** ([retrospective](https://www.atomic14.com/2025/07/21/crowd-funding-retro)). This is the most useful first-hand account found.
- 300 units made, about 280 sellable.
- Retail $99; distributor price $56. Much of the volume went at the distributor price.
- Revenue £12,839.57. Cost of goods £8,565.66 (about £30.60 per unit), including £740 import duty.
- Platform and payment fees $2,214 (about $18.76 per item), with an 11% crowdfunding fee.
- Certification about £506 in total: advice €298.80, CE EMC test RMB 1,800, plus shipping.
- Gross profit £4,273.91. After the author priced 436 hours of own labour, the result was about -£1,050. Unsold stock could add about £1,000.
- The certification cost is low. Do not assume yours will be. It covered CE/UKCA EMC for this product, not a full radio plus battery programme.

**2. Piaf, a prototype built in Shenzhen with AI agents** ([post by Thibault Mathian](https://livingmechanisms.com/blog/piaf-in-shenzhen/)).
- About €718 for 5 assembled boards (€385, including €125 rush fee), 2 CNC aluminium cases (about €200), sensors and display (about €84) and supplies (€50).
- 15 days from start to flying home. Schematics were made with an AI model; files were kept in Git so agents stayed consistent.
- A display connector was wrong. The author found the part through a Huaqiangbei contact and had 5 boards reworked there in about 3 hours.
- Lesson for you: agents can produce a board, but the author could not review it alone and says luck played a part.

**3. Vendor planning ranges (not measured results).** For a connected consumer device taken to real production, guides quote NRE from tens of thousands of dollars to several hundred thousand euros ([BetterDevices](https://betterdevices.io/blog/the-true-cost-of-building-an-iot-device-in-2026-a-hardware-accurate-breakdown/)). Vendor certification estimates fall roughly between $10,000 and $60,000 ([Hubble](https://hubble.com/community/comparisons/the-real-cost-of-building-iot-hardware-a-breakdown/), [BetterDevices](https://betterdevices.io/blog/the-true-cost-of-building-an-iot-device-in-2026-a-hardware-accurate-breakdown/)). These describe professional development programmes. A solo maker who uses a certified radio module and no mould spends much less, as case 1 shows.

### A4. Factories, agents, quality

**Ways to get units made, from easiest:**
1. Online PCB assembly (JLCPCB, PCBWay, Seeed). No relationship needed.
2. A small assembly house or "turnkey" partner that also sources parts and boxes.
3. A contract manufacturer (builds your design) or ODM (sells you their design, modified).
4. A sourcing agent who finds suppliers and follows up for a fee or margin.

**Before you choose a factory:** ask for the same written quote package from at least three (Gerber files, BOM, assembly drawing, test procedure, quantity, packaging). Ask who buys the parts, who owns the mould and files, what the defect allowance is, and whether they subcontract. Start with a paid sample, then a small pilot. Deposits of 30 to 50% are commonly described ([Glencoyne](https://www.glencoyne.com/guides/deeptech-hardware-budget-planning)). Tie the balance to passing inspection.

**Quality control:**
- **AQL** (acceptable quality limit) is a sampling rule: inspect a sample, then accept or reject the lot. A common setting quoted is 2.5 for major defects, 4.0 for minor, 0 for critical. For a lot of a few hundred units, testing every unit electrically is normal and better.
- Third-party pre-shipment inspection is commonly quoted at about $200 to $350 per inspector-day ([QualityInspection.org](https://qualityinspection.org/inspection-china-cost/), [V-Trust](https://www.v-trust.com/QualityControl/PreShipmentInspection.aspx); vendors).
- **Test jig:** a fixture with spring pins (pogo pins) that touch test points on the board, flash firmware, run checks and print pass or fail. Add test points in your first PCB. Writing jig software is a task where your software skill and coding agents help directly. No sourced price for jigs was found.

### A5. Certification and law

This is not legal advice. Rules differ by product. Radio and lithium batteries add the most work.

**Use a pre-certified module.** A module such as an ESP32 or nRF52 module carries its own radio approval. In the US, the module grant does not cover unintentional emissions from your circuit: the host maker must still handle FCC Part 15 Subpart B ([KDB 996369 slides, FCC](https://fcc.gov/sites/default/files/32-KDB-996369-Modules-TCB_Oct_2023.pdf), [Ezurio guide](https://www.ezurio.com/resources/white-papers/fcc-guidance-on-transmitter-modules)). Follow the module's antenna and layout conditions, or the approval does not apply to you. A module also does not certify your product for CE; you must still assess the whole product.

**United States (FCC).** In 2025 and 2026 the FCC restricted which test labs it accepts, including labs tied to foreign adversaries, and in October 2026 voted on reciprocity limits for labs in other countries ([Wiley summary](https://www.wiley.law/alert-FCC-Further-Restricts-Foreign-Participation-in-Equipment-Authorization-Program-Seeks-Comment-on-Additional-Bad-Labs-Safeguards), [FCC fact sheet](https://docs.fcc.gov/public/attachments/DOC-425721A1.pdf)). Before you pay a lab in China for an FCC report, check that the FCC still recognises it.

**EU: CE and RED.** Radio products fall under the Radio Equipment Directive. Since 1 August 2025, cybersecurity requirements (network protection, personal data, fraud) apply to many internet-connected and wearable radio devices. The EN 18031-1, -2 and -3 standards can support self-assessment, but only where the Official Journal restrictions do not apply, for example certain password choices ([Reed Smith](https://www.reedsmith.com/our-insights/blogs/viewpoints/102ktki/red-eu-cybersecurity-obligations-for-iot-products-from-august-2025/), [Spanish government EN 18031 guide](https://digital.gob.es/content/dam/portal-mtdfp/avance-digital/telecomunicacion-e-infraestructuras-digitales/areas_interes/equipos-telecomunicacion/documents/Guia-aplicacion-EN-18031.pdf)).

**EU Cyber Resilience Act** ([Commission summary](https://digital-strategy.ec.europa.eu/en/policies/cra-summary), [policy page](https://digital-strategy.ec.europa.eu/en/policies/cyber-resilience-act)):
- In force 10 December 2024.
- **11 September 2026:** manufacturers must report actively exploited vulnerabilities and severe incidents (first warning within 24 hours). This is active now.
- **11 December 2027:** most other duties apply: risk assessment, security requirements, vulnerability handling over a stated support period, documentation, CE marking.
- Covers software as well as hardware. Non-commercial open source is generally outside scope. Microenterprises are not fined for missing the 24-hour deadline, but still have duties.
- If you plan to sell a connected product in the EU in 2028, design for this from the start: signed updates, no default passwords, a contact for security reports.

**Batteries.**
- **UN38.3:** transport safety tests for lithium cells and batteries. Shippers need the test summary. Buy cells only from suppliers who give you a real one; a general "passes" statement is not enough ([PHMSA summary guide](https://www.phmsa.dot.gov/sites/phmsa.dot.gov/files/2024-09/Lithium-Battery-Test-Summary-2024.pdf)).
- **EU Battery Regulation:** from **18 February 2027**, portable batteries in appliances placed on the market must in general be removable and replaceable by the user, with exemptions (for example some wet-use devices) ([commentary](https://ecocomply.ai/blog/eu-batteries-regulation-removability-2027); check EUR-Lex). This matters for rings and other sealed wearables. Whether a given wearable is exempt is UNVERIFIED.

**Other EU duties** (secondary sources, check the official texts):
- **GPSR** (since 13 December 2024): product safety information, and an EU-based responsible person if the maker is outside the EU ([overview](https://eugpsr.de/en/blog/small-electrical-product-gpsr-compliance)).
- **WEEE, packaging and battery producer registration:** generally per country of sale, for example stiftung EAR in Germany ([overview](https://flexlogistics.eu/eu-electronics-compliance-guide/)). This fixed overhead can make you sell to only a few countries at first.

**Also:** RoHS (restricted substances) is part of CE. The UK has its own rules. Product liability insurance is worth a quote before you sell anything with a battery.

A sensible low-risk first product: USB-powered, no battery, certified radio module or no radio, sold in one market.

### A6. Selling: crowdfunding, Crowd Supply, direct

- **Kickstarter style:** large general audience; you handle fulfilment. Good when you already have an audience.
- **Crowd Supply:** focused on open and technical hardware, curated, all-or-nothing. Fee typically 12% of pledges plus 3.75% card processing and per-item fulfilment fees; fulfilment works through its parent company Mouser ([guide: how funds are received](https://www.crowdsupply.com/guide/how-are-funds-received), [apply](https://www.crowdsupply.com/apply); read through search results because direct fetch returned 403). The atomic14 campaign paid 11%. Terms vary by agreement.
- **Direct or Tindie-style shop:** lowest volume, no funding risk beyond your stock.

Crowdfunding money arrives before production but it is a delivery promise. Price in a failed batch, a redesign and tariffs.

**Small batch economics, in short:** build 10 by hand, 50 to 200 with online assembly, and buy a mould only after people have paid for the product. Count your hours.

**US import duty:** the $800 de minimis exemption is suspended for commercial shipments from all countries, and a law ends it in July 2027 ([Federal Register, June 2026](https://www.federalregister.gov/documents/2026/06/24/2026-12670/indefinite-suspension-of-the-de-minimis-exemption-for-merchandise-arriving-through-all-modes-other)). Budget duty and broker fees on every sample shipment to the US.

### A7. Open hardware licences and OSHWA certification

- **CERN-OHL v2** has three variants: S (changes must be shared), W (weak sharing duty), P (permissive) ([CERN](https://cern-ohl.web.cern.ch/), [licensing guidance](https://ospo.docs.cern.ch/recommendations/licensing)). License firmware (MIT, Apache-2.0, GPL) and documentation (CC BY or CC BY-SA) separately.
- **OSHWA certification:** self-certification. You share your own design, give datasheets access for third-party parts, register each product and renew yearly ([requirements](https://certification.oshwa.org/requirements.html), [process](https://certification.oshwa.org/process.html), [application](https://application.oshwa.org/apply)). Reported free ([Raspberry Pi magazine](https://magazine.raspberrypi.com/articles/open-source-hardware-certification)).
- OSHWA certification is not safety or radio certification.

## Part B. First trip to Shenzhen in 2027

### B1. Entry rules (checked 2026-12-22; re-check 2 weeks before travel)

Your passport decides this.

**30-day visa-free (ordinary passports, 49 countries).** China extended it on 1 December 2026 to **31 December 2028** ([State Council](https://english.www.gov.cn/news/202612/01/content_WS6b0e995bc6d00ca5f9a0eaf2.html), [MFA press conference](https://www.fmprc.gov.cn/eng/xw/fyrbt/202612/t20261201_12070867.html), [full list, UK embassy notice](https://gb.china-embassy.gov.cn/eng/visa/notice/202612/t20261207_12074559.htm)). It includes most EU states, the UK, Canada, Australia, New Zealand, Japan and South Korea. **It does not include the United States.** Allowed: business, tourism, visits, exchanges, transit. Not allowed: work, study, journalism.

**240-hour (10-day) visa-free transit (57 countries, includes the US)** ([NIA official page, dated 2026-08-20](https://en.nia.gov.cn/n147418/n147463/c183412/content.html)):
- 65 ports in 24 provincial-level regions.
- You need an ordinary passport and a confirmed onward ticket to a **third** country or region. A return to where you came from does not qualify. Example pattern: US to Shenzhen or Guangzhou to Hong Kong to US. That Hong Kong counts as a third region is widely reported but was not confirmed on the official page here: UNVERIFIED.
- You must stay in the permitted area. The official list of ports and areas is an image on the NIA page. Guides say all of Guangdong is permitted ([example](https://chinatravel.city/visa/240-hour-transit-areas/)); confirm your exact port of entry. UNVERIFIED for specific Shenzhen crossings.

**Otherwise,** get a visa. A business-type (M) visa is the usual route for repeat factory work (UNVERIFIED for your case). US citizens: check the [US embassy FAQ](https://us.china-embassy.gov.cn/eng/lsfw/zj/notice/202412/t20241224_11516392.htm).

**Arrival card:** can be filed online since 20 November 2025, free, on the [official NIA page](https://s.nia.gov.cn/ArrivalCardFillingPC/). Fake paid sites exist ([NIA policy pages](https://en.nia.gov.cn/n147418/n147463/c191530/content.html)).

**Registration:** hotels register you. If you stay in a private home, you or the host must register within 24 hours; online registration went nationwide on 21 September 2026 (seen in [government notices](https://english.www.gov.cn/services/visitchina/202603/21/content_WS69ce1384c6d00ca5f9a0a36d.html); confirm the current method).

### B2. Payments

- Install Alipay and WeChat before you go, add a foreign card and verify your passport.
- Commonly reported: no platform fee under ¥200 per payment, 3% above that; your card may add its own fee. Limit figures conflict between sources, so read the in-app limits ([ChinaEntryReady](https://chinaentryready.com/payments-alipay-wechat), [ChinaPie](https://chinapie.ai/blog/alipay-wechat-pay-foreigner-limits-fees-2026/); not official).
- Set up both apps. Carry a physical card and some cash as a fallback.
- WeChat is also how suppliers talk to you. Make the account at home and give it time; new accounts can be asked for verification (UNVERIFIED).

### B3. Internet and translation

- Google, Gmail, WhatsApp and Instagram are blocked on normal mainland networks.
- Many travel eSIMs or home-carrier roaming send traffic outside the mainland, which avoids the block. Sellers' claims differ, so ask the provider how traffic is routed ([comparison](https://simology.io/blog/china-esim-travel-guide-great-firewall-vpn-connectivity-2026)). Install eSIM and any VPN before arrival. VPN legal status is a grey area: check it yourself.
- GitHub, your AI coding tools and their APIs may be slow or unavailable. Test your plan on day 1 and keep datasheets and repos offline. Availability of specific AI services from mainland China: UNVERIFIED.
- Translation: download offline Chinese in your translation app; WeChat has built-in message translation; Pleco is a well-known dictionary. For factory meetings, hire an interpreter who knows electronics (rate UNVERIFIED).
- Maps: use a China map app (Amap or Apple Maps). Keep addresses in Chinese characters.

### B4. Huaqiangbei, building by building

Huaqiangbei is a district of electronics market buildings in Futian ([background](https://en.wikipedia.org/wiki/Huaqiangbei)). Floor layouts change and online guides disagree. Use this as a start and read the directory at each entrance.

| Building | What to look for | Notes |
|---|---|---|
| SEG Plaza (赛格) | Components on lower floors; computer parts higher | Market is roughly floors 1 to 10 of a tower ([Wikipedia](https://en.wikipedia.org/wiki/SEG_Plaza)). Best first stop |
| Huaqiang Electronics World (华强电子世界), several buildings | Components, modules, tools, LEDs, some consumer goods | Floor assignments differ between guides ([HQB Guide](https://www.hqbguide.com/guide/ultimate-huaqiangbei-guide)) |
| Yuanwang Digital City (远望数码城) | Drones, hobby and consumer gadgets | [Guide](https://szfactorytour.com/huaqiangbei-electronics-market.html), vendor |
| Mingtong (明通) | Reported to be mostly cosmetics wholesale now | UNVERIFIED |
| Phone-repair and accessory halls | Phone parts, repair tools, microscopes | Names and floors UNVERIFIED |

Best single preparation: [The New Essential Guide to Electronics in Shenzhen](https://www.crowdsupply.com/machinery-enchantress/the-new-essential-guide-to-electronics-in-shenzhen) (bunnie Huang, updated by Naomi Wu, 2024). It has point-to-translate phrases, maps and WeChat manners ([author's note](https://www.bunniestudios.com/blog/2023/the-new-essential-guide-to-electronics-in-shenzhen/), [review](https://hackaday.com/2024/03/13/review-the-new-essential-guide-to-electronics-in-shenzhen/)).

How to shop:
- Go late morning or afternoon. Some stalls close on Sundays (reported).
- Bring part numbers, a sample, and a photo. Say the quantity first.
- Many stalls are wholesale. For 5 pieces, ask politely and accept "no".
- Save each good stall's WeChat and photograph the booth number.
- Test what you buy. Assume very cheap chips and batteries may be counterfeit or used.
- Do not put unmarked cells or power banks in your luggage.

### B5. Factory visit etiquette

General business practice; not from an official source.
- Arrange visits 2 to 4 weeks ahead ([Shenzhen Decoded](https://www.shenzhendecoded.com/en/guides/shenzhen-factory-tour-company-visits)).
- Say who you are and your real volume. A small honest order gets better help than an invented large one.
- Ask before you photograph. Wear closed shoes; follow ESD (static) rules on the floor.
- Offer and receive business cards and documents with both hands. Accept a meal if offered.
- Send a written summary after the visit, in short sentences, with drawings.
- Do not criticise staff in front of their manager. Raise problems with facts and photos.
- Assume anything you hand over can be copied. Share what is needed for the quote.

### B6. Timing

- **Spring Festival: 5 to 13 February 2027** is the official holiday ([State Council schedule](https://english.www.gov.cn/policies/latestreleases/202611/06/content_WS6aed74dcc6d00ca5f9a0e22e.html)). Factories often slow or stop for longer on both sides. Avoid mid-January to late February for your own production visits.
- Better windows for a first trip: March to April, or late May to September.
- Maker-oriented events: Formnext Asia Shenzhen lists a Maker Day, 1 to 3 September 2027 ([page](https://formnext-sz.hk.messefrankfurt.com/shenzhen/en/programme-events/MakerDay.html)). Dates of other Shenzhen fairs and of Maker Faire in 2027 were not checked.

### B7. Tours and programmes

| Programme | Dates | Price and terms | Fit |
|---|---|---|---|
| [Future Factory Founder Tour](https://thefuturefactory.ai/) | 17 to 22 January 2027 | $3,000 if applied by 31 December 2026, then $3,500; $500 deposit; hotel, meals, transport, translation, 10+ visits; flights and visa excluded; applications close 10 January; up to 20 people | For founders. Only 2027 cohort listed |
| [PAIF Frontier robotics and hardware tour](https://luma.com/ldq85ykx) | 11 to 15 January 2027 | Early application deadline was 20 December 2026 | Founders with a product |

Neither listing is an endorsement; no reviews were checked. You have no product yet, so a self-guided first trip later in the year is likely better value.

### B8. Cost estimate (7 nights, excluding international flights)

These are planning estimates, not quotes.
- Hotel near Huaqiangbei: about $25 to $90 per night (listing snapshots: [JI Hotel](https://us.trip.com/hotels/shenzhen-hotel-detail-129895244/ji-hotel/), [Booking city page](https://www.booking.com/city/cn/shenzhen.en.html)). Total $175 to $630.
- Food and local transport: about $25 to $60 per day. Total $175 to $420. UNVERIFIED.
- eSIM or roaming: $20 to $60. UNVERIFIED.
- Parts, tools and a small PCB order: $150 to $800.
- Optional interpreter for 2 days: $300 to $600. UNVERIFIED.
- **Total about $800 to $2,500.**

Getting in from Hong Kong airport: a ferry to Shekou runs from the airport's SkyPier for transfer passengers ([Cathay guide](https://www.cathaypacific.com/cx/en_GB/inspiration/travel/how-to-get-to-shekou-from-hong-kong.html)). Check the timetable. Land crossings (Luohu, Futian) are the other common route.

### B9. Sample one-week plan

Do the learning before the trip. Arrive with a small working board design.

| Day | Plan |
|---|---|
| Before | Blink an LED, read a sensor, order one PCB online. Prepare apps, eSIM, bunnie's book, a bilingual project one-pager |
| Mon | Arrive. Test payments and network. Walk Huaqiangbei without buying |
| Tue | SEG and Huaqiang Electronics World: match each part in your BOM to a stall or supplier |
| Wed | Order a board (check real turnaround before you fly). Buy tools. Visit a repair stall and watch rework |
| Thu | Visit 1 or 2 suppliers (PCB assembly, enclosure or CNC), booked in advance |
| Fri | Makerspace or meetup visit (current venues not checked) |
| Sat | Collect parts and boards, assemble, get rework help if needed |
| Sun | Pack with battery rules in mind. Leave via Hong Kong if you use transit entry, within 240 hours |

### B10. Taking things home

**Batteries on planes** ([IATA passenger guidance](https://www.iata.org/contentassets/6fea26dd84d24b26a7a1fd5788561d6e/passengers_travelling_with_lithium_batteries.pdf)):
- Spare lithium cells and power banks go in carry-on only, terminals protected.
- Power banks: at most 2 per passenger, up to 100 Wh, no charging them on board (2026 guidance).
- Rules change again for 2027 according to [CineD](https://www.cined.com/flying-with-batteries-2027-iata-power-banks-100-wh-18-spare-batteries/) (spare battery limit). Check your airline.
- **China domestic flights:** since 28 June 2025, power banks need a readable CCC (3C) mark and must not be recalled models ([Beijing government](https://english.beijing.gov.cn/latest/news/202506/t20250628_4131163.html)). Tighter rules were proposed for 2027 ([The Standard](https://www.thestandard.com.hk/news/article/351571/China-proposes-tighter-power-bank-rules-for-domestic-and-international-flights)); effective date UNVERIFIED.
- Shipping loose lithium batteries by post or courier is dangerous goods work. Leave it to a forwarder.

**Export from China:** controls on some drone motors, speed controllers, propellers and related items took effect on 18 November 2026, and apply to passenger and postal channels too ([Xinhua](https://english.news.cn/20261019/0f6c932a504444a7b47960b771eba4cd/c.html), [DroneXL](https://dronexl.co/2026/10/19/china-drone-export-controls-motors-props-november-18/)). Do not carry high-power drone parts without checking.

**Import at home:** your country's traveller allowance and rules for commercial samples apply. Declare prototypes and boards honestly, keep receipts, and check your customs agency's page. Traveller-specific rules were not researched.

## Open questions

1. Which passport will the traveller use? It decides between 30-day entry and 240-hour transit.
2. Which markets and what product? Radio, battery and body contact change the certification cost by a large factor.
3. Do the Shenzhen crossings and Hong Kong routing you plan qualify for 240-hour transit? Confirm with the NIA hotline 12367 or the airline.
4. What do current CE, FCC and UN38.3 tests cost for a specific design? Get 2 or 3 lab quotes.
5. Is a ring or similar sealed wearable exempt from the 2027 EU battery removability rule?
6. Which AI tools and developer services work from a Shenzhen connection?
7. Current Huaqiangbei floor directories, makerspaces and meetups: check on arrival or with recent visitors.
8. How do CRA duties apply to a very small seller of an open hardware kit? Watch Commission guidance (published July 2026) and any later amendments.
