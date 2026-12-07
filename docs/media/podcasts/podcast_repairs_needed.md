# Podcast Ingestion — Known Errors & Repairs Needed

Tracks *Wrongful Conviction* (and future series) episodes that need manual repair, entity relinking, or re-transcription.

- **Root cause fixed on `2026-12-07`:** Previously, `transcript` came *before* `individuals`, `contributingFactors`, `organizations`, `involvedPersons`, and `externalLinks` in `PodcastExtraction` (`scripts/podcast_pipeline/daily_capture.py`), so long episodes nearing output-token limits sometimes truncated mid-transcript or closed the JSON with empty entity arrays (`[]`). `transcript` is now emitted **last**, and `daily_capture.py` automatically appends any newly flagged episodes to the bottom table of this file.

---

## 1. Homonym Collisions (Wrong Pre-Existing Individual Linked — 2 Episodes)
*`POST /api/admin/podcast-ingest` matched by `firstName` + `lastName` to a pre-existing individual from a different state/decade and attached the episode's contributing factors to that existing profile. Unlink in `/admin`, review the existing profile's factors, and create a separate disambiguated Individual record.*

| Done | MediaItem ID | Ep # | Episode Title | Ingested | Mismatch & Repair Details |
|---|---|---|---|---|---|
| [ ] | `#245` | `#493` | #493 Jason Flom with Ronnie Miller | 2026-12-04 | Linked to `Individual #43` (`Ronnie Miller`, `conv=1976`, book bundle). Episode is about **Ronnie Miller** convicted in **2017** in **Winnebago County, Illinois** (still incarcerated; 6 factors were also connected to `ID #43`). |
| [ ] | `#258` | `#481` | #481 Jason Flom with Chris Turner | 2026-12-04 | Linked to `Individual #3756` (`Christopher Turner`, **Illinois**, `conv=2005, exon=2022`). Episode is about **Christopher Turner** convicted in **1985** in **Washington, D.C.** (Catherine Fuller / 8th & H Street case; 9 factors were also connected to `ID #3756`). |

---

## 2. Truncated or Compressed Transcripts (Need Full Re-Ingest — 9 Episodes)
*Note: `--refresh-existing` preserves existing `transcript` text and only updates relational links, so to replace a truncated transcript either delete the `MediaItem` in `/admin` before re-capturing or re-transcribe and update `transcript` directly.*

| Done | MediaItem ID | Ep # | Episode Title | Status | WPM / Length | Issues & Missing Data |
|---|---|---|---|---|---|---|
| [ ] | `#184` | `#550` | #550 Lauren Bright Pacheco with Oscar Eagle | `VERIFIED` | **23 WPM** (`819w` / `35.9m`) | Transcript cuts off early (`...He said,`). Entities (`Oscar Eagle`, 6 factors, 11 OIPs, 6 orgs) are populated. |
| [ ] | `#223` | `#515` | #515 Jason Flom with Allan Woodhouse and Brian Anderson | `VERIFIED` | **48 WPM** (`2,073w` / `43.3m`) | Cuts off mid-sentence (`...and they go,`); `0` factors/OIPs/orgs; **name error:** co-exoneree **Brian Anderson** was created as `Brian Woodhouse` (`Individual #4603`). |
| [ ] | `#172` | `#560` | #560 Jason Flom with Vanessa Gathers | `VERIFIED` | **79 WPM** (`3,957w` / `50.1m`) | Cuts off mid-sentence (`...for example, asked,`); `0` OIPs and `0` orgs. |
| [ ] | `#144` | `#585` | #585 Jason Flom with Keith LaMar | `VERIFIED` | **91 WPM** (`6,214w` / `68.0m`) | Cuts off mid-sentence (`...where you were like,`); `0` factors, `0` OIPs, `0` orgs; `Keith LaMar` (`ID #4595`) missing state (`Ohio`) & conviction year. |
| [ ] | `#200` | `#534` | #534 Ben Bowlin with Robert Johnson | `VERIFIED` | **95 WPM** (`3,284w` / `34.7m`) | Cuts off mid-sentence (`...calling to say,`); `0` factors, `0` OIPs, `0` orgs. |
| [ ] | `#255` | `#484` | #484 Maggie Freleng with Ben Spencer | `UNVERIFIED` | **97 WPM** (`4,624w` / `47.8m`) | Compressed transcript; `0` individuals (`Benjamin Spencer`), `0` factors, `0` OIPs, `0` orgs. |
| [ ] | `#185` | `#549` | #549 Lauren Bright Pacheco with James Soto | `VERIFIED` | **128 WPM** (`6,250w` / `48.8m`) | Cuts off mid-sentence (`...in the kitchen," or`); `0` factors, `0` OIPs, `0` orgs. |
| [ ] | `#192` | `#542` | #542 Jason Flom with Nicholas Allen | `VERIFIED` | **132 WPM** (`5,139w` / `39.0m`) | Cuts off mid-sentence (`...He said,`); `0` OIPs, `0` orgs; `Nicholas Allen` (`ID #4594`) missing state (`New York`). |
| [ ] | `#145` | `#584` | #584 Jason Flom with Tysheem Crocker | `VERIFIED` | **154 WPM** (`8,178w` / `53.0m`) | Cuts off near end (`...when she said,`); `0` OIPs, `0` orgs. |

