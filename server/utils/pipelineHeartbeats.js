// server/utils/pipelineHeartbeats.js
// Shared persistence & query helpers for automated pipeline run heartbeats
// (PODCAST_CAPTURE from scripts/podcast_pipeline/daily_capture.py and NEWS_SYNC from /api/news/admin/sources/sync-all).

let heartbeatTableReady = false;

async function ensureHeartbeatTable(prisma) {
  if (heartbeatTableReady) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "pipeline_heartbeats" (
      "id" SERIAL NOT NULL,
      "pipeline" TEXT NOT NULL,
      "status" TEXT NOT NULL,
      "triggerSource" TEXT,
      "startedAt" TIMESTAMP(3),
      "finishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "durationSeconds" INTEGER,
      "processedCount" INTEGER NOT NULL DEFAULT 0,
      "flaggedCount" INTEGER NOT NULL DEFAULT 0,
      "exitReason" TEXT,
      "lastError" TEXT,
      "detailsJson" JSONB,
      CONSTRAINT "pipeline_heartbeats_pkey" PRIMARY KEY ("id")
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "pipeline_heartbeats_pipeline_finishedAt_idx"
    ON "pipeline_heartbeats"("pipeline", "finishedAt" DESC)
  `);
  heartbeatTableReady = true;
}

async function recordPipelineHeartbeat(prisma, payload = {}) {
  const pipeline = String(payload.pipeline || '').trim().toUpperCase();
  if (!pipeline) throw new Error('pipeline is required for heartbeat');

  await ensureHeartbeatTable(prisma);

  const status = String(payload.status || 'SUCCESS').trim().toUpperCase();
  const triggerSource = payload.triggerSource ? String(payload.triggerSource).trim().slice(0, 80) : null;
  const startedAt = payload.startedAt ? new Date(payload.startedAt) : null;
  const validStartedAt = startedAt && !Number.isNaN(startedAt.getTime()) ? startedAt : null;
  const finishedAt = payload.finishedAt ? new Date(payload.finishedAt) : new Date();
  const validFinishedAt = !Number.isNaN(finishedAt.getTime()) ? finishedAt : new Date();
  const durationSeconds =
    payload.durationSeconds !== undefined && payload.durationSeconds !== null && !Number.isNaN(Number(payload.durationSeconds))
      ? Math.max(0, Math.round(Number(payload.durationSeconds)))
      : validStartedAt
        ? Math.max(0, Math.round((validFinishedAt.getTime() - validStartedAt.getTime()) / 1000))
        : null;
  const processedCount = Math.max(0, parseInt(payload.processedCount, 10) || 0);
  const flaggedCount = Math.max(0, parseInt(payload.flaggedCount, 10) || 0);
  const exitReason = payload.exitReason ? String(payload.exitReason).trim().slice(0, 120) : null;
  const lastError = payload.lastError ? String(payload.lastError).trim().slice(0, 600) : null;
  const detailsJson = payload.details && typeof payload.details === 'object' ? JSON.stringify(payload.details) : null;

  // Replace any interim RETRYING heartbeat from the same nightly session (matching startedAt)
  // so live cooldown status is visible while sleeping without cluttering final run history.
  if (validStartedAt) {
    try {
      await prisma.$executeRawUnsafe(
        `DELETE FROM "pipeline_heartbeats"
         WHERE "pipeline" = $1 AND "status" = 'RETRYING' AND "startedAt" = $2`,
        pipeline,
        validStartedAt
      );
    } catch (cleanErr) {
      console.warn('Heartbeat interim cleanup warning:', cleanErr.message);
    }
  }

  const inserted = await prisma.$queryRawUnsafe(
    `INSERT INTO "pipeline_heartbeats"
      ("pipeline", "status", "triggerSource", "startedAt", "finishedAt", "durationSeconds",
       "processedCount", "flaggedCount", "exitReason", "lastError", "detailsJson")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)
     RETURNING *`,
    pipeline,
    status,
    triggerSource,
    validStartedAt,
    validFinishedAt,
    durationSeconds,
    processedCount,
    flaggedCount,
    exitReason,
    lastError,
    detailsJson
  );

  // Prune history beyond the latest 60 runs for this pipeline to keep storage bounded
  try {
    await prisma.$executeRawUnsafe(
      `DELETE FROM "pipeline_heartbeats"
       WHERE "pipeline" = $1
         AND "id" NOT IN (
           SELECT "id" FROM "pipeline_heartbeats"
           WHERE "pipeline" = $1
           ORDER BY "finishedAt" DESC, "id" DESC
           LIMIT 60
         )`,
      pipeline
    );
  } catch (pruneErr) {
    console.warn('Heartbeat prune warning:', pruneErr.message);
  }

  return Array.isArray(inserted) && inserted[0] ? inserted[0] : null;
}

async function getPipelineHeartbeats(prisma, pipeline, limit = 12) {
  try {
    await ensureHeartbeatTable(prisma);
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 12, 1), 50);
    const rows = await prisma.$queryRawUnsafe(
      `SELECT "id", "pipeline", "status", "triggerSource", "startedAt", "finishedAt",
              "durationSeconds", "processedCount", "flaggedCount", "exitReason", "lastError", "detailsJson"
       FROM "pipeline_heartbeats"
       WHERE "pipeline" = $1
       ORDER BY "finishedAt" DESC, "id" DESC
       LIMIT $2`,
      String(pipeline).trim().toUpperCase(),
      safeLimit
    );
    const history = Array.isArray(rows) ? rows : [];
    return {
      latest: history[0] || null,
      history,
    };
  } catch (err) {
    console.warn(`Could not query heartbeats for ${pipeline}:`, err.message);
    return { latest: null, history: [] };
  }
}

module.exports = {
  ensureHeartbeatTable,
  recordPipelineHeartbeat,
  getPipelineHeartbeats,
};
