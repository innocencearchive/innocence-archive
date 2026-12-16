# The Innocence Archive — Case Hub, Legal News Aggregator & Person-First Redesign Strategy

> **Related Documents:** [mission_statement.md](../mission_statement.md) · [todo.md](../todo.md) · [DATA_WORKFLOW.md](../DATA_WORKFLOW.md)

---

## 1. Strategic Reframe: From Media Index to Living Case Hub

The Innocence Archive originally focused on cataloging published media (books, documentaries, films, and podcasts) about US wrongful convictions. As the archive and its `/admin` curation engine matured, a larger and far more underserved nonprofit mission emerged:

> **The "Walter McMillian Principle":** Visitors shouldn't come to The Innocence Archive primarily to *"find an interesting book about wrongful conviction."* They should come to **research Walter McMillian — and thousands of other wrongfully convicted people, past and present, in the US and worldwide** — finding their case facts, current legal posture, systemic contributing factors, advocacy organizations, breaking court updates, *and* every published book, film, documentary, and podcast transcript about them in one living dossier.

### Old vs. New Positioning

| Dimension | Initial Scope (Media-First) | Expanded Nonprofit Scope (Person / Case-First Hub) |
| :--- | :--- | :--- |
| **Primary Unit of the Site** | `MediaWork` (Books, Films, Podcasts) | **`Individual` & Case Dossier** (with all media, orgs, factors, and news orbiting the person) |
| **Case Lifecycle Covered** | Primarily completed US exonerations (NRE / Wikipedia) | **Past & Present:** Formal exonerations + Alford/clemency releases + **active/pending innocence claims** (`STRONG_NEW_EVIDENCE`, `CREDIBLE_CLAIM`) |
| **Geographic Scope** | United States only | **US & International** (all 50 states, D.C./Federal, Canada, UK, Australia, Europe, Asia, etc. via `caseLocationCountry`) |
| **Role of News** | Secondary feed (6 national outlets) | **Central Wrongful-Conviction Legal Ticker** tracking state-by-state orgs, local courthouse rulings, hearings, setbacks, and calls to action |
| **Role of Media** | Top-level browsing destination | **360° Research Layer** attached to each person's dossier (including verbatim searchable podcast transcripts) + standalone discovery |
| **Community Role** | Read-only visitors | **Participatory Hub:** Attorneys, state/international Innocence orgs, families, journalists, and researchers submit case updates, new claims, and corrections |

---

## 2. Pillar 1: Central Legal Updates & Case News Aggregator

No existing public website aggregates case-level wrongful conviction legal updates across jurisdictions:
- **NRE** only publishes *after* a formal US exoneration is finalized.
- **Innocence Project** covers only its own clients.
- **~70 State, Regional & International Innocence Network Organizations** post updates on separate sites, and most breaking evidentiary hearings, DNA orders, Conviction Integrity Unit (CIU) motions, and appellate setbacks break in **local courthouse newspapers**.

### Architecture: 4-Tier Ingestion Funnel (Built on `server/routes/news.js`)

IA already runs a daily 6:00 AM sync (`.github/workflows/daily-news-sync.yml` → `POST /api/news/admin/sources/sync-all`) supporting RSS, Atom, and WordPress REST JSON (`/wp-json/wp/v2/posts`). We expand this into four source tiers:

1. **Tier A — State, Regional & International Innocence Organization Feeds (~50–70 sources)**
   - Seed active RSS / WP-JSON feeds for Innocence Network members across US states (Midwest Innocence Project, Ohio Innocence Project, California Innocence Project, Northern California Innocence Project, Exoneration Project, Centurion, New England Innocence Project, Georgia Innocence Project, Texas Innocence Network, Wisconsin Innocence Project, etc.) and international counterparts (**Innocence Canada**, **APPEAL [UK]**, **UK Criminal Cases Review Commission [CCRC]**, **Innocence Project London**, **Griffith University Innocence Project [Australia]**, **Taiwan Innocence Project**, **Innocence Project Japan**).
   - Add an optional `organizationId` foreign key on `NewsSource` so every article from an organization's feed automatically links to that `Organization`'s profile page in IA.

