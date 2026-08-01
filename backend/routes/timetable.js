const express = require('express');
const { executeQuery } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const router = express.Router();

// Helper to fetch timetable with optional filters
async function fetchTimetable({ year, semester, section, facultyId, hodId, day }) {
  let query =
    `SELECT t.id, t.day, t.time, t.subject, t.room, t.year, t.semester, t.section,
            COALESCE(u.name, t.faculty) AS faculty,
            COALESCE(u.id, CAST(t.faculty AS UNSIGNED)) AS faculty_id,
            COALESCE(hod_user.name, t.hod) AS hod,
            COALESCE(hod_user.id, CAST(t.hod AS UNSIGNED)) AS hod_id,
            s.id AS subject_id
       FROM timetable t
       LEFT JOIN users u ON u.id = CAST(t.faculty AS UNSIGNED)
       LEFT JOIN users hod_user ON hod_user.id = CAST(t.hod AS UNSIGNED)
       LEFT JOIN subjects s ON s.name = t.subject OR s.id = CAST(t.subject AS UNSIGNED)
      WHERE 1=1`;
  const params = [];

  if (year) {
    query += ' AND t.year = ?';
    params.push(year);
  }

  if (semester) {
    query += ' AND t.semester = ?';
    params.push(semester);
  }

  if (section) {
    query += ' AND t.section = ?';
    params.push(section);
  }

  if (facultyId) {
    query += ' AND COALESCE(u.id, CAST(t.faculty AS UNSIGNED)) = ?';
    params.push(Number(facultyId));
  }

  if (hodId) {
    query += ' AND COALESCE(hod_user.id, CAST(t.hod AS UNSIGNED)) = ?';
    params.push(Number(hodId));
  }

  if (day) {
    query += ' AND t.day = ?';
    params.push(day);
  }

  query += ' ORDER BY t.day, t.time';
  const [rows] = await executeQuery(query, params);
  return rows;
}

// Get timetable
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const { year, semester, section, facultyId, day } = req.query;
    const data = await fetchTimetable({ year, semester, section, facultyId, day });
    res.json(data);
  } catch (error) {
    console.error('Timetable fetch error:', error);
    next(error);
  }
});

// Create timetable slot
router.post('/', authenticateToken, async (req, res, next) => {
  try {
    const { day, time, subject, facultyId, hodId, room, year, semester, section } = req.body;
    const professorId = Number(facultyId);
    if (Number.isNaN(professorId)) {
      return res.status(400).json({ message: 'Invalid faculty id' });
    }

    const hodUserId = hodId === null || hodId === undefined || hodId === '' ? null : Number(hodId);
    if (hodUserId !== null && Number.isNaN(hodUserId)) {
      return res.status(400).json({ message: 'Invalid HOD id' });
    }

    const [clash] = await executeQuery(
      'SELECT COUNT(*) AS cnt FROM timetable WHERE day = ? AND time = ? AND faculty = ?',
      [day, time, String(professorId)]
    );
    if (clash[0].cnt > 0) {
      return res
        .status(409)
        .json({ message: 'Faculty already assigned to another slot at this time' });
    }

    const [result] = await executeQuery(
      'INSERT INTO timetable (day, time, subject, faculty, hod, room, year, semester, section) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [day, time, subject, String(professorId), hodUserId === null ? null : String(hodUserId), room, year, semester, section]
    );

    res.status(201).json({ id: result.insertId, message: 'Timetable slot created successfully' });
  } catch (error) {
    console.error('Create timetable slot error:', error);
    next(error);
  }
});

// Update timetable slot
router.put('/:id', authenticateToken, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { day, time, subject, facultyId, hodId, room, year, semester, section } = req.body;
    const professorId = Number(facultyId);
    if (Number.isNaN(professorId)) {
      return res.status(400).json({ message: 'Invalid faculty id' });
    }

    const hodUserId = hodId === null || hodId === undefined || hodId === '' ? null : Number(hodId);
    if (hodUserId !== null && Number.isNaN(hodUserId)) {
      return res.status(400).json({ message: 'Invalid HOD id' });
    }

    const [clash] = await executeQuery(
      'SELECT COUNT(*) AS cnt FROM timetable WHERE day = ? AND time = ? AND faculty = ? AND id <> ?',
      [day, time, String(professorId), id]
    );
    if (clash[0].cnt > 0) {
      return res
        .status(409)
        .json({ message: 'Faculty already assigned to another slot at this time' });
    }

    await executeQuery(
      'UPDATE timetable SET day = ?, time = ?, subject = ?, faculty = ?, hod = ?, room = ?, year = ?, semester = ?, section = ? WHERE id = ?',
      [
        day,
        time,
        subject,
        String(professorId),
        hodUserId === null ? null : String(hodUserId),
        room,
        year,
        semester,
        section,
        id,
      ]
    );

    res.json({ message: 'Timetable slot updated successfully' });
  } catch (error) {
    console.error('Update timetable slot error:', error);
    next(error);
  }
});

// Delete timetable slot
router.delete('/:id', authenticateToken, async (req, res, next) => {
  try {
    const { id } = req.params;
    await executeQuery('DELETE FROM timetable WHERE id = ?', [id]);
    res.json({ message: 'Timetable slot deleted successfully' });
  } catch (error) {
    console.error('Delete timetable slot error:', error);
    next(error);
  }
});

module.exports = router;
module.exports.fetchTimetable = fetchTimetable;
