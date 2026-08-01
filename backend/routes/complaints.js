const express = require('express');
const { executeQuery } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

function normalizeAnonymousValue(value) {
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'number') return value > 0 ? 1 : 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['true', '1', 'yes'].includes(normalized)) return 1;
    if (['false', '0', 'no'].includes(normalized)) return 0;
  }
  return 0;
}

// Submit a complaint
router.post('/', authenticateToken, async (req, res, next) => {
  try {
    if (req.user.role !== 'student') {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const { title, type, description, isAnonymous } = req.body;
    await executeQuery(
      'INSERT INTO complaints (student_id, type, title, description, is_anonymous) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, type, title, description, normalizeAnonymousValue(isAnonymous)]
    );
    res.status(201).json({ message: 'Complaint submitted successfully' });
  } catch (error) {
    console.error('Create complaint error:', error);
    next(error);
  }
});

// Get complaints
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    if (!['admin', 'hod'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const [rows] = await executeQuery(`
      SELECT c.id, c.student_id, c.type, c.title, c.description, c.is_anonymous, c.created_at, u.name AS student_name
      FROM complaints c
      JOIN users u ON c.student_id = u.id
      ORDER BY c.created_at DESC
    `);
    res.json(rows);
  } catch (error) {
    console.error('Fetch complaints error:', error);
    next(error);
  }
});

module.exports = router;
