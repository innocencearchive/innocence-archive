# Innocence Archive — Project Roadmap & To-Do List

> **Nonprofit Vision (`mission_statement.md` & `docs/CASE_HUB_STRATEGY.md`):** The Innocence Archive is evolving from a media-first index into a **person-first living case hub** for wrongfully convicted individuals — **past and present, in the US and worldwide** — uniting each person's case history, ongoing legal updates, systemic contributing factors, advocacy organizations, and all published books, films, documentaries, and podcast transcripts in one dossier.
> **Current Phase:** Core site features and `/admin` foundation are built. Next major product evolution is expanding the Legal Updates & Case News Hub, launching moderated Public Submissions, and redesigning the Homepage around individuals and cases.
> **Guiding Principle:** Build safe, repeatable validation and ingestion workflows directly into the on-site `/admin` tools so all automated feeds, AI extractions, and public submissions pass through human verification (`UNVERIFIED` / `DRAFT` → `VERIFIED` / `PUBLISHED`) with clear primary-source provenance.

---

## Priority 1: On-Site Admin & Safe Data Workflow Tools
*Build the guardrails and admin workflows first so rebuilding and expanding the database is repeatable and safe.*

- [x] **Import Staging & Validation Queue (`/admin/import`)**: Build an intermediate staging/review workflow between scraped/batch data (NRE, Innocence Project news, CSV/JSON imports, podcast pipeline) and live publishing:
  - [x] Preview incoming records and flag potential duplicates / fuzzy name matches against existing DB entries before inserting.
  - [x] Validate and map controlled fields (e.g., 16-item `ContributingFactorCode` enum, `IndividualStatus`, `claimStrength`, `OrganizationType`, 45 canonical `CrimeCategory` values).
  - [x] Require or attach primary source provenance (`InformationSource` / `IndividualSourceLink`) during review.
  - [x] Approve, edit, or reject staged records cleanly into the live tables via `VerificationStatus` (`UNVERIFIED` → `IN_REVIEW` → `VERIFIED` / `DISPUTED`), plus one-click Core Lookup Table initialization (`ContributingFactor`, `CrimeCategory`, `InformationSource`).
- [x] **Finish On-Site Film Admin Tool (`AdminFilmPage.jsx`)**:
  - [x] Wire real `POST` / `PUT` calls to `/api/admin/mediaworks` (replaced simulated saves).
  - [x] Load existing film data from the DB when opening `/admin/film/edit/:id`.
  - [x] Persist `StreamingProvider` entries alongside `MediaWork`.
- [x] **Source Provenance & Cross-Linking in Admin CRUD**: Added `Information Sources` management (`/admin/manage/informationsources`), inline Primary Source Links inside the Individual edit modal, and multi-select relation pickers (Contributing Factors, Organizations, Groups, Featured Individuals) on Individuals and Media Items.
- [x] **Unified Validation Queue, Data Health Audit, Batch Rollback & Podcast Monitor**: Added `/admin/verify`, `/admin/audit` (with safe transactional Duplicate Individual Merger), `/admin/batches` (bulk-verify & rollback), `/admin/podcasts`, and a reworked 4-stage workflow navigation bar (`1. Ingest → 2. Verify → 3. Audit → 4. Configure`).

---

## Priority 2: Database Rebuild & Ordered Seeding
*Carefully repopulate the wiped database in a controlled sequence, validating data and source links at each step.*

### Step 0: Pre-Seed Preparation
- [ ] **Audit legacy seed scripts against current Prisma schema**: Update scripts in `server/prisma/seed_files/` for recent migrations (`ContributingFactorCode` 16-item enum, `VerificationStatus`, `claimStrength`, etc.) so all seeded records enter with accurate status (`UNVERIFIED` or `VERIFIED` by source tier) and proper source links.
- [ ] **Seed core reference/lookup tables**: Confirm `ContributingFactor` (16 canonical codes), `CrimeCategory`, and `InformationSource` records are initialized first.

