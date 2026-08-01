let google;
try {
  ({ google } = require('googleapis'));
} catch (error) {
  google = null;
}

const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const SCOPES = ['https://www.googleapis.com/auth/calendar.events'];

function getOAuth2Client() {
  if (!google) {
    throw new Error('googleapis module is not installed.');
  }

  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  const redirectUri =
    process.env.GOOGLE_CALENDAR_REDIRECT_URI ||
    `${process.env.API_BASE_URL}/api/alumni/google/callback`;

  if (!clientId || !clientSecret) {
    throw new Error('Google OAuth credentials are not configured.');
  }

  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

function getAuthUrl(userId) {
  const oauth2Client = getOAuth2Client();

  const state = jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: '10m' });

  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: SCOPES,
    state,
  });
}

async function exchangeCode(code) {
  const oauth2Client = getOAuth2Client();
  const { tokens } = await oauth2Client.getToken(code);
  return tokens;
}

async function getGoogleEmail(accessToken) {
  const oauth2Client = getOAuth2Client();
  oauth2Client.setCredentials({ access_token: accessToken });

  const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
  const { data } = await oauth2.userinfo.get();
  return data.email || null;
}

function verifyState(state) {
  return jwt.verify(state, process.env.JWT_SECRET);
}

async function createMeetEvent({ refreshToken, summary, description, startDateTime, durationMinutes, attendeeEmail }) {
  const oauth2Client = getOAuth2Client();
  oauth2Client.setCredentials({ refresh_token: refreshToken });

  const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

  const startDate = new Date(startDateTime);
  const endDate = new Date(startDate.getTime() + durationMinutes * 60 * 1000);

  const event = {
    summary,
    description: description || 'Mentorship session via ECE-RKV Portal',
    start: {
      dateTime: startDate.toISOString(),
      timeZone: 'Asia/Kolkata',
    },
    end: {
      dateTime: endDate.toISOString(),
      timeZone: 'Asia/Kolkata',
    },
    attendees: [{ email: attendeeEmail }],
    conferenceData: {
      createRequest: {
        requestId: crypto.randomUUID(),
        conferenceSolutionKey: { type: 'hangoutsMeet' },
      },
    },
  };

  const response = await calendar.events.insert({
    calendarId: 'primary',
    resource: event,
    conferenceDataVersion: 1,
    sendUpdates: 'all',
  });

  return {
    meetLink: response.data.hangoutLink || null,
    eventId: response.data.id || null,
  };
}

async function revokeToken(refreshToken) {
  try {
    const oauth2Client = getOAuth2Client();
    oauth2Client.setCredentials({ refresh_token: refreshToken });
    await oauth2Client.revokeToken(refreshToken);
  } catch (_) {
    // Ignore revoke errors
  }
}

module.exports = {
  getAuthUrl,
  exchangeCode,
  getGoogleEmail,
  verifyState,
  createMeetEvent,
  revokeToken,
};
