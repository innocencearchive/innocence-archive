/* ========================================================================== */
/* --- File: src/components/RelatedMediaList.jsx (Refactored v4) ---        */
/* --- Displays list of related media items (M2M relation) ---            */
/* --- Implements dynamic linking based on media type ---                 */
/* ========================================================================== */
import React from 'react';
import { Link } from 'react-router-dom';
import { ListTree, Tv, BookOpen, Mic, Clapperboard, FileText, Loader2, AlertTriangle } from 'lucide-react'; // Use ListTree for title, added specific icons + state icons
import { BRONZE_COLOR } from './themeconstants';

// Helper to get appropriate icon based on MediaItemType or MediaWorkType
const getMediaIcon = (item) => {
    // Determine type based on item's own type or its parent work's type
    const itemType = item?.itemMediaType;
    const workType = item?.work?.workType;
    const type = itemType || workType || 'UNKNOWN';

    // Prioritize specific item types first
    if (itemType === 'PODCAST_EPISODE') return <Mic size={14} className="mr-1.5 text-gray-400 flex-shrink-0" />;
    if (itemType === 'TV_EPISODE') return <Tv size={14} className="mr-1.5 text-gray-400 flex-shrink-0" />;
    if (itemType === 'BOOK_CONTENT' || itemType === 'BOOK_CHAPTER') return <BookOpen size={14} className="mr-1.5 text-gray-400 flex-shrink-0" />;
    if (itemType === 'FILM_CONTENT' || itemType === 'DOCUMENTARY_CONTENT') return <Clapperboard size={14} className="mr-1.5 text-gray-400 flex-shrink-0" />;

    // Fallback to work types if item type is generic or missing
    if (workType === 'PODCAST_SERIES') return <Mic size={14} className="mr-1.5 text-gray-400 flex-shrink-0" />;
    if (workType === 'TV_SERIES') return <Tv size={14} className="mr-1.5 text-gray-400 flex-shrink-0" />;
    if (workType === 'BOOK') return <BookOpen size={14} className="mr-1.5 text-gray-400 flex-shrink-0" />;
    if (workType === 'FILM' || workType === 'DOCUMENTARY' || workType === 'DOCUSERIES') return <Clapperboard size={14} className="mr-1.5 text-gray-400 flex-shrink-0" />;

    // Default icon
    return <FileText size={14} className="mr-1.5 text-gray-400 flex-shrink-0" />;
};


const SHADOW_TYPES = new Set(['BOOK_CONTENT', 'FILM_CONTENT', 'DOCUMENTARY_CONTENT']);

const stripContentPrefix = (title) =>
    String(title || '')
        .trim()
        .replace(/^(?:book|film|documentary)\s+content\s*:\s*/i, '')
        .replace(/\s+\((?:BOOK|FILM|DOCUMENTARY)\)$/i, '')
        .trim();

// **UPDATED Helper to determine link path based on media type**
const getMediaLink = (item) => {
    const itemId = item?.id;
    const itemType = item?.itemMediaType;
    const workId = item?.work?.id || item?.workId;
    const workType = item?.work?.workType || item?.workType;

    // --- Priority 1: Standalone Books -> /book/:workId ---
    if (itemType === 'BOOK_CONTENT' || (workType === 'BOOK' && itemType !== 'BOOK_CHAPTER')) {
        if (workId) return `/book/${workId}`;
        return itemId ? `/item/${itemId}` : '#';
    }

    // --- Priority 2: Films & Documentaries -> /film/:workId (Docuseries -> /media/:workId) ---
    if (
        itemType === 'FILM_CONTENT' ||
        itemType === 'DOCUMENTARY_CONTENT' ||
        workType === 'FILM' ||
        workType === 'DOCUMENTARY'
    ) {
        if (workId) {
            return workType === 'DOCUSERIES' ? `/media/${workId}` : `/film/${workId}`;
        }
        return itemId ? `/item/${itemId}` : '#';
    }

    // --- Priority 3: Specific MediaItem page (Podcast/TV Episodes, Book Chapters, Articles) ---
    if (itemId && itemType && !SHADOW_TYPES.has(itemType)) {
        return `/item/${itemId}`;
    }

    // --- Priority 4: MediaWork page (Podcast Series, TV Series, Docuseries) ---
    if (workId) {
        return `/media/${workId}`;
    }

    if (item?.id && item?.workType) {
        if (item.workType === 'BOOK') return `/book/${item.id}`;
        if (item.workType === 'FILM' || item.workType === 'DOCUMENTARY') return `/film/${item.id}`;
        return `/media/${item.id}`;
    }

    console.warn("Could not determine link for related media item:", item);
    return "#";
};

