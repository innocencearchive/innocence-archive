// src/pages/AdminBrowseEditPage.jsx
// Stage 5 · General Record Editor (/admin/edit)
// Search, preview, live-edit, unverify, or unpublish ANY record across the archive
// (verified, published, or pending) using the same slide-over AdminRecordInspectorModal.

import React, { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Edit3,
  Eye,
  Search,
  RefreshCw,
  RotateCcw,
  Globe,
  EyeOff,
  Users,
  BookOpen,
  Mic,
  Building2,
  UserCheck,
  ExternalLink,
  X,
} from 'lucide-react';
import apiClient from '../apiClient';
import { BRONZE_COLOR } from '../components/themeconstants';
import AdminRecordInspectorModal from '../components/AdminRecordInspectorModal';

const TABS = [
  { key: 'individuals', label: 'Individuals', icon: Users },
  { key: 'mediaworks', label: 'Books, Films & Series', icon: BookOpen },
  { key: 'mediaitems', label: 'Episodes & Chapters', icon: Mic },
  { key: 'organizations', label: 'Organizations', icon: Building2 },
  { key: 'involvedpersons', label: 'Involved Persons', icon: UserCheck },
];

const REFERENCE_LINKS = [
  { key: 'contributingfactors', label: 'Contributing Factors' },
  { key: 'crimecategories', label: 'Crime Categories' },
  { key: 'individualgroups', label: 'Individual Groups' },
  { key: 'informationsources', label: 'Information Sources' },
];

const STATUS_BADGE = {
  VERIFIED: 'bg-green-900/60 text-green-300 border-green-700/70',
  UNVERIFIED: 'bg-amber-900/60 text-amber-300 border-amber-700/70',
  IN_REVIEW: 'bg-blue-900/60 text-blue-300 border-blue-700/70',
  DISPUTED: 'bg-red-900/60 text-red-300 border-red-700/70',
};

function getRowTitle(resource, row) {
  if (resource === 'individuals' || resource === 'involvedpersons') {
    return [row.firstName, row.lastName].filter(Boolean).join(' ') || `#${row.id}`;
  }
  if (resource === 'mediaworks') return row.title || `#${row.id}`;
  if (resource === 'mediaitems') return row.itemTitle || `Media Item #${row.id}`;
  return row.name || `#${row.id}`;
}

function getRowSubtitle(resource, row) {
  if (resource === 'individuals') {
    const parts = [];
    if (row.caseLocationState) parts.push(row.caseLocationState);
    if (row.convictionYear || row.exonerationOrReleaseYear) {
      parts.push(`${row.convictionYear || '?'}→${row.exonerationOrReleaseYear || '?'}`);
    }
    if (row.crimeCategory?.name) parts.push(row.crimeCategory.name);
    return parts.join(' · ');
  }
  if (resource === 'mediaworks') {
    return [row.workType, row.creatorName, row.publicationOrReleaseYear].filter(Boolean).join(' · ');
  }
  if (resource === 'mediaitems') {
    return [row.work?.title, row.itemMediaType, row.releaseDate ? String(row.releaseDate).slice(0, 10) : null]
      .filter(Boolean)
      .join(' · ');
  }
  if (resource === 'organizations') {
    return [row.type, row.locationState].filter(Boolean).join(' · ');
  }
  if (resource === 'involvedpersons') {
    return [row.role, row.affiliation].filter(Boolean).join(' · ');
  }
  return '';
}

function AdminBrowseEditPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = TABS.some((t) => t.key === searchParams.get('type'))
    ? searchParams.get('type')
    : 'mediaitems';

  const [activeTab, setActiveTab] = useState(initialTab);
  const [searchInput, setSearchInput] = useState(searchParams.get('q') || '');
  const [debouncedQuery, setDebouncedQuery] = useState(searchParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | VERIFIED | UNVERIFIED | DISPUTED | UNPUBLISHED
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const [inspectorIndex, setInspectorIndex] = useState(null);
  const [inspectorMode, setInspectorMode] = useState('edit');

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchInput.trim()), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadRows = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (debouncedQuery) qs.set('search', debouncedQuery);
      const url = `/admin/${activeTab}${qs.toString() ? `?${qs.toString()}` : ''}`;
      const res = await apiClient.get(url);
      setRows(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to load records.');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [activeTab, debouncedQuery]);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  const switchTab = (key) => {
    setActiveTab(key);
    setStatusFilter('ALL');
    setInspectorIndex(null);
    const next = { type: key };
    if (searchInput.trim()) next.q = searchInput.trim();
    setSearchParams(next, { replace: true });
  };

  const filteredRows = rows.filter((r) => {
    if (statusFilter === 'VERIFIED') return r.verificationStatus === 'VERIFIED';
    if (statusFilter === 'UNVERIFIED') return r.verificationStatus !== 'VERIFIED';
    if (statusFilter === 'DISPUTED') return r.verificationStatus === 'DISPUTED';
    if (statusFilter === 'UNPUBLISHED' && activeTab === 'individuals') return !r.isPublished;
    if (statusFilter === 'NEEDS_STORY' && activeTab === 'individuals') {
      return Boolean(r.isPublished) && !(r.narrativeSummary && r.narrativeSummary.trim());
    }
    return true;
  });

  const visibleRows = filteredRows.slice(0, 120);

  const handleQuickPatch = async (row, payload) => {
    setBusyId(row.id);
    setError(null);
    try {
      const res = await apiClient.patch(`/admin/verify/${activeTab}/${row.id}`, payload);
      setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, ...res.data } : r)));
    } catch (err) {
      setError(err.response?.data?.message || 'Update failed.');
    } finally {
      setBusyId(null);
    }
  };

  const inspectedItem =
    inspectorIndex !== null && visibleRows[inspectorIndex]
      ? {
          id: visibleRows[inspectorIndex].id,
          resource: activeTab,
          label: getRowTitle(activeTab, visibleRows[inspectorIndex]),
          verificationStatus: visibleRows[inspectorIndex].verificationStatus,
        }
      : null;

  return (
    <div className="min-h-screen bg-gray-900 p-4 md:p-8 text-gray-200">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-700 pb-4">
          <div>
            <h1 className={`text-2xl md:text-3xl font-semibold ${BRONZE_COLOR} flex items-center`}>
              <Edit3 size={28} className="mr-3" /> Record Editor (All Data)
            </h1>
            <p className="text-sm text-gray-400 mt-1">
              Search and edit any record in the archive — verified, published, or pending — or push records back to Unverified / Unpublished.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to={`/admin/manage/${activeTab}`}
              className="inline-flex items-center gap-1 px-3 py-2 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-md text-xs text-amber-300"
            >
              Full Table CRUD <ExternalLink size={12} />
            </Link>
            <button
              type="button"
              onClick={loadRows}
              className="inline-flex items-center px-3 py-2 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-md text-xs"
            >
              <RefreshCw size={14} className={`mr-1.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </div>

        {/* Entity Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => switchTab(t.key)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-amber-600 text-white'
                      : 'bg-gray-800 text-gray-300 hover:bg-gray-700 border border-gray-700'
                  }`}
                >
                  <Icon size={14} /> {t.label}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-gray-400">
            <span>Reference tables:</span>
            {REFERENCE_LINKS.map((ref) => (
              <Link
                key={ref.key}
                to={`/admin/manage/${ref.key}`}
                className="text-amber-400/90 hover:text-amber-300 hover:underline"
              >
                {ref.label}
              </Link>
            ))}
          </div>
        </div>

        {/* Search & Status Filters */}
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-lg">
            <Search size={15} className="text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setInspectorIndex(null);
              }}
              placeholder={`Search ${TABS.find((t) => t.key === activeTab)?.label.toLowerCase()} by name, title, or state...`}
              className="w-full pl-9 pr-8 py-2 bg-gray-900 border border-gray-700 rounded-md text-sm text-white focus:outline-none focus:ring-1 focus:ring-amber-500"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="inline-flex flex-wrap rounded-md bg-gray-900 border border-gray-700 p-0.5 text-xs">
            {[
              { id: 'ALL', label: `All (${rows.length})` },
              { id: 'VERIFIED', label: 'Verified' },
              { id: 'UNVERIFIED', label: 'Unverified' },
              { id: 'DISPUTED', label: 'Disputed' },
              ...(activeTab === 'individuals'
                ? [
                    { id: 'NEEDS_STORY', label: 'Published · Needs Story' },
                    { id: 'UNPUBLISHED', label: 'Unpublished / NRE-only' },
                  ]
                : []),
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setStatusFilter(opt.id);
                  setInspectorIndex(null);
                }}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  statusFilter === opt.id ? 'bg-amber-600 text-white' : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="p-3 bg-red-950/70 border border-red-700 rounded text-sm text-red-300">{error}</div>
        )}

        {/* Results Table */}
        <section className="bg-gray-800 border border-gray-700 rounded-lg overflow-hidden">
          {loading ? (
            <div className="py-12 text-center text-sm text-gray-400">Loading records...</div>
          ) : visibleRows.length === 0 ? (
            <div className="py-12 text-center text-sm text-gray-400">
              No matching records found. Try a different search term or status filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-gray-900/70 text-gray-400 border-b border-gray-700">
                  <tr>
                    <th className="py-2.5 px-4">ID &amp; Record</th>
                    <th className="py-2.5 px-3">Details</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-700/60">
                  {visibleRows.map((row, idx) => {
                    const isBusy = busyId === row.id;
                    const badgeClass =
                      STATUS_BADGE[row.verificationStatus] || 'bg-gray-700 text-gray-300 border-gray-600';
                    return (
                      <tr key={row.id} className="hover:bg-gray-700/30">
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() => {
                              setInspectorMode('preview');
                              setInspectorIndex(idx);
                            }}
                            className="text-left font-semibold text-gray-100 hover:text-amber-300 hover:underline"
                          >
                            <span className="text-gray-500 font-mono mr-1.5">#{row.id}</span>
                            {getRowTitle(activeTab, row)}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-gray-400">{getRowSubtitle(activeTab, row) || '—'}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap space-x-1.5">
                          <span className={`px-2 py-0.5 rounded border text-[10.5px] font-semibold ${badgeClass}`}>
                            {row.verificationStatus || 'UNVERIFIED'}
                          </span>
                          {activeTab === 'individuals' && (
                            <span
                              className={`px-2 py-0.5 rounded border text-[10.5px] font-medium ${
                                row.isPublished
                                  ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/60'
                                  : 'bg-gray-900 text-gray-400 border-gray-700'
                              }`}
                            >
                              {row.isPublished ? 'Published' : 'Unpublished'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setInspectorMode('preview');
                              setInspectorIndex(idx);
                            }}
                            className="inline-flex items-center px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded text-amber-300"
                          >
                            <Eye size={12} className="mr-1" /> Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setInspectorMode('edit');
                              setInspectorIndex(idx);
                            }}
                            className="inline-flex items-center px-2 py-1 bg-sky-700 hover:bg-sky-600 rounded text-white font-medium"
                          >
                            <Edit3 size={12} className="mr-1" /> Edit
                          </button>
                          {row.verificationStatus === 'VERIFIED' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleQuickPatch(row, { verificationStatus: 'UNVERIFIED' })}
                              title="Send back to Unverified queue"
                              className="inline-flex items-center px-2 py-1 bg-gray-800 hover:bg-gray-700 border border-gray-600 disabled:opacity-40 rounded text-amber-200"
                            >
                              <RotateCcw size={11} className="mr-1" /> Unverify
                            </button>
                          )}
                          {activeTab === 'individuals' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleQuickPatch(row, { isPublished: !row.isPublished })}
                              title={row.isPublished ? 'Unpublish from live site' : 'Publish to live site'}
                              className="inline-flex items-center px-2 py-1 bg-gray-800 hover:bg-gray-700 border border-gray-600 disabled:opacity-40 rounded text-gray-200"
                            >
                              {row.isPublished ? (
                                <>
                                  <EyeOff size={11} className="mr-1" /> Unpublish
                                </>
                              ) : (
                                <>
                                  <Globe size={11} className="mr-1" /> Publish
                                </>
                              )}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {filteredRows.length > 120 && (
                <div className="px-4 py-2.5 text-xs text-gray-400 bg-gray-900/50 border-t border-gray-700">
                  Showing first 120 of {filteredRows.length.toLocaleString()} matching records. Narrow your search to see specific items.
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {inspectedItem && (
        <AdminRecordInspectorModal
          item={inspectedItem}
          initialMode={inspectorMode}
          onClose={() => setInspectorIndex(null)}
          onUpdated={async () => {
            await loadRows();
          }}
          hasPrev={inspectorIndex > 0}
          hasNext={inspectorIndex < visibleRows.length - 1}
          onPrev={() => setInspectorIndex((i) => (i !== null && i > 0 ? i - 1 : i))}
          onNext={() =>
            setInspectorIndex((i) => (i !== null && i < visibleRows.length - 1 ? i + 1 : i))
          }
        />
      )}
    </div>
  );
}

export default AdminBrowseEditPage;
