const DRIVE_SHARE_URL_REGEX = /drive\.google\.com\/(?:[^/?#]+\/)*file\/d\/([a-zA-Z0-9_-]+)/i;
const DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,}$/;

function isLegacyLocalUpload(key: string) {
  if (!key) return false;
  if (/^\/?uploads\//i.test(key)) return true;
  if (/^https?:\/\//i.test(key)) return false;
  if (DRIVE_ID_REGEX.test(key)) return false;
  return true;
}

function getUploadsBaseUrl() {
  const apiBase = import.meta.env.VITE_API_URL;

  if (!apiBase) {
    if (typeof window !== 'undefined' && window.location) {
      return window.location.origin;
    }
    return '';
  }

  const trimmed = apiBase.replace(/\/$/, '');

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/\/api$/i, '');
  }

  if (typeof window !== 'undefined' && window.location) {
    const absolute = new URL(trimmed, window.location.origin).toString().replace(/\/$/, '');
    return absolute.replace(/\/api$/i, '');
  }

  return trimmed.replace(/\/api$/i, '');
}

function buildUploadsUrl(key: string) {
  const normalized = key.replace(/^\/?uploads\/?/i, '').replace(/^\//, '');
  const base = getUploadsBaseUrl();

  if (!base) {
    return `/uploads/${normalized}`;
  }

  return `${base}/uploads/${normalized}`;
}

function appendResourceKey(url: string, resourceKey?: string) {
  if (!resourceKey) return url;

  try {
    const parsed = new URL(url);
    parsed.searchParams.set('resourcekey', resourceKey);
    return parsed.toString();
  } catch {
    const hasQuery = url.includes('?');
    const needsJoiner = hasQuery && (url.endsWith('?') || url.endsWith('&'));
    const joiner = hasQuery ? (needsJoiner ? '' : '&') : '?';
    return `${url}${joiner}resourcekey=${encodeURIComponent(resourceKey)}`;
  }
}

function extractResourceKey(value: string | undefined) {
  if (!value) return undefined;

  try {
    const parsed = new URL(value);
    return parsed.searchParams.get('resourcekey') ?? undefined;
  } catch {
    return undefined;
  }
}

function buildDriveViewUrl(fileId: string, template: string, resourceKey?: string) {
  let url: string;
  if (template.includes('{id}')) {
    url = template.replace('{id}', encodeURIComponent(fileId));
  } else if (template.endsWith('=')) {
    url = `${template}${encodeURIComponent(fileId)}`;
  } else if (template.includes('?')) {
    const joiner = template.endsWith('&') || template.endsWith('?') ? '' : '&';
    url = `${template}${joiner}id=${encodeURIComponent(fileId)}`;
  } else {
    const separator = template.endsWith('/') ? '' : '/';
    url = `${template}${separator}${encodeURIComponent(fileId)}`;
  }

  return appendResourceKey(url, resourceKey);
}

export function getProfileImageSrc(key?: string) {
  if (!key) return undefined;
  const template =
    import.meta.env.VITE_GOOGLE_DRIVE_VIEW_URL_TEMPLATE ||
    'https://drive.google.com/uc?export=view&id={id}';
  const shareLinkMatch = key.match(DRIVE_SHARE_URL_REGEX);
  const resourceKey = shareLinkMatch ? extractResourceKey(key) : undefined;
  if (/^https?:\/\//.test(key)) {
    if (shareLinkMatch) {
      return buildDriveViewUrl(shareLinkMatch[1], template, resourceKey);
    }
    return key;
  }

  if (isLegacyLocalUpload(key)) {
    return buildUploadsUrl(key);
  }
  if (shareLinkMatch) {
    return buildDriveViewUrl(shareLinkMatch[1], template, resourceKey);
  }
  return buildDriveViewUrl(key, template);
}