---

## 3. Complete Transcripts with Missing Relational Entities (9 Episodes)
*Transcripts are full-length (`150–210 WPM`), so these can be backfilled either manually in `/admin` or via `daily_capture.py --refresh-existing`.*

| Done | MediaItem ID | Ep # | Episode Title | Status | WPM / Length | Missing Entities |
|---|---|---|---|---|---|---|
| [ ] | `#263` | `#476` | #476 Maggie Freleng with Marvin Haynes | `UNVERIFIED` | `172 WPM` (`7,263w` / `42.3m`) | `0` individuals (`Marvin Haynes`), `0` factors, `0` OIPs, `0` orgs. |
| [ ] | `#292` | `#447` | #447 Jason Flom with Darien Harris | `UNVERIFIED` | `179 WPM` (`7,030w` / `39.3m`) | `0` individuals (`Darien Harris`), `0` factors, `0` OIPs, `0` orgs *(outro clipped)*. |
| [ ] | `#219` | `#540` | #540 Jason Flom with Joe Berlinger on the West Memphis 3 | `VERIFIED` | `210 WPM` (`15,869w` / `75.7m`) | Has 3 individuals (`Damien Echols`, `Jason Baldwin`, `Jessie Misskelley`); missing `factors`, `OIPs`, `orgs`. |
| [ ] | `#221` | `#517` | #517 Jason Flom and John Grisham with Jamie Snow | `VERIFIED` | `181 WPM` (`9,275w` / `51.2m`) | Has `Jamie Snow` (`ID #4604`, missing state `Illinois` & status); missing `factors`, `OIPs`, `orgs`. |
| [ ] | `#222` | `#516` | #516 Jason Flom and Kim Kardashian with Corey Miller | `VERIFIED` | `193 WPM` (`8,029w` / `41.6m`) | Has `Corey Miller` (`ID #4605`, missing state `Louisiana` & status); missing `factors`, `OIPs`, `orgs`. |
| [ ] | `#171` | `#561` | #561 Jason Flom with Rodney Roberts | `VERIFIED` | `150 WPM` (`7,973w` / `53.0m`) | Has `Rodney Roberts` (`ID #3166`); missing `factors`, `OIPs`, `orgs`. |
| [ ] | `#1` | `#600` | #600 Jason Flom with Johnny Hincapie | `VERIFIED` | `184 WPM` (`9,327w` / `50.6m`) | Has `Johnny Hincapie` + 6 OIPs + 6 orgs; missing `factors` (`0`). |
| [ ] | `#151` | `#575` | #575 Jason Flom with Larry DeLisle | `VERIFIED` | `164 WPM` (`6,089w` / `37.2m`) | Has `Lawrence John DeLisle` + 2 factors; missing `OIPs` and `orgs`. |
| [ ] | `#210` | `#524` | #524 Jason Flom with Clemente Aguirre | `VERIFIED` | `175 WPM` (`10,245w` / `58.4m`) | Has `Clemente Aguirre-Jarquin` + 1 factor; missing `OIPs` and `orgs`. |

---

## 4. Auto-Flagged During Daily Capture
*New episodes automatically flagged by `scripts/podcast_pipeline/daily_capture.py` (for `ZERO_INDIVIDUALS`, `ZERO_FACTORS`, `ZERO_OIPS_AND_ORGS`, `LOW_WPM`, `ABRUPT_TRANSCRIPT_END`, `RUNAWAY_LOOP`, or `POSSIBLE_HOMONYM_*_MISMATCH`) are appended directly to the table below:*

| Date Flagged | MediaItem ID | Ep # | Episode Title | Model | Issues / Repairs Needed |
|---|---|---|---|---|---|