// Helper to format clean human-readable type label (never showing "book content" / "film content")
const formatMediaTypeString = (item) => {
    const itemType = item?.itemMediaType;
    const workType = item?.work?.workType || item?.workType;

    if (itemType === 'BOOK_CONTENT' || (workType === 'BOOK' && itemType !== 'BOOK_CHAPTER')) return 'Book';
    if (itemType === 'BOOK_CHAPTER') return 'Book Chapter';
    if (itemType === 'FILM_CONTENT' || workType === 'FILM') return 'Film';
    if (workType === 'DOCUSERIES') return 'Docuseries';
    if (itemType === 'DOCUMENTARY_CONTENT' || workType === 'DOCUMENTARY') return 'Documentary';
    if (itemType === 'PODCAST_EPISODE') return 'Podcast Episode';
    if (itemType === 'TV_EPISODE') return 'TV Episode';
    if (workType === 'PODCAST_SERIES') return 'Podcast';
    if (workType === 'TV_SERIES') return 'TV Series';
    if (itemType === 'ACADEMIC_PAPER' || workType === 'ACADEMIC_PAPER') return 'Academic Paper';
    if (itemType === 'ARTICLE' || workType === 'NEWS_ARTICLE') return 'Article';

    if (itemType && itemType !== 'UNKNOWN' && itemType !== 'OTHER') {
        return itemType.replace(/_/g, ' ').toLowerCase();
    }
    if (workType && workType !== 'UNKNOWN' && workType !== 'OTHER') {
        return workType.replace(/_/g, ' ').toLowerCase();
    }
    return 'Media';
};

const getDisplayTitle = (item) => {
    const itemType = item?.itemMediaType;
    const workType = item?.work?.workType;
    const workTitle = item?.work?.title?.trim();
    const cleanedItemTitle = stripContentPrefix(item?.itemTitle);

    if (
        SHADOW_TYPES.has(itemType) ||
        ((workType === 'BOOK' || workType === 'FILM' || workType === 'DOCUMENTARY') && itemType !== 'BOOK_CHAPTER')
    ) {
        return workTitle || cleanedItemTitle || 'Untitled Media';
    }
    return cleanedItemTitle || workTitle || 'Untitled Media';
};

/**
 * RelatedMediaList Component
 * Renders a list of related media items (e.g., part 2, related case).
 * Handles loading and error states.
 * Expects parent container to handle border, padding, and scrolling.
 *
 * Props:
 * - mediaItems: An array of MediaItem objects (MUST include parent 'work' object with id and workType).
 * - isLoading: Boolean indicating if data is loading.
 * - error: String containing error message, or null/undefined if no error.
 */
const RelatedMediaList = ({ mediaItems, isLoading, error, title = "Related Media" }) => {

    const renderContent = () => {
        if (isLoading) {
            return (
                <div className="flex items-center justify-center text-gray-400 text-sm py-4">
                    <Loader2 className="animate-spin mr-2 h-4 w-4" />
                    <span>Loading related media...</span>
                </div>
            );
        }

        if (error) {
            return (
                <div className="flex items-center text-red-400 text-sm py-4">
                   <AlertTriangle className="mr-2 flex-shrink-0 h-4 w-4" />
                   <span>Error: {typeof error === 'string' ? error : 'Could not load related media.'}</span>
                </div>
            );
        }

        if (!mediaItems || mediaItems.length === 0) {
            return <p className="text-sm text-gray-400 italic pl-1 py-4">No related media items listed.</p>;
        }

        const seenTargets = new Set();
        const dedupedItems = mediaItems.filter((item) => {
            if (!item?.id) return false;
            const path = getMediaLink(item);
            const dedupKey = path !== '#' ? path : `item-${item.id}`;
            if (seenTargets.has(dedupKey)) return false;
            seenTargets.add(dedupKey);
            return true;
        });

        return (
            <ul className="space-y-2 text-sm">
                {dedupedItems.map(item => {
                    const displayTitle = getDisplayTitle(item);
                    const linkPath = getMediaLink(item);
                    const typeString = formatMediaTypeString(item);

                    return (
                        <li key={item.id} className="flex items-start"> {/* Use unique item ID as key */}
                            {getMediaIcon(item)} {/* Icon based on type */}
                            {linkPath !== "#" ? (
                                <Link to={linkPath} className="text-gray-300 hover:text-amber-400 transition-colors">
                                    {displayTitle}
                                    {/* Display formatted type string */}
                                    <span className="text-xs text-gray-500 ml-1 capitalize">({typeString})</span>
                                </Link>
                            ) : (
                                // Render without link if path couldn't be determined
                                <span className="text-gray-300">
                                    {displayTitle}
                                    <span className="text-xs text-gray-500 ml-1 capitalize">({typeString})</span>
                                </span>
                            )}
                        </li>
                    );
                })}
            </ul>
        );
    };

    return (
        <div>
            <h4 className={`text-md font-semibold ${BRONZE_COLOR} mb-3 flex items-center`}>
                <ListTree className="mr-2 h-4 w-4" />
                {title}
            </h4>
            {renderContent()}
        </div>
    );
};

export default RelatedMediaList;
