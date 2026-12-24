"""
Daily Podcast Capture Pipeline for Innocence Archive.

Checks RSS feeds in feeds.json for new episodes, downloads each new MP3 to a
temporary file, uploads it to the Gemini File API, asks gemini-3.8-flash to
transcribe and extract structured database fields in one shot, and stages the
result as UNVERIFIED via POST /api/admin/podcast-ingest.
"""

import argparse
import hashlib
import json
import os
import re
import tempfile
import time
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from enum import Enum
from pathlib import Path
from typing import List, Optional

import feedparser
import requests
from dotenv import load_dotenv
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
REPO_ROOT = BASE_DIR.parent.parent
FEEDS_FILE = BASE_DIR / "feeds.json"
STATE_FILE = BASE_DIR / "state.json"
LOCK_FILE = BASE_DIR / "daily_capture.lock"
STAGED_DIR = BASE_DIR / "staged"
PROMO_RESEARCH_MD = REPO_ROOT / "docs" / "media" / "podcasts" / "future_research_promos.md"
REPAIRS_NEEDED_MD = REPO_ROOT / "docs" / "media" / "podcasts" / "podcast_repairs_needed.md"

RUNAWAY_LOOP_RE = re.compile(r"(.{15,100}?)\1{4,}", re.DOTALL)
SENTENCE_END_RE = re.compile(r"""[.?!'")\]]$""")
OUTRO_END_RE = re.compile(
    r"(?:"
    r"signal\s+(?:company|co\.?)\s+(?:number\s+one|no\.?\s*1)"
    r"|lava\s+for\s+good"
    r"|wrong(?:ful)?\s+conviction(?:\s+podcast)?"
    r"|thanks?\s+(?:you\s+)?for\s+listening"
    r"|rate\s+and\s+review"
    r")\s*[.?!'\")\]]*$",
    re.IGNORECASE,
)

PROMO_TITLE_RE = re.compile(
    r"(?:^\s*(?:introducing|trailer|teaser|preview|sneak\s+peek|bonus\s+preview)\b"
    r"|\b(?:trailer|sneak\s+peek)\b"
    r"|:\s*preview\s*$)",
    re.IGNORECASE,
)


def is_promo_or_preview_episode(title: str) -> bool:
    return bool(PROMO_TITLE_RE.search(title or ""))


def log_promo_for_future_research(podcast_title: str, ep_title: str, published: str, link: str) -> None:
    """Append skipped promo/preview episodes to docs/media/podcasts/future_research_promos.md (deduplicated)."""
    try:
        PROMO_RESEARCH_MD.parent.mkdir(parents=True, exist_ok=True)
        if not PROMO_RESEARCH_MD.exists():
            PROMO_RESEARCH_MD.write_text(
                "# Future Research: Podcast Cross-Promos & Previews\n\n"
                "| Date Logged | Source Feed | Episode Title | Published | Link / Notes |\n"
                "|---|---|---|---|---|\n",
                encoding="utf-8",
            )
        existing = PROMO_RESEARCH_MD.read_text(encoding="utf-8")
        safe_title = ep_title.replace("|", "-").strip()
        if safe_title.lower() in existing.lower():
            return
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        pub_short = (published or "")[:16]
        link_cell = f"[Listen / Info]({link})" if link else "—"
        line = f"| {today} | {podcast_title} | {safe_title} | {pub_short} | {link_cell} |\n"
        with PROMO_RESEARCH_MD.open("a", encoding="utf-8") as f:
            f.write(line)
    except Exception as err:
        print(f"  Warning: failed to log promo to {PROMO_RESEARCH_MD}: {err}")


def _norm_state(val: Optional[str]) -> str:
    s = (val or "").strip().lower().replace(".", "")
    if s in {"dc", "washington, dc", "washington dc", "district of columbia"}:
        return "district of columbia"
    return s


def detect_quality_issues(payload: dict, ingest_result: Optional[dict], api_base_url: str) -> List[str]:
    """Inspect extracted payload and post-ingest DB links for issues requiring human review."""
    issues: List[str] = []

    individuals = payload.get("individuals") or []
    factors = payload.get("contributingFactors") or []
    orgs = payload.get("organizations") or []
    involved = payload.get("involvedPersons") or []

    if not individuals:
        issues.append("ZERO_INDIVIDUALS")
    if not factors:
        issues.append("ZERO_FACTORS")
    if not involved and not orgs:
        issues.append("ZERO_OIPS_AND_ORGS")

    transcript = (payload.get("transcript") or "").strip()
    if not transcript:
        issues.append("EMPTY_TRANSCRIPT")
    else:
        words = len(transcript.split())
        dur_sec = payload.get("durationSeconds")
        if dur_sec and dur_sec >= 300:
            dur_min = dur_sec / 60.0
            wpm = round(words / dur_min)
            if wpm < 105:
                issues.append(f"LOW_WPM ({wpm} wpm — {words} words for {dur_min:.1f}m audio)")
            elif wpm > 225:
                issues.append(f"HIGH_WPM ({wpm} wpm — check for repetition)")
        if not SENTENCE_END_RE.search(transcript) and not OUTRO_END_RE.search(transcript[-150:]):
            tail = re.sub(r"\s+", " ", transcript[-60:])
            issues.append(f"ABRUPT_TRANSCRIPT_END ('...{tail}')")
        loop_m = RUNAWAY_LOOP_RE.search(transcript)
        if loop_m:
            snippet = re.sub(r"\s+", " ", loop_m.group(1))[:50]
            issues.append(f"RUNAWAY_LOOP ('{snippet}')")

    # Check pre-existing Individual matches for potential homonym collisions (state or convictionYear conflict)
    if ingest_result and not ingest_result.get("dry_run"):
        media_item_id = ingest_result.get("mediaItemId")
        linked_count = ingest_result.get("linkedIndividuals", 0)
        created_count = ingest_result.get("newIndividualsCreated", 0)
        if media_item_id and linked_count > created_count and individuals:
            try:
                r = requests.get(
                    f"{api_base_url.rstrip('/')}/mediaitems/{media_item_id}/individuals",
                    timeout=10,
                )
                if r.ok:
                    db_inds = r.json() or []
                    ext_by_name = {
                        (i["firstName"].strip().lower(), i["lastName"].strip().lower()): i
                        for i in individuals
                        if i.get("firstName") and i.get("lastName")
                    }
                    for db_ind in db_inds:
                        if db_ind.get("importBatchId") == payload.get("importBatchId"):
                            continue
                        key = (
                            (db_ind.get("firstName") or "").strip().lower(),
                            (db_ind.get("lastName") or "").strip().lower(),
                        )
                        ext = ext_by_name.get(key)
                        if not ext:
                            continue
                        full_name = f"{db_ind.get('firstName', '')} {db_ind.get('lastName', '')}".strip()
                        ext_state = _norm_state(ext.get("caseLocationState"))
                        db_state = _norm_state(db_ind.get("caseLocationState"))
                        ext_year = ext.get("convictionYear")
                        db_year = db_ind.get("convictionYear")
                        if ext_state and db_state and ext_state != db_state:
                            issues.append(
                                f"POSSIBLE_HOMONYM_STATE_MISMATCH (linked ID #{db_ind.get('id')} {full_name} "
                                f"[{db_ind.get('caseLocationState')}] vs audio [{ext.get('caseLocationState')}])"
                            )
                        elif ext_year and db_year and abs(int(ext_year) - int(db_year)) > 3:
                            issues.append(
                                f"POSSIBLE_HOMONYM_YEAR_MISMATCH (linked ID #{db_ind.get('id')} {full_name} "
                                f"[conv={db_year}] vs audio [conv={ext_year}])"
                            )
            except Exception as verify_err:
                print(f"  Warning: post-ingest homonym check skipped: {verify_err}")

    return issues


