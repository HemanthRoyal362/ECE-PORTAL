const express = require('express');
const { executeQuery } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const { sendToUsers } = require('../services/pushService');
const { getIdNumberFromEmail } = require('../utils/idNumber');
const router = express.Router();
const AUTO_PRESENT_MISSING_TABLE_CODES = new Set(['42P01', 'ER_NO_SUCH_TABLE']);

async function shouldSendAttendanceReminder(userId) {
  try {
    const [rows] = await executeQuery(
      'SELECT attendance_reminders FROM user_settings WHERE user_id = ?',
      [userId]
    );
    if (!rows.length) return true;
    return rows[0].attendance_reminders !== 0;
  } catch (err) {
    return true;
  }
}

// Get attendance records
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const {
      subjectId,
      date,
      studentId,
      classId,
      startDate,
      endDate,
      year,
      section,
      semester
    } = req.query;
    let query = `
      SELECT 
        a.*,
        u.name as student_name, 
        u.email,
        u.roll_number, 
        u.year as student_year,
        u.section as student_section,
        s.name as subject_name,
        s.code as subject_code,
        mb.name as marked_by_name
      FROM attendance a 
      LEFT JOIN users u ON a.student_id = u.id 
      LEFT JOIN subjects s ON a.subject_id = s.id 
      LEFT JOIN users mb ON a.marked_by = mb.id
      WHERE 1=1
    `;
    const params = [];
    
    if (subjectId) {
      query += ' AND a.subject_id = ?';
      params.push(subjectId);
    }
    
    if (date) {
      query += ' AND a.date = ?';
      params.push(date);
    }
    
    if (startDate && endDate) {
      query += ' AND a.date BETWEEN ? AND ?';
      params.push(startDate, endDate);
    }
    
    if (studentId) {
      query += ' AND a.student_id = ? AND s.year = u.year AND s.semester = u.semester';
      params.push(studentId);
    }

    if (year) {
      query += ' AND s.year = ?';
      params.push(year);
    }

    if (section) {
      query += ' AND u.section = ?';
      params.push(String(section).toUpperCase());
    }

    if (semester) {
      query += ' AND s.semester = ?';
      params.push(semester);
    }
    
    if (classId) {
      query += ` AND a.student_id IN (
        SELECT sc.student_id FROM student_classes sc WHERE sc.class_id = ?
      )`;
      params.push(classId);
    }
    
    // Ensure roll numbers sort numerically rather than lexicographically
    query += ' ORDER BY a.date DESC, a.period, CAST(u.roll_number AS UNSIGNED)';
    
    const [rows] = await executeQuery(query, params);
    
    res.json(rows.map(row => ({
      id: row.id,
      studentId: row.student_id,
      studentName: row.student_name,
      idNumber: getIdNumberFromEmail(row.email),
      rollNumber: row.roll_number,
      year: row.student_year,
      section: row.student_section,
      subjectId: row.subject_id,
      subjectName: row.subject_name,
      subjectCode: row.subject_code,
      date: row.date,
      present: row.present,
      period: formatPeriodForResponse(row.period, row.extra_class_id),
      markedBy: row.marked_by,
      markedByName: row.marked_by_name,
      createdAt: row.created_at,
      extraClassId: row.extra_class_id
    })));
  } catch (error) {
    console.error('Attendance fetch error:', error);
    next(error);
  }
});

