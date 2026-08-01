const { resolveProfileImage } = require('./images');

jest.mock('../services/googleDrive', () => ({
  getPublicViewUrl: jest.fn(),
}));

const { getPublicViewUrl } = require('../services/googleDrive');

describe('resolveProfileImage', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    jest.resetAllMocks();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('returns Express uploads URL for legacy local paths when SERVE_LOCAL_UPLOADS is true', async () => {
    process.env.SERVE_LOCAL_UPLOADS = 'true';
    process.env.API_BASE_URL = 'https://api.example.com/api';

    const result = await resolveProfileImage('uploads/avatar.png');

    expect(result).toBe('https://api.example.com/uploads/avatar.png');
    expect(getPublicViewUrl).not.toHaveBeenCalled();
  });

  it('falls back to relative uploads URL when API_BASE_URL is not provided', async () => {
    process.env.SERVE_LOCAL_UPLOADS = 'true';
    delete process.env.API_BASE_URL;

    const result = await resolveProfileImage('/uploads/user/avatar.png');

    expect(result).toBe('/uploads/user/avatar.png');
    expect(getPublicViewUrl).not.toHaveBeenCalled();
  });

  it('continues to resolve Google Drive file IDs through the Drive service', async () => {
    process.env.SERVE_LOCAL_UPLOADS = 'true';
    getPublicViewUrl.mockResolvedValue('https://drive.google.com/uc?id=abcdef123456');

    const result = await resolveProfileImage('abcdef123456');

    expect(getPublicViewUrl).toHaveBeenCalledWith('abcdef123456', undefined);
    expect(result).toBe('https://drive.google.com/uc?id=abcdef123456');
  });

  it('extracts the Drive ID from shared URLs before delegating to Google Drive service', async () => {
    getPublicViewUrl.mockResolvedValue('https://drive.google.com/uc?id=zyxw987654');

    const result = await resolveProfileImage('https://drive.google.com/file/d/zyxw987654/view?usp=drive_link');

    expect(getPublicViewUrl).toHaveBeenCalledWith('zyxw987654', undefined);
    expect(result).toBe('https://drive.google.com/uc?id=zyxw987654');
  });

  it('preserves resource keys for Drive share links', async () => {
    getPublicViewUrl.mockResolvedValue(
      'https://drive.google.com/uc?export=view&id=zyxw987654&resourcekey=0-abc',
    );

    const result = await resolveProfileImage(
      'https://drive.google.com/file/d/zyxw987654/view?usp=drive_link&resourcekey=0-abc',
    );

    expect(getPublicViewUrl).toHaveBeenCalledWith('zyxw987654', '0-abc');
    expect(result).toContain('resourcekey=0-abc');
  });

  it('preserves resource keys for existing Drive view links', async () => {
    getPublicViewUrl.mockResolvedValue(
      'https://drive.google.com/uc?export=view&id=abcdef123456&resourcekey=0-def',
    );

    const result = await resolveProfileImage(
      'https://drive.google.com/uc?export=view&id=abcdef123456&resourcekey=0-def',
    );

    expect(getPublicViewUrl).toHaveBeenCalledWith('abcdef123456', '0-def');
    expect(result).toContain('resourcekey=0-def');
  });

  it('returns original URL for non-Google HTTP assets', async () => {
    const url = 'https://cdn.example.com/images/avatar.png';

    const result = await resolveProfileImage(url);

    expect(result).toBe(url);
    expect(getPublicViewUrl).not.toHaveBeenCalled();
  });
});
