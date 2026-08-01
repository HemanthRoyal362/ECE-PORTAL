import { describe, expect, it } from 'vitest';
import { extractDriveFileId } from './profileImageCache';

describe('extractDriveFileId', () => {
  const fileId = '1AbCdEfGhIjKlMnOp';
  const driveUrls = [
    `https://drive.google.com/uc?export=view&id=${fileId}`,
    `https://drive.googleusercontent.com/download?id=${fileId}`,
    `https://drive-usercontent.google.com/download?id=${fileId}`,
    `https://drive.usercontent.google.com/download?id=${fileId}`,
  ];

  it.each(driveUrls)('extracts file id from %s', (url) => {
    expect(extractDriveFileId(url)).toBe(fileId);
  });

  it('returns null for non-drive hosts without id-like value', () => {
    expect(extractDriveFileId('https://example.com/avatar.png')).toBeNull();
  });
});
