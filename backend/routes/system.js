const express = require('express');
const PDFDocument = require('pdfkit');
const { executeQuery } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const { insertActivityLogs } = require('../utils/activityLogs');
const { getIdNumberFromEmail } = require('../utils/idNumber');
const {
  DEFAULT_NOTIFICATION_SETTINGS,
  MIN_SESSION_TIMEOUT_MINUTES,
  MAX_SESSION_TIMEOUT_MINUTES,
  SECURITY_ROLES,
  normalizeRole,
  getNotificationPreferences,
  updateNotificationPreferences,
  getSecurityPreferences,
  updateSecurityPreferences,
} = require('../services/userSettingsService');

const router = express.Router();

const ALLOWED_BACKUP_ROLES = new Set(['admin', 'hod']);
const NOTIFICATION_KEYS = Object.keys(DEFAULT_NOTIFICATION_SETTINGS);
const SECURITY_KEYS = ['twoFactorAuth', 'sessionTimeout', 'loginAlerts'];

const quoteIdentifier = (value) => `"${String(value).replace(/"/g, '""')}"`;
const isAllowedSystemRole = (role) => ALLOWED_BACKUP_ROLES.has(String(role || '').toLowerCase());

const toSafeCell = (value) => {
  if (value === null || value === undefined || value === '') return '-';
  return String(value).replace(/\s+/g, ' ').trim();
};

const formatDate = (value) => {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const year = parsed.getFullYear();
  return `${day}-${month}-${year}`;
};

const formatDateTime = (value) => {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
};

const addSectionTitle = (doc, title) => {
  doc.moveDown(0.5);
  doc.font('Helvetica-Bold').fontSize(12).text(title);
  doc.moveDown(0.25);
};

const getColumnWeight = (header) => {
  const normalized = String(header || '').toLowerCase();
  if (normalized.includes('student') || normalized.includes('subject') || normalized.includes('company')) return 2.4;
  if (normalized.includes('activity') || normalized.includes('location') || normalized.includes('role')) return 2.1;
  if (normalized.includes('approved') || normalized.includes('date') || normalized.includes('start') || normalized.includes('end')) return 1.7;
  if (normalized.includes('percentage')) return 1.4;
  if (normalized.includes('status')) return 1.3;
  return 1;
};

const fitTableToPage = (doc, widths) => {
  const availableWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const totalWidth = widths.reduce((sum, value) => sum + value, 0);
  if (totalWidth <= availableWidth) return widths;

  const scale = availableWidth / totalWidth;
  return widths.map((width) => Math.max(40, width * scale));
};

const computeColumnWidths = (doc, headers) => {
  const availableWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const weights = headers.map(getColumnWeight);
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  const widths = weights.map((weight) => (availableWidth * weight) / totalWeight);
  return fitTableToPage(doc, widths);
};

const getRowHeight = (doc, values, widths, options = {}) => {
  const font = options.font || 'Helvetica';
  const fontSize = options.fontSize || 8;
  const paddingY = options.paddingY || 5;
  const paddingX = options.paddingX || 4;

  doc.font(font).fontSize(fontSize);

  let maxHeight = 0;
  for (let index = 0; index < values.length; index += 1) {
    const text = toSafeCell(values[index]);
    const width = Math.max(8, widths[index] - (paddingX * 2));
    const textHeight = doc.heightOfString(text, {
      width,
      align: 'left',
    });
    maxHeight = Math.max(maxHeight, textHeight);
  }

  return maxHeight + (paddingY * 2);
};

const drawRow = (doc, values, widths, startY, options = {}) => {
  const font = options.font || 'Helvetica';
  const fontSize = options.fontSize || 8;
  const paddingY = options.paddingY || 5;
  const paddingX = options.paddingX || 4;
  const isHeader = Boolean(options.isHeader);
  const rowHeight = options.rowHeight || getRowHeight(doc, values, widths, options);

  let x = doc.page.margins.left;

  if (isHeader) {
    doc.save();
    doc.rect(x, startY, widths.reduce((sum, width) => sum + width, 0), rowHeight).fill('#f1f5f9');
    doc.restore();
  }

  for (let index = 0; index < values.length; index += 1) {
    const width = widths[index];
    const text = toSafeCell(values[index]);

    doc.rect(x, startY, width, rowHeight).stroke('#cbd5e1');
    doc.font(isHeader ? 'Helvetica-Bold' : font).fontSize(fontSize).fillColor('#111827').text(text, x + paddingX, startY + paddingY, {
      width: Math.max(8, width - (paddingX * 2)),
      align: 'left',
    });

    x += width;
  }

  return rowHeight;
};