2. **Tier B — Standing Google News Boolean Search RSS Feeds (Local Courthouse Coverage)**
   - Google News exposes free RSS feeds for targeted boolean queries (`https://news.google.com/rss/search?q=...`). Configure 6–8 standing search feeds in `NewsSource` (with redirect-URL unwrapping to store canonical publisher URLs):
     - *Vacaturs & Relief:* `"conviction vacated" OR "conviction overturned" OR "exonerated"`
     - *Active Hearings & Testing:* `"evidentiary hearing" ("innocence" OR "wrongful conviction")` and `"post-conviction" "DNA testing"`
     - *Claims & Misconduct:* `"actual innocence" OR "Brady violation" ("new trial" OR "hearing")`
     - *Institutional:* `"Conviction Integrity Unit" OR "Conviction Review Unit"`
     - *International:* `"miscarriage of justice" OR "conviction quashed" OR "unsafe conviction"`

3. **Tier C — Automated "Active Case Watchlist" Polling**
   - Run a scheduled weekly sweep querying news feeds specifically for individuals in IA whose `status` is `CONVICTED` or `CONVICTION_OVERTURNED` (or `isWatchlisted = true` — e.g., high-profile pending hearings, death-row innocence claims, or awaiting retrial/dismissal).
   - Ensures IA never misses a court ruling, execution date, stay, or release on any active case already in the database.

4. **Tier D — Public Case-Update & Tip Submissions**
   - Direct submissions from attorneys, state clinics, families, and researchers (see Pillar 2 below) enter the same `/admin/news` review workflow as `DRAFT` items.

### Daily Gemini AI "Editor Triage & Clustering" Pass

When scaling from 6 feeds to 70+ feeds, raw keyword matching creates two bottlenecks: **false positives** (*"suspect pleads innocent at arraignment"*) and **syndication duplicates** (12 outlets covering the same vacated conviction).

Instead of calling an LLM per article, `sync-all` collects the day's new candidate headlines + snippets and runs **1–2 batched Free Tier Gemini Flash calls** to:

1. **Filter Relevance:** Score and discard routine arraignments, unrelated crime blotter, or generic commentary before they clutter `/admin/news`.
2. **Cluster Multi-Outlet Duplicates:** Group multiple articles covering the same legal event into **one canonical `NewsArticle`** (preferring the primary local paper or Innocence org release as `url`, and storing secondary coverage links in a `relatedUrls` JSON/link list).
3. **Extract Structured Case Metadata:**
   - Subject name(s), city, US state, and **country**
   - Legal stage / `NewsCategory` (`EXONERATION`, `CASE_UPDATE`, `CASE_SETBACK`, `CALL_FOR_ACTION`, `POLICY`, `NEW_MEDIA`)
   - Mentioned Innocence / legal organizations
   - Concise 2-sentence neutral legal summary
4. **Disambiguate & Diff Against Live DB:**
   - Match existing `Individual` records using **name + state/country** (preventing homonym collisions).
   - **Status-Change Alert:** If an existing DB individual is `CONVICTED` and the article reports a vacated conviction, exoneration, or execution date, flag a prominent **`Suggested Status Update`** chip in `/admin/news`.
   - **New Case Discovery:** If the subject is **not yet in IA** (common for active pre-exoneration hearings or international cases), store `extractedCandidateIndividual` JSON on the `DRAFT` article so `/admin/news` offers a **1-click "Create Unverified Individual + Publish Update"** button.

### Case-Centric Public News UX (`/news` & `/profile/:id`)

