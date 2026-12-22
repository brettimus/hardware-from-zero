Checked: 2026-12-22

# Home lab, shopping list, safety and first bench exercises

For a software developer with no electronics background who wants to start in early 2027.

## How to read the prices

- Prices come from retailer pages and search results seen on 2026-12-22. Many pages show no date. Check the price at checkout.
- Currencies are mixed (USD and EUR). Some prices include VAT and some do not. Treat the budget totals as planning numbers, not quotes.
- "est." means my estimate, with no source. Treat every "est." figure as UNVERIFIED.

## Short answer: the order of purchase

1. Safety glasses, a soldering iron, a stand, solder, flush cutters, a way to move fumes away.
2. A multimeter.
3. A breadboard, jumper wires, a small parts kit, one or two microcontroller boards.
4. A cheap logic analyser.
5. A bench power supply with a current limit.
6. An oscilloscope, when you have a question that the multimeter and logic analyser cannot answer.
7. Microscope, hot plate, 3D printer, when a specific project needs each one.

The reason for this order: most early mistakes are wrong wiring, bad solder joints and wrong software settings. A multimeter and a logic analyser find most of these. This is my judgment, not a sourced rule.

## Tools, one by one

### Soldering iron

**Pinecil V2** (Pine64). The [Pine64 page](https://pine64.com/?p=158078) lists a $25.99 community price and $35.99 retail, in stock, with one ST-B2 tip. It accepts USB-C PD or QC 3.0 (12 to 20 V, 3 A) or a 12 to 24 V barrel jack. No power supply is listed in the box. Resellers charge more: [SparkFun lists a much higher price](https://www.sparkfun.com/pinecil-smart-mini-portable-soldering-iron.html).

A mains soldering station is also a good choice. The Pinecil is small and cheap, but you must supply the power adapter and the stand. Do not use an unregulated iron with no temperature control (my advice).

Also buy: a stand with brass wool, a silicone mat, desoldering braid, a flux pen or paste, thin solder (0.5 to 0.8 mm), flush cutters, wire strippers, tweezers. A chisel-shaped tip is easier for a beginner than a sharp point (my advice).

### Multimeter

- **Low cost:** Aneng AN8009 class. Listings vary widely (about $26 to $64 and more in the search results); one [forum review thread](https://budgetlightforum.com/t/test-review-of-dmm-aneng-an8009/48660) covers the model. Use it on low voltage only (my advice).
- **Middle:** UNI-T UT139C. [TME](https://www.tme.com/il/en/details/ut139c/portable-digital-multimeters/uni-t/) showed about EUR 50 net / 61 gross, with none in stock. [SOS Electronic](https://www.soselectronic.com/de-de/products/uni-t/ut139c-153800) showed 61.27 EUR without VAT.
- **Better:** Brymen BM235. [TME](https://www.tme.eu/sa/en/details/bm235/portable-digital-multimeters/brymen/) showed about 100.53 EUR net, out of stock; a [German price comparison](https://preisvergleich.heise.de/brymen-bm235-multimeter-a3453580.html?va=b) showed about 120 EUR for the EEVblog version.

Meters have a CAT rating that describes how large a voltage spike the meter can survive in a given electrical environment. A higher CAT number means more energy. CAT II covers appliances plugged into a socket; CAT III and IV cover building wiring and the supply entry ([Fluke, a manufacturer source](https://www.fluke.com/en/learn/blog/safety/safe-test-tools-real-world-use)). A printed rating on a very cheap meter may not be tested (UNVERIFIED for any specific model).

### Logic analyser

A logic analyser records digital signals (high/low over time) and decodes protocols such as UART, I2C and SPI. For a developer this is the most familiar tool: it is like a packet capture for wires.

- **Low cost:** an 8-channel 24 MHz clone based on the Cypress FX2 chip, about $10 according to a [review site](https://microcontrollerslab.com/?p=42853) (price UNVERIFIED). It works with the open-source [sigrok / PulseView](https://sigrok.org/wiki/Saleae_Logic8) software family.
- **Premium:** [Saleae Logic 8](https://www.adafruit.com/products/2512), listed at $499. It has good software. Do not buy it at the start.

A logic analyser does not show voltage shape, noise or a slow edge. That is the job of an oscilloscope. Do not connect a cheap analyser to signals above its input rating, and never to mains.

### Bench power supply

A bench supply gives an adjustable voltage with an adjustable current limit. The current limit is the important part: with a low limit (for example 100 mA), a wiring mistake usually causes the supply to reduce its voltage instead of burning the part.

**Alientek DP100:** a small supply powered from USB-C PD, up to about 30 V and 5 A ([retailer listing](https://www.polartech.com.au/products/dp100-alientek-dc-power-supply-variable-30v-5a-bench-supply-adjustable-regulated-digits-display-mini-portable-lab-voltage-regulator-switch-100w.oembed), [EEVblog review](https://eevblog.com/?p=74996)). [Switch Science (Japan)](https://www.switch-science.com/products/9414) lists it at 8,800 JPY with tax. An LCSC search result showed about $62, but the product page I opened said "not found", so that price is UNVERIFIED. The output available depends on the USB-C adapter.

Until you buy one, power your boards from USB.

### Oscilloscope

An oscilloscope draws voltage against time. You need it for analog signals, power supply noise, motor drive signals and signals that look correct in software but fail on the wire.

- **Rigol DHO804:** 4 channels, 70 MHz, 12-bit, decodes I2C, SPI and UART, four probes, powered by USB-C (12 V, 4 A). [Eleshop](https://eleshop.eu/rigol-dho804-oscilloscope.html) lists 389.00 EUR without VAT. With 21% VAT that is about 471 EUR (my calculation; your rate can differ). An [atomic14 comparison](https://www.atomic14.com/bench/scopes/) gives a street range of $300 to $420.
- **Cheaper:** handheld FNIRSI units such as the 2C53T, about $60 to $90 in the [same comparison](https://www.atomic14.com/bench/scopes/). These are useful to see a waveform. They are much more limited than the Rigol.

Recommendation: postpone. Also, the ground clip of a normal mains-powered oscilloscope is usually connected to protective earth. If you clip it to a point that is not at earth potential, you can cause a short circuit. Learn this before you probe anything except a small isolated board.

### Hot plate

A small hot plate melts solder paste under surface-mount parts, including parts with pads underneath that an iron cannot reach.

- **Miniware MHP30:** [SparkFun](https://www.sparkfun.com/mini-hot-plate-preheater-mhp30.html) lists $189.95, in stock, 100 to 350 C, 60 W, USB-C PD.
- **Miniware MHP50:** a newer, related model. One retailer [names it as the replacement](https://core-electronics.com.au/mini-hot-plate-preheater-with-usb-c-power-supply.html) for a retired MHP30 kit. An [LCSC listing](https://www.lcsc.com/product-image/C49317844.html) appeared with a much lower reference price (about $26); I could not confirm that this is the complete product (UNVERIFIED).

Postpone until you design or assemble a surface-mount board. Many first boards can be ordered already assembled.

### Magnification

Start with a cheap loupe or your phone camera. For fine surface-mount work, people use a digital microscope or an optical stereo microscope.

- **Andonstar AD246S-M** (screen, digital): US listings from about $169 to $288 in search results, for example [eBay](https://ebay.com/p/20054512111) and [Newegg](https://www.newegg.com/p/3A1-003D-00013). The AD246S-P is a different variant and was much more expensive in the one EUR listing seen.
- A stereo microscope gives depth perception, which a screen does not. I did not verify a price.

### 3D printer

For enclosures and fixtures. **Bambu Lab A1 mini:** the [EU store](https://eu.store.bambulab.com/it-it/products/a1-mini) showed 199 EUR (crossed-out price 319 EUR) in search results; a [US listing](https://www.dealmoon.com/en/199-bambu-lab-a1-mini-3d-printer/6265006.html) showed $199. Sale prices change often. Build volume is 180 x 180 x 180 mm ([Galaxus](https://www.galaxus.de/en/s1/product/bambu-lab-a1-mini-180-x-180-x-180-mm-3d-printers-42984158)). Elegoo sells alternatives ([EU store](https://eu.elegoo.com/collections/fdm-printers.oembed?page=3)).

Postpone unless you want to learn CAD now. A print service or a local makerspace also works.

### Boards

- **Raspberry Pi Pico 2 W:** [Pimoroni EU](https://shop.pimoroni.com/en-eu/products/raspberry-pi-pico-2-w) showed 6.95 EUR; [TME](https://www.tme.eu/gb/details/sc1633/raspberry-pi-embedded/raspberry-pi/raspberry-pi-pico-2-w/) showed 6.14 EUR net, 7.37 gross. Buy a version with headers, or buy headers and use them as your first soldering job.
- **Seeed XIAO ESP32C6:** very small, Wi-Fi and Bluetooth; [The Pi Hut](https://thepihut.com/products/seeed-xiao-esp32c6) listed 5.70 GBP. Small size makes it suitable for wearables.
- **Raspberry Pi Debug Probe:** lets you (and a coding agent, through command-line debug tools) flash and step through code. A [retailer lists the kit](https://littlebirdelectronics.com.au/products/raspberry-pi-debug-probe-kit.md) at 29.26 (probably AUD). A second Pico can also act as a probe (check the current Raspberry Pi documentation).

Buy two of each cheap board. You will probably damage one.

### Component kit and breadboard

A breadboard lets you connect parts without solder. Buy a full-size one (830 points), pre-cut jumper wires, and a kit with resistors, capacitors, LEDs, buttons, diodes, a few transistors (MOSFETs), a potentiometer and a few sensors. Note that the [SparkFun Beginner Parts Kit](https://www.sparkfun.com/sparkfun-beginner-parts-kit-1.html) ($19.95) does not include resistors, according to the search result; check the contents of any kit.

## Three budgets

### About 100 EUR/USD: solder and measure

| Item | Planning price |
|---|---|
| Pinecil V2 | 30 |
| USB-C PD adapter, 65 W (skip if you own one) | 0 to 25 (est.) |
| Stand, brass wool, tip cleaner | 8 (est.) |
| Lead-free solder, flux, braid | 15 (est.) |
| Flush cutters, strippers, tweezers | 12 (est.) |
| Safety glasses | 6 (est.) |
| Low-cost multimeter | 25 to 35 (est.) |
| Breadboard, jumpers, small parts kit | 20 (est.) |
| Pico 2 W | 7 |

Total: about 125 to 160. To get near 100, use a charger you own, buy a kit that bundles tools, and delay the second board. A small fan that pulls air away from your face is the minimum for fumes; open a window.

Check that your laptop or phone charger offers 20 V or at least 12 V over USB-C PD.

### About 300: a usable bench

Everything above, plus:

| Item | Planning price |
|---|---|
| Better multimeter (UT139C or similar) instead of the cheap one | +30 to 40 |
| Logic analyser, 8-channel clone | 10 to 15 |
| DP100 bench supply | 60 to 75 (UNVERIFIED) |
| Fume extractor with filter | 40 to 60 (est.) |
| ESD mat and wrist strap | 20 to 30 (est.) |
| Debug probe, XIAO ESP32C6, spare boards | 35 (est.) |
| Perfboard, headers, connectors, helping hands | 30 (est.) |

Total: about 350 to 440. If 300 is a hard limit, delay the bench supply.

### About 800: add one large instrument, then one tool

The 300 bench plus the DHO804 (about 470 with VAT) is about 820 to 910. That uses the whole budget. A microscope (about 170 to 250), a hot plate (about 190) and a printer (about 200) will not also fit.

Two sensible options:

- **A, firmware and circuits:** DHO804, nothing else yet.
- **B, small boards and objects:** no large scope; a handheld scope (about 80), printer (200), microscope (200), and keep about 100 for PCB orders and parts.

For your situation I recommend starting with the 100 tier, adding the 300 tier items in the first month, and choosing A or B after your first two projects.

### Buy now, buy later, do not buy

- **Now:** glasses, iron, meter, breadboard kit, boards.
- **Later:** bench supply, scope, printer, microscope, hot plate.
- **Avoid at the start:** hot air station, resin 3D printer (liquid resin needs its own safety setup), CNC or laser machines, large assortments of parts you have no plan for, any mains-voltage project.

## Where to buy

| Shop | Good for | Notes |
|---|---|---|
| [LCSC](https://www.lcsc.com/faqs/lcsc-information/global-sourcing-parts-purchase-terms) | Cheap parts in China, same ecosystem as JLCPCB assembly | Import duties and taxes are the customer's responsibility per its terms. Free shipping offers [change month to month](https://www.lcsc.com/blog/free-shipping-at-lcsc/). |
| [DigiKey](https://www.digikey.com/en/maker/projects/single-cell-lipo-battery-care/252815d835d74b77b67e4ccc5299ea42), [Mouser](https://www.mouser.co.uk/c/tools-supplies/tools/other-tools/?b=DFRobot) | Genuine parts, datasheets, exact part numbers | Better when a part must be real and traceable. |
| AliExpress | Tools, modules, kits | Quality and authenticity vary. Do not buy loose lithium cells or mains adapters from unknown sellers (my advice). |
| [Adafruit](https://learn.adafruit.com/li-ion-and-lipoly-batteries), [SparkFun](https://sparkfun.com/categories/2) | Beginner boards with good tutorials | Higher price; the documentation is the value. |
| EU: [Pimoroni EU](https://shop.pimoroni.com/en-eu/collections/pico), [TME](https://www.tme.eu/gb/katalog/workplace-equipment_112607/p,brymen_258/), [Eleshop](https://eleshop.eu/rigol-dho804-oscilloscope.html); also Berrybase and Reichelt (seen only in a price comparison) | Fast delivery, VAT handled | Pimoroni is a UK company with an EU storefront. |

**Import costs, EU:** since 1 July 2026 a temporary 3 EUR customs duty applies to low-value parcels (up to 150 EUR) from outside the EU. It applies per tariff category, not per parcel: five T-shirts cost one charge, three T-shirts and a watch cost two ([European Commission](https://commission.europa.eu/news-and-media/news/ensuring-fairness-and-safety-eur3-customs-duty-low-value-parcels-2026-06-29_en)). Mixed parts orders can therefore collect several charges. VAT is separate.

**Import costs, US:** duty-free "de minimis" entry is suspended ([Congressional Research Service summary](https://www.everycrsreport.com/files/2026-08-07_IF12891_c01460d13e4142a16bbb301803b1a4f6c049a8a0.html)). Tariff rates changed several times in 2025 and 2026. Read the checkout total.

**Timing:** early 2027 includes Chinese New Year, when China-based shops slow down or close. LCSC published a [schedule notice for 2026](https://www.lcsc.com/faqs/notice/chinese-new-year-2026-service-schedule); look for the 2027 notice and order early.

## Safety

This is a summary, not training. The hazards at this level are burns, fumes, lead, eye injury, battery fire and mains shock.

### Mains voltage: do not work on it

- Rule for year one: build only low-voltage circuits (USB, 3.3 V, 5 V, 12 V) powered by a bought, certified adapter or a bench supply. Do not open mains devices. Do not put mains on a breadboard.
- Capacitors can stay charged after you remove the plug ([HSE servicing sheet](https://www.hse.gov.uk/PUBNS/eis36.pdf)).
- A residual current device (RCD) on your bench sockets is a useful layer of protection. An isolation transformer can stop an RCD from detecting a fault ([Hackaday](https://hackaday.com/2016/05/11/looking-mains-voltage-in-the-eye-and-surviving-part-1)), so do not treat it as a simple safety upgrade.
- Official background: [HSE electrical safety introduction](https://www.hse.gov.uk/Electricity/introduction.htm).

### Soldering fumes

- The visible smoke comes mostly from flux. The UK Health and Safety Executive calls rosin-based flux fume [a top cause of occupational asthma](https://www.hse.gov.uk/asthma/solderers.htm). Lead-free solder with a rosin flux has the same flux hazard.
- HSE controls: consider a rosin-free flux, do not overheat the iron, use extraction, keep your head out of the plume. HSE says small bench boxes are of limited use unless they have a HEPA filter ([same page](https://www.hse.gov.uk/asthma/solderers.htm)). Full leaflet: [INDG249](https://www.hse.gov.uk/pubns/indg249.htm) (2015, page updated 2025).
- "No-clean" does not mean "no fume" or "rosin-free". Read the safety data sheet (my advice). If you have asthma, take this more seriously and talk to a doctor.

### Lead

- Buy lead-free solder (for example SnCuNi or SAC305). Leaded solder is easier to use, but the benefit is small with a temperature-controlled iron (my judgment).
- The US CDC lists soldering among [hobbies that can involve lead exposure](https://cdc.gov/lead-prevention/prevention/jobs-hobbies-activities.html), and notes that lead dust can reach children at home.
- If you touch leaded solder or old boards: do not eat or drink at the bench, wash your hands, keep the work away from living areas and children ([Virginia Department of Health](https://www.vdh.virginia.gov/leadsafe/information-for-adults/)). NIOSH says ordinary soap does not remove all lead dust ([NIOSH](https://www.cdc.gov/niosh/lead/prevention/information-for-workers.html)).

### Eyes and burns

- Wear safety glasses when you solder and when you cut leads. Solder can spit and cut leads fly ([Carnegie Mellon EHS](https://www.cmu.edu/ehs/Laboratory-Safety/chemical-safety/documents/ehs-guideline---soldering-safety.pdf), [Harvard EHS](https://www.ehs.harvard.edu/node/8294)). Hold the lead when you cut it.
- Always return the iron to the stand. Do not catch a falling iron. Cool a burn under running water (general first aid; no source opened).

### Lithium batteries (LiPo / Li-ion)

From [Adafruit's battery guide](https://learn.adafruit.com/li-ion-and-lipoly-batteries):

- Use a charger made for that cell type and voltage. Keep the charge rate at or below about 1C (a current in mA equal to the capacity in mAh). Charge between about 0 and 50 C.
- Use cells with a protection circuit. Raw cells have none.
- Do not short, pierce, crush or disassemble a cell. Do not solder to the cell.
- Stop using a cell that smells, heats, changes colour or changes shape.

Also:

- Check connector polarity with a meter before the first connection. Same plug shape does not guarantee same wiring (widely reported for JST-type battery plugs; UNVERIFIED here).
- Do not leave charging cells unattended ([University of Vermont](https://www.uvm.edu/d10-files/documents/2024-12/lipo_battery_safety.pdf)).
- Do not use loose 18650 cells removed from battery packs ([CPSC, 2021](https://www.cpsc.gov/content/cpsc-issues-consumer-safety-warning-serious-injury-or-death-can-occur-if-lithium-ion-battery)).
- A swollen cell goes to battery recycling. Do not charge it.
- Delay battery projects until you have done several USB-powered ones.

### Static discharge (ESD)

A static spark you cannot feel can damage a chip. Sensible habits: keep parts in their anti-static bags, touch a grounded metal object before you handle boards, avoid polyester, use a mat and wrist strap when you work a lot ([iFixit](https://www.ifixit.com/Wiki/ESD)). A proper strap has a high resistance (about 1 megohm) in the lead to protect you ([electronics-notes](https://www.electronics-notes.com/articles/constructional_techniques/electrostatic-discharge/esd-antistatic-wrist-straps.php)). Do not wear a grounded strap while you work on anything with high voltage.

## First 10 exercises

Use USB power or a bench supply with a low current limit. Each exercise has a check. You can ask a coding agent to write firmware and explain results, but make the prediction and the measurement yourself. An agent cannot see your wiring.

1. **Meter basics.** Measure a USB supply pin (about 5 V), five resistors, and continuity between breadboard holes. Draw which holes are connected. Check: your drawing predicts the beeps.
2. **LED and resistor.** Calculate the resistor: R = (supply voltage - LED voltage) / current. For 3.3 V, a 2 V LED and 5 mA, R is 260 ohm; use 270 or 330. Check: the measured voltage across the resistor, divided by R, matches the current you expected.
3. **Voltage divider.** Two resistors in series. Predict the middle voltage, then measure. Then replace one with a potentiometer. Check: within a few percent.
4. **Blink and button.** Program a Pico 2 W. Add a button with a pull-up resistor (a resistor that holds an input high when the button is open). Remove the pull-up and observe the unstable input.
5. **First solder joints.** Solder headers to a board, then 30 joints on perfboard. Check: each joint is shiny or evenly smooth, covers the pad and the pin, and no neighbours are bridged (test with continuity).
6. **Desolder and repair.** Remove five joints with braid. Check: holes are open and pads are still attached.
7. **Read a datasheet, then drive a load.** Use a logic-level MOSFET to switch a small motor or LED strip, with a diode across the motor to absorb the voltage spike. Check: you can name the absolute maximum ratings that matter.
8. **I2C sensor.** Connect a temperature sensor. Scan the bus, read a value. Then unplug the data wire and study the error.
9. **Logic analyser.** Capture the I2C and a UART message from exercise 8. Decode them in PulseView. Check: the decoded bytes match your program's log. Then use a wrong baud rate and see the difference.
10. **Make one small object.** Move the exercise 8 circuit to perfboard, add a USB connector or board socket, and write a one-page note: schematic, parts list, current draw, what failed. Optional: draw the same circuit in KiCad as preparation for your first ordered PCB.

## Open questions

- Which country and currency apply? This changes shops, VAT, customs and the budget totals.
- Does the learner have space with a window or an extractor, and are children or pets in the home? This affects the fume and lead advice.
- Current verified prices for: DP100, MHP50, a stereo microscope, fume extractors, ESD mats, the clone logic analyser. These are estimates or UNVERIFIED above.
- What is the first real project (wearable, keyboard, sensor, robot)? This decides between options A and B in the 800 tier.
- LCSC 2027 Chinese New Year schedule: not yet found.
- How LCSC handles the EU 3 EUR duty at checkout: not confirmed.
