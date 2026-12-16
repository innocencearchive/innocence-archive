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
| 2026-12-08 | `#313` | `#426` | #426 Maggie Freleng with Jason Walton | `gemini-3.6-flash` | LOW_WPM (65 wpm — 2894 words for 44.5m audio); ABRUPT_TRANSCRIPT_END ('...cameras?" He said, "Yeah, we still have tapes." So he asked,') |
| 2026-12-08 | `#314` | `#425` | #425 Jason Flom with Larry Smith Jr. | `gemini-3.6-flash` | POSSIBLE_HOMONYM_STATE_MISMATCH (linked ID #3468 Larry Smith [Ohio] vs audio [Michigan]) |
| 2026-12-08 | `#318` | `#421` | #421 Jason Flom with James Gibson | `gemini-3.6-flash` | LOW_WPM (29 wpm — 1254 words for 43.1m audio); ABRUPT_TRANSCRIPT_END ('...is Peter Gun. You know my nickname is Peter Gun." They said,') |
| 2026-12-08 | `#319` | `#420` | #420 Maggie Freleng with Wilson Rivera | `gemini-3.6-flash` | LOW_WPM (65 wpm — 2574 words for 39.4m audio); ABRUPT_TRANSCRIPT_END ('...ad turned up at his house, desperate for money. 'Roger said,') |
| 2026-12-08 | `#323` | `#416` | #416 Jason Flom and Maggie Freleng with Andre Brown (Live from the UJC Summit 2023) | `gemini-3.6-flash` | POSSIBLE_HOMONYM_STATE_MISMATCH (linked ID #4590 Andre Brown [New York] vs audio [NY]) |
| 2026-12-08 | `#330` | `#409` | #409 Jason Flom with Terry Ceasor | `gemini-3.6-flash` | LOW_WPM (45 wpm — 1696 words for 37.8m audio); ABRUPT_TRANSCRIPT_END ('...e, "Don't worry, your son's going to be fine." And I'm like,') |
| 2026-12-08 | `#332` | `#407` | #407 Jason Flom with Jerome Dixon | `gemini-3.6-flash` | LOW_WPM (70 wpm — 2738 words for 39.1m audio); ABRUPT_TRANSCRIPT_END ('...ying like, "Yes." And then it's like another full paragraph,') |
| 2026-12-09 | `#342` | `#397` | #397 Guest Host Kemba Smith with Leon Benson | `gemini-3.6-flash` | LOW_WPM (54 wpm — 2393 words for 44.5m audio); ABRUPT_TRANSCRIPT_END ('...anBuskirk, and they was interrogating me. They told me like,') |
| 2026-12-09 | `#360` | `#378` | #378 Wrongful Conviction: False Confessions - Hamid Hayat | `gemini-3.8-flash` | POSSIBLE_HOMONYM_STATE_MISMATCH (linked ID #1718 Hamid Hayat [Fed-CA] vs audio [California]) |
| 2026-12-09 | `#367` | `#368` | #368 Wrongful Conviction: False Confessions - Birmingham Six | `gemini-3.8-flash` | POSSIBLE_HOMONYM_STATE_MISMATCH (linked ID #3850 John Walker [New York] vs audio [England]) |
| 2026-12-10 | `#381` | `#357` | #357 Jason Flom with Jennifer Del Prete | `gemini-3.6-flash` | LOW_WPM (74 wpm — 3188 words for 43.3m audio); ABRUPT_TRANSCRIPT_END ('... of I.Z.'s condition, he wrote in his autopsy report, quote,') |
| 2026-12-10 | `#392` | `#345` | #345 Maggie Freleng with James Richardson | `gemini-3.6-flash` | POSSIBLE_HOMONYM_STATE_MISMATCH (linked ID #182 James Richardson [Florida] vs audio [North Carolina]) |
| 2026-12-11 | `#404` | `#602` | #602 Jason Flom with Harold "House" Moore | `gemini-3.6-flash` | ABRUPT_TRANSCRIPT_END ('...Right? Okay. Great. So the next album sold 1500. We're like,') |
| 2026-12-11 | `#410` | `#330` | #330 Jason Flom with Tysheem Crocker | `gemini-3.6-flash` | POSSIBLE_HOMONYM_STATE_MISMATCH (linked ID #4597 Tysheem Crocker [PA] vs audio [Pennsylvania]) |
| 2026-12-12 | `#440` | `#308` | #308 Guest Host Amanda Knox with Heidi Fero | `gemini-3.6-flash` | LOW_WPM (23 wpm — 1470 words for 63.0m audio); ABRUPT_TRANSCRIPT_END ('...as distraught and not happy with the kids, and she was like,') |
| 2026-12-12 | `#442` | `#297` | #297 Jason Flom with Gary Benloss | `gemini-3.6-flash` | LOW_WPM (55 wpm — 2994 words for 54.3m audio); ABRUPT_TRANSCRIPT_END ('... said, "People are saying that you killed this guy." I said,') |
| 2026-12-12 | `#448` | `#291` | #291 Jason Flom with Clarence Harrison | `gemini-3.6-flash` | LOW_WPM (46 wpm — 1919 words for 41.4m audio); ABRUPT_TRANSCRIPT_END ('...d if they want to, they'll let you know like that." He said,') |
| 2026-12-12 | `#451` | `#288` | #288 Jason Flom with Ken Middleton | `gemini-3.6-flash` | LOW_WPM (55 wpm — 2727 words for 49.6m audio); ABRUPT_TRANSCRIPT_END ('...end quote, followed by another gob of white-out and the word') |
| 2026-12-12 | `#454` | `#285` | #285 Maggie Freleng with Tammy Poole | `gemini-3.6-flash` | ABRUPT_TRANSCRIPT_END ('...led upward into Michael's head. In Dr. Downs's words, quote,') |
| 2026-12-13 | `#473` | `#326` | #326 Jason Flom with Octavius Williams | `gemini-3.6-flash` | LOW_WPM (53 wpm — 1750 words for 33.1m audio); ABRUPT_TRANSCRIPT_END ('... the party. The victim had identified the shooter as, quote,') |
| 2026-12-13 | `#486` | `#254` | #254 Jason Flom with Chris Ochoa | `gemini-3.6-flash` | LOW_WPM (26 wpm — 1283 words for 49.3m audio); ABRUPT_TRANSCRIPT_END ('...and down, I mean he looks from head to toe, and he tells me,') |
| 2026-12-13 | `#492` | `#248` | #248 Jason Flom with Ken Middleton | `gemini-3.6-flash` | LOW_WPM (50 wpm — 2437 words for 48.3m audio); ABRUPT_TRANSCRIPT_END ('...ame handwriting. Okay, get ready for this. It states, quote,') |
| 2026-12-15 | `#510` | `#235` | #235 Jason Flom with Amanda Brumfield | `gemini-3.6-flash` | LOW_WPM (100 wpm — 3582 words for 35.6m audio); ABRUPT_TRANSCRIPT_END ('...al Day weekend. Right. And I'm sure the inference there was,') |
| 2026-12-15 | `#523` | `#216` | #216 Jason Flom with James King | `gemini-3.6-flash` | LOW_WPM (67 wpm — 2668 words for 39.6m audio); ABRUPT_TRANSCRIPT_END ('...it up, and maybe then also washed it." And the officer says,') |
| 2026-12-16 | `#531` | `#208` | #208 Wrongful Conviction Podcasts PSA - What to Do When Stopped by the Police (Cooperating) | `gemini-3.6-flash` | ZERO_INDIVIDUALS |
| 2026-12-16 | `#533` | `#206` | #206 Wrongful Conviction Podcasts PSA - What to Do When Stopped by the Police (Immigration Status) | `gemini-3.6-flash` | ZERO_INDIVIDUALS; ZERO_FACTORS |
| 2026-12-16 | `#535` | `#204` | #204 Wrongful Conviction Podcasts PSA - What to Do When Stopped by the Police (On a Jury - Deliberation) | `gemini-3.6-flash` | ZERO_INDIVIDUALS; ZERO_FACTORS |
| 2026-12-16 | `#537` | `#202` | #202 Wrongful Conviction Podcasts PSA - What to Do When Stopped by the Police (On a Jury - Trial) | `gemini-3.6-flash` | ZERO_INDIVIDUALS |
| 2026-12-16 | `#539` | `#200` | #200 Wrongful Conviction Podcasts PSA - What to Do When Stopped by the Police (Routine Traffic Stop) | `gemini-3.6-flash` | ZERO_INDIVIDUALS; ZERO_FACTORS |
| 2026-12-16 | `#541` | `#198` | #198 Wrongful Conviction Podcasts PSA - What to Do When Stopped by the Police (Routine Foot Stop) | `gemini-3.6-flash` | ZERO_INDIVIDUALS; ZERO_FACTORS |
| 2026-12-16 | `#544` | `#195` | #195 Wrongful Conviction Podcasts PSA - What to Do When Stopped by the Police (Home Search Warrant) | `gemini-3.6-flash` | ZERO_INDIVIDUALS; ZERO_FACTORS |
