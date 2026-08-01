const { getPublicViewUrl } = require('../services/googleDrive');

const DRIVE_SHARE_URL_REGEX = /drive\.google\.com\/(?:[^/?#]+\/)*file\/d\/([a-zA-Z0-9_-]+)/i;
const DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,}$/;

function extractResourceKey(value) {
  if (!value) return undefined;

  try {
    const parsed = new URL(value);
    return parsed.searchParams.get('resourcekey') || undefined;
  } catch (error) {
    return undefined;
  }
}

function extractDriveViewFileId(value) {
  if (!value) return null;

  try {
    const parsed = new URL(value);
    if (!/drive\.google\.com$/i.test(parsed.hostname)) {
      return null;
    }

    const idParam = parsed.searchParams.get('id');
    if (idParam && DRIVE_ID_REGEX.test(idParam)) {
      return idParam;
    }

    return null;
  } catch (error) {
    return null;
  }
}

function getUploadsBaseUrl() {
  const baseUrl = process.env.API_BASE_URL || '';
  if (!baseUrl) {
    return '';
  }

  const trimmed = baseUrl.replace(/\/$/, '').replace(/\/api$/i, '');
  return trimmed;
}

function buildUploadsUrl(keyOrUrl) {
  const normalized = keyOrUrl.replace(/^\/?uploads\/?/i, '').replace(/^\//, '');
  const base = getUploadsBaseUrl();

  const encodedKey = normalized
    .split('/')
    .filter(Boolean)
    .map(segment => encodeURIComponent(segment))
    .join('/');

  if (!base) {
    return `/uploads/${encodedKey}`;
  }

  return `${base}/uploads/${encodedKey}`;
}

function isLocalUploadKey(keyOrUrl) {
  if (!keyOrUrl) return false;
  if (/^\/?uploads\//i.test(keyOrUrl)) return true;
  if (/^https?:\/\//i.test(keyOrUrl)) return false;
  if (DRIVE_ID_REGEX.test(keyOrUrl)) return false;
  return true;
}

// TTL cache for resolved profile images (5 minutes)
const _imageCache = new Map();
const IMAGE_CACHE_TTL = 5 * 60 * 1000;
const MAX_IMAGE_CACHE_SIZE = 5000;

function cleanupExpiredCacheEntries() {
  const now = Date.now();
  let removed = 0;
  for (const [key, cached] of _imageCache.entries()) {
    if (now >= cached.expiry) {
      _imageCache.delete(key);
      removed++;
    }
  }
  if (removed > 0) {
    console.log(`[Cache] Cleaned up ${removed} expired image cache entries (size=${_imageCache.size})`);
  }
  if (_imageCache.size > MAX_IMAGE_CACHE_SIZE) {
    console.warn(`[Cache] Image cache exceeded max size (${_imageCache.size}). Clearing all entries.`);
    _imageCache.clear();
  }
}

// Start cache cleanup interval
if (!global._imageCacheCleanupInterval) {
  global._imageCacheCleanupInterval = setInterval(cleanupExpiredCacheEntries, 60 * 1000);
}

async function resolveProfileImage(keyOrUrl) {
  if (!keyOrUrl) return null;

  const cached = _imageCache.get(keyOrUrl);
  if (cached && Date.now() < cached.expiry) {
    return cached.url;
  }

  let result;
  const shareLinkMatch = keyOrUrl.match(DRIVE_SHARE_URL_REGEX);
  const resourceKey = extractResourceKey(keyOrUrl);

  if (/^https?:\/\//i.test(keyOrUrl)) {
    if (shareLinkMatch) {
      result = getPublicViewUrl(shareLinkMatch[1], resourceKey);
    } else {
      const viewFileId = extractDriveViewFileId(keyOrUrl);
      if (viewFileId) {
        result = getPublicViewUrl(viewFileId, resourceKey);
      } else {
        result = keyOrUrl;
      }
    }
  } else {
    const serveLocalUploads = process.env.SERVE_LOCAL_UPLOADS !== 'false';
    if (serveLocalUploads && isLocalUploadKey(keyOrUrl)) {
      result = buildUploadsUrl(keyOrUrl);
    } else if (shareLinkMatch) {
      result = getPublicViewUrl(shareLinkMatch[1], resourceKey);
    } else {
      result = getPublicViewUrl(keyOrUrl, resourceKey);
    }
  }

  if (result) {
    _imageCache.set(keyOrUrl, { url: result, expiry: Date.now() + IMAGE_CACHE_TTL });
    if (_imageCache.size > MAX_IMAGE_CACHE_SIZE) {
      cleanupExpiredCacheEntries();
    }
  }
  return result;
}

module.exports = { resolveProfileImage };