def log_episode_for_repair(
    podcast_title: str,
    ep_number: Optional[str],
    ep_title: str,
    media_item_id: Optional[int],
    model_used: str,
    issues: List[str],
) -> None:
    """Append flagged episodes requiring human review/repair to docs/media/podcasts/podcast_repairs_needed.md."""
    try:
        REPAIRS_NEEDED_MD.parent.mkdir(parents=True, exist_ok=True)
        if not REPAIRS_NEEDED_MD.exists():
            REPAIRS_NEEDED_MD.write_text(
                "# Podcast Ingestion — Known Errors & Repairs Needed\n\n"
                "| Date Flagged | MediaItem ID | Ep # | Episode Title | Model | Issues / Repairs Needed |\n"
                "|---|---|---|---|---|---|\n",
                encoding="utf-8",
            )
        existing = REPAIRS_NEEDED_MD.read_text(encoding="utf-8")
        safe_title = (ep_title or "").replace("|", "-").strip()
        id_cell = f"`#{media_item_id}`" if media_item_id else "*(dry-run)*"
        if media_item_id and f"`#{media_item_id}`" in existing:
            return
        if not media_item_id and safe_title.lower() in existing.lower():
            return
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        ep_num_cell = f"`#{ep_number}`" if ep_number else "—"
        issues_cell = "; ".join(issues).replace("|", "/")
        line = f"| {today} | {id_cell} | {ep_num_cell} | {safe_title} | `{model_used}` | {issues_cell} |\n"
        with REPAIRS_NEEDED_MD.open("a", encoding="utf-8") as f:
            f.write(line)
    except Exception as err:
        print(f"  Warning: failed to log repair entry to {REPAIRS_NEEDED_MD}: {err}")


def is_network_offline_error(err: Exception) -> bool:
    msg = str(err).lower()
    return any(
        tok in msg
        for tok in (
            "getaddrinfo failed",
            "nameresolutionerror",
            "failed to resolve",
            "connection aborted",
            "winerror 10053",
            "winerror 10054",
            "network is unreachable",
        )
    )


# --- Structured Output Schema for Gemini ---

class ExtractedIndividual(BaseModel):
    firstName: str
    middleName: Optional[str] = None
    lastName: str
    suffix: Optional[str] = None
    status: Optional[str] = Field(
        default="UNKNOWN",
        description=(
            "One of: EXONERATED, RELEASED_ALFORD_PLEA, RELEASED_CLEMENCY, "
            "RELEASED_TIME_SERVED, CONVICTION_OVERTURNED, EXECUTED, CONVICTED, OTHER, UNKNOWN"
        ),
    )
    claimStrength: Optional[str] = Field(
        default="UNASSESSED",
        description=(
            "One of: FORMALLY_EXONERATED, OFFICIAL_RELIEF_NO_EXONERATION, "
            "STRONG_NEW_EVIDENCE, CREDIBLE_CLAIM, UNASSESSED"
        ),
    )
    convictionYear: Optional[int] = None
    exonerationOrReleaseYear: Optional[int] = None
    timeServed: Optional[str] = None
    sentence: Optional[str] = None
    caseLocationCity: Optional[str] = None
    caseLocationState: Optional[str] = None
    caseLocationCountry: Optional[str] = "USA"
    narrativeSummary: Optional[str] = None


class ExtractedOrganization(BaseModel):
    name: str
    type: Optional[str] = Field(
        default="OTHER",
        description=(
            "One of: INNOCENCE_ORG, LEGAL_AID, LAW_FIRM, LAW_ENFORCEMENT, "
            "GOVERNMENT_AGENCY, SUPPORT_GROUP, MEDIA_ORG, UNIVERSITY, OTHER, UNKNOWN"
        ),
    )


class ExtractedInvolvedPerson(BaseModel):
    firstName: str
    lastName: str
    role: Optional[str] = Field(
        default="OTHER",
        description=(
            "One of: LAWYER_DEFENSE, LAWYER_PROSECUTION, JUDGE, WITNESS_EYEWITNESS, "
            "WITNESS_ALIBI, WITNESS_EXPERT, WITNESS_INFORMANT, POLICE_DETECTIVE, "
            "POLICE_OFFICER, VICTIM, FAMILY_MEMBER, JOURNALIST, AUTHOR, DIRECTOR, HOST, "
            "ACTIVIST, ACCUSER, ACTUAL_PERPETRATOR, CO_DEFENDANT, SUBJECT_EXONEREE, "
            "SUBJECT_OTHER, OTHER, UNKNOWN"
        ),
    )
    notes: Optional[str] = None


class ExtractedLink(BaseModel):
    url: str
    description: Optional[str] = None


class ContributingFactorCode(str, Enum):
    FALSE_CONFESSION = "FALSE_CONFESSION"
    OFFICIAL_MISCONDUCT = "OFFICIAL_MISCONDUCT"
    POLICE_MISCONDUCT = "POLICE_MISCONDUCT"
    PROSECUTORIAL_MISCONDUCT = "PROSECUTORIAL_MISCONDUCT"
    WITHHELD_EXCULPATORY_EVIDENCE = "WITHHELD_EXCULPATORY_EVIDENCE"
    MISTAKEN_EYEWITNESS_IDENTIFICATION = "MISTAKEN_EYEWITNESS_IDENTIFICATION"
    PERJURY_OR_FALSE_ACCUSATION = "PERJURY_OR_FALSE_ACCUSATION"
    FALSE_OR_MISLEADING_FORENSIC_EVIDENCE = "FALSE_OR_MISLEADING_FORENSIC_EVIDENCE"
    INADEQUATE_LEGAL_DEFENSE = "INADEQUATE_LEGAL_DEFENSE"
    JAILHOUSE_INFORMANT = "JAILHOUSE_INFORMANT"
    TUNNEL_VISION_RUSH_TO_JUDGMENT = "TUNNEL_VISION_RUSH_TO_JUDGMENT"
    RACIAL_BIAS = "RACIAL_BIAS"
    PREJUDICIAL_JOINDER_JOINT_TRIAL = "PREJUDICIAL_JOINDER_JOINT_TRIAL"
    MEDIA_SENSATIONALISM = "MEDIA_SENSATIONALISM"
    COERCED_PLEA = "COERCED_PLEA"
    UNRELIABLE_WITNESS = "UNRELIABLE_WITNESS"


class TranscriptCorrection(BaseModel):
    wrong: str = Field(
        description=(
            "Exact misspelled proper noun, name, place, or legal term as it appears in the published "
            "auto-transcript (e.g., 'Jamal Truelove', 'Sel Kuka', 'Alvin Kenner')."
        )
    )
    right: str = Field(
        description=(
            "Exact corrected spelling verified against the RSS episode title or show notes "
            "(e.g., 'Jamal Trulove', 'Seu Kuka', 'Alvin Kennard')."
        )
    )


class PodcastTextExtraction(BaseModel):
    episodeNumber: Optional[str] = None
    hostOrNarrator: Optional[str] = None
    focusOrTheme: Optional[str] = None
    summaryNotes: str = Field(
        description="Executive summary of the episode (1 paragraph, max 8 sentences) followed by key case details."
    )
    keyQuotes: Optional[str] = None
    individuals: List[ExtractedIndividual] = Field(default_factory=list)
    contributingFactors: List[ContributingFactorCode] = Field(
        default_factory=list,
        description="Select all applicable standardized ContributingFactorCode enum values from the 16-item list.",
    )
    organizations: List[ExtractedOrganization] = Field(default_factory=list)
    involvedPersons: List[ExtractedInvolvedPerson] = Field(default_factory=list)
    externalLinks: List[ExtractedLink] = Field(default_factory=list)
    transcriptCorrections: List[TranscriptCorrection] = Field(
        default_factory=list,
        description=(
            "List of exact spelling/name corrections comparing the published auto-transcript against the "
            "RSS episode title and show notes. Only include genuine proper-noun/spelling errors where the "
            "show notes or context clearly provide the right spelling."
        ),
    )


