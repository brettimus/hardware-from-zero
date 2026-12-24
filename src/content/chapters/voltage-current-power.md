## Why this comes first

A board resets when its motor starts. A sensor reads 3% too high, but only sometimes. A pin stops working after you connect an LED (light-emitting diode). None of these faults is in the code, and no log line names the cause.

You find faults like these with a small set of ideas: voltage, current, resistance, power and ground. You also need one habit. Before you measure a value, say what you expect it to be. A measurement without a prediction tells you a number. A measurement with a prediction tells you if your model of the circuit is correct.

This chapter uses one circuit to teach all of it: a supply, a resistor and an LED.

## The four quantities

**Voltage** is the difference in electrical potential between two points. Its unit is the volt (V). Voltage always needs two points. When someone says "this pin is at 3.3 V", they mean "3.3 V compared with ground". The second point is implied.

**Current** is the rate at which charge flows through a path. Its unit is the ampere (A). Small circuits use the milliampere (mA), which is 0.001 A. Voltage is *across* a part. Current is *through* it.

**Resistance** describes how much voltage a part needs for a given current. Its unit is the ohm. For a resistor, the three quantities have a fixed relation, called Ohm's law:

**V = I × R**

If you know two of them, you can calculate the third: 3.3 V across a 1,000 ohm resistor gives 3.3 / 1,000 = 0.0033 A, or 3.3 mA.

**Power** is the rate at which a part uses energy. Its unit is the watt (W):

**P = V × I**

This formula works for every part. For a resistor, you can combine it with Ohm's law to get P = I² × R and P = V² / R. A resistor turns all of this power into heat. The square matters: if you double the current through a resistor, it makes four times the heat.

A common teaching picture compares voltage with water pressure and current with water flow. The picture helps with one point: a difference in pressure causes flow. It fails on another. If you cut a pipe, water runs out of the end. If you cut a wire, the current stops, because charge needs a complete loop.

<div class="note">

**Common mistake: units.** Most wrong answers at this stage are wrong by a factor of 1,000. Convert mA to A before you use the formulas. There is also a useful shortcut: volts divided by kilohms gives milliamperes. So 3.3 V across 1 kilohm is 3.3 mA.

</div>

### A load takes the current it needs

A load is any part or circuit that uses power. A USB adapter can have the label "5 V, 3 A". The two numbers have different meanings.

- 5 V is what the adapter supplies. It must match what your board accepts.
- 3 A is the maximum that the adapter can deliver. It is not what it forces into the board.

If your board needs 0.1 A at 5 V, it takes 0.1 A from a 1 A adapter and 0.1 A from a 3 A adapter. A higher current rating does not damage the board. A higher voltage can.

The opposite case is a real fault. If the board needs more current than the supply can deliver, the voltage falls. The microcontroller can then reset.

## Current flows in loops

Look at the circuit below. Current leaves the positive side of the supply. It goes through the resistor, then through the LED, and returns to the supply.

<figure>
<svg viewBox="0 0 720 300" role="img" aria-label="A loop with a 3.3 volt supply, a 270 ohm resistor and a red LED. Node A is at 3.3 volts, node B is at 2.0 volts and node C is ground at 0 volts. The current is 4.8 milliamperes everywhere in the loop.">
<g fill="none" stroke="currentColor" stroke-width="2.5">
<path d="M130 110 V60 H280 M400 60 H560 V110 M560 190 V250 H130 V190"/>
</g>
<g stroke="currentColor" stroke-width="2">
<rect x="60" y="110" width="140" height="80" rx="4" fill="var(--paper)"/>
<rect x="280" y="40" width="120" height="40" rx="4" fill="var(--pink)"/>
<rect x="490" y="110" width="140" height="80" rx="4" fill="var(--yellow)"/>
</g>
<g fill="var(--mat)">
<path d="M236 52 L252 60 L236 68 Z"/>
<path d="M552 214 L560 230 L568 214 Z"/>
<path d="M252 242 L236 250 L252 258 Z"/>
<path d="M122 92 L130 76 L138 92 Z"/>
<circle cx="190" cy="60" r="6"/>
<circle cx="470" cy="60" r="6"/>
<circle cx="340" cy="250" r="6"/>
</g>
<g fill="currentColor" font-size="16" text-anchor="middle">
<text x="130" y="155">3.3 V supply</text>
<text x="340" y="66">270 ohm</text>
<text x="340" y="104">1.3 V across it</text>
<text x="190" y="36">A: 3.3 V</text>
<text x="470" y="36">B: 2.0 V</text>
<text x="340" y="280">C: ground, 0 V</text>
</g>
<text x="345" y="172" font-size="16" font-weight="700" fill="var(--mat)" text-anchor="middle">4.8 mA everywhere in the loop</text>
<g fill="#1a1b3a" font-size="16" text-anchor="middle">
<text x="560" y="145">Red LED</text>
<text x="560" y="170">2.0 V across it</text>
</g>
</svg>
<figcaption>One loop with three nodes. The LED voltage of 2.0 V is an assumed value. The arrows show the direction of current.</figcaption>
</figure>

