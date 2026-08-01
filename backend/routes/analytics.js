const express = require('express');
const { executeQuery } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const router = express.Router();

const MISSING_SCHEMA_CODES = new Set(['42P01', '42703']);

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const roundTo = (value, decimals = 2) => {
  const multiplier = 10 ** decimals;
  return Math.round(toNumber(value) * multiplier) / multiplier;
};

const toPercentChange = (current, previous) => {
  const currentValue = toNumber(current);
  const previousValue = toNumber(previous);
  if (previousValue === 0) {
    return currentValue === 0 ? 0 : 100;
  }
  return roundTo(((currentValue - previousValue) / Math.abs(previousValue)) * 100, 1);
};

const isMissingSchemaError = (error) => MISSING_SCHEMA_CODES.has(String(error?.code || ''));

const queryRows = async (query, params = []) => {
  const [rows] = await executeQuery(query, params);
  return rows || [];
};

const queryRowsSafe = async (query, params = [], fallback = []) => {
  try {
    return await queryRows(query, params);
  } catch (error) {
    if (isMissingSchemaError(error)) {
      return fallback;
    }
    throw error;
  }
};

const normalizeLabel = (value, fallback = 'Unknown') => {
  const text = String(value || '').trim();
  return text || fallback;
};

const formatYearLabel = (yearValue) => {
  const year = String(yearValue || '').trim();
  if (!year) return 'Unknown';
  if (year === '1') return '1st Year';
  if (year === '2') return '2nd Year';
  if (year === '3') return '3rd Year';
  if (year === '4') return '4th Year';
  return `Year ${year}`;
};

const monthKeyFromDate = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
};