### Ordered Seeding Sequence (`server/prisma/seed_files/`)
*Run and validate each step before moving to the next:*
- [ ] **1. National Registry of Exonerations** — `1seedNRE.js` (`exoneration_list_detailed.csv`)
- [ ] **2. Wikipedia Wrongful Convictions** — `2seedWikipedia.js` (`wrongful_convictions_summarized.csv`)
- [ ] **3. Individual Groups** — `3groupseed.js` (`longgroup.csv`)
- [ ] **4. Connected Convictions / Relationships** — `4relationshipseed.js` (`connected_convictions_long_format.csv`)
- [ ] **5. Podcasts** — `5seedPodcasts.js` (`seed_files/podcasts/`) *(resolve `OrganizationType` mapping TODO)*
- [ ] **6. Books** — `6seedBooks.js` (`seed_files/books/`) *(resolve `OrganizationType` & `crimeCategory` TODOs)*
- [ ] **7. Films & Documentaries** — `7seedFilms.js` (`seed_files/films/`)
- [ ] **8. Film Metadata & Streaming Enhancement** — `8film_enhance.js` (`tmdb_data.csv`)
- [ ] **9. Innocence Project News** — `9news_seed.js` (`innocenceproject_news_processed.csv`) *(review & resolve `unmatched_names_from_log.txt`)*
- [ ] **10. Book Metadata Enhancement** — `10books_enhanced.js` (`bookdata_enhanced.csv`)

### Post-Seed Validation & Missing Core Data
- [ ] **Organizations Data**: Import and verify researched organizations from `docs/organizations/` (not covered by scripts 1–10).
- [ ] **Audit & Cross-Reference**: Spot-check links between Individuals, MediaWorks/MediaItems, Organizations, and ContributingFactors in `/admin`.
- [ ] **Configure Homepage Featured Content**: Set featured individual, media, organization, and factors in `/adminsettings`.

---

## Priority 3: Evolution to Living Case Hub (Legal News Aggregator, Public Submissions & Person-First Homepage)
*Full strategy & architecture blueprint: [`docs/CASE_HUB_STRATEGY.md`](docs/CASE_HUB_STRATEGY.md) · Mission: [`mission_statement.md`](mission_statement.md)*

### Phase 1: 4-Tier Legal News Funnel & Case Timelines
- [ ] **Expand `NewsSource` to State & International Innocence Network (~50–70 orgs)**: Seed RSS / WP-JSON feeds for US state/regional Innocence Projects and international organizations (Innocence Canada, APPEAL/UK CCRC, Griffith Innocence Project, etc.), with an optional `organizationId` link on `NewsSource`.
- [ ] **Add Standing Google News Boolean Search RSS Feeds**: Configure 6–8 targeted search feeds (`"conviction vacated"`, `"evidentiary hearing" "innocence"`, `"post-conviction" "DNA testing"`, `"Conviction Integrity Unit"`, `"miscarriage of justice" OR "conviction quashed"`) with redirect-URL unwrapping to catch local courthouse reporting.
- [ ] **Jurisdiction Filters & Living Case Timelines**: Add US State / Country and Legal-Stage filters to `NewsHubPage.jsx` (`/news`), and display chronological linked `NewsArticle` legal milestones directly on `IndividualProfilePage.jsx` (`/profile/:id`).

### Phase 2: Daily Gemini AI News Triage, Story Clustering & Status-Diff Workflow
- [ ] **Batched AI Editor Triage in `sync-all` (`server/routes/news.js`)**: Run 1–2 daily Free Tier Gemini Flash calls over newly fetched RSS candidates to drop non-wrongful-conviction noise, cluster multi-outlet syndicated articles into one canonical event, and disambiguate homonyms using state/country.
- [ ] **One-Click Case Actions in `AdminNewsPage.jsx`**:
  - [ ] Flag **"Suggested Status Update"** badges when news indicates an existing `CONVICTED` individual's conviction was overturned, vacated, or hit an appellate/execution setback.
  - [ ] Add a 1-click **"Create Unverified Individual + Link Update"** button for breaking active claims or international cases not yet in the `individuals` table.
- [ ] **Outbound Syndication**: Publish `/api/news/rss.xml` so journalists, clinics, and researchers can subscribe to IA's curated wrongful-conviction ticker.

