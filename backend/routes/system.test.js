const request = require('supertest');
const express = require('express');

jest.mock('../middleware/auth', () => ({
  authenticateToken: jest.fn((req, res, next) => {
    req.user = { id: 1, role: 'admin' };
    next();
  }),
}));

const { authenticateToken } = require('../middleware/auth');

jest.mock('../config/database', () => ({
  executeQuery: jest.fn(),
}));

const { executeQuery } = require('../config/database');

jest.mock('../services/userSettingsService', () => ({
  DEFAULT_NOTIFICATION_SETTINGS: {
    emailNotifications: true,
    announcementAlerts: true,
    attendanceReminders: true,
    gradeUpdates: true,
  },
  MIN_SESSION_TIMEOUT_MINUTES: 5,
  MAX_SESSION_TIMEOUT_MINUTES: 240,
  SECURITY_ROLES: new Set(['admin', 'hod', 'professor']),
  normalizeRole: (role) => String(role || '').toLowerCase(),
  getNotificationPreferences: jest.fn(),
  updateNotificationPreferences: jest.fn(),
  getSecurityPreferences: jest.fn(),
  updateSecurityPreferences: jest.fn(),
}));

const {
  getNotificationPreferences,
  updateNotificationPreferences,
  getSecurityPreferences,
  updateSecurityPreferences,
} = require('../services/userSettingsService');

const systemRouter = require('./system');

