import React from 'react';
import { BRONZE_COLOR } from './themeconstants';

/**
 * Renders a media title with refined subtitle typography.
 * - Keeps the main title in bold uppercase bronze serif.
 * - Splits "Main Title: Subtitle" automatically if no explicit subtitle prop is provided,
 *   rendering the subtitle in a calmer, smaller, mixed-case serif style so long subtitles
 *   never shout in huge all-caps.
 */
export function splitTitleAndSubtitle(rawTitle, explicitSubtitle) {
  const titleStr = (rawTitle || '').trim();
  const subStr = (explicitSubtitle || '').trim();

  if (subStr) {
    // Avoid duplicating the subtitle if it's already appended to titleStr after ": "
    const lowerTitle = titleStr.toLowerCase();
    const lowerSub = subStr.toLowerCase();
    if (lowerTitle.endsWith(`: ${lowerSub}`)) {
      return {
        mainTitle: titleStr.slice(0, titleStr.length - subStr.length - 2).trim(),
        subtitle: subStr,
      };
    }
    return { mainTitle: titleStr, subtitle: subStr };
  }

  const colonIdx = titleStr.indexOf(': ');
  if (colonIdx > 0 && colonIdx < titleStr.length - 2) {
    const before = titleStr.slice(0, colonIdx).trim();
    const after = titleStr.slice(colonIdx + 2).trim();
    // Only treat as a subtitle if both halves are meaningful
    if (before.length >= 2 && after.length >= 4) {
      return { mainTitle: before, subtitle: after };
    }
  }

  return { mainTitle: titleStr, subtitle: '' };
}

function MediaTitleHeading({ title, subtitle, className = 'mb-4' }) {
  const { mainTitle, subtitle: resolvedSubtitle } = splitTitleAndSubtitle(title, subtitle);
  const isLongMain = mainTitle.length > 55;

  return (
    <div className={`text-center ${className}`}>
      <h1
        className={`${
          isLongMain ? 'text-2xl md:text-4xl' : 'text-4xl md:text-5xl'
        } ${BRONZE_COLOR} font-serif font-bold tracking-wider uppercase leading-tight`}
      >
        {mainTitle}
      </h1>
      {resolvedSubtitle && (
        <p className="media-subtitle text-lg md:text-2xl text-gray-300 font-serif font-normal italic tracking-normal leading-snug max-w-4xl mx-auto mt-2.5">
          {resolvedSubtitle}
        </p>
      )}
    </div>
  );
}

export default MediaTitleHeading;