- **Living Case Timelines on Individual Profiles (`IndividualProfilePage.jsx`):** Display all linked `NewsArticle` milestones chronologically on the person's profile page so visitors can follow the full legal arc from conviction → appellate hearings → relief.
- **Jurisdiction & Legal-Stage Filters (`NewsHubPage.jsx`):** Filter news by **Legal Stage** (*Exonerations*, *Hearings & DNA Orders*, *Setbacks & Execution Watch*, *Urgent Calls for Action*, *Policy*), **US State / Country**, and **Organization**.
- **Outbound Syndication:** Serve a clean public RSS feed (`/api/news/rss.xml`) and optional weekly digest so journalists, researchers, and clinics can subscribe to IA as their morning wrongful-conviction ticker.

---

## 3. Pillar 2: Public Submission & Community Tip Portal (`/submit`)

To become a true community hub — especially for state-level active cases, non-US cases, and overlooked exonerations — researchers, families, defense teams, and Innocence organizations need a structured, trustworthy way to contribute updates without compromising data integrity.

### Four Structured Submission Pathways

Accessible via a top-level **"Submit Update / Case"** button (in site navigation, on `/news`, and pre-filled as **"Submit Update or Correction for [Name]"** on every `IndividualProfilePage.jsx`):

1. **Legal / Case Update on an Existing Person:** Report a new hearing date, DNA order, vacated conviction, release, setback, or urgent call for action (petition / clemency link).
2. **Nominate a Missing Case / Individual:** Submit a wrongfully convicted person not yet in IA — either a missing US/international exoneration or an active post-conviction innocence claim — with required primary source documentation.
3. **Add Missing Media or Primary Document:** Link a book, documentary, podcast episode, court opinion/brief, or verified family/exoneree support fund to an existing profile.
4. **Suggest a Profile Correction:** Flag a date, location, status, co-defendant link, or factual error on any page.

### Guardrails, Schema & `/admin` Moderation Workflow

- **Proposed `PublicSubmission` Model (`server/prisma/schema.prisma`):**
  - `id`, `submissionType` (`CASE_UPDATE` | `NEW_INDIVIDUAL` | `MEDIA_OR_DOCUMENT` | `CORRECTION`)
  - `status` (`PENDING` | `APPROVED` | `REJECTED` | `SPAM`)
  - `targetIndividualId` *(optional FK when submitted from an existing profile)*
  - `subjectName`, `caseLocationState`, `caseLocationCountry`
  - `headlineOrSummary` (text explanation)
  - `primarySourceUrl` *(required for updates, new cases, and media — enforces provenance at the door)*
  - `secondarySourceUrl` *(optional)*
  - `submitterName`, `submitterEmail` *(optional, private to admins)*, `submitterAffiliation` (`INNOCENCE_ORG` | `ATTORNEY` | `FAMILY_OR_EXONEREE` | `JOURNALIST` | `RESEARCHER` | `PUBLIC`)
  - `reviewNotes`, `reviewedById`, `reviewedAt`, `createdAt`
- **Anti-Spam & Safety:** Server-side IP rate-limiting, hidden honeypot field (zero friction for legitimate users), strict URL validation, and zero public visibility until an admin approves.
- **One-Click Admin Promotion (`/admin/submissions` or tab in `/admin/verify`):**
  - *Approve as News Update* → pre-fills & creates a `NewsArticle` linked to the `Individual`.
  - *Approve as New Individual* → creates an `UNVERIFIED` `Individual` + attaches `primarySourceUrl` as an `IndividualSourceLink`.
  - *Mark Resolved / Reject* → logs editorial decision with optional audit note.

---

## 4. Pillar 3: Homepage & Navigation Redesign (Media-Focus → Person/Case-Focus)

### Audit of Current Homepage (`HomePage.jsx` & `HeroSection.jsx`)

