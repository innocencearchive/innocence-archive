/* ========================================================================== */
/* --- File: src/components/MentionedInMediaList.jsx (Refactored v1) ---    */
/* --- Displays list of media items mentioning the organization ---         */
/* ========================================================================== */
import React from 'react';
import { Link } from 'react-router-dom';
import { Tv, BookOpen, Mic, Clapperboard, FileText, Loader2, AlertTriangle } from 'lucide-react'; // Added Loader2, AlertTriangle and specific media icons
import { BRONZE_COLOR } from './themeconstants';

// Helper to get appropriate icon based on MediaItemType or MediaWorkType
// This might need adjustment based on the actual data structure of mediaItems
const getMediaIcon = (type) => {
    // Prioritize MediaItemType if available
    if (type?.includes('EPISODE')) return <Tv size={14} className="mr-1.5 text-gray-400 flex-shrink-0" />;
    if (type?.includes('PODCAST')) return <Mic size={14} className="mr-1.5 text-gray-400 flex-shrink-0" />;
    // Check MediaWorkType
    if (type === 'BOOK' || type === 'BOOK_CONTENT') return <BookOpen size={14} className="mr-1.5 text-gray-400 flex-shrink-0" />;
    if (type?.includes('FILM') || type?.includes('DOCUMENTARY')) return <Clapperboard size={14} className="mr-1.5 text-gray-400 flex-shrink-0" />;
    // Default
    return <FileText size={14} className="mr-1.5 text-gray-400 flex-shrink-0" />;
};

const stripContentPrefix = (title) =>
    String(title || '')
        .trim()
        .replace(/^(?:book|film|documentary)\s+content\s*:\s*/i, '')
        .replace(/\s+\((?:BOOK|FILM|DOCUMENTARY)\)$/i, '')
        .trim();

const formatCleanMediaLabel = (item) => {
    const itemType = item?.itemMediaType;
    const workType = item?.work?.workType;
    if (itemType === 'BOOK_CONTENT' || (workType === 'BOOK' && itemType !== 'BOOK_CHAPTER')) return 'Book';
    if (itemType === 'BOOK_CHAPTER') return 'Book Chapter';
    if (itemType === 'FILM_CONTENT' || workType === 'FILM') return 'Film';
    if (workType === 'DOCUSERIES') return 'Docuseries';
    if (itemType === 'DOCUMENTARY_CONTENT' || workType === 'DOCUMENTARY') return 'Documentary';
    if (itemType === 'PODCAST_EPISODE') return 'Podcast Episode';
    if (itemType === 'TV_EPISODE') return 'TV Episode';
    if (workType === 'PODCAST_SERIES') return 'Podcast';
    const raw = itemType || workType || 'Media';
    return raw.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
};

// Helper to determine link path (assumes item has 'id' and potentially 'workId' or a type indicator)
const getMediaLink = (item) => {
    const workType = item.work?.workType;
    const itemType = item.itemMediaType;
    const workId = item.workId || item.work?.id;

    if (itemType === 'PODCAST_EPISODE' || itemType === 'TV_EPISODE' || itemType === 'BOOK_CHAPTER') {
        return `/item/${item.id}`;
    }
    if (workId) {
        if (itemType === 'BOOK_CONTENT' || workType === 'BOOK') return `/book/${workId}`;
        if (workType === 'DOCUSERIES') return `/media/${workId}`;
        if (
            itemType === 'FILM_CONTENT' ||
            itemType === 'DOCUMENTARY_CONTENT' ||
            workType === 'FILM' ||
            workType === 'DOCUMENTARY'
        ) {
            return `/film/${workId}`;
        }
        if (item.itemTitle && workType === 'PODCAST_SERIES') return `/item/${item.id}`;
        return `/media/${workId}`;
    }
    return `/item/${item.id}`;
};


/**
 * MentionedInMediaList Component
 * Renders a list of media items/works where the organization is mentioned.
 * Handles loading and error states.
 * Expects parent container to handle border, padding, and scrolling.
 *
 * Props:
 * - mediaItems: An array of media item/work objects (e.g., { id, title, itemTitle, workId, itemMediaType, work?.workType }). Structure needs verification.
 * - isLoading: Boolean indicating if data is loading.
 * - error: String containing error message, or null/undefined if no error.
 */
const MentionedInMediaList = ({ mediaItems, isLoading, error }) => {
    const title = "Mentioned In Media";

    const renderContent = () => {
        if (isLoading) {
            return (
                <div className="flex items-center justify-center text-gray-400 text-sm py-4">
                    <Loader2 className="animate-spin mr-2 h-4 w-4" />
                    <span>Loading media mentions...</span>
                </div>
            );
        }

        if (error) {
            return (
                <div className="flex items-center text-red-400 text-sm py-4">
                   <AlertTriangle className="mr-2 flex-shrink-0 h-4 w-4" />
                   <span>Error: {error}</span>
                </div>
            );
        }

        if (!mediaItems || mediaItems.length === 0) {
            return <p className="text-sm text-gray-400 italic pl-1 py-4">Not mentioned in any indexed media.</p>;
        }

        const seenPaths = new Set();
        const dedupedItems = mediaItems.filter((item) => {
            const p = getMediaLink(item);
            if (seenPaths.has(p)) return false;
            seenPaths.add(p);
            return true;
        });

        return (
            <ul className="space-y-2 text-sm">
                {dedupedItems.map(item => {
                    const isShadow =
                        item.itemMediaType === 'BOOK_CONTENT' ||
                        item.itemMediaType === 'FILM_CONTENT' ||
                        item.itemMediaType === 'DOCUMENTARY_CONTENT';
                    const cleaned = stripContentPrefix(item.itemTitle || item.title);
                    const displayTitle = isShadow
                        ? item.work?.title || cleaned || 'Untitled Media'
                        : cleaned || item.work?.title || 'Untitled Media';
                    const displayType = item.itemMediaType || item.work?.workType || 'UNKNOWN';
                    const typeLabel = formatCleanMediaLabel(item);
                    const linkPath = getMediaLink(item);

                    return (
                        <li key={item.id || item.workId} className="flex items-start">
                            {getMediaIcon(displayType)}
                            <Link to={linkPath} className="text-gray-300 hover:text-amber-400 transition-colors">
                                {displayTitle}
                                <span className="text-xs text-gray-500 ml-1">({typeLabel})</span>
                            </Link>
                        </li>
                    );
                })}
            </ul>
        );
    };

    return (
        // No outer container/section - parent provides it
        <div>
            <h4 className={`text-md font-semibold ${BRONZE_COLOR} mb-3 flex items-center`}>
                <Tv className="mr-2 h-4 w-4" /> {/* Using Tv as general media icon for title */}
                {title}
            </h4>
            {renderContent()}
        </div>
    );
};

export default MentionedInMediaList;
