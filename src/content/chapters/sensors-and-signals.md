A smart ring can show "66 beats per minute" and be wrong. The number looks the same when the ring is loose, when you type, and when light leaks inside the case. To know if you can trust it, you must know how it was made.

This is also the part of a wearable where a software developer can contribute early. A sensor chip produces a stream of numbers. Your code turns the stream into a result. This is a streaming data problem, and your knowledge of windows, filters and test sets applies. The limit is that optics and mechanics decide the quality of the stream. Code cannot recover information that the sensor did not capture.

The explanations of concepts in this chapter are general engineering background, so they have no citations. Numbers marked as invented are only for practice. Facts about real devices have links. Nothing here describes a medical device. Do not use this chapter, or a ring that you build, to make a health decision.

## From light to a heart rate

Most rings measure the pulse with light. The method is called **photoplethysmography (PPG)**.

1. An LED sends light into the finger.
2. Skin, bone and blood absorb some of the light and scatter the rest.
3. Each heartbeat pushes more blood into the small vessels. More blood absorbs more light, so slightly less light comes back.
4. A **photodiode** collects the returned light. It is a part that produces a small current in proportion to the light that hits it.

The returned light therefore dips a little with each beat. If you find the time between dips, you have the heart rate.

<figure>
<svg viewBox="0 0 720 270" role="img" aria-label="Signal chain. The front end drives an LED. Light passes through skin to a photodiode. The front end turns the current into numbers. A bus carries them to the microcontroller, then a filter and an estimator give the heart rate." font-size="14" text-anchor="middle" fill="currentColor">
<defs><marker id="sas-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<g stroke="currentColor" stroke-width="1.5">
<rect x="15" y="60" width="140" height="60" rx="4" fill="var(--yellow)"/>
<rect x="195" y="60" width="140" height="60" rx="4" fill="var(--pink)"/>
<rect x="375" y="60" width="140" height="60" rx="4" fill="var(--paper)"/>
<rect x="555" y="60" width="140" height="60" rx="4" fill="var(--paper)"/>
<rect x="555" y="185" width="140" height="60" rx="4" fill="var(--paper)"/>
<rect x="375" y="185" width="140" height="60" rx="4" fill="var(--paper)"/>
<rect x="195" y="185" width="140" height="60" rx="4" fill="var(--paper)"/>
</g>
<g stroke="currentColor" stroke-width="2" fill="none" marker-end="url(#sas-a)">
<path d="M625 60V34H85V58"/>
<path d="M625 120V183"/>
<path d="M555 215H517"/>
<path d="M375 215H337"/>
</g>
<g stroke="var(--mat)" stroke-width="3" fill="none">
<path d="M155 90H195"/>
<path d="M335 90H375"/>
<path d="M515 90H555"/>
</g>
<text x="355" y="24">The front end drives the LED</text>
<g fill="#1a1b3a"><text x="85" y="86" font-weight="700">LED</text><text x="85" y="107">sends light</text></g>
<text x="265" y="86" font-weight="700">Skin</text><text x="265" y="107">absorbs some</text>
<text x="445" y="86" font-weight="700">Photodiode</text><text x="445" y="107">light to current</text>
<text x="625" y="86" font-weight="700">Front end</text><text x="625" y="107">makes numbers</text>
<text x="612" y="157" text-anchor="end">bus: I2C or SPI</text>
<text x="625" y="211" font-weight="700">MCU</text><text x="625" y="232">reads samples</text>
<text x="445" y="211" font-weight="700">Filter</text><text x="445" y="232">removes noise</text>
<text x="265" y="211" font-weight="700">Estimator</text><text x="265" y="232">gives bpm</text>
<text x="95" y="211">Your code</text><text x="95" y="232">is in this row</text>
</svg>
<figcaption>The optical signal chain. The top row is optics and electronics. The bottom row is software.</figcaption>
</figure>

### What the front end does

The photodiode current is too small for an ordinary microcontroller input to measure well. An **analog front end (AFE)** is a chip that prepares a weak sensor signal and converts it to numbers. In a PPG sensor, it has three jobs:

- **It drives the LEDs.** It sends short pulses of controlled current.
- **It amplifies the photodiode current.** A transimpedance amplifier turns current into voltage. With a gain of 100 kΩ, a current of 1 µA becomes 0.1 V. An analog-to-digital converter (ADC) then turns the voltage into a number.
- **It subtracts room light.** It measures once with the LED off and once with the LED on. The difference is the light that came from the LED.

