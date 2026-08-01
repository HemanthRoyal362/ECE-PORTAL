const request = require('supertest');
const express = require('express');

const previousServeLocal = process.env.SERVE_LOCAL_UPLOADS;
const previousApiBaseUrl = process.env.API_BASE_URL;
process.env.SERVE_LOCAL_UPLOADS = 'true';
process.env.API_BASE_URL = 'https://api.example.com/api';

// Mock authentication middleware
jest.mock('../middleware/auth', () => ({
  authenticateToken: (req, _res, next) => {
    req.user = { id: 1, role: 'professor' };
    next();
  },
}));

// Mock database helper
const mockExecuteQuery = jest.fn();
jest.mock('../config/database', () => ({
  executeQuery: mockExecuteQuery,
  connectDB: jest.fn(),
}));

jest.mock('../services/googleDrive', () => ({
  getPublicViewUrl: jest
    .fn()
    .mockImplementation(id => `https://drive.google.com/uc?export=view&id=${id}`),
}));

const professorsRouter = require('./professors');

describe('PUT /professors/:id/profile', () => {
  let app;
  let updated;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/professors', professorsRouter);

    mockExecuteQuery.mockReset();
    updated = {
      name: 'Prof',
      email: 'prof@example.com',
      phone: '123',
      profile_image: 'profile/img.jpg',
      address: 'addr',
      blood_group: 'O+',
      date_of_birth: '1990-01-01',
    };
    mockExecuteQuery.mockImplementation((query, params) => {
      if (query.startsWith('UPDATE')) {
        [
          updated.phone,
          updated.profile_image,
          updated.name,
          updated.email,
          updated.address,
          updated.blood_group,
          updated.date_of_birth,
        ] = params;
        return Promise.resolve([{ affectedRows: 1 }]);
      }
      return Promise.resolve([
        [
          {
            id: 1,
            name: updated.name,
            email: updated.email,
            department: null,
            phone: updated.phone,
            profile_image: updated.profile_image,
            address: updated.address,
            blood_group: updated.blood_group,
            date_of_birth: updated.date_of_birth,
          },
        ],
      ]);
    });
  });

  it('updates allowed fields without SQL errors', async () => {
    const payload = {
      phone: '123',
      profileImage: 'profile/img.jpg',
      name: 'New Prof',
      email: 'new@example.com',
      address: 'New Address',
      bloodGroup: 'A+',
      dateOfBirth: '2000-01-01',
      bio: 'ignored',
      officeHours: 'ignored',
    };

    const res = await request(app)
      .put('/professors/1/profile')
      .send(payload)
      .expect(200);

    expect(res.body).toEqual({
      id: 1,
      name: 'New Prof',
      email: 'new@example.com',
      department: null,
      phone: '123',
      profileImage: 'https://api.example.com/uploads/profile/img.jpg',
      address: 'New Address',
      bloodGroup: 'A+',
      dateOfBirth: '2000-01-01',
    });

    const updateCall = mockExecuteQuery.mock.calls[0];
    expect(updateCall[0]).toMatch(/UPDATE users SET/);
    expect(updateCall[0]).not.toMatch(/office_hours|bio/);
    expect(updateCall[0]).toMatch(/name = \?|email = \?/);
    expect(updateCall[0]).toMatch(/address = \?/);
    expect(updateCall[0]).toMatch(/blood_group = \?/);
    expect(updateCall[0]).toMatch(/date_of_birth = \?/);
    expect(updateCall[1]).toEqual([
      '123',
      'profile/img.jpg',
      'New Prof',
      'new@example.com',
      'New Address',
      'A+',
      '2000-01-01',
      1,
    ]);
  });

  it('normalizes Google Drive share URLs when returning profile data', async () => {
    const shareUrl =
      'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing';
    updated.profile_image = shareUrl;

    const res = await request(app).get('/professors/1/profile').expect(200);

    expect(res.body.profileImage).toBe(
      'https://drive.google.com/uc?export=view&id=1AbCdEfGhIjKlMnOp',
    );
  });

  it('rejects invalid dateOfBirth', async () => {
    const res = await request(app)
      .put('/professors/1/profile')
      .send({ dateOfBirth: 'invalid-date' })
      .expect(400);

    expect(res.body).toEqual({ error: 'Invalid dateOfBirth' });
    expect(mockExecuteQuery).not.toHaveBeenCalled();
  });

  afterAll(() => {
    if (previousServeLocal === undefined) {
      delete process.env.SERVE_LOCAL_UPLOADS;
    } else {
      process.env.SERVE_LOCAL_UPLOADS = previousServeLocal;
    }

    if (previousApiBaseUrl === undefined) {
      delete process.env.API_BASE_URL;
    } else {
      process.env.API_BASE_URL = previousApiBaseUrl;
    }
  });
});
