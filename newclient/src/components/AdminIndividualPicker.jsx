import React, { useState, useEffect } from 'react';
import { User, X, ExternalLink, Loader2 } from 'lucide-react';
import apiClient from '../apiClient';

/**
 * Formats an individual record with enough identifying metadata to immediately
 * disambiguate common names (e.g., multiple "Robert Johnson" entries).
 * Example: "#1482 Robert Johnson — MO · 1997→2021 · Murder · NRE-only"
 */
export function formatIndividualLabel(ind) {
  if (!ind) return '';
  const name = [ind.firstName, ind.lastName].filter(Boolean).join(' ') || `Individual #${ind.id}`;
  const parts = [];
  if (ind.caseLocationState) parts.push(ind.caseLocationState);
  if (ind.convictionYear || ind.exonerationOrReleaseYear) {
    parts.push(`${ind.convictionYear || '?'}→${ind.exonerationOrReleaseYear || '?'}`);
  }
  const crime = ind.crimeCategory?.name;
  if (crime) parts.push(crime);
  if (ind.nreOnly || ind.isPublished === false) {
    parts.push('NRE-only');
  }
  return `#${ind.id} ${name}${parts.length ? ` — ${parts.join(' · ')}` : ''}`;
}

export function getIndividualInspectUrl(ind) {
  if (!ind?.id) return '/admin/manage/individuals';
  if (ind.isPublished && !ind.nreOnly) return `/profile/${ind.id}`;
  const name = [ind.firstName, ind.lastName].filter(Boolean).join(' ');
  return `/admin/manage/individuals?search=${encodeURIComponent(name || String(ind.id))}`;
}

/**
 * Reusable rich Individual typeahead & chip picker for Films, Books, Podcasts, and News.
 */
function AdminIndividualPicker({
  linkedIndividuals = [],
  onChange,
  label = 'Link Featured Individuals (optional)',
  placeholder = "Type an individual's name to link...",
}) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const res = await apiClient.get(`/news/admin/search-individuals?q=${encodeURIComponent(q)}`);
        setHits(res.data || []);
      } catch {
        setHits([]);
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => clearTimeout(t);
  }, [query]);

  const addIndividual = (hit) => {
    if (!linkedIndividuals.some((x) => x.id === hit.id)) {
      onChange([...linkedIndividuals, hit]);
    }
    setQuery('');
    setHits([]);
  };

  const removeIndividual = (id) => {
    onChange(linkedIndividuals.filter((x) => x.id !== id));
  };

  return (
    <div className="p-3.5 bg-gray-900/60 border border-gray-700 rounded-md space-y-2">
      <label className="block text-sm font-medium text-amber-300">{label}</label>

      {linkedIndividuals.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {linkedIndividuals.map((ind) => (
            <span
              key={ind.id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-950/70 border border-amber-600/60 text-amber-200 text-xs"
            >
              <User size={11} />
              <span>
                {ind.firstName} {ind.lastName}
                {ind.caseLocationState ? ` (${ind.caseLocationState})` : ''}
              </span>
              <a
                href={getIndividualInspectUrl(ind)}
                target="_blank"
                rel="noopener noreferrer"
                title="Open individual record in new tab"
                className="text-sky-400 hover:text-sky-300"
              >
                <ExternalLink size={11} />
              </a>
              <button
                type="button"
                onClick={() => removeIndividual(ind.id)}
                className="text-amber-400 hover:text-white"
                aria-label="Remove individual"
              >
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className="w-full p-2 pr-8 bg-gray-800 border border-gray-700 rounded text-xs text-white focus:outline-none focus:ring-1 focus:ring-amber-500"
        />
        {searching && (
          <Loader2 size={14} className="animate-spin text-amber-400 absolute right-2.5 top-2" />
        )}
      </div>

      {hits.length > 0 && (
        <div className="max-h-56 overflow-y-auto divide-y divide-gray-800 bg-gray-800 border border-gray-700 rounded text-xs">
          {hits.map((hit) => {
            const alreadySelected = linkedIndividuals.some((x) => x.id === hit.id);
            const years =
              hit.convictionYear || hit.exonerationOrReleaseYear
                ? `${hit.convictionYear || '?'}→${hit.exonerationOrReleaseYear || '?'}`
                : null;
            const isNreOnly = hit.nreOnly || hit.isPublished === false;
            return (
              <div
                key={hit.id}
                className="px-2.5 py-2 hover:bg-gray-700/70 flex items-start justify-between gap-2"
              >
                <button
                  type="button"
                  disabled={alreadySelected}
                  onClick={() => addIndividual(hit)}
                  className="text-left flex-1 min-w-0 disabled:opacity-50"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-gray-100">
                      #{hit.id} {hit.firstName} {hit.lastName}
                    </span>
                    {hit.caseLocationState && (
                      <span className="px-1.5 py-0.5 rounded bg-gray-900 text-gray-300 text-[10px]">
                        {hit.caseLocationState}
                      </span>
                    )}
                    {years && <span className="text-gray-400 text-[11px]">{years}</span>}
                    {hit.crimeCategory?.name && (
                      <span className="text-gray-400 text-[11px]">· {hit.crimeCategory.name}</span>
                    )}
                    {isNreOnly ? (
                      <span className="px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-700/70 text-amber-300 text-[10px]">
                        NRE-only (auto-publishes on link)
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-950/70 border border-emerald-700/60 text-emerald-300 text-[10px]">
                        Published
                      </span>
                    )}
                  </div>
                  {(hit.narrativeSummary || hit.summaryNotes) && (
                    <p className="text-[11px] text-gray-400 line-clamp-1 mt-0.5">
                      {hit.narrativeSummary || hit.summaryNotes}
                    </p>
                  )}
                </button>
                <a
                  href={getIndividualInspectUrl(hit)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Inspect individual record in new tab"
                  className="p-1 text-sky-400 hover:text-sky-300 shrink-0"
                >
                  <ExternalLink size={13} />
                </a>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default AdminIndividualPicker;
