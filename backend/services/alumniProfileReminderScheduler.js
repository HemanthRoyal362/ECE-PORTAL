const { executeQuery } = require('../config/database');
const { sendAlumniProfileUpdateReminderEmail } = require('../utils/otp');

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const REMINDER_INTERVAL_DAYS = 30;

let isRunning = false;

async function sendProfileUpdateReminders() {
  if (isRunning) return;
  isRunning = true;

  try {
    // Find approved alumni whose profile hasn't been updated in 30+ days
    const cutoffDate = new Date(Date.now() - REMINDER_INTERVAL_DAYS * ONE_DAY_MS)
      .toISOString();

    const [alumni] = await executeQuery(
      `SELECT u.id, u.email, u.name,
              ap.company, ap.position, ap.graduation_year,
              ap.updated_at AS profile_updated_at
         FROM alumni_profiles ap
         JOIN users u ON u.id = ap.user_id
        WHERE ap.verification_status = 'approved'
          AND u.email IS NOT NULL
          AND u.email != ''
          AND ap.allow_email = 1
          AND (
            ap.updated_at IS NULL
            OR ap.updated_at < ?
          )
          AND NOT EXISTS (
            SELECT 1 FROM alumni_profile_reminder_log rl
             WHERE rl.user_id = u.id
               AND rl.sent_at > NOW() - INTERVAL '29 days'
          )`,
      [cutoffDate]
    );

    if (!alumni.length) {
      console.log('Alumni profile reminder: No alumni need reminders today.');
      return;
    }

    console.log(`Alumni profile reminder: Sending reminders to ${alumni.length} alumni.`);

    let sent = 0;
    let failed = 0;

    for (const alum of alumni) {
      try {
        await sendAlumniProfileUpdateReminderEmail(alum.email, {
          name: alum.name,
          company: alum.company,
          position: alum.position,
          graduationYear: alum.graduation_year,
          lastUpdated: alum.profile_updated_at,
        });

        // Log that we sent a reminder so we don't double-send
        await executeQuery(
          `INSERT INTO alumni_profile_reminder_log (user_id, sent_at) VALUES (?, NOW())`,
          [alum.id]
        );

        sent++;
      } catch (err) {
        failed++;
        console.error(`Alumni profile reminder: Failed to send to ${alum.email}:`, err.message);
      }
    }

    console.log(`Alumni profile reminder: Done. Sent: ${sent}, Failed: ${failed}`);
  } catch (err) {
    console.error('Alumni profile reminder scheduler error:', err);
  } finally {
    isRunning = false;
  }
}

function startAlumniProfileReminderScheduler() {
  // Run the first check 5 minutes after server start
  setTimeout(() => {
    sendProfileUpdateReminders();
    // Then check once every day — the query itself ensures we only send once per 30 days
    setInterval(sendProfileUpdateReminders, ONE_DAY_MS);
  }, 5 * 60 * 1000);
}

module.exports = { startAlumniProfileReminderScheduler };