Currently, the front page still reflects the earlier media-catalog framing:
- In `HeroSection.jsx`, 3 of the 4 primary quick-browse buttons are **Books**, **Films**, and **Podcasts** (with **no button** to browse **Individuals / Cases** or **Active Claims**).
- Below the fold (`ExploreGrid.jsx`), media works share equal billing with organizations and factors, while geography (US states & international cases) and case statuses (*Exonerated* vs. *Active/Pending Claims* vs. *Urgent Calls for Action*) are not primary entry points.

### Blueprint for the Person-First Homepage

#### A. Hero Section: "Research Any Case — Past or Present"
1. **Headline & Subcopy:** Frame IA immediately as the open research hub for wrongfully convicted individuals and ongoing innocence cases worldwide, backed by live legal updates and every published book, film, and podcast transcript.
2. **Case-First Search Bar:**
   - Placeholder: *"Search 4,200+ wrongfully convicted individuals, active cases, states, countries, or contributing factors..."*
   - Instant typeahead prioritizing **Individuals** (showing Name, Status badge, State/Country, Years) above Media Works and Organizations.
3. **Person-First Quick-Browse Pills (Replacing Books/Films/Podcasts as the 4 primary pills):**
   - **All Individuals & Cases** (`/search?type=INDIVIDUAL`)
   - **Active & Pending Claims** (`/search?type=INDIVIDUAL&status=ACTIVE_CLAIMS`)
   - **Live Legal Updates** (`/news`)
   - **Systemic Causes (16 Factors)** (`/factors` or factor explorer)
   - *Compact secondary strip right underneath:* `Also browse supporting media & orgs: Organizations · Podcasts · Documentaries & Films · Books`
4. **Right Column — "Live Case Developments & Action Watch" Rail:**
   - Keep and sharpen the live news rail in `HeroSection.jsx`: lead with any pinned **`CALL_FOR_ACTION`** (e.g. execution watch / clemency alert), followed by the latest **Exonerations, Hearings & Court Rulings**, each displaying clickable **Individual Profile chips** (`Walter McMillian · Alabama`) so every headline pulls visitors straight into a person's dossier.

#### B. Section 2: Featured 360° Case Dossier Spotlight (`FeaturedStory.jsx` Evolved)
- Instead of just a short bio paragraph, showcase **what makes an IA profile unique** — a complete mini-dossier card for the featured person (or active case):
  - **Core Facts:** Name, Jurisdiction (City, State/Country), Conviction → Exoneration/Current Status, Years Lost, Claim-Strength / Verification badge.
  - **Systemic Causes:** Clickable badges for the case's `ContributingFactor` codes.
  - **Advocacy & Legal Representation:** Linked `Organization`(s).
  - **Connected Coverage & Updates right inside the card:** *"Covered in: 1 Book · 2 Documentaries · 1 Podcast Transcript · 3 Legal Updates"* — visually demonstrating how IA ties all published media and news back to the human being.

#### C. Section 3: Research & Discovery Grid (Case-First `ExploreGrid.jsx`)
Organize discovery around how researchers, journalists, students, and advocates investigate wrongful convictions:
1. **Browse by Case Status & Geography:** Quick filters for *Formally Exonerated*, *Alford Plea / Clemency Releases*, *Active & Pending Innocence Claims*, *US States*, and *International Cases*.
2. **Browse by Systemic Contributing Factors:** Visual breakdown of the 16 standardized causes (Official Misconduct, False Confessions, Mistaken Eyewitness ID, False/Misleading Forensics, Perjury, etc.) with live case counts.
3. **Innocence & Advocacy Organizations Directory:** Find state, regional, and international Innocence Projects, CIUs, and post-exoneration support groups — showing the cases and recent news linked to each org.
4. **Supporting Media Library:** Browse the books, documentaries, and transcribed podcast episodes that document these cases.

