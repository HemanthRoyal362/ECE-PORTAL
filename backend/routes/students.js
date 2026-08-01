const express = require('express');
const { executeQuery } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const bcrypt = require('bcryptjs');
const { resolveProfileImage } = require('../utils/images');
const sanitizePhone = require('../utils/phone');
const { getStudentAttendanceSummary } = require('../services/attendanceOverallService');
const { getIdNumberFromEmail } = require('../utils/idNumber');
const router = express.Router();

const normalizeAttendancePercentage = (value) => {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return 0;
  return Number(numericValue.toFixed(2));
};

const computeOverallAttendanceFromSummaries = (attendanceSummaries = []) => {
  if (!Array.isArray(attendanceSummaries) || attendanceSummaries.length === 0) {
    return null;
  }

  let totalClassesSum = 0;
  let attendedClassesSum = 0;
  let hasClassTotals = false;

  attendanceSummaries.forEach(summary => {
    const totalClasses = Number(summary?.totalClasses);
    const attendedClasses = Number(summary?.attendedClasses);

    if (
      Number.isFinite(totalClasses) &&
      Number.isFinite(attendedClasses) &&
      totalClasses > 0 &&
      attendedClasses >= 0
    ) {
      totalClassesSum += totalClasses;
      attendedClassesSum += attendedClasses;
      hasClassTotals = true;
    }
  });

  if (hasClassTotals && totalClassesSum > 0) {
    return Number.parseFloat(
      ((attendedClassesSum / totalClassesSum) * 100).toFixed(2)
    );
  }

  const percentageValues = attendanceSummaries
    .map(summary =>
      summary?.attendancePercentage !== null && summary?.attendancePercentage !== undefined
        ? Number(summary.attendancePercentage)
        : null
    )
    .filter(value => value !== null && Number.isFinite(value));

  if (percentageValues.length > 0) {
    const percentageSum = percentageValues.reduce((sum, value) => sum + value, 0);
    return Number.parseFloat((percentageSum / percentageValues.length).toFixed(2));
  }

  return null;
};

// Get classmates
router.get('/classmates', authenticateToken, async (req, res, next) => {
  try {
    const { year, semester, section } = req.query;

    if (!year || !semester || !section) {
      return res.status(400).json({ error: 'Year, semester, and section are required' });
    }

    const [rows] = await executeQuery(`
      SELECT
        u.id,
        u.name,
        u.email,
        u.roll_number,
        u.phone,
        u.profile_image,
        AVG(CASE WHEN a.present = 1 THEN 1.0 ELSE 0.0 END) * 100 as attendance_percentage
      FROM users u
      LEFT JOIN attendance a ON u.id = a.student_id
      WHERE u.role = ? AND u.year = ? AND u.semester = ? AND u.section = ?
      GROUP BY u.id, u.name, u.email, u.roll_number, u.phone, u.profile_image
      ORDER BY CAST(u.roll_number AS UNSIGNED)
    `, ['student', year, semester, section]);

    const classmates = rows || [];
    const formatted = await Promise.all(
      classmates.map(async student => ({
        id: student.id.toString(),
        name: student.name,
        email: student.email,
        idNumber: getIdNumberFromEmail(student.email),
        rollNumber: student.roll_number,
        phone: student.phone,
        profileImage: await resolveProfileImage(student.profile_image),
        attendancePercentage: normalizeAttendancePercentage(student.attendance_percentage)
      }))
    );
    res.json(formatted);
  } catch (error) {
    console.error('Classmates fetch error:', error);
    next(error);
  }
});

