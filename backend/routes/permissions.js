const express = require('express');
const XLSX = require('xlsx');
const { executeQuery } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const { getIdNumberFromEmail } = require('../utils/idNumber');

const router = express.Router();

const isAdminOrHod = (req) => ['admin', 'hod'].includes(req.user?.role);
const validStatuses = ['approved', 'pending', 'rejected', 'all'];

const formatDateOnly = (value) => {
  if (!value) return '';
  if (typeof value === 'string') {
    return value.includes('T') ? value.split('T')[0] : value;
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return String(value);
};

const buildSheet = (headers, rows) => XLSX.utils.aoa_to_sheet([headers, ...rows]);

const addSheet = (workbook, name, headers, rows) => {
  const worksheet = buildSheet(headers, rows);
  worksheet['!cols'] = headers.map((header) => ({
    wch: Math.max(String(header || '').length + 2, 14),
  }));
  XLSX.utils.book_append_sheet(workbook, worksheet, name);
};

router.get('/export', authenticateToken, async (req, res, next) => {
  try {
    if (!isAdminOrHod(req)) {
      return res.status(403).json({ error: 'Only admin or HOD can export permissions' });
    }

    const statusFilter = String(req.query.status || 'approved').toLowerCase();
    if (!validStatuses.includes(statusFilter)) {
      return res.status(400).json({ error: 'Invalid status filter' });
    }

    const internshipsWhere = statusFilter === 'all' ? '' : 'WHERE i.status = ?';
    const extracurricularWhere = statusFilter === 'all' ? '' : 'WHERE a.status = ?';
    const medicalWhere = statusFilter === 'all' ? '' : 'WHERE ml.status = ?';
    const statusParams = statusFilter === 'all' ? [] : [statusFilter];

    const [internshipRows] = await executeQuery(
      `
        SELECT
          u.name AS student_name,
          u.email AS student_email,
          u.roll_number,
          u.year,
          u.semester,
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
        ${internshipsWhere}
        ORDER BY u.year, u.section, u.roll_number, i.start_date
      `,
      statusParams
    );

    const [extracurricularRows] = await executeQuery(
      `
        SELECT
          u.name AS student_name,
          u.email AS student_email,
          u.roll_number,
          u.year,
          u.semester,
          u.section,
          a.activity_name,
          a.start_date,
          a.end_date,
          a.status,
          a.approved_at
        FROM extracurricular_activities a
        JOIN users u ON u.id = a.student_id
        ${extracurricularWhere}
        ORDER BY u.year, u.section, u.roll_number, a.start_date
      `,
      statusParams
    );

    const [medicalRows] = await executeQuery(
      `
        SELECT
          u.name AS student_name,
          u.email AS student_email,
          u.roll_number,
          u.year,
          u.semester,
          u.section,
          ml.leave_reason,
          ml.start_date,
          ml.end_date,
          ml.status,
          ml.approved_at
        FROM medical_leaves ml
        JOIN users u ON u.id = ml.student_id
        ${medicalWhere}
        ORDER BY u.year, u.section, u.roll_number, ml.start_date
      `,
      statusParams
    );

    const workbook = XLSX.utils.book_new();

    addSheet(
      workbook,
      'Internships',
      [
        'Student Name',
        'ID Number',
        'Roll Number',
        'Year',
        'Semester',
        'Section',
        'Company',
        'Role',
        'Start Date',
        'End Date',
        'Location',
        'Mode',
        'Status',
        'Approved At',
      ],
      internshipRows.map((row) => [
        row.student_name || '',
        getIdNumberFromEmail(row.student_email) || '',
        row.roll_number || '',
        row.year ?? '',
        row.semester ?? '',
        row.section || '',
        row.company || '',
        row.role || '',
        formatDateOnly(row.start_date),
        formatDateOnly(row.end_date),
        row.location || '',
        row.mode || '',
        row.status || '',
        formatDateOnly(row.approved_at),
      ])
    );

    addSheet(
      workbook,
      'Extra-Curricular',
      [
        'Student Name',
        'ID Number',
        'Roll Number',
        'Year',
        'Semester',
        'Section',
        'Activity Name',
        'Start Date',
        'End Date',
        'Status',
        'Approved At',
      ],
      extracurricularRows.map((row) => [
        row.student_name || '',
        getIdNumberFromEmail(row.student_email) || '',
        row.roll_number || '',
        row.year ?? '',
        row.semester ?? '',
        row.section || '',
        row.activity_name || '',
        formatDateOnly(row.start_date),
        formatDateOnly(row.end_date),
        row.status || '',
        formatDateOnly(row.approved_at),
      ])
    );

    addSheet(
      workbook,
      'Medical Leave',
      [
        'Student Name',
        'ID Number',
        'Roll Number',
        'Year',
        'Semester',
        'Section',
        'Reason',
        'Start Date',
        'End Date',
        'Status',
        'Approved At',
      ],
      medicalRows.map((row) => [
        row.student_name || '',
        getIdNumberFromEmail(row.student_email) || '',
        row.roll_number || '',
        row.year ?? '',
        row.semester ?? '',
        row.section || '',
        row.leave_reason || '',
        formatDateOnly(row.start_date),
        formatDateOnly(row.end_date),
        row.status || '',
        formatDateOnly(row.approved_at),
      ])
    );

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    const filename = `permissions_${statusFilter}_export.xlsx`;

    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    return res.send(buffer);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
