# Automated Podcast Capture Pipeline

Checks `feeds.json` for new episodes, downloads the MP3 temporarily, uploads it to the Gemini File API, transcribes + extracts structured database records in one shot using `gemini-3.8-flash`, deletes the temporary MP3, and stages the result as `UNVERIFIED` in your database via `POST /api/admin/podcast-ingest`.

## Setup (Home PC)

1. Install dependencies:
   ```powershell
   cd scripts\podcast_pipeline
   pip install -r requirements.txt
   ```
2. Copy `.env.example` to `.env` and fill in:
   - `GEMINI_API_KEY`
   - `API_BASE_URL` (e.g. `https://innocence-archive-api.onrender.com/api`)
   - `PODCAST_INGEST_KEY` (must match `PODCAST_INGEST_KEY` in Render's `innocence-archive-api` environment variables)
3. Update `feeds.json` with the RSS URLs you want to monitor (`"active": true`).
4. Test with a dry run (writes JSON to `staged/` without touching the database):
   ```powershell
   python daily_capture.py --dry-run --limit 1
   ```
5. Run live:
   ```powershell
   python daily_capture.py --limit 3
   ```

## Daily Schedule (Windows Task Scheduler)

1. Open **Task Scheduler** → **Create Basic Task** (or update your existing nightly task) → **Daily at 10:00 PM**.
2. Action: **Start a program**
   - Program/script: `C:\path\to\innocence-archive\scripts\podcast_pipeline\run_daily.bat`
   - Start in: `C:\path\to\innocence-archive\scripts\podcast_pipeline`
3. **Built-in 30-Minute Wave Retries:**
   - If Gemini hits transient `503` overload (2 consecutive episodes) or a temporary network drop, `daily_capture.py` automatically pauses **30 minutes** and retries up to **4 additional waves** (5 waves total, stopping before the **2:00 AM** pre-reset cutoff so retries stay inside tonight's Midnight PT / 3:00 AM ET quota bucket).
   - Once all models hit their daily `429` quota cap (`quota_exhausted`), `--limit` is reached, or all feeds are `up_to_date`, the script exits immediately without further retries.
   - Optional CLI/env overrides: `--max-retries 4` (`DAILY_CAPTURE_MAX_RETRIES`), `--retry-wait-minutes 30` (`DAILY_CAPTURE_RETRY_MINUTES`), `--cutoff-hour 2` (`DAILY_CAPTURE_CUTOFF_HOUR`).
4. Review run heartbeats and newly staged episodes in `/admin/podcasts`.