// Get all students with filtering
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    if (req.user.role === 'student') {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const { classId, year, semester, section, subjectId } = req.query;

    let filterYear = year;
    let filterSemester = semester;

    if (subjectId && (!filterYear || !filterSemester)) {
      const [subjectRows] = await executeQuery(
        'SELECT year, semester FROM subjects WHERE id = ?',
        [subjectId]
      );
      const subj = subjectRows[0];
      if (subj) {
        if (!filterYear) filterYear = subj.year;
        if (!filterSemester) filterSemester = subj.semester;
      }
    }

    let query = `
      SELECT
        u.id,
        u.name,
        u.email,
        u.role,
        u.department,
        u.year,
        u.semester,
        u.section,
        u.roll_number,
        u.phone,
        u.date_of_birth,
        u.address,
        u.parent_contact,
        u.blood_group,
        u.admission_year,
        u.profile_image,
        c.year as class_year,
        c.semester as class_semester,
        c.section as class_section,
        AVG(a.present) * 100 as attendance_percentage,
        ar.cgpa
      FROM users u
      LEFT JOIN student_classes sc ON u.id = sc.student_id
      LEFT JOIN classes c ON sc.class_id = c.id
      LEFT JOIN attendance a ON u.id = a.student_id
      LEFT JOIN academic_records ar ON u.id = ar.student_id AND ar.year = u.year
      WHERE u.role = ?
    `;

    const params = ['student'];

    if (classId) {
      query += ' AND sc.class_id = ?';
      params.push(classId);
    }

    if (filterYear) {
      query += ' AND u.year = ?';
      params.push(filterYear);
    }

    if (filterSemester) {
      query += ' AND u.semester = ?';
      params.push(filterSemester);
    }

    if (section) {
      query += ' AND u.section = ?';
      params.push(section);
    }

    query += ` GROUP BY
      u.id,
      u.name,
      u.email,
      u.role,
      u.department,
      u.year,
      u.semester,
      u.section,
      u.roll_number,
      u.phone,
      u.date_of_birth,
      u.address,
      u.parent_contact,
      u.blood_group,
      u.admission_year,
      u.profile_image,
      c.year,
      c.semester,
      c.section,
      ar.cgpa
      ORDER BY u.year, u.semester, u.section, CAST(u.roll_number AS UNSIGNED)`;

    const [rows] = await executeQuery(query, params);
    const students = rows || [];

    const formatted = await Promise.all(
      students.map(async student => ({
        id: student.id.toString(),
        name: student.name,
        email: student.email,
        idNumber: getIdNumberFromEmail(student.email),
        roll_number: student.roll_number,
        rollNumber: student.roll_number,
        role: student.role,
        department: student.department,
        year: student.year,
        semester: student.semester,
        section: student.section,
        phone: student.phone,
        dateOfBirth: student.date_of_birth,
        address: student.address,
        parentContact: student.parent_contact,
        bloodGroup: student.blood_group,
        admissionYear: student.admission_year,
        profileImage: await resolveProfileImage(student.profile_image),
        attendancePercentage: normalizeAttendancePercentage(student.attendance_percentage),
        cgpa: student.cgpa || 0,
      }))
    );
    res.json(formatted);
  } catch (error) {
    console.error('Students fetch error:', error);
    next(error);
  }
});

