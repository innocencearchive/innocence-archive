# The Innocence Archive: Mission & Nonprofit Vision

## Mission Statement

The Innocence Archive is an open, nonprofit research hub dedicated to documenting, tracking, and preserving the cases and human stories of wrongfully convicted individuals — **past and present, in the United States and around the world**. By uniting verified case histories, ongoing legal developments, systemic contributing factors, advocacy organizations, and every published book, documentary, podcast transcript, and primary source around each individual, we aim to ensure no wrongfully convicted person remains invisible and to equip researchers, journalists, advocates, families, and the public with the knowledge needed to advance justice.

---

## Vision: A Person-First Living Case Hub

The Innocence Archive began with a simple question — how to organize the scattered books, documentaries, and podcasts about wrongful convictions — and evolved into a broader public-interest mission: **a single place to research any wrongfully convicted person and follow their case over time.**

Rather than functioning primarily as a media catalog (*"find an interesting book or film about wrongful conviction"*), The Innocence Archive is organized around **the individual** (*"go here to research Walter McMillian — and thousands of other people — with their full case history, current legal status, systemic causes, supporting organizations, recent court updates, and all published media in one dossier"*).

### The Ecosystem Gap We Fill

Existing wrongful-conviction resources are indispensable, yet intentionally scoped:
- **The National Registry of Exonerations (NRE)** tracks formal post-conviction exonerations in the United States — meaning active/pending innocence claims, Alford-plea or clemency releases without formal exoneration, and international miscarriages of justice fall outside its scope.
- **Individual Innocence Organizations** (such as the Innocence Project and ~70 state, regional, and international Innocence Network members) report primarily on their own client dockets.
- **Books, Documentaries, Podcasts, and Local Courthouse Journalism** hold deep investigative reporting, verbatim interviews, and breaking hearing updates, but remain fragmented across hundreds of platforms and local outlets.

**The Innocence Archive bridges all three:** connecting historical exonerations, active and non-exonerated innocence claims, state-by-state and international legal news, advocacy organizations, and multi-format media into a unified, cross-referenced public archive.

---

## Core Objectives

1. **Comprehensive Individual Case Dossiers (Past & Present, US & International)**
   - Maintain rich, structured profiles for formally exonerated individuals as well as incarcerated or released individuals with documented innocence claims (transparently distinguished using explicit `InnocenceClaimStrength` and `IndividualStatus` tiers).
   - Expand beyond US borders to document miscarriages of justice and exonerations worldwide (Canada, the United Kingdom, Australia, Europe, Asia, and beyond).
   - Connect co-defendants, named case groups (e.g., Central Park Five, West Memphis Three, Eighth & H Street Crew), systemic contributing factors, and involved officials/witnesses.

2. **Centralized Legal Updates & Case News Aggregator**
   - Aggregate and curate breaking legal milestones — evidentiary hearings, DNA testing orders, Conviction Integrity Unit reviews, vacated convictions, exonerations, appellate setbacks, and urgent calls for action — from state and international Innocence organizations, local courthouse reporting, and legal outlets.
   - Maintain a living chronological timeline on each person's profile so active cases are tracked continuously rather than only after formal exoneration.

3. **360° Media & Primary Source Preservation**
   - Anchor every relevant book, documentary, feature film, podcast episode (with searchable full transcripts), academic study, and primary legal/registry link directly to the individuals, organizations, and systemic factors they cover.
   - Highlight *"Stories Yet to Be Told"* — thousands of wrongfully convicted people who have never received major media coverage — to help journalists, podcasters, authors, and filmmakers bring overlooked cases into public view.

4. **Resource Networking & Community Participation**
   - Map innocence organizations, university clinics, post-exoneration support groups, and policy reform initiatives by state and country so visitors can connect cases directly to the organizations doing the work.
   - Equip investigative newsrooms (such as *The Marshall Project* and local courthouse desks), law clinics, and researchers with open, cross-referenced relational case data, searchable verbatim interview transcripts, and *"Stories Yet to Be Told"* leads.
   - Provide an open, moderated **Public Submission & Case-Tip Portal** where defense attorneys, innocence clinics, families, journalists, and researchers can submit court updates, missing cases, media links, and profile corrections.

---

## Methodology, Editorial Standards & AI Transparency

The Innocence Archive operates as an independent nonprofit research and information aggregation hub — not as a law firm, legal representation service, or primary newsroom. Our workflow combines automated discovery with strict human editorial guardrails:

- **Source Provenance First:** Every case profile and legal update is anchored to primary citations (`InformationSource`, court/registry records, innocence organization releases, or verified journalism).
- **Clear Claim-Strength & Verification Distinctions:** We explicitly distinguish between formal exonerations (`FORMALLY_EXONERATED`), official relief without formal exoneration (`OFFICIAL_RELIEF_NO_EXONERATION`, such as Alford pleas or clemency), and active/unexonerated claims (`STRONG_NEW_EVIDENCE`, `CREDIBLE_CLAIM`), alongside explicit human verification states (`UNVERIFIED` → `IN_REVIEW` → `VERIFIED` / `DISPUTED`).
- **Responsible, Human-Reviewed AI Assistance:** We use AI tools transparently to transcribe long-form podcast audio, triage daily news feeds, normalize messy historical datasets, and surface cross-references across sources. **No AI-extracted profile or news item is treated as authoritative without human review** — all automated extractions enter staging queues as `UNVERIFIED` or `DRAFT` and remain subject to ongoing audit and community correction.

*(For the technical & product roadmap implementing this vision, see [docs/CASE_HUB_STRATEGY.md](docs/CASE_HUB_STRATEGY.md) and [todo.md](todo.md).)*
