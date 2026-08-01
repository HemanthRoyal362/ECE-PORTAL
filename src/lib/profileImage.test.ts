import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getProfileImageSrc } from './profileImage';

describe('getProfileImageSrc', () => {
  const template = 'https://drive.google.com/uc?export=view&id={id}';
  const originalWindow = (globalThis as any).window;

  beforeEach(() => {
    vi.stubEnv('VITE_GOOGLE_DRIVE_VIEW_URL_TEMPLATE', template);
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      (globalThis as any).window = originalWindow;
    }
    vi.unstubAllEnvs();
  });

  it('normalizes Google Drive share URLs to public view links', () => {
    const shareUrl =
      'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing';

    expect(getProfileImageSrc(shareUrl)).toBe(
      'https://drive.google.com/uc?export=view&id=1AbCdEfGhIjKlMnOp',
    );
  });

  it('preserves resource keys from Google Drive share links', () => {
    const shareUrl =
      'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing&resourcekey=0-XYZ123';

    expect(getProfileImageSrc(shareUrl)).toBe(
      'https://drive.google.com/uc?export=view&id=1AbCdEfGhIjKlMnOp&resourcekey=0-XYZ123',
    );
  });

  it('returns given http URL when it is not a Drive share link', () => {
    const url = 'https://example.com/avatar.png';
    expect(getProfileImageSrc(url)).toBe(url);
  });

  it('builds a view URL from a Drive file id', () => {
    expect(getProfileImageSrc('plainId1234')).toBe(
      'https://drive.google.com/uc?export=view&id=plainId1234',
    );
  });

  it('returns Express uploads URL for legacy local paths when API origin is known', () => {
    vi.stubEnv('VITE_API_URL', 'https://api.example.com/api');

    expect(getProfileImageSrc('uploads/avatar.png')).toBe(
      'https://api.example.com/uploads/avatar.png',
    );
  });

  it('falls back to window origin when resolving legacy uploads without API URL', () => {
    const globalAny = globalThis as any;
    globalAny.window = { location: { origin: 'https://app.example.com' } };
    const env = import.meta.env as Record<string, string | undefined>;
    const previous = env.VITE_API_URL;
    env.VITE_API_URL = '';

    expect(getProfileImageSrc('/uploads/user/avatar.png')).toBe(
      'https://app.example.com/uploads/user/avatar.png',
    );

    env.VITE_API_URL = previous;
  });
});
