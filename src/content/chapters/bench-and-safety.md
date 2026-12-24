When software fails, you can usually read its state. You open a log or attach a debugger. A circuit gives you none of this by default. An unpowered chip, a loose wire and a wrong setting can all look the same: nothing happens.

Bench tools make that hidden state visible. This chapter teaches the first tools and the hazards that can hurt you. The [kit page](/kit) has the shopping list and prices. Do not buy a hot air station, a resin printer or large part assortments yet.

## Why the order of purchase matters

Most early faults are wrong wiring, bad solder joints and wrong software settings. A **multimeter**, which measures voltage, resistance and current, finds most of the first two. A **logic analyser**, which records digital signals over time, finds many of the third. This order is a judgment, not a published rule:

1. Safety glasses, a soldering iron with a stand, solder, cutters, and a way to move fumes away from your face.
2. A multimeter, a breadboard, wires, a few parts and a microcontroller board.
3. A logic analyser, when you first connect a sensor.
4. A bench power supply with a current limit, before you power a board that you designed.
5. An oscilloscope, when you have a question that the other tools cannot answer.

The tools have close relatives in software:

| Tool | Similar to | What it cannot show |
|---|---|---|
| Multimeter | A print statement: one value, now | Fast changes |
| Logic analyser | A packet capture | The exact voltage and its shape |
| Oscilloscope | A profiler trace | The cause of what you see |

The comparison has a limit. A print statement seldom changes the value that it prints, but a measuring tool becomes part of the circuit.

## The multimeter

A multimeter has two probes and a dial. Select the mode on the dial before you touch anything.

### Voltage: measure between two points

Voltage is always a difference between two points. Put the black probe on **ground**, the point that the circuit uses as 0 V. Put the red probe on the point that you want to know. The meter sits beside the load, which is called a **parallel** connection.

In this mode the meter has a very high resistance, typically about 10 megohms (10 million ohms). Almost no current flows through it, so it disturbs most circuits very little.

<figure>
<svg viewBox="0 0 720 290" role="img" aria-label="Left: a voltmeter connected in parallel with a load. Right: an ammeter connected in series, between the supply and the load.">
<text x="180" y="32" font-size="16" text-anchor="middle" fill="currentColor">Voltage: meter across the load</text>
<text x="540" y="32" font-size="16" text-anchor="middle" fill="currentColor">Current: meter in the path</text>
<path d="M360 20 V280" stroke="currentColor" stroke-width="1" stroke-dasharray="4 5"/>
<path d="M60 80 H195 M60 220 H195 M60 80 V220 M195 80 V220" fill="none" stroke="currentColor" stroke-width="2"/>
<path d="M195 80 H300 V220 H195" fill="none" stroke="var(--mat)" stroke-width="3"/>
<rect x="25" y="125" width="70" height="50" fill="var(--paper)" stroke="currentColor" stroke-width="2"/>
<text x="60" y="156" font-size="16" text-anchor="middle" fill="currentColor">5 V</text>
<rect x="155" y="125" width="80" height="50" fill="var(--pink)" stroke="currentColor" stroke-width="2"/>
<text x="195" y="156" font-size="16" text-anchor="middle" fill="currentColor">Load</text>
<circle cx="300" cy="150" r="26" fill="var(--paper)" stroke="var(--mat)" stroke-width="3"/>
<text x="300" y="157" font-size="20" text-anchor="middle" fill="currentColor">V</text>
<text x="180" y="264" font-size="15" text-anchor="middle" fill="currentColor">About 10 Mohm: almost no current</text>
<path d="M440 80 H640 V220 H440 Z" fill="none" stroke="currentColor" stroke-width="2"/>
<path d="M490 80 H590" stroke="var(--mat)" stroke-width="3"/>
<rect x="405" y="125" width="70" height="50" fill="var(--paper)" stroke="currentColor" stroke-width="2"/>
<text x="440" y="156" font-size="16" text-anchor="middle" fill="currentColor">5 V</text>
<rect x="600" y="125" width="80" height="50" fill="var(--pink)" stroke="currentColor" stroke-width="2"/>
<text x="640" y="156" font-size="16" text-anchor="middle" fill="currentColor">Load</text>
<circle cx="540" cy="80" r="26" fill="var(--paper)" stroke="var(--mat)" stroke-width="3"/>
<text x="540" y="87" font-size="20" text-anchor="middle" fill="currentColor">A</text>
<text x="540" y="264" font-size="15" text-anchor="middle" fill="currentColor">Near 0 ohm: all the current goes through</text>
</svg>
<figcaption>To measure voltage, touch two points of a complete circuit. To measure current, open the circuit and put the meter in the gap.</figcaption>
</figure>