#### D. Section 4: Dual Participation Callout (*Stories Yet to Be Told* + *Submit a Case or Update*)
Pair the existing **Stories Yet to Be Told** banner (inviting journalists, podcasters, and filmmakers to cover underpublicized exonerees) side-by-side with a **Contribute to the Archive** card inviting attorneys, clinics, families, and researchers to **Submit a Case Update, Active Claim, or Correction** (`/submit`).

---

## 5. Pillar 4: Ecosystem Synergy (*The Marshall Project*) & AI-for-Good Grant Strategy

### A. Two-Way Research & Collaboration with *The Marshall Project*

*The Marshall Project* is already one of IA's 6 initial RSS feeds (`recent.rss`), and deeper alignment offers clear mutual value because our data models are complementary rather than overlapping:

1. **Where *The Marshall Project* Can Strengthen IA:**
   - ***The Record* (`themarshallproject.org/records`):** Beyond their original investigations, *The Record* curates external local criminal-justice journalism across thousands of topic tags (including *Wrongful Convictions*, *Exonerations*, *Prosecutorial Misconduct*, *False Confessions*, *Forensic Science*, and *Compensation Laws*). Auditing how *The Record* categorizes and surfaces local reporting — and checking whether topic-specific feeds or archives can backfill case links in IA — can accelerate our historical news coverage.
   - **Open Datasets, Notebooks & *Testify* Methodology:** *The Marshall Project* regularly open-sources court-record methodologies, Observable notebooks, and *Investigate This!* reporting toolkits (such as tracking court outcomes and official patterns across local newsrooms in Cleveland, Jackson, and St. Louis) that can inform IA's systemic-factor and jurisdiction analytics.

2. **Where IA Can Be Valuable to *The Marshall Project* (and Partner Newsrooms):**
   - **Structured Relational Case Dossiers (vs. Topic Link Lists):** *The Record* indexes articles by topic tag chronologically, whereas IA links **Person (`Individual`) ↔ Officials/Witnesses (`InvolvedPerson`: detectives, prosecutors, judges, informants) ↔ `Organization` ↔ 16 Standardized `ContributingFactor` Codes ↔ Active Legal Status**. Reporters investigating a jurisdiction, forensic method, or recurring official can immediately see connected cases across decades.
   - **Searchable Full-Text Verbatim Podcast & Audio Transcripts:** IA transcribes and structures hundreds of hours of long-form interviews with exonerees, incarcerated claimants, and defense attorneys — primary first-person quotes and case leads that are largely invisible to standard text search engines.
   - ***"Stories Yet to Be Told"* & Read-Only Researcher API:** IA maintains a ready-made index of thousands of wrongfully convicted individuals with zero major media coverage, plus active state-level claims, serving as an open story-discovery tool for investigative desks and local partner newsrooms.

### B. AI-for-Good Foundations, In-Kind Cloud Credits & Grant Strategy

IA's combination of **open-source MIT software + "Data as a Public Good" + transparent, human-verified (`UNVERIFIED` → `VERIFIED`) AI pipelines for criminal justice** aligns directly with major philanthropic priorities.

#### Tier 1: In-Kind Nonprofit Cloud & AI API Credits (Fastest Path to Remove Quota Caps)
*Requires 501(c)(3) determination or a 501(c)(3) fiscal sponsor (e.g., Open Collective Foundation alternatives, Tides, Players Philanthropy Fund, or civic-tech fiscal sponsors).*
- **Google for Nonprofits & Google Cloud Nonprofit Credits / Google.org AI Opportunity:** Unlocks Paid-Tier Gemini API / Vertex AI capacity on grant credits so IA can scale multi-series podcast audio transcription and daily grounded news triage without Free Tier daily request caps.
- **Anthropic, OpenAI, Microsoft Azure & AWS Nonprofit Credit Programs** + **GitHub for Nonprofits**.