// Get attendance summary
router.get('/summary', authenticateToken, async (req, res, next) => {
  try {
    const { subjectId, classId, startDate, endDate } = req.query;
    
    let query = `
      SELECT
        u.id as student_id,
        u.name as student_name,
        u.email,
        u.roll_number,
        COUNT(a.id) as total_classes,
        SUM(CASE WHEN a.present = 1 THEN 1 ELSE 0 END) as present_count,
        ROUND(
          (SUM(CASE WHEN a.present = 1 THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(a.id), 0))::numeric,
          2
        ) as attendance_percentage
      FROM users u
      LEFT JOIN attendance a ON u.id = a.student_id
      LEFT JOIN extra_classes ec ON a.extra_class_id = ec.id
    `;
    
    const params = [];
    let whereConditions = ["u.role = 'student'"];
    
    if (subjectId) {
      whereConditions.push('a.subject_id = ?');
      params.push(subjectId);
    }
    
    if (classId) {
      whereConditions.push(`u.id IN (
        SELECT sc.student_id FROM student_classes sc WHERE sc.class_id = ?
      )`);
      params.push(classId);
    }
    
    if (startDate && endDate) {
      whereConditions.push('a.date BETWEEN ? AND ?');
      params.push(startDate, endDate);
    }
    
    query += ' WHERE ' + whereConditions.join(' AND ');
    // Group and order by numeric roll numbers for predictable sorting
    // Ensure all selected non-aggregated fields are included in the GROUP BY clause
    query += ' GROUP BY u.id, u.name, u.email, u.roll_number ORDER BY CAST(u.roll_number AS UNSIGNED)';
    
    const [rows] = await executeQuery(query, params);
    
    res.json(rows.map(row => ({
      studentId: row.student_id,
      studentName: row.student_name,
      idNumber: getIdNumberFromEmail(row.email),
      rollNumber: row.roll_number,
      totalClasses: row.total_classes || 0,
      presentCount: row.present_count || 0,
      attendancePercentage: row.attendance_percentage || 0
    })));
  } catch (error) {
    console.error('Attendance summary error:', error);
    next(error);
  }
});

// Get attendance details for a student
router.get('/student/:id', authenticateToken, async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    const studentId = req.params.id;
    let dateFilter = '';
    const params = [studentId];

    if (startDate && endDate) {
      dateFilter = ' AND a.date BETWEEN ? AND ?';
      params.push(startDate, endDate);
    }

    // Fetch individual records
    const recordsQuery = `
      SELECT
        a.id,
        a.subject_id,
        s.name as subject_name,
        a.date,
        a.present,
        a.period,
        a.marked_by,
        mb.name as marked_by_name,
        a.extra_class_id
      FROM attendance a
      JOIN users u ON a.student_id = u.id
      JOIN subjects s ON a.subject_id = s.id
      LEFT JOIN users mb ON a.marked_by = mb.id
      WHERE a.student_id = ?${dateFilter} AND s.year = u.year AND s.semester = u.semester
      ORDER BY a.date DESC, a.period
    `;
    const [recordsRows] = await executeQuery(recordsQuery, params);
    const records = recordsRows.map(row => ({
      id: row.id,
      subjectId: row.subject_id,
      subjectName: row.subject_name,
      date: row.date,
      present: row.present,
      period: formatPeriodForResponse(row.period, row.extra_class_id),
      markedBy: row.marked_by,
      markedByName: row.marked_by_name,
      extraClassId: row.extra_class_id
    }));

    // Subject-wise statistics
    const subjectStatsQuery = `
      SELECT
        a.subject_id,
        s.name as subject_name,
        SUM(CASE WHEN a.present = 1 THEN 1 ELSE 0 END) as attended,
        COUNT(*) as total,
        ROUND(
          (SUM(CASE WHEN a.present = 1 THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(*), 0))::numeric,
          2
        ) as percentage
      FROM attendance a
      JOIN subjects s ON a.subject_id = s.id
      JOIN users u ON a.student_id = u.id
      LEFT JOIN extra_classes ec ON a.extra_class_id = ec.id
      WHERE a.student_id = ?${dateFilter} AND s.year = u.year AND s.semester = u.semester
      GROUP BY a.subject_id, s.name
      ORDER BY s.name
    `;
    const [subjectStatsRows] = await executeQuery(subjectStatsQuery, params);
    const subjectStats = subjectStatsRows.map(row => ({
      subjectId: row.subject_id,
      subjectName: row.subject_name,
      attended: row.attended,
      total: row.total,
      percentage: row.percentage
    }));

    // Monthly attendance trend
    const monthlyTrendQuery = `
      SELECT
        FORMAT(MIN(a.date), 'MMM') as month,
        ROUND(
          (SUM(CASE WHEN a.present = 1 THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(*), 0))::numeric,
          2
        ) as percentage
      FROM attendance a
      JOIN subjects s ON a.subject_id = s.id
      JOIN users u ON a.student_id = u.id
      LEFT JOIN extra_classes ec ON a.extra_class_id = ec.id
      WHERE a.student_id = ?${dateFilter} AND s.year = u.year AND s.semester = u.semester
      GROUP BY YEAR(a.date), MONTH(a.date)
      ORDER BY YEAR(a.date), MONTH(a.date)
    `;
    const [monthlyTrendRows] = await executeQuery(monthlyTrendQuery, params);
    const monthlyTrend = monthlyTrendRows.map(row => ({
      month: row.month,
      percentage: row.percentage
    }));

    // Overall attendance
    const overallQuery = `
      SELECT
        SUM(CASE WHEN a.present = 1 THEN 1 ELSE 0 END) as attended,
        SUM(CASE WHEN a.present = 0 THEN 1 ELSE 0 END) as missed,
        ROUND(
          (SUM(CASE WHEN a.present = 1 THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(*), 0))::numeric,
          2
        ) as percentage
      FROM attendance a
      JOIN subjects s ON a.subject_id = s.id
      JOIN users u ON a.student_id = u.id
      LEFT JOIN extra_classes ec ON a.extra_class_id = ec.id
      WHERE a.student_id = ?${dateFilter} AND s.year = u.year AND s.semester = u.semester
    `;
    const [overallRows] = await executeQuery(overallQuery, params);
    const overallRow = overallRows[0] || {};
    const overall = {
      attended: overallRow.attended || 0,
      missed: overallRow.missed || 0,
      percentage: overallRow.percentage || 0
    };

    res.json({ subjectStats, monthlyTrend, overall, records });
  } catch (error) {
    console.error('Student attendance fetch error:', error);
    next(error);
  }
});

