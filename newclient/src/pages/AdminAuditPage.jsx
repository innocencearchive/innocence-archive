// src/pages/AdminAuditPage.jsx
// Data Health & Audit Dashboard + Live Duplicate Individual Resolver / Merger

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  GitMerge,
  RefreshCw,
  CheckCircle2,
  Link2,
  Eye,
  ShieldCheck,
  RotateCcw,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import apiClient from '../apiClient';
import { BRONZE_COLOR } from '../components/themeconstants';
import AdminRecordInspectorModal from '../components/AdminRecordInspectorModal';

function AdminAuditPage() {
  const [audit, setAudit] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('duplicatePairs');
  const [mergingKey, setMergingKey] = useState(null);
  const [dismissingKey, setDismissingKey] = useState(null);
  const [restoringId, setRestoringId] = useState(null);
  const [showDismissedPairs, setShowDismissedPairs] = useState(false);
  const [manualKeepId, setManualKeepId] = useState('');
  const [manualMergeId, setManualMergeId] = useState('');
  const [syncingVisibility, setSyncingVisibility] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  // Right-hand slide-over flyout inspector state: { queue: Array<{ resource, id, title, entityLabel }>, index: number, mode: 'preview' | 'edit' }
  const [inspectorState, setInspectorState] = useState(null);

  const openInspector = (queue, index = 0, mode = 'preview') => {
    if (!Array.isArray(queue) || !queue[index]) return;
    setInspectorState({ queue, index, mode });
  };

  const handleSyncNreVisibility = async () => {
    setSyncingVisibility(true);
    setMessage(null);
    setError(null);
    try {
      const res = await apiClient.post('/admin/tools/sync-nre-visibility');
      setMessage(res.data.message);
      await loadAudit({ silent: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to sync NRE visibility.');
    } finally {
      setSyncingVisibility(false);
    }
  };

  const loadAudit = async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get('/admin/tools/audit');
      setAudit(res.data);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to run data audit.');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadAudit();
  }, []);

  const handleMerge = async (keepId, mergeId, keepName, mergeName) => {
    if (
      !window.confirm(
        `Merge #${mergeId} (${mergeName}) INTO #${keepId} (${keepName})?\n\nAll source links, contributing factors, organizations, groups, and media appearances will be preserved on #${keepId}, and #${mergeId} will be deleted.`
      )
    ) {
      return;
    }

    const key = `${keepId}-${mergeId}`;
    setMergingKey(key);
    setMessage(null);
    setError(null);
    try {
      const res = await apiClient.post('/admin/tools/merge-individuals', { keepId, mergeId });
      setMessage(res.data.message);
      if (inspectorState?.queue?.some((it) => it.resource === 'individuals' && it.id === mergeId)) {
        setInspectorState(null);
      }
      await loadAudit({ silent: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Merge failed.');
    } finally {
      setMergingKey(null);
    }
  };

  const handleDismissPair = async (a, b, nameA, nameB) => {
    const key = `${a.id}-${b.id}`;
    const label = `#${a.id} ${nameA} vs #${b.id} ${nameB}`;
    setDismissingKey(key);
    setMessage(null);
    setError(null);
    try {
      const res = await apiClient.post('/admin/tools/dismiss-duplicate-pair', {
        idA: a.id,
        idB: b.id,
        label,
      });
      setMessage(res.data?.message || `Verified ${label} are not duplicates.`);
      await loadAudit({ silent: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to mark pair as not duplicates.');
    } finally {
      setDismissingKey(null);
    }
  };

  const handleRestoreDismissedPair = async (dismissedRow) => {
    setRestoringId(dismissedRow.id);
    setMessage(null);
    setError(null);
    try {
      await apiClient.delete(`/admin/tools/dismiss-duplicate-pair/${dismissedRow.id}`);
      setMessage(`Restored "${dismissedRow.title || dismissedRow.externalId}" back into duplicate checks.`);
      await loadAudit({ silent: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to restore dismissed pair.');
    } finally {
      setRestoringId(null);
    }
  };

  const t = audit?.totals || {};
  const s = audit?.samples || {};
  const dismissedPairs = s.dismissedDuplicatePairs || [];

  const cards = [
    { key: 'duplicatePairs', label: 'Potential Duplicates', count: t.potentialDuplicates ?? 0, warn: (t.potentialDuplicates ?? 0) > 0 },
    { key: 'missingSources', label: 'Missing Primary Source', count: t.missingSources ?? 0, warn: (t.missingSources ?? 0) > 0 },
    { key: 'missingCrime', label: 'Missing Crime Category', count: t.missingCrime ?? 0, warn: (t.missingCrime ?? 0) > 0 },
    { key: 'missingState', label: 'Missing State', count: t.missingState ?? 0, warn: (t.missingState ?? 0) > 0 },
    { key: 'missingFactors', label: 'Missing Factors', count: t.missingFactors ?? 0, warn: (t.missingFactors ?? 0) > 0 },
    { key: 'unlinkedMediaItems', label: 'Unlinked Media Items', count: t.unlinkedMediaItems ?? 0, warn: (t.unlinkedMediaItems ?? 0) > 0 },
  ];

  const activeInspectorItem =
    inspectorState && inspectorState.queue[inspectorState.index]
      ? inspectorState.queue[inspectorState.index]
      : null;

  return (
    <div className="min-h-screen bg-gray-900 p-4 md:p-8 text-gray-200">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-700 pb-4">
          <div>
            <h1 className={`text-2xl md:text-3xl font-semibold ${BRONZE_COLOR} flex items-center`}>
              <Activity size={28} className="mr-3" /> Data Health &amp; Audit Dashboard
            </h1>
            <p className="text-sm text-gray-400 mt-1">
              Spot missing citations, incomplete fields, unlinked media, and inspect or resolve duplicate individuals.
            </p>
          </div>
          <button
            type="button"
            onClick={() => loadAudit()}
            className="inline-flex items-center px-3 py-2 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-md text-xs"
          >
            <RefreshCw size={14} className={`mr-1.5 ${loading ? 'animate-spin' : ''}`} /> Re-run Audit
          </button>
        </div>

        {message && (
          <div className="p-3 bg-green-950/70 border border-green-700 rounded text-sm text-green-300">
            {message}
          </div>
        )}
        {error && (
          <div className="p-3 bg-red-950/70 border border-red-700 rounded text-sm text-red-300">
            {error}
          </div>
        )}

        {/* NRE License Compliance & Untold Stories Sync Card */}
        <section className="bg-gray-800 border border-amber-700/50 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-amber-400">
              NRE License Compliance &amp; Public Visibility
            </h2>
            <p className="text-xs text-gray-300 max-w-2xl">
              Keeps NRE-exclusive individuals in the database while automatically unpublishing their
              full profiles until a book, film, podcast, news article, or independent source is linked.
              Individuals with no media/news appear on{' '}
              <Link to="/untold-stories" className="text-amber-400 hover:underline">
                Stories Yet to Be Told
              </Link>.
            </p>
            {!loading && audit && (
              <div className="flex flex-wrap gap-5 pt-1 text-xs text-gray-300">
                <span>
                  NRE-Only Flagged: <strong className="text-amber-300">{t.nreOnly ?? 0}</strong>
                </span>
                <span>
                  Unpublished Profiles: <strong className="text-amber-300">{t.unpublished ?? 0}</strong>
                </span>
                <span>
                  Stories Yet to Be Told: <strong className="text-green-300">{t.untoldStories ?? 0}</strong>
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleSyncNreVisibility}
            disabled={syncingVisibility}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-md text-xs font-semibold shrink-0"
          >
            {syncingVisibility ? 'Recalculating...' : 'Recalculate & Enforce NRE-Only Policy'}
          </button>
        </section>

        {/* Scorecard Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {cards.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setActiveTab(c.key)}
              className={`p-4 rounded-lg border text-left transition-colors ${
                activeTab === c.key
                  ? 'bg-gray-800 border-amber-500'
                  : 'bg-gray-800/70 border-gray-700 hover:bg-gray-800'
              }`}
            >
              <div className={`text-2xl font-bold ${c.warn ? 'text-amber-400' : 'text-green-400'}`}>
                {loading ? '…' : c.count}
              </div>
              <div className="text-xs text-gray-300 mt-1">{c.label}</div>
            </button>
          ))}
        </div>

        {/* Active Drill-Down Panel */}
        {!loading && audit && (
          <section className="bg-gray-800 border border-gray-700 rounded-lg p-5 space-y-4">
            {activeTab === 'duplicatePairs' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold text-amber-400 flex items-center">
                    <GitMerge size={18} className="mr-2" /> Potential Duplicate Individuals
                  </h2>
                  <span className="text-xs text-gray-400">
                    Click any person&apos;s name to inspect full details in the right-hand flyout (use ◀ / ▶ to compare the pair).
                  </span>
                </div>

                {/* Manual Merge by ID (for spelling mismatches like Jamie Misskellie vs Jessie Misskelley) */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const k = parseInt(manualKeepId, 10);
                    const m = parseInt(manualMergeId, 10);
                    if (!k || !m || k === m) {
                      setError('Enter two different numeric Individual IDs (Keep ID and Merge & Delete ID).');
                      return;
                    }
                    handleMerge(k, m, `ID #${k}`, `ID #${m}`).then(() => {
                      setManualKeepId('');
                      setManualMergeId('');
                    });
                  }}
                  className="p-3.5 bg-gray-900/80 border border-gray-700 rounded-lg flex flex-wrap items-end gap-3 text-xs"
                >
                  <div>
                    <label className="block text-gray-400 mb-1">Keep Individual ID (survivor)</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="1"
                        value={manualKeepId}
                        onChange={(e) => setManualKeepId(e.target.value)}
                        placeholder="e.g. 1234"
                        className="w-32 px-2.5 py-1.5 bg-gray-800 border border-gray-600 rounded text-white"
                      />
                      {parseInt(manualKeepId, 10) > 0 && (
                        <button
                          type="button"
                          title="Inspect Keep ID in flyout"
                          onClick={() => {
                            const k = parseInt(manualKeepId, 10);
                            const m = parseInt(manualMergeId, 10);
                            const queue = [
                              { resource: 'individuals', id: k, title: `Individual #${k}`, entityLabel: 'Individual' },
                              ...(m > 0 && m !== k
                                ? [{ resource: 'individuals', id: m, title: `Individual #${m}`, entityLabel: 'Individual' }]
                                : []),
                            ];
                            openInspector(queue, 0, 'preview');
                          }}
                          className="p-1.5 bg-gray-800 hover:bg-gray-700 border border-gray-600 rounded text-amber-300"
                        >
                          <Eye size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block text-gray-400 mb-1">Merge &amp; Delete ID (duplicate)</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="1"
                        value={manualMergeId}
                        onChange={(e) => setManualMergeId(e.target.value)}
                        placeholder="e.g. 5678"
                        className="w-32 px-2.5 py-1.5 bg-gray-800 border border-gray-600 rounded text-white"
                      />
                      {parseInt(manualMergeId, 10) > 0 && (
                        <button
                          type="button"
                          title="Inspect Merge ID in flyout"
                          onClick={() => {
                            const k = parseInt(manualKeepId, 10);
                            const m = parseInt(manualMergeId, 10);
                            const hasK = k > 0 && k !== m;
                            const queue = [
                              ...(hasK
                                ? [{ resource: 'individuals', id: k, title: `Individual #${k}`, entityLabel: 'Individual' }]
                                : []),
                              { resource: 'individuals', id: m, title: `Individual #${m}`, entityLabel: 'Individual' },
                            ];
                            openInspector(queue, hasK ? 1 : 0, 'preview');
                          }}
                          className="p-1.5 bg-gray-800 hover:bg-gray-700 border border-gray-600 rounded text-amber-300"
                        >
                          <Eye size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={mergingKey !== null || !manualKeepId || !manualMergeId}
                    className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white rounded font-semibold"
                  >
                    Merge by ID
                  </button>
                  <p className="text-[11px] text-gray-400 flex-1 min-w-[200px]">
                    Transfers all source links, factors, organizations, groups, media appearances, and news links onto the Keep ID, fills blank fields, and deletes the duplicate.
                  </p>
                </form>

                {(s.duplicatePairs || []).length === 0 ? (
                  <p className="text-sm text-green-400 flex items-center">
                    <CheckCircle2 size={16} className="mr-2" /> No potential duplicate individuals detected!
                  </p>
                ) : (
                  <div className="space-y-3">
                    {s.duplicatePairs.map(({ a, b }) => {
                      const nameA = [a.firstName, a.middleName, a.lastName, a.suffix].filter(Boolean).join(' ');
                      const nameB = [b.firstName, b.middleName, b.lastName, b.suffix].filter(Boolean).join(' ');
                      const rowKey = `${a.id}-${b.id}`;
                      const pairInspectorQueue = [
                        {
                          resource: 'individuals',
                          id: a.id,
                          title: `#${a.id} ${nameA}`,
                          entityLabel: 'Individual',
                        },
                        {
                          resource: 'individuals',
                          id: b.id,
                          title: `#${b.id} ${nameB}`,
                          entityLabel: 'Individual',
                        },
                      ];
                      const isRowBusy = mergingKey !== null || dismissingKey === rowKey;

                      return (
                        <div
                          key={rowKey}
                          className="p-4 bg-gray-900 border border-gray-700 rounded-lg grid grid-cols-1 lg:grid-cols-12 gap-4 items-center text-xs"
                        >
                          <div className="lg:col-span-4">
                            <button
                              type="button"
                              onClick={() => openInspector(pairInspectorQueue, 0, 'preview')}
                              className="font-semibold text-amber-300 hover:text-amber-200 hover:underline inline-flex items-center gap-1.5 text-left"
                              title="Inspect full record in right-hand flyout"
                            >
                              <Eye size={13} className="shrink-0 text-amber-400/80" />
                              <span>#{a.id} {nameA}</span>
                            </button>
                            <div className="text-gray-400 mt-0.5">
                              {a.caseLocationState || 'No state'} · {a.convictionYear || '?'} → {a.exonerationOrReleaseYear || '?'}
                            </div>
                            <div className="text-gray-500">
                              {a.verificationStatus} · {a._count?.sourceLinks || 0} source(s) · {a._count?.mediaItemAppearances || 0} media
                            </div>
                          </div>

                          <div className="lg:col-span-4">
                            <button
                              type="button"
                              onClick={() => openInspector(pairInspectorQueue, 1, 'preview')}
                              className="font-semibold text-amber-300 hover:text-amber-200 hover:underline inline-flex items-center gap-1.5 text-left"
                              title="Inspect full record in right-hand flyout"
                            >
                              <Eye size={13} className="shrink-0 text-amber-400/80" />
                              <span>#{b.id} {nameB}</span>
                            </button>
                            <div className="text-gray-400 mt-0.5">
                              {b.caseLocationState || 'No state'} · {b.convictionYear || '?'} → {b.exonerationOrReleaseYear || '?'}
                            </div>
                            <div className="text-gray-500">
                              {b.verificationStatus} · {b._count?.sourceLinks || 0} source(s) · {b._count?.mediaItemAppearances || 0} media
                            </div>
                          </div>

                          <div className="lg:col-span-4 flex flex-wrap gap-2 lg:justify-end">
                            <button
                              type="button"
                              disabled={isRowBusy}
                              onClick={() => handleMerge(a.id, b.id, nameA, nameB)}
                              className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white rounded font-medium"
                            >
                              Keep #{a.id} (Merge #{b.id})
                            </button>
                            <button
                              type="button"
                              disabled={isRowBusy}
                              onClick={() => handleMerge(b.id, a.id, nameB, nameA)}
                              className="px-2.5 py-1.5 bg-gray-700 hover:bg-gray-600 disabled:opacity-40 text-gray-200 rounded font-medium"
                            >
                              Keep #{b.id} (Merge #{a.id})
                            </button>
                            <button
                              type="button"
                              disabled={isRowBusy}
                              onClick={() => handleDismissPair(a, b, nameA, nameB)}
                              title="Confirm these are two distinct people so this pair is no longer flagged"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-900/70 hover:bg-emerald-800 border border-emerald-600/60 disabled:opacity-40 text-emerald-200 rounded font-medium"
                            >
                              <ShieldCheck size={13} />
                              {dismissingKey === rowKey ? 'Saving…' : 'Not Duplicates'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Collapsible Drawer of Verified Non-Duplicate Pairs (with Undo) */}
                {dismissedPairs.length > 0 && (
                  <div className="pt-3 border-t border-gray-700/80">
                    <button
                      type="button"
                      onClick={() => setShowDismissedPairs((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-200 font-medium"
                    >
                      {showDismissedPairs ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      Verified Non-Duplicate Pairs ({t.dismissedDuplicates ?? dismissedPairs.length})
                    </button>
                    {showDismissedPairs && (
                      <div className="mt-2.5 space-y-1.5 max-h-60 overflow-y-auto pr-1">
                        {dismissedPairs.map((dp) => {
                          const [rawA, rawB] = String(dp.externalId || '').split(':');
                          const idA = parseInt(rawA, 10);
                          const idB = parseInt(rawB, 10);
                          const canInspect = idA > 0 && idB > 0;
                          return (
                            <div
                              key={dp.id}
                              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded bg-gray-900/70 border border-gray-700/70 text-xs"
                            >
                              <div className="flex items-center gap-2">
                                <span className="text-gray-300">{dp.title || `Pair ${dp.externalId}`}</span>
                                {canInspect && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openInspector(
                                        [
                                          { resource: 'individuals', id: idA, title: `Individual #${idA}`, entityLabel: 'Individual' },
                                          { resource: 'individuals', id: idB, title: `Individual #${idB}`, entityLabel: 'Individual' },
                                        ],
                                        0,
                                        'preview'
                                      )
                                    }
                                    className="text-amber-400 hover:underline inline-flex items-center gap-1"
                                  >
                                    <Eye size={12} /> Inspect
                                  </button>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={restoringId === dp.id}
                                onClick={() => handleRestoreDismissedPair(dp)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-gray-800 hover:bg-gray-700 border border-gray-600 text-gray-300 disabled:opacity-40"
                              >
                                <RotateCcw size={11} />
                                {restoringId === dp.id ? 'Restoring…' : 'Undo'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : activeTab === 'unlinkedMediaItems' ? (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-amber-400 flex items-center">
                    <AlertTriangle size={18} className="mr-2" /> Unlinked Media Items (No Featured Individual)
                  </h2>
                  <Link to="/admin/manage/mediaitems" className="text-xs text-amber-400 hover:underline">
                    Open Media Items Manager →
                  </Link>
                </div>
                {(s.unlinkedMediaItems || []).length === 0 ? (
                  <p className="text-sm text-green-400">All media items are linked to at least one individual.</p>
                ) : (
                  <ul className="divide-y divide-gray-700 text-xs">
                    {s.unlinkedMediaItems.map((m, idx) => {
                      const mediaQueue = (s.unlinkedMediaItems || []).map((x) => ({
                        resource: 'mediaitems',
                        id: x.id,
                        title: x.itemTitle || `Media Item #${x.id}`,
                        entityLabel: 'Media Item',
                      }));
                      return (
                        <li key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                          <div>
                            <button
                              type="button"
                              onClick={() => openInspector(mediaQueue, idx, 'preview')}
                              className="font-medium text-amber-300 hover:text-amber-200 hover:underline inline-flex items-center gap-1.5 text-left"
                            >
                              <Eye size={13} className="shrink-0 text-amber-400/80" />
                              <span>#{m.id} {m.itemTitle || '(Untitled)'}</span>
                            </button>
                            <span className="text-gray-400 ml-2">
                              {m.work?.title} · {m.itemMediaType}
                            </span>
                          </div>
                          <span className="text-gray-500">{m.verificationStatus}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-amber-400 flex items-center">
                    <Link2 size={18} className="mr-2" /> {cards.find((c) => c.key === activeTab)?.label} (up to 50)
                  </h2>
                  <Link to="/admin/manage/individuals" className="text-xs text-amber-400 hover:underline">
                    Open Individuals Manager →
                  </Link>
                </div>
                {(s[activeTab] || []).length === 0 ? (
                  <p className="text-sm text-green-400 flex items-center">
                    <CheckCircle2 size={16} className="mr-2" /> No issues found in this category!
                  </p>
                ) : (
                  <ul className="divide-y divide-gray-700 text-xs">
                    {(s[activeTab] || []).map((ind, idx) => {
                      const indQueue = (s[activeTab] || []).map((x) => ({
                        resource: 'individuals',
                        id: x.id,
                        title: `#${x.id} ${x.firstName} ${x.lastName}`,
                        entityLabel: 'Individual',
                      }));
                      return (
                        <li key={ind.id} className="py-2.5 flex items-center justify-between gap-2">
                          <div>
                            <button
                              type="button"
                              onClick={() => openInspector(indQueue, idx, 'preview')}
                              className="font-medium text-amber-300 hover:text-amber-200 hover:underline inline-flex items-center gap-1.5 text-left"
                            >
                              <Eye size={13} className="shrink-0 text-amber-400/80" />
                              <span>#{ind.id} {ind.firstName} {ind.lastName}</span>
                            </button>
                            <span className="text-gray-400 ml-2">
                              {ind.caseLocationState || 'No state'}
                            </span>
                          </div>
                          <span className="text-gray-500">{ind.verificationStatus}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}
          </section>
        )}
      </div>

      {/* Right-Hand Slide-Over Record Inspector & Editor Flyout */}
      {activeInspectorItem && (
        <AdminRecordInspectorModal
          item={activeInspectorItem}
          initialMode={inspectorState.mode}
          onClose={() => setInspectorState(null)}
          onUpdated={async () => {
            await loadAudit({ silent: true });
          }}
          hasPrev={inspectorState.index > 0}
          hasNext={inspectorState.index < inspectorState.queue.length - 1}
          onPrev={() =>
            setInspectorState((prev) =>
              prev && prev.index > 0 ? { ...prev, index: prev.index - 1 } : prev
            )
          }
          onNext={() =>
            setInspectorState((prev) =>
              prev && prev.index < prev.queue.length - 1 ? { ...prev, index: prev.index + 1 } : prev
            )
          }
        />
      )}
    </div>
  );
}

export default AdminAuditPage;
