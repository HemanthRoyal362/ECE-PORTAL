const request = require('supertest');
const express = require('express');

jest.mock('../middleware/auth', () => ({
  authenticateToken: jest.fn((req, res, next) => {
    req.user = { id: '42' };
    next();
  }),
}));

const { authenticateToken } = require('../middleware/auth');

jest.mock('../config/database', () => ({
  executeQuery: jest.fn(),
  connectDB: jest.fn(),
}));

const { executeQuery } = require('../config/database');

const marksRouter = require('./marks');

describe('marks bulk entry', () => {
  let app;
  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/marks', marksRouter);
    executeQuery.mockReset();
    authenticateToken.mockImplementation((req, res, next) => {
      req.user = { id: '42' };
      next();
    });
  });

  it('uses numeric entered_by from req.user.id', async () => {
    executeQuery.mockImplementation((sql) => {
      if (sql.startsWith('SELECT id, name, roll_number, email FROM users')) {
        return Promise.resolve([[{ id: 1, name: 'Student One', roll_number: 'R1', email: 'r1@example.com' }]]);
      }
      if (sql.startsWith('SELECT id, name, code FROM subjects')) {
        return Promise.resolve([[{ id: 2, name: 'Math', code: 'MATH101' }]]);
      }
      if (sql.includes('FROM InternalMarks')) {
        return Promise.resolve([[]]);
      }
      if (sql.includes('INSERT INTO InternalMarks')) {
        return Promise.resolve([{}]);
      }
      if (sql.includes('INSERT INTO activity_logs')) {
        return Promise.resolve([{}]);
      }
      if (sql.includes('CREATE TABLE IF NOT EXISTS activity_logs')) {
        return Promise.resolve([{}]);
      }
      if (sql.includes('CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at')) {
        return Promise.resolve([{}]);
      }
      if (sql.includes('CREATE INDEX IF NOT EXISTS idx_activity_logs_action')) {
        return Promise.resolve([{}]);
      }
      return Promise.resolve([[]]);
    });

    const payload = {
      type: 'internal',
      date: '2024-01-01',
      marksData: [
        {
          rollNumber: 'R1',
          section: 'A',
          year: 1,
          semester: 1,
          subject: 'Math',
          maxMarks: 100,
          marks: 95,
        },
      ],
    };

    await request(app).post('/marks/bulk').send(payload).expect(200);

    expect(executeQuery).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO InternalMarks'),
      [1, 2, 'internal', 95, 100, '2024-01-01', 42]
    );
  });

  it('returns 400 for invalid user ID', async () => {
    authenticateToken.mockImplementation((req, res, next) => {
      req.user = { id: 'abc' };
      next();
    });

    const payload = {
      type: 'internal',
      date: '2024-01-01',
      marksData: []
    };

    await request(app).post('/marks/bulk').send(payload).expect(400);
    expect(executeQuery).not.toHaveBeenCalled();
  });

  it('returns 400 for invalid marks', async () => {
    const payload = {
      type: 'internal',
      date: '2024-01-01',
      marksData: [
        {
          rollNumber: 'R1',
          section: 'A',
          subject: 'Math',
          maxMarks: 100,
          marks: 'NaN',
        },
      ],
    };

    await request(app).post('/marks/bulk').send(payload).expect(400);
    expect(executeQuery).not.toHaveBeenCalled();
  });

  it('updates existing record when same mark imported twice', async () => {
    const marksDb = [];
    executeQuery.mockImplementation((sql, params) => {
      if (sql.startsWith('SELECT id, name, roll_number, email FROM users')) {
        return Promise.resolve([[{ id: 1, name: 'Student One', roll_number: 'R1', email: 'r1@example.com' }]]);
      }
      if (sql.startsWith('SELECT id, name, code FROM subjects')) {
        return Promise.resolve([[{ id: 2, name: 'Math', code: 'MATH101' }]]);
      }
      if (sql.includes('FROM InternalMarks')) {
        const [studentId, subjectId, type] = params;
        const existing = marksDb.find(
          m => m.student_id === studentId && m.subject_id === subjectId && m.type === type
        );
        if (!existing) return Promise.resolve([[]]);
        return Promise.resolve([[{
          marks: existing.marks,
          max_marks: existing.max_marks,
          date: existing.date,
        }]]);
      }
      if (sql.startsWith('INSERT INTO InternalMarks')) {
        const [studentId, subjectId, type, marks, maxMarks, date] = params;
        const existing = marksDb.find(
          m => m.student_id === studentId && m.subject_id === subjectId && m.type === type
        );
        if (existing) {
          existing.marks = marks;
          existing.max_marks = maxMarks;
          existing.date = date;
        } else {
          marksDb.push({
            student_id: studentId,
            subject_id: subjectId,
            type,
            marks,
            max_marks: maxMarks,
            date,
          });
        }
        return Promise.resolve([{}]);
      }
      if (sql.includes('CREATE TABLE IF NOT EXISTS activity_logs')) {
        return Promise.resolve([{}]);
      }
      if (sql.includes('CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at')) {
        return Promise.resolve([{}]);
      }
      if (sql.includes('CREATE INDEX IF NOT EXISTS idx_activity_logs_action')) {
        return Promise.resolve([{}]);
      }
      if (sql.includes('INSERT INTO activity_logs')) {
        return Promise.resolve([{}]);
      }
      return Promise.resolve([[]]);
    });

    const payload = {
      type: 'internal',
      date: '2024-01-01',
      marksData: [
        {
          rollNumber: 'R1',
          section: 'A',
          year: 1,
          subject: 'Math',
          maxMarks: 100,
          marks: 90,
        },
      ],
    };

    await request(app).post('/marks/bulk').send(payload).expect(200);
    expect(marksDb).toHaveLength(1);
    expect(marksDb[0].marks).toBe(90);

    const payload2 = {
      ...payload,
      marksData: [
        {
          rollNumber: 'R1',
          section: 'A',
          year: 1,
          subject: 'Math',
          maxMarks: 100,
          marks: 95,
        },
      ],
    };

    await request(app).post('/marks/bulk').send(payload2).expect(200);
    expect(marksDb).toHaveLength(1);
    expect(marksDb[0].marks).toBe(95);

    const insertCalls = executeQuery.mock.calls.filter(([sql]) =>
      sql.includes('INSERT INTO InternalMarks')
    );
    insertCalls.forEach(([sql]) => {
      expect(sql).toContain('ON DUPLICATE KEY UPDATE');
    });
  });
});
