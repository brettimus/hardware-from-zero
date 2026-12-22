# Gap research: ESP32-S3 pin, ADC and power numbers, and the XIAO ESP32-S3

Checked 2026-12-22. Use these numbers in place of the ESP32-C6 numbers in `electronics-fundamentals.md`.

Sources used most:
- [DS] [ESP32-S3 Series Datasheet v2.2](https://documentation.espressif.com/esp32-s3_datasheet_en.pdf) (2026-03-05)
- [HDG] [ESP32-S3 schematic checklist](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html)
- [SCH] [Seeed XIAO ESP32-S3 schematic](https://files.seeedstudio.com/wiki/SeeedStudio-XIAO-ESP32S3/new-res/202003751_XIAO%20ESP32S3_v1.4_SCH_260226.pdf.pdf) (the wiki links it for the non-Sense board; its title blocks say "Sense", sheet rev V1.3, dated 2026-02-10)
- [WIKI] [Seeed XIAO ESP32-S3 getting started](https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/)

## Logic levels and limits

| Item | Value (3.3 V, 25 C) | Source |
|---|---|---|
| Input high, minimum | 0.75 x VDD = 2.48 V | DS table 5-4 |
| Input low, maximum | 0.25 x VDD = 0.83 V | DS table 5-4 |
| Input high, maximum | VDD + 0.3 V = 3.6 V | DS table 5-4 |
| Output high / low | at least 0.8 x VDD / at most 0.1 x VDD (high-impedance load) | DS table 5-4 |
| Absolute maximum, power input pins | -0.3 to 3.6 V | DS table 5-1 |
| Internal pull-up and pull-down | 45 kohm typical (no min or max given) | DS table 5-4 |
| Input leakage | 50 nA maximum | DS table 5-4 |

Table 5-1 gives an absolute maximum for power pins only; the I/O limit is VDD + 0.3 V (DC table). Treat pins as not 5 V tolerant.

## Current per pin

- Source current 40 mA typical and sink current 28 mA typical, both at the strongest drive setting (DS table 5-4).
- Default drive strength: 20 mA on most pins, 10 mA on GPIO17/18, 40 mA on GPIO19/20 (DS pin overview notes).
- Total for all I/O: 1500 mA absolute maximum (DS table 5-1).
- The datasheet gives **no per-pin absolute maximum current**. Do not call 40 mA a "limit" or "safe rating". It is a typical drive capability. Do not drive motors or relays from a pin. A design target of 10 mA or less for an LED is our advice, not an Espressif number.

## ADC

- Two 12-bit ADCs. ADC1 is GPIO1 to GPIO10. ADC2 is GPIO11 to GPIO20 (DS table 2-8).
- Total error after hardware and software calibration (DS table 5-6). Conditions: 100 nF on the pin, DC signal, 25 C, Wi-Fi off.

| Attenuation | Range | Error |
|---|---|---|
| ATTEN0 | 0 to 850 mV | +/-5 mV |
| ATTEN1 | 0 to 1100 mV | +/-6 mV |
| ATTEN2 | 0 to 1600 mV | +/-10 mV |
| ATTEN3 | 0 to 2900 mV | +/-50 mV |

- Raw nonlinearity: DNL +/-4 LSB, INL +/-8 LSB. Maximum 100 kSPS (DS table 5-5).
- The top specified range is 2.9 V, not 3.3 V.
- Espressif recommends ADC1 and a 0.1 uF capacitor from the pin to ground (HDG). ADC2 is shared with Wi-Fi, and a read [can fail with a timeout](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/peripherals/adc/adc_oneshot.html).
- HDG: in the first 5 ms after reset release, keep ADC pin voltage at or below 1.4 V, or above 2.0 V.

## Strapping pins

| Pin | Default | Function | Source |
|---|---|---|---|
| GPIO0 | weak pull-up | Boot mode. High = run from flash | DS 3, 3.1 |
| GPIO46 | weak pull-down | With GPIO0 low and GPIO46 low = download mode. Also ROM messages | DS 3.1, WIKI |
| GPIO45 | weak pull-down | VDD_SPI (flash) voltage | DS 3.2 |
| GPIO3 | floating | JTAG signal source | DS 3, 3.4 |

The chip must hold strapping levels for at least 3 ms after CHIP_PU goes high (DS table 3-2). Many GPIOs also output a glitch of about 60 us at power-up (DS table 2-2), so a load such as a MOSFET gate needs its own pull resistor.

## Power

- Wi-Fi transmit peak: 340 mA (802.11b, 21 dBm, 100% duty). 802.11g/n: 283 to 291 mA. Receive: 88 to 91 mA. BLE transmit: 335 mA at 21 dBm, 176 mA at 0 dBm (DS tables 5-7, 5-8).
- Supply should give at least 500 mA; 10 uF at the power entrance and 0.1 uF at digital supply pins; reset RC usually 10 kohm and 1 uF (HDG).
- Bare chip typical: light sleep 240 uA; deep sleep 7 uA (RTC memory on), 8 uA (plus RTC peripherals), 18 uA (ULP sensor pattern); powered off 1 uA (DS table 5-10). Chips with PSRAM can draw more.

## Seeed XIAO ESP32-S3

### Pinout ([WIKI], [SCH])

| Board pin | GPIO | ADC | Note |
|---|---|---|---|
| D0, D1 | 1, 2 | ADC1 | |
| D2 | 3 | ADC1 | Strapping pin (floating) |
| D3 | 4 | ADC1 | |
| D4 (SDA), D5 (SCL) | 5, 6 | ADC1 | I2C |
| D6 (TX) | 43 | no | UART0; 499 ohm in series |
| D7 (RX) | 44 | no | UART0 |
| D8, D9, D10 | 7, 8, 9 | ADC1 | SPI SCK, MISO, MOSI |
| D11, D12 (extra pads) | 42, 41 | no | |

On board: user LED on GPIO21, wired from 3V3 through 1.5 kohm, so **low turns it on**. Boot button on GPIO0 with 10 kohm pull-up. 8 MB flash, ESP32-S3R8. USB has 5.1 kohm on each CC pin and 22 ohm on D+ and D- ([SCH]).

### Regulator and battery ([SCH])

- The 3.3 V regulator is an **SGM6029 buck (switching) converter**, not a linear LDO. The schematic marks 600 mA maximum. The wiki says up to 700 mA. Use 600 mA.
- Charger: SGM40567-4.2. The schematic calculates 24000 / 220 kohm = about 110 mA. The wiki's charge-current table is unclear (lists 100 mA and 50 mA), so say "about 100 mA".
- The schematic shows **no connection from the battery to an ADC pin**. To measure battery voltage you must add a divider. A 1:2 divider puts 4.2 V at 2.1 V, which is in the +/-50 mV range and reads as about +/-100 mV at the battery.

### Measured deep-sleep current

| Value | Conditions | Source |
|---|---|---|
| 14 uA | Seeed figure, 3.8 V supply | [WIKI] |
| 13.4 uA | 3.8 V at battery pads, no radio, 2026-08-26 | [Qoitech](https://www.qoitech.com/?p=19961) |
| about 20 uA | Forum user, PPK2 on battery pads, April 2024 | [Seeed forum](https://forum.seeedstudio.com/t/xiao-esp32s3-deep-sleep/276152) |

- Teach: about 14 uA on the battery pads with nothing attached. Readings through USB are not valid for this; one user in the same forum thread saw about 48 mA with sensors and an expansion board on USB.
- WIKI lists the Sense version at 3 mA and the Plus at 33.51 uA. The Sense figure was not independently checked.

## Status of earlier claims (C6 to S3)

| Earlier claim | For ESP32-S3 |
|---|---|
| VIH 0.75 x VDD, VIL 0.25 x VDD, max VDD + 0.3 V, not 5 V tolerant | **Confirmed**, same |
| Internal pulls about 45 kohm | **Confirmed**, same |
| Strapping pins GPIO8, 9, 15, MTMS, MTDI; GPIO9 low = download | **Wrong for S3.** GPIO0, 3, 45, 46. GPIO0 low (with GPIO46 low) = download |
| 0.1 uF, 10 uF, 500 mA supply | **Confirmed** (HDG) |
| Reset RC 10 kohm and 1 uF; 75% after about 14 ms | **Confirmed** |
| Radio peak 354 mA | **Wrong for S3.** 340 mA |
| ADC error +/-40 mV (0 to 3300 mV), +/-12 mV (0 to 1000 mV) | **Wrong for S3.** +/-50 mV (0 to 2900 mV), +/-5 mV (0 to 850 mV) |
| USB series resistors 22 or 33 ohm | **Confirmed** (HDG; XIAO uses 22 ohm) |
| ESD 2000 V HBM, 1000 V CDM | **Confirmed** (DS table 5-13) |
| Power pin absolute max 3.6 V, recommended 3.0 to 3.6 V | **Confirmed** (DS tables 5-1, 5-2) |
| 0.2 mA sleep-average battery example | Still an assumed value. It is not an S3 or XIAO figure |

Not checked: the S3 versions of the antenna clearance, USB impedance and RF layout claims, and the ESP32-S3 errata document.
