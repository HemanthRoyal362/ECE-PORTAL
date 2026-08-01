const { executeQuery } = require('../config/database');

const DEFAULT_NOTIFICATION_SETTINGS = {
  emailNotifications: true,
  announcementAlerts: true,
  attendanceReminders: true,
  gradeUpdates: true,
};

const DEFAULT_SECURITY_SETTINGS = {
  twoFactorAuth: false,
  sessionTimeout: 30,
  loginAlerts: true,
};

const SECURITY_ROLES = new Set(['admin', 'hod', 'professor']);
const TWO_FACTOR_ROLES = new Set(['admin', 'hod']);
const MIN_SESSION_TIMEOUT_MINUTES = 5;
const MAX_SESSION_TIMEOUT_MINUTES = 240;

let ensuredUserSettingsTable = false;
let ensureUserSettingsTablePromise = null;

const normalizeRole = (role) => String(role || '').trim().toLowerCase();

const normalizeBoolean = (value, fallback) => {
  if (value === null || value === undefined) return fallback;
  return Number(value) !== 0;
};

const clampSessionTimeout = (value) => {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed)) return DEFAULT_SECURITY_SETTINGS.sessionTimeout;
  return Math.min(MAX_SESSION_TIMEOUT_MINUTES, Math.max(MIN_SESSION_TIMEOUT_MINUTES, parsed));
};

const ensureUserSettingsTable = async () => {
  if (ensuredUserSettingsTable) return;
  if (!ensureUserSettingsTablePromise) {
    ensureUserSettingsTablePromise = (async () => {
      await executeQuery(`
        CREATE TABLE IF NOT EXISTS user_settings (
          user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE
        )
      `);

      await executeQuery(
        'ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS email_notifications SMALLINT NOT NULL DEFAULT 1'
      );
      await executeQuery(
        'ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS announcement_alerts SMALLINT NOT NULL DEFAULT 1'
      );
      await executeQuery(
        'ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS attendance_reminders SMALLINT NOT NULL DEFAULT 1'
      );
      await executeQuery(
        'ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS grade_updates SMALLINT NOT NULL DEFAULT 1'
      );
      await executeQuery(
        'ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS two_factor_auth SMALLINT NOT NULL DEFAULT 0'
      );
      await executeQuery(
        `ALTER TABLE user_settings
         ADD COLUMN IF NOT EXISTS session_timeout_minutes SMALLINT NOT NULL DEFAULT ${DEFAULT_SECURITY_SETTINGS.sessionTimeout}`
      );
      await executeQuery(
        'ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS login_alerts SMALLINT NOT NULL DEFAULT 1'
      );
      await executeQuery(
        'ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP'
      );

      ensuredUserSettingsTable = true;
    })().finally(() => {
      ensureUserSettingsTablePromise = null;
    });
  }

  await ensureUserSettingsTablePromise;
};

const toDbNotificationRow = (prefs) => ({
  email_notifications: prefs.emailNotifications ? 1 : 0,
  announcement_alerts: prefs.announcementAlerts ? 1 : 0,
  attendance_reminders: prefs.attendanceReminders ? 1 : 0,
  grade_updates: prefs.gradeUpdates ? 1 : 0,
});

const toNotificationResponse = (row) => ({
  emailNotifications: normalizeBoolean(row?.email_notifications, true),
  announcementAlerts: normalizeBoolean(row?.announcement_alerts, true),
  attendanceReminders: normalizeBoolean(row?.attendance_reminders, true),
  gradeUpdates: normalizeBoolean(row?.grade_updates, true),
});

const applyRoleSecurityRules = (role, prefs) => {
  const normalizedRole = normalizeRole(role);
  const isSecurityRole = SECURITY_ROLES.has(normalizedRole);
  if (!isSecurityRole) {
    return {
      twoFactorAuth: false,
      sessionTimeout: DEFAULT_SECURITY_SETTINGS.sessionTimeout,
      loginAlerts: false,
    };
  }

  return {
    twoFactorAuth: TWO_FACTOR_ROLES.has(normalizedRole) ? Boolean(prefs.twoFactorAuth) : false,
    sessionTimeout: clampSessionTimeout(prefs.sessionTimeout),
    loginAlerts: Boolean(prefs.loginAlerts),
  };
};

const toSecurityResponse = (row, role) => {
  const raw = {
    twoFactorAuth: normalizeBoolean(row?.two_factor_auth, DEFAULT_SECURITY_SETTINGS.twoFactorAuth),
    sessionTimeout: clampSessionTimeout(
      row?.session_timeout_minutes ?? DEFAULT_SECURITY_SETTINGS.sessionTimeout
    ),
    loginAlerts: normalizeBoolean(row?.login_alerts, DEFAULT_SECURITY_SETTINGS.loginAlerts),
  };

  return applyRoleSecurityRules(role, raw);
};

