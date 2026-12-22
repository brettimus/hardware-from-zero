Suppose your device works on your desk, and ten people ask to buy one. In software, the next ten users cost you almost nothing. In hardware, each user needs parts, assembly, a test, a box and a shipment.

A sale also makes you a manufacturer in the eyes of the law. You become responsible for radio noise, battery safety and, in the EU, security updates. Choices in your first schematic decide many of these duties.

<div class="note">

**How far to trust this chapter**

This is not legal advice. Rules and fees change, and this page was checked on 22 December 2026. Many cost figures come from companies that sell the service. Treat them as rough guides.

</div>

## Build in stages, because each stage finds different faults

A larger batch costs more to throw away. So teams build a few units, fix what they find, and then build more. Factories use standard names for these stages:

- **Proof of concept.** Development boards and wires show that the idea can work.
- **EVT (engineering validation test).** Your own board, close to the final parts, shows that the design functions.
- **DVT (design validation test).** The final shape and materials show that the device survives real use. Certification tests usually happen here.
- **PVT (production validation test).** The real production process shows that the factory can repeat the build.
- **MP (mass production).** You make units to ship.

Published quantities for each stage [do not agree](https://instrumental.com/build-better-handbook/evt-dvt-pvt), and large companies build more. For a product of 100 to 500 units, a reasonable plan is 5 boards, then 10 to 20, then a pilot of 20 to 50. This is a suggestion, not a standard.

<figure>
<svg viewBox="0 0 720 290" role="img" aria-label="Five build stages in order, with the question and a suggested quantity for each. A dashed arrow shows that a fault in the pilot can send you back to an earlier stage." font-size="14" fill="currentColor">
<defs><marker id="ptp-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<g stroke="currentColor" stroke-width="1.5">
<rect x="6" y="40" width="124" height="54" rx="5" fill="var(--paper)"/>
<rect x="152" y="40" width="124" height="54" rx="5" fill="var(--pink)"/>
<rect x="298" y="40" width="124" height="54" rx="5" fill="var(--pink)"/>
<rect x="444" y="40" width="124" height="54" rx="5" fill="var(--pink)"/>
<rect x="590" y="40" width="124" height="54" rx="5" fill="var(--yellow)"/>
<line x1="130" y1="67" x2="150" y2="67" marker-end="url(#ptp-a)"/>
<line x1="276" y1="67" x2="296" y2="67" marker-end="url(#ptp-a)"/>
<line x1="422" y1="67" x2="442" y2="67" marker-end="url(#ptp-a)"/>
<line x1="568" y1="67" x2="588" y2="67" marker-end="url(#ptp-a)"/>
<path d="M506 192V228H214V194" fill="none" stroke="var(--mat)" stroke-width="2.5" stroke-dasharray="6 5" marker-end="url(#ptp-a)"/>
</g>
<g text-anchor="middle">
<text x="68" y="63">Proof of</text>
<text x="68" y="82">concept</text>
<text x="214" y="72">EVT</text>
<text x="360" y="72">DVT</text>
<text x="506" y="72">PVT (pilot)</text>
<text x="652" y="72" fill="#1a1b3a">MP</text>
<text x="68" y="120">Can the idea</text>
<text x="68" y="139">work at all?</text>
<text x="214" y="120">Does my board</text>
<text x="214" y="139">function?</text>
<text x="360" y="120">Does it survive</text>
<text x="360" y="139">real use?</text>
<text x="506" y="120">Can we repeat</text>
<text x="506" y="139">the build?</text>
<text x="652" y="120">Can we ship</text>
<text x="652" y="139">every unit?</text>
<text x="68" y="178">dev boards</text>
<text x="214" y="178">5 boards</text>
<text x="360" y="178">10 to 20</text>
<text x="506" y="178">20 to 50</text>
<text x="652" y="178">100 to 500</text>
<text x="360" y="254">A design fault in the pilot sends you back.</text>
</g>
</svg>
<figcaption>Stages scaled for a small product. The quantities are suggestions.</figcaption>
</figure>

During these stages you also choose a **golden sample**. This is one approved unit that everybody uses as the reference. Keep one, and leave a signed one at the factory.

## Know what one unit costs

Four terms describe most of the money:

- **BOM (bill of materials):** every part in one unit, with its supplier and price. Include the battery, screws, cable, label and box.
- **Landed cost:** the cost of one finished unit in your hands. It adds assembly, test, failed units, packaging, freight and duty to the BOM. Accounts often call the cost of the units **COGS (cost of goods sold)**. People use both terms differently, so ask what a number includes.
- **NRE (non-recurring engineering):** costs that you pay once, such as design work, a mould, a test fixture or certification.
- **MOQ (minimum order quantity):** the smallest order that a supplier accepts. It matters most for custom parts, such as displays, batteries and printed boxes.

NRE is a fixed cost and landed cost is a marginal cost, as in cloud pricing. But the marginal cost of hardware never comes near zero. Also, you pay for stock before you sell it, so unsold units hold your cash.

Fixed cost explains why small batches are expensive. Suppose your NRE is USD 2,000. Over 5 units, it adds USD 400 to each. Over 100 units, it adds USD 20.

A common rule of thumb says that a direct price must be at least 2.5 to 3 times the landed cost. The gap pays for fees, returns, NRE and your time. If a distributor buys from you at a lower price, you need a larger multiple.

### A real batch of 300

The maker of the ESP32 Rainbow published [the numbers](https://www.atomic14.com/2025/07/21/crowd-funding-retro). The maker sold this small retro computer through the crowdfunding site Crowd Supply. They made 300 units and counted 280 as sellable.

The maker sold 118 units to backers at USD 99, less fees. The fees took USD 2,214, or about USD 18.76 per unit. Crowd Supply bought another 118 units at the distributor price of USD 56.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="Horizontal bars. Received 12,840 pounds. Cost of goods 8,566 pounds. Gross profit 4,274 pounds. Own labour 5,324 pounds. Result minus 1,050 pounds." font-size="15" fill="currentColor">
<rect x="250" y="20" width="385" height="32" fill="var(--yellow)"/>
<rect x="378" y="68" width="257" height="32" fill="var(--pink)"/>
<rect x="250" y="116" width="128" height="32" fill="var(--yellow)"/>
<rect x="218" y="164" width="160" height="32" fill="var(--pink)"/>
<rect x="218" y="212" width="32" height="32" fill="var(--mat)"/>
<line x1="250" y1="12" x2="250" y2="256" stroke="currentColor" stroke-width="1.5"/>
<g text-anchor="end">
<text x="205" y="41">Money received</text>
<text x="205" y="89">Cost of goods</text>
<text x="205" y="137">Gross profit</text>
<text x="205" y="185">436 hours of work</text>
<text x="205" y="233">Result</text>
</g>
<g text-anchor="middle">
<text x="442" y="41" fill="#1a1b3a">£12,840</text>
<text x="506" y="89">-£8,566</text>
<text x="314" y="137" fill="#1a1b3a">£4,274</text>
<text x="314" y="185">-£5,324</text>
<text x="250" y="277">£0</text>
</g>
<text x="264" y="233">-£1,050</text>
</svg>
<figcaption>The published result of the ESP32 Rainbow batch, before the value of unsold stock.</figcaption>
</figure>

The cost of goods was GBP 8,565.66, which the maker divided by 280 to get about GBP 30.60 per unit. It includes GBP 740 of import duty. The maker then priced 436 hours of their own work at the UK minimum wage. The gross profit of GBP 4,273.91 became a loss of about GBP 1,050. They still had 40 to 50 units in stock. At wholesale value, they would change the result to about plus GBP 1,000.

Three things caused this:

- **The average sale was far below the list price.** The maker received GBP 12,839.57 for 236 units, or about GBP 54 each. That is only about 1.8 times the unit cost.
- **The maker paid for units that they did not sell.** The whole batch costs money, but only sold units return it.
- **Work was the largest hidden cost.** Firmware and tools took 360 of the 436 hours. These hours are estimates.

The maker's table also shows how hard this accounting is. The listed lines add up to about GBP 9,173, which is GBP 607 more than the stated total. The post does not explain the difference. It also mixes one-time costs with unit costs.

Use the calculator to repeat the case in US dollars. Open the "Unit margin" tab and set the landed cost to 45. Under "Fees, units sold and your own work", set fees to 19%, units sold to 236, hours to 436 and hourly rate to 15. The result is about minus USD 1,090. Then find a price that makes it positive.

<hw-widget name="build-cost"></hw-widget>

Here, 45 is the cost of the whole batch divided by the units sold, at about USD 1.25 per pound.

The mould panel shows the same fixed-cost effect. A mould is the metal tool for injection moulding. In [one worked example](https://anvol.dev/costs/), a USD 4,000 mould with USD 2 parts competes with printed cases at USD 15. The mould pays for itself after 4,000 / 13, or about 308 units. Below that quantity, print the case or adapt a standard one. See [enclosures](/learn/enclosures).

### A prototype is a different budget

One developer built an air-quality monitor in Shenzhen with AI agents. The [project report](https://livingmechanisms.com/blog/piaf-in-shenzhen/) gives about EUR 718 for five assembled boards, two aluminium cases, sensors, a display and supplies. It took 15 days.

The display failed at first. The connector expected contacts on the other side of the ribbon cable. The developer found a replacement connector through a contact in the Huaqiangbei market, and all five boards were reworked in about three hours. They say that they did not know enough to review the board themselves, and that they were lucky that the mistake was small.

Professional budgets are much larger. One vendor quotes [EUR 150,000 to 500,000](https://betterdevices.io/blog/the-true-cost-of-building-an-iot-device-in-2026-a-hardware-accurate-breakdown/) of engineering cost for a mid-complexity connected product. Vendor estimates for certification often fall between about USD 10,000 and 60,000. A solo maker with a certified radio module and no mould can spend much less. The Rainbow maker paid about GBP 506, but only for advice and one electromagnetic test. Do not use it as your estimate.

## Get units made, and prove that each one works

Start with the simplest supplier:

1. **Online assembly.** You upload files and pay. See [ordering and bring-up](/learn/ordering-and-bring-up).
2. **A small turnkey house.** Turnkey means that one company also buys the parts and does the final assembly.
3. **A contract manufacturer or an ODM.** A contract manufacturer builds your design. An ODM (original design manufacturer) sells you a changed version of its own design.
4. **A sourcing agent.** This person finds and manages suppliers for a fee or a margin.

For options 2 to 4, send the same package to at least three factories. Include the board files, BOM, assembly drawing, test procedure, quantity and packaging. Then you can compare the prices. Ask who buys the parts, who owns the mould and whether they subcontract.

A deposit of [30 to 50%](https://www.glencoyne.com/guides/deeptech-hardware-budget-planning) is commonly described. Pay for a sample first, and agree in writing that the balance is due after inspection.

### Sampling or testing every unit

Large factories often use **AQL (acceptable quality limit)**. An inspector checks a random sample, and the number of defects decides if the whole lot passes. This controls the average quality, but it lets some bad units through. For a few hundred units, test every one.

You can also hire an independent inspector. Vendors quote about [USD 200 to 350 per inspector-day](https://qualityinspection.org/inspection-china-cost/).

### The test jig

A **test jig** is a fixture that holds the board and tests it. Spring-loaded contacts called **pogo pins** press on bare metal pads, called **test points**. The jig writes the firmware, runs the checks and shows pass or fail.

Put test points on your first board. They cost almost nothing in the layout, but you cannot add them to a finished board. Include power, ground, the programming pins, reset and each voltage rail.

Suppose a manual test takes 4 minutes and a jig takes 30 seconds. For 300 units, that is 20 hours against 2.5 hours.

Jig software is normal software, so you and a coding agent can write it well. Measure each voltage before the firmware is written. Record each result by serial number. Then prove that the jig rejects a bad board. No reliable price for a jig was found.

## What a certified module covers

Two groups of rules apply to most electronics. Radio rules control what a device transmits on purpose. Electromagnetic compatibility (EMC) rules control the noise that a circuit emits by accident, and in the EU also its resistance to outside noise.

A pre-certified module is a small board with a radio, often an antenna, and its own approval. It saves you most of the radio testing, but it does not certify your product.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="A large box is your product. Inside it, a certified module covers only the radio. Your circuit, battery and firmware need separate evidence. A strip at the bottom shows that the maker assesses and declares the whole product." font-size="14" fill="currentColor">
<g stroke="currentColor" stroke-width="1.5">
<rect x="10" y="10" width="700" height="280" rx="8" fill="none" stroke-width="2.5"/>
<rect x="30" y="50" width="320" height="74" rx="5" fill="var(--yellow)"/>
<rect x="370" y="50" width="320" height="74" rx="5" fill="var(--pink)"/>
<rect x="30" y="140" width="320" height="74" rx="5" fill="var(--pink)"/>
<rect x="370" y="140" width="320" height="74" rx="5" fill="var(--pink)"/>
<rect x="30" y="230" width="660" height="44" rx="5" fill="var(--paper)"/>
</g>
<text x="30" y="36">Your product (the host)</text>
<g text-anchor="middle">
<text x="190" y="82" fill="#1a1b3a">Certified module</text>
<text x="190" y="104" fill="#1a1b3a">Radio approval, under its conditions</text>
<text x="530" y="82">Your circuit</text>
<text x="530" y="104">Accidental noise: still your job</text>
<text x="190" y="172">Lithium cell</text>
<text x="190" y="194">Transport test summary from supplier</text>
<text x="530" y="172">Firmware</text>
<text x="530" y="194">EU cybersecurity duties</text>
<text x="360" y="257">Whole product: you assess it, sign the declaration and keep the records</text>
</g>
</svg>
<figcaption>Only the yellow box arrives with an approval. The exact duties depend on the market and the product.</figcaption>
</figure>

### United States

The FCC (Federal Communications Commission) controls radio devices. The module approval does not cover the accidental emissions of your circuit. You must still meet [FCC Part 15 Subpart B](https://www.ezurio.com/resources/white-papers/fcc-guidance-on-transmitter-modules) for the complete host product. You must also follow the module's conditions, for example for antenna, labels and distance from the body. If you change the antenna, the approval may no longer apply.

Check your test lab before you pay. The FCC has restricted which foreign labs it recognises. On 29 October 2026 it [adopted an order](https://digitalpolicyalert.org/event/45262-federal-communications-commission-adopted-third-report-and-order-limiting-test-lab-recognition-to-the-united-states-and-reciprocal-economies) that limits recognition to labs in the US and in countries with a reciprocal agreement. The [draft published before the vote](https://docs.fcc.gov/public/attachments/DOC-425721A1.pdf) ends recognition of the other labs on 1 December 2028. The date in the final text was not verified here.

### European Union

The CE mark is your statement that the whole product meets the EU rules that apply to it. You support it with technical documents and sign a declaration of conformity. A CE mark on a module does not transfer to your product.

These dates affect a connected product:

| Date | What applies |
|---|---|
| 1 August 2025 | Cybersecurity requirements under the [Radio Equipment Directive (RED)](https://www.reedsmith.com/our-insights/blogs/viewpoints/102ktki/red-eu-cybersecurity-obligations-for-iot-products-from-august-2025/), for many internet-connected and wearable radio devices |
| 11 September 2026 | [Cyber Resilience Act (CRA)](https://digital-strategy.ec.europa.eu/en/policies/cra-summary): makers must report actively exploited vulnerabilities and severe incidents. The first warning is due within 24 hours |
| 18 February 2027 | [Battery Regulation](https://ecocomply.ai/blog/eu-batteries-regulation-removability-2027): users must in general be able to remove and replace portable batteries |
| 11 December 2027 | Most other CRA duties, such as risk assessment, vulnerability handling and a stated support period |

For the RED requirements, the EN 18031 standards can support a self-assessment. They have restrictions, for example on [some password choices](https://digital.gob.es/content/dam/portal-mtdfp/avance-digital/telecomunicacion-e-infraestructuras-digitales/areas_interes/equipos-telecomunicacion/documents/Guia-aplicacion-EN-18031.pdf). If a restriction affects your product, you may need an outside assessor.

The CRA covers software too. Open source that is not supplied commercially is generally outside its scope. A device that you sell is a commercial product, even with open firmware. Plan signed updates, unique passwords and a security contact from the start.

Other duties include product safety information and registration for electronic waste, packaging and batteries. Registration is [generally per country](https://flexlogistics.eu/eu-electronics-compliance-guide/). This is a reason to start with one country. Check the official texts, because these points come from secondary sources.

### Batteries

Lithium cells need a transport test called **UN38.3**. Ask the supplier for the [test summary](https://www.phmsa.dot.gov/sites/phmsa.dot.gov/files/2024-09/Lithium-Battery-Test-Summary-2024.pdf) for the exact cell before you buy. A claim on a sales page is not enough.

<div class="note danger">

**A battery fault can injure your customer**

A lithium cell can catch fire if its charger, protection or case is wrong. You cannot watch a product after you sell it. Do not sell a battery product without a qualified review, a real test summary and a quote for product liability insurance.

</div>

The easiest first product avoids most of this work. Use USB power, no battery, and no radio or a certified module. Sell it in one market.

<div class="note ring">

**A ring combines three difficult items**

A ring has a radio, a lithium cell and long contact with skin. Each one adds tests or evidence. Health claims can add medical device rules.

A 2026 EU [amendment](https://www.boe.es/doue/2026/1770/L00001-00003.pdf) (official text, Spanish edition) lets some wearables use a battery that only an independent professional can replace. The wearable must meet conditions on safety, durability or water resistance, and on size or a sealed case. The exception applies only when it is necessary for the safety of the user and the device. This is not an automatic exemption for rings, and the battery must still be replaceable. A ring filled with epoxy may not meet that condition.

The cost is also high. The [Onion Ring BOM](https://github.com/oniondas/Onion-Ring/tree/main/hardware/bom) adds up to about USD 174 per prototype ring and USD 64 at 1,000 units. Many lines are estimates, and no build is reported. At USD 64 for parts and assembly alone, a multiple of 3 already gives a price of USD 192. Aura publishes no cost. See the [ring case study](/learn/ring-case-study).

</div>

## Sell a small batch

You have three common paths:

- **General crowdfunding,** such as Kickstarter. The audience is large, but you arrange the shipping.
- **Crowd Supply.** It selects technical and open hardware projects and ships the units. Its [guide](https://www.crowdsupply.com/guide/how-are-funds-received) typically gives 12% of pledges plus 3.75% for card processing, plus fees per item. These figures came from search results, because the page could not be opened directly. The Rainbow maker paid 11% plus 2.9%.
- **Direct sales,** from your own shop or a marketplace such as Tindie. Volume is usually low.

Crowdfunding money is payment for a delivery that you have promised. Include one failed batch and one redesign in the plan.

Include duty too. The US exemption for parcels under USD 800 is [suspended](https://www.federalregister.gov/documents/2026/06/24/2026-12670/indefinite-suspension-of-the-de-minimis-exemption-for-merchandise-arriving-through-all-modes-other). Even a parcel of samples can cost duty and a broker fee. Use a live quote.

## Choose licences for three kinds of work

If you publish the design, choose a licence for each part:

| Part | Common choices | What to decide |
|---|---|---|
| Hardware files | [CERN-OHL v2](https://cern-ohl.web.cern.ch/): S, W or P | Must others share their changes? S is strong sharing, W is weak, P is permissive |
| Firmware | MIT, Apache-2.0 or GPL | The same question, plus the licences of your libraries |
| Documents | CC BY or CC BY-SA | BY needs credit. SA also needs the same licence on adapted versions |

A sharing licence does not stop a competitor who follows its terms.

You can also register the design with the Open Source Hardware Association (OSHWA). This is a [self-certification](https://certification.oshwa.org/requirements.html) that you renew each year, and it is reported to be free. It says nothing about safety or radio compliance.

<div class="note">

**What an agent can and cannot sign**

An agent can help with the BOM sheet, the jig software and a first draft of your documents. Check part prices against live supplier pages, because an agent can invent them. An agent cannot take responsibility. A lab must produce a lab report, and you are legally responsible for the declaration that you sign.

</div>

<div class="note try">

**Try it: find the real cost of your own device**

Use the device from your [12-week plan](/plan). Use a spreadsheet.

1. List every part in one unit. Include the cable, screws, label and box.
2. Add the supplier and the live price for 5 units and for 100 units. Mark each estimate.
3. Add assembly, freight and duty for each quantity. Divide by the units that you expect to pass the test, not by the units that you order.
4. Put one-time costs in a separate table. Divide them by 5 and by 100.
5. Multiply the landed cost at 100 units by 3. Compare the result with similar products on sale.
6. Choose one market. Write down each rule that applies if you sell 100 units there. Cover radio, EMC, battery, cybersecurity, product safety, waste and duty. Next to each rule, write the evidence that you need.

**Expected result:** two landed costs, one NRE table and a one-page rule list. The cost per unit is usually much lower at 100 than at 5. If the price from step 5 is higher than people pay, remove parts or keep the project as a hobby. You have not bought stock yet, so both choices are cheap.

</div>

## Where to go deeper

- [atomic14: was the crowdfunding worth it?](https://www.atomic14.com/2025/07/21/crowd-funding-retro) The full numbers and timeline behind the 300-unit case.
- [Instrumental: EVT, DVT and PVT](https://instrumental.com/build-better-handbook/evt-dvt-pvt). How professional teams decide that a stage is complete.
- [Ezurio: FCC guidance on transmitter modules](https://www.ezurio.com/resources/white-papers/fcc-guidance-on-transmitter-modules). A readable list of the duties that remain with the host maker.
- [European Commission: CRA summary](https://digital-strategy.ec.europa.eu/en/policies/cra-summary). The official overview of scope, dates and reporting.
