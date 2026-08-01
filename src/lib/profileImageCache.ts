import { getProfileImageSrc } from './profileImage';

const CACHE_KEY = 'profileImageCache';
const DRIVE_SHARE_URL_REGEX = /drive\.google\.com\/(?:[^/?#]+\/)*file\/d\/([a-zA-Z0-9_-]+)/i;
const DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,}$/;
const DRIVE_HOSTNAMES = new Set([
  'drive.google.com',
  'drive.googleusercontent.com',
  'drive-usercontent.google.com',
  'drive.usercontent.google.com',
]);

function isDriveHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  if (DRIVE_HOSTNAMES.has(normalized)) {
    return true;
  }

  return normalized.endsWith('.drive.google.com');
}

export function extractDriveFileId(value: string): string | null {
  if (!value) return null;

  const shareMatch = value.match(DRIVE_SHARE_URL_REGEX);
  if (shareMatch?.[1]) {
    return shareMatch[1];
  }

  if (DRIVE_ID_REGEX.test(value)) {
    return value;
  }

  try {
    const url = new URL(value);
    if (isDriveHost(url.hostname)) {
      const idParam = url.searchParams.get('id');
      if (idParam) {
        return idParam;
      }
    }
  } catch {
    // ignore invalid URLs
  }

  return null;
}

function buildProfileCacheUrl(fileId: string): string {
  const apiBase = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
  return `${apiBase}/uploads/profile/${encodeURIComponent(fileId)}/cache`;
}

export async function cacheProfileImage(imageKeyOrUrl: string): Promise<void> {
  if (typeof window === 'undefined') return;

  const driveFileId = extractDriveFileId(imageKeyOrUrl);
  const requestUrl = driveFileId ? buildProfileCacheUrl(driveFileId) : await getProfileImageSrc(imageKeyOrUrl);
  if (!requestUrl) return;

  const options: RequestInit | undefined = driveFileId
    ? {
        credentials: 'include',
      }
    : undefined;

  try {
    const res = await fetch(requestUrl, options);
    if (!res.ok) return;

    const contentType = res.headers.get('content-type') || 'image/jpeg';
    const buffer = await res.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const base64 = `data:${contentType};base64,${btoa(binary)}`;
    localStorage.setItem(CACHE_KEY, base64);
  } catch {
    // ignore errors
  }
}

export function clearProfileImageCache(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(CACHE_KEY);
  }
}