// Bulk mark attendance
function normalizeExtraClassId(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const match = value.match(/extra-(\d+)/i);
    if (match) {
      return Number(match[1]);
    }
    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? numericValue : null;
  }
  return null;
}

function normalizePeriod(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const extraMatch = trimmed.match(/^extra-(\d+)$/i);
    if (extraMatch) {
      return Number(extraMatch[1]);
    }
    const numericValue = Number(trimmed);
    return Number.isFinite(numericValue) ? numericValue : null;
  }
  return null;
}

function formatPeriodForResponse(period, extraClassId) {
  if (extraClassId !== undefined && extraClassId !== null) {
    return `extra-${extraClassId}`;
  }
  return period;
}

function normalizePresentValue(value) {
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }

  if (typeof value === 'number') {
    return value > 0 ? 1 : 0;
  }

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['true', '1', 'yes', 'present'].includes(normalized)) {
      return 1;
    }
    if (['false', '0', 'no', 'absent'].includes(normalized)) {
      return 0;
    }
  }

  return 0;
}

function normalizeDateOnly(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

function getUniqueNumericStudentIds(studentIds) {
  return [...new Set(
    (studentIds || [])
      .map((value) => Number(value))
      .filter((value) => Number.isInteger(value) && value > 0)
  )];
}

function pushUniqueLabel(target, value) {
  const label = String(value || '').trim();
  if (!label) return;
  if (!target.includes(label)) {
    target.push(label);
  }
}

function buildAutoPresentRemark(entry) {
  const reasons = [];

  if (entry.internships.length) {
    reasons.push(`Approved internship (${entry.internships.join(', ')})`);
  }

  if (entry.extracurriculars.length) {
    reasons.push(`Approved extra circular activity (${entry.extracurriculars.join(', ')})`);
  }

  if (entry.medicalLeaves.length) {
    reasons.push(`Approved medical leave (${entry.medicalLeaves.join(', ')})`);
  }

  return reasons.join(' | ');
}

function toAutoPresentPayload(entry, studentId) {
  const sources = [];
  if (entry.internships.length) sources.push('internship');
  if (entry.extracurriculars.length) sources.push('extracurricular');
  if (entry.medicalLeaves.length) sources.push('medical_leave');

  return {
    studentId: Number(studentId),
    sources,
    internships: [...entry.internships],
    extracurriculars: [...entry.extracurriculars],
    medicalLeaves: [...entry.medicalLeaves],
    remark: buildAutoPresentRemark(entry),
  };
}

async function getAutoPresentActivityMap(studentIds, date) {
  const uniqueStudentIds = getUniqueNumericStudentIds(studentIds);
  const normalizedDate = normalizeDateOnly(date);

  if (!uniqueStudentIds.length || !normalizedDate) {
    return new Map();
  }

  const placeholders = uniqueStudentIds.map(() => '?').join(',');
  const baseEntry = () => ({ internships: [], extracurriculars: [], medicalLeaves: [] });
  const map = new Map();

  const ensureEntry = (studentId) => {
    const id = Number(studentId);
    if (!map.has(id)) {
      map.set(id, baseEntry());
    }
    return map.get(id);
  };

  try {
    const [internshipRows] = await executeQuery(
      `SELECT student_id, company
       FROM internships
       WHERE status = 'approved'
         AND student_id IN (${placeholders})
         AND ? BETWEEN start_date AND end_date`,
      [...uniqueStudentIds, normalizedDate]
    );

    for (const row of internshipRows) {
      const entry = ensureEntry(row.student_id);
      pushUniqueLabel(entry.internships, row.company);
    }
  } catch (error) {
    if (!AUTO_PRESENT_MISSING_TABLE_CODES.has(error?.code)) {
      throw error;
    }
  }

  try {
    const [activityRows] = await executeQuery(
      `SELECT student_id, activity_name
       FROM extracurricular_activities
       WHERE status = 'approved'
         AND student_id IN (${placeholders})
         AND ? BETWEEN start_date AND end_date`,
      [...uniqueStudentIds, normalizedDate]
    );

    for (const row of activityRows) {
      const entry = ensureEntry(row.student_id);
      pushUniqueLabel(entry.extracurriculars, row.activity_name);
    }
  } catch (error) {
    if (!AUTO_PRESENT_MISSING_TABLE_CODES.has(error?.code)) {
      throw error;
    }
  }

  try {
    const [medicalLeaveRows] = await executeQuery(
      `SELECT student_id, leave_reason
       FROM medical_leaves
       WHERE status = 'approved'
         AND student_id IN (${placeholders})
         AND ? BETWEEN start_date AND end_date`,
      [...uniqueStudentIds, normalizedDate]
    );

    for (const row of medicalLeaveRows) {
      const entry = ensureEntry(row.student_id);
      pushUniqueLabel(entry.medicalLeaves, row.leave_reason);
    }
  } catch (error) {
    if (!AUTO_PRESENT_MISSING_TABLE_CODES.has(error?.code)) {
      throw error;
    }
  }

  const finalized = new Map();
  for (const [studentId, entry] of map.entries()) {
    const payload = toAutoPresentPayload(entry, studentId);
    if (payload.sources.length) {
      finalized.set(studentId, payload);
    }
  }
  return finalized;
}

router.get('/auto-present', authenticateToken, async (req, res, next) => {
  try {
    if (!['admin', 'hod', 'professor'].includes(req.user?.role)) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const date = normalizeDateOnly(req.query.date);
    const year = Number(req.query.year);
    const section = String(req.query.section || '').trim();

    if (!date || !Number.isInteger(year) || !section) {
      return res.status(400).json({ error: 'year, section and date are required' });
    }

    const [students] = await executeQuery(
      `SELECT id
       FROM users
       WHERE role = 'student' AND year = ? AND section = ?`,
      [year, section]
    );

    const studentIds = students.map((student) => student.id);
    const activityMap = await getAutoPresentActivityMap(studentIds, date);
    const rows = Array.from(activityMap.values()).sort((a, b) => a.studentId - b.studentId);

    res.json(rows);
  } catch (error) {
    console.error('Auto-present students fetch error:', error);
    next(error);
  }
});

router.post('/bulk', authenticateToken, async (req, res, next) => {
  try {
    const { subjectId, date, period, attendanceData, markedBy, extraClassId, isExtra } = req.body;
    const normalizedDate = normalizeDateOnly(date);

    if (!subjectId || !normalizedDate) {
      return res.status(400).json({ error: 'subjectId and date are required' });
    }

    if (!Array.isArray(attendanceData)) {
      return res.status(400).json({ error: 'attendanceData must be an array' });
    }

    const studentIds = getUniqueNumericStudentIds(attendanceData.map((record) => record.studentId));
    if (!studentIds.length) {
      return res.status(400).json({ error: 'No valid student IDs were provided' });
    }

    const normalizedExtraClassId = normalizeExtraClassId(extraClassId);
    const requestedPeriod = normalizePeriod(period);
    const isExtraAttendance = Boolean(normalizedExtraClassId) || isExtra === true;
    const effectivePeriod = requestedPeriod !== null
      ? requestedPeriod
      : (isExtraAttendance && normalizedExtraClassId !== null ? normalizedExtraClassId : 1);

    const deletePlaceholders = studentIds.map(() => '?').join(',');
    // Remove existing rows for the same students + subject + date.
    // For regular attendance without explicit period, clear all periods so subject/date stays unique.
    let deleteQuery = `DELETE FROM attendance WHERE subject_id = ? AND date = ? AND student_id IN (${deletePlaceholders})`;
    const deleteParams = [subjectId, normalizedDate, ...studentIds];
    if (normalizedExtraClassId !== null) {
      deleteQuery += ' AND extra_class_id = ?';
      deleteParams.push(normalizedExtraClassId);
    } else {
      deleteQuery += ' AND extra_class_id IS NULL';
      if (requestedPeriod !== null) {
        deleteQuery += ' AND period = ?';
        deleteParams.push(requestedPeriod);
      }
    }
    await executeQuery(deleteQuery, deleteParams);

    const presentByStudent = new Map();
    attendanceData.forEach((record) => {
      const normalizedStudentId = Number(record.studentId);
      if (Number.isInteger(normalizedStudentId) && normalizedStudentId > 0) {
        presentByStudent.set(normalizedStudentId, record.present);
      }
    });

    const autoPresentActivityMap = await getAutoPresentActivityMap(studentIds, normalizedDate);
    const autoPresentAdjustments = [];

    // Insert new attendance records
    const insertPromises = studentIds.map((normalizedStudentId) => {
      const autoPresentDetails = autoPresentActivityMap.get(normalizedStudentId);

      let presentValue = normalizePresentValue(presentByStudent.get(normalizedStudentId));
      if (autoPresentDetails && presentValue === 0) {
        presentValue = 1;
        autoPresentAdjustments.push(autoPresentDetails);
      }

      return executeQuery(
        'INSERT INTO attendance (student_id, subject_id, date, present, period, marked_by, extra_class_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [normalizedStudentId, subjectId, normalizedDate, presentValue, effectivePeriod, markedBy, normalizedExtraClassId]
      );
    });
    
    await Promise.all(insertPromises);
    const notificationStudentIds = studentIds;
    if (notificationStudentIds.length) {
      const placeholders = notificationStudentIds.map(() => '?').join(',');
      const [rows] = await executeQuery(
        `SELECT student_id,
                ROUND((SUM(CASE WHEN present = 1 THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(*), 0))::numeric, 2) AS percentage
           FROM attendance
          WHERE student_id IN (${placeholders})
          GROUP BY student_id`,
        notificationStudentIds
      );
      const lowAttendance = rows.filter(r => r.percentage !== null && r.percentage < 75);
      for (const student of lowAttendance) {
        if (await shouldSendAttendanceReminder(student.student_id)) {
          const message = `Your attendance is ${student.percentage}%. Please attend classes regularly.`;
          await executeQuery(
            'INSERT INTO notifications (title, message, type, user_id, data) VALUES (?, ?, ?, ?, ?)',
            [
              'Attendance Alert',
              message,
              'attendance_alert',
              student.student_id,
              JSON.stringify({ url: '/dashboard/student-attendance' })
            ]
          );
          sendToUsers([student.student_id], {
            title: 'Attendance Alert',
            body: message,
            data: { url: '/dashboard/student-attendance' }
          }).catch(err => console.error('Push notification error:', err));
        }
      }
    }

    const uniqueAdjustments = Array.from(
      new Map(autoPresentAdjustments.map((item) => [item.studentId, item])).values()
    );

    res.json({
      message: 'Attendance marked successfully',
      autoPresentAdjustments: uniqueAdjustments,
    });
  } catch (error) {
    console.error('Mark attendance error:', error);
    next(error);
  }
});

module.exports = router;
module.exports.shouldSendAttendanceReminder = shouldSendAttendanceReminder;