const getLastMonthKeys = (count) => {
  const keys = [];
  const now = new Date();
  const cursor = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  cursor.setUTCMonth(cursor.getUTCMonth() - (count - 1));
  for (let i = 0; i < count; i += 1) {
    keys.push(`${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, '0')}`);
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return keys;
};

const monthLabelFromKey = (key) => {
  const [year, month] = String(key).split('-').map((v) => Number(v));
  if (!year || !month) return key;
  const date = new Date(Date.UTC(year, month - 1, 1));
  return date.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
};

const getOverviewSnapshot = async () => {
  const roleStats = await queryRowsSafe(
    `SELECT role, COUNT(*)::int AS count FROM users GROUP BY role`,
    [],
    []
  );

  const totalsRows = await queryRowsSafe(
    `SELECT
       COUNT(*) FILTER (WHERE role = 'student')::int AS total_students,
       COUNT(*) FILTER (WHERE role = 'professor')::int AS total_professors,
       COUNT(*) FILTER (WHERE role = 'hod')::int AS total_hods,
       COUNT(*) FILTER (WHERE role = 'admin')::int AS total_admins
     FROM users`,
    [],
    [{ total_students: 0, total_professors: 0, total_hods: 0, total_admins: 0 }]
  );
  const totals = totalsRows[0] || {};

  const subjectRows = await queryRowsSafe(
    'SELECT COUNT(*)::int AS total_subjects FROM subjects',
    [],
    [{ total_subjects: 0 }]
  );
  const classesRows = await queryRowsSafe(
    'SELECT COUNT(*)::int AS total_classes FROM classes',
    [],
    [{ total_classes: 0 }]
  );

  const attendanceTrendRows = await queryRowsSafe(
    `SELECT
       AVG(CASE WHEN present = 1 THEN 100 ELSE 0 END)
         FILTER (WHERE date >= CURRENT_DATE - INTERVAL '30 days') AS current_avg,
       AVG(CASE WHEN present = 1 THEN 100 ELSE 0 END)
         FILTER (WHERE date < CURRENT_DATE - INTERVAL '30 days'
                 AND date >= CURRENT_DATE - INTERVAL '60 days') AS previous_avg
     FROM attendance`,
    [],
    [{ current_avg: 0, previous_avg: 0 }]
  );
  const attendanceTrend = attendanceTrendRows[0] || {};

  const marksTrendRows = await queryRowsSafe(
    `SELECT
       AVG(
         CASE
           WHEN max_marks > 0 THEN (marks::numeric / max_marks::numeric) * 100
           ELSE NULL
         END
       ) FILTER (WHERE date >= CURRENT_DATE - INTERVAL '30 days') AS current_avg,
       AVG(
         CASE
           WHEN max_marks > 0 THEN (marks::numeric / max_marks::numeric) * 100
           ELSE NULL
         END
       ) FILTER (WHERE date < CURRENT_DATE - INTERVAL '30 days'
                 AND date >= CURRENT_DATE - INTERVAL '60 days') AS previous_avg,
       AVG(
         CASE
           WHEN max_marks > 0 THEN
             CASE
               WHEN (marks::numeric / max_marks::numeric) * 100 >= 40 THEN 100
               ELSE 0
             END
           ELSE NULL
         END
       ) FILTER (WHERE date >= CURRENT_DATE - INTERVAL '30 days') AS current_pass_rate,
       AVG(
         CASE
           WHEN max_marks > 0 THEN
             CASE
               WHEN (marks::numeric / max_marks::numeric) * 100 >= 40 THEN 100
               ELSE 0
             END
           ELSE NULL
         END
       ) FILTER (WHERE date < CURRENT_DATE - INTERVAL '30 days'
                 AND date >= CURRENT_DATE - INTERVAL '60 days') AS previous_pass_rate
     FROM "InternalMarks"`,
    [],
    [{ current_avg: 0, previous_avg: 0, current_pass_rate: 0, previous_pass_rate: 0 }]
  );
  const marksTrend = marksTrendRows[0] || {};

  const internshipRows = await queryRowsSafe(
    `SELECT
       COUNT(*) FILTER (WHERE status = 'approved')::int AS approved_total,
       COUNT(*)::int AS total_count,
       COUNT(*) FILTER (
         WHERE status = 'approved'
           AND approved_at >= CURRENT_TIMESTAMP - INTERVAL '30 days'
       )::int AS approved_current,
       COUNT(*) FILTER (
         WHERE status = 'approved'
           AND approved_at < CURRENT_TIMESTAMP - INTERVAL '30 days'
           AND approved_at >= CURRENT_TIMESTAMP - INTERVAL '60 days'
       )::int AS approved_previous
     FROM internships`,
    [],
    [{ approved_total: 0, total_count: 0, approved_current: 0, approved_previous: 0 }]
  );
  const internshipSummary = internshipRows[0] || {};

  const pendingInternshipRows = await queryRowsSafe(
    `SELECT COUNT(*)::int AS pending_count
     FROM internships
     WHERE status = 'pending'`,
    [],
    [{ pending_count: 0 }]
  );
  const pendingInternships = toNumber(pendingInternshipRows[0]?.pending_count);

  const pendingExtracurricularRows = await queryRowsSafe(
    `SELECT COUNT(*)::int AS pending_count
     FROM extracurricular_activities
     WHERE status = 'pending'`,
    [],
    [{ pending_count: 0 }]
  );
  const pendingExtracurriculars = toNumber(pendingExtracurricularRows[0]?.pending_count);

  const pendingMedicalLeaveRows = await queryRowsSafe(
    `SELECT COUNT(*)::int AS pending_count
     FROM medical_leaves
     WHERE status = 'pending'`,
    [],
    [{ pending_count: 0 }]
  );
  const pendingMedicalLeaves = toNumber(pendingMedicalLeaveRows[0]?.pending_count);

  const complaintsRows = await queryRowsSafe(
    `SELECT COUNT(*)::int AS active_count
     FROM complaints`,
    [],
    [{ active_count: 0 }]
  );
  const activeComplaints = toNumber(complaintsRows[0]?.active_count);

  const todayAttendanceRows = await queryRowsSafe(
    `SELECT AVG(CASE WHEN present = 1 THEN 100 ELSE 0 END) AS today_avg
     FROM attendance
     WHERE date = CURRENT_DATE`,
    [],
    [{ today_avg: null }]
  );
  const todayAttendance = roundTo(
    todayAttendanceRows[0]?.today_avg !== null && todayAttendanceRows[0]?.today_avg !== undefined
      ? todayAttendanceRows[0]?.today_avg
      : attendanceTrend.current_avg
  );

  const studentCount = toNumber(totals.total_students);
  const professorCount = toNumber(totals.total_professors);
  const hodCount = toNumber(totals.total_hods);
  const totalFaculty = professorCount + hodCount;

  const internshipRate = toNumber(internshipSummary.total_count) > 0
    ? (toNumber(internshipSummary.approved_total) / toNumber(internshipSummary.total_count)) * 100
    : 0;

  const internshipRateCurrent = toNumber(internshipSummary.approved_current);
  const internshipRatePrevious = toNumber(internshipSummary.approved_previous);

  const attendanceCurrent = roundTo(attendanceTrend.current_avg);
  const attendancePrevious = roundTo(attendanceTrend.previous_avg);
  const marksCurrent = roundTo(marksTrend.current_avg);
  const marksPrevious = roundTo(marksTrend.previous_avg);
  const passRateCurrent = roundTo(marksTrend.current_pass_rate);
  const passRatePrevious = roundTo(marksTrend.previous_pass_rate);

  return {
    generatedAt: new Date().toISOString(),
    userStats: roleStats,
    totalSubjects: toNumber(subjectRows[0]?.total_subjects),
    totalClasses: toNumber(classesRows[0]?.total_classes),
    totalUsers: studentCount,
    totalProfessors: professorCount,
    totalHods: hodCount,
    totalAdmins: toNumber(totals.total_admins),
    totalFaculty,
    avgAttendance: attendanceCurrent,
    avgAttendanceChange: toPercentChange(attendanceCurrent, attendancePrevious),
    avgMarks: marksCurrent,
    avgMarksChange: toPercentChange(marksCurrent, marksPrevious),
    passRate: passRateCurrent,
    passRateChange: toPercentChange(passRateCurrent, passRatePrevious),
    internshipApprovalRate: roundTo(internshipRate),
    internshipApprovalRateChange: toPercentChange(internshipRateCurrent, internshipRatePrevious),
    studentFacultyRatio: totalFaculty > 0 ? roundTo(studentCount / totalFaculty, 1) : 0,
    pendingApprovals: pendingInternships + pendingExtracurriculars + pendingMedicalLeaves,
    activeComplaints,
    todayAttendance,
    departmentRank: 2,
  };
};

const parseMarkDeltaFromDetails = (details) => {
  if (!details || typeof details !== 'string') return null;
  const match = details.match(/\|\s*([^|]+?)\s*->\s*([^|]+?)(?:\s*\||\s*$)/);
  if (!match) return null;
  return {
    previous: String(match[1] || '').trim(),
    next: String(match[2] || '').trim(),
  };
};

// Get analytics overview
router.get('/overview', authenticateToken, async (req, res, next) => {
  try {
    const snapshot = await getOverviewSnapshot();
    res.json({
      userStats: snapshot.userStats,
      totalSubjects: snapshot.totalSubjects,
      avgAttendance: snapshot.avgAttendance,
      totalClasses: snapshot.totalClasses,
      totalUsers: snapshot.totalUsers,
      totalProfessors: snapshot.totalProfessors,
      generatedAt: snapshot.generatedAt,
    });
  } catch (error) {
    console.error('Analytics overview error:', error);
    next(error);
  }
});

// Get year-wise student enrollment stats
router.get('/enrollment', authenticateToken, async (req, res, next) => {
  try {
    const rows = await queryRowsSafe(
      "SELECT year, COUNT(*) AS students FROM users WHERE role='student' GROUP BY year ORDER BY year"
    );
    res.json(rows);
  } catch (error) {
    console.error('Enrollment analytics error:', error);
    next(error);
  }
});


// Get recent activities
router.get('/activities', authenticateToken, async (req, res, next) => {
  try {
    const activityLogsQuery = `
      SELECT
        id,
        action,
        title,
        COALESCE(details, '') AS details,
        created_at
      FROM activity_logs
      ORDER BY created_at DESC
    `;

    const rows = await queryRowsSafe(activityLogsQuery, [], []);

    const filtered = (rows || [])
      .filter((row) => {
        if (!row) return false;
        if (row.action === 'marks_created') {
          return false;
        }
        if (row.action !== 'marks_updated') {
          return true;
        }

        const delta = parseMarkDeltaFromDetails(row.details);
        if (!delta) {
          return true;
        }

        return delta.previous !== delta.next;
      })
      .map((row) => ({
        id: 1000000000 + Number(row.id || 0),
        action: row.title || row.action || 'Activity',
        details: row.details || '',
        created_at: row.created_at,
        source: 'audit',
      }));

    res.json(filtered);
  } catch (error) {
    console.error('Activities analytics error:', error);
    next(error);
  }
});

// Get analytics payload for the dedicated analytics page (auto-refresh)
router.get('/realtime', authenticateToken, async (req, res, next) => {
  try {
    const overview = await getOverviewSnapshot();

    const yearPerformanceRows = await queryRowsSafe(
      `WITH student_years AS (
         SELECT DISTINCT year
         FROM users
         WHERE role = 'student'
           AND year IS NOT NULL
       ),
       marks_by_year AS (
         SELECT
           u.year,
           AVG(
             CASE
               WHEN im.max_marks > 0 THEN (im.marks::numeric / im.max_marks::numeric) * 100
               ELSE NULL
             END
           ) AS avg_marks
         FROM users u
         JOIN "InternalMarks" im ON im.student_id = u.id
         WHERE u.role = 'student'
           AND u.year IS NOT NULL
         GROUP BY u.year
       ),
       attendance_by_year AS (
         SELECT
           u.year,
           AVG(CASE WHEN a.present = 1 THEN 100 ELSE 0 END) AS avg_attendance
         FROM users u
         JOIN attendance a ON a.student_id = u.id
         WHERE u.role = 'student'
           AND u.year IS NOT NULL
         GROUP BY u.year
       ),
       student_avg_marks AS (
         SELECT
           u.year,
           u.id AS student_id,
           AVG(
             CASE
               WHEN im.max_marks > 0 THEN (im.marks::numeric / im.max_marks::numeric) * 100
               ELSE NULL
             END
           ) AS avg_percent
         FROM users u
         LEFT JOIN "InternalMarks" im ON im.student_id = u.id
         WHERE u.role = 'student'
           AND u.year IS NOT NULL
         GROUP BY u.year, u.id
       ),
       pass_rate_by_year AS (
         SELECT
           year,
           AVG(
             CASE
               WHEN avg_percent IS NULL THEN NULL
               WHEN avg_percent >= 40 THEN 100
               ELSE 0
             END
           ) AS pass_rate
         FROM student_avg_marks
         GROUP BY year
       )
       SELECT
         sy.year,
         ROUND(COALESCE(my.avg_marks, 0)::numeric, 2) AS avg_marks,
         ROUND(COALESCE(ay.avg_attendance, 0)::numeric, 2) AS attendance,
         ROUND(COALESCE(py.pass_rate, 0)::numeric, 2) AS pass_rate
       FROM student_years sy
       LEFT JOIN marks_by_year my ON my.year = sy.year
       LEFT JOIN attendance_by_year ay ON ay.year = sy.year
       LEFT JOIN pass_rate_by_year py ON py.year = sy.year
       ORDER BY sy.year`,
      [],
      []
    );

    const monthlyAttendanceRows = await queryRowsSafe(
      `SELECT
         DATE_TRUNC('month', a.date)::date AS month_start,
         ROUND(AVG(CASE WHEN a.present = 1 THEN 100 ELSE 0 END)::numeric, 2) AS percentage
       FROM attendance a
       WHERE a.date >= DATE_TRUNC('month', CURRENT_DATE) - INTERVAL '5 months'
       GROUP BY month_start
       ORDER BY month_start`,
      [],
      []
    );

    const subjectPerformanceRows = await queryRowsSafe(
      `SELECT
         s.id,
         COALESCE(NULLIF(TRIM(s.name), ''), s.code, 'Subject') AS subject_name,
         s.code,
         ROUND(
           AVG(
             CASE
               WHEN im.max_marks > 0 THEN (im.marks::numeric / im.max_marks::numeric) * 100
               ELSE NULL
             END
           )::numeric,
           2
         ) AS avg_marks
       FROM "InternalMarks" im
       JOIN subjects s ON s.id = im.subject_id
       GROUP BY s.id, s.name, s.code
       ORDER BY avg_marks DESC NULLS LAST, subject_name
       LIMIT 8`,
      [],
      []
    );

    const internshipCompaniesRows = await queryRowsSafe(
      `SELECT
         COALESCE(NULLIF(TRIM(company), ''), 'Unknown') AS company,
         COUNT(*)::int AS approved_count
       FROM internships
       WHERE status = 'approved'
       GROUP BY company
       ORDER BY approved_count DESC, company ASC
       LIMIT 8`,
      [],
      []
    );

    const facultyDesignationRows = await queryRowsSafe(
      `SELECT
         COALESCE(NULLIF(TRIM(designation), ''), INITCAP(role)) AS label,
         COUNT(*)::int AS count
       FROM users
       WHERE role IN ('professor', 'hod')
       GROUP BY label
       ORDER BY count DESC, label ASC`,
      [],
      []
    );

    const publicationRows = await queryRowsSafe(
      `SELECT
         COUNT(*)::int AS total_publications,
         COUNT(*) FILTER (
           WHERE date >= CURRENT_DATE - INTERVAL '1 year'
         )::int AS last_year_publications
       FROM professor_achievements`,
      [],
      [{ total_publications: 0, last_year_publications: 0 }]
    );

    const publicationSummary = publicationRows[0] || {};

    const monthKeys = getLastMonthKeys(6);
    const attendanceByMonth = new Map();
    monthlyAttendanceRows.forEach((row) => {
      const key = monthKeyFromDate(row.month_start);
      if (key) {
        attendanceByMonth.set(key, roundTo(row.percentage));
      }
    });

    const monthlyAttendance = monthKeys.map((key) => ({
      month: monthLabelFromKey(key),
      percentage: attendanceByMonth.has(key) ? attendanceByMonth.get(key) : 0,
    }));

    const yearPerformance = yearPerformanceRows.map((row) => ({
      year: formatYearLabel(row.year),
      avgMarks: roundTo(row.avg_marks),
      attendance: roundTo(row.attendance),
      passRate: roundTo(row.pass_rate),
    }));

    const subjectPerformance = subjectPerformanceRows.map((row) => ({
      subject: normalizeLabel(row.subject_name, normalizeLabel(row.code, 'Subject')),
      avgMarks: roundTo(row.avg_marks),
    }));

    const internshipByCompany = internshipCompaniesRows.map((row) => ({
      company: normalizeLabel(row.company, 'Unknown'),
      approved: toNumber(row.approved_count),
    }));

    const facultyBreakdown = facultyDesignationRows.map((row) => ({
      label: normalizeLabel(row.label, 'Faculty'),
      count: toNumber(row.count),
    }));

    res.set('Cache-Control', 'no-store');
    res.json({
      generatedAt: overview.generatedAt,
      overview: {
        totalStudents: overview.totalUsers,
        totalProfessors: overview.totalProfessors,
        totalHods: overview.totalHods,
        totalFaculty: overview.totalFaculty,
        totalClasses: overview.totalClasses,
        totalSubjects: overview.totalSubjects,
        avgAttendance: overview.avgAttendance,
        avgAttendanceChange: overview.avgAttendanceChange,
        avgMarks: overview.avgMarks,
        avgMarksChange: overview.avgMarksChange,
        passRate: overview.passRate,
        passRateChange: overview.passRateChange,
        internshipApprovalRate: overview.internshipApprovalRate,
        internshipApprovalRateChange: overview.internshipApprovalRateChange,
        studentFacultyRatio: overview.studentFacultyRatio,
        pendingApprovals: overview.pendingApprovals,
        activeComplaints: overview.activeComplaints,
        todayAttendance: overview.todayAttendance,
        departmentRank: overview.departmentRank,
      },
      charts: {
        yearPerformance,
        monthlyAttendance,
        subjectPerformance,
        internshipByCompany,
      },
      faculty: {
        professors: overview.totalProfessors,
        hods: overview.totalHods,
        admins: overview.totalAdmins,
        totalFaculty: overview.totalFaculty,
        studentFacultyRatio: overview.studentFacultyRatio,
        designationBreakdown: facultyBreakdown,
        publications: {
          total: toNumber(publicationSummary.total_publications),
          lastYear: toNumber(publicationSummary.last_year_publications),
        },
      },
    });
  } catch (error) {
    console.error('Realtime analytics error:', error);
    next(error);
  }
});

module.exports = router;
