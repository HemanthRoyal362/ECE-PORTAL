const request = require('supertest');
const express = require('express');

jest.mock('../middleware/auth', () => ({
  authenticateToken: jest.fn((req, res, next) => {
    req.user = { id: '1' };
    next();
  })
}));

jest.mock('../config/database', () => ({
  executeQuery: jest.fn(),
  connectDB: jest.fn()
}));

jest.mock('../utils/images', () => ({
  resolveProfileImage: jest.fn(() => Promise.resolve(null))
}));

const { executeQuery } = require('../config/database');
const studentsRouter = require('./students');

describe('GET /students/:id/subjects', () => {
  let app;
  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/students', studentsRouter);
    executeQuery.mockReset();
  });

  it('scales best two mid marks to 40', async () => {
    executeQuery.mockResolvedValueOnce([
      [
        {
          id: 1,
          name: 'Math',
          code: 'M1',
          credits: 3,
          type: 'core',
          mid1: 25,
          mid2: 30,
          mid3: 20,
          mid1Max: 30,
          mid2Max: 30,
          mid3Max: 30,
          total_classes: 0,
          attended_classes: 0
        }
      ]
    ]);
    executeQuery.mockResolvedValueOnce([[]]);

    const res = await request(app).get('/students/1/subjects');
    expect(res.status).toBe(200);
    expect(res.body[0]).toMatchObject({
      mid1: 25,
      mid2: 30,
      mid3: 20,
      internal: 37,
      internalTotal: 40
    });
  });

  it('defaults missing mid max marks to 20', async () => {
    executeQuery.mockResolvedValueOnce([
      [
        {
          id: 1,
          name: 'Science',
          code: 'S1',
          credits: 3,
          type: 'core',
          mid1: 15,
          mid2: 10,
          mid3: 0,
          mid1Max: null,
          mid2Max: null,
          mid3Max: null,
          total_classes: 0,
          attended_classes: 0
        }
      ]
    ]);
    executeQuery.mockResolvedValueOnce([[]]);

    const res = await request(app).get('/students/1/subjects');
    expect(res.status).toBe(200);
    expect(res.body[0]).toMatchObject({
      mid1: 15,
      mid2: 10,
      mid3: 0,
      internal: 25,
      internalTotal: 40
    });
  });

  it('reflects attendance recorded after the summary coverage', async () => {
    executeQuery
      .mockResolvedValueOnce([
        [
          {
            id: 1,
            name: 'Math',
            code: 'M1',
            credits: 3,
            type: 'core',
            mid1: 20,
            mid2: 18,
            mid3: 17,
            mid1Max: 20,
            mid2Max: 20,
            mid3Max: 20,
            total_classes: 0,
            attended_classes: 0
          }
        ]
      ])
      .mockResolvedValueOnce([
        [
          {
            student_id: 1,
            student_name: 'John Doe',
            roll_number: 'R1',
            email: 'john@example.com',
            subject_id: 1,
            subject_code: 'M1',
            subject_name: 'Math',
            total_classes: 5,
            attended_classes: 4,
            incremental_total_classes: 2,
            incremental_attended_classes: 1,
            attendance_percentage: null,
            reporting_period_start: '2024-01-01',
            reporting_period_end: '2024-06-01'
          }
        ]
      ]);

    const res = await request(app).get('/students/1/subjects');

    expect(res.status).toBe(200);
    expect(res.body[0]).toMatchObject({
      id: '1',
      code: 'M1',
      attendance: 71
    });
  });
});