const toDbSecurityRow = (prefs) => ({
  two_factor_auth: prefs.twoFactorAuth ? 1 : 0,
  session_timeout_minutes: clampSessionTimeout(prefs.sessionTimeout),
  login_alerts: prefs.loginAlerts ? 1 : 0,
});

const ensureUserSettingsRow = async (userId) => {
  const defaultsNotification = toDbNotificationRow(DEFAULT_NOTIFICATION_SETTINGS);
  const defaultsSecurity = toDbSecurityRow(DEFAULT_SECURITY_SETTINGS);
  await executeQuery(
    `INSERT INTO user_settings (
      user_id,
      email_notifications,
      announcement_alerts,
      attendance_reminders,
      grade_updates,
      two_factor_auth,
      session_timeout_minutes,
      login_alerts,
      updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT (user_id) DO NOTHING`,
    [
      userId,
      defaultsNotification.email_notifications,
      defaultsNotification.announcement_alerts,
      defaultsNotification.attendance_reminders,
      defaultsNotification.grade_updates,
      defaultsSecurity.two_factor_auth,
      defaultsSecurity.session_timeout_minutes,
      defaultsSecurity.login_alerts,
    ]
  );
};

const getUserSettingsRow = async (userId) => {
  await ensureUserSettingsTable();
  await ensureUserSettingsRow(userId);
  const [rows] = await executeQuery(
    `SELECT
      email_notifications,
      announcement_alerts,
      attendance_reminders,
      grade_updates,
      two_factor_auth,
      session_timeout_minutes,
      login_alerts
     FROM user_settings
     WHERE user_id = ?`,
    [userId]
  );
  return rows?.[0] || null;
};

const getNotificationPreferences = async (userId) => {
  const row = await getUserSettingsRow(userId);
  return row ? toNotificationResponse(row) : { ...DEFAULT_NOTIFICATION_SETTINGS };
};

const updateNotificationPreferences = async (userId, payload) => {
  const current = await getNotificationPreferences(userId);
  const nextPrefs = { ...current, ...payload };
  const nextRow = toDbNotificationRow(nextPrefs);

  await executeQuery(
    `INSERT INTO user_settings (
      user_id,
      email_notifications,
      announcement_alerts,
      attendance_reminders,
      grade_updates,
      updated_at
    ) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT (user_id)
    DO UPDATE SET
      email_notifications = EXCLUDED.email_notifications,
      announcement_alerts = EXCLUDED.announcement_alerts,
      attendance_reminders = EXCLUDED.attendance_reminders,
      grade_updates = EXCLUDED.grade_updates,
      updated_at = CURRENT_TIMESTAMP`,
    [
      userId,
      nextRow.email_notifications,
      nextRow.announcement_alerts,
      nextRow.attendance_reminders,
      nextRow.grade_updates,
    ]
  );

  return nextPrefs;
};

const getSecurityPreferences = async (userId, role) => {
  const row = await getUserSettingsRow(userId);
  return row ? toSecurityResponse(row, role) : applyRoleSecurityRules(role, DEFAULT_SECURITY_SETTINGS);
};

const updateSecurityPreferences = async (userId, role, payload) => {
  const current = await getSecurityPreferences(userId, role);
  const merged = {
    ...current,
    ...payload,
  };
  const nextPrefs = applyRoleSecurityRules(role, merged);
  const nextRow = toDbSecurityRow(nextPrefs);

  await executeQuery(
    `INSERT INTO user_settings (
      user_id,
      two_factor_auth,
      session_timeout_minutes,
      login_alerts,
      updated_at
    ) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT (user_id)
    DO UPDATE SET
      two_factor_auth = EXCLUDED.two_factor_auth,
      session_timeout_minutes = EXCLUDED.session_timeout_minutes,
      login_alerts = EXCLUDED.login_alerts,
      updated_at = CURRENT_TIMESTAMP`,
    [
      userId,
      nextRow.two_factor_auth,
      nextRow.session_timeout_minutes,
      nextRow.login_alerts,
    ]
  );

  return nextPrefs;
};

module.exports = {
  DEFAULT_NOTIFICATION_SETTINGS,
  DEFAULT_SECURITY_SETTINGS,
  MIN_SESSION_TIMEOUT_MINUTES,
  MAX_SESSION_TIMEOUT_MINUTES,
  SECURITY_ROLES,
  TWO_FACTOR_ROLES,
  normalizeRole,
  clampSessionTimeout,
  ensureUserSettingsTable,
  getNotificationPreferences,
  updateNotificationPreferences,
  getSecurityPreferences,
  updateSecurityPreferences,
};