class PodcastExtraction(BaseModel):
    episodeNumber: Optional[str] = None
    hostOrNarrator: Optional[str] = None
    focusOrTheme: Optional[str] = None
    summaryNotes: str = Field(
        description="Executive summary of the episode (1 paragraph, max 8 sentences) followed by key case details."
    )
    keyQuotes: Optional[str] = None
    individuals: List[ExtractedIndividual] = Field(default_factory=list)
    contributingFactors: List[ContributingFactorCode] = Field(
        default_factory=list,
        description="Select all applicable standardized ContributingFactorCode enum values from the 16-item list.",
    )
    organizations: List[ExtractedOrganization] = Field(default_factory=list)
    involvedPersons: List[ExtractedInvolvedPerson] = Field(default_factory=list)
    externalLinks: List[ExtractedLink] = Field(default_factory=list)
    transcript: str = Field(
        description=(
            "Full verbatim transcript of the podcast episode content, omitting any "
            "third-party sponsor advertisements, dynamic ad reads, and cross-promotions for other shows."
        )
    )


# --- Helpers ---

INVALID_NAME_TOKENS = {
    "unknown", "n/a", "na", "none", "unnamed", "anonymous",
    "detective", "officer", "judge", "justice", "doctor", "dr", "dr.",
    "mr", "mr.", "mrs", "mrs.", "ms", "ms.", "attorney", "prosecutor",
    "sergeant", "sgt", "sgt.", "lieutenant", "lt", "lt.", "captain", "capt", "capt.",
    "agent", "trooper", "deputy", "sheriff", "commissioner", "warden", "guard",
}


def has_valid_full_name(first_name: Optional[str], last_name: Optional[str]) -> bool:
    f = (first_name or "").strip().lower()
    l = (last_name or "").strip().lower()
    if not f or not l:
        return False
    if f in INVALID_NAME_TOKENS or l in INVALID_NAME_TOKENS:
        return False
    return True


CANONICAL_CONTRIBUTING_FACTORS = [
    "False Confession",
    "Official Misconduct",
    "Police Misconduct",
    "Prosecutorial Misconduct",
    "Withheld Exculpatory Evidence (Brady Violation)",
    "Mistaken Eyewitness Identification",
    "Perjury or False Accusation",
    "False or Misleading Forensic Evidence",
    "Inadequate Legal Defense",
    "Jailhouse Informant",
    "Tunnel Vision / Rush to Judgment",
    "Racial Bias",
    "Prejudicial Joinder / Joint Trial",
    "Media Sensationalism",
    "Coerced Plea",
    "Unreliable Witness",
]


class QuotaExhaustedError(RuntimeError):
    """Raised when Gemini API returns persistent 429 / RESOURCE_EXHAUSTED quota limits."""


class ServiceUnavailableError(RuntimeError):
    """Raised when Gemini API returns persistent 503 UNAVAILABLE errors."""


def is_rate_limit_error(err: Exception) -> bool:
    msg = str(err).upper()
    return "429" in msg or "RESOURCE_EXHAUSTED" in msg or "QUOTA" in msg


def is_transient_unavailable_error(err: Exception) -> bool:
    msg = str(err).upper()
    return any(
        tok in msg
        for tok in ("503", "UNAVAILABLE", "OVERLOADED", "HIGH DEMAND", "TIMEOUT", "TIMED OUT", "DEADLINE", "10053", "10054")
    )


def load_state() -> dict:
    if STATE_FILE.exists():
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))
    return {"processed": {}}


def save_state(state: dict) -> None:
    STATE_FILE.write_text(json.dumps(state, indent=2), encoding="utf-8")


def resolve_episode_url(feed_cfg: dict, feed_link: str, entry, mp3_url: str) -> str:
    """Resolve the most specific episode web URL (preferring direct episode pages over generic show URLs)."""
    entry_link = (entry.get("link") or "").strip()
    generic_feed_link = (feed_link or "").strip().rstrip("/")

    # 1. If RSS entry has a specific episode link (not just the generic show homepage), use it
    if entry_link and entry_link.rstrip("/") != generic_feed_link:
        return entry_link

    # 2. If hosted on Omny Studio, fetch the official episode PublishedUrl from Omny's public clip API
    clip_id = entry.get("omny_clipid")
    rss_url = feed_cfg.get("rssUrl", "")
    omny_match = re.search(r"omnycontent\.com/d/playlist/([0-9a-f-]{36})/", rss_url, re.IGNORECASE)
    if clip_id and omny_match:
        org_id = omny_match.group(1)
        try:
            r = requests.get(f"https://api.omny.fm/orgs/{org_id}/clips/{clip_id}", timeout=10)
            if r.ok:
                pub_url = (r.json().get("PublishedUrl") or "").strip()
                if pub_url:
                    return pub_url
        except Exception:
            pass

    # 3. Try Apple Podcasts public Search API for an exact episode page match
    ep_title = (entry.get("title") or "").strip()
    if ep_title:
        try:
            r = requests.get(
                "https://itunes.apple.com/search",
                params={
                    "media": "podcast",
                    "entity": "podcastEpisode",
                    "term": f"{feed_cfg['podcastTitle']} {ep_title}",
                    "limit": 5,
                },
                timeout=10,
            )
            if r.ok:
                norm_target = re.sub(r"\W+", "", ep_title.lower())
                for item in r.json().get("results", []):
                    track_name = item.get("trackName") or ""
                    if re.sub(r"\W+", "", track_name.lower()) == norm_target and item.get("trackViewUrl"):
                        return item["trackViewUrl"].split("&uo=")[0]
        except Exception:
            pass

    # 4. Fallback to direct episode MP3 URL (or generic link if no MP3)
    return mp3_url or entry_link


def get_mp3_url(entry) -> Optional[str]:
    for enc in entry.get("enclosures", []):
        href = enc.get("href") or enc.get("url")
        if href and ("audio" in enc.get("type", "") or href.lower().endswith(".mp3")):
            return href
    for link in entry.get("links", []):
        if link.get("rel") == "enclosure" and link.get("href"):
            return link["href"]
    return None


def parse_release_date(entry) -> Optional[str]:
    published = entry.get("published") or entry.get("updated")
    if not published:
        return None
    try:
        return parsedate_to_datetime(published).isoformat()
    except Exception:
        return None


def parse_duration_seconds(entry) -> Optional[int]:
    raw = entry.get("itunes_duration")
    if not raw:
        return None
    raw = str(raw).strip()
    if raw.isdigit():
        return int(raw)
    parts = [int(p) for p in raw.split(":") if p.isdigit()]
    if len(parts) == 3:
        return parts[0] * 3600 + parts[1] * 60 + parts[2]
    if len(parts) == 2:
        return parts[0] * 60 + parts[1]
    return None


def download_temp_mp3(url: str) -> Path:
    resp = requests.get(url, headers={"User-Agent": "InnocenceArchiveBot/1.0"}, stream=True, timeout=120)
    resp.raise_for_status()
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".mp3")
    with tmp as f:
        for chunk in resp.iter_content(chunk_size=1024 * 1024):
            if chunk:
                f.write(chunk)
    return Path(tmp.name)


def wait_for_gemini_file(client: genai.Client, file_obj):
    while getattr(file_obj.state, "name", None) == "PROCESSING":
        time.sleep(5)
        file_obj = client.files.get(name=file_obj.name)
    if getattr(file_obj.state, "name", None) == "FAILED":
        raise RuntimeError(f"Gemini file processing failed: {file_obj.name}")
    return file_obj


def compute_canonical_key(podcast_title: str, entry) -> str:
    mp3_url = get_mp3_url(entry) or ""
    guid = entry.get("id") or entry.get("link") or mp3_url or entry.get("title") or ""
    return "podcast:" + hashlib.sha256(f"{podcast_title}::{guid}".encode()).hexdigest()[:24]