const addTable = (doc, headers, rows) => {
  if (!Array.isArray(headers) || headers.length === 0) {
    doc.font('Helvetica').fontSize(9).text('No columns available.');
    return;
  }

  if (!rows.length) {
    doc.font('Helvetica').fontSize(9).text('No records found.');
    return;
  }

  const widths = computeColumnWidths(doc, headers);
  const bottomLimit = doc.page.height - doc.page.margins.bottom;
  const baseOptions = { font: 'Helvetica', fontSize: 8, paddingX: 4, paddingY: 5 };

  const drawHeaderAtCurrentY = () => {
    const headerHeight = getRowHeight(doc, headers, widths, {
      ...baseOptions,
      font: 'Helvetica-Bold',
      fontSize: 8,
    });

    if (doc.y + headerHeight > bottomLimit) {
      doc.addPage();
    }

    const drawnHeight = drawRow(doc, headers, widths, doc.y, {
      ...baseOptions,
      isHeader: true,
      rowHeight: headerHeight,
    });

    doc.y += drawnHeight;
  };

  drawHeaderAtCurrentY();

  for (const row of rows) {
    const normalizedRow = headers.map((_, index) => row[index]);
    const rowHeight = getRowHeight(doc, normalizedRow, widths, baseOptions);

    if (doc.y + rowHeight > bottomLimit) {
      doc.addPage();
      drawHeaderAtCurrentY();
    }

    const drawnHeight = drawRow(doc, normalizedRow, widths, doc.y, {
      ...baseOptions,
      rowHeight,
    });
    doc.y += drawnHeight;
  }

  doc.moveDown(0.4);
};

const buildPdfBuffer = async ({ title, generatedFor, sections }) => new Promise((resolve, reject) => {
  const hasWideTable = (sections || []).some((section) => (section?.headers?.length || 0) > 6);
  const doc = new PDFDocument({
    size: 'A4',
    layout: hasWideTable ? 'landscape' : 'portrait',
    margin: 28,
  });
  const chunks = [];

  doc.on('data', (chunk) => chunks.push(chunk));
  doc.on('end', () => resolve(Buffer.concat(chunks)));
  doc.on('error', reject);

  doc.font('Helvetica-Bold').fontSize(16).text('ECE RKV', { align: 'center' });
  doc.font('Helvetica-Bold').fontSize(13).text(title, { align: 'center' });
  doc.moveDown(0.3);
  doc.font('Helvetica').fontSize(9).text(`Generated for: ${generatedFor}`);
  doc.font('Helvetica').fontSize(9).text(`Generated at: ${formatDateTime(new Date())}`);

  for (const section of sections) {
    addSectionTitle(doc, section.title);

    if (section.meta && section.meta.length) {
      doc.font('Helvetica').fontSize(9).text(section.meta.join(' | '));
      doc.moveDown(0.2);
    }

    if (section.headers && section.rows) {
      addTable(doc, section.headers, section.rows);
    }
  }

  doc.end();
});

