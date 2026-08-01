const express = require('express');
const multer = require('multer');
const XLSX = require('xlsx');
const { executeQuery } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const { saveInternshipAttachment, buildPublicUrl } = require('../services/localUploads');
const { getIdNumberFromEmail } = require('../utils/idNumber');

const router = express.Router();

const allowedTypes = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (allowedTypes.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Invalid file type'));
  },
});

const isAdminOrHod = (req) => ['admin', 'hod'].includes(req.user?.role);

router.post('/', authenticateToken, upload.single('file'), async (req, res, next) => {
  try {
    if (req.user?.role !== 'student') {
      return res.status(403).json({ error: 'Only students can submit internships' });
    }

    const {
      company,
      role,
      startDate,
      endDate,
      location,
      mode,
    } = req.body;

    if (!company || !role || !startDate || !endDate || !location || !mode) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    if (!['remote', 'onsite'].includes(String(mode).toLowerCase())) {
      return res.status(400).json({ error: 'Mode must be remote or onsite' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'Internship document is required' });
    }

    const saved = await saveInternshipAttachment(req, req.file);

    const [result] = await executeQuery(
      `INSERT INTO internships
        (student_id, company, role, start_date, end_date, location, mode,
         attachment_key, attachment_name, attachment_type, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NOW())`,
      [
        req.user.id,
        company,
        role,
        startDate,
        endDate,
        location,
        String(mode).toLowerCase(),
        saved.key,
        req.file.originalname,
        req.file.mimetype,
      ]
    );

    res.status(201).json({
      id: result.insertId,
      status: 'pending',
      attachmentUrl: saved.url,
    });
  } catch (error) {
    next(error);
  }
});

router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const status = req.query.status ? String(req.query.status).toLowerCase() : null;

    const params = [];
    let where = '1=1';

    if (status) {
      where += ' AND i.status = ?';
      params.push(status);
    }

    if (!isAdminOrHod(req)) {
      where += ' AND i.student_id = ?';
      params.push(req.user.id);
    }

    const query = `
      SELECT
        i.*,
        u.name AS student_name,
        u.email AS student_email,
        u.roll_number,
        u.year,
        u.semester,
        u.section
      FROM internships i
      JOIN users u ON u.id = i.student_id
      WHERE ${where}
      ORDER BY i.created_at DESC
    `;

    const [rows] = await executeQuery(query, params);
    const formatted = rows.map((row) => ({
      id: row.id,
      studentId: row.student_id,
      studentName: row.student_name,
      studentEmail: row.student_email,
      idNumber: getIdNumberFromEmail(row.student_email),
      rollNumber: row.roll_number,
      year: row.year,
      semester: row.semester,
      section: row.section,
      company: row.company,
      role: row.role,
      startDate: row.start_date,
      endDate: row.end_date,
      location: row.location,
      mode: row.mode,
      status: row.status,
      approvedBy: row.approved_by,
      approvedAt: row.approved_at,
      attachmentKey: row.attachment_key,
      attachmentName: row.attachment_name,
      attachmentType: row.attachment_type,
      attachmentUrl: buildPublicUrl(req, row.attachment_key),
      createdAt: row.created_at,
    }));

    res.json(formatted);
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/status', authenticateToken, async (req, res, next) => {
  try {
    if (!isAdminOrHod(req)) {
      return res.status(403).json({ error: 'Only admin or HOD can approve internships' });
    }

    const id = Number(req.params.id);
    const status = String(req.body?.status || '').toLowerCase();
    if (!['approved', 'rejected', 'pending'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const [result] = await executeQuery(
      `UPDATE internships
       SET status = ?, approved_by = ?, approved_at = CASE WHEN ? = 'approved' THEN NOW() ELSE NULL END, updated_at = NOW()
       WHERE id = ?`,
      [status, req.user.id, status, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Internship not found' });
    }

    res.json({ message: 'Status updated', status });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', authenticateToken, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await executeQuery(
      'SELECT student_id FROM internships WHERE id = ?',
      [id]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Internship not found' });
    }
    const internship = rows[0];
    if (!isAdminOrHod(req) && Number(internship.student_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    await executeQuery('DELETE FROM internships WHERE id = ?', [id]);
    res.json({ message: 'Internship deleted' });
  } catch (error) {
    next(error);
  }
});

router.get('/export/approved', authenticateToken, async (req, res, next) => {
  try {
    if (!isAdminOrHod(req)) {
      return res.status(403).json({ error: 'Only admin or HOD can export' });
    }

    const [rows] = await executeQuery(
      `SELECT
        i.*,
        u.name AS student_name,
        u.email AS student_email,
        u.roll_number,
        u.year,
        u.semester,
        u.section
       FROM internships i
       JOIN users u ON u.id = i.student_id
       WHERE i.status = 'approved'
       ORDER BY u.year, u.section, u.roll_number`
    );

    const data = rows.map((row) => ({
      studentName: row.student_name,
      idNumber: getIdNumberFromEmail(row.student_email),
      rollNumber: row.roll_number,
      year: row.year,
      semester: row.semester,
      section: row.section,
      company: row.company,
      role: row.role,
      startDate: row.start_date,
      endDate: row.end_date,
      location: row.location,
      mode: row.mode,
      approvedAt: row.approved_at,
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Approved Internships');
    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Disposition', 'attachment; filename="approved_internships.xlsx"');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buffer);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
