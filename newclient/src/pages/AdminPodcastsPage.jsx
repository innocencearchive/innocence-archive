// src/pages/AdminPodcastsPage.jsx
// Podcast Ingest, Discovery & Pipeline Monitor (/admin/podcasts)
// Tabs:
//   1. Discover & Add Podcasts (Apple Podcasts Search, Discover New Podcasts, Add Manually, RSS preview & Individual linking)
//   2. Pipeline Monitor & Episodes (Configured feeds, Podcast Series in DB, Recent Episodes with 1-click Verify)

import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Radio,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Edit3,
  Search,
  Compass,
  PlusCircle,
  Save,
  XCircle,
  Loader2,
  User,
  X,
  Rss,
  AlertTriangle,
  Database,
} from 'lucide-react';
import apiClient from '../apiClient';
import { BRONZE_COLOR, BRONZE_BORDER } from '../components/themeconstants';

const EMPTY_PODCAST = {
  title: '',
  creatorName: '',
  publisherOrNetwork: '',
  publicationOrReleaseYear: '',
  focusOrTheme: '',
  summaryNotes: '',
  imagePath: '',
  externalId: '',
  sourceUrl: '',
  feedUrl: '',
};

function AdminPodcastsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'add' ? 'discover' : 'discover';
  const [activeTab, setActiveTab] = useState(
    searchParams.get('tab') === 'monitor' ? 'monitor' : initialTab
  );

  // --- Tab 1: Discover & Ingest State ---
  const [ingestMode, setIngestMode] = useState('search'); // 'search' | 'review'
  const [editingWorkId, setEditingWorkId] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [results, setResults] = useState([]);
  const [resultsHeading, setResultsHeading] = useState('Apple Podcasts Search Results');
  const [searching, setSearching] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [loadingFeedPreview, setLoadingFeedPreview] = useState(false);
  const [recentFeedEpisodes, setRecentFeedEpisodes] = useState([]);
  const [saving, setSaving] = useState(false);
  const [podcastData, setPodcastData] = useState(EMPTY_PODCAST);
  const [linkedIndividuals, setLinkedIndividuals] = useState([]);
  const [indSearch, setIndSearch] = useState('');
  const [indResults, setIndResults] = useState([]);
  const [successMessage, setSuccessMessage] = useState(null);

  // Edit Existing in Archive search
  const [archiveSearch, setArchiveSearch] = useState('');
  const [archiveResults, setArchiveResults] = useState([]);
  const [searchingArchive, setSearchingArchive] = useState(false);

  // --- Tab 2: Pipeline Monitor State ---
  const [data, setData] = useState({ configuredFeeds: [], series: [], recentEpisodes: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [verifyingId, setVerifyingId] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get('/admin/tools/podcasts');
      setData(res.data || { configuredFeeds: [], series: [], recentEpisodes: [] });
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to load podcast pipeline data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'add') setActiveTab('discover');
    else if (tabParam === 'monitor') setActiveTab('monitor');
  }, [searchParams]);

  // Individual typeahead for linking featured exonerees/cases
  useEffect(() => {
    if (indSearch.trim().length < 2) {
      setIndResults([]);
      return;
    }
    const t = setTimeout(() => {
      apiClient
        .get(`/news/admin/search-individuals?q=${encodeURIComponent(indSearch.trim())}`)
        .then((res) => setIndResults(res.data || []))
        .catch(() => {});
    }, 220);
    return () => clearTimeout(t);
  }, [indSearch]);

  const handleSearchPodcasts = async (e) => {
    e.preventDefault();
    if (!searchTerm.trim()) {
      setError('Please enter a podcast title, host, or topic to search.');
      return;
    }
    setSearching(true);
    setError(null);
    setSuccessMessage(null);
    setResults([]);
    setResultsHeading(`Apple Podcasts results for "${searchTerm.trim()}"`);
    try {
      const res = await apiClient.post('/admin/external-search/podcasts', {
        query: searchTerm.trim(),
      });
      const list = res.data?.results || [];
      setResults(list);
      if (list.length === 0) {
        setError('No podcasts found on Apple Podcasts. Try a shorter query or click Add Manually.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Podcast search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleDiscoverPodcasts = async () => {
    setDiscovering(true);
    setError(null);
    setSuccessMessage(null);
    setResults([]);
    setResultsHeading('Discovered Wrongful-Conviction Podcasts (Not Yet in Archive)');
    try {
      const res = await apiClient.get('/admin/external-search/discover-podcasts?hideExisting=true');
      const list = res.data?.results || [];
      setResults(list);
      if (list.length === 0) {
        setSuccessMessage('All discovered podcasts are already in your archive!');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Podcast discovery failed.');
    } finally {
      setDiscovering(false);
    }
  };

  const handleSelectPodcast = async (p) => {
    setPodcastData({
      title: p.title || '',
      creatorName: p.creatorName || '',
      publisherOrNetwork: p.creatorName || '',
      publicationOrReleaseYear: p.latestYear ? String(p.latestYear) : '',
      focusOrTheme: (p.genres || []).join(', '),
      summaryNotes: '',
      imagePath: p.artworkUrl || '',
      externalId: p.collectionId || p.feedUrl || '',
      sourceUrl: p.applePodcastsUrl || p.feedUrl || '',
      feedUrl: p.feedUrl || '',
    });
    setLinkedIndividuals([]);
    setRecentFeedEpisodes([]);
    setError(null);
    setSuccessMessage(null);
    setIngestMode('review');

    if (p.feedUrl) {
      setLoadingFeedPreview(true);
      try {
        const res = await apiClient.post('/admin/external-search/podcast-feed-preview', {
          feedUrl: p.feedUrl,
        });
        const desc = res.data?.description || '';
        const eps = res.data?.recentEpisodes || [];
        setRecentFeedEpisodes(eps);
        if (desc) {
          setPodcastData((prev) => ({ ...prev, summaryNotes: prev.summaryNotes || desc }));
        }
      } catch {
        // Non-fatal; user can still edit summary manually
      } finally {
        setLoadingFeedPreview(false);
      }
    }
  };

  const loadExistingPodcast = async (workId) => {
    setError(null);
    setSuccessMessage(null);
    setLoadingFeedPreview(true);
    try {
      const res = await apiClient.get(`/admin/mediaworks/${workId}`);
      const w = res.data;
      setEditingWorkId(w.id);
      setPodcastData({
        title: w.title || '',
        creatorName: w.creatorName || '',
        publisherOrNetwork: w.publisherOrNetwork || '',
        publicationOrReleaseYear: w.publicationOrReleaseYear ? String(w.publicationOrReleaseYear) : '',
        focusOrTheme: w.focusOrTheme || '',
        summaryNotes: w.summaryNotes || '',
        imagePath: w.imagePath || '',
        externalId: w.externalId || '',
        sourceUrl: w.sourceUrl || '',
        feedUrl: '',
      });
      setLinkedIndividuals(w.linkedIndividuals || []);
      setRecentFeedEpisodes([]);
      setActiveTab('discover');
      setIngestMode('review');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load existing podcast series.');
    } finally {
      setLoadingFeedPreview(false);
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
        const res = await apiClient.get(
          `/admin/mediaworks?workType=PODCAST_SERIES&search=${encodeURIComponent(q)}`
        );
        setArchiveResults((res.data || []).slice(0, 12));
      } catch {
        setArchiveResults([]);
      } finally {
        setSearchingArchive(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [archiveSearch]);

  const handleSavePodcast = async (e) => {
    e.preventDefault();
    if (!podcastData.title.trim()) {
      setError('Podcast title is required.');
      return;
    }
    setSaving(true);
    setError(null);
    setSuccessMessage(null);

    const payload = {
      title: podcastData.title.trim(),
      workType: 'PODCAST_SERIES',
      creatorName: podcastData.creatorName.trim() || null,
      publisherOrNetwork: podcastData.publisherOrNetwork.trim() || null,
      publicationOrReleaseYear: podcastData.publicationOrReleaseYear
        ? parseInt(podcastData.publicationOrReleaseYear, 10)
        : null,
      focusOrTheme: podcastData.focusOrTheme.trim() || null,
      summaryNotes: podcastData.summaryNotes.trim() || null,
      imagePath: podcastData.imagePath.trim() || null,
      externalId: podcastData.externalId.trim() || null,
      sourceUrl: podcastData.sourceUrl.trim() || podcastData.feedUrl.trim() || null,
      aiGenerated: false,
      verificationStatus: 'VERIFIED',
      ingestionSource: editingWorkId ? 'admin_podcast_edit' : 'admin_apple_podcasts_ingest',
      individualIds: linkedIndividuals.map((i) => i.id),
    };

    try {
      const res = editingWorkId
        ? await apiClient.put(`/admin/mediaworks/${editingWorkId}`, payload)
        : await apiClient.post('/admin/mediaworks', payload);
      const saved = res.data;
      setSuccessMessage(
        editingWorkId
          ? `Updated podcast series "${saved.title}" (ID #${saved.id})${
              linkedIndividuals.length ? ` — ${linkedIndividuals.length} linked individual(s)` : ''
            }.`
          : `Saved podcast series "${saved.title}" (ID #${saved.id})${
              linkedIndividuals.length ? ` and linked ${linkedIndividuals.length} individual(s)` : ''
            }.`
      );
      setEditingWorkId(null);
      setIngestMode('search');
      setPodcastData(EMPTY_PODCAST);
      setLinkedIndividuals([]);
      setRecentFeedEpisodes([]);
      setResults((prev) =>
        prev.map((r) =>
          r.title === saved.title ? { ...r, alreadyInDb: true, existingWorkId: saved.id } : r
        )
      );
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save podcast series.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickVerify = async (episodeId) => {
    setVerifyingId(episodeId);
    try {
      await apiClient.patch(`/admin/verify/mediaitems/${episodeId}`, {
        verificationStatus: 'VERIFIED',
        verified: true,
      });
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to verify episode.');
    } finally {
      setVerifyingId(null);
    }
  };

  const switchTab = (tab) => {
    setActiveTab(tab);
    setSearchParams(tab === 'monitor' ? { tab: 'monitor' } : { tab: 'add' }, { replace: true });
  };

  return (
    <div className="min-h-screen bg-gray-900 p-4 md:p-8 text-gray-200">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-700 pb-4">
          <div>
            <h1 className={`text-2xl md:text-3xl font-semibold ${BRONZE_COLOR} flex items-center`}>
              <Radio size={28} className="mr-3" /> Podcasts Ingest, Discovery &amp; Pipeline
            </h1>
            <p className="text-sm text-gray-400 mt-1">
              Search or discover wrongful-conviction podcasts via Apple Podcasts, inspect RSS feeds, and monitor automated episode capture.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/admin/manage/mediaitems?unverified=true"
              className="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-xs font-medium"
            >
              Unverified Media Items →
            </Link>
            <button
              type="button"
              onClick={loadData}
              className="inline-flex items-center px-3 py-2 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-md text-xs"
            >
              <RefreshCw size={14} className={`mr-1.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => switchTab('discover')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === 'discover'
                ? 'bg-amber-600 text-white'
                : 'bg-gray-800 text-gray-300 hover:bg-gray-700 border border-gray-700'
            }`}
          >
            <Compass size={16} /> Discover &amp; Add Podcasts
          </button>
          <button
            type="button"
            onClick={() => switchTab('monitor')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === 'monitor'
                ? 'bg-amber-600 text-white'
                : 'bg-gray-800 text-gray-300 hover:bg-gray-700 border border-gray-700'
            }`}
          >
            <Radio size={16} /> Pipeline Monitor &amp; Episodes ({data.series.length} series)
          </button>
        </div>

        {error && (
          <div className="p-3 bg-red-950/70 border border-red-700 rounded text-sm text-red-300 flex items-center gap-2">
            <AlertTriangle size={16} className="shrink-0" /> {error}
          </div>
        )}
        {successMessage && !error && (
          <div className="p-3 bg-emerald-950/70 border border-emerald-700 rounded text-sm text-emerald-200 flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0" /> {successMessage}
          </div>
        )}

        {/* ===================== TAB 1: DISCOVER & ADD PODCASTS ===================== */}
        {activeTab === 'discover' && (
          <section className="bg-gray-800 border border-gray-700 rounded-lg p-6 space-y-5">
            {ingestMode === 'search' ? (
              <>
                <form onSubmit={handleSearchPodcasts} className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="e.g., Bone Valley, In the Dark, Undisclosed, Dead Man Talking..."
                      className="flex-grow min-w-[240px] p-2.5 bg-gray-700 border border-gray-600 rounded-md text-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <button
                      type="submit"
                      disabled={searching || discovering}
                      className={`py-2.5 px-4 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-md flex items-center disabled:opacity-50 text-sm ${BRONZE_BORDER} border-2`}
                    >
                      {searching ? <Loader2 className="animate-spin h-4 w-4 mr-1.5" /> : <Search size={17} className="mr-1.5" />}
                      Search Apple Podcasts
                    </button>
                    <button
                      type="button"
                      disabled={searching || discovering}
                      onClick={handleDiscoverPodcasts}
                      className="py-2.5 px-4 bg-emerald-700 hover:bg-emerald-600 text-white font-semibold rounded-md flex items-center disabled:opacity-50 text-sm"
                    >
                      {discovering ? <Loader2 className="animate-spin h-4 w-4 mr-1.5" /> : <Compass size={17} className="mr-1.5" />}
                      Discover New Podcasts
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingWorkId(null);
                        setPodcastData({ ...EMPTY_PODCAST, title: searchTerm.trim() });
                        setLinkedIndividuals([]);
                        setRecentFeedEpisodes([]);
                        setError(null);
                        setSuccessMessage(null);
                        setIngestMode('review');
                      }}
                      className="py-2.5 px-4 bg-gray-700 hover:bg-gray-600 text-gray-100 font-semibold rounded-md flex items-center text-sm border border-gray-600"
                    >
                      <PlusCircle size={17} className="mr-1.5" />
                      Add Manually
                    </button>
                  </div>
                </form>

                {/* Edit Existing Podcast Series in Archive */}
                <div className="p-4 bg-gray-900/60 border border-gray-700 rounded-lg space-y-2">
                  <label className="block text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                    <Database size={14} /> Edit Existing Podcast Series in Your Archive (link individuals or update details)
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={archiveSearch}
                      onChange={(e) => setArchiveSearch(e.target.value)}
                      placeholder="Type title or host of an existing podcast series in your DB..."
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
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setArchiveSearch('');
                              setArchiveResults([]);
                              loadExistingPodcast(w.id);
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

                {(searching || discovering) && (
                  <div className="py-10 text-center">
                    <Loader2 className="animate-spin h-8 w-8 text-amber-500 mx-auto" />
                  </div>
                )}

                {!searching && !discovering && results.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="text-base font-semibold text-gray-300">{resultsHeading}:</h2>
                    <ul className="space-y-3 max-h-[560px] overflow-y-auto pr-2">
                      {results.map((p) => (
                        <li
                          key={p.collectionId}
                          className="p-3.5 bg-gray-700/80 border border-gray-600/60 rounded-lg flex items-start gap-3.5 hover:bg-gray-700 transition-colors"
                        >
                          {p.artworkUrl ? (
                            <img
                              src={p.artworkUrl}
                              alt=""
                              className="w-16 h-16 object-cover rounded shrink-0 bg-gray-600"
                            />
                          ) : (
                            <div className="w-16 h-16 rounded shrink-0 bg-gray-600 flex items-center justify-center text-gray-400">
                              <Radio size={22} />
                            </div>
                          )}
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {p.applePodcastsUrl ? (
                                <a
                                  href={p.applePodcastsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-semibold text-amber-300 hover:text-amber-200 hover:underline text-sm inline-flex items-center gap-1"
                                >
                                  {p.title}
                                  <ExternalLink size={12} className="shrink-0 opacity-75" />
                                </a>
                              ) : (
                                <span className="font-semibold text-amber-300 text-sm">{p.title}</span>
                              )}
                              {p.alreadyInDb && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-900/70 text-emerald-200 border border-emerald-700">
                                  Already in Archive (#{p.existingWorkId})
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-300">
                              {p.creatorName || 'Unknown host/network'}
                              {p.episodeCount ? ` · ${p.episodeCount} episodes` : ''}
                              {p.latestYear ? ` · Active ${p.latestYear}` : ''}
                            </p>
                            {p.genres?.length > 0 && (
                              <p className="text-[11px] text-gray-400">{p.genres.slice(0, 4).join(' · ')}</p>
                            )}
                            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px]">
                              {p.applePodcastsUrl && (
                                <a
                                  href={p.applePodcastsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 hover:underline"
                                >
                                  <ExternalLink size={11} /> View on Apple Podcasts
                                </a>
                              )}
                              {p.feedUrl && (
                                <a
                                  href={p.feedUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 hover:underline"
                                >
                                  <Rss size={11} /> Inspect RSS Feed
                                </a>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (p.alreadyInDb && p.existingWorkId) {
                                loadExistingPodcast(p.existingWorkId);
                              } else {
                                setEditingWorkId(null);
                                handleSelectPodcast(p);
                              }
                            }}
                            className={`py-1.5 px-3 text-white text-xs font-medium rounded-md self-center shrink-0 ${
                              p.alreadyInDb ? 'bg-amber-600 hover:bg-amber-700' : 'bg-sky-600 hover:bg-sky-700'
                            }`}
                          >
                            {p.alreadyInDb ? 'Edit Existing' : 'Select & Ingest'}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : (
              <form onSubmit={handleSavePodcast} className="space-y-4">
                <div className="flex items-center justify-between border-b border-gray-700 pb-3">
                  <h2 className="text-lg font-semibold text-amber-300">
                    {editingWorkId
                      ? `Edit Existing Podcast (#${editingWorkId}): ${podcastData.title}`
                      : podcastData.title
                        ? `Review & Add Podcast: ${podcastData.title}`
                        : 'Add Podcast Series Manually'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setIngestMode('search')}
                    className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-white"
                  >
                    <XCircle size={14} /> Back to Search
                  </button>
                </div>

                {podcastData.imagePath && (
                  <div className="flex justify-center">
                    <img src={podcastData.imagePath} alt={podcastData.title} className="h-36 w-36 rounded-lg shadow-lg object-cover" />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">Podcast Title *</label>
                    <input
                      type="text"
                      required
                      value={podcastData.title}
                      onChange={(e) => setPodcastData({ ...podcastData, title: e.target.value })}
                      className="w-full p-2 bg-gray-700 border border-gray-600 rounded text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">Host / Creator</label>
                    <input
                      type="text"
                      value={podcastData.creatorName}
                      onChange={(e) => setPodcastData({ ...podcastData, creatorName: e.target.value })}
                      className="w-full p-2 bg-gray-700 border border-gray-600 rounded text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">Network / Publisher</label>
                    <input
                      type="text"
                      value={podcastData.publisherOrNetwork}
                      onChange={(e) => setPodcastData({ ...podcastData, publisherOrNetwork: e.target.value })}
                      className="w-full p-2 bg-gray-700 border border-gray-600 rounded text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">Year</label>
                    <input
                      type="number"
                      value={podcastData.publicationOrReleaseYear}
                      onChange={(e) => setPodcastData({ ...podcastData, publicationOrReleaseYear: e.target.value })}
                      className="w-full p-2 bg-gray-700 border border-gray-600 rounded text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">Apple Podcasts / Website URL</label>
                    <input
                      type="url"
                      value={podcastData.sourceUrl}
                      onChange={(e) => setPodcastData({ ...podcastData, sourceUrl: e.target.value })}
                      className="w-full p-2 bg-gray-700 border border-gray-600 rounded text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">RSS Feed URL (reference for pipeline)</label>
                    <input
                      type="url"
                      value={podcastData.feedUrl}
                      onChange={(e) => setPodcastData({ ...podcastData, feedUrl: e.target.value })}
                      className="w-full p-2 bg-gray-700 border border-gray-600 rounded text-sm text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-gray-400 mb-1">Artwork Image URL</label>
                    <input
                      type="url"
                      value={podcastData.imagePath}
                      onChange={(e) => setPodcastData({ ...podcastData, imagePath: e.target.value })}
                      className="w-full p-2 bg-gray-700 border border-gray-600 rounded text-sm text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-gray-400 mb-1 flex items-center gap-2">
                    Show Summary / Description
                    {loadingFeedPreview && (
                      <span className="inline-flex items-center gap-1 text-amber-400">
                        <Loader2 size={12} className="animate-spin" /> Fetching from RSS feed...
                      </span>
                    )}
                  </label>
                  <textarea
                    rows={4}
                    value={podcastData.summaryNotes}
                    onChange={(e) => setPodcastData({ ...podcastData, summaryNotes: e.target.value })}
                    className="w-full p-2.5 bg-gray-700 border border-gray-600 rounded text-sm text-white"
                  />
                </div>

                {recentFeedEpisodes.length > 0 && (
                  <div className="bg-gray-900/70 border border-gray-700 rounded-md p-3 space-y-1.5">
                    <p className="text-xs font-semibold text-amber-300">Latest Episodes in RSS Feed (Preview):</p>
                    <ul className="text-xs text-gray-300 space-y-1 list-disc list-inside">
                      {recentFeedEpisodes.map((ep, idx) => (
                        <li key={idx}>
                          {ep.title}
                          {ep.pubDate && <span className="text-gray-500 ml-1.5">({ep.pubDate.slice(0, 16)})</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Link Featured Individuals */}
                <div className="border-t border-gray-700 pt-4 space-y-2">
                  <label className="block text-xs font-semibold text-amber-300">
                    Link Featured Individual(s) (optional — ideal for single-case investigative podcasts)
                  </label>
                  {linkedIndividuals.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {linkedIndividuals.map((ind) => (
                        <span
                          key={ind.id}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-950/60 border border-amber-700 text-xs text-amber-200"
                        >
                          <User size={12} /> {ind.firstName} {ind.lastName}
                          <button
                            type="button"
                            onClick={() => setLinkedIndividuals((prev) => prev.filter((x) => x.id !== ind.id))}
                            className="text-amber-400 hover:text-white ml-1"
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="relative">
                    <input
                      type="text"
                      value={indSearch}
                      onChange={(e) => setIndSearch(e.target.value)}
                      placeholder="Type an individual's name to link..."
                      className="w-full p-2 bg-gray-700 border border-gray-600 rounded text-sm text-white"
                    />
                    {indResults.length > 0 && (
                      <ul className="absolute z-20 left-0 right-0 mt-1 bg-gray-900 border border-gray-700 rounded-md shadow-xl max-h-48 overflow-y-auto divide-y divide-gray-800 text-xs">
                        {indResults.map((ind) => (
                          <li key={ind.id}>
                            <button
                              type="button"
                              onClick={() => {
                                if (!linkedIndividuals.some((x) => x.id === ind.id)) {
                                  setLinkedIndividuals((prev) => [...prev, ind]);
                                }
                                setIndSearch('');
                                setIndResults([]);
                              }}
                              className="w-full text-left px-3 py-2 hover:bg-gray-800 text-gray-200 flex justify-between"
                            >
                              <span>
                                {ind.firstName} {ind.lastName}
                              </span>
                              <span className="text-gray-500">{ind.caseLocationState || ''}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-3 border-t border-gray-700">
                  <button
                    type="button"
                    onClick={() => setIngestMode('search')}
                    className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-gray-200 rounded-md text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-5 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-semibold rounded-md text-sm"
                  >
                    {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                    {saving ? 'Saving...' : 'Save Podcast Series'}
                  </button>
                </div>
              </form>
            )}
          </section>
        )}

        {/* ===================== TAB 2: PIPELINE MONITOR & EPISODES ===================== */}
        {activeTab === 'monitor' && (
          <>
            {/* Configured RSS Feeds */}
            {data.configuredFeeds.length > 0 && (
              <section className="bg-gray-800 border border-gray-700 rounded-lg p-5 space-y-3">
                <h2 className="text-base font-semibold text-amber-400">
                  Configured Daily Capture Feeds (feeds.json)
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {data.configuredFeeds.map((f, idx) => (
                    <div key={idx} className="p-3 bg-gray-900 border border-gray-700 rounded text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-gray-100">{f.podcastTitle}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            f.active ? 'bg-green-900/70 text-green-300' : 'bg-gray-700 text-gray-400'
                          }`}
                        >
                          {f.active ? 'ACTIVE' : 'PAUSED'}
                        </span>
                      </div>
                      <div className="text-gray-400">{f.publisherOrNetwork} · Host: {f.defaultHost}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Podcast Series in DB */}
            <section className="bg-gray-800 border border-gray-700 rounded-lg p-5 space-y-3">
              <h2 className="text-base font-semibold text-amber-400">Podcast Series in Database</h2>
              {data.series.length === 0 ? (
                <p className="text-xs text-gray-400">No podcast series ingested yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {data.series.map((s) => (
                    <div key={s.id} className="p-3 bg-gray-900 border border-gray-700 rounded text-xs space-y-1 flex flex-col justify-between">
                      <div className="space-y-1">
                        <div className="font-semibold text-gray-100">{s.title}</div>
                        <div className="text-gray-400">{s.publisherOrNetwork || s.creatorName || '—'}</div>
                        <div className="text-gray-300">
                          <strong>{s.totalEpisodes}</strong> episode(s)
                          {s.unverifiedEpisodes > 0 && (
                            <span className="ml-2 text-amber-400">({s.unverifiedEpisodes} unverified)</span>
                          )}
                        </div>
                      </div>
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => loadExistingPodcast(s.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-gray-800 hover:bg-gray-700 border border-gray-700 text-amber-300 text-[11px] font-medium"
                        >
                          <Edit3 size={11} /> Edit Series
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Recent Episodes */}
            <section className="bg-gray-800 border border-gray-700 rounded-lg p-5 space-y-3">
              <h2 className="text-base font-semibold text-amber-400">
                Recent Podcast Episodes ({data.recentEpisodes.length})
              </h2>
              {loading ? (
                <p className="text-xs text-gray-400">Loading episodes...</p>
              ) : data.recentEpisodes.length === 0 ? (
                <p className="text-xs text-gray-400">No podcast episodes in the database yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-gray-700 text-gray-400">
                        <th className="py-2 pr-3">Episode</th>
                        <th className="py-2 pr-3">Series</th>
                        <th className="py-2 pr-3">Linked Individuals &amp; Factors</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-700/60">
                      {data.recentEpisodes.map((ep) => (
                        <tr key={ep.id} className="hover:bg-gray-700/30 align-top">
                          <td className="py-2.5 pr-3">
                            <div className="font-medium text-gray-100">{ep.itemTitle || `Episode #${ep.id}`}</div>
                            <div className="text-gray-500">
                              {ep.releaseDate ? String(ep.releaseDate).slice(0, 10) : 'No date'}
                              {ep.ingestionSource ? ` · ${ep.ingestionSource}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 text-gray-300">{ep.work?.title || '—'}</td>
                          <td className="py-2.5 pr-3 space-y-1">
                            {ep.individualsFeatured?.length > 0 ? (
                              <div className="text-amber-300">
                                {ep.individualsFeatured.map((i) => `${i.firstName} ${i.lastName}`).join(', ')}
                              </div>
                            ) : (
                              <span className="text-gray-500 italic">No individual linked</span>
                            )}
                            {ep.contributingFactorsMentioned?.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {ep.contributingFactorsMentioned.map((f) => (
                                  <span key={f.id} className="px-1.5 py-0.5 bg-gray-700 rounded text-[10px]">
                                    {f.name}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                                ep.verificationStatus === 'VERIFIED'
                                  ? 'bg-green-900/60 text-green-300'
                                  : 'bg-amber-900/60 text-amber-300'
                              }`}
                            >
                              {ep.verificationStatus}
                            </span>
                          </td>
                          <td className="py-2.5 text-right space-x-2 whitespace-nowrap">
                            {ep.sourceUrl && (
                              <a
                                href={ep.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded text-blue-300"
                              >
                                Listen <ExternalLink size={11} className="ml-1" />
                              </a>
                            )}
                            {ep.verificationStatus !== 'VERIFIED' && (
                              <button
                                type="button"
                                disabled={verifyingId === ep.id}
                                onClick={() => handleQuickVerify(ep.id)}
                                className="inline-flex items-center px-2 py-1 bg-green-700 hover:bg-green-600 rounded text-white"
                              >
                                <CheckCircle2 size={12} className="mr-1" /> Verify
                              </button>
                            )}
                            <Link
                              to="/admin/manage/mediaitems"
                              className="inline-flex items-center px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded text-gray-200"
                            >
                              <Edit3 size={12} className="mr-1" /> Edit
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

export default AdminPodcastsPage;