A **node** is a set of points that are connected directly, so they have the same voltage. This circuit has three: A, B and C. Two rules let you predict the whole circuit.

1. **The current is the same everywhere in a single loop.** The resistor does not use up current. The same 4.8 mA goes into the LED and returns to the supply. The energy is what the parts take.
2. **The voltages across the parts add up to the supply voltage.** Here, 1.3 V + 2.0 V = 3.3 V. This is Kirchhoff's voltage law.

The first rule has a more general form, Kirchhoff's current law: the current that enters a node is equal to the current that leaves it. You need that form when a circuit has branches.

If your measurements break one of these rules, either a measurement is wrong or the circuit is not the circuit that you think you built.

## Worked example: a resistor for an LED

You want to light a red LED from a 3.3 V output. You choose a target current of 5 mA. Assume that the LED has 2.0 V across it when it is lit. This voltage is the **forward voltage**. The value of 2.0 V is a round number for the calculation. Read the datasheet of your LED for the real one.

1. **Find the voltage across the resistor.** The loop voltages must add up to 3.3 V. The LED takes 2.0 V, so the resistor takes 3.3 − 2.0 = 1.3 V.
2. **Find the resistance.** R = V / I = 1.3 / 0.005 = 260 ohm.
3. **Choose a standard value.** Resistors come in standard steps. The common E12 series has 12 values in each factor of ten, and 270 ohm is the next one above 260 ohm. A larger value gives slightly less current, so rounding up is the safe direction.
4. **Calculate the real current.** I = 1.3 / 270 = 0.0048 A, or 4.8 mA.
5. **Check the power.** P = 1.3 V × 4.8 mA = about 6 mW in the resistor. A common through-hole resistor has a rating of 250 mW, so this one stays cool.

Try the calculator below. First, confirm the result above. Then change the supply to 5.0 V and predict the new resistor before you look. Last, select the blue LED preset with a 3.3 V supply, and see how little voltage is left for the resistor.

<hw-widget name="led-resistor"></hw-widget>

If the current comes from a microcontroller pin, the pin also has limits. Many loads, such as motors, need more current than a pin can supply. The chapter on [pins](/learn/digital-and-analog-pins) covers this. The chapter on [MOSFETs](/learn/capacitors-diodes-mosfets) shows how a pin can control a larger load.

<div class="note try">

**Use the calculation on a board.** In the Solder Bench project [Coin cell light](/bench?level=light) you work out the resistor for a red LED on a 3 V cell. Then you find it in a shop by its colour bands, solder it, and see if the LED lights.

</div>

## Why an LED needs the resistor

A resistor has a straight-line relation between voltage and current. Double the voltage and you get double the current. An LED does not behave like this. Below its forward voltage, almost no current flows. Near the forward voltage, the current rises very steeply. A change of 0.1 V can change the current several times over.

So you cannot set the current of an LED reliably with a voltage. The forward voltage differs between two LEDs of the same type. It also falls as the LED gets warmer, which lets more current through, which makes the LED warmer.

The series resistor solves this because it reacts in a predictable way. If the current tries to rise, the voltage across the resistor rises too. That leaves less voltage for the LED, which holds the current down.

You can calculate how well this works. Keep the 270 ohm resistor and change the LED voltage:

| Real LED voltage | Voltage across the resistor | Current |
|---|---|---|
| 1.8 V | 1.5 V | 5.6 mA |
| 2.0 V | 1.3 V | 4.8 mA |
| 2.2 V | 1.1 V | 4.1 mA |

The LED voltage was wrong by 0.2 V, and the current moved by only about 15%. With no resistor, the same error could change the current many times over.

<div class="note danger">

**An LED without a resistor.** Only the LED and the output resistance of the pin limit the current. The LED or the pin can fail. Sometimes the LED lights and nothing seems wrong. That does not show that the circuit is safe.

</div>

## Ground is a reference and a conductor

The word "ground" (GND) has two meanings on a small board. You need both.

**Ground is the node that you call 0 V.** Voltage needs two points, so you choose one node as the shared second point. In most small circuits, this is the negative side of the supply. The choice is a convention. It does not make the node special. Despite the name, it often has no connection to the earth.

