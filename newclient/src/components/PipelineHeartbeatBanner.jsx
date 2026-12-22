// src/components/PipelineHeartbeatBanner.jsx
// Reusable Automated Pipeline Heartbeat & Recent Run History banner for /admin/podcasts and /admin/news,
// plus summarizePipelineHealth() helper for /admin overview cards.

import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ChevronDown,
  ChevronUp,
  XCircle,
} from 'lucide-react';

const EXIT_REASON_LABELS = {
  up_to_date: 'All feeds up to date',
  reached_limit: 'Reached daily episode limit',
  quota_exhausted: 'Stopped cleanly: Gemini quota limit',
  rate_limited_429: 'Paused after per-minute 429 rate limit',
  service_unavailable_503: 'Stopped after 2x Gemini 503 errors',
  waiting_retry_cooldown: 'Cooling down 30m before next retry wave',
  api_key_rejected: 'Aborted: Gemini API key rejected (403)',
  missing_api_key: 'Missing GEMINI_API_KEY',
  network_offline: 'Stopped: network offline',
  unexpected_error: 'Unhandled script error',
  completed: 'All active feeds checked',
  some_feeds_failed: 'Completed with feed error(s)',
  fatal_error: 'Fatal sync error',
};

const TRIGGER_LABELS = {
  scheduled_task: 'Scheduled Task (PC)',
  github_actions: 'GitHub Actions Cron',
  admin_ui: 'Manual Admin Sync',
  manual: 'Manual Run',
};

export function formatRelativeAge(iso) {
  if (!iso) return null;
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return null;
  const diffMs = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs < 24) return remMins > 0 ? `${hrs}h ${remMins}m ago` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  const remHrs = hrs % 24;
  return remHrs > 0 ? `${days}d ${remHrs}h ago` : `${days}d ago`;
}

