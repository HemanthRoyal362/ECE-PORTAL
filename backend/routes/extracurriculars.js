const express = require('express');
const multer = require('multer');
const { executeQuery } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const { saveExtracurricularAttachment, buildPublicUrl } = require('../services/localUploads');
const { getIdNumberFromEmail } = require('../utils/idNumber');

const router = express.Router();
const validStatuses = ['pending', 'approved', 'rejected'];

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
      return res.status(403).json({ error: 'Only students can submit activity requests' });
    }

    const { activityName, startDate, endDate } = req.body;

    if (!activityName || !startDate || !endDate) {
      return res.status(400).json({ error: 'Activity name, start date and end date are required' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'Signed proof document is required' });
    }

    const normalizedStartDate = new Date(startDate);
    const normalizedEndDate = new Date(endDate);
    if (Number.isNaN(normalizedStartDate.getTime()) || Number.isNaN(normalizedEndDate.getTime())) {
      return res.status(400).json({ error: 'Invalid start or end date' });
    }
    if (normalizedStartDate > normalizedEndDate) {
      return res.status(400).json({ error: 'Start date cannot be after end date' });
    }

    const saved = await saveExtracurricularAttachment(req, req.file);

    const [result] = await executeQuery(
      `INSERT INTO extracurricular_activities
        (student_id, activity_name, start_date, end_date,
         proof_key, proof_name, proof_type, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', NOW())`,
      [
        req.user.id,
        activityName,
        startDate,
        endDate,
        saved.key,
        req.file.originalname,
        req.file.mimetype,
      ]
    );

    res.status(201).json({
      id: result.insertId,
      status: 'pending',
      proofUrl: saved.url,
    });
  } catch (error) {
    next(error);
  }
});

router.get('/', authenticateToken, async (req, res, next) => {
  try {
    if (!isAdminOrHod(req) && req.user?.role !== 'student') {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const status = req.query.status ? String(req.query.status).toLowerCase() : null;
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status filter' });
    }

    const params = [];
    let where = '1=1';

    if (status) {
      where += ' AND a.status = ?';
      params.push(status);
    }

    if (!isAdminOrHod(req)) {
      where += ' AND a.student_id = ?';
      params.push(req.user.id);
    }

    const query = `
      SELECT
        a.*,
        u.name AS student_name,
        u.email AS student_email,
        u.roll_number,
        u.year,
        u.semester,
        u.section
      FROM extracurricular_activities a
      JOIN users u ON u.id = a.student_id
      WHERE ${where}
      ORDER BY a.created_at DESC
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
      activityName: row.activity_name,
      startDate: row.start_date,
      endDate: row.end_date,
      status: row.status,
      approvedBy: row.approved_by,
      approvedAt: row.approved_at,
      proofKey: row.proof_key,
      proofName: row.proof_name,
      proofType: row.proof_type,
      proofUrl: buildPublicUrl(req, row.proof_key),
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
      return res.status(403).json({ error: 'Only admin or HOD can approve requests' });
    }

    const id = Number(req.params.id);
    const status = String(req.body?.status || '').toLowerCase();
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const [result] = await executeQuery(
      `UPDATE extracurricular_activities
       SET status = ?,
           approved_by = ?,
           approved_at = CASE WHEN ? = 'approved' THEN NOW() ELSE NULL END,
           updated_at = NOW()
       WHERE id = ?`,
      [status, req.user.id, status, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Activity request not found' });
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
      'SELECT student_id, status FROM extracurricular_activities WHERE id = ?',
      [id]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Activity request not found' });
    }

    const activity = rows[0];
    const isOwner = Number(activity.student_id) === Number(req.user.id);
    const canDeleteAsStudent = req.user?.role === 'student' && isOwner && activity.status === 'pending';

    if (!isAdminOrHod(req) && !canDeleteAsStudent) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    await executeQuery('DELETE FROM extracurricular_activities WHERE id = ?', [id]);
    res.json({ message: 'Activity request deleted' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