**Ground is also a real conductor.** It is the wire or copper that carries current back to the supply. In the LED circuit, the ground wire carries the same 4.8 mA as the other wires.

For a developer, ground looks like a global variable. In a schematic, this is accurate: every point with the name GND is the same node. On a real board, it is only approximately true. Copper has a small resistance. It also has inductance, which means that it opposes fast changes in current. When current flows through the ground conductor, two points with the same name can have different voltages.

### Why two boards need a common ground

Suppose that one board sends a signal to a second board, and each has its own battery. You connect only the signal wire. The first board sets the wire to 3.3 V, but this means 3.3 V compared with *its own* ground. The second board measures the wire against a different ground. Nothing fixes the voltage between the two grounds, so the input value has no defined meaning. There is also no return path, so there is no complete loop for the signal current.

The fix is a wire from ground to ground. Connect it before the signal wire.

This fault can hide. If both boards get power from the same laptop over USB, they usually share a ground through the USB cables. The link works on your desk. It fails when you move one board to a battery.

<div class="note">

**Connect the grounds, not the supplies.** Two boards with separate power need a shared ground. Do not also join their 3.3 V outputs, unless the design allows it. Two regulators that drive the same wire can work against each other.

</div>

### How a motor changes a sensor reading

Now use Ohm's law on the ground wire. Assume that a motor draws 1 A. The motor and a sensor use the same wire to return to the supply. Assume that this wire has a resistance of 0.1 ohm.

V = I × R = 1 A × 0.1 ohm = 0.1 V

When the motor runs, the sensor's ground is 0.1 V above the supply's ground. The sensor output is relative to the sensor's own ground, so the output rises by 0.1 V too. The microcontroller measures it against the ground at the supply. If its analog input has a range of 3.3 V, the error is 0.1 / 3.3 = 3% of the full range.

<figure>
<svg viewBox="0 0 720 325" role="img" aria-label="Two wiring layouts. On the left, a motor and a sensor share one 0.1 ohm return wire, and the sensor ground rises to 0.1 volts. On the right, each has its own return wire, and the sensor ground stays near 0 volts.">
<path d="M360 20 V305" stroke="currentColor" stroke-width="1" stroke-dasharray="5 6" fill="none"/>
<g fill="none" stroke="currentColor" stroke-width="2.5">
<path d="M90 110 V170 H265 V110 M178 170 V270"/>
<path d="M450 110 V270 M625 110 V270"/>
</g>
<g stroke="currentColor" stroke-width="2">
<rect x="30" y="60" width="120" height="50" rx="4" fill="var(--paper)"/>
<rect x="200" y="60" width="130" height="50" rx="4" fill="var(--paper)"/>
<rect x="118" y="195" width="120" height="40" rx="4" fill="var(--pink)"/>
<rect x="98" y="270" width="160" height="36" rx="4" fill="var(--paper)"/>
<rect x="390" y="60" width="120" height="50" rx="4" fill="var(--paper)"/>
<rect x="560" y="60" width="130" height="50" rx="4" fill="var(--paper)"/>
<rect x="390" y="180" width="120" height="40" rx="4" fill="var(--pink)"/>
<rect x="565" y="180" width="120" height="40" rx="4" fill="var(--pink)"/>
<rect x="390" y="270" width="295" height="36" rx="4" fill="var(--paper)"/>
</g>
<g fill="currentColor" font-size="16" text-anchor="middle">
<text x="180" y="36" font-weight="700">Shared return wire</text>
<text x="540" y="36" font-weight="700">Separate return wires</text>
<text x="90" y="91">Motor, 1 A</text>
<text x="265" y="91">Sensor</text>
<text x="178" y="221">0.1 ohm</text>
<text x="178" y="294">Supply, 0 V</text>
<text x="450" y="91">Motor, 1 A</text>
<text x="625" y="91">Sensor</text>
<text x="450" y="206">0.1 ohm</text>
<text x="625" y="206">0.1 ohm</text>
<text x="537" y="294">Supply, 0 V</text>
</g>
<g fill="var(--mat)" font-size="16" font-weight="700">
<text x="178" y="156" text-anchor="middle">+0.1 V here</text>
<text x="460" y="150">+0.1 V</text>
<text x="615" y="150" text-anchor="end">near 0 V</text>
</g>
</svg>
<figcaption>Only the return wires are shown. The motor current causes the same 0.1 V drop in both layouts. On the right, the sensor is not on that wire. All values are assumed.</figcaption>
</figure>

