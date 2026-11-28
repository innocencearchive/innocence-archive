// src/components/KeyInfo.jsx
import React from 'react';
import { Link } from 'react-router-dom';
import { BRONZE_COLOR } from './themeconstants';

const KeyInfo = ({ info }) => {
  // Helper function to display N/A for null or undefined values
  const displayValue = (value, suffix = '') => (value !== null && typeof value !== 'undefined' ? `${value}${suffix}` : 'N/A');

  // Safely get the crime name using optional chaining
  const crimeName = info?.crimeCategory?.crime_name; // Added optional chaining for info

  // Check if contributingFactors exists and is a non-empty array
  const hasContributingFactors = info?.contributingFactors && Array.isArray(info.contributingFactors) && info.contributingFactors.length > 0; // Added optional chaining for info

  // REFACTOR: Removed background, border, and rounded-lg from the aside element.
  // These styles should be applied by the container div in the page layout.
  // Kept internal padding (p-4).
  return (
    <aside aria-label="Key Case Information" className="p-4">
      <h3 className={`text-lg font-semibold ${BRONZE_COLOR} mb-3`}>Key Information</h3>
      {/* Use a definition list for better semantics */}
      <dl className="space-y-1 text-sm text-gray-300">
        <div>
          <dt className="inline font-semibold">State:</dt>
          {/* Use schema field: caseLocationState */}
          <dd className="inline ml-1">{displayValue(info?.caseLocationState)}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">County:</dt>
          {/* Use schema field: caseLocationCounty */}
          <dd className="inline ml-1">{displayValue(info?.caseLocationCounty)}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">Conviction Year:</dt>
          {/* Use schema field: convictionYear */}
          <dd className="inline ml-1">{displayValue(info?.convictionYear)}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">Status:</dt>
          {/* Use schema field: status. Display exonerationOrReleaseYear conditionally */}
          <dd className="inline ml-1">
            {displayValue(info?.status)}
            {info?.exonerationOrReleaseYear ? ` (${info.exonerationOrReleaseYear})` : ''}
          </dd>
        </div>
        <div>
          <dt className="inline font-semibold">Time Served:</dt>
          <dd className="inline ml-1">
            {info?.timeServed
              ? info.timeServed
              : displayValue(info?.timeServedYears, ' years')}
          </dd>
        </div>
        <div>
          <dt className="inline font-semibold">Crime Category:</dt>
          <dd className="inline ml-1">{displayValue(crimeName)}</dd>
        </div>
        <div>
          <dt className="font-semibold">Contributing Factors:</dt>
          <dd className="ml-1">
            {hasContributingFactors ? (
              <ul className="flex flex-wrap gap-1.5 mt-1.5">
                {info.contributingFactors.map((factor) => (
                  <li key={factor.id}>
                    <Link
                      to={`/factor/${factor.id}`}
                      className="inline-block px-2 py-0.5 rounded bg-gray-800 hover:bg-amber-900/60 border border-gray-700 hover:border-amber-600/70 text-xs text-amber-300 transition-colors"
                    >
                      {factor.name || 'Unnamed Factor'}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              'N/A'
            )}
          </dd>
        </div>
      </dl>
    </aside>
  );
};

export default KeyInfo;
