const { executeQuery } = require('../config/database');
const { getIdNumberFromEmail } = require('../utils/idNumber');
const { ensureSubjectAttendanceSummaryTable } = require('./attendanceOverallTable');

const computePercentageExpression = `
  CASE
    WHEN sas.total_classes IS NULL OR sas.total_classes = 0 THEN NULL
    ELSE (sas.attended_classes / sas.total_classes) * 100
  END
`;

const incrementalAttendanceCondition = `
    (
      (sas.reporting_period_end IS NOT NULL AND a.date > sas.reporting_period_end)
      OR (
        sas.reporting_period_end IS NULL
        AND sas.updated_at IS NOT NULL
        AND a.created_at > sas.updated_at
      )
    )
`;

const baseSelect = `
  SELECT
    sas.student_id,
    u.name AS student_name,
    u.roll_number,
    u.email,
    sas.subject_id,
    subj.code AS subject_code,
    subj.name AS subject_name,
    sas.total_classes,
    sas.attended_classes,
    (
      SELECT COUNT(*)
      FROM attendance a
      WHERE a.student_id = sas.student_id
        AND a.subject_id = sas.subject_id
        AND ${incrementalAttendanceCondition}
    ) AS incremental_total_classes,
    (
      SELECT COUNT(*)
      FROM attendance a
      WHERE a.student_id = sas.student_id
        AND a.subject_id = sas.subject_id
        AND ${incrementalAttendanceCondition}
        AND a.present = 1
    ) AS incremental_attended_classes,
    COALESCE(sas.attendance_percentage, ${computePercentageExpression}) AS attendance_percentage,
    sas.reporting_period_start,
    sas.reporting_period_end
  FROM subject_attendance_summary sas
  INNER JOIN subjects subj ON subj.id = sas.subject_id
  INNER JOIN users u ON u.id = sas.student_id
`;

const formatRow = (row) => {
  const baseTotalClasses = row.total_classes !== null && row.total_classes !== undefined
    ? Number(row.total_classes)
    : null;
  const baseAttendedClasses = row.attended_classes !== null && row.attended_classes !== undefined
    ? Number(row.attended_classes)
    : null;
  const incrementalTotalClasses = row.incremental_total_classes !== null && row.incremental_total_classes !== undefined
    ? Number(row.incremental_total_classes)
    : 0;
  const incrementalAttendedClasses = row.incremental_attended_classes !== null && row.incremental_attended_classes !== undefined
    ? Number(row.incremental_attended_classes)
    : 0;

  const combinedTotalClasses = baseTotalClasses === null
    ? (incrementalTotalClasses > 0 ? incrementalTotalClasses : null)
    : baseTotalClasses + incrementalTotalClasses;

  const combinedAttendedClasses = baseAttendedClasses === null
    ? (combinedTotalClasses !== null ? incrementalAttendedClasses : null)
    : baseAttendedClasses + incrementalAttendedClasses;

  const attendancePercentage = combinedTotalClasses && combinedTotalClasses > 0 && combinedAttendedClasses !== null
    ? Number.parseFloat(((combinedAttendedClasses / combinedTotalClasses) * 100).toFixed(2))
    : null;

  return {
    student: {
      id: row.student_id,
      name: row.student_name,
      rollNumber: row.roll_number,
      email: row.email,
      idNumber: getIdNumberFromEmail(row.email)
    },
    subject: {
      id: row.subject_id,
      code: row.subject_code,
      name: row.subject_name
    },
    totalClasses: combinedTotalClasses,
    attendedClasses: combinedAttendedClasses,
    attendancePercentage,
    reportingPeriodStart: row.reporting_period_start || null,
    reportingPeriodEnd: row.reporting_period_end || null
  };
};

const buildClassFilters = (filters = {}) => {
  const conditions = [];
  const params = [];

  if (filters.classId) {
    conditions.push('c.id = ?');
    params.push(filters.classId);
  }

  if (filters.year) {
    conditions.push('c.year = ?');
    params.push(filters.year);
  }

  if (filters.semester) {
    conditions.push('c.semester = ?');
    params.push(filters.semester);
  }

  if (filters.section) {
    conditions.push('c.section = ?');
    params.push(filters.section);
  }

  if (filters.department) {
    conditions.push('c.department = ?');
    params.push(filters.department);
  }

  if (filters.studentId) {
    conditions.push('sas.student_id = ?');
    params.push(filters.studentId);
  }

  if (filters.subjectId) {
    conditions.push('sas.subject_id = ?');
    params.push(filters.subjectId);
  }

  if (filters.subjectCode) {
    conditions.push('subj.code = ?');
    params.push(filters.subjectCode);
  }

  if (filters.reportingPeriodStart) {
    conditions.push('sas.reporting_period_start = ?');
    params.push(filters.reportingPeriodStart);
  }

  if (filters.reportingPeriodEnd) {
    conditions.push('sas.reporting_period_end = ?');
    params.push(filters.reportingPeriodEnd);
  }

  return { conditions, params };
};

const getClassAttendanceSummary = async (filters = {}) => {
  await ensureSubjectAttendanceSummaryTable();
  const { conditions, params } = buildClassFilters(filters);

  let query = `${baseSelect}
    INNER JOIN student_classes sc ON sc.student_id = sas.student_id
    INNER JOIN classes c ON c.id = sc.class_id
  `;

  if (conditions.length) {
    query += ` WHERE ${conditions.join(' AND ')}`;
  }

  query += ' ORDER BY subj.code ASC, u.roll_number ASC';

  const [rows] = await executeQuery(query, params);
  return rows.map(formatRow);
};

const getStudentAttendanceSummary = async (studentId, filters = {}) => {
  if (!studentId) {
    return [];
  }

  await ensureSubjectAttendanceSummaryTable();
  const conditions = ['sas.student_id = ?'];
  const params = [studentId];

  if (filters.subjectId) {
    conditions.push('sas.subject_id = ?');
    params.push(filters.subjectId);
  }

  if (filters.subjectCode) {
    conditions.push('subj.code = ?');
    params.push(filters.subjectCode);
  }

  if (filters.reportingPeriodStart) {
    conditions.push('sas.reporting_period_start = ?');
    params.push(filters.reportingPeriodStart);
  }

  if (filters.reportingPeriodEnd) {
    conditions.push('sas.reporting_period_end = ?');
    params.push(filters.reportingPeriodEnd);
  }

  const query = `${baseSelect}
    WHERE ${conditions.join(' AND ')}
    ORDER BY subj.code ASC`;

  const [rows] = await executeQuery(query, params);
  return rows.map(formatRow);
};

module.exports = {
  getClassAttendanceSummary,
  getStudentAttendanceSummary
};
