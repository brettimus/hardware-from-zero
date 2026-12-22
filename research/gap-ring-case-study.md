# Gap check: Aura Ring (licence, part counts, author, build reports)

Checked 2026-12-22. I opened the HeyPCB pages and downloaded the ring, dock, transmitter and indicator zip files. I read their text files. I did not run their code or open the boards in KiCad.

## Results

| Question | Answer |
|---|---|
| Is MIT stated on a page, or only in the package? | Both. It is not on `/ring`, but it is on the design-files pages and the board pages. |
| 59 or 109 fitted parts? | Both are correct. 59 is the ring board. 109 is ring plus dock. |
| Is Justin Kim named as author on a primary page? | Yes, on the two Circuit World board pages. |
| Has anyone reported a fabricated or assembled board? | I found no report. |
| Is there a statement on how much Inky designed? | I found none. |

## Licence

- [heypcb.ai/ring](https://heypcb.ai/ring) has no licence text. It has trademark notices and says the ring is a HeyPCB concept.
- The [ring design-files page](https://heypcb.ai/ring/designs/aura/ring) says HeyPCB's original design files are released under the MIT licence, and refers to the download's notices for third-party parts. The [case page](https://heypcb.ai/ring/designs/aura/case) says the same.
- The [ring board page](https://heypcb.ai/world/b/843104ae94ac) and [dock board page](https://heypcb.ai/world/b/e57f7e722ee6) show "Licence MIT".
- The [ring package](https://heypcb.ai/ring/source/aura-ring-heypcb.zip) has a `LICENSE` file (MIT, copyright 2026 HeyPCB) and a `NOTICE.md`. The notice limits MIT to HeyPCB's original design and code. KiCad library items keep their own terms.

## Part counts

| Item | Fitted | All component records | Source |
|---|---|---|---|
| Ring flex | 59 | 70 | [design-files page](https://heypcb.ai/ring/designs/aura/ring), [package](https://heypcb.ai/ring/source/aura-ring-heypcb.zip) (`checks/changes.json`, `checks/bom.csv`), [board page](https://heypcb.ai/world/b/843104ae94ac) (70) |
| Dock transmitter board | 49 | 62 | [case page](https://heypcb.ai/ring/designs/aura/case), [dock package](https://heypcb.ai/ring/source/aura-heypcb.zip), [dock board page](https://heypcb.ai/world/b/e57f7e722ee6) (62) |
| Dock indicator flex | 1 LED | not checked | same dock package |
| **Total** | **109** | | [/ring](https://heypcb.ai/ring) shows "Rev B.4 · 109 fitted parts" |

- The sum 59 + 49 + 1 = 109 is my arithmetic. No page that I read gives the breakdown in one line. The three terms are each published.
- So **109 includes the dock**. Do not write that the ring has 109 parts.
- The board pages say "70 parts" and "62 parts". These counts include positions that are not fitted, such as test pads and empty capacitor sites.
- `/ring` also shows "59 of 59" parts that fit inside the housing. The design-files page says this check used the Rev B illustration, not B.4.

## Author

- Both [board pages](https://heypcb.ai/world/b/843104ae94ac) show "by Justin Kim @justin". Page metadata says it is a board by Justin Kim in HeyPCB's Circuit World.
- The package metadata (`heypcb-package.json`) gives the author as "HeyPCB". `/ring` and the design-files pages name no person.
- Safe wording: "HeyPCB released Aura. Justin Kim published the ring and dock boards on HeyPCB's Circuit World." The pages do not say that he designed it alone.
- [RuntimeWire](https://runtimewire.com/article/heypcb-aura-ring-open-source-browser-design) says Kim (@justinplaygame) described the release in a December 20 post on X. I could not open X (HTTP 402). The link between that X account and HeyPCB is **UNVERIFIED** from a primary page.

## Build status

- The package README says the board "has not been built, fitted to a person, or shown to work with a commercial charger". It tells you to keep the cell disconnected.
- `checks/changes.json` has `"manufacturingAllowed": false`.
- The design-files page says "Not built and not tested" and that fabrication is on hold until prototype testing and supplier review.
- The dock README calls the dock an "Unbuilt study". It says not to energize a winding or try to charge a retail ring with it.
- Three searches for builds and agent use after the release found no fabricated or assembled Aura board. This is not proof that none exists. I did not search X, Discord or Reddit directly.
- Circuit World lists copies under another user (`leonk`), shown on the [board page](https://heypcb.ai/world/b/843104ae94ac). A copy is not evidence of a build.

## Inky and agent involvement

- I found no statement about how much of Aura Inky made. `/ring`, the four design and board pages, and the downloaded packages do not say that Inky or an AI agent designed it (text search for "Inky").
- [HeyPCB's GitHub page](https://github.com/HeyPCB) says Inky picks parts, draws the schematic, places and routes, and runs checks. That describes the product. It does not mention Aura.
- [RuntimeWire](https://runtimewire.com/article/heypcb-aura-ring-open-source-browser-design) and [AGI Hunt](https://agihunt.info/en/p/1a29672c9daf2ac3eaf98551006) do not report agent authorship.
- Do not describe Aura as "designed by an agent". Safe wording: "Aura was released by a company that sells an AI PCB agent. The company has not said, in anything we found, how much of the ring the agent designed."

## Status of earlier claims

**Confirmed**

- `oura-clone-and-open-wearables.md`: MIT for HeyPCB's original design and code, cited to the design-files page. 59 fitted parts, 174 vias, 4 layers, 33.8 x 6.5 x 0.2 mm. Not built. Board published by Justin Kim. No statement on agent share.
- `people-and-communities.md`: "109 fitted parts" is the figure on `/ring`, for ring and charging case together.
- Same file: the project page names no licence. This is correct for `/ring` only. Its open question "Are a license, firmware and a tested prototype going to appear?" is partly answered: MIT is published, only diagnostic firmware exists, and there is no tested prototype.

**Needs a change in wording**

- `people-and-communities.md`: state that 109 is ring plus dock (59 + 49 + 1).
- `ai-gadgets-and-what-people-build.md`: Aura's licence was "not stated" or open. It is MIT for HeyPCB's original work.
- Same file: the open question on firmware. The package has only a RAM-only diagnostic. The README says it does not do charging, radio or health tracking.
- Same file: Justin Kim is now confirmed on a primary page as the publisher of the boards. The X post and X profile link stay UNVERIFIED.
- Any text that says the MIT licence is "only in the package" is **wrong**. Any text that says `/ring` itself states MIT is also **wrong**.

**Still unverified**

- That Aura is the ring the user meant. It fits the description, but the user gave no name.
- Any cost to fabricate or assemble it.