def fetch_remote_processed(api_base_url: str, ingest_key: str) -> tuple[set, set]:
    """Fetch canonicalKeys and podcast::title keys already stored in the live database."""
    url = f"{api_base_url.rstrip('/')}/admin/podcast-ingest/processed"
    headers = {}
    if ingest_key:
        headers["X-Ingest-Key"] = ingest_key
    try:
        resp = requests.get(url, headers=headers, timeout=20)
        if resp.ok:
            data = resp.json()
            c_keys = set(data.get("canonicalKeys") or [])
            t_keys = set(data.get("titleKeys") or [])
            print(f"Synced {data.get('total', len(c_keys))} already-processed episode(s) from live database.")
            return c_keys, t_keys
        print(f"Warning: could not fetch remote processed list (HTTP {resp.status_code}); falling back to local state.json.")
    except Exception as err:
        print(f"Warning: remote processed sync failed ({err}); falling back to local state.json.")
    return set(), set()


def _strip_subtitle_markup(text: str, fmt: str) -> str:
    """Convert VTT/SRT subtitle text to plain paragraphs if a Podcasting 2.0 transcript is not text/plain."""
    if "plain" in fmt:
        return text.strip()
    lines = []
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.upper() == "WEBVTT" or line.isdigit() or "-->" in line:
            continue
        line = re.sub(r"<[^>]+>", "", line).strip()
        if line:
            lines.append(line)
    return "\n".join(lines).strip()


def fetch_published_transcript(feed_cfg: dict, entry) -> tuple[Optional[str], Optional[str]]:
    """
    Check for an already-published transcript before downloading any MP3 audio.
    1. Omny Studio public transcript API (covers 100% of Wrongful Conviction & other Omny shows).
    2. Podcasting 2.0 <podcast:transcript> RSS tag (for future non-Omny feeds).
    Returns (transcript_text, source_label) or (None, None).
    """
    rss_url = feed_cfg.get("rssUrl", "")
    omny_match = re.search(r"omnycontent\.com/d/playlist/([0-9a-f-]{36})/", rss_url, re.IGNORECASE)
    clip_id = entry.get("omny_clipid")
    if not clip_id:
        mp3_url = get_mp3_url(entry) or ""
        clip_m = re.search(r"/clips/[0-9a-f-]{36}/[0-9a-f-]{36}/([0-9a-f-]{36})/", mp3_url, re.IGNORECASE)
        if clip_m:
            clip_id = clip_m.group(1)

    if omny_match and clip_id:
        org_id = omny_match.group(1)
        tr_url = f"https://api.omny.fm/orgs/{org_id}/clips/{clip_id}/transcript?format=Text"
        try:
            r = requests.get(tr_url, headers={"User-Agent": "InnocenceArchiveBot/1.0"}, timeout=20)
            if r.ok:
                text = (r.text or "").strip()
                if len(text) >= 200:
                    return text, "omny_published"
        except Exception as err:
            print(f"  Warning: Omny transcript check failed ({err}); will fall back to audio.")

    # Podcasting 2.0 <podcast:transcript> support
    raw_pt = entry.get("podcast_transcript")
    pt_candidates = raw_pt if isinstance(raw_pt, list) else ([raw_pt] if isinstance(raw_pt, dict) else [])
    for pt in pt_candidates:
        if not isinstance(pt, dict):
            continue
        tr_url = (pt.get("url") or pt.get("href") or "").strip()
        tr_type = (pt.get("type") or "").lower()
        if not tr_url:
            continue
        if any(k in tr_type for k in ("plain", "vtt", "srt")) or tr_url.lower().endswith((".txt", ".vtt", ".srt")):
            try:
                r = requests.get(tr_url, headers={"User-Agent": "InnocenceArchiveBot/1.0"}, timeout=20)
                if r.ok:
                    text = _strip_subtitle_markup(r.text or "", tr_type or tr_url.lower())
                    if len(text) >= 200:
                        return text, "rss_transcript"
            except Exception as err:
                print(f"  Warning: RSS transcript fetch failed ({err}); will fall back to audio.")

    return None, None


def apply_transcript_corrections(
    transcript: str,
    corrections: List[TranscriptCorrection],
) -> tuple[str, int, List[str]]:
    """
    Deterministically apply targeted proper-noun/spelling corrections identified by Gemini
    when comparing an auto-generated transcript against the RSS show notes.
    Returns (corrected_transcript, total_replacements, applied_descriptions).
    """
    if not transcript or not corrections:
        return transcript, 0, []

    seen_wrong = set()
    cleaned: List[tuple[str, str]] = []
    for item in corrections:
        wrong = (item.wrong or "").strip()
        right = (item.right or "").strip()
        if not wrong or not right or wrong == right:
            continue
        if len(wrong) < 3 or len(wrong) > 80 or len(right) > 80:
            continue
        key = wrong.lower()
        if key in seen_wrong:
            continue
        seen_wrong.add(key)
        cleaned.append((wrong, right))

    # Apply longest phrases first so full names supersede partial matches
    cleaned.sort(key=lambda pair: len(pair[0]), reverse=True)

    updated = transcript
    total_replaced = 0
    applied_log: List[str] = []
    for wrong, right in cleaned:
        pattern = re.compile(rf"(?<!\w){re.escape(wrong)}(?!\w)")
        updated, count = pattern.subn(lambda _m, r=right: r, updated)
        if count == 0:
            ci_pattern = re.compile(rf"(?<!\w){re.escape(wrong)}(?!\w)", re.IGNORECASE)
            updated, count = ci_pattern.subn(lambda _m, r=right: r, updated)
        if count > 0:
            total_replaced += count
            applied_log.append(f"'{wrong}' -> '{right}' ({count}x)")

    return updated, total_replaced, applied_log


