# The Innocence Archive

**Live Site:** [innocencearchive.org](https://innocencearchive.org)

The Innocence Archive is an open nonprofit case hub, legal-update aggregator, and media archive documenting wrongfully convicted individuals — past and present, in the United States and worldwide — connecting each person's case history with ongoing court developments, systemic contributing factors, advocacy organizations, books, films, documentaries, and podcast transcripts.

See [mission_statement.md](mission_statement.md) for our nonprofit mission and [docs/CASE_HUB_STRATEGY.md](docs/CASE_HUB_STRATEGY.md) for the Case Hub, News Aggregator, Public Submissions, and Homepage architecture.

## Architecture

```
innocence-archive/
├── newclient/                  # React + Vite + Tailwind CSS frontend
│   └── src/
│       ├── pages/              # Public pages & /admin curation workflow
│       └── components/         # Reusable UI, navigation, profile & media views
├── server/                     # Express + Prisma + PostgreSQL REST API
│   ├── prisma/                 # Schema, migrations, and reference seed scripts
│   └── routes/                 # Public read APIs + authenticated /api/admin routes
├── scripts/
│   └── podcast_pipeline/       # Automated RSS + Gemini podcast episode extractor
├── .github/workflows/          # Scheduled daily news RSS/WP-JSON sync
└── docs/                       # Editorial notes, research leads, and staging notes
```

## Key Features

- **Public Archive**: Browse and search wrongfully convicted individuals, contributing factors, organizations, books, films/series, podcasts, recent news, and *Stories Yet to Be Told*.
- **On-Site Admin Curation (`/admin`)**:
  - **1. Ingest**: CSV/JSON staging & deduplication queue (`/admin/import`), TMDB Film & TV importer + discovery (`/admin/film/add`), Google Books / Open Library book importer + discovery (`/admin/book/add`), Podcast Pipeline Monitor (`/admin/podcasts`), and News & RSS Feed Manager (`/admin/news`).
  - **2. Verify**: Unified Validation Queue (`/admin/verify`) with full inline record inspector and live search.
  - **3. Audit**: Data Health & Audit Dashboard (`/admin/audit`) with duplicate individual merger and NRE license visibility sync, plus Import Batch History & Rollback (`/admin/batches`).
  - **4. Configure**: Homepage featured curation (`/adminsettings`) and Source Provenance catalog.
- **Automated Content Pipelines**:
  - **Daily News Sync**: GitHub Actions workflow (`.github/workflows/daily-news-sync.yml`) triggers `POST /api/news/admin/sources/sync-all` daily to pull and filter wrongful-conviction stories from Innocence Project (WP-JSON), DPIC, EJI, The Marshall Project, The Appeal, and Bolts.
  - **Podcast Capture**: `scripts/podcast_pipeline/daily_capture.py` checks configured RSS feeds, extracts structured case/entity metadata with Gemini, and uploads verified JSON payloads to `/api/admin/podcast-ingest`.

## Local Development

### Backend (`server/`)
```bash
cd server
npm install
npx prisma generate
node server.js
```
Required environment variables in `server/.env`:
- `DATABASE_URL` — PostgreSQL connection string
- `JWT_SECRET` — Secret for admin authentication tokens
- `TMDB_API_KEY` — TMDB API key (for film/TV search & discovery)
- `GOOGLE_BOOKS_API_KEY` *(optional)* — Google Books API key (automatically falls back to Open Library if unset or rate-limited)
- `PODCAST_INGEST_KEY` — Shared secret for automated podcast & news sync endpoints
- `CORS_ALLOWED_ORIGINS` *(optional)* — Comma-separated list of additional allowed browser origins

### Frontend (`newclient/`)
```bash
cd newclient
npm install
npm run dev
```

## AI Assistance & Editorial Verification

AI tools assist with data normalization, podcast summarization, and development, but **all AI-assisted records enter as `UNVERIFIED` or `DRAFT`** and require human review before publication.

## License

Licensed under the MIT License. See [LICENSE](LICENSE) for details.
