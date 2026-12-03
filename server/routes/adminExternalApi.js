// server/routes/adminExternalApi.js
// External Discovery & Ingest API for Films/Docuseries (TMDB + WatchMode) and Books (Google Books).

const express = require('express');
const axios = require('axios');
const { PrismaClient } = require('@prisma/client');
const { authenticateToken, authorizeRole } = require('../middleware/authenticateToken');

const router = express.Router();
const prisma = new PrismaClient();

const TMDB_API_KEY = process.env.TMDB_API_KEY;
const WATCHMODE_API_KEY = process.env.WATCHMODE_API_KEY;
const GOOGLE_BOOKS_API_KEY = process.env.GOOGLE_BOOKS_API_KEY;
const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY;
const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
const WATCHMODE_BASE_URL = 'https://api.watchmode.com/v1';
const GOOGLE_BOOKS_BASE_URL = 'https://www.googleapis.com/books/v1/volumes';
const YOUTUBE_BASE_URL = 'https://www.googleapis.com/youtube/v3';

const requireAdmin = [authenticateToken, authorizeRole(['ADMIN', 'EDITOR'])];

function normTitle(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function getExistingWorkMaps(workTypes = null) {
  const where = workTypes ? { workType: { in: workTypes } } : {};
  const works = await prisma.mediaWork.findMany({
    where,
    select: { id: true, title: true, externalId: true, workType: true },
  });
  const byExternalId = new Map();
  const byTitle = new Map();
  for (const w of works) {
    if (w.externalId) byExternalId.set(String(w.externalId).trim().toLowerCase(), w.id);
    if (w.title) byTitle.set(normTitle(w.title), w.id);
  }
  return { byExternalId, byTitle };
}

function findExistingWorkId(maps, externalIds = [], title = '') {
  for (const eid of externalIds) {
    if (!eid) continue;
    const hit = maps.byExternalId.get(String(eid).trim().toLowerCase());
    if (hit) return hit;
  }
  if (title) {
    const hit = maps.byTitle.get(normTitle(title));
    if (hit) return hit;
  }
  return null;
}

// --- Dismissed Discovery Persistence (Not Relevant filter across Films, Books, Podcasts) ---
let dismissedTableReady = false;
async function ensureDismissedTable() {
  if (dismissedTableReady) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "dismissed_discoveries" (
      "id" SERIAL NOT NULL,
      "mediaType" TEXT NOT NULL,
      "externalId" TEXT NOT NULL,
      "title" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "dismissed_discoveries_pkey" PRIMARY KEY ("id")
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "dismissed_discoveries_mediaType_externalId_key"
    ON "dismissed_discoveries"("mediaType", "externalId")
  `);
  dismissedTableReady = true;
}

async function getDismissedSets(mediaType) {
  try {
    await ensureDismissedTable();
    const rows = await prisma.$queryRawUnsafe(
      `SELECT "externalId", "title" FROM "dismissed_discoveries" WHERE "mediaType" = $1`,
      mediaType
    );
    const byExtId = new Set();
    const byTitle = new Set();
    for (const r of rows || []) {
      if (r.externalId) byExtId.add(String(r.externalId).trim().toLowerCase());
      if (r.title) byTitle.add(normTitle(r.title));
    }
    return { byExtId, byTitle };
  } catch (err) {
    console.warn('Could not load dismissed_discoveries:', err.message);
    return { byExtId: new Set(), byTitle: new Set() };
  }
}

function isDismissedItem(dismissed, externalIds = [], title = '') {
  for (const id of externalIds) {
    if (id && dismissed.byExtId.has(String(id).trim().toLowerCase())) return true;
  }
  const nt = normTitle(title);
  if (nt && dismissed.byTitle.has(nt)) return true;
  return false;
}

// POST /api/admin/external-search/dismiss — Permanently hide an irrelevant discovered film/book/podcast
router.post('/dismiss', ...requireAdmin, async (req, res) => {
  const { mediaType, externalId, title } = req.body || {};
  const validType = ['FILM', 'BOOK', 'PODCAST'].includes(mediaType) ? mediaType : null;
  const extKey = String(externalId || normTitle(title || '')).trim();
  if (!validType || !extKey) {
    return res.status(400).json({ message: 'Valid mediaType (FILM, BOOK, PODCAST) and externalId or title are required.' });
  }
  try {
    await ensureDismissedTable();
    await prisma.$executeRawUnsafe(
      `INSERT INTO "dismissed_discoveries" ("mediaType", "externalId", "title")
       VALUES ($1, $2, $3)
       ON CONFLICT ("mediaType", "externalId") DO UPDATE SET "title" = COALESCE(EXCLUDED."title", "dismissed_discoveries"."title")`,
      validType,
      extKey,
      title ? String(title).trim().slice(0, 300) : null
    );
    res.json({ dismissed: true, mediaType: validType, externalId: extKey });
  } catch (error) {
    console.error('Error dismissing discovery item:', error.message);
    res.status(500).json({ message: 'Failed to dismiss item.' });
  }
});

// GET /api/admin/external-search/dismissed — List dismissed discovery items
router.get('/dismissed', ...requireAdmin, async (req, res) => {
  try {
    await ensureDismissedTable();
    const { mediaType } = req.query;
    const rows = mediaType
      ? await prisma.$queryRawUnsafe(
          `SELECT "id", "mediaType", "externalId", "title", "createdAt" FROM "dismissed_discoveries" WHERE "mediaType" = $1 ORDER BY "createdAt" DESC LIMIT 200`,
          String(mediaType)
        )
      : await prisma.$queryRawUnsafe(
          `SELECT "id", "mediaType", "externalId", "title", "createdAt" FROM "dismissed_discoveries" ORDER BY "createdAt" DESC LIMIT 200`
        );
    res.json(rows || []);
  } catch (error) {
    res.status(500).json({ message: 'Failed to load dismissed items.' });
  }
});

// DELETE /api/admin/external-search/dismiss/:id — Undo a dismissal
router.delete('/dismiss/:id', ...requireAdmin, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (Number.isNaN(id)) return res.status(400).json({ message: 'Invalid ID.' });
  try {
    await ensureDismissedTable();
    await prisma.$executeRawUnsafe(`DELETE FROM "dismissed_discoveries" WHERE "id" = $1`, id);
    res.json({ deleted: true, id });
  } catch (error) {
    res.status(500).json({ message: 'Failed to restore dismissed item.' });
  }
});

// ============================================================================
// FILMS & DOCUSERIES (TMDB + WatchMode)
// ============================================================================

// POST /api/admin/external-search/film — Search Movies AND TV/Docuseries on TMDB
router.post('/film', ...requireAdmin, async (req, res) => {
  const { query } = req.body || {};
  if (!query || typeof query !== 'string' || query.trim() === '') {
    return res.status(400).json({ message: 'A search query string is required.' });
  }
  if (!TMDB_API_KEY) {
    return res.status(500).json({ message: 'External API configuration error (TMDB_API_KEY missing).' });
  }

  try {
    const [tmdbResponse, existingMaps] = await Promise.all([
      axios.get(`${TMDB_BASE_URL}/search/multi`, {
        params: {
          api_key: TMDB_API_KEY,
          query: query.trim(),
          include_adult: false,
          language: 'en-US',
          page: 1,
        },
        timeout: 15000,
      }),
      getExistingWorkMaps(['FILM', 'DOCUMENTARY', 'DOCUSERIES', 'TV_SERIES']),
    ]);

    const FICTION_GENRE_IDS = new Set([16, 14, 878, 10765, 27]); // Animation, Fantasy, Sci-Fi, Sci-Fi & Fantasy, Horror
    const rawResults = (tmdbResponse.data?.results || []).filter((r) => {
      if (r.media_type !== 'movie' && r.media_type !== 'tv') return false;
      const gids = Array.isArray(r.genre_ids) ? r.genre_ids : [];
      // Always keep documentaries (99); exclude clearly fictional genres
      if (gids.includes(99)) return true;
      return !gids.some((g) => FICTION_GENRE_IDS.has(g));
    });

    const simplified = rawResults.map((item) => {
      const title = item.media_type === 'tv' ? item.name : item.title;
      const releaseDate = item.media_type === 'tv' ? item.first_air_date : item.release_date;
      const existingWorkId = findExistingWorkId(
        existingMaps,
        [String(item.id), `${item.media_type}:${item.id}`],
        title
      );
      return {
        id: item.id,
        media_type: item.media_type, // 'movie' | 'tv'
        title: title || 'Untitled',
        release_date: releaseDate || '',
        overview: item.overview || '',
        poster_path: item.poster_path || null,
        genre_ids: item.genre_ids || [],
        isDocumentary: Array.isArray(item.genre_ids) && item.genre_ids.includes(99),
        alreadyInDb: Boolean(existingWorkId),
        existingWorkId,
      };
    });

    res.json(simplified);
  } catch (error) {
    console.error('Error searching TMDB API:', error.response ? error.response.data : error.message);
    if (error.response && error.response.status === 401) {
      return res.status(500).json({ message: 'Error communicating with TMDB: Authentication failed.' });
    }
    res.status(500).json({ message: 'An error occurred while searching TMDB.' });
  }
});

// Cached TMDB keyword IDs for wrongful-conviction discovery
let cachedTmdbKeywordIds = null;
const DISCOVER_KEYWORD_TERMS = [
  'wrongful conviction',
  'wrongful imprisonment',
  'false accusation',
  'miscarriage of justice',
  'exoneration',
  'death row',
];

async function getTmdbWrongfulConvictionKeywordIds() {
  if (cachedTmdbKeywordIds && cachedTmdbKeywordIds.length > 0) return cachedTmdbKeywordIds;
  const ids = new Set();
  for (const term of DISCOVER_KEYWORD_TERMS) {
    try {
      const r = await axios.get(`${TMDB_BASE_URL}/search/keyword`, {
        params: { api_key: TMDB_API_KEY, query: term, page: 1 },
        timeout: 10000,
      });
      for (const kw of (r.data?.results || []).slice(0, 3)) {
        if (kw?.id) ids.add(kw.id);
      }
    } catch (err) {
      console.warn(`TMDB keyword lookup failed for "${term}":`, err.message);
    }
  }
  cachedTmdbKeywordIds = Array.from(ids);
  return cachedTmdbKeywordIds;
}

// GET /api/admin/external-search/discover-films — Discover recent wrongful-conviction movies & docuseries not yet in DB
router.get('/discover-films', ...requireAdmin, async (req, res) => {
  if (!TMDB_API_KEY) {
    return res.status(500).json({ message: 'External API configuration error (TMDB_API_KEY missing).' });
  }

  const hideExisting = req.query.hideExisting !== 'false';
  const today = new Date().toISOString().slice(0, 10);

  try {
    const [keywordIds, existingMaps, dismissed] = await Promise.all([
      getTmdbWrongfulConvictionKeywordIds(),
      getExistingWorkMaps(['FILM', 'DOCUMENTARY', 'DOCUSERIES', 'TV_SERIES']),
      getDismissedSets('FILM'),
    ]);

    const kwQuery = keywordIds.join('|');
    // Limit discovery to non-fiction Documentaries (TMDB genre 99) and exclude fictional genres
    const [moviesRes, tvRes] = await Promise.all([
      axios.get(`${TMDB_BASE_URL}/discover/movie`, {
        params: {
          api_key: TMDB_API_KEY,
          with_keywords: kwQuery,
          with_genres: '99',
          without_genres: '16,14,878,27',
          sort_by: 'primary_release_date.desc',
          'primary_release_date.lte': today,
          include_adult: false,
          language: 'en-US',
          page: 1,
        },
        timeout: 15000,
      }),
      axios.get(`${TMDB_BASE_URL}/discover/tv`, {
        params: {
          api_key: TMDB_API_KEY,
          with_keywords: kwQuery,
          with_genres: '99',
          without_genres: '16,10765',
          sort_by: 'first_air_date.desc',
          'first_air_date.lte': today,
          include_adult: false,
          language: 'en-US',
          page: 1,
        },
        timeout: 15000,
      }),
    ]);

    const combined = [
      ...(moviesRes.data?.results || []).map((m) => ({
        id: m.id,
        media_type: 'movie',
        title: m.title || 'Untitled',
        release_date: m.release_date || '',
        overview: m.overview || '',
        poster_path: m.poster_path || null,
      })),
      ...(tvRes.data?.results || []).map((t) => ({
        id: t.id,
        media_type: 'tv',
        title: t.name || 'Untitled',
        release_date: t.first_air_date || '',
        overview: t.overview || '',
        poster_path: t.poster_path || null,
      })),
    ];

    const seen = new Set();
    const deduped = [];
    for (const item of combined) {
      const k = `${item.media_type}:${item.id}`;
      if (seen.has(k)) continue;
      seen.add(k);
      if (isDismissedItem(dismissed, [String(item.id), k], item.title)) continue;
      const existingWorkId = findExistingWorkId(existingMaps, [String(item.id), k], item.title);
      const alreadyInDb = Boolean(existingWorkId);
      if (hideExisting && alreadyInDb) continue;
      deduped.push({ ...item, alreadyInDb, existingWorkId });
    }

    // Newest releases first
    deduped.sort((a, b) => (b.release_date || '').localeCompare(a.release_date || ''));

    res.json({
      totalFound: deduped.length,
      keywordsUsed: DISCOVER_KEYWORD_TERMS,
      results: deduped.slice(0, 40),
    });
  } catch (error) {
    console.error('Error discovering TMDB films/series:', error.response ? error.response.data : error.message);
    res.status(500).json({ message: 'Failed to discover films/series from TMDB.' });
  }
});

// GET /api/admin/external-search/film-details/:tmdbId?mediaType=movie|tv
router.get('/film-details/:tmdbId', ...requireAdmin, async (req, res) => {
  const { tmdbId } = req.params;
  const mediaType = req.query.mediaType === 'tv' ? 'tv' : 'movie';

  if (!TMDB_API_KEY) {
    return res.status(500).json({ message: 'External API configuration error (TMDB_API_KEY missing).' });
  }

  try {
    const tmdbDetailsUrl =
      mediaType === 'tv'
        ? `${TMDB_BASE_URL}/tv/${tmdbId}?api_key=${TMDB_API_KEY}&append_to_response=credits,keywords,external_ids`
        : `${TMDB_BASE_URL}/movie/${tmdbId}?api_key=${TMDB_API_KEY}&append_to_response=credits,keywords`;

    const tmdbDetailsResponse = await axios.get(tmdbDetailsUrl, { timeout: 15000 });
    const tmdbData = tmdbDetailsResponse.data;
    if (!tmdbData) {
      return res.status(404).json({ message: `No details found on TMDB for ${mediaType} ID ${tmdbId}` });
    }

    const genres = Array.isArray(tmdbData.genres) ? tmdbData.genres.map((g) => g.name) : [];
    const isDoc = genres.some((g) => /documentary/i.test(g));
    const suggestedWorkType =
      mediaType === 'tv'
        ? isDoc ? 'DOCUSERIES' : 'TV_SERIES'
        : isDoc ? 'DOCUMENTARY' : 'FILM';

    const imdbId = mediaType === 'tv' ? tmdbData.external_ids?.imdb_id || null : tmdbData.imdb_id || null;
    const director =
      mediaType === 'tv'
        ? (tmdbData.created_by || []).map((c) => c.name).filter(Boolean).join(', ') ||
          tmdbData.credits?.crew?.find((p) => p.job === 'Director' || p.job === 'Executive Producer')?.name ||
          null
        : tmdbData.credits?.crew?.find((p) => p.job === 'Director')?.name || null;

    const networksOrCompanies =
      mediaType === 'tv'
        ? [
            ...(tmdbData.networks || []).map((n) => n.name),
            ...(tmdbData.production_companies || []).map((pc) => pc.name),
          ]
        : (tmdbData.production_companies || []).map((pc) => pc.name);

    const kwList =
      mediaType === 'tv'
        ? (tmdbData.keywords?.results || []).map((k) => k.name)
        : (tmdbData.keywords?.keywords || []).map((k) => k.name);

    const filmDetails = {
      tmdb_id: tmdbData.id,
      media_type: mediaType,
      suggestedWorkType,
      imdb_id: imdbId,
      title: mediaType === 'tv' ? tmdbData.name : tmdbData.title,
      tagline: tmdbData.tagline || '',
      overview: tmdbData.overview || '',
      release_date: mediaType === 'tv' ? tmdbData.first_air_date : tmdbData.release_date,
      runtime:
        mediaType === 'tv'
          ? (tmdbData.episode_run_time?.[0] || null)
          : (tmdbData.runtime || null),
      poster_path: tmdbData.poster_path || null,
      backdrop_path: tmdbData.backdrop_path || null,
      genres,
      production_companies: Array.from(new Set(networksOrCompanies.filter(Boolean))),
      director,
      keywords: kwList,
      streaming_providers: [],
    };

    if (WATCHMODE_API_KEY && filmDetails.imdb_id) {
      try {
        const watchmodeUrl = `${WATCHMODE_BASE_URL}/title/${filmDetails.imdb_id}/sources/?apiKey=${WATCHMODE_API_KEY}`;
        const watchmodeResponse = await axios.get(watchmodeUrl, { timeout: 12000 });
        if (Array.isArray(watchmodeResponse.data)) {
          filmDetails.streaming_providers = watchmodeResponse.data.map((source) => ({
            source_id: source.source_id,
            name: source.name,
            type: source.type,
            region: source.region,
            web_url: source.web_url,
            price: source.price,
            format: source.format,
          }));
        }
      } catch (wmError) {
        console.warn('WatchMode API error (non-fatal):', wmError.message);
      }
    }

    res.json(filmDetails);
  } catch (error) {
    console.error(`Error fetching TMDB ${mediaType} details ${tmdbId}:`, error.response ? error.response.data : error.message);
    res.status(500).json({ message: 'An error occurred while fetching details from TMDB.' });
  }
});

// ============================================================================
// BOOKS (Google Books API)
// ============================================================================

function shapeGoogleBook(vol, existingMaps) {
  const info = vol?.volumeInfo || {};
  const sale = vol?.saleInfo || {};
  const access = vol?.accessInfo || {};
  const ids = Array.isArray(info.industryIdentifiers) ? info.industryIdentifiers : [];
  const isbn13 = ids.find((i) => i.type === 'ISBN_13')?.identifier || ids[0]?.identifier || null;
  const yearMatch = String(info.publishedDate || '').match(/\b(19\d{2}|20\d{2})\b/);
  const publishedYear = yearMatch ? parseInt(yearMatch[1], 10) : null;
  const rawThumb = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || null;
  const thumbnail = rawThumb ? rawThumb.replace(/^http:\/\//i, 'https://') : null;

  const existingWorkId = findExistingWorkId(
    existingMaps,
    [vol.id, isbn13],
    info.title || ''
  );

  return {
    googleBooksId: vol.id,
    isbn13,
    title: info.title || 'Untitled',
    subtitle: info.subtitle || '',
    authors: Array.isArray(info.authors) ? info.authors.join(', ') : '',
    publishedYear,
    publishedDate: info.publishedDate || '',
    publisher: info.publisher || '',
    description: info.description || '',
    pageCount: info.pageCount || null,
    categories: Array.isArray(info.categories) ? info.categories : [],
    thumbnail,
    previewLink: info.previewLink || null,
    webReaderLink: access.webReaderLink || null,
    buyLink: sale.buyLink || null,
    alreadyInDb: Boolean(existingWorkId),
    existingWorkId,
  };
}

function shapeOpenLibraryBook(doc, existingMaps) {
  const isbn13 = Array.isArray(doc.isbn)
    ? doc.isbn.find((x) => /^\d{13}$/.test(x)) || doc.isbn[0] || null
    : null;
  const coverId = doc.cover_i || null;
  const thumbnail = coverId ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg` : null;
  const workKey = doc.key || null;
  const previewLink = workKey ? `https://openlibrary.org${workKey}` : null;
  const existingWorkId = findExistingWorkId(existingMaps, [isbn13, workKey], doc.title || '');

  return {
    googleBooksId: workKey || isbn13 || normTitle(doc.title),
    isbn13,
    title: doc.title || 'Untitled',
    subtitle: doc.subtitle || '',
    authors: Array.isArray(doc.author_name) ? doc.author_name.join(', ') : '',
    publishedYear: doc.first_publish_year || null,
    publishedDate: doc.first_publish_year ? String(doc.first_publish_year) : '',
    publisher: Array.isArray(doc.publisher) ? doc.publisher[0] || '' : '',
    description: Array.isArray(doc.first_sentence) ? doc.first_sentence[0] || '' : (doc.first_sentence || ''),
    pageCount: doc.number_of_pages_median || null,
    categories: Array.isArray(doc.subject) ? doc.subject.slice(0, 5) : [],
    thumbnail,
    previewLink,
    webReaderLink: null,
    buyLink: null,
    sourceCatalog: 'Open Library',
    alreadyInDb: Boolean(existingWorkId),
    existingWorkId,
  };
}

async function searchOpenLibrary(query, existingMaps, sort = null, limit = 20) {
  const params = {
    q: query,
    limit,
    fields: 'key,title,subtitle,author_name,first_publish_year,publisher,isbn,cover_i,number_of_pages_median,subject,first_sentence',
  };
  if (sort) params.sort = sort;
  const olRes = await axios.get('https://openlibrary.org/search.json', {
    params,
    headers: { 'User-Agent': 'InnocenceArchiveBot/1.0 (+https://innocencearchive.org)' },
    timeout: 15000,
  });
  return (olRes.data?.docs || []).map((d) => shapeOpenLibraryBook(d, existingMaps));
}

// POST /api/admin/external-search/books — Search Google Books (with automatic Open Library fallback on 429/403)
router.post('/books', ...requireAdmin, async (req, res) => {
  const { query } = req.body || {};
  if (!query || typeof query !== 'string' || !query.trim()) {
    return res.status(400).json({ message: 'A search query (title, author, or ISBN) is required.' });
  }

  const existingMaps = await getExistingWorkMaps(['BOOK']);
  try {
    const params = {
      q: query.trim(),
      maxResults: 20,
      langRestrict: 'en',
      printType: 'books',
    };
    if (GOOGLE_BOOKS_API_KEY) params.key = GOOGLE_BOOKS_API_KEY;

    const gbRes = await axios.get(GOOGLE_BOOKS_BASE_URL, { params, timeout: 15000 });
    const items = (gbRes.data?.items || [])
      .map((v) => shapeGoogleBook(v, existingMaps))
      .filter((b) => !isFictionBook(b));
    return res.json(items);
  } catch (error) {
    const status = error.response?.status;
    console.warn(`Google Books search failed (${status || error.message}); falling back to Open Library.`);
    try {
      const fallbackItems = (await searchOpenLibrary(query.trim(), existingMaps, null, 20)).filter(
        (b) => !isFictionBook(b)
      );
      return res.json(fallbackItems);
    } catch (olErr) {
      console.error('Open Library fallback also failed:', olErr.message);
      return res.status(502).json({
        message: `Book search failed (Google Books HTTP ${status || 'error'}; Open Library fallback failed). Add GOOGLE_BOOKS_API_KEY in Render env vars to avoid shared-IP rate limits.`,
      });
    }
  }
});

// Non-fiction filter for Google Books & Open Library results
const FICTION_BOOK_RE = /\b(fiction|novels?|mystery|thrillers?|romance|fantasy|sci-fi|science fiction|comics?|graphic novels?|suspense|detective stories|young adult fiction|juvenile fiction)\b/i;
function isFictionBook(book) {
  const cats = Array.isArray(book?.categories) ? book.categories : [];
  if (cats.some((c) => /\bnon[\s-]?fiction\b/i.test(String(c)))) return false;
  return cats.some((c) => FICTION_BOOK_RE.test(String(c)));
}

// GET /api/admin/external-search/discover-books — Discover newest non-fiction wrongful-conviction books not yet in DB
router.get('/discover-books', ...requireAdmin, async (req, res) => {
  const hideExisting = req.query.hideExisting !== 'false';
  const queries = [
    '"wrongful conviction" -subject:fiction',
    '"wrongfully convicted" -subject:fiction',
    '"exonerated" prison memoir -subject:fiction',
    '"innocence project" exoneration -subject:fiction',
  ];

  try {
    const [existingMaps, dismissed] = await Promise.all([
      getExistingWorkMaps(['BOOK']),
      getDismissedSets('BOOK'),
    ]);
    const responses = await Promise.allSettled(
      queries.map((q) => {
        const params = {
          q,
          orderBy: 'newest',
          maxResults: 15,
          langRestrict: 'en',
          printType: 'books',
        };
        if (GOOGLE_BOOKS_API_KEY) params.key = GOOGLE_BOOKS_API_KEY;
        return axios.get(GOOGLE_BOOKS_BASE_URL, { params, timeout: 15000 });
      })
    );

    const seen = new Set();
    const results = [];
    for (const r of responses) {
      if (r.status !== 'fulfilled') continue;
      for (const vol of r.value.data?.items || []) {
        const shaped = shapeGoogleBook(vol, existingMaps);
        if (isFictionBook(shaped)) continue;
        if (isDismissedItem(dismissed, [shaped.googleBooksId, shaped.isbn13], shaped.title)) continue;
        const dedupKey = normTitle(shaped.title);
        if (!dedupKey || seen.has(dedupKey)) continue;
        seen.add(dedupKey);
        if (hideExisting && shaped.alreadyInDb) continue;
        results.push(shaped);
      }
    }

    // If Google Books rate-limited all queries on shared Render IP, automatically fall back to Open Library
    if (results.length === 0) {
      const olResponses = await Promise.allSettled([
        searchOpenLibrary('wrongful conviction', existingMaps, 'new', 20),
        searchOpenLibrary('wrongfully convicted', existingMaps, 'new', 20),
      ]);
      for (const r of olResponses) {
        if (r.status !== 'fulfilled') continue;
        for (const item of r.value) {
          if (isFictionBook(item)) continue;
          if (isDismissedItem(dismissed, [item.googleBooksId, item.isbn13], item.title)) continue;
          const dedupKey = normTitle(item.title);
          if (!dedupKey || seen.has(dedupKey)) continue;
          seen.add(dedupKey);
          if (hideExisting && item.alreadyInDb) continue;
          results.push(item);
        }
      }
    }

    results.sort((a, b) => (b.publishedYear || 0) - (a.publishedYear || 0));

    res.json({
      totalFound: results.length,
      queriesUsed: queries,
      results: results.slice(0, 40),
    });
  } catch (error) {
    console.error('Error discovering books:', error.message);
    res.status(500).json({ message: 'Failed to discover books.' });
  }
});

// ============================================================================
// PODCASTS (Apple Podcasts / iTunes Search API — Free, Zero API Key)
// ============================================================================

const ITUNES_SEARCH_URL = 'https://itunes.apple.com/search';

function shapePodcastResult(item, existingMaps) {
  const collectionId = item.collectionId ? String(item.collectionId) : null;
  const title = (item.collectionName || item.trackName || 'Untitled Podcast').trim();
  const feedUrl = item.feedUrl || null;
  const yearMatch = String(item.releaseDate || '').match(/\b(19\d{2}|20\d{2})\b/);
  const latestYear = yearMatch ? parseInt(yearMatch[1], 10) : null;

  const existingWorkId = findExistingWorkId(
    existingMaps,
    [collectionId, feedUrl],
    title
  );

  return {
    collectionId: collectionId || normTitle(title),
    title,
    creatorName: item.artistName || '',
    artworkUrl: item.artworkUrl600 || item.artworkUrl100 || null,
    feedUrl,
    applePodcastsUrl: item.collectionViewUrl || item.trackViewUrl || null,
    episodeCount: item.trackCount || null,
    latestYear,
    genres: Array.isArray(item.genres) ? item.genres.filter((g) => g !== 'Podcasts') : [],
    alreadyInDb: Boolean(existingWorkId),
    existingWorkId,
  };
}

function stripXmlHtml(str) {
  if (!str) return '';
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const FICTION_PODCAST_RE = /\b(fiction|comedy fiction|drama|science fiction|audio drama)\b/i;
function isFictionPodcast(p) {
  const genres = Array.isArray(p?.genres) ? p.genres : [];
  return genres.some((g) => FICTION_PODCAST_RE.test(String(g)));
}

// POST /api/admin/external-search/podcasts — Search Apple Podcasts by title, host, or topic (non-fiction only)
router.post('/podcasts', ...requireAdmin, async (req, res) => {
  const { query } = req.body;
  if (!query || typeof query !== 'string' || !query.trim()) {
    return res.status(400).json({ message: 'Search query is required.' });
  }

  try {
    const [itunesRes, existingMaps] = await Promise.all([
      axios.get(ITUNES_SEARCH_URL, {
        params: {
          term: query.trim(),
          media: 'podcast',
          entity: 'podcast',
          limit: 25,
          country: 'US',
        },
        timeout: 15000,
      }),
      getExistingWorkMaps(['PODCAST_SERIES']),
    ]);

    const items = Array.isArray(itunesRes.data?.results) ? itunesRes.data.results : [];
    const results = items
      .map((item) => shapePodcastResult(item, existingMaps))
      .filter((p) => !isFictionPodcast(p));
    res.json({ results });
  } catch (error) {
    console.error('Error searching Apple Podcasts:', error.message);
    res.status(502).json({ message: 'Failed to search Apple Podcasts.' });
  }
});

// GET /api/admin/external-search/discover-podcasts — Discover non-fiction wrongful-conviction podcasts not yet in DB
router.get('/discover-podcasts', ...requireAdmin, async (req, res) => {
  const hideExisting = req.query.hideExisting !== 'false';
  const queries = [
    'wrongful conviction',
    'wrongfully convicted',
    'innocence project',
    'exonerated',
    'false confession',
  ];

  try {
    const [existingMaps, dismissed] = await Promise.all([
      getExistingWorkMaps(['PODCAST_SERIES']),
      getDismissedSets('PODCAST'),
    ]);
    const responses = await Promise.allSettled(
      queries.map((term) =>
        axios.get(ITUNES_SEARCH_URL, {
          params: {
            term,
            media: 'podcast',
            entity: 'podcast',
            limit: 15,
            country: 'US',
          },
          timeout: 15000,
        })
      )
    );

    const seen = new Set();
    const results = [];
    for (const r of responses) {
      if (r.status !== 'fulfilled') continue;
      for (const item of r.value.data?.results || []) {
        const shaped = shapePodcastResult(item, existingMaps);
        if (isFictionPodcast(shaped)) continue;
        if (isDismissedItem(dismissed, [shaped.collectionId, shaped.feedUrl], shaped.title)) continue;
        const dedupKey = normTitle(shaped.title);
        if (!dedupKey || seen.has(dedupKey)) continue;
        seen.add(dedupKey);
        if (hideExisting && shaped.alreadyInDb) continue;
        results.push(shaped);
      }
    }

    results.sort((a, b) => (b.latestYear || 0) - (a.latestYear || 0) || (b.episodeCount || 0) - (a.episodeCount || 0));

    res.json({
      totalFound: results.length,
      queriesUsed: queries,
      results: results.slice(0, 40),
    });
  } catch (error) {
    console.error('Error discovering podcasts:', error.message);
    res.status(500).json({ message: 'Failed to discover podcasts.' });
  }
});

// POST /api/admin/external-search/podcast-feed-preview — Fetch show description & recent episodes from RSS feed
router.post('/podcast-feed-preview', ...requireAdmin, async (req, res) => {
  const { feedUrl } = req.body;
  if (!feedUrl || typeof feedUrl !== 'string' || !/^https?:\/\//i.test(feedUrl.trim())) {
    return res.status(400).json({ message: 'A valid http(s) feedUrl is required.' });
  }

  try {
    const response = await axios.get(feedUrl.trim(), {
      timeout: 12000,
      maxContentLength: 2 * 1024 * 1024,
      responseType: 'text',
      headers: { 'User-Agent': 'InnocenceArchiveBot/1.0' },
    });
    const xml = String(response.data || '');
    const channelSection = xml.split(/<item[\s>]/i)[0] || xml;

    const descMatch =
      channelSection.match(/<itunes:summary[^>]*>([\s\S]*?)<\/itunes:summary>/i) ||
      channelSection.match(/<description[^>]*>([\s\S]*?)<\/description>/i);
    const description = descMatch ? stripXmlHtml(descMatch[1]).slice(0, 2000) : '';

    const linkMatch = channelSection.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
    const websiteUrl = linkMatch ? stripXmlHtml(linkMatch[1]) : '';

    // Grab up to 5 latest episode titles/dates so admin can judge relevance
    const itemBlocks = xml.split(/<item[\s>]/i).slice(1, 6);
    const recentEpisodes = itemBlocks.map((block) => {
      const t = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const d = block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i);
      return {
        title: t ? stripXmlHtml(t[1]) : '(Untitled)',
        pubDate: d ? stripXmlHtml(d[1]) : '',
      };
    });

    res.json({ description, websiteUrl, recentEpisodes });
  } catch (error) {
    console.warn('Could not preview podcast RSS feed:', error.message);
    res.json({ description: '', websiteUrl: '', recentEpisodes: [] });
  }
});

// ============================================================================
// YOUTUBE VIDEO MEDIA (YouTube Data API v3 — Documentaries, TED Talks, Op-Docs)
// ============================================================================

function extractYouTubeVideoId(input) {
  const s = String(input || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const patterns = [
    /[?&]v=([A-Za-z0-9_-]{11})/,
    /youtu\.be\/([A-Za-z0-9_-]{11})/,
    /youtube\.com\/embed\/([A-Za-z0-9_-]{11})/,
    /youtube\.com\/shorts\/([A-Za-z0-9_-]{11})/,
    /youtube\.com\/live\/([A-Za-z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) return m[1];
  }
  return null;
}

function parseIsoDurationMinutes(iso) {
  if (!iso) return null;
  const m = String(iso).match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!m) return null;
  const hours = parseInt(m[1] || '0', 10);
  const mins = parseInt(m[2] || '0', 10);
  const secs = parseInt(m[3] || '0', 10);
  return Math.max(1, Math.round(hours * 60 + mins + secs / 60));
}

function shapeYouTubeVideo(v, existingMaps) {
  const id = typeof v.id === 'string' ? v.id : v.id?.videoId;
  const sn = v.snippet || {};
  const title = (sn.title || 'Untitled Video').trim();
  const publishedAt = sn.publishedAt || '';
  const yearMatch = publishedAt.match(/^(\d{4})/);
  const publishedYear = yearMatch ? parseInt(yearMatch[1], 10) : null;
  const thumb =
    sn.thumbnails?.high?.url ||
    sn.thumbnails?.medium?.url ||
    sn.thumbnails?.default?.url ||
    null;
  const watchUrl = id ? `https://www.youtube.com/watch?v=${id}` : null;
  const extKey = id ? `yt:${id}` : null;
  const existingWorkId = findExistingWorkId(existingMaps, [extKey, id, watchUrl], title);

  return {
    videoId: id,
    externalId: extKey,
    title,
    channelTitle: sn.channelTitle || '',
    publishedAt,
    publishedYear,
    description: sn.description || '',
    thumbnail: thumb,
    durationMinutes: parseIsoDurationMinutes(v.contentDetails?.duration),
    watchUrl,
    alreadyInDb: Boolean(existingWorkId),
    existingWorkId,
  };
}

// POST /api/admin/external-search/youtube — Lookup by YouTube URL/ID or search YouTube videos
router.post('/youtube', ...requireAdmin, async (req, res) => {
  const { query } = req.body || {};
  if (!query || typeof query !== 'string' || !query.trim()) {
    return res.status(400).json({ message: 'Enter a YouTube URL, video ID, or search query.' });
  }
  if (!YOUTUBE_API_KEY) {
    return res.status(500).json({ message: 'YOUTUBE_API_KEY is not configured in Render environment variables.' });
  }

  try {
    const existingMaps = await getExistingWorkMaps(['FILM', 'DOCUMENTARY', 'DOCUSERIES', 'TV_SERIES', 'OTHER']);
    const directId = extractYouTubeVideoId(query.trim());

    if (directId) {
      const vidRes = await axios.get(`${YOUTUBE_BASE_URL}/videos`, {
        params: { part: 'snippet,contentDetails', id: directId, key: YOUTUBE_API_KEY },
        timeout: 15000,
      });
      const items = (vidRes.data?.items || []).map((v) => shapeYouTubeVideo(v, existingMaps));
      return res.json({ mode: 'direct', results: items });
    }

    const searchRes = await axios.get(`${YOUTUBE_BASE_URL}/search`, {
      params: {
        part: 'snippet',
        type: 'video',
        maxResults: 15,
        q: query.trim(),
        relevanceLanguage: 'en',
        safeSearch: 'moderate',
        key: YOUTUBE_API_KEY,
      },
      timeout: 15000,
    });
    const ids = (searchRes.data?.items || []).map((it) => it.id?.videoId).filter(Boolean);
    if (ids.length === 0) return res.json({ mode: 'search', results: [] });

    const detailsRes = await axios.get(`${YOUTUBE_BASE_URL}/videos`, {
      params: { part: 'snippet,contentDetails', id: ids.join(','), key: YOUTUBE_API_KEY },
      timeout: 15000,
    });
    const results = (detailsRes.data?.items || []).map((v) => shapeYouTubeVideo(v, existingMaps));
    return res.json({ mode: 'search', results });
  } catch (error) {
    console.error('YouTube search error:', error.response?.data || error.message);
    return res.status(502).json({
      message: error.response?.data?.error?.message || 'Failed to query YouTube Data API.',
    });
  }
});

// GET /api/admin/external-search/discover-youtube — Discover wrongful-conviction docs & TED talks on YouTube
router.get('/discover-youtube', ...requireAdmin, async (req, res) => {
  if (!YOUTUBE_API_KEY) {
    return res.status(500).json({ message: 'YOUTUBE_API_KEY is not configured in Render environment variables.' });
  }
  const hideExisting = req.query.hideExisting !== 'false';
  const queries = [
    '"wrongful conviction" documentary',
    '"innocence project" documentary',
    '"wrongfully convicted" TED talk',
  ];

  try {
    const [existingMaps, dismissed] = await Promise.all([
      getExistingWorkMaps(['FILM', 'DOCUMENTARY', 'DOCUSERIES', 'TV_SERIES', 'OTHER']),
      getDismissedSets('FILM'),
    ]);

    const searchResponses = await Promise.allSettled(
      queries.map((q) =>
        axios.get(`${YOUTUBE_BASE_URL}/search`, {
          params: {
            part: 'snippet',
            type: 'video',
            videoDuration: 'medium',
            maxResults: 10,
            q,
            relevanceLanguage: 'en',
            key: YOUTUBE_API_KEY,
          },
          timeout: 15000,
        })
      )
    );

    const idSet = new Set();
    for (const r of searchResponses) {
      if (r.status !== 'fulfilled') continue;
      for (const it of r.value.data?.items || []) {
        if (it.id?.videoId) idSet.add(it.id.videoId);
      }
    }

    const allIds = Array.from(idSet).slice(0, 35);
    if (allIds.length === 0) return res.json({ totalFound: 0, results: [] });

    const detailsRes = await axios.get(`${YOUTUBE_BASE_URL}/videos`, {
      params: { part: 'snippet,contentDetails', id: allIds.join(','), key: YOUTUBE_API_KEY },
      timeout: 15000,
    });

    const results = [];
    for (const v of detailsRes.data?.items || []) {
      const shaped = shapeYouTubeVideo(v, existingMaps);
      if (isDismissedItem(dismissed, [shaped.externalId, shaped.videoId], shaped.title)) continue;
      if (hideExisting && shaped.alreadyInDb) continue;
      results.push(shaped);
    }

    results.sort((a, b) => (b.publishedYear || 0) - (a.publishedYear || 0));
    res.json({ totalFound: results.length, queriesUsed: queries, results });
  } catch (error) {
    console.error('YouTube discovery error:', error.response?.data || error.message);
    res.status(502).json({
      message: error.response?.data?.error?.message || 'Failed to discover YouTube videos.',
    });
  }
});

module.exports = router;