### Phase 3: Public Submission & Community Tip Portal (`/submit`)
- [ ] **Schema & Spam-Safe API**: Add `PublicSubmission` model (`server/prisma/schema.prisma`) and rate-limited `POST /api/submissions` endpoint requiring primary source provenance (`primarySourceUrl`) and submitter affiliation tag.
- [ ] **Public Submission UI (`/submit` & Profile Actions)**: Build a clean public form (plus pre-filled *"Submit Update or Correction"* triggers on `IndividualProfilePage.jsx` and `PageNavigationButtons.jsx`) supporting 4 pathways: *Legal/Case Update*, *New Case/Individual Nomination*, *Missing Media or Document*, and *Profile Correction*.
- [ ] **Admin Moderation Queue**: Review pending submissions in `/admin` with 1-click promotion into a `DRAFT` `NewsArticle` or `UNVERIFIED` `Individual`.

### Phase 4: Person-First Homepage Redesign & Active Case Watchlist
- [ ] **Reframe Hero & Primary Navigation (`HeroSection.jsx` & `HomePage.jsx`)**: Shift primary entry points from media categories (`Books / Films / Podcasts`) to **person- and case-first research** (*All Individuals & Cases*, *Active & Pending Claims*, *Live Legal Updates*, *Systemic Causes*, *By State & Country*), positioning media collections as supporting 360° case resources.
- [ ] **360° Case Dossier Spotlight (`FeaturedStory.jsx` & `ExploreGrid.jsx`)**: Showcase a complete person-centered dossier preview on the homepage (case facts, status/claim strength, contributing factors, advocacy org, latest legal update, and connected books/films/podcast transcripts) alongside a dual *"Stories Yet to Be Told"* + *"Submit a Case or Update"* callout.
- [ ] **Automated Active Case Watchlist**: Add scheduled weekly news polling specifically for `CONVICTED` / pending-claim individuals in the database so rulings and hearing updates are never missed.

### Phase 5: Ecosystem Partnerships (*The Marshall Project*) & AI-for-Good Grant Strategy
- [ ] **Deep-Dive Research on *The Marshall Project* Synergy**:
  - [ ] Audit *The Marshall Project*'s ***The Record*** tags (*Wrongful Convictions*, *Exonerations*, *Prosecutorial Misconduct*, *False Confessions*, *Compensation*), open datasets/Observable notebooks, and local newsroom toolkits (*Investigate This!* / *Testify*) for feed/backfill integration into IA.
  - [ ] Document and package IA's reciprocal value for *The Marshall Project* and investigative reporters (relational `Individual` ↔ `InvolvedPerson` official/witness cross-case graph, searchable verbatim podcast/interview transcripts, *"Stories Yet to Be Told"* lead index, and read-only Researcher API) ahead of partnership outreach.
- [ ] **Nonprofit Infrastructure, Cloud Credits & AI-for-Good Grant Pipeline**:
  - [ ] Establish **501(c)(3) status or fiscal sponsorship** to unlock tax-deductible grants and nonprofit cloud/API programs.
  - [ ] Apply for **in-kind AI & cloud credits** (*Google for Nonprofits / Google Cloud*, *Anthropic*, *OpenAI*, *Microsoft/AWS*, *GitHub for Nonprofits*) to remove Free Tier daily API quota caps on multi-series transcription and daily news triage.
  - [ ] Research eligibility, cycles, and LOI requirements — and prepare a 2-page grant brief highlighting IA's open-data + human-verified AI workflow — for **Patrick J. McGovern Foundation** (*Data as a Public Good* / *AI & Society*), **Google.org** (*AI for Social Good*), **Fast Forward** (tech nonprofit accelerator), **Mozilla Foundation**, **Knight Foundation**, and **Arnold Ventures**.

---

## Priority 4: Ongoing Research & Content Expansion (Via `/admin`)
*Grow and cross-link the archive across historical exonerations, active claims, international cases, and supporting media.*

