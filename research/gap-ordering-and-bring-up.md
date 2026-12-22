# Gap notes: Spring Festival 2027 ordering, and duty on small board orders

Checked 2026-12-22. Both the schedules and the tariffs can change within weeks.

## Short answer

- Only **PCBWay** has a 2027 factory schedule that I found, and it is marked TBD. I found none for JLCPCB, LCSC or Seeed Fusion.
- **US, bare boards:** the official layers add to 37.5% (0% base + 25% + 12.5%). JLCPCB's prepaid rate table shows **35%** for PCB and 35% for SMT (assembly).
- **EU, order up to EUR 150:** EUR 3 duty per tariff code, plus a **EUR 2 handling fee per declaration line** since 1 November 2026, plus VAT, plus a possible carrier fee.

## Spring Festival 2027

Chinese New Year is 6 February. The official holiday is [5 to 13 February](https://english.www.gov.cn/policies/latestreleases/202611/06/content_WS6aed74dcc6d00ca5f9a0e22e.html).

### PCBWay (published 2026-12-18, marked "TBD")

[PCBWay notice](https://www.pcbway.com/blog/News/Holiday_Schedule_of_Chinese_New_Year_2027_4665fdf4.html), factory closed:

| Service | Closed (2027) |
|---|---|
| Standard PCB | 4 to 7 February |
| PCB assembly | 4 to 7 February |
| Advanced PCB | 1 to 12 February |
| CNC and 3D printing | 1 to 12 February |
| PCB design | 1 to 12 February |

Orders can be placed during the closure and are processed afterwards. The notice gives **no last order date, no parts-sourcing pause and no courier dates**.

### JLCPCB

No 2027 Spring Festival notice found. The first page of [JLCPCB news](https://jlcpcb.com/news) had only the New Year notice (factory holiday 1 January 2027).

For the pattern, last year's [JLC group notice](https://jlccnc.com/news/service-availability-during-the-annual-spring-festival) (27 January 2026, on the sister CNC site) said:

- Holiday 10 to 23 February 2026.
- PCB and PCB assembly continued, with build times about 2 days longer.
- **Pre-order parts and Global Sourcing parts were unavailable 15 to 23 February.** In-stock parts were not affected.
- PCB layout service was closed 10 to 23 February.

My estimate for 2027 (UNVERIFIED): a similar parts-sourcing pause of about one week around 4 to 13 February. For a first board, use only in-stock parts, or order pre-order parts in early January.

### LCSC and Seeed Fusion

- **LCSC:** no 2027 notice found. Watch the [LCSC notice page](https://www.lcsc.com/faqs/notice).
- **Seeed Fusion:** no 2027 notice found. Older Seeed notices paused PCB and assembly, but their dates do not carry over.

No supplier checked here has published a 2027 last order date.

## US duty, February 2027

The $800 duty-free entry is suspended, so a small order pays duty.

### Bare 2-layer FR-4 boards (HTS 8534.00.00.40)

| Layer | Rate | Source |
|---|---|---|
| Base (MFN) | Free | [CBP ruling N336087](https://rulings.cbp.gov/ruling/N336087) |
| China Section 301 (9903.88.03) | 25% | same ruling |
| Forced-labor Section 301 (9903.05.31), from 24 July 2026 | 12.5% | [CBP guidance](https://content.govdelivery.com/accounts/USDHSCBP/bulletins/421d887) |
| **Total** | **37.5%** | my sum |

8534 does not appear in CBP's [list of codes exempt from the 12.5%](https://content.govdelivery.com/attachments/USDHSCBP/2026/07/23/file_attachments/3723786/Forced%20Labor%20HTS%20LIST.pdf). The official HTS site refused my requests, so I did not read the consolidated schedule.

### Assembled boards

There is no single rate. CBP classifies a board by what it does.

- Controller boards under 8537.10 can carry 25% + 12.5% = 37.5% (codes seen in search results only; UNVERIFIED).
- A wireless transceiver board was classified under [8517.62.0090](https://rulings.cbp.gov/api/getdoc/ny/2025/N355063.pdf), with China code 9903.88.15 (7.5% list). 8517.62.00 is on the 12.5% exemption list, so this would total about 7.5% (my inference).

### What the checkout charges

JLCPCB's [US tariff FAQ](https://jlcpcb.com/help/article/us-tariff-policy-faq) has a [rate table image](https://rs.jlcpcb.com/static/image/news/Tariff-us.png): **PCB 35%, SMT 35%**, stencil 90%, plastic 3D prints 40%, aluminum CNC 90%.

- The table was introduced for 17 March 2026. The page text is inconsistent (it calls the new 12.5% "Section 122" and says JLCPCB charges 10% for it).
- Individual US buyers under $800 ship DDP (duty paid at checkout).
- Illustration only: $20 of boards at 35% is $7 duty. I did not see a live checkout, and did not confirm whether shipping is in the duty base.

### Possible change around February

On 3 December 2026 USTR [proposed an "excess capacity" tariff on China](https://www.federalregister.gov/documents/2026/12/03/2026-24549/notice-of-determination-and-request-for-comments-concerning-proposed-action-in-the-section-301). **It is not in force.**

- Comments close 5 January; the hearing starts 25 January 2027.
- Proposal: up to 20% including the 12.5%, so up to 7.5 points more. Some products (Annex A) get up to 10% including the 12.5%, and some (Annex B) are exempt. I could not check which annex, if any, holds 8534.
- An alternative goes up to 40% including the 12.5%.
- [Dimerco](https://dimerco.com/us-tariff-update-2026/) expects February 2027 at the earliest.

So bare boards could move from 37.5% to 45% (up to 65% in the alternative). Read the checkout total on the day you order.

## EU charges, February 2027

Source: [JLCPCB EU customs FAQ](https://jlcpcb.com/help/article/eu-customs-reform-faq) and the [European Commission on the EUR 3 duty](https://commission.europa.eu/news-and-media/news/ensuring-fairness-and-safety-eur3-customs-duty-low-value-parcels-2026-06-29_en).

For a private buyer, value up to EUR 150:

| Charge | Amount |
|---|---|
| Temporary customs duty | EUR 3 per tariff code (5 identical boards = EUR 3) |
| EU handling fee, from 1 November 2026 | EUR 2 per declaration line |
| VAT | your country's rate |
| National handling fee | some states, for example France and Italy EUR 2 |
| Carrier disbursement fee | varies by carrier and country |

- JLCPCB collects VAT, duty and fees at checkout on DDP. IOSS does not cover the EUR 3 duty or the EUR 2 fee.
- Business buyers, and orders over EUR 150, pay the normal tariff instead. The normal EU rate for bare PCBs was not checked.
- Example (my calculation): one code and one line adds EUR 5 before VAT and carrier fees.

## Earlier claims

**Confirmed**

- Holiday 5 to 13 February 2027 (prototype-to-product notes).
- US bare PCB total about 37.5%, previously UNVERIFIED (PCB notes). Now supported by CBP documents. It is a sum of layers, not a line read from the HTS.
- US individual orders under $800 are DDP at JLCPCB.
- EU EUR 3 duty per tariff classification since 1 July 2026.
- LCSC 2027 schedule not found (lab-kit notes). Still true.

**Wrong or incomplete**

- The PCB and lab-kit notes omit the **EU EUR 2 handling fee** in force since 1 November 2026.
- "Use the checkout range of 35% to 92.5%" is too wide for boards: JLCPCB's table gives 35% for PCB and SMT.
- "Assembled boards can fall under other codes" is right. The rate can be much lower than for bare boards, but JLCPCB's table still charges 35%.
- The PCB notes do not mention the December 2026 excess-capacity proposal.

**Not rechecked:** the France DHL EUR 16.67 minimum, and the July 2027 legal end of US de minimis.