def process_episode(
    client: genai.Client,
    models_to_try: List[str],
    exhausted_models: set,
    daily_exhausted_models: set,
    model_503_streaks: dict,
    model_cooldowns: dict,
    feed_cfg: dict,
    feed_link: str,
    entry,
    dry_run: bool,
    refresh_existing: bool,
    api_base_url: str,
    ingest_key: str,
) -> dict:
    title = entry.get("title", "Untitled Episode").strip()
    description = entry.get("summary") or entry.get("description") or ""
    mp3_url = get_mp3_url(entry) or ""
    canonical_key = compute_canonical_key(feed_cfg["podcastTitle"], entry)

    published_transcript, transcript_source = fetch_published_transcript(feed_cfg, entry)
    use_published_transcript = bool(published_transcript)
    if not use_published_transcript and not mp3_url:
        raise ValueError(f"No published transcript or MP3 enclosure found for episode: {title}")

    factors_hint = ", ".join(c.value for c in ContributingFactorCode)
    common_rules = (
        f"3. For individuals and involvedPersons, ONLY include people whose actual first AND last names "
        f"are explicitly stated. Do NOT invent or use placeholders like 'Unknown' or 'N/A', and NEVER put "
        f"titles or ranks (e.g., 'Detective', 'Judge', 'Officer', 'Dr.', 'Attorney') in firstName or lastName. "
        f"Do NOT repeat the wrongfully convicted individual(s) from `individuals` inside `involvedPersons` — "
        f"keep `involvedPersons` strictly for OTHER people (hosts, victims, detectives, prosecutors, defense lawyers, "
        f"judges, witnesses, journalists, investigators, family members). "
        f"Do NOT include podcast production crew or outro credits (producers, audio/sound engineers, editors, "
        f"researchers, or network staff) in involvedPersons.\n"
        f"4. For contributingFactors, select ONLY from these 16 standardized enum codes: "
        f"{factors_hint}.\n"
        f"5. For organizations, use full official organization names (e.g. 'New York City Police Department' "
        f"rather than 'NYPD') and avoid abbreviations or duplicates.\n"
    )

    temp_mp3 = None
    uploaded_file = None
    corrections_applied = 0
    try:
        if use_published_transcript:
            print(
                f"  Found published transcript ({transcript_source}, {len(published_transcript):,} chars). "
                f"Skipping MP3 download & audio upload!"
            )
            prompt = (
                f"You are a professional research assistant for The Innocence Archive.\n"
                f"Compare the published auto-generated podcast transcript below against the official RSS "
                f"episode title and show notes, and:\n"
                f"1. Extract all structured case data (executive summary, key quotes, wrongfully convicted "
                f"individuals, contributing factors, organizations, other involved persons, and mentioned external links). "
                f"Treat the RSS episode title and show notes as ground truth for spelling of people's names, "
                f"victims, organizations, and locations.\n"
                f"2. Populate `transcriptCorrections` with exact spelling/phonetic error fixes where the "
                f"auto-transcript misspelled a proper noun, name, place, or legal term compared to the RSS "
                f"title/show notes (e.g., wrong='Jamal Truelove', right='Jamal Trulove'; wrong='Sel Kuka', "
                f"right='Seu Kuka'). Copy `wrong` verbatim from the transcript and do NOT add minor punctuation "
                f"or style edits.\n"
                f"{common_rules}"
                f"Base all extracted facts strictly on the transcript and RSS metadata.\n\n"
                f"Podcast Series: {feed_cfg['podcastTitle']}\n"
                f"Default Host: {feed_cfg.get('defaultHost', '')}\n"
                f"RSS Episode Title: {title}\n"
                f"RSS Episode Description / Show Notes:\n{description}\n\n"
                f"Published Auto-Generated Transcript:\n{published_transcript}\n"
            )
            gen_contents = [prompt]
            gen_schema = PodcastTextExtraction
        else:
            transcript_source = "gemini_audio"
            prompt = (
                f"You are a professional research assistant for The Innocence Archive.\n"
                f"Listen to the attached podcast audio and use the RSS metadata below to:\n"
                f"1. First extract all structured case data (executive summary, key quotes, wrongfully convicted "
                f"individuals, contributing factors, organizations, other involved persons, and mentioned external links).\n"
                f"2. Then produce an accurate verbatim transcript of the episode content ONLY "
                f"(omit all third-party sponsor ads, dynamic ad reads, and promos for other podcasts).\n"
                f"{common_rules}"
                f"Base all extracted facts strictly on the audio and RSS metadata.\n\n"
                f"Podcast Series: {feed_cfg['podcastTitle']}\n"
                f"Default Host: {feed_cfg.get('defaultHost', '')}\n"
                f"RSS Episode Title: {title}\n"
                f"RSS Episode Description:\n{description}\n"
            )
            print(f"  No published transcript found. Downloading MP3: {mp3_url}")
            temp_mp3 = download_temp_mp3(mp3_url)

            print(f"  Uploading to Gemini File API...")
            uploaded_file = client.files.upload(file=str(temp_mp3))
            uploaded_file = wait_for_gemini_file(client, uploaded_file)
            gen_contents = [uploaded_file, prompt]
            gen_schema = PodcastExtraction

        available_models = [m for m in models_to_try if m not in exhausted_models]
        if not available_models:
            raise QuotaExhaustedError(f"All configured models exhausted for today: {', '.join(models_to_try)}")

        # Prioritize healthy (non-cooldown) models first; keep cooled-down models at the back
        # so if the active model hits 429 or 503 we immediately wake them up to max all daily tokens.
        healthy_models = [m for m in available_models if model_cooldowns.get(m, 0) <= 0]
        cooled_models = [m for m in available_models if model_cooldowns.get(m, 0) > 0]
        for m in list(model_cooldowns.keys()):
            if model_cooldowns[m] > 0:
                model_cooldowns[m] -= 1
        ordered_candidates = healthy_models + cooled_models
        if cooled_models and healthy_models:
            print(f"  Smart rotation: trying {', '.join(healthy_models)} first ({', '.join(cooled_models)} cooling down from 503s)")

        response = None
        model_used = ""
        last_err = None
        all_quota_exhausted = True
        action_label = "Correcting transcript & extracting" if use_published_transcript else "Transcribing & extracting"
        for candidate_model in ordered_candidates:
            print(f"  {action_label} with {candidate_model}...")
            model_had_503 = False
            for attempt in range(2):
                try:
                    response = client.models.generate_content(
                        model=candidate_model,
                        contents=gen_contents,
                        config=types.GenerateContentConfig(
                            response_mime_type="application/json",
                            response_schema=gen_schema,
                        ),
                    )
                    model_used = candidate_model
                    model_503_streaks[candidate_model] = 0
                    model_cooldowns[candidate_model] = 0
                    break
                except Exception as gen_err:
                    last_err = gen_err
                    if is_rate_limit_error(gen_err):
                        quota_val_m = re.search(r"quota_?value['\"]?\s*[:=]\s*['\"]?(\d+)", str(gen_err), re.IGNORECASE)
                        quota_note = f" [reported cap={quota_val_m.group(1)}]" if quota_val_m else ""
                        if "PERDAY" in str(gen_err).upper() or "PER DAY" in str(gen_err).upper():
                            print(f"  {candidate_model} hit daily quota cap (429){quota_note}. Rotating to next model if available...")
                            exhausted_models.add(candidate_model)
                            daily_exhausted_models.add(candidate_model)
                            break
                        if attempt == 0:
                            print(f"  {candidate_model} hit per-minute rate limit (429). Waiting 65s before one retry...")
                            time.sleep(65)
                            continue
                        print(f"  {candidate_model} still rate-limited (429). Marking exhausted for this run.")
                        exhausted_models.add(candidate_model)
                        break
                    if is_transient_unavailable_error(gen_err):
                        all_quota_exhausted = False
                        model_had_503 = True
                        # Do NOT retry the same busy model (retries burn daily RPD on 503s); rotate immediately!
                        print(f"  {candidate_model} busy (503/timeout). Rotating immediately to preserve daily quota...")
                        break
                    raise
            if response is not None:
                break
            if model_had_503 and candidate_model not in exhausted_models:
                model_503_streaks[candidate_model] = model_503_streaks.get(candidate_model, 0) + 1
                model_cooldowns[candidate_model] = 5
                print(f"  Demoting {candidate_model} behind fallback for 5 episodes after 503 (will auto-wake if fallback exhausts quota).")

        if response is None:
            if all_quota_exhausted or all(m in exhausted_models for m in models_to_try):
                raise QuotaExhaustedError(
                    f"All configured Gemini models ({', '.join(models_to_try)}) hit quota limits: {last_err}"
                )
            raise ServiceUnavailableError(
                f"All configured Gemini models ({', '.join(models_to_try)}) unavailable: {last_err}"
            )

        if use_published_transcript:
            extracted = PodcastTextExtraction.model_validate_json(response.text)
            final_transcript, corrections_applied, applied_log = apply_transcript_corrections(
                published_transcript or "",
                extracted.transcriptCorrections,
            )
            if applied_log:
                preview_log = ", ".join(applied_log[:8])
                suffix = f" (+{len(applied_log) - 8} more)" if len(applied_log) > 8 else ""
                print(f"  Applied {len(applied_log)} show-note correction(s) ({corrections_applied} total hits): {preview_log}{suffix}")
        else:
            extracted = PodcastExtraction.model_validate_json(response.text)
            final_transcript = extracted.transcript
    finally:
        if uploaded_file is not None:
            try:
                client.files.delete(name=uploaded_file.name)
            except Exception as cleanup_err:
                print(f"  Warning: failed to delete Gemini file: {cleanup_err}")
        if temp_mp3 is not None and temp_mp3.exists():
            temp_mp3.unlink(missing_ok=True)

    valid_individuals = [
        i.model_dump() for i in extracted.individuals
        if has_valid_full_name(i.firstName, i.lastName)
    ]
    individual_name_keys = {
        (i["firstName"].strip().lower(), i["lastName"].strip().lower())
        for i in valid_individuals
    }
    valid_involved_persons = [
        p.model_dump() for p in extracted.involvedPersons
        if has_valid_full_name(p.firstName, p.lastName)
        and (p.firstName.strip().lower(), p.lastName.strip().lower()) not in individual_name_keys
    ]

    payload = {
        "podcastTitle": feed_cfg["podcastTitle"],
        "publisherOrNetwork": feed_cfg.get("publisherOrNetwork"),
        "episodeTitle": title,
        "episodeNumber": extracted.episodeNumber or entry.get("itunes_episode"),
        "releaseDate": parse_release_date(entry),
        "durationSeconds": parse_duration_seconds(entry),
        "hostOrNarrator": extracted.hostOrNarrator or feed_cfg.get("defaultHost"),
        "focusOrTheme": extracted.focusOrTheme,
        "summaryNotes": extracted.summaryNotes,
        "keyQuotes": extracted.keyQuotes,
        "transcript": final_transcript,
        "sourceUrl": resolve_episode_url(feed_cfg, feed_link, entry, mp3_url),
        "canonicalKey": canonical_key,
        "importBatchId": f"podcast-{datetime.now(timezone.utc).strftime('%Y-%m-%d')}",
        "refreshExisting": refresh_existing,
        "individuals": valid_individuals,
        "contributingFactors": list(dict.fromkeys(f.value for f in extracted.contributingFactors)),
        "organizations": [o.model_dump() for o in extracted.organizations],
        "involvedPersons": valid_involved_persons,
        "externalLinks": [l.model_dump() for l in extracted.externalLinks],
    }

    if dry_run:
        STAGED_DIR.mkdir(parents=True, exist_ok=True)
        out_path = STAGED_DIR / f"{canonical_key.replace(':', '_')}.json"
        out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        print(f"  [DRY RUN] Saved staged JSON to {out_path}")
        preview = dict(payload)
        t = payload.get("transcript") or ""
        preview["transcript"] = f"<{len(t)} chars> {t[:400]}..." if len(t) > 400 else t
        print("\n--- DRY RUN JSON OUTPUT (transcript abbreviated) ---")
        print(json.dumps(preview, indent=2))
        print("--- END DRY RUN JSON OUTPUT ---\n")
        dry_res = {
            "dry_run": True,
            "file": str(out_path),
            "modelUsed": model_used,
            "transcriptSource": transcript_source,
            "correctionsApplied": corrections_applied,
        }
        issues = detect_quality_issues(payload, dry_res, api_base_url)
        if issues:
            dry_res["reviewFlags"] = issues
            print(f"  [REVIEW NEEDED] Quality flags detected: {'; '.join(issues)}")
        return dry_res

    headers = {"Content-Type": "application/json"}
    if ingest_key:
        headers["X-Ingest-Key"] = ingest_key
    ingest_url = f"{api_base_url.rstrip('/')}/admin/podcast-ingest"
    resp = requests.post(ingest_url, json=payload, headers=headers, timeout=90)
    if not resp.ok:
        STAGED_DIR.mkdir(parents=True, exist_ok=True)
        failed_path = STAGED_DIR / f"{canonical_key.replace(':', '_')}_failed.json"
        failed_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        print(f"  Saved failed-upload JSON to {failed_path} (HTTP {resp.status_code}: {resp.text[:300]})")
        resp.raise_for_status()
    ingest_res = resp.json()
    ingest_res["modelUsed"] = model_used
    ingest_res["transcriptSource"] = transcript_source
    ingest_res["correctionsApplied"] = corrections_applied
    issues = detect_quality_issues(payload, ingest_res, api_base_url)
    if issues:
        ingest_res["reviewFlags"] = issues
        print(f"  [REVIEW NEEDED] Flagged '{title}' in podcast_repairs_needed.md: {'; '.join(issues)}")
        log_episode_for_repair(
            podcast_title=feed_cfg["podcastTitle"],
            ep_number=payload.get("episodeNumber"),
            ep_title=title,
            media_item_id=ingest_res.get("mediaItemId"),
            model_used=model_used or "unknown",
            issues=issues,
        )
    return ingest_res