The microcontroller (MCU) reads the results over a bus, as [the buses chapter](/learn/buses-and-datasheets) explains.

Real rings use different chips for the same function. [Aura](https://heypcb.ai/ring/designs/aura/ring) has two LED packages, three photodiodes and an ADPD4101 front end. [Onion Ring](https://github.com/oniondas/Onion-Ring) uses an AS7058A. The [smart-ring project](https://github.com/josearruticuanda/smart-ring) uses an AFE4404. A [comparison table from HeyPCB](https://heypcb.ai/ring/designs/aura/ring), which is a secondary source, lists a MAX86178 for Oura Ring 4.

### The pulse is a small change on a large level

Most of the returned light never changes with the heartbeat. Suppose that the ADC reads a steady level of 100,000 counts and the pulse moves it by 1,000 counts. These numbers are invented, but the shape is typical. The pulse is 1,000 / 100,000 = 1% of the signal.

If the ring moves on the finger and the light level changes by 5%, that change is five times larger than the pulse. This is the central problem of the chapter.

### Oxygen saturation needs a calibration

Blood oxygen saturation (**SpO2**) is the percentage of haemoglobin that carries oxygen. Oxygen-rich and oxygen-poor blood absorb red and infrared light differently. Firmware compares the pulse size in red with the pulse size in infrared, each divided by its own steady level.

That comparison gives a ratio, not a percentage. You need a calibration against a reference instrument to convert it. The smart-ring author says that the project's SpO2 is [uncalibrated and only indicative](https://github.com/josearruticuanda/smart-ring). A plausible number such as 97% is not evidence of a correct number.

## Sampling and filtering

### Choose a sample rate

The **sample rate** is the number of measurements per second, in hertz (Hz). You must sample at more than twice the highest frequency in the signal. If you do not, a fast signal appears in your data as a false slow one. This error is called **aliasing**.

For example, sample an 11 Hz vibration at 10 Hz. The samples look exactly like a 1 Hz signal, which is 60 beats per minute (bpm). A software filter cannot remove this error, because the false signal and a real pulse now have the same frequency. You must prevent it before or during sampling.

A higher sample rate also gives finer timing, but it costs power. Onion Ring's algorithm runs on [25 samples per second](https://github.com/oniondas/Onion-Ring). The smart-ring project [samples at 100 Hz](https://github.com/josearruticuanda/smart-ring).

### Convert beats per minute to hertz

Divide bpm by 60. So 60 bpm is 1 Hz, 66 bpm is 1.1 Hz and 180 bpm is 3 Hz. A heart rate between 42 and 210 bpm is between 0.7 and 3.5 Hz.

A **band-pass filter** keeps a range of frequencies and reduces the frequencies outside it. A filter from 0.7 to 3.5 Hz reduces slow drift, such as a gradual change in finger pressure. It also reduces fast electrical noise.

**Signal-to-noise ratio (SNR)** compares the size of the signal that you want with the size of everything else. A band-pass filter improves SNR only when the noise is outside the band. Hand movement is often inside it.

<figure>
<svg viewBox="0 0 720 285" role="img" aria-label="Frequency chart. A filter keeps 0.7 to 3.5 hertz. Drift at 0.1 hertz is outside the band. The pulse at 1.1 hertz and larger motion noise at 1.8 hertz are both inside it." font-size="14" text-anchor="middle" fill="currentColor">
<rect x="168" y="48" width="435" height="172" fill="var(--pink)"/>
<text x="385" y="36" font-weight="700">The filter keeps 0.7 to 3.5 Hz</text>
<path d="M60 220H690" stroke="currentColor" stroke-width="2"/>
<g stroke="currentColor" stroke-width="10">
<path d="M76 220V80"/>
<path d="M339 220V78"/>
</g>
<g stroke="var(--mat)" stroke-width="10">
<path d="M231 220V145"/>
<path d="M401 220V190"/>
</g>
<text x="76" y="68">Drift 0.1 Hz</text>
<text x="231" y="133">Pulse 1.1 Hz</text>
<text x="339" y="68">Motion 1.8 Hz</text>
<text x="414" y="184" text-anchor="start">Pulse overtone 2.2 Hz</text>
<text x="60" y="242">0</text><text x="215" y="242">1</text><text x="370" y="242">2</text><text x="525" y="242">3</text><text x="680" y="242">4</text>
<text x="370" y="270">Frequency in hertz (1 Hz = 60 bpm)</text>
</svg>
<figcaption>An invented example. The filter removes the drift. It keeps the motion noise, because that noise is in the same band as the pulse. The overtone exists because a pulse is not a pure sine wave.</figcaption>
</figure>

## Why the signal is hard to get

### Motion is in the same band as the pulse

When you type or walk, the ring shifts and its pressure on the skin changes. Blood in the finger also moves. All of this changes the returned light. If your hand moves 1.8 times per second, the noise looks like a heart rate of 108 bpm.

You need a second source of information. Rings have a motion sensor, which responds to the movement but not to the pulse. An **adaptive filter** uses it as a noise reference. It continuously estimates how much of the motion signal is present in the light signal, then subtracts that part.

The smart-ring author reports that [this step is what makes heart rate hold up while the hand moves](https://github.com/josearruticuanda/smart-ring). Before it, one flick of the wrist registered as several beats. This is the author's own report from the bench.

The method has limits. The effect of motion on light changes with fit and pressure. If you move at the same rhythm as your heart, the filter can remove part of the pulse too. Pressing on the ring changes the light but hardly affects the motion sensor.

Onion Ring shows how to read an accuracy claim. The current version has not been built, but its author tested the algorithm on public recordings. On a [ring dataset that includes squats and walking](https://github.com/oniondas/Onion-Ring), the mean error was 8.25 bpm and the median error was 2.2 bpm. A mean far above the median tells you that many windows are good and some are very bad. For example, nine errors of 2 bpm and one error of 62 bpm give a mean of 8 and a median of 2. Ask for both numbers, and ask how much movement the test contained. The author lists motion as the focus of the next work.

### Light can take the wrong path

The LED and the photodiode sit a few millimetres apart, behind a clear window. Some light can travel through the window or reflect inside the case, and never enter the skin. This is **optical leakage**.

<figure>
<svg viewBox="0 0 720 295" role="img" aria-label="Cross-section of a ring sensor. Useful light goes from the LED through the skin to the photodiode. Leaked light passes over the barrier inside the clear window and never enters the skin." font-size="14" fill="currentColor">
<rect x="10" y="15" width="700" height="80" fill="var(--pink)"/>
<rect x="10" y="95" width="700" height="26" fill="var(--paper)" stroke="currentColor"/>
<rect x="10" y="230" width="700" height="14" fill="currentColor"/>
<rect x="350" y="121" width="20" height="109" fill="currentColor"/>
<rect x="160" y="190" width="80" height="40" fill="var(--yellow)" stroke="currentColor"/>
<rect x="480" y="190" width="100" height="40" fill="var(--paper)" stroke="currentColor"/>
<path d="M200 190Q365 -60 530 190" fill="none" stroke="var(--mat)" stroke-width="4"/>
<path d="M225 190L300 108H440L505 190" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="7 5"/>
<text x="22" y="45">Skin and blood</text>
<text x="22" y="113">Clear window</text>
<text x="22" y="222">Circuit board</text>
<text x="200" y="215" text-anchor="middle" style="fill:#1a1b3a">LED</text>
<text x="530" y="215" text-anchor="middle">Photodiode</text>
<text x="380" y="180">Barrier</text>
<path d="M130 272H180" stroke="var(--mat)" stroke-width="4"/>
<text x="190" y="277">Useful light</text>
<path d="M380 272H430" stroke="currentColor" stroke-width="3" stroke-dasharray="7 5"/>
<text x="440" y="277">Leaked light</text>
</svg>
<figcaption>A barrier blocks the direct path between the parts. In this example, light still leaks through the window above the barrier. Not to scale.</figcaption>
</figure>

Return to the invented signal of 100,000 steady counts and 1,000 pulse counts. Now leakage adds 200,000 counts. The pulse is still 1,000 counts, but it is only 1,000 / 300,000 = 0.33% of the total.

The leak uses part of the ADC's range. You may have to reduce the gain or the LED current to keep the reading below the maximum. That makes the pulse smaller. The extra light also adds random noise. If you subtract a constant 200,000 in code, you do not undo either effect.

More LED current is not a fix, because it increases the leak as well. The solution is physical: a barrier, a different window, better spacing or closer skin contact. Aura's designers list [optical isolation as something that still needs prototype tests](https://heypcb.ai/ring/designs/aura/ring). The smart-ring project needed [several board revisions](https://github.com/josearruticuanda/smart-ring) to get optical placement and signal quality right.

<div class="note">

**A common mistake: "a better algorithm will fix it".** First examine the raw signal at rest. If you cannot see a pulse when the finger is still, work on placement, contact and light leakage before you work on code.

</div>

### More light costs more battery

Fingers and fit differ, so one LED setting does not work for everyone. At start-up, the smart-ring firmware [sweeps amplifier gain and LED current](https://github.com/josearruticuanda/smart-ring) until the light level is in a target range. This lets the same code work with different optical layouts.

The LED setting is also a power decision. Take an invented case: one LED at 20 mA, on for 100 µs per sample, at 100 samples per second. The LED is on for 100 × 0.0001 s = 0.01 s in each second, or 1% of the time. The average current is 20 mA × 0.01 = 0.2 mA.

An 18 mAh ring cell that must last 6 days allows about 0.125 mA on average, for everything. This LED alone exceeds the budget. At 25 samples per second it uses 0.05 mA, which is still 40% of the budget. A practical design can sample slowly, use short pulses and measure only part of the time. See [power and batteries](/learn/power-and-batteries) for the full calculation.

### Try it

The widget below makes a synthetic pulse and adds motion noise. Set the motion frequency to 1.8 Hz, then increase the motion amplitude slowly. Watch the estimated heart rate with the reference subtraction off, then on.

<hw-widget name="ppg-signal"></hw-widget>

The model is easier than reality. Its motion noise is an exact scaled copy of the motion that the accelerometer measures. Real motion noise is less regular, so real cancellation is less complete.

## Motion sensors

An **accelerometer** measures acceleration along three axes. Its reading includes the effect of gravity. On a table, it reads about 1 g, where g is 9.8 m/s². In free fall it reads about zero. When the ring is still, the direction of that 1 g tells you the tilt. When it moves, tilt and movement are mixed.

A **gyroscope** measures the rate of rotation. An **inertial measurement unit (IMU)** combines sensors of this type. A 6-axis IMU has a three-axis accelerometer and a three-axis gyroscope.

A typical gyroscope uses much more power than an accelerometer, because it must keep a tiny internal mass vibrating. So choose from the question that you need to answer. Steps, stillness and wake-up need only an accelerometer. A twist gesture may need the gyroscope.

- Aura has a [BMA530](https://heypcb.ai/ring/designs/aura/ring), which is only an accelerometer.
- Onion Ring keeps a [small accelerometer always on](https://github.com/oniondas/Onion-Ring). Its 6-axis IMU has a switched supply, so firmware can turn it off fully.

The MCU does not have to ask "did it move?" again and again. Many accelerometers can watch for movement alone and then change the voltage on an **interrupt** pin. That signal wakes the MCU from sleep. It is an event callback instead of polling, and here it saves battery.

## Skin temperature: the chip is the easy part

A digital temperature sensor contains the sensing element, the ADC and the calibration. You read a register over I2C and multiply. The TMP117 in the smart-ring project has a [resolution of 0.0078 °C](https://github.com/josearruticuanda/smart-ring). A register value of 4,096 is therefore 4,096 × 0.0078125 = 32.0 °C.

But the chip reports its own temperature. You want the temperature of the skin. The chip sits between the finger, the air, the case and the warm electronics, and it settles at a value between them.

This works like the voltage divider in [the pins chapter](/learn/digital-and-analog-pins). Thermal resistance replaces electrical resistance, and temperature replaces voltage. Take skin at 33 °C and air at 23 °C. Assume that the path to the air has four times the thermal resistance of the path to the skin. The sensor settles one fifth of the way from skin to air: 33 − 10 × 1/5 = 31 °C.

Now the ring becomes loose, and the resistance to the skin doubles. The sensor settles at 33 − 10 × 2/6 = 29.7 °C. The skin did not change, but the reading fell by 1.3 °C. The chip can be accurate to a small fraction of a degree and still give this result.

Heat from the ring's own radio, regulator or charger moves the reading in the other direction. Good designs give the sensor a short thermal path to the skin and a poor path to warm parts. Onion Ring has [two temperature sensors at different points around the finger](https://github.com/oniondas/Onion-Ring).

<div class="note ring">

**What the ring's sensors do not give you.** Pulse, motion and temperature are inputs. A sleep or readiness score is a model on top of them, and it needs data and validation. The open_oura project reads data from some Oura rings, but [Oura's proprietary scoring models are not included](https://github.com/Th0rgal/open_oura). If you build the ring in [the case study](/learn/ring-case-study), you get signals. You must still build and test the interpretation.

</div>

## Get real data without soldering

The **Colmi R02** is a ring that costs [about USD 20](https://github.com/tahnok/colmi_r02_client). One reverse-engineering project found a [BlueX RF03 chip, a VC30F heart sensor, an STK8321 accelerometer and a 17 mAh cell](https://github.com/atc1441/ATC_RF03_Ring) inside. It is not verified that rings sold today use the same parts.

The open-source [Python client](https://github.com/tahnok/colmi_r02_client) reads real-time heart rate and SpO2 over Bluetooth. It also reads step and heart-rate logs. It does not decode sleep or stress. The heart-rate command returns finished bpm values, not the light waveform. You can test the ring's accuracy with it, but you cannot practise PPG filtering. For motion data, start with [Edge Impulse's collection example](https://github.com/edgeimpulse/example-data-collection-colmi-r02).

If you own an Oura ring, [open_oura](https://github.com/Th0rgal/open_oura) reads Ring 3 and Ring 5 directly. A related tool, [RingKeeper](https://github.com/Bluecollarlabs/ringkeeper), requires a factory reset and that you leave the Oura app. Read its warnings before you try it.

### Where a coding agent helps

An agent is useful for filter code, plots, log parsers and tests on recorded data. Give it a recording with a known reference, and ask it to report mean and median error. It cannot see from your code that light leaks around a barrier or that the ring is loose. You must check those things on the device.

<div class="note try">

**Find the point where the filter fails.** You need only the widget above. Step 6 is optional.

1. Keep the default settings: 66 bpm, LED drive 1.0, motion frequency 1.8 Hz, motion amplitude 0. Expect an estimate near 66 bpm.
2. Keep the band-pass filter on and the reference subtraction off. Increase the motion amplitude in steps of 0.5. Write down the first value where the error is more than 5 bpm. Expect about 1.0. Above that, expect the estimate to jump to about 108 bpm, which is the motion rate.
3. Turn on the reference subtraction at the same amplitude. Expect an estimate near 66 bpm again.
4. Increase the motion amplitude to 10. Expect a small error, because this model has ideal motion noise. Then set the amplitude to 3 and the motion frequency to 1.1 Hz, which is the pulse rate. Expect a wrong estimate, about 130 bpm. The filter cannot separate the two, so it removes part of the pulse. Turn the subtraction off. The estimate looks correct again, but only because the motion has the same rate as the pulse.
5. Keep the subtraction off. Set the motion frequency back to 1.8 Hz and the amplitude to 1.5. Increase the LED drive from 1.0 to 3.0. Expect the error to fall below 5 bpm, at three times the LED power. This model has no optical leakage, so a real ring can gain less.
6. Optional: buy a Colmi R02 and install the Python client. Run its real-time heart-rate command several times over 60 seconds at rest, then again while you type. Plot both sets. Count your pulse at your neck or wrist for 30 seconds and double it, as a reference at rest. Expect more spread while you type. If you see none, the ring may smooth or hide bad values.

</div>

## Where to go deeper

- [smart-ring](https://github.com/josearruticuanda/smart-ring): the README describes a complete signal chain step by step, from the interrupt to the smoothed bpm value.
- [Onion Ring](https://github.com/oniondas/Onion-Ring): read the heart-rate algorithm and its test results on public datasets. You can run this type of work without hardware.
- [Aura design notes](https://heypcb.ai/ring/designs/aura/ring): see how optical parts, window and case fit together, and what the designers say is untested.
- [colmi_r02_client](https://github.com/tahnok/colmi_r02_client): the shortest path from a cheap ring to a Python script.
