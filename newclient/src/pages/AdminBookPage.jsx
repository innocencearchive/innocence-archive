// src/pages/AdminBookPage.jsx
// Dedicated Book Ingest & Discovery Tool connected to Google Books API (/admin/book/add)
// Supports:
//   - Search Google Books by title, author, or ISBN (flags books already in archive)
//   - Discover New Books (scans wrongful-conviction & exoneration queries sorted by newest, hiding existing titles)
//   - Review, link featured Individuals, and save directly into MediaWork + BookPurchaseDetails + primary MediaItem

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Search,
  Compass,
  PlusCircle,
  Save,
  XCircle,
  AlertTriangle,
  Loader2,
  ExternalLink,
  User,
  X,
  CheckCircle2,
  Edit3,
  Database,
} from 'lucide-react';
import apiClient from '../apiClient';
import { BRONZE_COLOR, BRONZE_BORDER } from '../components/themeconstants';

const EMPTY_BOOK = {
  title: '',
  subtitle: '',
  creatorName: '',
  publicationOrReleaseYear: '',
  publisherOrNetwork: '',
  focusOrTheme: '',
  summaryNotes: '',
  imagePath: '',
  externalId: '',
  sourceUrl: '',
  pageCount: '',
  googleBooksPreviewLink: '',
  googleBooksWebReaderLink: '',
  googleBooksBuyLink: '',
  googleBooksCategories: [],
};