- [ ] **Spring 2025 → Nov 2026 Source Gap Analysis & Delta Sync**: Compare original Spring 2025 snapshots against current live sources to capture ~18 months of new exonerations, updates, and news:
  - [ ] **National Registry of Exonerations (NRE):** Diff fresh NRE export/listing against `nre_v2/all_nre_individuals_bundle.json` (4,084 individuals) to stage all 2025–2026 additions and updated case fields into `/admin/import`.
  - [ ] **Wikipedia (`List of wrongful convictions in the United States`):** Fetch current Wikipedia table via MediaWiki API and diff against `wikipedia_v2/all_wikipedia_individuals_bundle.json` (339 entries) to capture newly added cases and changed exoneration statuses.
  - [ ] **Innocence Project News & Cases:** Backfill the Spring 2025 → Nov 2026 gap via the Innocence Project WordPress REST API (`/wp-json/wp/v2/news` or paginated RSS) so every article between the 2025 CSV cutoff and the latest live RSS feed is captured and linked.
- [ ] **Podcasts — Full Episode Backfill & Weekly Update Cadence**:
  - [ ] **Backfill *Wrongful Conviction* episodes**: Continue off-peak sweeps via `scripts/podcast_pipeline/daily_capture.py` until the full archive is ingested (174 episodes live so far: `#601` down through `#429`; next up `#428`) and work through flagged repairs in [`docs/media/podcasts/podcast_repairs_needed.md`](docs/media/podcasts/podcast_repairs_needed.md).
  - [ ] **Backfill episodes for every other podcast series in DB**: Add RSS feeds to `scripts/podcast_pipeline/feeds.json` and ingest episode-level summaries & individual links for *Undisclosed*, *In the Dark*, *Bone Valley*, *Proof*, *Truth & Justice*, and all other tracked series.
  - [ ] **Weekly multi-series podcast update**: Run a weekly episode capture sweep (automated or scheduled) across all active podcast series so newly released episodes are captured automatically.
  - [ ] Review and verify staged episodes in `/admin/podcasts` and `/admin/verify`, and periodically check `docs/media/podcasts/future_research_promos.md` for new media leads.
  - [ ] Evaluate and add leads from `docs/media/new podcasts.txt` (*Dead Man Talking*, *Exoneration Nation*, *If Emmett Was Alive Today*, *Murderville* S2) via `/admin/podcasts`.
- [ ] **Ongoing Curation Cadence (Weekly / Monthly / Quarterly)**:
  - [ ] **Weekly**: Review `DRAFT` news stories on `/admin/news` (auto-pulled daily by GitHub Actions) & incoming public submissions, publish relevant case updates, and pin urgent Calls for Action to the homepage.
  - [ ] **Weekly**: Run the multi-series podcast capture update and verify newly staged episodes.
  - [ ] **Monthly**: Run **Discover New Releases** (`/admin/film/add`), **Discover New Books** (`/admin/book/add`), and **Discover New Podcasts** (`/admin/podcasts`) to catch newly released media.
  - [ ] **Quarterly**: Run NRE & Wikipedia delta syncs to capture new exonerations and updated case statuses.
- [ ] **Films, Documentaries & Video Media**:
  - [ ] Review and add leads from `docs/media/new_films.txt` (TCADP list, NYT videos, TED talks) via `/admin/film/add`.
  - [x] **YouTube Data API v3 Integration (`YOUTUBE_API_KEY`)**: Added YouTube URL lookup, search, discovery, Not Relevant dismissal, and embedded player support in `/admin/film/add` and `FilmPage.jsx`.
- [ ] **Organizations & Conviction Integrity Units (CIUs)**:
  - [ ] Verify, seed into the `Organization` table, and decide whether/how to list entries from [`docs/organizations/comprehensive_innocence_organizations_and_cius.md`](docs/organizations/comprehensive_innocence_organizations_and_cius.md) (US state & national Innocence Projects, ministries/non-network legal orgs, law school clinics, international projects, and DA/AG Conviction Integrity Units) on a dedicated public directory/resource page.
  - [ ] Review remaining files in `docs/organizations/` for gaps across post-exoneration support and policy reform organizations, and add via `/admin`.