describe('system routes', () => {
  let app;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/system', systemRouter);
    executeQuery.mockReset();
    getNotificationPreferences.mockReset();
    updateNotificationPreferences.mockReset();
    getSecurityPreferences.mockReset();
    updateSecurityPreferences.mockReset();
    authenticateToken.mockImplementation((req, res, next) => {
      req.user = { id: 1, role: 'admin' };
      next();
    });
  });

  it('allows admin to download backup', async () => {
    executeQuery
      .mockResolvedValueOnce([[{ table_name: 'users' }]])
      .mockResolvedValueOnce([[{ id: 1, name: 'Test User' }]]);

    const response = await request(app).get('/system/backup').expect(200);

    expect(response.headers['content-disposition']).toContain('attachment; filename=');
    expect(response.body).toMatchObject({
      source: 'supabase-postgresql',
      tableCount: 1,
      totalRows: 1,
      rowCounts: { users: 1 },
      tables: { users: [{ id: 1, name: 'Test User' }] },
    });
  });

  it('rejects non-admin/hod users', async () => {
    authenticateToken.mockImplementation((req, res, next) => {
      req.user = { id: 10, role: 'student' };
      next();
    });

    await request(app).get('/system/backup').expect(403);
    expect(executeQuery).not.toHaveBeenCalled();
  });

  it('runs maintenance for admin', async () => {
    executeQuery
      .mockResolvedValueOnce([{ affectedRows: 3 }])
      .mockResolvedValueOnce([[{ table_name: 'users' }, { table_name: 'subjects' }]])
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([[]])
      .mockResolvedValueOnce([{}]) // create activity_logs table
      .mockResolvedValueOnce([{}]) // create index created_at
      .mockResolvedValueOnce([{}]) // create index action
      .mockResolvedValueOnce([{}]); // insert activity log

    const response = await request(app).post('/system/maintenance').expect(200);

    expect(response.body).toMatchObject({
      message: 'System maintenance completed',
      summary: {
        expiredOtpCleared: 3,
        analyzedTables: 2,
      },
    });
  });

  it('rejects maintenance for non-admin/hod users', async () => {
    authenticateToken.mockImplementation((req, res, next) => {
      req.user = { id: 10, role: 'student' };
      next();
    });

    await request(app).post('/system/maintenance').expect(403);
    expect(executeQuery).not.toHaveBeenCalled();
  });

  it('returns notification preferences for user', async () => {
    getNotificationPreferences.mockResolvedValue({
      emailNotifications: false,
      announcementAlerts: true,
      attendanceReminders: false,
      gradeUpdates: true,
    });

    const response = await request(app).get('/system/notification-preferences').expect(200);
    expect(response.body).toEqual({
      emailNotifications: false,
      announcementAlerts: true,
      attendanceReminders: false,
      gradeUpdates: true,
    });
  });

  it('creates default notification preferences when not found', async () => {
    getNotificationPreferences.mockResolvedValue({
      emailNotifications: true,
      announcementAlerts: true,
      attendanceReminders: true,
      gradeUpdates: true,
    });

    const response = await request(app).get('/system/notification-preferences').expect(200);
    expect(response.body).toEqual({
      emailNotifications: true,
      announcementAlerts: true,
      attendanceReminders: true,
      gradeUpdates: true,
    });
  });

  it('updates notification preferences', async () => {
    updateNotificationPreferences.mockResolvedValue({
      emailNotifications: false,
      announcementAlerts: true,
      attendanceReminders: false,
      gradeUpdates: true,
    });

    const response = await request(app)
      .put('/system/notification-preferences')
      .send({ emailNotifications: false, attendanceReminders: false })
      .expect(200);

    expect(response.body).toMatchObject({
      message: 'Notification preferences saved',
      preferences: {
        emailNotifications: false,
        announcementAlerts: true,
        attendanceReminders: false,
        gradeUpdates: true,
      },
    });
  });

  it('rejects invalid notification preferences payload', async () => {
    await request(app)
      .put('/system/notification-preferences')
      .send({ emailNotifications: 'yes' })
      .expect(400);
  });

  it('returns security preferences for admin', async () => {
    getSecurityPreferences.mockResolvedValue({
      twoFactorAuth: true,
      sessionTimeout: 45,
      loginAlerts: true,
    });

    const response = await request(app).get('/system/security-preferences').expect(200);
    expect(response.body).toEqual({
      twoFactorAuth: true,
      sessionTimeout: 45,
      loginAlerts: true,
    });
  });

  it('rejects security preferences for student', async () => {
    authenticateToken.mockImplementation((req, res, next) => {
      req.user = { id: 10, role: 'student' };
      next();
    });

    await request(app).get('/system/security-preferences').expect(403);
    expect(getSecurityPreferences).not.toHaveBeenCalled();
  });

  it('updates security preferences for professor', async () => {
    authenticateToken.mockImplementation((req, res, next) => {
      req.user = { id: 42, role: 'professor' };
      next();
    });

    updateSecurityPreferences.mockResolvedValue({
      twoFactorAuth: false,
      sessionTimeout: 60,
      loginAlerts: true,
    });

    const response = await request(app)
      .put('/system/security-preferences')
      .send({ twoFactorAuth: true, sessionTimeout: 60, loginAlerts: true })
      .expect(200);

    expect(updateSecurityPreferences).toHaveBeenCalledWith(42, 'professor', {
      twoFactorAuth: true,
      sessionTimeout: 60,
      loginAlerts: true,
    });
    expect(response.body).toEqual({
      message: 'Security preferences saved',
      preferences: {
        twoFactorAuth: false,
        sessionTimeout: 60,
        loginAlerts: true,
      },
    });
  });

  it('exports student own data as pdf', async () => {
    authenticateToken.mockImplementation((req, res, next) => {
      req.user = { id: 12, role: 'student' };
      next();
    });

    executeQuery
      .mockResolvedValueOnce([[{
        id: 12,
        name: 'Student One',
        email: 'r230001@example.com',
        department: 'ECE',
        year: 2,
        semester: 1,
        section: 'A',
        roll_number: '1',
      }]])
      .mockResolvedValueOnce([[{
        subject_code: '23EC1201',
        subject_name: 'Signals',
        present_count: 10,
        total_count: 12,
      }]])
      .mockResolvedValueOnce([[{
        subject_code: '23EC1201',
        subject_name: 'Signals',
        type: 'mid1',
        marks: 18,
        max_marks: 20,
        date: '2026-02-01',
      }]])
      .mockResolvedValueOnce([[{
        company: 'Hexmon',
        role: 'Intern',
        start_date: '2026-01-01',
        end_date: '2026-03-01',
        location: 'Remote',
        mode: 'remote',
        status: 'approved',
        approved_at: '2026-01-02T10:00:00.000Z',
      }]])
      .mockResolvedValueOnce([[{
        activity_name: 'Hackathon',
        start_date: '2026-02-10',
        end_date: '2026-02-12',
        status: 'approved',
        approved_at: '2026-02-05T10:00:00.000Z',
      }]]);

    const response = await request(app).get('/system/export-data').expect(200);
    expect(response.headers['content-type']).toContain('application/pdf');
    expect(response.headers['content-disposition']).toContain('student_data_export_12_');
    expect(response.body.length).toBeGreaterThan(100);
  });

  it('exports all student data as pdf for admin', async () => {
    authenticateToken.mockImplementation((req, res, next) => {
      req.user = { id: 1, role: 'admin' };
      next();
    });

    executeQuery
      .mockResolvedValueOnce([[{ total_students: 1 }]])
      .mockResolvedValueOnce([[{
        student_name: 'Student One',
        student_email: 'r230001@example.com',
        roll_number: '1',
        year: 2,
        section: 'A',
        subject_code: '23EC1201',
        subject_name: 'Signals',
        present_count: 10,
        total_count: 12,
      }]])
      .mockResolvedValueOnce([[{
        student_name: 'Student One',
        student_email: 'r230001@example.com',
        roll_number: '1',
        year: 2,
        section: 'A',
        subject_code: '23EC1201',
        subject_name: 'Signals',
        type: 'mid1',
        marks: 18,
        max_marks: 20,
        date: '2026-02-01',
      }]])
      .mockResolvedValueOnce([[{
        student_name: 'Student One',
        student_email: 'r230001@example.com',
        roll_number: '1',
        year: 2,
        section: 'A',
        company: 'Hexmon',
        role: 'Intern',
        start_date: '2026-01-01',
        end_date: '2026-03-01',
        location: 'Remote',
        mode: 'remote',
        status: 'approved',
        approved_at: '2026-01-02T10:00:00.000Z',
      }]])
      .mockResolvedValueOnce([[{
        student_name: 'Student One',
        student_email: 'r230001@example.com',
        roll_number: '1',
        year: 2,
        section: 'A',
        activity_name: 'Hackathon',
        start_date: '2026-02-10',
        end_date: '2026-02-12',
        status: 'approved',
        approved_at: '2026-02-05T10:00:00.000Z',
      }]]);

    const response = await request(app).get('/system/export-data').expect(200);
    expect(response.headers['content-type']).toContain('application/pdf');
    expect(response.headers['content-disposition']).toContain('department_data_export_');
    expect(response.body.length).toBeGreaterThan(100);
  });

  it('rejects export data for professor', async () => {
    authenticateToken.mockImplementation((req, res, next) => {
      req.user = { id: 8, role: 'professor' };
      next();
    });

    await request(app).get('/system/export-data').expect(403);
    expect(executeQuery).not.toHaveBeenCalled();
  });
});
