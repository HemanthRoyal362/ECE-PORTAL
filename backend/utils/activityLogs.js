const { executeQuery } = require('../config/database');

let hasEnsuredTable = false;
let ensureTablePromise = null;

const ACTIVITY_LOGS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS activity_logs (
    id SERIAL PRIMARY KEY,
    actor_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    title VARCHAR(255) NOT NULL,
    details TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`;

const ACTIVITY_LOGS_INDEX_SQL = `
  CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at
  ON activity_logs(created_at DESC)
`;

const ACTIVITY_LOGS_ACTION_INDEX_SQL = `
  CREATE INDEX IF NOT EXISTS idx_activity_logs_action
  ON activity_logs(action)
`;

const normalizeActivityEntry = (entry) => {
  if (!entry || typeof entry !== 'object') return null;

  const action = String(entry.action || 'system_event').trim().slice(0, 100);
  const title = String(entry.title || action || 'Activity').trim().slice(0, 255);
  const details =
    entry.details === undefined || entry.details === null
      ? null
      : String(entry.details);

  let normalizedActorId = null;
  if (entry.actorId !== undefined && entry.actorId !== null && entry.actorId !== '') {
    const actorId = Number(entry.actorId);
    normalizedActorId = Number.isFinite(actorId) && actorId > 0 ? actorId : null;
  }

  if (!title) return null;
  return { actorId: normalizedActorId, action: action || 'system_event', title, details };
};

const ensureActivityLogsTable = async () => {
  if (hasEnsuredTable) return;
  if (!ensureTablePromise) {
    ensureTablePromise = (async () => {
      await executeQuery(ACTIVITY_LOGS_TABLE_SQL);
      await executeQuery(ACTIVITY_LOGS_INDEX_SQL);
      await executeQuery(ACTIVITY_LOGS_ACTION_INDEX_SQL);
      hasEnsuredTable = true;
    })().finally(() => {
      ensureTablePromise = null;
    });
  }
  await ensureTablePromise;
};

const insertActivityLogs = async (entries) => {
  if (!Array.isArray(entries) || entries.length === 0) {
    return;
  }

  const normalizedEntries = entries
    .map(normalizeActivityEntry)
    .filter(Boolean);

  if (normalizedEntries.length === 0) {
    return;
  }

  try {
    await ensureActivityLogsTable();

    const placeholders = normalizedEntries.map(() => '(?, ?, ?, ?)').join(', ');
    const params = [];

    for (const entry of normalizedEntries) {
      params.push(entry.actorId, entry.action, entry.title, entry.details);
    }

    await executeQuery(
      `INSERT INTO activity_logs (actor_id, action, title, details) VALUES ${placeholders}`,
      params
    );
  } catch (error) {
    // Activity logging should not block primary flows like marks upload.
    console.warn('Activity logging skipped:', error?.message || error);
  }
};

module.exports = {
  insertActivityLogs,
};