def is_pid_alive(pid: int) -> bool:
    """Return True if an OS process with the given PID is currently running."""
    if pid <= 0:
        return False
    if os.name == "nt":
        import ctypes

        process_query_limited_information = 0x1000
        still_active = 259
        handle = ctypes.windll.kernel32.OpenProcess(process_query_limited_information, False, pid)
        if not handle:
            return False
        try:
            exit_code = ctypes.c_ulong()
            if ctypes.windll.kernel32.GetExitCodeProcess(handle, ctypes.byref(exit_code)):
                return exit_code.value == still_active
            return False
        finally:
            ctypes.windll.kernel32.CloseHandle(handle)
    try:
        os.kill(pid, 0)
        return True
    except PermissionError:
        return True
    except OSError:
        return False


def acquire_process_lock(max_age_hours: int = 8) -> bool:
    """Prevent overlapping scheduled/manual runs from processing the same episode simultaneously."""
    if LOCK_FILE.exists():
        try:
            existing = json.loads(LOCK_FILE.read_text(encoding="utf-8"))
            existing_pid = int(existing.get("pid") or 0)
            started_str = existing.get("startedAt") or ""
            is_fresh = True
            if started_str:
                try:
                    started_dt = datetime.fromisoformat(started_str)
                    age_hours = (datetime.now(timezone.utc) - started_dt).total_seconds() / 3600.0
                    is_fresh = age_hours < max_age_hours
                except Exception:
                    is_fresh = True
            if existing_pid and existing_pid != os.getpid() and is_fresh and is_pid_alive(existing_pid):
                print(
                    f"Another daily_capture.py instance (PID {existing_pid}, started {started_str}) "
                    f"is still running. Skipping overlapping launch."
                )
                return False
        except Exception:
            pass
    try:
        LOCK_FILE.write_text(
            json.dumps({"pid": os.getpid(), "startedAt": datetime.now(timezone.utc).isoformat()}),
            encoding="utf-8",
        )
    except Exception as lock_err:
        print(f"Warning: Could not write lockfile {LOCK_FILE}: {lock_err}")
    return True


def release_process_lock() -> None:
    try:
        if LOCK_FILE.exists():
            existing = json.loads(LOCK_FILE.read_text(encoding="utf-8"))
            if int(existing.get("pid") or 0) == os.getpid():
                LOCK_FILE.unlink(missing_ok=True)
    except Exception:
        pass


def send_run_heartbeat(api_base_url: str, ingest_key: str, payload: dict) -> None:
    """Best-effort POST of run status & diagnostics to /api/admin/podcast-ingest/heartbeat."""
    url = f"{api_base_url.rstrip('/')}/admin/podcast-ingest/heartbeat"
    headers = {"X-Ingest-Key": ingest_key} if ingest_key else {}
    try:
        resp = requests.post(url, json=payload, headers=headers, timeout=20)
        if resp.ok:
            print(f"Heartbeat recorded ({payload.get('status')}, reason={payload.get('exitReason')}).")
        else:
            print(f"Warning: Heartbeat POST returned HTTP {resp.status_code}: {resp.text[:200]}")
    except Exception as hb_err:
        print(f"Warning: Could not send run heartbeat to {url}: {hb_err}")