export function formatDuration(sec) {
  if (sec === null || sec === undefined || Number.isNaN(Number(sec))) return null;
  const total = Math.max(0, Math.round(Number(sec)));
  if (total < 60) return `${total}s`;
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  if (mins < 60) return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

export function formatLocalDateTime(iso) {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatExitReason(reason) {
  if (!reason) return null;
  return EXIT_REASON_LABELS[reason] || reason.replace(/_/g, ' ');
}

export function summarizePipelineHealth(latest, fallbackIso, staleHours = 28) {
  const refIso = latest?.finishedAt || fallbackIso || null;
  const refTs = refIso ? new Date(refIso).getTime() : NaN;
  const ageHours = !Number.isNaN(refTs) ? (Date.now() - refTs) / 3600000 : null;
  const isStale = ageHours !== null && ageHours > staleHours;

  if (!latest) {
    return {
      tone: isStale ? 'amber' : 'neutral',
      badge: isStale ? 'STALE / NO HEARTBEAT YET' : 'AWAITING HEARTBEAT',
      refIso,
      ageText: formatRelativeAge(refIso),
      isStale,
      ageHours,
    };
  }

  const status = String(latest.status || '').toUpperCase();
  if (status === 'FAILED') {
    return {
      tone: 'red',
      badge: isStale ? 'FAILED & STALE' : 'LAST RUN FAILED',
      refIso,
      ageText: formatRelativeAge(refIso),
      isStale,
      ageHours,
    };
  }
  if (isStale) {
    return {
      tone: 'amber',
      badge: 'MISSED SCHEDULE',
      refIso,
      ageText: formatRelativeAge(refIso),
      isStale,
      ageHours,
    };
  }
  if (status === 'RETRYING') {
    return {
      tone: 'amber',
      badge: 'RETRYING AFTER 30M COOLDOWN',
      refIso,
      ageText: formatRelativeAge(refIso),
      isStale: false,
      ageHours,
    };
  }
  if (status === 'PARTIAL') {
    return {
      tone: 'amber',
      badge: 'PARTIAL RUN',
      refIso,
      ageText: formatRelativeAge(refIso),
      isStale: false,
      ageHours,
    };
  }
  if (status === 'NO_NEW_ITEMS') {
    return {
      tone: 'emerald',
      badge: 'RAN · UP TO DATE',
      refIso,
      ageText: formatRelativeAge(refIso),
      isStale: false,
      ageHours,
    };
  }
  return {
    tone: 'emerald',
    badge: 'HEALTHY',
    refIso,
    ageText: formatRelativeAge(refIso),
    isStale: false,
    ageHours,
  };
}

function getToneClasses(tone) {
  if (tone === 'red') {
    return {
      card: 'bg-red-950/35 border-red-700/70',
      pill: 'bg-red-950/90 text-red-200 border-red-500/50',
      icon: 'text-red-400',
    };
  }
  if (tone === 'amber') {
    return {
      card: 'bg-amber-950/30 border-amber-600/60',
      pill: 'bg-amber-950/90 text-amber-200 border-amber-500/50',
      icon: 'text-amber-400',
    };
  }
  if (tone === 'emerald') {
    return {
      card: 'bg-gray-800/90 border-emerald-700/50',
      pill: 'bg-emerald-950/90 text-emerald-200 border-emerald-500/40',
      icon: 'text-emerald-400',
    };
  }
  return {
    card: 'bg-gray-800/90 border-gray-700',
    pill: 'bg-gray-900 text-gray-300 border-gray-600',
    icon: 'text-gray-400',
  };
}

function getRowStatusPill(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'FAILED') return 'bg-red-950/80 text-red-200 border-red-600/50';
  if (s === 'PARTIAL' || s === 'RETRYING') return 'bg-amber-950/80 text-amber-200 border-amber-600/50';
  if (s === 'NO_NEW_ITEMS') return 'bg-sky-950/80 text-sky-200 border-sky-600/50';
  return 'bg-emerald-950/80 text-emerald-200 border-emerald-600/50';
}

export default function PipelineHeartbeatBanner({
  title,
  scheduleHint,
  heartbeatData,
  fallbackLastActivityAt,
  fallbackLabel = 'Last recorded activity',
  staleHours = 28,
  unitLabel = 'item(s)',
  renderRunSummary,
}) {
  const [showHistory, setShowHistory] = useState(false);

  const latest = heartbeatData?.latest || null;
  const history = Array.isArray(heartbeatData?.history) ? heartbeatData.history : [];
  const summary = summarizePipelineHealth(latest, fallbackLastActivityAt, staleHours);
  const styles = getToneClasses(summary.tone);

  const StatusIcon =
    summary.tone === 'red'
      ? XCircle
      : summary.tone === 'amber'
        ? AlertTriangle
        : summary.tone === 'emerald'
          ? CheckCircle2
          : Activity;

  return (
    <div className={`border rounded-xl p-4 space-y-3 ${styles.card}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusIcon className={`w-4 h-4 shrink-0 ${styles.icon}`} />
            <h3 className="text-sm font-semibold text-gray-100">{title}</h3>
            <span className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border ${styles.pill}`}>
              {summary.badge}
            </span>
            {scheduleHint && (
              <span className="text-xs text-gray-400 hidden sm:inline">· {scheduleHint}</span>
            )}
          </div>

          {latest ? (
            <div className="text-xs text-gray-300 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-gray-400" />
                Last run: <strong className="text-gray-100">{formatLocalDateTime(latest.finishedAt)}</strong>
                {summary.ageText && <span className="text-gray-400">({summary.ageText})</span>}
              </span>
              <span>
                Processed: <strong className="text-gray-100">{latest.processedCount ?? 0}</strong> {unitLabel}
              </span>
              {latest.flaggedCount > 0 && (
                <span className="text-amber-300">
                  Flagged: <strong>{latest.flaggedCount}</strong>
                </span>
              )}
              {latest.durationSeconds !== null && latest.durationSeconds !== undefined && (
                <span>Duration: {formatDuration(latest.durationSeconds)}</span>
              )}
              {latest.exitReason && (
                <span className="text-gray-300">
                  Outcome: <span className="text-amber-200/90">{formatExitReason(latest.exitReason)}</span>
                </span>
              )}
              {latest.triggerSource && (
                <span className="text-gray-400">
                  via {TRIGGER_LABELS[latest.triggerSource] || latest.triggerSource}
                </span>
              )}
            </div>
          ) : (
            <p className="text-xs text-gray-300">
              No run heartbeats recorded yet.{' '}
              {fallbackLastActivityAt ? (
                <>
                  {fallbackLabel}:{' '}
                  <strong className="text-gray-100">{formatLocalDateTime(fallbackLastActivityAt)}</strong>
                  {summary.ageText && <span className="text-gray-400"> ({summary.ageText})</span>}.
                </>
              ) : (
                'Next scheduled or manual run will check in automatically.'
              )}
            </p>
          )}

          {latest && renderRunSummary && (
            <div className="text-xs text-gray-400 pt-0.5">{renderRunSummary(latest)}</div>
          )}
        </div>

        {history.length > 0 && (
          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-gray-900/70 hover:bg-gray-900 border border-gray-700 text-xs text-gray-200 shrink-0"
          >
            Recent Runs ({history.length})
            {showHistory ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>

      {summary.isStale && (
        <div className="p-2.5 rounded-lg bg-amber-950/60 border border-amber-700/60 text-xs text-amber-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <span>
            {latest
              ? `No heartbeat received in ${Math.floor(summary.ageHours)}h (expected within ${staleHours}h). The scheduled task or cron runner likely did not execute (check PC sleep/power or scheduler status).`
              : `Last recorded activity was ${Math.floor(summary.ageHours)}h ago (over ${staleHours}h threshold). Once the runner pulls the latest heartbeat update, every execution—even 0-item or failed runs—will report here.`}
          </span>
        </div>
      )}

      {latest?.lastError && (
        <div className="p-2.5 rounded-lg bg-red-950/60 border border-red-800/70 text-xs text-red-200 font-mono break-words">
          Last error: {latest.lastError}
        </div>
      )}

      {showHistory && history.length > 0 && (
        <div className="pt-2 border-t border-gray-700/70 overflow-x-auto">
          <table className="w-full text-left text-xs text-gray-300">
            <thead className="text-[11px] uppercase text-gray-400 border-b border-gray-700">
              <tr>
                <th className="py-1.5 pr-3">Finished</th>
                <th className="py-1.5 pr-3">Status</th>
                <th className="py-1.5 pr-3">Trigger</th>
                <th className="py-1.5 pr-3">Processed</th>
                <th className="py-1.5 pr-3">Duration</th>
                <th className="py-1.5 pr-3">Outcome / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {history.map((run) => (
                <tr key={run.id} className="hover:bg-gray-900/40">
                  <td className="py-1.5 pr-3 whitespace-nowrap">
                    {formatLocalDateTime(run.finishedAt)}
                    <span className="text-gray-500 ml-1.5">({formatRelativeAge(run.finishedAt)})</span>
                  </td>
                  <td className="py-1.5 pr-3 whitespace-nowrap">
                    <span className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border ${getRowStatusPill(run.status)}`}>
                      {run.status}
                    </span>
                  </td>
                  <td className="py-1.5 pr-3 whitespace-nowrap text-gray-400">
                    {TRIGGER_LABELS[run.triggerSource] || run.triggerSource || '—'}
                  </td>
                  <td className="py-1.5 pr-3 whitespace-nowrap">
                    {run.processedCount ?? 0}
                    {run.flaggedCount > 0 && (
                      <span className="text-amber-300 ml-1">({run.flaggedCount} flagged)</span>
                    )}
                  </td>
                  <td className="py-1.5 pr-3 whitespace-nowrap text-gray-400">
                    {formatDuration(run.durationSeconds) || '—'}
                  </td>
                  <td className="py-1.5 pr-3 max-w-md truncate" title={run.lastError || formatExitReason(run.exitReason) || ''}>
                    <span>{formatExitReason(run.exitReason) || '—'}</span>
                    {run.lastError && (
                      <span className="text-red-300 ml-2">· {run.lastError}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
