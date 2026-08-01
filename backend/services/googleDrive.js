let google;
try {
  ({ google } = require('googleapis'));
} catch (error) {
  google = null;
}

const VIEW_URL_TEMPLATE =
  process.env.GOOGLE_DRIVE_VIEW_URL_TEMPLATE || 'https://drive.google.com/uc?export=view&id={id}';
const DOWNLOAD_URL_TEMPLATE =
  process.env.GOOGLE_DRIVE_DOWNLOAD_URL_TEMPLATE || 'https://drive.google.com/uc?export=download&id={id}';

let driveClient;

function getCredentials() {
  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (clientEmail && privateKey) {
    return { type: 'service-account', clientEmail, privateKey };
  }

  const oauthClientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const oauthClientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  const oauthRefreshToken = process.env.GOOGLE_OAUTH_REFRESH_TOKEN;
  const oauthRedirectUri =
    process.env.GOOGLE_OAUTH_REDIRECT_URI || 'https://developers.google.com/oauthplayground';

  if (oauthClientId && oauthClientSecret && oauthRefreshToken) {
    return {
      type: 'oauth',
      clientId: oauthClientId,
      clientSecret: oauthClientSecret,
      refreshToken: oauthRefreshToken,
      redirectUri: oauthRedirectUri,
    };
  }

  throw new Error('Google Drive credentials are not configured');
}

function getDrive() {
  if (!google) {
    throw new Error('googleapis module is not installed. Install it to use Google Drive features.');
  }
  if (driveClient) return driveClient;

  const credentials = getCredentials();
  let auth;

  if (credentials.type === 'service-account') {
    auth = new google.auth.JWT(credentials.clientEmail, undefined, credentials.privateKey, [
      'https://www.googleapis.com/auth/drive',
    ]);
  } else {
    auth = new google.auth.OAuth2(
      credentials.clientId,
      credentials.clientSecret,
      credentials.redirectUri,
    );
    auth.setCredentials({ refresh_token: credentials.refreshToken });
  }

  driveClient = google.drive({ version: 'v3', auth });
  return driveClient;
}

function appendResourceKey(url, resourceKey) {
  if (!resourceKey) return url;

  try {
    const parsed = new URL(url);
    parsed.searchParams.set('resourcekey', resourceKey);
    return parsed.toString();
  } catch (error) {
    const hasQuery = url.includes('?');
    const needsJoiner = hasQuery && (url.endsWith('?') || url.endsWith('&'));
    const joiner = hasQuery ? (needsJoiner ? '' : '&') : '?';
    return `${url}${joiner}resourcekey=${encodeURIComponent(resourceKey)}`;
  }
}

function buildFromTemplate(template, fileId) {
  if (template.includes('{id}')) {
    return template.replace('{id}', encodeURIComponent(fileId));
  }
  if (template.endsWith('=')) {
    return `${template}${encodeURIComponent(fileId)}`;
  }
  if (template.includes('?')) {
    const joiner = template.endsWith('&') || template.endsWith('?') ? '' : '&';
    return `${template}${joiner}id=${encodeURIComponent(fileId)}`;
  }
  const separator = template.endsWith('/') ? '' : '/';
  return `${template}${separator}${encodeURIComponent(fileId)}`;
}

function getPublicViewUrl(fileId, resourceKey) {
  if (!fileId) return null;
  const url = buildFromTemplate(VIEW_URL_TEMPLATE, fileId);
  return appendResourceKey(url, resourceKey);
}

function getPublicDownloadUrl(fileId) {
  if (!fileId) return null;
  return buildFromTemplate(DOWNLOAD_URL_TEMPLATE, fileId);
}

function extractResourceKey(value) {
  if (!value) return undefined;

  try {
    const parsed = new URL(value);
    return parsed.searchParams.get('resourcekey') || undefined;
  } catch (error) {
    return undefined;
  }
}

async function downloadProfileImage(fileIdOrUrl) {
  if (!fileIdOrUrl) {
    throw new Error('Google Drive file id is required');
  }

  let fileId = fileIdOrUrl;
  let resourceKey;

  try {
    const parsed = new URL(fileIdOrUrl);
    resourceKey = extractResourceKey(fileIdOrUrl);
    const idParam = parsed.searchParams.get('id');
    if (idParam) {
      fileId = idParam;
    }
  } catch (error) {
    // not a URL, use the provided ID as-is
  }

  const drive = getDrive();
  const response = await drive.files.get(
    { fileId, alt: 'media', supportsAllDrives: true, resourceKey },
    { responseType: 'stream' },
  );

  const contentType = response.headers['content-type'] || 'application/octet-stream';
  const dataStream = response.data;

  if (dataStream && typeof dataStream.pipe === 'function') {
    return { data: dataStream, contentType };
  }

  const bufferData = Buffer.isBuffer(dataStream) ? dataStream : Buffer.from(dataStream || []);
  return { data: bufferData, contentType };
}

module.exports = {
  getPublicViewUrl,
  getPublicDownloadUrl,
  downloadProfileImage,
};