#### Tier 2: AI-for-Good & Public-Interest Data Foundations
- **Patrick J. McGovern Foundation (*Data as a Public Good* & *AI & Society*):** Explicitly funds nonprofits building open-data infrastructure and ethical AI tools that expose systemic criminal-justice inequities.
- **Google.org (*AI for Social Good* / *Generative AI Accelerator*):** Multi-year funding + pro-bono engineering fellowships for nonprofits applying generative AI with rigorous human-in-the-loop safeguards.
- **Fast Forward (Tech Nonprofit Accelerator & Grantmaker):** Dedicated specifically to early-stage 501(c)(3) tech nonprofits building open software products for social and justice impact.
- **Mozilla Foundation (*Data Futures Lab* / Trustworthy Public-Interest AI):** Supports transparent, community-accountable datasets and open AI tooling.

#### Tier 3: Journalism, Open Civic Data & Criminal-Justice Reform Funders
- **Knight Foundation:** Funds open civic data and tools that empower local accountability journalism and newsroom collaborations.
- **Arnold Ventures & MacArthur Foundation:** Fund rigorous, evidence-based criminal-justice data infrastructure and systemic reform research.

#### Grant-Readiness Checklist
1. **Legal / Fiscal Vehicle:** Confirm 501(c)(3) incorporation timeline or onboard with an aligned fiscal sponsor so IA can immediately accept tax-deductible grants and nonprofit cloud/API credits.
2. **Published Impact & Audit Scorecard:** Surface live public metrics (total verified case dossiers, active claims tracked, hours of searchable transcripts, state/international feeds monitored, and % human-verified records).
3. **Documented Responsible-AI & Provenance Charter:** Package IA's existing 4-stage curation model ([DATA_WORKFLOW.md](../DATA_WORKFLOW.md)) and mandatory human review ([mission_statement.md](../mission_statement.md)) into a concise 2-page grant brief / pitch deck.

---

## 6. Phased Implementation Roadmap

To deliver this transformation smoothly on top of the existing database rebuild:

- **Phase 1 — Mission Alignment & News Funnel Expansion:**
  - Adopt updated [mission_statement.md](../mission_statement.md) and editorial criteria for `InnocenceClaimStrength` + international (`caseLocationCountry`) cases.
  - Expand `NewsSource` from 6 national feeds to ~30–50 state & international Innocence Network feeds + 6–8 Google News boolean search RSS feeds (with Google News URL unwrapping and `organizationId` linking).
  - Add US State / Country and Legal-Stage filters to `NewsHubPage.jsx` and chronological Case Update timelines to `IndividualProfilePage.jsx`.

- **Phase 2 — AI News Editor Triage, Clustering & Status-Diff Workflow:**
  - Add the daily batched Gemini Flash triage pass to `POST /api/news/admin/sources/sync-all` to drop non-wrongful-conviction noise, cluster multi-outlet duplicate stories, disambiguate homonyms by jurisdiction, and extract candidate new individuals + status changes.
  - Add 1-click *"Update Individual Status"* and *"Create Unverified Individual + Link Update"* actions in `AdminNewsPage.jsx`, plus outbound `/api/news/rss.xml`.

- **Phase 3 — Public Submission & Case-Tip Portal (`/submit`):**
  - Add `PublicSubmission` model + rate-limited `POST /api/submissions` endpoint + `/submit` UI (and pre-filled *"Submit Update / Correction"* button on every `IndividualProfilePage.jsx`).
  - Build `/admin` moderation queue with 1-click promotion to `DRAFT` `NewsArticle` or `UNVERIFIED` `Individual`.

- **Phase 4 — Person-First Homepage & Navigation Redesign + Active Case Watchlist:**
  - Redesign `HeroSection.jsx`, `HomePage.jsx`, `FeaturedStory.jsx`, and `ExploreGrid.jsx` around individuals, active claims, jurisdictions, systemic causes, and 360° case dossiers (moving Books/Films/Podcasts to supporting research navigation).
  - Enable automated weekly watchlist news polling for `CONVICTED` / active-claim individuals in the database.
