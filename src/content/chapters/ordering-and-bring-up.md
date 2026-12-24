## Why this step needs a plan

When you deploy bad code, you roll back. When you order a bad board, you own five copies of the fault. A new version costs money and usually takes one to several weeks.

So an order is like a release with no hotfix. The factory's website gives you two previews before you pay. One shows the copper and holes from your Gerber files, which are the manufacturing files. The other shows where each part will sit. Use them as your staging environment, but know the limit: they show geometry only. No preview tells you that the circuit works. You learn that at **bring-up**, the first power-on and check of a new board.

<div class="note">

**Every price here is a snapshot.** Prices, duties and schedules were checked on 2026-12-22 unless another date is given. They change within weeks. Use the live quote before you pay.

</div>

## Choose a factory for your country

A board factory is often called a **fab**. The right one depends on where you live, because shipping and import charges can cost more than small boards.

| Fab | Location | Price signal | Minimum order |
|---|---|---|---|
| [JLCPCB](https://jlcpcb.com/) | China | From $2 for 5 small boards (promotional) | 5 |
| PCBWay | China | Get a live quote | 5 (not verified) |
| NextPCB | China | Get a live quote | 5 (not verified) |
| [AISLER](https://aisler.net/products/boards?lang=en-US) | Germany | From EUR 14.20 | 3 |
| [OSH Park](https://docs.oshpark.com/services/two-layer/) | US | $5 per square inch for 3 copies, 2 layers | 3 |

Compare landed costs, not board prices. The **landed cost** is the total that you pay to have the goods at your door. One [comparison dated 2026-11-04](https://protoship.dev/compare/order-pcb-yourself-or-have-it-built) priced a 2-layer board of 100 x 100 mm, sent to Germany:

- **JLCPCB:** $4.00 for five boards, plus $7.04 shipping. That is $11.04 before VAT, duty and fees.
- **AISLER:** EUR 40.50 for three boards, with VAT and shipping included.

OSH Park charges by area. A board of 50 x 50 mm is 3.88 square inches, so three copies cost about $19. A board of 100 x 100 mm is 15.5 square inches, so three copies cost about $78. So OSH Park suits small boards. Orders ship in 9 to 12 calendar days, and the boards are made in the US.

If you live in the EU, compare a China fab with AISLER, which has no import step for you. If you live in the US, compare a China fab with OSH Park. For factory assembly at a low price, start with a China fab.

## Understand what factory assembly costs

The factory can also solder the parts. The result is a **PCBA**, a printed circuit board assembly. You upload two more files. The bill of materials (BOM) lists the parts. The placement file (CPL) gives the position and rotation of each one.

JLCPCB's cheaper service is called Economic assembly. Its price depends less on the number of parts than on the number of *different* parts. A machine takes each part type from a reel on a feeder. Someone must load a reel that is not already on the machine, and you pay for that work.

The [JLCPCB FAQ](https://jlcpcb.com/help/article/pcb-assembly-faqs) defines three classes:

- **Basic:** common parts that stay on the machines. There is no loading fee in Economic assembly.
- **Preferred Extended:** loaded by hand, but Economic assembly waives the fee.
- **Extended:** everything else. You pay a loading fee for each part *type*, not for each piece.

The [price page](https://jlcpcb.com/help/article/pcb-assembly-price) gives these Economic fees:

| Fee | USD |
|---|---|
| Setup, per order | 8.18 |
| Stencil, per order | 1.53 |
| Loading, per extended part type | 3.07 |
| Placement, per solder joint | 0.0016 |

The FAQ rounds the loading fee to $3, so your quote can differ slightly.

### Worked estimate for five boards

Assume a small 2-layer board with 8 extended part types and 150 solder joints. Assume that the parts for one board cost $5.

| Item | Calculation | USD |
|---|---|---|
| Bare boards | example price | 4.00 |
| Setup and stencil | 8.18 + 1.53 | 9.71 |
| Loading | 8 x 3.07 | 24.56 |
| Placement | 5 x 150 x 0.0016 | 1.20 |
| Parts | 5 x 5.00 | 25.00 |
| **Subtotal** | before shipping and tax | **64.47** |

That is about $13 for each board. The loading fees are 38% of the subtotal.

Now replace the 8 extended types with Basic or Preferred Extended parts. At the same parts cost, the subtotal falls to $39.91. Follow two rules:

1. **Choose Basic parts for ordinary resistors and capacitors.**
2. **Reuse values.** If 10 kilohm works in place of 8.2 kilohm, use 10 kilohm in both positions. This is normal for a pull-up. It is not safe where the exact value sets a voltage or a time.

Try both rules in the calculator. In the assembly panel, confirm the $64.47 subtotal. Then change the extended part types from 8 to 0. Last, set them back to 8, change the boards from 5 to 20, and look at the cost per board.

<hw-widget name="build-cost"></hw-widget>

Your own quote can be far from this example. One [2026 estimate](https://dilder.dev/blog/pcb-fab-pricing-research/) gives $35 to $50 for five simple assembled boards. One [tool's quote](https://github.com/Team-Micras/jlcpick/pull/5) for a 4-layer board with 39 extended parts was about $371.

### Check the limits before you draw

Economic assembly has [limits](https://jlcpcb.com/capabilities/pcb-assembly-capabilities) that affect your layout:

- It places parts on one side only. Put all surface-mount parts on the top.
- It takes 2 to 50 boards. You can make five boards and have only two assembled.
- The smallest part size is 0402, which is about 1.0 x 0.5 mm.

### Check the rotation of each polarised part

A **polarised part** works in one direction only. Examples are diodes, LEDs, many large capacitors, and all chips. Your design tool and the factory can use different zero positions for the same package. A part can then be correct in your layout and 90 or 180 degrees wrong on the machine.

In the placement preview, find pin 1 or the cathode mark on each polarised part. Compare it with your board.

## Add the import charges

### If you live in the EU

These charges apply to a private buyer with an order of up to EUR 150:

- **Customs duty:** [EUR 3 per tariff classification](https://commission.europa.eu/news-and-media/news/ensuring-fairness-and-safety-eur3-customs-duty-low-value-parcels-2026-06-29_en), since 1 July 2026. Five identical boards cost EUR 3 in total, not EUR 15.
- **Handling fee:** [EUR 2 per declaration line](https://jlcpcb.com/help/article/eu-customs-reform-faq), since 1 November 2026. Some countries add a national fee.
- **Import VAT:** at the rate of your country.
- **Carrier fee:** some carriers charge for paying the duty and VAT on your behalf.

One product type therefore adds at least EUR 5 before VAT. A second type, such as a stencil, can add more. The carrier fee can be the largest item. For France, JLCPCB listed a [DHL minimum of EUR 16.67](https://jlcpcb.com/help/article/eu-customs-reform-faq). Compare the shipping methods, not only the board prices.

Some methods are **DDP** (delivered duty paid). The seller collects the duty and tax at checkout, so you see the total before you pay. Business buyers and orders above EUR 150 pay the normal tariff instead of the EUR 3 duty.

### If you live in the US

The duty-free entry for parcels under $800, called *de minimis*, is [suspended](https://www.cbp.gov/sites/default/files/2026-07/260708_bulletin_vol_60_no_18.pdf). Small orders from China pay duty.

For bare 2-layer boards, the official layers add up to 37.5%. This is a [0% base rate plus 25%](https://rulings.cbp.gov/ruling/N336087), plus [12.5% since 24 July 2026](https://content.govdelivery.com/accounts/USDHSCBP/bulletins/421d887). The sum is our own.

JLCPCB collects the duty at checkout for individual orders under $800. Its [rate table](https://rs.jlcpcb.com/static/image/news/Tariff-us.png) shows 35% for boards and 35% for assembly. At that rate, $20 of boards adds $7. JLCPCB's [tariff page](https://jlcpcb.com/help/article/us-tariff-policy-faq) is not consistent with itself, so trust only the amount at checkout.

A further China tariff was [proposed on 3 December 2026](https://www.federalregister.gov/documents/2026/12/03/2026-24549/notice-of-determination-and-request-for-comments-concerning-proposed-action-in-the-section-301). It was not in force when we checked.

## Plan around Chinese New Year 2027

Chinese New Year, also called Spring Festival, is on 6 February 2027. The [official holiday](https://english.www.gov.cn/policies/latestreleases/202611/06/content_WS6aed74dcc6d00ca5f9a0e22e.html) is 5 to 13 February. The effect on factories lasts longer than the holiday. Production [slows before it and restarts slowly after it](https://www.sekologistics.com/en/resource-hub/knowledge-hub/china-to-uk-shipping-lunar-new-year-2027/).

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="Timeline from 18 January to 1 March 2027. Avoid a first assembled order from 25 January to 14 February. The official holiday is 5 to 13 February. PCBWay plans to close standard boards and assembly from 4 to 7 February, and advanced boards and CNC from 1 to 12 February. From 15 February, order and expect a queue.">
<path d="M337 40 V240" stroke="currentColor" stroke-width="1.5" stroke-dasharray="5 5" fill="none"/>
<g stroke="currentColor" stroke-width="2">
<rect x="45" y="50" width="105" height="40" fill="var(--paper)"/>
<rect x="150" y="50" width="315" height="40" fill="var(--pink)"/>
<rect x="465" y="50" width="210" height="40" fill="var(--yellow)"/>
</g>
<g fill="var(--mat)">
<rect x="315" y="112" width="135" height="24"/>
<rect x="300" y="154" width="60" height="24"/>
<rect x="255" y="196" width="180" height="24"/>
</g>
<g fill="none" stroke="currentColor" stroke-width="2">
<path d="M45 240 H675 M45 240 V250 M150 240 V250 M255 240 V250 M360 240 V250 M465 240 V250 M570 240 V250 M675 240 V250"/>
</g>
<g fill="currentColor" font-size="15" text-anchor="middle">
<text x="337" y="30">New Year's Day, 6 February</text>
<text x="97" y="75">Order</text>
<text x="307" y="75">Avoid a first assembled order</text>
<text x="45" y="270">18 Jan</text>
<text x="150" y="270">25 Jan</text>
<text x="255" y="270">1 Feb</text>
<text x="360" y="270">8 Feb</text>
<text x="465" y="270">15 Feb</text>
<text x="570" y="270">22 Feb</text>
<text x="675" y="270">1 Mar</text>
</g>
<g fill="currentColor" font-size="15">
<text x="460" y="129">Official holiday</text>
<text x="370" y="171">PCBWay: standard PCB, assembly</text>
<text x="445" y="213">PCBWay: advanced PCB, CNC</text>
</g>
<text x="570" y="75" font-size="15" text-anchor="middle" fill="#1a1b3a">Order, expect a queue</text>
</svg>
<figcaption>The top row is our advice for a first order. The PCBWay closures come from a provisional notice.</figcaption>
</figure>

Few suppliers had published their 2027 plans when we checked:

- **PCBWay** published a [provisional notice](https://www.pcbway.com/blog/News/Holiday_Schedule_of_Chinese_New_Year_2027_4665fdf4.html) on 18 December 2026. It closes standard boards and assembly from 4 to 7 February. It gives no last order date.
- **JLCPCB** had no 2027 notice that we could find. In 2026, its [group notice](https://jlccnc.com/news/service-availability-during-the-annual-spring-festival) kept boards and assembly running, with build times about 2 days longer. Parts that had to be ordered in were unavailable for 9 days.

So the factory can be open while one part on your BOM is not available. That part can stop the whole assembly.

This is our judgment, not a published rule:

- Do not place a first assembled order between about 25 January and 14 February.
- Order in the week of 15 February, and expect a queue.
- If the date matters more than the price, use OSH Park or AISLER.
- If you must order near the holiday, use only parts that are in stock at the assembler.

## Solder surface-mount parts yourself

You can also buy bare boards and solder them. **Reflow** soldering melts solder paste under all the parts at the same time. **Solder paste** is small solder balls mixed with flux, a chemical that cleans the metal. A hot plate works well for parts on one side of a board.

1. **Tape the board down.** Align the **stencil**, a thin steel sheet with a hole above each pad.
2. **Apply the paste.** Pull it across once with a flat card. Lift the stencil straight up.
3. **Place the parts** with tweezers. Small errors are acceptable, because the surface tension of the liquid solder pulls small parts toward their pads.
4. **Heat the board** until all the paste is liquid and shiny. Then stop the heat. Do not move the board until it is solid.
5. **Inspect it under magnification.** Look for a **solder bridge**, which is solder that joins two pads by accident. Remove it with flux and braid.

The alloy sets the temperature:

| Paste | Melts at about | Typical peak | Notes |
|---|---|---|---|
| [Sn42Bi58](https://jlcpcb.com/blog/low-temperature-solder-paste-sn-bi-guide) | 138 °C | 165 to 180 °C | Easier on parts, but the joints are more brittle |
| [SAC305](https://jlcpcb.com/blog/solder-melting-point-guide) | 217 °C | 235 to 250 °C | Standard lead-free alloy |

The peak is above the melting point because every joint must melt, including the coldest one. Too much heat or time damages parts, so follow the datasheet of your paste. One small hot plate, the Miniware MHP30, was [listed at $189.95](https://www.sparkfun.com/mini-hot-plate-preheater-mhp30.html). Check that your board fits the heated area.

<div class="note danger">

**Never reflow a battery.** Heat can make a lithium cell catch fire. Connect the battery only after the board is assembled, cool and tested. Use the hot plate on a heat-proof surface with ventilation, and never leave it unattended. Wash your hands after you touch paste.

</div>

<div class="note try">

**Practise on small pads.** In the Solder Bench project [Temperature sensor board](/bench?level=sensor) you solder surface-mount parts with an iron, not with a hot plate. You practise flux, small amounts of solder, and a check for shorts before you connect the power.

</div>

## Bring up the board in eight steps

A fault can destroy a new board in seconds. The order of these steps limits the damage. You first look for faults that need no power. Then you apply power that is too weak to do much damage. You run code only when the power is correct.

<figure>
<svg viewBox="0 0 720 270" role="img" aria-label="Bring-up in three stages. Stage one has no power: inspect, then check rails to ground. Stage two has limited power: set the limit, watch current and heat, measure every rail. Stage three is code: read the chip ID, test one block, record each fault. Each stage has a stop condition.">
<g stroke="currentColor" stroke-width="2">
<rect x="15" y="20" width="210" height="140" rx="4" fill="var(--paper)"/>
<rect x="255" y="20" width="210" height="140" rx="4" fill="var(--paper)"/>
<rect x="495" y="20" width="210" height="140" rx="4" fill="var(--paper)"/>
<rect x="15" y="190" width="210" height="62" rx="4" fill="var(--pink)"/>
<rect x="255" y="190" width="210" height="62" rx="4" fill="var(--pink)"/>
<rect x="495" y="190" width="210" height="62" rx="4" fill="var(--pink)"/>
</g>
<g fill="none" stroke="currentColor" stroke-width="2">
<path d="M120 160 V190 M360 160 V190 M600 160 V190"/>
</g>
<g fill="none" stroke="var(--mat)" stroke-width="3">
<path d="M225 90 H246 M465 90 H486"/>
</g>
<g fill="var(--mat)">
<path d="M243 82 L255 90 L243 98 Z"/>
<path d="M483 82 L495 90 L483 98 Z"/>
</g>
<g fill="currentColor" font-size="16" font-weight="700" text-anchor="middle">
<text x="120" y="48">No power</text>
<text x="360" y="48">Limited power</text>
<text x="600" y="48">Code</text>
</g>
<g fill="currentColor" font-size="15">
<text x="29" y="80">1 Inspect the board</text>
<text x="29" y="108">2 Check for shorts</text>
<text x="269" y="80">3 Set the limit</text>
<text x="269" y="108">4 Watch current, heat</text>
<text x="269" y="136">5 Measure every rail</text>
<text x="509" y="80">6 Read the chip ID</text>
<text x="509" y="108">7 Test one block</text>
<text x="509" y="136">8 Record each fault</text>
</g>
<g fill="currentColor" font-size="15" text-anchor="middle">
<text x="120" y="216">Short to ground?</text>
<text x="120" y="238">Do not apply power.</text>
<text x="360" y="216">Limit reached or hot?</text>
<text x="360" y="238">Remove power.</text>
<text x="600" y="216">No chip ID? Go back</text>
<text x="600" y="238">to rails and reset.</text>
</g>
</svg>
<figcaption>Do not go to the next stage until the current stage passes.</figcaption>
</figure>

1. **Inspect with no power.** Look for solder bridges, missing parts and wrong rotation.
2. **Check for shorts.** Put a multimeter in continuity mode. A **power rail** is a supply net, such as 3.3 V. Measure from each rail to ground. A short beep can be normal, because the meter charges the capacitors. A beep that continues suggests a short.
3. **Apply power with a current limit.** Set a bench supply to the correct input voltage, and set a low limit, for example 100 mA. Do this before you connect the board. Check the polarity. If your board normally takes power from the USB socket of a module, connect the supply to the module's 5 V input pin and to ground. Read the module's documentation first, and leave the USB cable disconnected.
4. **Watch the current and the heat.** If the supply reaches its limit or a part gets hot, remove the power.
5. **Measure every rail** with the multimeter. Compare each value with the one that you wrote down before the test.
6. **Connect the programmer or USB.** Read the chip ID before you write your own firmware. A correct ID shows that the chip has power, runs, and can communicate.
7. **Test one block at a time** with small programs: LED, button, I2C scan (a search for devices on a sensor bus), sensor, then radio.
8. **Record each fault and fix.** Then update the schematic for revision 2.

### Why the current limit matters

Compare two supplies on a 5 V board with a fault. A supply that can deliver 3 A can put 5 x 3 = 15 W into the board. A supply with a limit of 100 mA can put in at most 5 x 0.1 = 0.5 W. The second usually gives you time to react.

A low limit can also look like a fault. A radio needs more than 100 mA in short peaks when it transmits. The supply then lowers its voltage, and the chip resets. Raise the limit after the rails pass and before you test the radio. Espressif, for example, asks for a 3.3 V supply of [at least 500 mA](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html) for the ESP32-S3.

<div class="note danger">

**Use one power source at a time.** At step 6, a USB cable can also supply power. Two supplies on the same rail can push current into each other. Disconnect the bench supply first, unless your design has a circuit that handles both sources.

</div>

### Why you test one block at a time

Suppose that you load the complete firmware and nothing happens. The cause can be the power, the chip, the bus, a sensor or your code. If the LED program worked and the I2C scan finds no device, the search area is small: the bus wires, the pull-up resistors, and the power to that sensor.

Your board must allow these tests. Add a test point on each rail and a removable link after the regulator, as the [PCB design](/learn/pcb-design) chapter describes.

<div class="note try">

**Practise a bring-up in stages.** In the Solder Bench project [Ring development board](/bench?level=ring) you solder a radio module, a charger and a sensor board. The test shows the supply first, then the radio, then the sensor, so you can find the first stage that fails. The battery stays disconnected.

</div>

## Expect a revision 2

A first board with a fault is normal. Makers [reported these agent-assisted boards](https://news.ycombinator.com/item?id=49569366):

- An LED earring needed a corrected coin-cell footprint. The first one had no through-holes.
- A small RP2040 board worked on the first order, but two printed labels were swapped.
- A video circuit worked after one hand-soldered wire.

You can often cut a trace or add a wire and continue the tests. Find as many faults as you can on revision 1 before you pay for revision 2. As a rough guess, plan for two or three revisions at $60 to $150 each, assembled.

<div class="note ring">

**What miniaturisation costs.** A plain 2-layer board costs a few dollars. The [Onion Ring](https://github.com/oniondas/Onion-Ring/tree/main/hardware/bom) design uses a six-layer board with rigid and flexible sections. Its parts list estimates $60 for the board and $50 for assembly, for each prototype.

The [Aura ring](https://heypcb.ai/ring/designs/aura/ring) uses a flexible board with very small laser-drilled holes. We found no published cost to make it. Learn on a plain board first. See the [ring case study](/learn/ring-case-study).

</div>

## Give the agent the repeatable checks

An agent can export the manufacturing files with `kicad-cli`, so that each order comes from one script. It can also compare your BOM with the stock and part class at the assembler.

Keep three tasks for yourself: the rotation check in the placement preview, the first power-on, and the decision to pay. The agent cannot see the board, so give it your measured values.

<div class="note try">

**Compare two real quotes, then order.** You need the Gerber files of your own carrier board from [PCB design](/learn/pcb-design). A carrier board holds a ready-made module and connects it to your parts.

1. Upload the files to one China fab. Open the Gerber preview. Expect the correct outline, all holes, and readable text.
2. Select five boards. If you want assembly, add the BOM and placement file. Check the rotation of every polarised part.
3. Enter your address. Write down the boards, assembly, shipping, duty, tax and fees as separate lines.
4. Do the same with one local fab, such as AISLER or OSH Park. Compare bare boards.
5. Save both quotes in your repository with the date, the fab's holiday notice and the promised build time. Divide each landed cost by the number of boards.
6. Write your bring-up sheet now. List each rail, its expected voltage, the first current limit, and the order of the block tests.
7. Choose a fab, and order.

**Expected result:** your repository holds two dated quotes with a landed cost per board, a bring-up sheet, and one order confirmation. If a duty or fee is still unknown, ask the fab before you pay.

</div>

## Where to go deeper

- [JLCPCB assembly price page](https://jlcpcb.com/help/article/pcb-assembly-price) lists the surcharges that the simple estimate leaves out.
- [JLCPCB assembly capabilities](https://jlcpcb.com/capabilities/pcb-assembly-capabilities) shows the limits to check before you draw the board.
- [JLCPCB EU customs FAQ](https://jlcpcb.com/help/article/eu-customs-reform-faq) explains duty, fees and shipping methods for EU buyers.
- [Altium on test points and prototypes](https://resources.altium.com/p/avoid-first-pass-perils-prototyping-runs-your-electronics) helps you design a board that is easy to bring up.