const fetchStudentExportSections = async (studentId) => {
  const [studentRows] = await executeQuery(
    `SELECT id, name, email, department, year, semester, section, roll_number
     FROM users
     WHERE id = ? AND role = 'student'`,
    [studentId]
  );

  const student = studentRows?.[0];
  if (!student) {
    return { error: 'Student not found' };
  }

  const [attendanceRows] = await executeQuery(
    `SELECT
      s.code AS subject_code,
      s.name AS subject_name,
      SUM(CASE WHEN (a.present)::text IN ('1', 't', 'true') THEN 1 ELSE 0 END) AS present_count,
      COUNT(*) AS total_count
     FROM attendance a
     JOIN subjects s ON s.id = a.subject_id
     WHERE a.student_id = ?
     GROUP BY s.code, s.name
     ORDER BY s.code`,
    [studentId]
  );

  const [markRows] = await executeQuery(
    `SELECT
      s.code AS subject_code,
      s.name AS subject_name,
      im.type,
      im.marks,
      im.max_marks,
      im.date
     FROM "InternalMarks" im
     JOIN subjects s ON s.id = im.subject_id
     WHERE im.student_id = ?
     ORDER BY im.date DESC, s.code`,
    [studentId]
  );

  const [internshipRows] = await executeQuery(
    `SELECT company, role, start_date, end_date, location, mode, status, approved_at
     FROM internships
     WHERE student_id = ?
     ORDER BY created_at DESC`,
    [studentId]
  );

  const [extracurricularRows] = await executeQuery(
    `SELECT activity_name, start_date, end_date, status, approved_at
     FROM extracurricular_activities
     WHERE student_id = ?
     ORDER BY created_at DESC`,
    [studentId]
  );

  const [medicalLeaveRows] = await executeQuery(
    `SELECT leave_reason, start_date, end_date, status, approved_at
     FROM medical_leaves
     WHERE student_id = ?
     ORDER BY created_at DESC`,
    [studentId]
  );

  return {
    generatedFor: `${student.name} (${student.email})`,
    sections: [
      {
        title: 'Student Profile',
        headers: ['Name', 'ID Number', 'Roll No', 'Dept', 'Year', 'Sem', 'Section'],
        rows: [[
          student.name,
          getIdNumberFromEmail(student.email),
          student.roll_number,
          student.department,
          student.year,
          student.semester,
          student.section,
        ]],
      },
      {
        title: 'Attendance Summary',
        headers: ['Subject Code', 'Subject Name', 'Present', 'Total', 'Percentage'],
        rows: (attendanceRows || []).map((row) => {
          const present = Number(row.present_count || 0);
          const total = Number(row.total_count || 0);
          const percentage = total > 0 ? `${((present / total) * 100).toFixed(2)}%` : '0.00%';
          return [row.subject_code, row.subject_name, present, total, percentage];
        }),
      },
      {
        title: 'Marks (Internal)',
        headers: ['Subject Code', 'Subject Name', 'Type', 'Marks', 'Max', 'Date'],
        rows: (markRows || []).map((row) => [
          row.subject_code,
          row.subject_name,
          String(row.type || '').toUpperCase(),
          row.marks,
          row.max_marks,
          formatDate(row.date),
        ]),
      },
      {
        title: 'Internships',
        headers: ['Company', 'Role', 'Start', 'End', 'Location', 'Mode', 'Status', 'Approved At'],
        rows: (internshipRows || []).map((row) => [
          row.company,
          row.role,
          formatDate(row.start_date),
          formatDate(row.end_date),
          row.location,
          row.mode,
          row.status,
          formatDateTime(row.approved_at),
        ]),
      },
      {
        title: 'Extra Circular Activities',
        headers: ['Activity', 'Start', 'End', 'Status', 'Approved At'],
        rows: (extracurricularRows || []).map((row) => [
          row.activity_name,
          formatDate(row.start_date),
          formatDate(row.end_date),
          row.status,
          formatDateTime(row.approved_at),
        ]),
      },
      {
        title: 'Medical Leaves',
        headers: ['Reason', 'Start', 'End', 'Status', 'Approved At'],
        rows: (medicalLeaveRows || []).map((row) => [
          row.leave_reason,
          formatDate(row.start_date),
          formatDate(row.end_date),
          row.status,
          formatDateTime(row.approved_at),
        ]),
      },
    ],
  };
};

