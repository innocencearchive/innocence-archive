// src/pages/AdminFilmPage.jsx
import React, { useState, useEffect } from 'react';
import { useParams, useLocation, useNavigate }
from 'react-router-dom';
import { Search, Film, Save, XCircle, AlertTriangle, Loader2, Edit3, PlusSquare, PlusCircle, ExternalLink, Compass, User, X, Database, Youtube } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import apiClient from '../apiClient';
import { BRONZE_COLOR, BRONZE_BORDER } from '../components/themeconstants';
import AdminIndividualPicker from '../components/AdminIndividualPicker';

// TMDB Image Base URL (for constructing full image paths)
const TMDB_IMAGE_BASE_URL = 'https://image.tmdb.org/t/p/';

function AdminFilmPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const params = useParams();
  const location = useLocation();

  const [mode, setMode] = useState('search_tmdb');
  const [filmId, setFilmId] = useState(null); // Internal DB ID when editing

  const [sourceTab, setSourceTab] = useState('tmdb'); // 'tmdb' | 'youtube'
  const [searchTerm, setSearchTerm] = useState('');
  const [tmdbResults, setTmdbResults] = useState([]);
  const [ytQuery, setYtQuery] = useState('');
  const [ytResults, setYtResults] = useState([]);
  const [resultsHeading, setResultsHeading] = useState('TMDB Search Results');
  const [discovering, setDiscovering] = useState(false);

  // Edit Existing in Archive search
  const [archiveSearch, setArchiveSearch] = useState('');
  const [archiveResults, setArchiveResults] = useState([]);
  const [searchingArchive, setSearchingArchive] = useState(false);

  // Individual linking typeahead
  const [linkedIndividuals, setLinkedIndividuals] = useState([]);
  const [indSearch, setIndSearch] = useState('');
  const [indResults, setIndResults] = useState([]);

  const [filmData, setFilmData] = useState({
    title: '',
    workType: 'FILM',
    creatorName: '', // Director
    publicationOrReleaseYear: '',
    publisherOrNetwork: '', // Production Companies (comma-separated)
    focusOrTheme: '', // Could store Genres (comma-separated) or Keywords here
    summaryNotes: '', // Overview/Plot
    imagePath: '', // Relative poster path from TMDB or full URL
    externalId: '', // TMDB ID or yt:<videoId>
    sourceUrl: '',  // Direct watch URL (e.g., YouTube URL)
    imdb_id: '',     // IMDb ID (from TMDB)
    tagline: '',
    runtime: '',     // in minutes
    // For streaming_providers, we'll display them but saving them is a more complex step for handleSaveFilm
    streaming_providers: [],
  });
  const [fullPosterUrl, setFullPosterUrl] = useState(''); // For displaying the poster

  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingDetails, setIsFetchingDetails] = useState(false); // Specific loading for details
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  const loadExistingFilm = async (idToLoad) => {
    setFilmId(idToLoad);
    setIsFetchingDetails(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await apiClient.get(`/admin/mediaworks/${idToLoad}`);
      const w = res.data;
      setFilmData({
        title: w.title || '',
        workType: w.workType || 'DOCUMENTARY',
        creatorName: w.creatorName || '',
        publicationOrReleaseYear: w.publicationOrReleaseYear?.toString() || '',
        publisherOrNetwork: w.publisherOrNetwork || '',
        focusOrTheme: w.focusOrTheme || '',
        summaryNotes: w.summaryNotes || '',
        imagePath: w.imagePath || '',
        externalId: w.externalId || '',
        sourceUrl: w.sourceUrl || '',
        imdb_id: '',
        tagline: '',
        runtime: '',
        streaming_providers: w.streamingProviders || [],
      });
      setLinkedIndividuals(w.linkedIndividuals || []);
      if (w.imagePath) {
        setFullPosterUrl(
          w.imagePath.startsWith('http') ? w.imagePath : `${TMDB_IMAGE_BASE_URL}w342${w.imagePath}`
        );
      } else {
        setFullPosterUrl('');
      }
      setMode('edit_existing_film');
    } catch (err) {
      console.error('AdminFilmPage: Failed to load existing film:', err);
      setError(err.response?.data?.message || 'Failed to load existing film from database.');
    } finally {
      setIsFetchingDetails(false);
    }
  };

  useEffect(() => {
    if (location.pathname.includes('/edit/') && params.id) {
      loadExistingFilm(params.id);
    } else if (location.pathname.includes('/add')) {
      setMode('search_tmdb');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, params.id]);

  // Live typeahead for existing films/docs in archive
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
          `/admin/mediaworks?workType=FILM,DOCUMENTARY,DOCUSERIES,TV_SERIES&search=${encodeURIComponent(q)}`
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

  const handleTmdbSearch = async (e) => {
    e.preventDefault();
    if (!searchTerm.trim()) {
      setError('Please enter a film title or TMDB ID to search.');
      setTmdbResults([]);
      return;
    }
    setIsLoading(true); // General loading for search action
    setError(null);
    setTmdbResults([]);
    setSuccessMessage(null);

    try {
      const response = await apiClient.post('/admin/external-search/film', { query: searchTerm.trim() });
      setTmdbResults(response.data || []);
      setResultsHeading(`TMDB Search Results for "${searchTerm.trim()}"`);

      if (response.data && response.data.length === 0) {
        setSuccessMessage('No results found on TMDB for your query.');
      } else if (response.data && response.data.length > 0) {
        setSuccessMessage(`${response.data.length} movie/TV result(s) found. Select one to fetch full details.`);
      }
    } catch (err) {
      console.error('AdminFilmPage: Error searching TMDB via backend:', err);
      setError(err.response?.data?.message || 'Failed to search TMDB. Check server logs.');
      setTmdbResults([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleYouTubeSearch = async (e) => {
    e.preventDefault();
    if (!ytQuery.trim()) {
      setError('Paste a YouTube URL, video ID, or enter a search topic.');
      return;
    }
    setIsLoading(true);
    setError(null);
    setSuccessMessage(null);
    setYtResults([]);
    try {
      const res = await apiClient.post('/admin/external-search/youtube', { query: ytQuery.trim() });
      const items = res.data?.results || [];
      setYtResults(items);
      setResultsHeading(
        res.data?.mode === 'direct'
          ? 'YouTube Video Lookup Result'
          : `YouTube Results for "${ytQuery.trim()}"`
      );
      if (items.length === 0) setError('No matching YouTube videos found.');
    } catch (err) {
      setError(err.response?.data?.message || 'YouTube search failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDiscoverYouTube = async () => {
    setDiscovering(true);
    setError(null);
    setSuccessMessage(null);
    setYtResults([]);
    try {
      const res = await apiClient.get('/admin/external-search/discover-youtube?hideExisting=true');
      const items = res.data?.results || [];
      setYtResults(items);
      setResultsHeading('Discover: Wrongful-Conviction YouTube Docs & TED Talks');
      setSuccessMessage(
        items.length > 0
          ? `Found ${items.length} YouTube documentary / talk candidate(s) not yet in your archive.`
          : 'No new unseen YouTube candidates found right now.'
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to discover YouTube videos.');
    } finally {
      setDiscovering(false);
    }
  };

  const handleSelectYouTubeVideo = (vid) => {
    setFilmId(null);
    setLinkedIndividuals([]);
    setFilmData({
      title: vid.title || '',
      workType: 'DOCUMENTARY',
      creatorName: vid.channelTitle || '',
      publicationOrReleaseYear: vid.publishedYear ? String(vid.publishedYear) : '',
      publisherOrNetwork: 'YouTube',
      focusOrTheme: 'Documentary, Web Video',
      summaryNotes: vid.description || '',
      imagePath: vid.thumbnail || '',
      externalId: vid.externalId || (vid.videoId ? `yt:${vid.videoId}` : ''),
      sourceUrl: vid.watchUrl || '',
      imdb_id: '',
      tagline: '',
      runtime: vid.durationMinutes ? String(vid.durationMinutes) : '',
      streaming_providers: vid.watchUrl
        ? [{ name: 'YouTube', type: 'FREE', web_url: vid.watchUrl }]
        : [],
    });
    setFullPosterUrl(vid.thumbnail || '');
    setMode('review_new_film');
    setError(null);
    setSuccessMessage(`Loaded YouTube video "${vid.title}". Review, link individuals, and save.`);
  };

  const handleDiscoverFilms = async () => {
    setDiscovering(true);
    setError(null);
    setSuccessMessage(null);
    setTmdbResults([]);
    try {
      const res = await apiClient.get('/admin/external-search/discover-films?hideExisting=true');
      const items = res.data?.results || [];
      setTmdbResults(items);
      setResultsHeading('Discover: New Wrongful-Conviction Films & Series (Not Yet in DB)');
      setSuccessMessage(
        items.length > 0
          ? `Found ${items.length} recent movie/series candidate(s) not yet in your archive.`
          : 'No new unseen TMDB keyword matches found right now.'
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to discover films/series from TMDB.');
    } finally {
      setDiscovering(false);
    }
  };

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

  const handleSelectTmdbFilmAndFetchDetails = async (tmdbSearchResult) => {
    setIsFetchingDetails(true);
    setError(null);
    setSuccessMessage(null);
    setLinkedIndividuals([]);
    setFilmData({
        title: '', workType: 'FILM', creatorName: '', publicationOrReleaseYear: '',
        publisherOrNetwork: '', focusOrTheme: '', summaryNotes: '', imagePath: '',
        externalId: '', imdb_id: '', tagline: '', runtime: '', streaming_providers: []
    });
    setFullPosterUrl('');

    try {
      const tmdbIdToFetch = tmdbSearchResult.id;
      const mediaType = tmdbSearchResult.media_type === 'tv' ? 'tv' : 'movie';
      const response = await apiClient.get(
        `/admin/external-search/film-details/${tmdbIdToFetch}?mediaType=${mediaType}`
      );
      const detailedData = response.data;

      setFilmData({
        title: detailedData.title || '',
        workType: detailedData.suggestedWorkType || (mediaType === 'tv' ? 'DOCUSERIES' : 'FILM'),
        creatorName: detailedData.director || '',
        publicationOrReleaseYear: detailedData.release_date ? detailedData.release_date.substring(0, 4) : '',
        publisherOrNetwork: Array.isArray(detailedData.production_companies) ? detailedData.production_companies.join(', ') : '',
        focusOrTheme: Array.isArray(detailedData.genres) ? detailedData.genres.join(', ') : '',
        summaryNotes: detailedData.overview || '',
        imagePath: detailedData.poster_path || '',
        externalId: detailedData.tmdb_id?.toString() || '',
        imdb_id: detailedData.imdb_id || '',
        tagline: detailedData.tagline || '',
        runtime: detailedData.runtime?.toString() || '',
        streaming_providers: detailedData.streaming_providers || [],
      });

      if (detailedData.poster_path) {
        setFullPosterUrl(`${TMDB_IMAGE_BASE_URL}w342${detailedData.poster_path}`); // Or w500
      } else {
        setFullPosterUrl(''); // Or a placeholder
      }

      setMode('review_new_film');
      setTmdbResults([]); // Clear search results
      setSuccessMessage(`Details loaded for "${detailedData.title}". Please review and save.`);
    } catch (err) {
      console.error('AdminFilmPage: Error fetching full film details:', err);
      setError(err.response?.data?.message || 'Failed to fetch full film details.');
    } finally {
      setIsFetchingDetails(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFilmData(prev => ({ ...prev, [name]: value }));
  };

  const handleSaveFilm = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setError(null);
    setSuccessMessage(null);
    
    const payload = {
      title: filmData.title,
      workType: filmData.workType || 'FILM',
      creatorName: filmData.creatorName,
      publicationOrReleaseYear: filmData.publicationOrReleaseYear ? parseInt(filmData.publicationOrReleaseYear, 10) : null,
      publisherOrNetwork: filmData.publisherOrNetwork,
      focusOrTheme: filmData.focusOrTheme,
      summaryNotes: filmData.summaryNotes,
      imagePath: filmData.imagePath,
      externalId: filmData.externalId,
      sourceUrl: filmData.sourceUrl || null,
      sourcingCredit: filmData.externalId?.startsWith('yt:')
        ? 'Video metadata sourced from YouTube.'
        : 'Information sourced from TMDB, but not endorsed or certified by TMDB.',
      ingestionSource: filmData.externalId?.startsWith('yt:') ? 'admin_film_youtube' : 'admin_film_tmdb',
      aiGenerated: false,
      verificationStatus: 'UNVERIFIED',
      streamingProviders: filmData.streaming_providers || [],
      individualIds: linkedIndividuals.map((i) => i.id),
    };

    try {
      let response;
      if (mode === 'review_new_film') {
        response = await apiClient.post('/admin/mediaworks', payload);
        const saved = response.data;
        setSuccessMessage(`Film "${saved.title}" created successfully (ID #${saved.id}).`);
        setFilmId(saved.id);
        setFilmData((prev) => ({
          ...prev,
          ...saved,
          publicationOrReleaseYear: saved.publicationOrReleaseYear?.toString() || '',
          streaming_providers: saved.streamingProviders || prev.streaming_providers || [],
        }));
        if (saved.imagePath) {
          setFullPosterUrl(
            saved.imagePath.startsWith('http') ? saved.imagePath : `${TMDB_IMAGE_BASE_URL}w342${saved.imagePath}`
          );
        }
        setMode('show_existing_film');
      } else if ((mode === 'edit_existing_film' || mode === 'show_existing_film') && filmId) {
        response = await apiClient.put(`/admin/mediaworks/${filmId}`, payload);
        const saved = response.data;
        setSuccessMessage(
          `Film "${saved.title}" updated successfully${
            linkedIndividuals.length ? ` (${linkedIndividuals.length} linked individual(s))` : ''
          }.`
        );
        setFilmData((prev) => ({
          ...prev,
          ...saved,
          publicationOrReleaseYear: saved.publicationOrReleaseYear?.toString() || '',
          streaming_providers: saved.streamingProviders || prev.streaming_providers || [],
        }));
        if (saved.imagePath) {
          setFullPosterUrl(
            saved.imagePath.startsWith('http') ? saved.imagePath : `${TMDB_IMAGE_BASE_URL}w342${saved.imagePath}`
          );
        }
        setMode('edit_existing_film');
      } else {
        throw new Error('Invalid mode for saving.');
      }
    } catch (err) {
      console.error('AdminFilmPage: Error saving film:', err);
      setError(err.response?.data?.message || 'Failed to save film. Check server logs.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setSearchTerm('');
    setTmdbResults([]);
    setFilmData({ title: '', workType: 'FILM', creatorName: '', publicationOrReleaseYear: '', publisherOrNetwork: '', focusOrTheme: '', summaryNotes: '', imagePath: '', externalId: '', imdb_id: '', tagline: '', runtime: '', streaming_providers: [] });
    setFullPosterUrl('');
    setError(null);
    setSuccessMessage(null);
    if (mode === 'review_new_film' || mode === 'edit_existing_film' || mode === 'show_existing_film') {
        if (filmId && (mode === 'edit_existing_film' || mode === 'show_existing_film')) {
            setMode('search_tmdb'); // Or fetch and show existing film data again
            setFilmId(null);
        } else {
            setMode('search_tmdb');
        }
    } else {
        navigate('/admin');
    }
  };

  const renderTmdbSearch = () => (
    <div className="mb-6 space-y-5">
      {/* Source Switcher: TMDB vs YouTube */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => { setSourceTab('tmdb'); setError(null); setSuccessMessage(null); }}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
            sourceTab === 'tmdb'
              ? 'bg-amber-600 text-white'
              : 'bg-gray-700 text-gray-300 hover:bg-gray-600 border border-gray-600'
          }`}
        >
          <Film size={15} /> TMDB (Movies, Docs &amp; Series)
        </button>
        <button
          type="button"
          onClick={() => { setSourceTab('youtube'); setError(null); setSuccessMessage(null); }}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
            sourceTab === 'youtube'
              ? 'bg-red-700 text-white'
              : 'bg-gray-700 text-gray-300 hover:bg-gray-600 border border-gray-600'
          }`}
        >
          <Youtube size={15} /> YouTube (Docs, TED Talks &amp; Web Video)
        </button>
      </div>

      {sourceTab === 'tmdb' ? (
      <form onSubmit={handleTmdbSearch} className="space-y-2">
        <label htmlFor="tmdbSearch" className="block text-sm font-medium text-gray-300">
          Search Non-Fiction Documentary, Docuseries, or True-Story Film on TMDB
        </label>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            id="tmdbSearch"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="e.g., Outcry, Making a Murderer, The Innocence Files..."
            className="flex-grow min-w-[220px] p-2.5 bg-gray-700 border border-gray-600 rounded-md text-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
          <button
            type="submit"
            disabled={isLoading || discovering}
            className={`py-2.5 px-4 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-md flex items-center justify-center disabled:opacity-50 text-sm ${BRONZE_BORDER} border-2`}
          >
            {isLoading ? <Loader2 className="animate-spin h-4 w-4" /> : <Search size={17} />}
            <span className="ml-1.5">Search TMDB</span>
          </button>
          <button
            type="button"
            disabled={isLoading || discovering}
            onClick={handleDiscoverFilms}
            className="py-2.5 px-4 bg-emerald-700 hover:bg-emerald-600 text-white font-semibold rounded-md flex items-center justify-center disabled:opacity-50 text-sm"
          >
            {discovering ? <Loader2 className="animate-spin h-4 w-4 mr-1.5" /> : <Compass size={17} className="mr-1.5" />}
            Discover New Docs
          </button>
          <button
            type="button"
            onClick={() => {
              setFilmId(null);
              setFilmData({
                title: searchTerm.trim(),
                workType: 'DOCUMENTARY',
                creatorName: '',
                publicationOrReleaseYear: '',
                publisherOrNetwork: '',
                focusOrTheme: 'Documentary',
                summaryNotes: '',
                imagePath: '',
                externalId: '',
                sourceUrl: '',
                imdb_id: '',
                tagline: '',
                runtime: '',
                streaming_providers: [],
              });
              setFullPosterUrl('');
              setLinkedIndividuals([]);
              setError(null);
              setSuccessMessage(null);
              setMode('review_new_film');
            }}
            className="py-2.5 px-4 bg-gray-700 hover:bg-gray-600 text-gray-100 font-semibold rounded-md flex items-center text-sm border border-gray-600"
          >
            <PlusCircle size={17} className="mr-1.5" />
            Add Manually
          </button>
        </div>
        <p className="text-xs text-gray-400">
          Filtered to non-fiction. <strong>Discover New Docs</strong> scans TMDB documentary &amp; docuseries releases matching wrongful-conviction keywords and hides titles already in your archive.
        </p>
      </form>
      ) : (
      <form onSubmit={handleYouTubeSearch} className="space-y-2">
        <label htmlFor="ytSearch" className="block text-sm font-medium text-gray-300">
          Paste a YouTube URL / Video ID or Search YouTube Documentaries &amp; Talks
        </label>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            id="ytSearch"
            value={ytQuery}
            onChange={(e) => setYtQuery(e.target.value)}
            placeholder="Paste https://www.youtube.com/watch?v=... or search e.g. 'TED talk wrongful conviction'"
            className="flex-grow min-w-[220px] p-2.5 bg-gray-700 border border-gray-600 rounded-md text-white text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
          />
          <button
            type="submit"
            disabled={isLoading || discovering}
            className="py-2.5 px-4 bg-red-700 hover:bg-red-600 text-white font-semibold rounded-md flex items-center justify-center disabled:opacity-50 text-sm"
          >
            {isLoading ? <Loader2 className="animate-spin h-4 w-4 mr-1.5" /> : <Youtube size={17} className="mr-1.5" />}
            Lookup / Search YouTube
          </button>
          <button
            type="button"
            disabled={isLoading || discovering}
            onClick={handleDiscoverYouTube}
            className="py-2.5 px-4 bg-emerald-700 hover:bg-emerald-600 text-white font-semibold rounded-md flex items-center justify-center disabled:opacity-50 text-sm"
          >
            {discovering ? <Loader2 className="animate-spin h-4 w-4 mr-1.5" /> : <Compass size={17} className="mr-1.5" />}
            Discover YouTube Docs
          </button>
        </div>
        <p className="text-xs text-gray-400">
          Paste any YouTube URL to pull its exact metadata &amp; embeddable player, or search YouTube for TED talks, NYT Op-Docs, and independent documentaries.
        </p>
      </form>
      )}

      {/* Edit Existing Film/Documentary in Archive */}
      <div className="p-4 bg-gray-900/60 border border-gray-700 rounded-lg space-y-2">
        <label className="block text-xs font-semibold text-amber-300 flex items-center gap-1.5">
          <Database size={14} /> Edit Existing Film / Documentary in Your Archive (link individuals or update details)
        </label>
        <div className="relative">
          <input
            type="text"
            value={archiveSearch}
            onChange={(e) => setArchiveSearch(e.target.value)}
            placeholder="Type title of an existing documentary or film in your DB..."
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
                    ({w.workType}{w.publicationOrReleaseYear ? ` · ${w.publicationOrReleaseYear}` : ''})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setArchiveSearch('');
                    setArchiveResults([]);
                    loadExistingFilm(w.id);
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
    </div>
  );

  const renderTmdbResults = () => (
    <div className="mt-6">
      <h3 className="text-lg font-semibold text-gray-300 mb-2">{resultsHeading}:</h3>
      {tmdbResults.length === 0 && !isLoading && !discovering && !error && (
        <p className="text-gray-400">No results found.</p>
      )}
      <ul className="space-y-3 max-h-[520px] overflow-y-auto pr-2">
        {tmdbResults.map((film) => {
          const tmdbUrl = `https://www.themoviedb.org/${film.media_type === 'tv' ? 'tv' : 'movie'}/${film.id}`;
          const imdbSearchUrl = `https://www.imdb.com/find/?q=${encodeURIComponent(
            `${film.title} ${film.release_date ? film.release_date.substring(0, 4) : ''}`.trim()
          )}`;
          return (
            <li key={`${film.media_type || 'movie'}-${film.id}`} className="p-3 bg-gray-700 rounded-md hover:bg-gray-600/70 transition-colors">
              <div className="flex items-start space-x-3">
                {film.poster_path ? (
                  <img src={`${TMDB_IMAGE_BASE_URL}w92${film.poster_path}`} alt="" className="w-12 h-auto rounded flex-shrink-0 bg-gray-600" />
                ) : (
                  <div className="w-12 h-[72px] rounded flex-shrink-0 bg-gray-600 flex items-center justify-center text-gray-400 text-xs"><Film size={24}/></div>
                )}
                <div className="flex-grow min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={tmdbUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-amber-400 hover:text-amber-300 hover:underline inline-flex items-center gap-1"
                    >
                      {film.title} {film.release_date ? `(${film.release_date.substring(0, 4)})` : ''}
                      <ExternalLink size={12} className="shrink-0 opacity-75" />
                    </a>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                      film.media_type === 'tv' ? 'bg-purple-900/70 text-purple-200' : 'bg-sky-900/70 text-sky-200'
                    }`}>
                      {film.media_type === 'tv' ? 'TV / Docuseries' : 'Movie / Doc'}
                    </span>
                    {film.alreadyInDb && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-900/70 text-emerald-200 border border-emerald-700">
                        Already in Archive (#{film.existingWorkId})
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-300 mt-1 line-clamp-2">{film.overview}</p>
                  <div className="flex flex-wrap items-center gap-3 pt-1.5 text-[11px]">
                    <a
                      href={tmdbUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 hover:underline"
                    >
                      <ExternalLink size={11} /> View on TMDB
                    </a>
                    <a
                      href={imdbSearchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300 hover:underline"
                    >
                      <ExternalLink size={11} /> Check on IMDb
                    </a>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5 self-center flex-shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      film.alreadyInDb && film.existingWorkId
                        ? loadExistingFilm(film.existingWorkId)
                        : handleSelectTmdbFilmAndFetchDetails(film)
                    }
                    className={`py-1.5 px-3 text-white text-xs font-medium rounded-md ${
                      film.alreadyInDb ? 'bg-amber-600 hover:bg-amber-700' : 'bg-sky-600 hover:bg-sky-700'
                    }`}
                  >
                    {film.alreadyInDb ? 'Edit Existing' : 'Select & Ingest'}
                  </button>
                  {!film.alreadyInDb && (
                    <button
                      type="button"
                      title="Permanently hide from future Discover runs"
                      onClick={async () => {
                        try {
                          await apiClient.post('/admin/external-search/dismiss', {
                            mediaType: 'FILM',
                            externalId: `${film.media_type || 'movie'}:${film.id}`,
                            title: film.title,
                          });
                          setTmdbResults((prev) =>
                            prev.filter((f) => !(f.id === film.id && f.media_type === film.media_type))
                          );
                        } catch (err) {
                          setError(err.response?.data?.message || 'Failed to dismiss item.');
                        }
                      }}
                      className="py-1 px-2.5 bg-gray-800 hover:bg-gray-900 border border-gray-600 text-gray-300 hover:text-red-300 text-[11px] rounded-md"
                    >
                      Not Relevant
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );

  const renderFilmForm = () => (
    <form onSubmit={handleSaveFilm} className="space-y-4">
      <h3 className={`text-xl font-semibold mb-4 ${BRONZE_COLOR}`}>
        {mode === 'review_new_film' ? 'Review & Add New Film' : 'Edit Film Details'}
      </h3>
      { (mode === 'review_new_film' || mode === 'edit_existing_film' || mode === 'show_existing_film') && filmData.externalId && (
        <p className="text-sm text-gray-400 mb-1">Original TMDB ID: <strong className="text-amber-400">{filmData.externalId}</strong>
        {filmData.imdb_id && (<> | IMDb ID: <strong className="text-amber-400">{filmData.imdb_id}</strong></>)}
        </p>
      )}
      {filmId && (mode === 'edit_existing_film' || mode === 'show_existing_film') && (
         <p className="text-sm text-gray-400 mb-3">Innocence Archive DB ID: <strong className="text-amber-400">{filmId}</strong></p>
      )}

      {fullPosterUrl && (
        <div className="my-4 text-center">
          <img src={fullPosterUrl} alt={`Poster for ${filmData.title}`} className="max-w-xs mx-auto rounded-lg shadow-md" />
        </div>
      )}

      {/* Form fields */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="sm:col-span-2">
          <label htmlFor="title" className="block text-sm font-medium text-gray-300">Title</label>
          <input type="text" name="title" id="title" value={filmData.title} onChange={handleInputChange} required className="mt-1 block w-full p-2 bg-gray-700 border border-gray-600 rounded-md text-white" />
        </div>
        <div>
          <label htmlFor="workType" className="block text-sm font-medium text-gray-300">Work Type</label>
          <select name="workType" id="workType" value={filmData.workType} onChange={handleInputChange} className="mt-1 block w-full p-2 bg-gray-700 border border-gray-600 rounded-md text-white">
            <option value="FILM">FILM</option>
            <option value="DOCUMENTARY">DOCUMENTARY</option>
            <option value="DOCUSERIES">DOCUSERIES</option>
            <option value="TV_SERIES">TV_SERIES</option>
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="tagline" className="block text-sm font-medium text-gray-300">Tagline</label>
        <input type="text" name="tagline" id="tagline" value={filmData.tagline} onChange={handleInputChange} className="mt-1 block w-full p-2 bg-gray-700 border border-gray-600 rounded-md text-white" />
      </div>
      <div>
        <label htmlFor="creatorName" className="block text-sm font-medium text-gray-300">Director(s)</label>
        <input type="text" name="creatorName" id="creatorName" value={filmData.creatorName} onChange={handleInputChange} placeholder="e.g., Frank Darabont" className="mt-1 block w-full p-2 bg-gray-700 border border-gray-600 rounded-md text-white" />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
            <label htmlFor="publicationOrReleaseYear" className="block text-sm font-medium text-gray-300">Release Year</label>
            <input type="number" name="publicationOrReleaseYear" id="publicationOrReleaseYear" value={filmData.publicationOrReleaseYear} onChange={handleInputChange} placeholder="e.g., 1994" className="mt-1 block w-full p-2 bg-gray-700 border border-gray-600 rounded-md text-white" />
        </div>
        <div>
            <label htmlFor="runtime" className="block text-sm font-medium text-gray-300">Runtime (minutes)</label>
            <input type="number" name="runtime" id="runtime" value={filmData.runtime} onChange={handleInputChange} placeholder="e.g., 142" className="mt-1 block w-full p-2 bg-gray-700 border border-gray-600 rounded-md text-white" />
        </div>
      </div>
       <div>
        <label htmlFor="publisherOrNetwork" className="block text-sm font-medium text-gray-300">Production Companies (comma-separated)</label>
        <input type="text" name="publisherOrNetwork" id="publisherOrNetwork" value={filmData.publisherOrNetwork} onChange={handleInputChange} placeholder="e.g., Castle Rock Entertainment, Columbia Pictures" className="mt-1 block w-full p-2 bg-gray-700 border border-gray-600 rounded-md text-white" />
      </div>
       <div>
        <label htmlFor="focusOrTheme" className="block text-sm font-medium text-gray-300">Genres/Keywords (comma-separated for Focus/Theme)</label>
        <input type="text" name="focusOrTheme" id="focusOrTheme" value={filmData.focusOrTheme} onChange={handleInputChange} placeholder="e.g., Drama, Crime, Prison" className="mt-1 block w-full p-2 bg-gray-700 border border-gray-600 rounded-md text-white" />
      </div>
      <div>
        <label htmlFor="summaryNotes" className="block text-sm font-medium text-gray-300">Overview/Plot</label>
        <textarea name="summaryNotes" id="summaryNotes" rows="5" value={filmData.summaryNotes} onChange={handleInputChange} className="mt-1 block w-full p-2 bg-gray-700 border border-gray-600 rounded-md text-white"></textarea>
      </div>
      <div>
        <label htmlFor="imagePath" className="block text-sm font-medium text-gray-300">Poster Path (relative, e.g., /q6y0Go1tsGEsmgIo6kdfV63nMui.jpg)</label>
        <input type="text" name="imagePath" id="imagePath" value={filmData.imagePath} onChange={handleInputChange} placeholder="From TMDB, relative path like /q6y0Go1tsGEsmgIo6kdfV63nMui.jpg" className="mt-1 block w-full p-2 bg-gray-700 border border-gray-600 rounded-md text-white" />
      </div>
       <div>
        <label htmlFor="externalId" className="block text-sm font-medium text-gray-300">TMDB ID</label>
        <input type="text" name="externalId" id="externalId" value={filmData.externalId} readOnly className="mt-1 block w-full p-2 bg-gray-600 border border-gray-500 rounded-md text-gray-400 cursor-not-allowed" />
      </div>
       <div>
        <label htmlFor="imdb_id_display" className="block text-sm font-medium text-gray-300">IMDb ID (informational)</label>
        <input type="text" name="imdb_id_display" id="imdb_id_display" value={filmData.imdb_id} readOnly className="mt-1 block w-full p-2 bg-gray-600 border border-gray-500 rounded-md text-gray-400 cursor-not-allowed" />
      </div>

      {/* Link Featured Individuals (available for both new and existing films/docs) */}
      <AdminIndividualPicker
        linkedIndividuals={linkedIndividuals}
        onChange={setLinkedIndividuals}
        placeholder="Type an individual's name to link (e.g., Gregory Kelley)..."
      />

      {/* Display Streaming Providers */}
      {filmData.streaming_providers && filmData.streaming_providers.length > 0 && (
        <div className="mt-4">
          <h4 className="text-md font-semibold text-gray-300 mb-2">Streaming Availability (from WatchMode — saved automatically):</h4>
          <ul className="space-y-1 text-xs list-disc list-inside pl-1 max-h-40 overflow-y-auto bg-gray-700 p-2 rounded">
            {filmData.streaming_providers.map((provider, idx) => (
              <li key={`${provider.source_id || idx}-${provider.type}-${provider.web_url}`} className="text-gray-300">
                <strong className="text-amber-400">{provider.name || provider.providerName}</strong>: {provider.type || provider.streamingType}
                {provider.price && ` ($${provider.price})`}
                {provider.format && ` [${provider.format}]`}
                {(provider.web_url || provider.url) && (
                  <a href={provider.web_url || provider.url} target="_blank" rel="noopener noreferrer" className="ml-2 text-sky-400 hover:text-sky-300 underline">
                    <ExternalLink size={12} className="inline"/> Link
                  </a>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}


      <div className="flex justify-end space-x-3 pt-4">
        <button type="button" onClick={handleCancel} disabled={isSaving} className="py-2 px-4 border border-gray-600 hover:bg-gray-600 text-gray-300 font-medium rounded-md flex items-center">
          <XCircle size={18} className="mr-2" /> Cancel
        </button>
        <button type="submit" disabled={isSaving || isLoading || isFetchingDetails} className={`py-2 px-4 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-md flex items-center justify-center disabled:opacity-50 ${BRONZE_BORDER} border-2`}>
          {isSaving ? <Loader2 className="animate-spin h-5 w-5 mr-2" /> : <Save size={18} className="mr-2" />}
          {isSaving ? 'Saving...' : (mode === 'review_new_film' ? 'Add Film to DB' : 'Save Changes')}
        </button>
      </div>
    </form>
  );
  
  const renderShowExistingFilm = () => ( renderFilmForm() );

  return (
    <div className="min-h-screen bg-gray-900 p-4 md:p-8 text-gray-200">
      <div className="max-w-3xl mx-auto bg-gray-800 p-6 md:p-8 rounded-lg shadow-xl">
        <div className="flex items-center mb-6 border-b border-gray-700 pb-3">
          { mode === 'search_tmdb' && <PlusSquare size={28} className={`mr-3 ${BRONZE_COLOR}`} /> }
          { (mode === 'review_new_film' || mode === 'edit_existing_film' || mode === 'show_existing_film') && <Edit3 size={28} className={`mr-3 ${BRONZE_COLOR}`} /> }
          <h1 className={`text-2xl md:text-3xl font-semibold ${BRONZE_COLOR}`}>
            {mode === 'search_tmdb' ? 'Add New Film - Step 1: Search' : 
             mode === 'review_new_film' ? 'Add New Film - Step 2: Review & Save' :
             (mode === 'edit_existing_film' || mode === 'show_existing_film') ? `Manage Film: ${filmData.title || 'Loading...'}` :
             'Manage Film Data'}
          </h1>
        </div>

        {error && ( <div className="mb-4 p-3 bg-red-900/30 border border-red-700 text-red-300 rounded-md flex items-center"> <AlertTriangle size={20} className="mr-2" /> {error} </div> )}
        {successMessage && !error && ( <div className="mb-4 p-3 bg-green-900/50 border border-green-700 text-green-300 rounded-md flex items-center"> {successMessage} </div> )}

        {mode === 'search_tmdb' && (
          <>
            {renderTmdbSearch()}
            {(isLoading || discovering) && <div className="text-center py-4"><Loader2 className="animate-spin h-8 w-8 text-amber-500 mx-auto" /></div>}
            {!isLoading && !discovering && sourceTab === 'tmdb' && tmdbResults.length > 0 && renderTmdbResults()}
            {!isLoading && !discovering && sourceTab === 'youtube' && ytResults.length > 0 && (
              <div className="mt-6">
                <h3 className="text-lg font-semibold text-gray-300 mb-2">{resultsHeading}:</h3>
                <ul className="space-y-3 max-h-[520px] overflow-y-auto pr-2">
                  {ytResults.map((vid) => (
                    <li key={vid.videoId} className="p-3 bg-gray-700 rounded-md hover:bg-gray-600/70 transition-colors">
                      <div className="flex items-start space-x-3">
                        {vid.thumbnail ? (
                          <img src={vid.thumbnail} alt="" className="w-24 h-16 object-cover rounded flex-shrink-0 bg-gray-600" />
                        ) : (
                          <div className="w-24 h-16 rounded flex-shrink-0 bg-gray-600 flex items-center justify-center text-gray-400">
                            <Youtube size={22} />
                          </div>
                        )}
                        <div className="flex-grow min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={vid.watchUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-amber-400 hover:text-amber-300 hover:underline inline-flex items-center gap-1 text-sm"
                            >
                              {vid.title}
                              <ExternalLink size={12} className="shrink-0 opacity-75" />
                            </a>
                            {vid.durationMinutes && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-900/70 text-red-200">
                                {vid.durationMinutes} min
                              </span>
                            )}
                            {vid.alreadyInDb && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-900/70 text-emerald-200 border border-emerald-700">
                                Already in Archive (#{vid.existingWorkId})
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-300 mt-0.5">
                            {vid.channelTitle}
                            {vid.publishedYear ? ` · ${vid.publishedYear}` : ''}
                          </p>
                          {vid.description && (
                            <p className="text-xs text-gray-400 mt-1 line-clamp-2">{vid.description}</p>
                          )}
                          <div className="pt-1.5 text-[11px]">
                            <a
                              href={vid.watchUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 hover:underline"
                            >
                              <ExternalLink size={11} /> Watch on YouTube
                            </a>
                          </div>
                        </div>
                        <div className="flex flex-col gap-1.5 self-center flex-shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              vid.alreadyInDb && vid.existingWorkId
                                ? loadExistingFilm(vid.existingWorkId)
                                : handleSelectYouTubeVideo(vid)
                            }
                            className={`py-1.5 px-3 text-white text-xs font-medium rounded-md ${
                              vid.alreadyInDb ? 'bg-amber-600 hover:bg-amber-700' : 'bg-sky-600 hover:bg-sky-700'
                            }`}
                          >
                            {vid.alreadyInDb ? 'Edit Existing' : 'Select & Ingest'}
                          </button>
                          {!vid.alreadyInDb && (
                            <button
                              type="button"
                              title="Permanently hide from future Discover runs"
                              onClick={async () => {
                                try {
                                  await apiClient.post('/admin/external-search/dismiss', {
                                    mediaType: 'FILM',
                                    externalId: vid.externalId || vid.videoId,
                                    title: vid.title,
                                  });
                                  setYtResults((prev) => prev.filter((x) => x.videoId !== vid.videoId));
                                } catch (err) {
                                  setError(err.response?.data?.message || 'Failed to dismiss video.');
                                }
                              }}
                              className="py-1 px-2.5 bg-gray-800 hover:bg-gray-900 border border-gray-600 text-gray-300 hover:text-red-300 text-[11px] rounded-md"
                            >
                              Not Relevant
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}

        {(mode === 'review_new_film' || mode === 'edit_existing_film') && (
            <>
            {(isLoading || isFetchingDetails) && <div className="text-center py-4"><Loader2 className="animate-spin h-8 w-8 text-amber-500 mx-auto" /></div>}
            {!(isLoading || isFetchingDetails) && renderFilmForm()}
            </>
        )}
        
        {mode === 'show_existing_film' && !(isLoading || isFetchingDetails) && ( renderShowExistingFilm() )}

        <div className="mt-8 text-center">
            <button onClick={() => navigate('/admin')} className="text-sm text-amber-500 hover:text-amber-400 hover:underline">
                &larr; Back to Admin Dashboard
            </button>
        </div>
      </div>
    </div>
  );
}

export default AdminFilmPage;