"Very little" is not "nothing". Suppose that two 1 megohm resistors divide a 4.2 V battery voltage in half. The true middle voltage is 2.10 V. Connect a 10 megohm meter across the lower resistor, and the two in parallel become about 0.91 megohm. The meter now reads about 2.00 V. The reading is correct, but the meter changed the voltage.

### Current: put the meter in the path

To measure current, turn off the power, open the path and connect the meter across the gap. Then turn on the power. This is a **series** connection. Before you start, check that the current is below the limit printed at the socket that you use. If you do not know the current, start with the socket and range for the highest current. The meter must have a very low resistance in this mode, or it would limit the current that you want to measure.

This explains the classic beginner fault. You measure current and leave the red lead in the current socket. Later you touch the probes to 5 V and ground, as you would for voltage. The meter is now nearly a piece of wire across the supply. A large current flows until the meter's fuse blows or another part fails.

Put the red lead back in the voltage socket after every current measurement. A blown fuse causes a confusing symptom: voltage readings still work, but current always reads zero. Replace the fuse only with the type and rating that the meter specifies.

### Resistance and continuity: power off

In resistance mode, the meter sends a small current through the part and calculates the resistance. **Continuity** mode does the same and beeps when the resistance is low. Use it to ask "are these two points connected?"

Remove power first. Any other voltage makes the result wrong and can damage the meter. Other parts also give the test current extra paths, so a resistor on a board can read too low.

A beep does not prove a perfect connection. Many meters beep at a few tens of ohms.

### CAT ratings