const fetchAdminExportSections = async () => {
  const [summaryRows] = await executeQuery(
    `SELECT COUNT(*) AS total_students FROM users WHERE role = 'student'`
  );

  const [attendanceRows] = await executeQuery(
    `SELECT
      u.name AS student_name,
      u.email AS student_email,
      u.roll_number,
      u.year,
      u.section,
      s.code AS subject_code,
      s.name AS subject_name,
      SUM(CASE WHEN (a.present)::text IN ('1', 't', 'true') THEN 1 ELSE 0 END) AS present_count,
      COUNT(*) AS total_count
     FROM attendance a
     JOIN users u ON u.id = a.student_id
     JOIN subjects s ON s.id = a.subject_id
     WHERE u.role = 'student'
     GROUP BY u.name, u.email, u.roll_number, u.year, u.section, s.code, s.name
     ORDER BY u.year, u.section, u.roll_number, s.code`
  );

  const [markRows] = await executeQuery(
    `SELECT
      u.name AS student_name,
      u.email AS student_email,
      u.roll_number,
      u.year,
      u.section,
      s.code AS subject_code,
      s.name AS subject_name,
      im.type,
      im.marks,
      im.max_marks,
      im.date
     FROM "InternalMarks" im
     JOIN users u ON u.id = im.student_id
     JOIN subjects s ON s.id = im.subject_id
     WHERE u.role = 'student'
     ORDER BY im.date DESC, u.year, u.section, u.roll_number, s.code`
  );

  const [internshipRows] = await executeQuery(
    `SELECT
      u.name AS student_name,
      u.email AS student_email,
      u.roll_number,
      u.year,
      u.section,
      i.company,
      i.role,
      i.start_date,
      i.end_date,
      i.location,
      i.mode,
      i.status,
      i.approved_at
     FROM internships i
     JOIN users u ON u.id = i.student_id
     ORDER BY u.year, u.section, u.roll_number, i.created_at DESC`
  );

  const [extracurricularRows] = await executeQuery(
    `SELECT
      u.name AS student_name,
      u.email AS student_email,
      u.roll_number,
      u.year,
      u.section,
      e.activity_name,
      e.start_date,
      e.end_date,
      e.status,
      e.approved_at
     FROM extracurricular_activities e
     JOIN users u ON u.id = e.student_id
     ORDER BY u.year, u.section, u.roll_number, e.created_at DESC`
  );

  const [medicalLeaveRows] = await executeQuery(
    `SELECT
      u.name AS student_name,
      u.email AS student_email,
      u.roll_number,
      u.year,
      u.section,
      ml.leave_reason,
      ml.start_date,
      ml.end_date,
      ml.status,
      ml.approved_at
     FROM medical_leaves ml
     JOIN users u ON u.id = ml.student_id
     ORDER BY u.year, u.section, u.roll_number, ml.created_at DESC`
  );

  return {
    generatedFor: 'Admin/HOD - Department Export',
    sections: [
      {
        title: 'Summary',
        headers: ['Total Students'],
        rows: [[summaryRows?.[0]?.total_students || 0]],
      },
      {
        title: 'Attendance Summary (All Students)',
        headers: ['Student', 'ID', 'Roll', 'Year', 'Section', 'Subject', 'Present', 'Total', 'Percentage'],
        rows: (attendanceRows || []).map((row) => {
          const present = Number(row.present_count || 0);
          const total = Number(row.total_count || 0);
          const percentage = total > 0 ? `${((present / total) * 100).toFixed(2)}%` : '0.00%';
          return [
            row.student_name,
            getIdNumberFromEmail(row.student_email),
            row.roll_number,
            row.year,
            row.section,
            `${row.subject_code} (${row.subject_name})`,
            present,
            total,
            percentage,
          ];
        }),
      },
      {
        title: 'Marks (All Students)',
        headers: ['Student', 'ID', 'Roll', 'Year', 'Section', 'Subject', 'Type', 'Marks', 'Max', 'Date'],
        rows: (markRows || []).map((row) => [
          row.student_name,
          getIdNumberFromEmail(row.student_email),
          row.roll_number,
          row.year,
          row.section,
          `${row.subject_code} (${row.subject_name})`,
          String(row.type || '').toUpperCase(),
          row.marks,
          row.max_marks,
          formatDate(row.date),
        ]),
      },
      {
        title: 'Internships (All Students)',
        headers: ['Student', 'ID', 'Roll', 'Year', 'Section', 'Company', 'Role', 'Start', 'End', 'Location', 'Mode', 'Status', 'Approved At'],
        rows: (internshipRows || []).map((row) => [
          row.student_name,
          getIdNumberFromEmail(row.student_email),
          row.roll_number,
          row.year,
          row.section,
          row.company,
          row.role,
          formatDate(row.start_date),
          formatDate(row.end_date),
          row.location,
          row.mode,
          row.status,
          formatDateTime(row.approved_at),
        ]),
      },
      {
        title: 'Extra Circular Activities (All Students)',
        headers: ['Student', 'ID', 'Roll', 'Year', 'Section', 'Activity', 'Start', 'End', 'Status', 'Approved At'],
        rows: (extracurricularRows || []).map((row) => [
          row.student_name,
          getIdNumberFromEmail(row.student_email),
          row.roll_number,
          row.year,
          row.section,
          row.activity_name,
          formatDate(row.start_date),
          formatDate(row.end_date),
          row.status,
          formatDateTime(row.approved_at),
        ]),
      },
      {
        title: 'Medical Leaves (All Students)',
        headers: ['Student', 'ID', 'Roll', 'Year', 'Section', 'Reason', 'Start', 'End', 'Status', 'Approved At'],
        rows: (medicalLeaveRows || []).map((row) => [
          row.student_name,
          getIdNumberFromEmail(row.student_email),
          row.roll_number,
          row.year,
          row.section,
          row.leave_reason,
          formatDate(row.start_date),
          formatDate(row.end_date),
          row.status,
          formatDateTime(row.approved_at),
        ]),
      },
    ],
  };
};