A software filter does not fix this well. The error is present for as long as the motor runs, so an average includes it. The better fix is in the wiring. Give the motor its own return wire, and join the two wires at the supply. If the sensor draws 5 mA through its own 0.1 ohm wire, its ground moves by only 0.0005 V.

Use this as a diagnostic question. When a reading changes at the same moment as a large load, ask which conductor they share.

### On a circuit board, the return path is a shape

A printed circuit board (PCB) often has a **ground plane**, which is a large area of copper connected to ground. When a signal changes quickly, its return current flows in the plane directly under the signal trace. That path gives the smallest loop. If there is a gap in the plane under the trace, the current must go around it. The loop becomes larger. A larger loop radiates more noise and picks up more noise.

[Layout guidance from Texas Instruments](https://web.pa.msu.edu/hep/atlas/l1calo/reference/other/high_speed_routing_references/ti_high_speed_layout_guide.pdf) says not to route signals over a gap and to keep return loops small. That link is a copy on a university site, and we saw only a search summary of it, so the exact wording is not verified. For a first board, keep the ground plane in one piece. The chapter on [PCB design](/learn/pcb-design) shows how.

<div class="note ring">

**Why the ring uses 1.8 V.** The [Aura ring design](https://heypcb.ai/ring/designs/aura/ring) uses a TPS62840 regulator that supplies 1.8 V. Take a part that draws 5 mA at either voltage. At 3.3 V it uses 16.5 mW. At 1.8 V it uses 9 mW, which is 45% less.

The type of regulator matters. The TPS62840 is a switching regulator, so most of this saving reaches the battery. A linear regulator would turn the extra voltage into heat, and the battery would supply about the same current as before. See [power and batteries](/learn/power-and-batteries).

A low supply voltage also has a cost. An LED with a forward voltage above 1.8 V cannot run directly from a 1.8 V supply. When you read a ring schematic, look for the supply that feeds its LEDs.

</div>

## Work with an agent on a circuit

A coding agent can do these calculations quickly. It cannot see your wiring, and it can state a wrong value with confidence. Ask for predictions that you can test. Before you connect power, give the agent the circuit and ask:

> List every node in this circuit. For each node, give the expected voltage compared with ground. For each part, give the current and the power. List each value that you assumed, and say where I can find the real value.

Then measure each node and give the results to the agent. If a node is wrong, stop and find the reason before you continue. It is a test that you write before the code, but a failed test here can damage a part.

<div class="note try">

**Build the loop and test your prediction.** You need a breadboard, a red LED, a 270 ohm resistor, a multimeter and a microcontroller board with a 3.3 V output pin, often marked 3V3. If a tool is new to you, read [your bench](/learn/bench-and-safety) first.

1. Write down your predictions: 1.3 V across the resistor, 2.0 V across the LED, 4.8 mA in the loop.
2. Measure the resistor by itself with the meter in resistance mode. Expect a value close to 270 ohm. Write down the real value.
3. Disconnect the USB cable. Connect the 3V3 pin to the resistor, the resistor to the long leg of the LED, and the short leg to GND.
4. Check that no wire connects 3V3 directly to GND. Then connect the USB cable. The LED lights. If it does not, disconnect the power and check the direction of the LED.
5. Set the meter to DC voltage. Measure from 3V3 to GND, across the resistor, and across the LED. Expect about 3.3 V, 1.3 V and 2.0 V. The last two must add up to the first, within a few hundredths of a volt.
6. Divide the resistor voltage by the resistance from step 2. This is the current in the loop.

**Pass:** the current is within 10% of 4.8 mA, so between 4.3 mA and 5.3 mA. If it is not, look at the LED voltage. A real value of 1.8 V gives about 5.6 mA. In that case, repeat the prediction with your measured LED voltage. Your method was correct, and the assumed value was not.

You measured a current without breaking the circuit, because you used the resistor as a sensor. Do not switch the meter to current mode for this task. In that mode the meter is almost a short circuit.

</div>

## Where to go deeper

- [SparkFun: Voltage, Current, Resistance, and Ohm's Law](https://learn.sparkfun.com/tutorials/voltage-current-resistance-and-ohms-law) explains the same quantities at a slower pace.
- [SparkFun: How to Use a Multimeter](https://learn.sparkfun.com/tutorials/how-to-use-a-multimeter) shows where to put the probes for each type of measurement.
- [Ultimate Electronics, section 2.5: Ground](https://ultimateelectronicsbook.com/ground/) separates the different meanings of the word. The book is free.
- [Falstad circuit simulator](https://www.falstad.com/circuit/) animates current in a circuit. Build the LED loop there, then add a small resistor to the ground wire.