A CAT rating tells you the electrical environment in which a meter can survive voltage spikes: [CAT II covers appliances that plug into a socket, and CAT III and IV cover building wiring and the supply entry](https://www.fluke.com/en/learn/blog/safety/safe-test-tools-real-world-use). Do not trust the printed rating on a very cheap meter; use that meter on low-voltage circuits only.

## The breadboard

A **breadboard** connects parts without solder. You push wires into holes, and metal clips under the plastic join certain holes. You must know the pattern.

<figure>
<svg viewBox="0 0 720 310" role="img" aria-label="Breadboard holes. Each long rail is one strip. Each group of five holes is one strip. The centre channel separates the upper and lower groups.">
<rect x="28" y="28" width="398" height="20" rx="10" fill="var(--paper)" stroke="var(--mat)" stroke-width="2"/>
<text x="8" y="44" font-size="18" fill="currentColor">+</text>
<rect x="28" y="54" width="398" height="20" rx="10" fill="var(--paper)" stroke="var(--mat)" stroke-width="2"/>
<text x="8" y="70" font-size="18" fill="currentColor">-</text>
<rect x="31" y="87" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="31" y="197" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="65" y="87" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="65" y="197" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="99" y="87" width="18" height="90" rx="9" fill="var(--pink)" stroke="currentColor" stroke-width="1"/>
<rect x="99" y="197" width="18" height="90" rx="9" fill="var(--yellow)" stroke="currentColor" stroke-width="1"/>
<rect x="133" y="87" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="133" y="197" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="167" y="87" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="167" y="197" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="201" y="87" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="201" y="197" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="235" y="87" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="235" y="197" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="269" y="87" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="269" y="197" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="303" y="87" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="303" y="197" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="337" y="87" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="337" y="197" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="371" y="87" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="371" y="197" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="405" y="87" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<rect x="405" y="197" width="18" height="90" rx="9" fill="none" stroke="currentColor" stroke-width="1"/>
<circle cx="40" cy="38" r="3.5" fill="currentColor"/>
<circle cx="74" cy="38" r="3.5" fill="currentColor"/>
<circle cx="108" cy="38" r="3.5" fill="currentColor"/>
<circle cx="142" cy="38" r="3.5" fill="currentColor"/>
<circle cx="176" cy="38" r="3.5" fill="currentColor"/>
<circle cx="210" cy="38" r="3.5" fill="currentColor"/>
<circle cx="244" cy="38" r="3.5" fill="currentColor"/>
<circle cx="278" cy="38" r="3.5" fill="currentColor"/>
<circle cx="312" cy="38" r="3.5" fill="currentColor"/>
<circle cx="346" cy="38" r="3.5" fill="currentColor"/>
<circle cx="380" cy="38" r="3.5" fill="currentColor"/>
<circle cx="414" cy="38" r="3.5" fill="currentColor"/>
<circle cx="40" cy="64" r="3.5" fill="currentColor"/>
<circle cx="74" cy="64" r="3.5" fill="currentColor"/>
<circle cx="108" cy="64" r="3.5" fill="currentColor"/>
<circle cx="142" cy="64" r="3.5" fill="currentColor"/>
<circle cx="176" cy="64" r="3.5" fill="currentColor"/>
<circle cx="210" cy="64" r="3.5" fill="currentColor"/>
<circle cx="244" cy="64" r="3.5" fill="currentColor"/>
<circle cx="278" cy="64" r="3.5" fill="currentColor"/>
<circle cx="312" cy="64" r="3.5" fill="currentColor"/>
<circle cx="346" cy="64" r="3.5" fill="currentColor"/>
<circle cx="380" cy="64" r="3.5" fill="currentColor"/>
<circle cx="414" cy="64" r="3.5" fill="currentColor"/>
<circle cx="40" cy="96" r="3.5" fill="currentColor"/>
<circle cx="74" cy="96" r="3.5" fill="currentColor"/>
<circle cx="108" cy="96" r="3.5" fill="currentColor"/>
<circle cx="142" cy="96" r="3.5" fill="currentColor"/>
<circle cx="176" cy="96" r="3.5" fill="currentColor"/>
<circle cx="210" cy="96" r="3.5" fill="currentColor"/>
<circle cx="244" cy="96" r="3.5" fill="currentColor"/>
<circle cx="278" cy="96" r="3.5" fill="currentColor"/>
<circle cx="312" cy="96" r="3.5" fill="currentColor"/>
<circle cx="346" cy="96" r="3.5" fill="currentColor"/>
<circle cx="380" cy="96" r="3.5" fill="currentColor"/>
<circle cx="414" cy="96" r="3.5" fill="currentColor"/>
<circle cx="40" cy="114" r="3.5" fill="currentColor"/>
<circle cx="74" cy="114" r="3.5" fill="currentColor"/>
<circle cx="108" cy="114" r="3.5" fill="currentColor"/>
<circle cx="142" cy="114" r="3.5" fill="currentColor"/>
<circle cx="176" cy="114" r="3.5" fill="currentColor"/>
<circle cx="210" cy="114" r="3.5" fill="currentColor"/>
<circle cx="244" cy="114" r="3.5" fill="currentColor"/>
<circle cx="278" cy="114" r="3.5" fill="currentColor"/>
<circle cx="312" cy="114" r="3.5" fill="currentColor"/>
<circle cx="346" cy="114" r="3.5" fill="currentColor"/>
<circle cx="380" cy="114" r="3.5" fill="currentColor"/>
<circle cx="414" cy="114" r="3.5" fill="currentColor"/>
<circle cx="40" cy="132" r="3.5" fill="currentColor"/>
<circle cx="74" cy="132" r="3.5" fill="currentColor"/>
<circle cx="108" cy="132" r="3.5" fill="currentColor"/>
<circle cx="142" cy="132" r="3.5" fill="currentColor"/>
<circle cx="176" cy="132" r="3.5" fill="currentColor"/>
<circle cx="210" cy="132" r="3.5" fill="currentColor"/>
<circle cx="244" cy="132" r="3.5" fill="currentColor"/>
<circle cx="278" cy="132" r="3.5" fill="currentColor"/>
<circle cx="312" cy="132" r="3.5" fill="currentColor"/>
<circle cx="346" cy="132" r="3.5" fill="currentColor"/>
<circle cx="380" cy="132" r="3.5" fill="currentColor"/>
<circle cx="414" cy="132" r="3.5" fill="currentColor"/>
<circle cx="40" cy="150" r="3.5" fill="currentColor"/>
<circle cx="74" cy="150" r="3.5" fill="currentColor"/>
<circle cx="108" cy="150" r="3.5" fill="currentColor"/>
<circle cx="142" cy="150" r="3.5" fill="currentColor"/>
<circle cx="176" cy="150" r="3.5" fill="currentColor"/>
<circle cx="210" cy="150" r="3.5" fill="currentColor"/>
<circle cx="244" cy="150" r="3.5" fill="currentColor"/>
<circle cx="278" cy="150" r="3.5" fill="currentColor"/>
<circle cx="312" cy="150" r="3.5" fill="currentColor"/>
<circle cx="346" cy="150" r="3.5" fill="currentColor"/>
<circle cx="380" cy="150" r="3.5" fill="currentColor"/>
<circle cx="414" cy="150" r="3.5" fill="currentColor"/>
<circle cx="40" cy="168" r="3.5" fill="currentColor"/>
<circle cx="74" cy="168" r="3.5" fill="currentColor"/>
<circle cx="108" cy="168" r="3.5" fill="currentColor"/>
<circle cx="142" cy="168" r="3.5" fill="currentColor"/>
<circle cx="176" cy="168" r="3.5" fill="currentColor"/>
<circle cx="210" cy="168" r="3.5" fill="currentColor"/>
<circle cx="244" cy="168" r="3.5" fill="currentColor"/>
<circle cx="278" cy="168" r="3.5" fill="currentColor"/>
<circle cx="312" cy="168" r="3.5" fill="currentColor"/>
<circle cx="346" cy="168" r="3.5" fill="currentColor"/>
<circle cx="380" cy="168" r="3.5" fill="currentColor"/>
<circle cx="414" cy="168" r="3.5" fill="currentColor"/>
<circle cx="40" cy="206" r="3.5" fill="currentColor"/>
<circle cx="74" cy="206" r="3.5" fill="currentColor"/>
<circle cx="108" cy="206" r="3.5" fill="#1a1b3a"/>
<circle cx="142" cy="206" r="3.5" fill="currentColor"/>
<circle cx="176" cy="206" r="3.5" fill="currentColor"/>
<circle cx="210" cy="206" r="3.5" fill="currentColor"/>
<circle cx="244" cy="206" r="3.5" fill="currentColor"/>
<circle cx="278" cy="206" r="3.5" fill="currentColor"/>
<circle cx="312" cy="206" r="3.5" fill="currentColor"/>
<circle cx="346" cy="206" r="3.5" fill="currentColor"/>
<circle cx="380" cy="206" r="3.5" fill="currentColor"/>
<circle cx="414" cy="206" r="3.5" fill="currentColor"/>
<circle cx="40" cy="224" r="3.5" fill="currentColor"/>
<circle cx="74" cy="224" r="3.5" fill="currentColor"/>
<circle cx="108" cy="224" r="3.5" fill="#1a1b3a"/>
<circle cx="142" cy="224" r="3.5" fill="currentColor"/>
<circle cx="176" cy="224" r="3.5" fill="currentColor"/>
<circle cx="210" cy="224" r="3.5" fill="currentColor"/>
<circle cx="244" cy="224" r="3.5" fill="currentColor"/>
<circle cx="278" cy="224" r="3.5" fill="currentColor"/>
<circle cx="312" cy="224" r="3.5" fill="currentColor"/>
<circle cx="346" cy="224" r="3.5" fill="currentColor"/>
<circle cx="380" cy="224" r="3.5" fill="currentColor"/>
<circle cx="414" cy="224" r="3.5" fill="currentColor"/>
<circle cx="40" cy="242" r="3.5" fill="currentColor"/>
<circle cx="74" cy="242" r="3.5" fill="currentColor"/>
<circle cx="108" cy="242" r="3.5" fill="#1a1b3a"/>
<circle cx="142" cy="242" r="3.5" fill="currentColor"/>
<circle cx="176" cy="242" r="3.5" fill="currentColor"/>
<circle cx="210" cy="242" r="3.5" fill="currentColor"/>
<circle cx="244" cy="242" r="3.5" fill="currentColor"/>
<circle cx="278" cy="242" r="3.5" fill="currentColor"/>
<circle cx="312" cy="242" r="3.5" fill="currentColor"/>
<circle cx="346" cy="242" r="3.5" fill="currentColor"/>
<circle cx="380" cy="242" r="3.5" fill="currentColor"/>
<circle cx="414" cy="242" r="3.5" fill="currentColor"/>
<circle cx="40" cy="260" r="3.5" fill="currentColor"/>
<circle cx="74" cy="260" r="3.5" fill="currentColor"/>
<circle cx="108" cy="260" r="3.5" fill="#1a1b3a"/>
<circle cx="142" cy="260" r="3.5" fill="currentColor"/>
<circle cx="176" cy="260" r="3.5" fill="currentColor"/>
<circle cx="210" cy="260" r="3.5" fill="currentColor"/>
<circle cx="244" cy="260" r="3.5" fill="currentColor"/>
<circle cx="278" cy="260" r="3.5" fill="currentColor"/>
<circle cx="312" cy="260" r="3.5" fill="currentColor"/>
<circle cx="346" cy="260" r="3.5" fill="currentColor"/>
<circle cx="380" cy="260" r="3.5" fill="currentColor"/>
<circle cx="414" cy="260" r="3.5" fill="currentColor"/>
<circle cx="40" cy="278" r="3.5" fill="currentColor"/>
<circle cx="74" cy="278" r="3.5" fill="currentColor"/>
<circle cx="108" cy="278" r="3.5" fill="#1a1b3a"/>
<circle cx="142" cy="278" r="3.5" fill="currentColor"/>
<circle cx="176" cy="278" r="3.5" fill="currentColor"/>
<circle cx="210" cy="278" r="3.5" fill="currentColor"/>
<circle cx="244" cy="278" r="3.5" fill="currentColor"/>
<circle cx="278" cy="278" r="3.5" fill="currentColor"/>
<circle cx="312" cy="278" r="3.5" fill="currentColor"/>
<circle cx="346" cy="278" r="3.5" fill="currentColor"/>
<circle cx="380" cy="278" r="3.5" fill="currentColor"/>
<circle cx="414" cy="278" r="3.5" fill="currentColor"/>
<text x="446" y="44" font-size="16" fill="currentColor">Rail +: one long strip</text>
<text x="446" y="70" font-size="16" fill="currentColor">Rail -: a second strip</text>
<text x="446" y="138" font-size="16" fill="currentColor">Pink: 5 holes, connected</text>
<text x="446" y="192" font-size="16" fill="currentColor">Channel: no connection</text>
<text x="446" y="248" font-size="16" fill="currentColor">Yellow: 5 other holes,</text>
<text x="446" y="268" font-size="16" fill="currentColor">not connected to pink</text>
</svg>
<figcaption>Holes inside one outline are connected under the plastic. The lower pair of rails is not drawn.</figcaption>
</figure>

Each group of five holes is one electrical point. The channel in the middle separates the two halves, so a chip can sit across it with a separate group for each pin. The long **rails** at the edges distribute power and ground.

Two errors are common:

- **Both legs of a part in one group.** The clip connects the legs directly, so current goes around the part.
- **A rail with a gap.** On many full-size boards, the rails are split at the middle. One half has power and the other half has none. Test this with continuity mode before you trust the board.

Contacts also become loose. If a circuit changes when you touch it, suspect a contact before your code.

## Soldering

**Soldering** joins metal parts with a metal that melts at a lower temperature. The solder must bond to both surfaces. Liquid solder that spreads and bonds is said to **wet** the surface.

A cold surface or an oxide layer prevents wetting. The iron supplies the heat. **Flux**, a chemical inside most electronics solder, removes the oxide. Heat uses up the flux, so repeated heating makes joints worse.

### Tools that make it easier

Use an iron with temperature control. An iron that is too hot burns the flux and can lift the copper from the board. The Pinecil V2 is one small, low-cost choice. [It needs a USB-C PD or QC 3.0 supply of 12 to 20 V, or a 12 to 24 V barrel supply](https://pine64.com/?p=158078). USB-C PD (Power Delivery) is the method that a device uses to request a higher voltage from a charger.

Choose a chisel-shaped tip. It touches more metal than a sharp point, so it moves heat faster.

Buy lead-free solder. [Common lead-free SAC305 becomes fully liquid at about 217 °C](https://jlcpcb.com/blog/solder-melting-point-guide). The joint takes heat away, so the tip must be much hotter. About 350 °C is a reasonable first setting.

### One through-hole joint

A **through-hole** part has metal legs that go through holes in the board. A copper ring, the **pad**, surrounds each hole.

1. Clean the tip and put a little fresh solder on it.
2. Touch the pad and the pin together with the tip. Wait about one second.
3. Feed solder into the joint, not onto the tip. If the metal is hot enough, the solder melts and spreads by itself.
4. Remove the solder, then remove the iron. Keep the part still until the solder is solid.

Step 3 matters most. Solder that you melt on the tip and carry to the joint can land on cold metal.

<figure>
<svg viewBox="0 0 720 280" role="img" aria-label="Three solder joints from the side. Good: solder slopes from pin to pad. Bad: solder is a ball on the pin and does not touch the pad. Bad: one blob joins two pins.">
<text x="120" y="34" font-size="15" text-anchor="middle" fill="currentColor">Good: pad and pin are wet</text>
<text x="360" y="34" font-size="15" text-anchor="middle" fill="currentColor">Bad: pad is not wet</text>
<text x="600" y="34" font-size="15" text-anchor="middle" fill="currentColor">Bad: two pins bridged</text>
<rect x="30" y="171" width="180" height="32" fill="none" stroke="currentColor" stroke-width="2"/>
<rect x="270" y="171" width="180" height="32" fill="none" stroke="currentColor" stroke-width="2"/>
<rect x="510" y="171" width="180" height="32" fill="none" stroke="currentColor" stroke-width="2"/>
<rect x="75" y="164" width="90" height="7" fill="var(--yellow)" stroke="currentColor" stroke-width="1"/>
<rect x="114" y="72" width="12" height="150" fill="var(--paper)" stroke="currentColor" stroke-width="2"/>
<path d="M80 164 Q111 152 113 100 L127 100 Q129 152 160 164 Z" fill="var(--pink)" stroke="currentColor" stroke-width="2"/>
<rect x="315" y="164" width="90" height="7" fill="var(--yellow)" stroke="currentColor" stroke-width="1"/>
<rect x="354" y="72" width="12" height="150" fill="var(--paper)" stroke="currentColor" stroke-width="2"/>
<ellipse cx="360" cy="130" rx="32" ry="23" fill="var(--pink)" stroke="currentColor" stroke-width="2"/>
<rect x="540" y="164" width="50" height="7" fill="var(--yellow)" stroke="currentColor" stroke-width="1"/>
<rect x="610" y="164" width="50" height="7" fill="var(--yellow)" stroke="currentColor" stroke-width="1"/>
<rect x="559" y="72" width="12" height="150" fill="var(--paper)" stroke="currentColor" stroke-width="2"/>
<rect x="629" y="72" width="12" height="150" fill="var(--paper)" stroke="currentColor" stroke-width="2"/>
<path d="M545 164 Q552 118 600 118 Q648 118 655 164 Z" fill="var(--pink)" stroke="currentColor" stroke-width="2"/>
<text x="120" y="256" font-size="15" text-anchor="middle" fill="currentColor">Smooth, sloped sides</text>
<text x="360" y="256" font-size="15" text-anchor="middle" fill="currentColor">Ball sits on the pin only</text>
<text x="600" y="256" font-size="15" text-anchor="middle" fill="currentColor">Unwanted connection</text>
</svg>
<figcaption>Side view of three joints. Pink is solder and yellow is the copper pad.</figcaption>
</figure>

Inspect every joint with a phone camera or a loupe. Look for smooth, sloped sides that cover both pad and pin. Lead-free joints can look dull, so judge the shape and not the shine. Then check with continuity mode that neighbouring pins are not connected.

To remove solder, use **desoldering braid**, a flat copper wire mesh. Add flux, put the braid on the joint, and press the hot tip on the braid. The braid absorbs the liquid solder. Lift the braid and the iron together. Do not pull braid after the solder is solid, because you can tear off the pad.

<div class="note try">

**Practise the order of steps first.** Solder Bench is the 3D soldering game on this site. In [Six practice joints](/bench?level=practice) you heat a pad and a lead (the metal leg of a part) together, feed the solder into the joint, and see both temperatures while you work. In [Repair a blinker](/bench?level=repair) you find faults with a meter and remove solder with flux and braid.

</div>

## The logic analyser

A logic analyser samples several wires at once and records each sample as high or low. Software then decodes the pattern into bytes. It shows what your chip really sent.

Low-cost 8-channel, 24 MHz analysers work with the open-source [PulseView software](https://learn.sparkfun.com/tutorials/using-the-usb-logic-analyzer-with-sigrok-pulseview/introduction). At 24 million samples per second, a 6 MHz clock gets only four samples per cycle.

The high-or-low decision removes information. The analyser cannot show that a "high" is only 2.1 V, that a signal rises slowly, or that the supply is noisy.

Each probe also adds a little capacitance, which is the ability to store charge. The signal must charge it before the voltage can rise. On a fast wire, a probe can cause a fault or hide one. Connect the analyser's ground to your circuit's ground, stay inside its input voltage rating, and never connect it to mains.

## The bench supply: set the current limit

A bench supply has an adjustable voltage and an adjustable **current limit**. Buy one for the limit.

Consider a new board with a solder fault that puts 2 ohms between 5 V and ground. From a strong 5 V supply, the current is 5 / 2 = 2.5 A. The heat in that small fault is 5 x 2.5 = 12.5 W, which is enough to burn parts.

Now set the limit to 100 mA. When the current reaches the limit, the supply lowers its voltage. The fault gets 0.1 x 2 = 0.2 V, and the heat is 0.2 x 0.1 = 0.02 W. The low voltage on the display tells you that there is a fault, and the board usually survives. The limit is not instant: capacitors at the supply's output can give a short pulse above it. Set the voltage and the limit before you connect the board.

Start new low-power boards at about 100 mA. A board that transmits by radio can need more, so raise the limit after the first checks pass. The limit does not stop you from setting 12 V for a 3.3 V part. [First power-on](/learn/ordering-and-bring-up) has the full procedure.

Until you own a bench supply, use USB power. Do not assume that a USB port will protect your circuit.

<div class="note">

**Common mistake: "a bigger supply pushes more current into my board".** It does not. A 5 V, 3 A supply holds 5 V and can deliver up to 3 A. A working board that needs 80 mA takes 80 mA from it. Match the voltage, and choose a current rating at or above the need. The 3 A matters only in a fault, because more current is then available.

</div>

## The oscilloscope: postpone it

An **oscilloscope** draws voltage against time. It shows noise, slow edges and short voltage drops.

Learn one hazard first. On a typical mains-powered oscilloscope, the ground clip on the probe connects to protective earth, the safety wire in the wall socket. If you attach the clip to a point that is not at earth potential, you can create a short circuit through the scope. Attach the clip only to circuit ground. A board on USB can also be connected to earth, through a desktop computer.

## Safety rules that matter

This section is a summary, not training.

<div class="note danger">

**Do not work on mains in your first year.** Mains is the voltage in your wall sockets. It can kill you. Do not open mains devices. [Capacitors can stay charged after you pull the plug](https://www.hse.gov.uk/PUBNS/eis36.pdf), so an unplugged device is not always safe. Build circuits at 12 V or less, from a bought and certified adapter or a bench supply.

</div>

### Fumes

The visible smoke comes mostly from flux, not from metal. The UK Health and Safety Executive (HSE) names [rosin-based flux fume as a top cause of occupational asthma](https://www.hse.gov.uk/asthma/solderers.htm). Lead-free solder does not remove this hazard. "No-clean" flux does not either: you can leave its residue on the board, but it still makes fume.

Keep your head out of the plume. Use an extractor. HSE says that small bench boxes are of limited use without a HEPA filter. As a minimum, open a window and place a fan that pulls air away from your face. Consider rosin-free flux, and do not overheat the iron. If you have asthma, talk to a doctor first.

### Lead, eyes and burns

- **Lead:** Lead-free solder avoids most of this hazard, but old boards can contain lead. The US CDC lists soldering among [hobbies that can involve lead exposure](https://cdc.gov/lead-prevention/prevention/jobs-hobbies-activities.html). Do not eat or drink at the bench. Wash your hands. [Keep the work away from living areas and children](https://www.vdh.virginia.gov/leadsafe/information-for-adults/).
- **Eyes:** [Wear safety glasses](https://www.cmu.edu/ehs/Laboratory-Safety/chemical-safety/documents/ehs-guideline---soldering-safety.pdf) when you solder and when you cut leads. Hot solder can spit, and cut leads fly. Hold the lead while you cut it.
- **Burns:** Return the iron to its stand every time. Do not catch a falling iron. Cool a burn under running water.

### Lithium cells

A lithium cell stores a lot of energy and can deliver it fast. Damage or wrong charging can start a fire. Do several USB-powered projects first.

<div class="note danger">

**Lithium cell rules.** These come mainly from [Adafruit's battery guide](https://learn.adafruit.com/li-ion-and-lipoly-batteries).

- Use a charger made for that cell type and voltage.
- Never charge faster than **1C**. This is the current in mA that equals the capacity in mAh. For a 500 mAh cell, 1C is 500 mA. Adafruit suggests 0.5C or less, so 250 mA for that cell. If the cell's datasheet gives a lower limit, use that limit.
- Use cells with a protection circuit. Raw cells have none.
- Do not short, pierce, crush, open or solder to a cell.
- Stop using a cell that swells, smells, heats or changes colour. Do not charge it. Take it to battery recycling.
- Do not leave a charging cell unattended. The NFPA, a US fire safety body, [collects lithium battery advice](https://www.nfpa.org/education-and-research/home-fire-safety/lithium-ion-batteries).
- Check the connector polarity with a meter before the first connection. The same plug shape does not guarantee the same wiring.

</div>

<div class="note ring">

**A small cell needs a small charge current.** One ring in the [case study](/learn/ring-case-study) has space for an 18 mAh cell. At 1C, that is 18 mA. A charger board set to 500 mA would charge it at about 28 times that limit. Check the setting for each cell, and use the datasheet limit if it is lower.

</div>

### Static electricity

**Electrostatic discharge (ESD)** is a sudden spark of static electricity. A spark that you cannot feel can damage a chip.

[Keep parts in their anti-static bags, touch grounded metal before you handle a board, and avoid polyester clothes](https://www.ifixit.com/Wiki/ESD). If you work often, use a mat and a wrist strap. A proper strap has [about 1 megohm in its lead](https://www.electronics-notes.com/articles/constructional_techniques/electrostatic-discharge/esd-antistatic-wrist-straps.php) to limit the current through you. Do not wear one near high voltage.

## Your agent cannot see the bench

A coding agent can write firmware and decode a capture. It knows only what you report, so report measurements and not conclusions.

"The sensor is powered" is a conclusion. This is a measurement: "Sensor VCC pin to sensor GND pin: 3.29 V, at the chip pins, while the firmware runs." Write your prediction before you measure.

<div class="note try">

**Measure, solder, repair.** You need a multimeter, a breadboard, five resistors, a USB-powered board, an iron, braid, perfboard and header pins. **Perfboard** is a board with a grid of holes and separate copper pads.

1. Keep the power off. Draw a breadboard and mark the holes that you think are connected. Include the full length of each rail. *Expected: a drawing that you can prove wrong.*
2. Set the meter to continuity. Push a wire into each hole that you test, and touch the probes to the wires. *Expected: your drawing predicts every beep. If it does not, correct the drawing.*
3. Measure five loose resistors. Do not hold both probe tips with your fingers, because your body adds a parallel path. *Expected: a 1 kilohm, 5% part reads between 950 and 1050 ohms.*
4. Set the meter to DC voltage, with the red lead in the voltage socket. Power the board from USB. Touch black to GND and red to the 5 V pin, marked 5V on a XIAO ESP32-S3 and VBUS on a Pico 2 W. Do not let a probe touch two pins. *Expected: about 5 V, usually between 4.75 and 5.25 V. A long cable can make it a little lower, and a USB-C charger can give up to 5.5 V.*
5. Unplug the board. Put on your glasses and start the extraction. Solder a header strip to your board, then make 30 joints on perfboard. Use single header pins for at least five of them. *Expected: each joint covers pad and pin with smooth, sloped sides.*
6. Test each pair of neighbouring pins on the perfboard with continuity mode. *Expected: no beep between pins that you did not join on purpose.*
7. Remove the solder from five single-pin joints with braid. *Expected: the holes are open and the pads are still attached.*
8. Return the iron to its stand, switch it off and wash your hands.

</div>

Next, [voltage, current and power](/learn/voltage-current-power) explains the quantities that you measured.

## Where to go deeper

- [SparkFun: How to use a multimeter](https://learn.sparkfun.com/tutorials/how-to-use-a-multimeter): a step-by-step guide to follow with the meter in your hand.
- [HSE: soldering and asthma](https://www.hse.gov.uk/asthma/solderers.htm): the health risk of flux fume and the controls, from a regulator.
- [Adafruit: Li-Ion and LiPoly batteries](https://learn.adafruit.com/li-ion-and-lipoly-batteries): read all of it before you buy your first cell.
- [SparkFun: USB logic analyser with PulseView](https://learn.sparkfun.com/tutorials/using-the-usb-logic-analyzer-with-sigrok-pulseview/introduction): setup and first capture with a low-cost analyser.