router.get('/notification-preferences', authenticateToken, async (req, res, next) => {
  try {
    const userId = Number(req.user?.id);
    if (Number.isNaN(userId)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    const preferences = await getNotificationPreferences(userId);
    return res.json(preferences);
  } catch (error) {
    console.error('Notification preferences fetch error:', error);
    return next(error);
  }
});

router.put('/notification-preferences', authenticateToken, async (req, res, next) => {
  try {
    const userId = Number(req.user?.id);
    if (Number.isNaN(userId)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    const payload = req.body || {};
    const invalidKey = Object.keys(payload).find(
      (key) => !NOTIFICATION_KEYS.includes(key)
    );
    if (invalidKey) {
      return res.status(400).json({ error: `Unsupported field: ${invalidKey}` });
    }

    for (const key of NOTIFICATION_KEYS) {
      if (
        Object.prototype.hasOwnProperty.call(payload, key) &&
        typeof payload[key] !== 'boolean'
      ) {
        return res.status(400).json({ error: `${key} must be a boolean` });
      }
    }

    const nextPrefs = await updateNotificationPreferences(userId, payload);

    return res.json({
      message: 'Notification preferences saved',
      preferences: nextPrefs,
    });
  } catch (error) {
    console.error('Notification preferences update error:', error);
    return next(error);
  }
});

router.get('/security-preferences', authenticateToken, async (req, res, next) => {
  try {
    const userId = Number(req.user?.id);
    const role = normalizeRole(req.user?.role);

    if (Number.isNaN(userId)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }
    if (!SECURITY_ROLES.has(role)) {
      return res.status(403).json({ error: 'Security settings are available for admin, HOD, and professor only' });
    }

    const preferences = await getSecurityPreferences(userId, role);
    return res.json(preferences);
  } catch (error) {
    console.error('Security preferences fetch error:', error);
    return next(error);
  }
});

router.put('/security-preferences', authenticateToken, async (req, res, next) => {
  try {
    const userId = Number(req.user?.id);
    const role = normalizeRole(req.user?.role);
    if (Number.isNaN(userId)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }
    if (!SECURITY_ROLES.has(role)) {
      return res.status(403).json({ error: 'Security settings are available for admin, HOD, and professor only' });
    }

    const payload = req.body || {};
    const invalidKey = Object.keys(payload).find((key) => !SECURITY_KEYS.includes(key));
    if (invalidKey) {
      return res.status(400).json({ error: `Unsupported field: ${invalidKey}` });
    }

    if (
      Object.prototype.hasOwnProperty.call(payload, 'twoFactorAuth') &&
      typeof payload.twoFactorAuth !== 'boolean'
    ) {
      return res.status(400).json({ error: 'twoFactorAuth must be a boolean' });
    }

    if (
      Object.prototype.hasOwnProperty.call(payload, 'loginAlerts') &&
      typeof payload.loginAlerts !== 'boolean'
    ) {
      return res.status(400).json({ error: 'loginAlerts must be a boolean' });
    }

    if (Object.prototype.hasOwnProperty.call(payload, 'sessionTimeout')) {
      const parsed = Number.parseInt(String(payload.sessionTimeout), 10);
      if (!Number.isFinite(parsed)) {
        return res.status(400).json({ error: 'sessionTimeout must be a number' });
      }
      if (parsed < MIN_SESSION_TIMEOUT_MINUTES || parsed > MAX_SESSION_TIMEOUT_MINUTES) {
        return res.status(400).json({
          error: `sessionTimeout must be between ${MIN_SESSION_TIMEOUT_MINUTES} and ${MAX_SESSION_TIMEOUT_MINUTES} minutes`,
        });
      }
    }

    const preferences = await updateSecurityPreferences(userId, role, payload);
    return res.json({
      message: 'Security preferences saved',
      preferences,
    });
  } catch (error) {
    console.error('Security preferences update error:', error);
    return next(error);
  }
});

router.get('/export-data', authenticateToken, async (req, res, next) => {
  try {
    const userId = Number(req.user?.id);
    const role = String(req.user?.role || '').toLowerCase();
    if (Number.isNaN(userId)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    if (role !== 'student' && !isAllowedSystemRole(role)) {
      return res.status(403).json({
        error: 'Export is available for student (own data) and admin/HOD (all data) only',
      });
    }

    const exportPayload = role === 'student'
      ? await fetchStudentExportSections(userId)
      : await fetchAdminExportSections();

    if (exportPayload?.error) {
      return res.status(404).json({ error: exportPayload.error });
    }

    const title = role === 'student'
      ? 'Student Data Export'
      : 'Department Data Export (All Students)';

    const pdfBuffer = await buildPdfBuffer({
      title,
      generatedFor: exportPayload.generatedFor,
      sections: exportPayload.sections,
    });

    const fileName = role === 'student'
      ? `student_data_export_${userId}_${new Date().toISOString().slice(0, 10)}.pdf`
      : `department_data_export_${new Date().toISOString().slice(0, 10)}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.send(pdfBuffer);
  } catch (error) {
    console.error('Data export error:', error);
    return next(error);
  }
});

router.get('/backup', authenticateToken, async (req, res, next) => {
  try {
    const role = String(req.user?.role || '').toLowerCase();
    if (!isAllowedSystemRole(role)) {
      return res.status(403).json({ error: 'Only admin or HOD can create backups' });
    }

    const [tableRows] = await executeQuery(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
       ORDER BY table_name`
    );

    const backup = {
      generatedAt: new Date().toISOString(),
      source: 'supabase-postgresql',
      tableCount: tableRows.length,
      totalRows: 0,
      rowCounts: {},
      tables: {},
    };

    for (const row of tableRows) {
      const tableName = row.table_name;
      const [dataRows] = await executeQuery(`SELECT * FROM ${quoteIdentifier(tableName)}`);
      const rows = Array.isArray(dataRows) ? dataRows : [];
      backup.tables[tableName] = rows;
      backup.rowCounts[tableName] = rows.length;
      backup.totalRows += rows.length;
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `ece_portal_backup_${timestamp}.json`;

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(JSON.stringify(backup, null, 2));
  } catch (error) {
    console.error('System backup error:', error);
    next(error);
  }
});

router.post('/maintenance', authenticateToken, async (req, res, next) => {
  try {
    if (!isAllowedSystemRole(req.user?.role)) {
      return res.status(403).json({ error: 'Only admin or HOD can run maintenance' });
    }

    const startedAt = new Date();

    const [expiredOtpCleanup] = await executeQuery(
      `UPDATE users
       SET reset_otp = NULL, reset_expires = NULL
       WHERE reset_expires IS NOT NULL
         AND reset_expires < CURRENT_TIMESTAMP`
    );

    const [tableRows] = await executeQuery(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
       ORDER BY table_name`
    );

    let analyzedTables = 0;
    for (const row of tableRows) {
      const tableName = row.table_name;
      await executeQuery(`ANALYZE ${quoteIdentifier(tableName)}`);
      analyzedTables += 1;
    }

    const completedAt = new Date();
    const summary = {
      expiredOtpCleared: Number(expiredOtpCleanup?.affectedRows || 0),
      analyzedTables,
      durationMs: completedAt.getTime() - startedAt.getTime(),
    };

    await insertActivityLogs([
      {
        actorId: req.user?.id,
        action: 'system_maintenance',
        title: 'System Maintenance Run',
        details: `Expired OTPs cleared: ${summary.expiredOtpCleared} | Tables analyzed: ${summary.analyzedTables}`,
      },
    ]);

    res.json({
      message: 'System maintenance completed',
      startedAt: startedAt.toISOString(),
      completedAt: completedAt.toISOString(),
      summary,
    });
  } catch (error) {
    console.error('System maintenance error:', error);
    next(error);
  }
});

module.exports = router;