def main():
    load_dotenv(BASE_DIR / ".env")
    default_limit = int(os.environ.get("DAILY_CAPTURE_LIMIT", "40"))
    default_max_retries = int(os.environ.get("DAILY_CAPTURE_MAX_RETRIES", "4"))
    default_retry_minutes = int(os.environ.get("DAILY_CAPTURE_RETRY_MINUTES", "30"))
    default_cutoff_hour = int(os.environ.get("DAILY_CAPTURE_CUTOFF_HOUR", "2"))

    parser = argparse.ArgumentParser(description="Daily podcast capture & Gemini extraction.")
    parser.add_argument("--limit", type=int, default=default_limit, help=f"Max new episodes to process per nightly session (default: {default_limit}, or DAILY_CAPTURE_LIMIT in .env).")
    parser.add_argument("--delay", type=int, default=15, help="Seconds to pause between episodes for Free Tier TPM safety (default: 15).")
    parser.add_argument("--max-retries", type=int, default=default_max_retries, help=f"Max 30-min retry waves after 503/transient outages (default: {default_max_retries}; 0 disables wave retries).")
    parser.add_argument("--retry-wait-minutes", type=int, default=default_retry_minutes, help=f"Minutes to wait between retry waves after 2 consecutive 503s (default: {default_retry_minutes}).")
    parser.add_argument("--cutoff-hour", type=int, default=default_cutoff_hour, help=f"Local clock hour (0-23) after which no new retry waves start, preventing spillover past Midnight PT / 3 AM ET quota reset (default: {default_cutoff_hour} = 2:00 AM).")
    parser.add_argument("--model", type=str, default="", help="Override GEMINI_MODEL for this run (disables fallback when explicitly set).")
    parser.add_argument("--dry-run", action="store_true", help="Save JSON locally to staged/ instead of posting to API.")
    parser.add_argument("--refresh-existing", action="store_true", help="Allow refreshing already-ingested episodes (updates factors & tests dedup without overwriting verified fields).")
    args = parser.parse_args()

    if not args.dry_run and not acquire_process_lock():
        return

    api_base_url = os.environ.get("API_BASE_URL", "http://localhost:3001/api")
    ingest_key = os.environ.get("PODCAST_INGEST_KEY", "")

    run_started_at = datetime.now(timezone.utc)
    start_local = datetime.now().astimezone()
    cutoff_hour = max(0, min(23, args.cutoff_hour))
    cutoff_local = start_local.replace(hour=cutoff_hour, minute=0, second=0, microsecond=0)
    if cutoff_local <= start_local:
        cutoff_local += timedelta(days=1)

    effective_max_retries = 0 if args.dry_run else max(0, args.max_retries)
    total_max_waves = 1 + effective_max_retries

    processed_count = 0
    flagged_count = 0
    feeds_checked = 0
    episode_error_count = 0
    unrecovered_error_count = 0
    waves_used = 1
    exit_reason = "up_to_date"
    last_error_msg: Optional[str] = None
    model_usage_counts: dict = {}

    try:
        api_key = os.environ.get("GEMINI_API_KEY")
        if not api_key:
            exit_reason = "missing_api_key"
            last_error_msg = "GEMINI_API_KEY is required in scripts/podcast_pipeline/.env"
            raise RuntimeError(last_error_msg)

        if args.model.strip():
            models_to_try = [args.model.strip()]
        else:
            primary_model = os.environ.get("GEMINI_MODEL", "gemini-3.6-flash").strip()
            fallback_raw = os.environ.get(
                "GEMINI_FALLBACK_MODELS",
                os.environ.get("GEMINI_FALLBACK_MODEL", "gemini-3.6-flash,gemini-3.8-flash"),
            )
            fallback_list = [m.strip() for m in fallback_raw.split(",") if m.strip()]
            models_to_try = [m for m in [primary_model, *fallback_list] if m]
            # Preserve order, deduplicate
            models_to_try = list(dict.fromkeys(models_to_try))

        daily_exhausted_models: set = set()
        model_503_streaks: dict = {}
        model_cooldowns: dict = {}
        print(f"Model rotation order: {' -> '.join(models_to_try)}")
        if effective_max_retries > 0:
            print(
                f"Wave retry policy: up to {total_max_waves} waves ({args.retry_wait_minutes}m cooldown on 503/network outage, "
                f"cutoff {cutoff_local.strftime('%Y-%m-%d %I:%M %p')})"
            )

        feeds = json.loads(FEEDS_FILE.read_text(encoding="utf-8"))
        state = load_state()
        remote_canonical_keys, remote_title_keys = (
            (set(), set()) if args.refresh_existing else fetch_remote_processed(api_base_url, ingest_key)
        )
        client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=240_000),
        )

        for wave_num in range(1, total_max_waves + 1):
            waves_used = wave_num
            # Keep models that hit PERDAY quota excluded all night; allow per-minute 429s & 503 cooldowns a fresh slate.
            exhausted_models = set(daily_exhausted_models)
            model_503_streaks.clear()
            model_cooldowns.clear()
            consecutive_network_errors = 0
            consecutive_503_errors = 0
            wave_unrecovered_errors = 0
            wave_feeds_checked = 0
            wave_outcome = "up_to_date"

            if all(m in daily_exhausted_models for m in models_to_try):
                exit_reason = "quota_exhausted"
                break

            if wave_num > 1:
                print(
                    f"\n=== Retry Wave {wave_num}/{total_max_waves} "
                    f"(processed tonight: {processed_count}/{args.limit}) ==="
                )

            stop_wave = False
            for feed_cfg in feeds:
                if stop_wave:
                    break
                if not feed_cfg.get("active", True):
                    continue
                wave_feeds_checked += 1
                print(f"Checking feed: {feed_cfg['podcastTitle']} ({feed_cfg['rssUrl']})")
                try:
                    feed_resp = requests.get(
                        feed_cfg["rssUrl"],
                        headers={"User-Agent": "InnocenceArchiveBot/1.0"},
                        timeout=30,
                    )
                except Exception as rss_err:
                    print(f"  Warning: RSS fetch error for {feed_cfg['rssUrl']}: {rss_err}")
                    if is_network_offline_error(rss_err):
                        consecutive_network_errors += 1
                        last_error_msg = str(rss_err)[:500]
                        if consecutive_network_errors >= 3:
                            wave_outcome = "network_offline"
                            stop_wave = True
                            break
                    continue

                if not feed_resp.ok:
                    print(f"  Warning: RSS fetch failed with HTTP {feed_resp.status_code} for {feed_cfg['rssUrl']}")
                    continue
                parsed = feedparser.parse(feed_resp.content)
                if not parsed.entries:
                    print(f"  Warning: 0 entries parsed from {feed_cfg['rssUrl']}")
                    continue

                for entry in parsed.entries:
                    if processed_count >= args.limit:
                        print(f"Reached --limit {args.limit}. Stopping.")
                        wave_outcome = "reached_limit"
                        stop_wave = True
                        break
                    guid = entry.get("id") or entry.get("link") or entry.get("title")
                    if not guid:
                        continue
                    ep_title = (entry.get("title") or "").strip()
                    canonical_key = compute_canonical_key(feed_cfg["podcastTitle"], entry)
                    title_key = f"{feed_cfg['podcastTitle'].strip().lower()}::{ep_title.lower()}"

                    if not args.refresh_existing and (
                        guid in state["processed"]
                        or canonical_key in remote_canonical_keys
                        or title_key in remote_title_keys
                    ):
                        continue

                    if is_promo_or_preview_episode(ep_title):
                        print(f"Skipping promo/preview episode (logged to future_research_promos.md): {ep_title}")
                        log_promo_for_future_research(
                            podcast_title=feed_cfg["podcastTitle"],
                            ep_title=ep_title,
                            published=entry.get("published") or "",
                            link=entry.get("link") or get_mp3_url(entry) or "",
                        )
                        if not args.dry_run:
                            state["processed"][guid] = {
                                "podcast": feed_cfg["podcastTitle"],
                                "title": ep_title,
                                "skippedPromo": True,
                                "processedAt": datetime.now(timezone.utc).isoformat(),
                            }
                            save_state(state)
                        continue

                    print(f"Processing episode: {entry.get('title')}")
                    try:
                        res = process_episode(
                            client=client,
                            models_to_try=models_to_try,
                            exhausted_models=exhausted_models,
                            daily_exhausted_models=daily_exhausted_models,
                            model_503_streaks=model_503_streaks,
                            model_cooldowns=model_cooldowns,
                            feed_cfg=feed_cfg,
                            feed_link=parsed.feed.get("link", ""),
                            entry=entry,
                            dry_run=args.dry_run,
                            refresh_existing=args.refresh_existing,
                            api_base_url=api_base_url,
                            ingest_key=ingest_key,
                        )
                        print(f"  Result: {res}")
                        used_m = res.get("modelUsed") or "unknown"
                        model_usage_counts[used_m] = model_usage_counts.get(used_m, 0) + 1
                        review_flags = res.get("reviewFlags") or []
                        if review_flags:
                            flagged_count += 1
                        consecutive_network_errors = 0
                        consecutive_503_errors = 0
                        remote_canonical_keys.add(canonical_key)
                        remote_title_keys.add(title_key)
                        if not args.dry_run:
                            state_entry = {
                                "podcast": feed_cfg["podcastTitle"],
                                "title": entry.get("title"),
                                "modelUsed": used_m,
                                "processedAt": datetime.now(timezone.utc).isoformat(),
                            }
                            if review_flags:
                                state_entry["needsReview"] = True
                                state_entry["reviewFlags"] = review_flags
                            state["processed"][guid] = state_entry
                            save_state(state)
                        processed_count += 1
                        if processed_count >= args.limit:
                            print(f"Reached --limit {args.limit}. Stopping.")
                            wave_outcome = "reached_limit"
                            stop_wave = True
                            break
                        if args.delay > 0:
                            print(f"  Pausing {args.delay}s before next episode...")
                            time.sleep(args.delay)
                    except QuotaExhaustedError as qerr:
                        last_error_msg = str(qerr)[:500]
                        if all(m in daily_exhausted_models for m in models_to_try):
                            print(f"  All models hit daily Gemini quota cap; finishing for tonight: {qerr}")
                            wave_outcome = "quota_exhausted"
                        else:
                            print(f"  Models hit temporary per-minute 429 rate limits in wave {wave_num}: {qerr}")
                            wave_outcome = "rate_limited_429"
                        stop_wave = True
                        break
                    except ServiceUnavailableError as serr:
                        print(f"  Error processing '{entry.get('title')}': {serr}")
                        episode_error_count += 1
                        wave_unrecovered_errors += 1
                        last_error_msg = str(serr)[:500]
                        consecutive_503_errors += 1
                        if consecutive_503_errors >= 2:
                            print(
                                f"  Pausing wave {wave_num} after 2 consecutive 503/unavailable episodes "
                                f"to preserve daily quota."
                            )
                            wave_outcome = "service_unavailable_503"
                            stop_wave = True
                            break
                    except Exception as err:
                        print(f"  Error processing '{entry.get('title')}': {err}")
                        err_text = str(err)
                        episode_error_count += 1
                        wave_unrecovered_errors += 1
                        last_error_msg = err_text[:500]
                        if any(tok in err_text for tok in ("403", "PERMISSION_DENIED", "API_KEY_INVALID", "reported as leaked")):
                            print(
                                "  Aborting run immediately: Gemini API key was rejected (403/invalid/leaked). "
                                "Update GEMINI_API_KEY in scripts/podcast_pipeline/.env and retry."
                            )
                            wave_outcome = "api_key_rejected"
                            stop_wave = True
                            break
                        if is_network_offline_error(err):
                            consecutive_network_errors += 1
                            if consecutive_network_errors >= 3:
                                print(f"  Pausing wave {wave_num} after 3 consecutive network/offline errors.")
                                wave_outcome = "network_offline"
                                stop_wave = True
                                break
                        else:
                            consecutive_network_errors = 0

            feeds_checked = max(feeds_checked, wave_feeds_checked)
            unrecovered_error_count = wave_unrecovered_errors
            exit_reason = wave_outcome

            # If this wave finished cleanly without errors, clear any transient error message from an earlier wave.
            if wave_outcome in ("up_to_date", "reached_limit") and wave_unrecovered_errors == 0:
                last_error_msg = None

            # Terminal outcomes that should NEVER sleep & retry:
            if wave_outcome in ("up_to_date", "reached_limit", "quota_exhausted", "api_key_rejected"):
                break

            # Retryable outcomes (service_unavailable_503, network_offline, rate_limited_429):
            if wave_num >= total_max_waves:
                print(f"Completed all {total_max_waves} configured wave(s). Stopping for tonight.")
                break

            now_local = datetime.now().astimezone()
            resume_local = now_local + timedelta(minutes=args.retry_wait_minutes)
            if resume_local >= cutoff_local:
                print(
                    f"Next retry at {resume_local.strftime('%I:%M %p')} would reach/pass the "
                    f"{cutoff_local.strftime('%I:%M %p')} pre-reset cutoff. Stopping for tonight."
                )
                break

            if not args.dry_run:
                interim_now = datetime.now(timezone.utc)
                send_run_heartbeat(
                    api_base_url=api_base_url,
                    ingest_key=ingest_key,
                    payload={
                        "status": "RETRYING",
                        "triggerSource": "scheduled_task",
                        "startedAt": run_started_at.isoformat(),
                        "finishedAt": interim_now.isoformat(),
                        "durationSeconds": max(0, int((interim_now - run_started_at).total_seconds())),
                        "processedCount": processed_count,
                        "flaggedCount": flagged_count,
                        "exitReason": "waiting_retry_cooldown",
                        "lastError": last_error_msg,
                        "modelUsage": model_usage_counts,
                        "feedsChecked": feeds_checked,
                        "episodeErrors": episode_error_count,
                        "wavesUsed": waves_used,
                        "maxWaves": total_max_waves,
                        "nextRetryAt": resume_local.isoformat(),
                        "limit": args.limit,
                    },
                )

            print(
                f"Wave {wave_num}/{total_max_waves} paused ({wave_outcome}). "
                f"Waiting {args.retry_wait_minutes} minutes until {resume_local.strftime('%I:%M %p')} "
                f"before Wave {wave_num + 1}..."
            )
            time.sleep(max(1, args.retry_wait_minutes * 60))
    except Exception as outer_err:
        if exit_reason in ("up_to_date", "reached_limit"):
            exit_reason = "unexpected_error"
        if not last_error_msg:
            last_error_msg = str(outer_err)[:500]
        raise
    finally:
        by_model = ", ".join(f"{m}={c}" for m, c in model_usage_counts.items()) or "none"
        print(
            f"Run summary: {processed_count} episode(s) processed across {waves_used} wave(s) | "
            f"By model: {by_model} | Flagged for review: {flagged_count} | Exit: {exit_reason}"
        )
        if not args.dry_run:
            try:
                finished_at = datetime.now(timezone.utc)
                duration_sec = max(0, int((finished_at - run_started_at).total_seconds()))
                if processed_count > 0:
                    run_status = (
                        "SUCCESS"
                        if exit_reason in ("up_to_date", "reached_limit") and unrecovered_error_count == 0
                        else "PARTIAL"
                    )
                else:
                    run_status = (
                        "NO_NEW_ITEMS"
                        if exit_reason == "up_to_date" and unrecovered_error_count == 0
                        else "FAILED"
                    )
                send_run_heartbeat(
                    api_base_url=api_base_url,
                    ingest_key=ingest_key,
                    payload={
                        "status": run_status,
                        "triggerSource": "scheduled_task",
                        "startedAt": run_started_at.isoformat(),
                        "finishedAt": finished_at.isoformat(),
                        "durationSeconds": duration_sec,
                        "processedCount": processed_count,
                        "flaggedCount": flagged_count,
                        "exitReason": exit_reason,
                        "lastError": last_error_msg,
                        "modelUsage": model_usage_counts,
                        "feedsChecked": feeds_checked,
                        "episodeErrors": episode_error_count,
                        "wavesUsed": waves_used,
                        "maxWaves": total_max_waves,
                        "limit": args.limit,
                    },
                )
            finally:
                release_process_lock()


if __name__ == "__main__":
    main()