function AdminBookPage() {
  const navigate = useNavigate();

  const [mode, setMode] = useState('search'); // 'search' | 'review'
  const [editingWorkId, setEditingWorkId] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [results, setResults] = useState([]);
  const [resultsHeading, setResultsHeading] = useState('Google Books Search Results');
  const [loading, setLoading] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  // Edit Existing in Archive search
  const [archiveSearch, setArchiveSearch] = useState('');
  const [archiveResults, setArchiveResults] = useState([]);
  const [searchingArchive, setSearchingArchive] = useState(false);

  const [bookData, setBookData] = useState(EMPTY_BOOK);

  // Individual linker
  const [linkedIndividuals, setLinkedIndividuals] = useState([]);
  const [indSearch, setIndSearch] = useState('');
  const [indResults, setIndResults] = useState([]);

  useEffect(() => {
    const q = indSearch.trim();
    if (q.length < 2) {
      setIndResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await apiClient.get(`/news/admin/search-individuals?q=${encodeURIComponent(q)}`);
        setIndResults(res.data || []);
      } catch {
        setIndResults([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [indSearch]);

  const handleSearchBooks = async (e) => {
    e.preventDefault();
    if (!searchTerm.trim()) {
      setError('Enter a book title, author, or ISBN to search Google Books.');
      return;
    }
    setLoading(true);
    setError(null);
    setSuccessMessage(null);
    setResults([]);
    try {
      const res = await apiClient.post('/admin/external-search/books', { query: searchTerm.trim() });
      const list = res.data || [];
      setResults(list);
      setResultsHeading(`Google Books Results for "${searchTerm.trim()}"`);
      setSuccessMessage(
        list.length > 0
          ? `Found ${list.length} book(s). Select one to review and ingest.`
          : 'No books found on Google Books for that query.'
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to search Google Books.');
    } finally {
      setLoading(false);
    }
  };

  const handleDiscoverBooks = async () => {
    setDiscovering(true);
    setError(null);
    setSuccessMessage(null);
    setResults([]);
    try {
      const res = await apiClient.get('/admin/external-search/discover-books?hideExisting=true');
      const list = res.data?.results || [];
      setResults(list);
      setResultsHeading('Discover: New Wrongful-Conviction Books (Not Yet in Archive)');
      setSuccessMessage(
        list.length > 0
          ? `Found ${list.length} book candidate(s) not yet in your archive (newest first).`
          : 'No new unseen books found right now.'
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to discover books from Google Books.');
    } finally {
      setDiscovering(false);
    }
  };

  const handleSelectBook = (b) => {
    setError(null);
    setSuccessMessage(null);
    setLinkedIndividuals([]);
    setBookData({
      title: b.title || '',
      subtitle: b.subtitle || '',
      creatorName: b.authors || '',
      publicationOrReleaseYear: b.publishedYear ? String(b.publishedYear) : '',
      publisherOrNetwork: b.publisher || '',
      focusOrTheme: Array.isArray(b.categories) ? b.categories.join(', ') : '',
      summaryNotes: b.description || '',
      imagePath: b.thumbnail || '',
      externalId: b.isbn13 || b.googleBooksId || '',
      sourceUrl: b.previewLink || '',
      pageCount: b.pageCount ? String(b.pageCount) : '',
      googleBooksPreviewLink: b.previewLink || '',
      googleBooksWebReaderLink: b.webReaderLink || '',
      googleBooksBuyLink: b.buyLink || '',
      googleBooksCategories: Array.isArray(b.categories) ? b.categories : [],
    });
    setMode('review');
  };

  const loadExistingBook = async (workId) => {
    setLoading(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await apiClient.get(`/admin/mediaworks/${workId}`);
      const w = res.data;
      const bpd = w.bookPurchaseDetails || {};
      setEditingWorkId(w.id);
      setBookData({
        title: w.title || '',
        subtitle: bpd.subtitle || '',
        creatorName: w.creatorName || '',
        publicationOrReleaseYear: w.publicationOrReleaseYear ? String(w.publicationOrReleaseYear) : '',
        publisherOrNetwork: w.publisherOrNetwork || '',
        focusOrTheme: w.focusOrTheme || '',
        summaryNotes: w.summaryNotes || '',
        imagePath: w.imagePath || '',
        externalId: w.externalId || '',
        sourceUrl: w.sourceUrl || '',
        pageCount: bpd.pageCount ? String(bpd.pageCount) : '',
        googleBooksPreviewLink: bpd.googleBooksPreviewLink || '',
        googleBooksWebReaderLink: bpd.googleBooksWebReaderLink || '',
        googleBooksBuyLink: bpd.googleBooksBuyLink || '',
        googleBooksCategories: bpd.googleBooksCategories || [],
      });
      setLinkedIndividuals(w.linkedIndividuals || []);
      setMode('review');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load existing book from archive.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const q = archiveSearch.trim();
    if (q.length < 2) {
      setArchiveResults([]);
      return;
    }
    setSearchingArchive(true);
    const t = setTimeout(async () => {
      try {
        const res = await apiClient.get(`/admin/mediaworks?workType=BOOK&search=${encodeURIComponent(q)}`);
        setArchiveResults((res.data || []).slice(0, 12));
      } catch {
        setArchiveResults([]);
      } finally {
        setSearchingArchive(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [archiveSearch]);

  const handleSaveBook = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccessMessage(null);

    const payload = {
      title: bookData.title,
      workType: 'BOOK',
      creatorName: bookData.creatorName,
      publicationOrReleaseYear: bookData.publicationOrReleaseYear
        ? parseInt(bookData.publicationOrReleaseYear, 10)
        : null,
      publisherOrNetwork: bookData.publisherOrNetwork,
      focusOrTheme: bookData.focusOrTheme,
      summaryNotes: bookData.summaryNotes,
      imagePath: bookData.imagePath,
      externalId: bookData.externalId,
      sourceUrl: bookData.sourceUrl || bookData.googleBooksPreviewLink || null,
      sourcingCredit: 'Book metadata sourced from Google Books.',
      ingestionSource: editingWorkId ? 'admin_book_edit' : 'admin_book_google_books',
      aiGenerated: false,
      verificationStatus: editingWorkId ? 'VERIFIED' : 'UNVERIFIED',
      individualIds: linkedIndividuals.map((i) => i.id),
      bookPurchaseDetails: {
        subtitle: bookData.subtitle || null,
        pageCount: bookData.pageCount ? parseInt(bookData.pageCount, 10) : null,
        googleBooksPreviewLink: bookData.googleBooksPreviewLink || null,
        googleBooksWebReaderLink: bookData.googleBooksWebReaderLink || null,
        googleBooksBuyLink: bookData.googleBooksBuyLink || null,
        googleBooksCategories: bookData.googleBooksCategories || [],
      },
    };

    try {
      const res = editingWorkId
        ? await apiClient.put(`/admin/mediaworks/${editingWorkId}`, payload)
        : await apiClient.post('/admin/mediaworks', payload);
      const saved = res.data;
      setSuccessMessage(
        editingWorkId
          ? `Book "${saved.title}" updated (ID #${saved.id})${
              linkedIndividuals.length ? ` — ${linkedIndividuals.length} linked individual(s)` : ''
            }.`
          : `Book "${saved.title}" added to archive (ID #${saved.id})${
              linkedIndividuals.length ? ` and linked to ${linkedIndividuals.length} individual(s)` : ''
            }!`
      );
      setEditingWorkId(null);
      setBookData(EMPTY_BOOK);
      setLinkedIndividuals([]);
      setMode('search');
      setResults((prev) =>
        prev.map((r) =>
          r.title === saved.title ? { ...r, alreadyInDb: true, existingWorkId: saved.id } : r
        )
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save book.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 p-4 md:p-8 text-gray-200">
      <div className="max-w-4xl mx-auto bg-gray-800 p-6 md:p-8 rounded-lg shadow-xl space-y-6">
        <div className="flex items-center border-b border-gray-700 pb-3">
          <BookOpen size={28} className={`mr-3 ${BRONZE_COLOR}`} />
          <div>
            <h1 className={`text-2xl md:text-3xl font-semibold ${BRONZE_COLOR}`}>
              {mode === 'search'
                ? 'Books Ingest & Discovery (Non-Fiction)'
                : editingWorkId
                  ? `Edit Existing Book (#${editingWorkId}): ${bookData.title}`
                  : bookData.title
                    ? `Review & Add Book: ${bookData.title}`
                    : 'Add Book Manually'}
            </h1>
            <p className="text-xs text-gray-400 mt-0.5">
              Search Google Books by title, author, or ISBN, or discover newly published wrongful-conviction books not yet in your archive.
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 bg-red-900/30 border border-red-700 text-red-300 rounded-md flex items-center text-sm">
            <AlertTriangle size={18} className="mr-2 shrink-0" /> {error}
          </div>
        )}
        {successMessage && !error && (
          <div className="p-3 bg-emerald-950/60 border border-emerald-700 text-emerald-200 rounded-md flex items-center text-sm">
            <CheckCircle2 size={18} className="mr-2 shrink-0" /> {successMessage}
          </div>
        )}

        {mode === 'search' && (
          <>
            <form onSubmit={handleSearchBooks} className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="e.g., Just Mercy, The Sun Does Shine, or ISBN..."
                  className="flex-grow p-2.5 bg-gray-700 border border-gray-600 rounded-md text-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <button
                  type="submit"
                  disabled={loading || discovering}
                  className={`py-2.5 px-4 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-md flex items-center disabled:opacity-50 text-sm ${BRONZE_BORDER} border-2`}
                >
                  {loading ? <Loader2 className="animate-spin h-4 w-4 mr-1.5" /> : <Search size={17} className="mr-1.5" />}
                  Search Google Books
                </button>
                <button
                  type="button"
                  disabled={loading || discovering}
                  onClick={handleDiscoverBooks}
                  className="py-2.5 px-4 bg-emerald-700 hover:bg-emerald-600 text-white font-semibold rounded-md flex items-center disabled:opacity-50 text-sm"
                >
                  {discovering ? <Loader2 className="animate-spin h-4 w-4 mr-1.5" /> : <Compass size={17} className="mr-1.5" />}
                  Discover New Books
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const cleaned = searchTerm.trim();
                    const isIsbn = /^(?:97[89])?[\d-]{9,16}[\dXx]$/.test(cleaned);
                    setEditingWorkId(null);
                    setBookData({
                      ...EMPTY_BOOK,
                      title: isIsbn ? '' : cleaned,
                      externalId: isIsbn ? cleaned.replace(/-/g, '') : '',
                    });
                    setLinkedIndividuals([]);
                    setError(null);
                    setSuccessMessage(null);
                    setMode('review');
                  }}
                  className="py-2.5 px-4 bg-gray-700 hover:bg-gray-600 text-gray-100 font-semibold rounded-md flex items-center text-sm border border-gray-600"
                >
                  <PlusCircle size={17} className="mr-1.5" />
                  Add Manually
                </button>
              </div>
            </form>

            {/* Edit Existing Book in Archive */}
            <div className="p-4 bg-gray-900/60 border border-gray-700 rounded-lg space-y-2">
              <label className="block text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                <Database size={14} /> Edit Existing Book in Your Archive (link individuals or update details)
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={archiveSearch}
                  onChange={(e) => setArchiveSearch(e.target.value)}
                  placeholder="Type title or author of an existing book in your DB..."
                  className="w-full p-2 bg-gray-800 border border-gray-700 rounded text-sm text-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
                {searchingArchive && (
                  <Loader2 size={15} className="animate-spin text-amber-400 absolute right-3 top-2.5" />
                )}
              </div>
              {archiveResults.length > 0 && (
                <ul className="divide-y divide-gray-800 bg-gray-800 border border-gray-700 rounded max-h-48 overflow-y-auto text-xs">
                  {archiveResults.map((w) => (
                    <li key={w.id} className="flex items-center justify-between px-3 py-2 hover:bg-gray-700/60">
                      <div className="min-w-0 pr-2">
                        <span className="font-semibold text-gray-100">{w.title}</span>
                        <span className="text-gray-400 ml-2">
                          {w.creatorName ? `by ${w.creatorName}` : ''}
                          {w.publicationOrReleaseYear ? ` (${w.publicationOrReleaseYear})` : ''}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setArchiveSearch('');
                          setArchiveResults([]);
                          loadExistingBook(w.id);
                        }}
                        className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded text-xs font-medium shrink-0 inline-flex items-center gap-1"
                      >
                        <Edit3 size={12} /> Edit
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {(loading || discovering) && (
              <div className="py-10 text-center">
                <Loader2 className="animate-spin h-8 w-8 text-amber-500 mx-auto" />
              </div>
            )}

            {!loading && !discovering && results.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-base font-semibold text-gray-300">{resultsHeading}:</h2>
                <ul className="space-y-3 max-h-[540px] overflow-y-auto pr-2">
                  {results.map((b) => (
                    <li
                      key={b.googleBooksId}
                      className="p-3.5 bg-gray-700/80 border border-gray-600/60 rounded-lg flex items-start gap-3.5 hover:bg-gray-700 transition-colors"
                    >
                      {b.thumbnail ? (
                        <img
                          src={b.thumbnail}
                          alt=""
                          className="w-12 h-18 object-cover rounded shrink-0 bg-gray-600"
                        />
                      ) : (
                        <div className="w-12 h-16 rounded shrink-0 bg-gray-600 flex items-center justify-center text-gray-400">
                          <BookOpen size={20} />
                        </div>
                      )}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {b.previewLink ? (
                            <a
                              href={b.previewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-amber-300 hover:text-amber-200 hover:underline text-sm inline-flex items-center gap-1"
                            >
                              {b.title}
                              {b.publishedYear ? ` (${b.publishedYear})` : ''}
                              <ExternalLink size={12} className="shrink-0 opacity-75" />
                            </a>
                          ) : (
                            <span className="font-semibold text-amber-300 text-sm">
                              {b.title}
                              {b.publishedYear ? ` (${b.publishedYear})` : ''}
                            </span>
                          )}
                          {b.alreadyInDb && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-900/70 text-emerald-200 border border-emerald-700">
                              Already in Archive (#{b.existingWorkId})
                            </span>
                          )}
                        </div>
                        {b.subtitle && <p className="text-xs text-gray-300 italic">{b.subtitle}</p>}
                        <p className="text-xs text-gray-300">
                          {b.authors ? `By ${b.authors}` : 'Author unknown'}
                          {b.publisher ? ` · ${b.publisher}` : ''}
                          {b.isbn13 ? ` · ISBN: ${b.isbn13}` : ''}
                        </p>
                        {b.description && <p className="text-xs text-gray-400 line-clamp-2">{b.description}</p>}
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px]">
                          {b.previewLink && (
                            <a
                              href={b.previewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 hover:underline"
                            >
                              <ExternalLink size={11} />
                              {b.sourceCatalog === 'Open Library' ? 'View on Open Library' : 'Preview on Google Books'}
                            </a>
                          )}
                          <a
                            href={`https://www.amazon.com/s?k=${encodeURIComponent(b.isbn13 || `${b.title} ${b.authors || ''}`.trim())}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 hover:underline"
                          >
                            <ExternalLink size={11} /> Check on Amazon
                          </a>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (b.alreadyInDb && b.existingWorkId) {
                            loadExistingBook(b.existingWorkId);
                          } else {
                            setEditingWorkId(null);
                            handleSelectBook(b);
                          }
                        }}
                        className={`py-1.5 px-3 text-white text-xs font-medium rounded-md self-center shrink-0 ${
                          b.alreadyInDb ? 'bg-amber-600 hover:bg-amber-700' : 'bg-sky-600 hover:bg-sky-700'
                        }`}
                      >
                        {b.alreadyInDb ? 'Edit Existing' : 'Select & Ingest'}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}

        {mode === 'review' && (
          <form onSubmit={handleSaveBook} className="space-y-4">
            {bookData.imagePath && (
              <div className="flex justify-center">
                <img src={bookData.imagePath} alt={bookData.title} className="h-44 rounded shadow-lg" />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-gray-400 mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={bookData.title}
                  onChange={(e) => setBookData({ ...bookData, title: e.target.value })}
                  className="w-full p-2 bg-gray-700 border border-gray-600 rounded text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1">Subtitle</label>
                <input
                  type="text"
                  value={bookData.subtitle}
                  onChange={(e) => setBookData({ ...bookData, subtitle: e.target.value })}
                  className="w-full p-2 bg-gray-700 border border-gray-600 rounded text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1">Author(s)</label>
                <input
                  type="text"
                  value={bookData.creatorName}
                  onChange={(e) => setBookData({ ...bookData, creatorName: e.target.value })}
                  className="w-full p-2 bg-gray-700 border border-gray-600 rounded text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Year</label>
                  <input
                    type="number"
                    value={bookData.publicationOrReleaseYear}
                    onChange={(e) => setBookData({ ...bookData, publicationOrReleaseYear: e.target.value })}
                    className="w-full p-2 bg-gray-700 border border-gray-600 rounded text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Pages</label>
                  <input
                    type="number"
                    value={bookData.pageCount}
                    onChange={(e) => setBookData({ ...bookData, pageCount: e.target.value })}
                    className="w-full p-2 bg-gray-700 border border-gray-600 rounded text-sm text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1">Publisher</label>
                <input
                  type="text"
                  value={bookData.publisherOrNetwork}
                  onChange={(e) => setBookData({ ...bookData, publisherOrNetwork: e.target.value })}
                  className="w-full p-2 bg-gray-700 border border-gray-600 rounded text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-400 mb-1">ISBN / External ID</label>
                <input
                  type="text"
                  value={bookData.externalId}
                  onChange={(e) => setBookData({ ...bookData, externalId: e.target.value })}
                  className="w-full p-2 bg-gray-700 border border-gray-600 rounded text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1">Summary / Description</label>
              <textarea
                rows={4}
                value={bookData.summaryNotes}
                onChange={(e) => setBookData({ ...bookData, summaryNotes: e.target.value })}
                className="w-full p-2 bg-gray-700 border border-gray-600 rounded text-sm text-white"
              />
            </div>

            {/* Link Featured Individuals */}
            <div className="p-3.5 bg-gray-900/60 border border-gray-700 rounded-md space-y-2">
              <label className="block text-xs font-semibold text-amber-300">
                Link Featured Individuals (optional)
              </label>
              {linkedIndividuals.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {linkedIndividuals.map((ind) => (
                    <span
                      key={ind.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-950/70 border border-amber-600/60 text-amber-200 text-xs"
                    >
                      <User size={11} /> {ind.firstName} {ind.lastName}
                      <button
                        type="button"
                        onClick={() => setLinkedIndividuals((prev) => prev.filter((x) => x.id !== ind.id))}
                        className="ml-0.5 text-amber-400 hover:text-white"
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <input
                type="text"
                value={indSearch}
                onChange={(e) => setIndSearch(e.target.value)}
                placeholder="Type an individual's name to link (e.g., Anthony Ray Hinton)..."
                className="w-full p-2 bg-gray-800 border border-gray-700 rounded text-xs text-white"
              />
              {indResults.length > 0 && (
                <div className="max-h-32 overflow-y-auto divide-y divide-gray-800 bg-gray-800 border border-gray-700 rounded text-xs">
                  {indResults.map((hit) => (
                    <button
                      key={hit.id}
                      type="button"
                      onClick={() => {
                        if (!linkedIndividuals.some((x) => x.id === hit.id)) {
                          setLinkedIndividuals((prev) => [...prev, hit]);
                        }
                        setIndSearch('');
                        setIndResults([]);
                      }}
                      className="w-full text-left px-2.5 py-1.5 hover:bg-gray-700 text-gray-200 flex justify-between"
                    >
                      <span>{hit.firstName} {hit.lastName}</span>
                      <span className="text-gray-400">{hit.caseLocationState || ''}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {bookData.googleBooksPreviewLink && (
              <p className="text-xs text-gray-400">
                Google Books Preview:{' '}
                <a
                  href={bookData.googleBooksPreviewLink}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sky-400 hover:underline inline-flex items-center gap-1"
                >
                  Open Preview <ExternalLink size={11} />
                </a>
              </p>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setMode('search')}
                className="py-2 px-4 border border-gray-600 hover:bg-gray-700 text-gray-300 text-sm font-medium rounded-md flex items-center"
              >
                <XCircle size={16} className="mr-1.5" /> Back to Results
              </button>
              <button
                type="submit"
                disabled={saving}
                className={`py-2 px-4 bg-green-600 hover:bg-green-700 text-white text-sm font-semibold rounded-md flex items-center disabled:opacity-50 ${BRONZE_BORDER} border-2`}
              >
                {saving ? <Loader2 className="animate-spin h-4 w-4 mr-1.5" /> : <Save size={16} className="mr-1.5" />}
                {saving ? 'Saving...' : 'Add Book to Archive'}
              </button>
            </div>
          </form>
        )}

        <div className="pt-4 text-center border-t border-gray-700/60">
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="text-sm text-amber-500 hover:text-amber-400 hover:underline"
          >
            &larr; Back to Admin Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}

export default AdminBookPage;
