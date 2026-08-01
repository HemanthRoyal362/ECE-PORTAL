const os = require('os');
const path = require('path');
const fs = require('fs/promises');
const request = require('supertest');
const express = require('express');

jest.mock('../middleware/auth', () => ({
  authenticateToken: (req, _res, next) => {
    req.user = { id: 1 };
    next();
  },
}));

const mockedGoogle = {
  getPublicViewUrl: jest.fn(id => `https://drive.example.com/view/${id}`),
  getPublicDownloadUrl: jest.fn(id => `https://drive.example.com/download/${id}`),
  downloadProfileImage: jest.fn().mockResolvedValue({
    data: Buffer.from('legacy'),
    contentType: 'image/jpeg',
  }),
};

jest.mock('../services/googleDrive', () => mockedGoogle);

const uploadsRouter = require('./uploads');

describe('uploads routes (local storage)', () => {
  let app;
  let tempDir;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'uploads-test-'));
    process.env.LOCAL_UPLOADS_DIR = tempDir;
    process.env.API_BASE_URL = 'https://api.example.com/api';
    process.env.SERVE_LOCAL_UPLOADS = 'true';

    mockedGoogle.getPublicViewUrl.mockClear();
    mockedGoogle.getPublicDownloadUrl.mockClear();
    mockedGoogle.downloadProfileImage.mockClear();

    app = express();
    app.use('/uploads', uploadsRouter);
  });

  afterEach(async () => {
    delete process.env.LOCAL_UPLOADS_DIR;
    delete process.env.API_BASE_URL;
    delete process.env.SERVE_LOCAL_UPLOADS;
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('stores chat uploads locally and returns public URLs', async () => {
    const pngBuffer = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63600000020001541d0b0a0000000049454e44ae426082',
      'hex',
    );

    const response = await request(app)
      .post('/uploads/chat')
      .attach('file', pngBuffer, {
        filename: 'avatar.png',
        contentType: 'image/png',
      })
      .expect(200);

    expect(response.body.type).toBe('image');
    expect(response.body.id).toMatch(/^chat\//);
    expect(response.body.url).toBe(`https://api.example.com/uploads/${response.body.id}`);
    expect(response.body.downloadUrl).toBe(response.body.url);

    const storedPath = path.join(tempDir, ...response.body.id.split('/'));
    const stored = await fs.readFile(storedPath);
    expect(stored.equals(pngBuffer)).toBe(true);
  });

  it('serves profile uploads locally before falling back to Google Drive', async () => {
    const profileKey = 'profile/example.jpg';
    const profileDir = path.join(tempDir, 'profile');
    await fs.mkdir(profileDir, { recursive: true });
    await fs.writeFile(path.join(profileDir, 'example.jpg'), Buffer.from('avatar'));

    const encodedKey = encodeURIComponent(profileKey);

    const postResponse = await request(app)
      .post('/uploads/profile')
      .attach('image', Buffer.from('avatar'), {
        filename: 'avatar.jpg',
        contentType: 'image/jpeg',
      })
      .expect(200);

    expect(postResponse.body.key).toMatch(/^profile\//);
    expect(postResponse.body.url).toBe(
      `https://api.example.com/uploads/${postResponse.body.key}`,
    );

    const urlResponse = await request(app)
      .get(`/uploads/profile/${encodedKey}`)
      .expect(200);

    expect(urlResponse.body).toEqual({
      url: 'https://api.example.com/uploads/profile/example.jpg',
      downloadUrl: 'https://api.example.com/uploads/profile/example.jpg',
    });
    expect(mockedGoogle.getPublicViewUrl).not.toHaveBeenCalled();

    const cacheResponse = await request(app)
      .get(`/uploads/profile/${encodedKey}/cache`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      })
      .expect(200);

    expect(cacheResponse.headers['content-type']).toMatch(/jpeg|image/);
    expect(cacheResponse.body.equals(Buffer.from('avatar'))).toBe(true);
    expect(mockedGoogle.downloadProfileImage).not.toHaveBeenCalled();

    const legacyResponse = await request(app)
      .get('/uploads/profile/legacy-id')
      .expect(200);

    expect(legacyResponse.body.url).toBe('https://drive.example.com/view/legacy-id');
    expect(mockedGoogle.getPublicViewUrl).toHaveBeenCalledWith('legacy-id');
  });
});
