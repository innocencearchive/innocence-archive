// src/pages/HomePage.jsx
import apiClient from '../apiClient';
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Loader2 } from 'lucide-react'; 

import ExploreGrid from '../components/ExploreGrid';
import FeaturedStory from '../components/FeaturedStory';
import HowToUse from '../components/HowToUse';
import MissionStatement from '../components/MissionStatement';
import RecentUpdates from '../components/RecentUpdates';
import HeroSection from '../components/HeroSection';
import { BRONZE_COLOR, BRONZE_BORDER, LIGHT_BRONZE_COLOR } from '../components/themeconstants';
// BrowseCollectionsBox is imported but will now be rendered *inside* HeroSection
import BrowseCollectionsBox from '../components/BrowseCollectionsBox'; 

const staticStats = [
  { id: 1, text: "Over 3,000 exonerations nationwide since 1989." },
  { id: 2, text: "Official misconduct contributed to over 50% of known wrongful convictions." },
  { id: 3, text: "Average time served by exonerees: 9 years." }
];

const HomePage = () => {
  const [featuredStory, setFeaturedStory] = useState(null);
  const [featuredMedia, setFeaturedMedia] = useState({ book: null, podcast: null, film: null });
  const [featuredOrg, setFeaturedOrg] = useState(null);
  const [featuredFactors, setFeaturedFactors] = useState([]);
  const [recentUpdates, setRecentUpdates] = useState([]);
  const [stats, setStats] = useState(staticStats);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchHomepageData = async () => {
      setIsLoading(true);
      setError(null);
      console.log("Fetching homepage settings...");

      try {
        const settingsResponse = await apiClient.get('/settings/featured');
        const settings = settingsResponse.data;
        console.log("Homepage settings fetched:", settings);

        const fetchPromises = [];
        const createFetchPromise = (type, endpoint) => {
          console.log(`Fetching featured ${type} from: ${endpoint}`);
          return apiClient.get(endpoint)
            .then(response => ({ type, data: response.data }))
            .catch(err => {
              const errorMessage = err.response?.data?.message || err.message || `Failed to fetch ${type}`;
              console.error(`Error fetching ${type} from ${endpoint}:`, errorMessage, err.response || err);
              return Promise.reject({ type, error: new Error(errorMessage), originalError: err });
            });
        };

        if (settings.featuredStoryId) {
          fetchPromises.push(createFetchPromise('story', `/individuals/${settings.featuredStoryId}`));
        } else {
          fetchPromises.push(Promise.resolve({ type: 'story', data: null }));
        }
        if (settings.featuredBookId) {
          fetchPromises.push(createFetchPromise('book', `/mediaworks/${settings.featuredBookId}`));
        } else {
          fetchPromises.push(Promise.resolve({ type: 'book', data: null }));
        }
        if (settings.featuredPodcastId) {
          fetchPromises.push(createFetchPromise('podcast', `/mediaworks/${settings.featuredPodcastId}`));
        } else {
          fetchPromises.push(Promise.resolve({ type: 'podcast', data: null }));
        }
        if (settings.featuredFilmId) {
          fetchPromises.push(createFetchPromise('film', `/mediaworks/${settings.featuredFilmId}`));
        } else {
          fetchPromises.push(Promise.resolve({ type: 'film', data: null }));
        }
        if (settings.featuredOrgId) {
          fetchPromises.push(createFetchPromise('org', `/organizations/${settings.featuredOrgId}`));
        } else {
          fetchPromises.push(Promise.resolve({ type: 'org', data: null }));
        }
        if (Array.isArray(settings.featuredFactorIds) && settings.featuredFactorIds.length > 0) {
          const factorIdsQuery = settings.featuredFactorIds.join(',');
          fetchPromises.push(createFetchPromise('factors', `/factors?ids=${factorIdsQuery}`));
        } else {
          fetchPromises.push(Promise.resolve({ type: 'factors', data: [] }));
        }
        fetchPromises.push(
          apiClient
            .get('/updates?limit=6')
            .then((response) => ({ type: 'updates', data: response.data || [] }))
            .catch(() => ({ type: 'updates', data: [] }))
        );

        console.log(`Executing ${fetchPromises.length} fetches for featured content...`);
        const results = await Promise.allSettled(fetchPromises);
        console.log("Featured content fetch results:", results);

        let fetchErrorOccurred = false;
        const newMedia = { book: null, podcast: null, film: null };

        results.forEach(result => {
          if (result.status === 'fulfilled') {
            const { type, data } = result.value;
            switch (type) {
              case 'story': setFeaturedStory(data); break;
              case 'book': newMedia.book = data; break;
              case 'podcast': newMedia.podcast = data; break;
              case 'film': newMedia.film = data; break;
              case 'org': setFeaturedOrg(data); break;
              case 'factors': setFeaturedFactors(data || []); break;
              case 'updates': setRecentUpdates(Array.isArray(data) ? data : []); break;
              default: break;
            }
          } else {
            console.error(`Failed to fetch data for type '${result.reason?.type || 'unknown'}':`, result.reason?.error?.message || result.reason);
            fetchErrorOccurred = true;
          }
        });

        setFeaturedMedia(newMedia);

        if (fetchErrorOccurred) {
          setError("Failed to load some homepage content. Please try again later.");
        }

      } catch (err) {
        console.error("Error in fetchHomepageData (likely settings fetch):", err);
        const errorMessage = err.response?.data?.message || err.message || "An unexpected error occurred loading homepage data.";
        setError(errorMessage);
        setFeaturedStory(null);
        setFeaturedMedia({ book: null, podcast: null, film: null });
        setFeaturedOrg(null);
        setFeaturedFactors([]);
      } finally {
        setIsLoading(false);
        console.log("Finished fetching homepage data.");
      }
    };

    fetchHomepageData();

    const setVh = () => {
        const vh = window.innerHeight * 0.01;
        document.documentElement.style.setProperty('--vh', `${vh}px`);
    };
    setVh();
    window.addEventListener('resize', setVh);
    return () => window.removeEventListener('resize', setVh);

  }, []);

  if (isLoading) {
    return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-gray-900 text-center py-40 text-gray-400 text-xl">
            <Loader2 className="h-12 w-12 animate-spin text-amber-500 mb-4" />
            Loading Innocence Archive...
        </div>
    );
  }

  if (error && !featuredStory && !featuredOrg && featuredMedia.book === null && featuredMedia.podcast === null && featuredMedia.film === null) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-900 text-center py-20 px-4 text-red-500">
        <AlertCircle className="mx-auto h-12 w-12 text-red-400 mb-4" />
        <h2 className="text-xl font-semibold mb-2">Error Loading Homepage</h2>
        <p className="text-sm">{error}</p>
      </div>
    );
  }

  return (
    <>
      {/* HeroSection will now be responsible for rendering BrowseCollectionsBox internally */}
      <HeroSection /> 
      
      {/* --- REMOVED: Placeholder for BrowseCollectionsBox from here --- */}
      {/* <div className="bg-black px-4 md:px-8 py-8 md:py-12"> 
        <BrowseCollectionsBox />
      </div> 
      */}
      {/* --- END OF REMOVED Placeholder --- */}

      <main className="bg-black pt-8 md:pt-12 lg:pt-16 px-4 md:px-8 pb-16 md:pb-20 lg:pb-24">
        {error && (
            <div className="max-w-6xl mx-auto mb-10 p-3 rounded-md bg-red-900/50 text-red-300 flex items-center">
               <AlertCircle className="mr-2 h-5 w-5 flex-shrink-0" />
               <span>Warning: {error} Some content might be missing.</span>
            </div>
        )}
        {featuredStory && (
             <div className="mb-16 md:mb-20 lg:mb-24">
                <FeaturedStory story={featuredStory} />
             </div>
        )}
        <div className="mb-16 md:mb-20 lg:mb-24">
           <ExploreGrid
              featuredMedia={featuredMedia}
              featuredOrg={featuredOrg}
              stats={stats}
              factors={featuredFactors}
            />
        </div>

        {/* Stories Yet to Be Told Callout */}
        <div className="max-w-6xl mx-auto mb-16 md:mb-20 lg:mb-24">
          <div className="bg-gray-900/90 border border-[#af7a56]/40 rounded-lg p-6 md:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <p className={`text-xs uppercase tracking-[0.2em] ${BRONZE_COLOR} font-semibold`}>
                For Journalists, Filmmakers &amp; Researchers
              </p>
              <h2 className={`text-2xl md:text-3xl font-serif font-semibold tracking-wide uppercase ${LIGHT_BRONZE_COLOR}`}>
                Stories Yet to Be Told
              </h2>
              <p className="text-sm text-gray-300 leading-relaxed">
                Thousands of wrongfully convicted Americans have never been featured in a book,
                documentary, podcast, or news profile. Browse the index of names and years lost
                still waiting to be brought into the public light.
              </p>
            </div>
            <Link
              to="/untold-stories"
              className={`shrink-0 px-5 py-2.5 border-2 ${BRONZE_BORDER} ${LIGHT_BRONZE_COLOR} hover:bg-[#af7a56] hover:text-black font-semibold rounded text-sm transition-colors duration-150`}
            >
              Explore Untold Stories →
            </Link>
          </div>
        </div>

        <div className="mb-16 md:mb-20 lg:mb-24">
           <HowToUse />
        </div>
        <div className="mb-16 md:mb-20 lg:mb-24">
           <RecentUpdates updates={recentUpdates} />
        </div>
        <div>
           <MissionStatement />
        </div>
      </main>
    </>
  );
};

export default HomePage;