router.put('/:id(\\d+)/profile', authenticateToken, async (req, res, next) => {
  try {
    const studentId = parseInt(req.params.id, 10);
    if (req.user.role !== 'admin' && req.user.id !== studentId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const {
      phone: rawPhone,
      profileImage,
      name,
      email,
      dateOfBirth,
      address,
      bloodGroup,
      rollNumber,
      year,
      semester,
      section,
    } = req.body;
    const phone = sanitizePhone(rawPhone);

    const fields = [];
    const params = [];
    if (phone !== undefined) {
      fields.push('phone = ?');
      params.push(phone);
    }
    if (profileImage !== undefined) {
      fields.push('profile_image = ?');
      params.push(profileImage);
    }
    if (name !== undefined) {
      fields.push('name = ?');
      params.push(name);
    }
    if (email !== undefined) {
      fields.push('email = ?');
      params.push(email);
    }
    if (dateOfBirth !== undefined) {
      fields.push('date_of_birth = ?');
      params.push(dateOfBirth);
    }
    if (address !== undefined) {
      fields.push('address = ?');
      params.push(address);
    }
    if (bloodGroup !== undefined) {
      fields.push('blood_group = ?');
      params.push(bloodGroup);
    }
    if (rollNumber !== undefined) {
      fields.push('roll_number = ?');
      params.push(rollNumber);
    }
    if (year !== undefined) {
      fields.push('year = ?');
      params.push(year);
    }
    if (semester !== undefined) {
      fields.push('semester = ?');
      params.push(semester);
    }
    if (section !== undefined) {
      fields.push('section = ?');
      params.push(section);
    }
    if (!fields.length)
      return res.status(400).json({ error: 'No fields to update' });
    params.push(studentId);
    await executeQuery(
      `UPDATE users SET ${fields.join(', ')}, updated_at = NOW() WHERE id = ? AND role = 'student'`,
      params
    );
    const [rows] = await executeQuery(
      `SELECT id,name,email,phone,profile_image,date_of_birth,address,blood_group,roll_number,year,semester,section
       FROM users WHERE id = ? AND role = 'student'`,
      [studentId]
    );
    const s = rows[0];
    res.json({
      id: s.id.toString(),
      name: s.name,
      email: s.email,
      idNumber: getIdNumberFromEmail(s.email),
      phone: s.phone,
      profileImage: await resolveProfileImage(s.profile_image),
      dateOfBirth: s.date_of_birth,
      address: s.address,
      bloodGroup: s.blood_group,
      rollNumber: s.roll_number,
      year: s.year,
      semester: s.semester,
      section: s.section,
    });
  } catch (error) {
    console.error('Student profile update error:', error);
    next(error);
  }
});

router.get('/:id(\\d+)/profile', authenticateToken, async (req, res, next) => {
  try {
    const studentId = parseInt(req.params.id, 10);
    if (req.user.role !== 'admin' && req.user.id !== studentId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }
    const [rows] = await executeQuery(
      `SELECT id,name,email,phone,profile_image,date_of_birth,address,blood_group,roll_number,year,semester,section
       FROM users WHERE id = ? AND role = 'student'`,
      [studentId]
    );
    const s = rows[0];
    if (!s) {
      return res.status(404).json({ error: 'Student not found' });
    }
    res.json({
      id: s.id.toString(),
      name: s.name,
      email: s.email,
      idNumber: getIdNumberFromEmail(s.email),
      phone: s.phone,
      profileImage: await resolveProfileImage(s.profile_image),
      dateOfBirth: s.date_of_birth,
      address: s.address,
      bloodGroup: s.blood_group,
      rollNumber: s.roll_number,
      year: s.year,
      semester: s.semester,
      section: s.section,
    });
  } catch (error) {
    console.error('Student profile fetch error:', error);
    next(error);
  }
});

// Get student's subjects
router.get('/:studentId(\\d+)/subjects', authenticateToken, async (req, res, next) => {
  try {
    const { studentId } = req.params;
    
    const [rows] = await executeQuery(`
      SELECT
        s.id,
        s.name,
        s.code,
        s.credits,
        s.type,
        MAX(CASE WHEN im.type = 'mid1' THEN im.marks END) AS mid1,
        MAX(CASE WHEN im.type = 'mid2' THEN im.marks END) AS mid2,
        MAX(CASE WHEN im.type = 'mid3' THEN im.marks END) AS mid3,
        MAX(CASE WHEN im.type = 'mid1' THEN im.max_marks END) AS mid1Max,
        MAX(CASE WHEN im.type = 'mid2' THEN im.max_marks END) AS mid2Max,
        MAX(CASE WHEN im.type = 'mid3' THEN im.max_marks END) AS mid3Max,
        COUNT(a.id) as total_classes,
        SUM(CASE WHEN a.present = 1 THEN 1 ELSE 0 END) as attended_classes
      FROM subjects s
      INNER JOIN users u ON s.year = u.year AND s.semester = u.semester
      LEFT JOIN InternalMarks im ON s.id = im.subject_id AND im.student_id = u.id
      LEFT JOIN attendance a ON a.student_id = u.id AND a.subject_id = s.id
      WHERE u.id = ?
      GROUP BY s.id, s.name, s.code, s.credits, s.type
    `, [studentId]);
    
    const subjects = rows || [];
    const attendanceSummaries = await getStudentAttendanceSummary(studentId);
    const attendanceSummaryMap = new Map(
      (attendanceSummaries || []).map(summary => [summary.subject.id.toString(), summary])
    );

    const formattedSubjects = subjects.map(subject => {
      const summary = attendanceSummaryMap.get(subject.id.toString());

      const totalClassesRaw =
        summary?.totalClasses ?? (subject.total_classes !== null ? subject.total_classes : null);
      const attendedClassesRaw =
        summary?.attendedClasses ?? (subject.attended_classes !== null ? subject.attended_classes : null);

      const totalClasses =
        typeof totalClassesRaw === 'number' ? totalClassesRaw : totalClassesRaw ? Number(totalClassesRaw) : null;
      const attendedClasses =
        typeof attendedClassesRaw === 'number' ? attendedClassesRaw : attendedClassesRaw ? Number(attendedClassesRaw) : null;

      const attendancePercentageRaw =
        summary?.attendancePercentage ??
        (totalClasses && totalClasses > 0 && attendedClasses !== null
          ? (attendedClasses / totalClasses) * 100
          : null);

      const mid1 = subject.mid1 ?? 0;
      const mid2 = subject.mid2 ?? 0;
      const mid3 = subject.mid3 ?? 0;
      const mid1Max = subject.mid1Max ?? 20;
      const mid2Max = subject.mid2Max ?? 20;
      const mid3Max = subject.mid3Max ?? 20;
      const mids = [mid1, mid2, mid3];
      const midMax = [mid1Max, mid2Max, mid3Max];
      const topTwo = mids.sort((a, b) => b - a).slice(0, 2);
      const topTwoMax = midMax.sort((a, b) => b - a).slice(0, 2);
      const topTwoSum = (topTwo[0] ?? 0) + (topTwo[1] ?? 0);
      const topTwoMaxSum = (topTwoMax[0] ?? 0) + (topTwoMax[1] ?? 0);
      const internal40 = topTwoMaxSum
        ? Math.round((topTwoSum / topTwoMaxSum) * 40)
        : 0;

      return {
        id: subject.id.toString(),
        name: subject.name,
        code: subject.code,
        credits: subject.credits,
        type: subject.type,
        mid1: Math.round(mid1),
        mid2: Math.round(mid2),
        mid3: Math.round(mid3),
        internal: internal40,
        internalTotal: 40,
        attendance:
          attendancePercentageRaw !== null && attendancePercentageRaw !== undefined
            ? normalizeAttendancePercentage(attendancePercentageRaw)
            : 0,
      };
    });
    
    res.json(formattedSubjects);
  } catch (error) {
    console.error('Student subjects fetch error:', error);
    next(error);
  }
});

// Get detailed student information
router.get('/:id(\\d+)/details', authenticateToken, async (req, res, next) => {
  try {
    const { id } = req.params;

    // Basic student info with current CGPA and overall attendance
    const [studentRows] = await executeQuery(`
      SELECT u.*,
             IFNULL(att.attendance_percentage, 0) AS attendance_percentage,
             ar.cgpa
      FROM users u
      LEFT JOIN (
        SELECT student_id, AVG(CAST(present AS float)) * 100 AS attendance_percentage
        FROM attendance
        GROUP BY student_id
      ) att ON u.id = att.student_id
      LEFT JOIN academic_records ar ON u.id = ar.student_id AND ar.year = u.year
      WHERE u.id = ? AND u.role = 'student'
    `, [id]);

    const student = studentRows[0];
    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    // Current subjects with marks and attendance
    const [subjectsResRows] = await executeQuery(`
      SELECT
        s.id,
        s.name,
        s.code,
        s.credits,
        s.type,
        IFNULL(AVG(m.marks), 0) as marks,
        COUNT(a.id) as total_classes,
        SUM(CASE WHEN a.present = 1 THEN 1 ELSE 0 END) as attended_classes
      FROM subjects s
      INNER JOIN users u ON s.year = u.year AND s.semester = u.semester
      LEFT JOIN marks m ON s.id = m.subject_id AND m.student_id = u.id
      LEFT JOIN attendance a ON a.student_id = u.id AND a.subject_id = s.id
      WHERE u.id = ?
      GROUP BY s.id, s.name, s.code, s.credits, s.type
    `, [id]);

    const attendanceSummaries = await getStudentAttendanceSummary(id);
    const overallAttendanceFromSummary = computeOverallAttendanceFromSummaries(attendanceSummaries);
    const attendanceSummaryMap = new Map(
      (attendanceSummaries || []).map(summary => [summary.subject.id.toString(), summary])
    );

    const currentSubjects = (subjectsResRows || []).map(subject => {
      const summary = attendanceSummaryMap.get(subject.id.toString());

      const totalClassesRaw =
        summary?.totalClasses ?? (subject.total_classes !== null ? subject.total_classes : null);
      const attendedClassesRaw =
        summary?.attendedClasses ?? (subject.attended_classes !== null ? subject.attended_classes : null);

      const totalClasses =
        typeof totalClassesRaw === 'number' ? totalClassesRaw : totalClassesRaw ? Number(totalClassesRaw) : null;
      const attendedClasses =
        typeof attendedClassesRaw === 'number' ? attendedClassesRaw : attendedClassesRaw ? Number(attendedClassesRaw) : null;

      const attendancePercentageRaw =
        summary?.attendancePercentage ??
        (totalClasses && totalClasses > 0 && attendedClasses !== null
          ? (attendedClasses / totalClasses) * 100
          : null);

      const reportingPeriodStart = summary?.reportingPeriodStart ?? null;
      const reportingPeriodEnd = summary?.reportingPeriodEnd ?? null;

      return {
        id: subject.id.toString(),
        name: subject.name,
        code: subject.code,
        credits: subject.credits,
        type: subject.type,
        marks: Math.round(subject.marks || 0),
        attendance:
          attendancePercentageRaw !== null && attendancePercentageRaw !== undefined
            ? normalizeAttendancePercentage(attendancePercentageRaw)
            : 0,
        totalClasses,
        attendedClasses,
        attendancePercentage:
          attendancePercentageRaw !== null && attendancePercentageRaw !== undefined
            ? normalizeAttendancePercentage(attendancePercentageRaw)
            : null,
        reportingPeriodStart,
        reportingPeriodEnd
      };
    });

    // Semester-wise GPA records
    const [semestersRows] = await executeQuery(`
      SELECT year, semester, sgpa, cgpa
      FROM academic_records
      WHERE student_id = ?
      ORDER BY year, semester
    `, [id]);

    const semesterRecords = (semestersRows || []).map(r => ({
      semester: `Year ${r.year} - Sem ${r.semester}`,
      sgpa: r.sgpa,
      cgpa: r.cgpa
    }));

    // Attendance history (monthly) and overall percentage
    const [attendanceHistoryRows] = await executeQuery(`
      SELECT
        FORMAT(MIN(a.date), 'MMM') as month,
        ROUND(
          (SUM(CASE WHEN a.present = 1 THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(*), 0))::numeric,
          2
        ) as percentage
      FROM attendance a
      JOIN subjects s ON a.subject_id = s.id
      JOIN users u ON a.student_id = u.id
      WHERE a.student_id = ? AND s.year = u.year AND s.semester = u.semester
      GROUP BY YEAR(a.date), MONTH(a.date)
      ORDER BY YEAR(a.date), MONTH(a.date)
    `, [id]);

    const attendanceHistory = (attendanceHistoryRows || []).map(row => ({
      month: row.month,
      attendance: row.percentage
    }));

    let attendance = overallAttendanceFromSummary;
    if (attendance === null) {
      if (!attendanceSummaries || attendanceSummaries.length === 0) {
        console.warn(
          `Attendance summaries not found for student ${id}; falling back to aggregate query.`
        );
      } else {
        console.warn(
          `Attendance summaries incomplete for student ${id}; falling back to aggregate query.`
        );
      }

      const [overallAttendanceRows] = await executeQuery(`
        SELECT
          ROUND(
            (SUM(CASE WHEN a.present = 1 THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(*), 0))::numeric,
            2
          ) as percentage
        FROM attendance a
        JOIN subjects s ON a.subject_id = s.id
        JOIN users u ON a.student_id = u.id
        WHERE a.student_id = ? AND s.year = u.year AND s.semester = u.semester
      `, [id]);

      attendance = overallAttendanceRows[0]?.percentage || 0;
    }

    res.json({
      id: student.id.toString(),
      name: student.name,
      email: student.email,
      idNumber: getIdNumberFromEmail(student.email),
      rollNumber: student.roll_number,
      phone: student.phone,
      year: student.year,
      semester: student.semester,
      section: student.section,
      profileImage: await resolveProfileImage(student.profile_image),
      dateOfBirth: student.date_of_birth,
      address: student.address,
      parentContact: student.parent_contact,
      bloodGroup: student.blood_group,
      admissionYear: student.admission_year,
      currentGPA: student.cgpa || 0,
      attendance: normalizeAttendancePercentage(attendance),
      currentSubjects,
      semesterRecords,
      attendanceHistory
    });
  } catch (error) {
    console.error('Student details fetch error:', error);
    next(error);
  }
});

// Get alumni
router.get('/alumni', authenticateToken, async (req, res, next) => {
  try {
    const result = await executeQuery(
      'SELECT id, name, email, department, graduation_year, phone, linkedin_profile, current_company, current_position FROM users WHERE role = ? ORDER BY graduation_year DESC',
      ['alumni']
    );

    const [rows] = await executeQuery(
      'SELECT id, name, email, department, graduation_year, phone, linkedin_profile, current_company, current_position FROM users WHERE role = ? ORDER BY graduation_year DESC',
      ['alumni']
    );

    res.json(rows || []);
  } catch (error) {
    console.error('Alumni fetch error:', error);
    next(error);
  }
});

// Get a single student by ID
router.get('/:id(\\d+)', authenticateToken, async (req, res, next) => {
  try {
    const { id } = req.params;

    const query = `
      SELECT u.*,
             IFNULL(att.attendance_percentage, 0) AS attendance_percentage,
             ar.cgpa
      FROM users u
      LEFT JOIN (
        SELECT student_id, AVG(CAST(present AS float)) * 100 AS attendance_percentage
        FROM attendance
        GROUP BY student_id
      ) att ON u.id = att.student_id
      LEFT JOIN academic_records ar ON u.id = ar.student_id AND ar.year = u.year
      WHERE u.id = ? AND u.role = 'student'
    `;

    const [rows] = await executeQuery(query, [id]);
    const student = rows[0];

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const attendanceSummaries = await getStudentAttendanceSummary(id);
    let attendancePercentageValue = computeOverallAttendanceFromSummaries(attendanceSummaries);

    if (attendancePercentageValue === null) {
      if (!attendanceSummaries || attendanceSummaries.length === 0) {
        console.warn(
          `Attendance summaries not found for student ${id}; using aggregate attendance percentage.`
        );
      } else {
        console.warn(
          `Attendance summaries incomplete for student ${id}; using aggregate attendance percentage.`
        );
      }

      attendancePercentageValue = Number(student.attendance_percentage || 0);
    }

    res.json({
      id: student.id.toString(),
      name: student.name,
      email: student.email,
      idNumber: getIdNumberFromEmail(student.email),
      rollNumber: student.roll_number,
      phone: student.phone,
      year: student.year,
      semester: student.semester,
      section: student.section,
      profileImage: await resolveProfileImage(student.profile_image),
      dateOfBirth: student.date_of_birth,
      address: student.address,
      parentContact: student.parent_contact,
      bloodGroup: student.blood_group,
      admissionYear: student.admission_year,
      attendancePercentage: normalizeAttendancePercentage(attendancePercentageValue),
      cgpa: student.cgpa || 0,
    });
  } catch (error) {
    console.error('Student fetch error:', error);
    next(error);
  }
});

module.exports = router;