- [ ] **Expanded Individuals (Active Claims & International Cases)**:
  - [ ] Document clear editorial criteria for `InnocenceClaimStrength` tiers (`OFFICIAL_RELIEF_NO_EXONERATION`, `STRONG_NEW_EVIDENCE`, `CREDIBLE_CLAIM`) and international miscarriages of justice (`caseLocationCountry`).
  - [ ] Begin adding and verifying active/strong-claim and international cases via `/admin`.
- [ ] **Academic & Legal Publications**:
  - [ ] Define scope and level of detail for academic/legal research (`docs/media/print/`) and add entries via `/admin`.

---

## Priority 5: Finish Remaining App Placeholders & UI Polish
*Close out the remaining stubbed views and placeholder links in the live app.*

- [x] **Real Recent Updates Feed (`server/routes/updates.js`)**: Replaced the hardcoded 2025 mock updates with live Prisma queries across published individuals, media works, podcast episodes, and organizations.
- [x] **Involved Person Profile (`OtherIndividualProfilePage.jsx`)**: Derived real deduplicated `otherSources` and `relatedPeople` from `involvedCases` and `mediaItemMentions`.
- [ ] **Footer Pages (`Footer.jsx`)**: Replace dead `#` links with real content/routes for **About** (drawing from updated `mission_statement.md`), **Contact / Submit Update**, **Privacy Policy**, and **License (MIT)**.
- [x] **Component Polish**:
  - [x] `KeyInfo.jsx` — link each contributing factor badge to its `/factor/:id` page (+ `timeServed` fallback).
  - [x] `LearnMoreGrid.jsx` — finalize categorization for `ARTICLE` / `OTHER` media item types.
  - [x] `RelatedWrongfullyConvictedList.jsx` — display relationship type labels.
  - [x] `BookPurchaseInfo.jsx` — refine Amazon purchase link handling and add Google Play Books link.

---

## Priority 6: Security & Repo Housekeeping
*Quick technical cleanup items.*

- [x] **Restrict CORS for production (`server/server.js`)**: Replaced open `app.use(cors())` with an explicit allowed-origins list (extensible via `CORS_ALLOWED_ORIGINS`) and disabled `x-powered-by`.
- [x] **Remove stray root file**: Deleted accidental git log dump `dfsdf` at repo root.
- [x] **Fix duplicate route (`newclient/src/App.jsx`)**: Remove the duplicate `<Route path="/login" ... />` entry.
- [x] **Clean up obsolete code/docs**:
  - [x] Removed unused `newclient/src/components/MockData.jsx`.
  - [x] Cleaned up outdated `TODO: Add POST/PUT/DELETE` comments in public `server/routes/*.js` files (superseded by `/api/admin`).
  - [x] Replaced outdated `README.txt` with current `README.md` reflecting `newclient/`, `server/`, and `scripts/podcast_pipeline/`.
- [ ] **Review `gemini-3.5-flash-lite` fallback in `server/routes/adminTools.js`**: Evaluate whether to keep or remove `gemini-3.5-flash-lite` as the 3rd fallback model on `POST /api/admin/tools/individuals/:id/draft-story` (removed from `scripts/podcast_pipeline/daily_capture.py` after dry-run testing showed runaway JSON loops and name/transcript accuracy issues on long podcast audio).

---

## Later / Future Roadmap
*Features to revisit once the Case Hub, Legal News Aggregator, and Public Submission workflows are live.*

- [ ] **Data Visualizations & Analytics**: Interactive maps (US & worldwide), timeline charts, and systemic contributing-factor breakdowns (replacing the early prototypes in `docs/website planning/`).
- [ ] **Enhanced Multi-Facet Search**: Cross-filtering simultaneously across individuals, claim strength, jurisdictions, organizations, media formats, and contributing factors.
- [ ] **Public / Researcher API**: Documented read-only API endpoints for journalists, clinics, and academic researchers.
- [ ] **Community Outreach & Digest**:
  - [ ] Weekly email / newsletter digest powered by the curated Case Updates Hub.
  - [ ] Direct partner outreach to state and international Innocence Network organizations and investigative newsrooms (building on Phase 5 *Marshall Project* research).
