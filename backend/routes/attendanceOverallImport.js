const express = require('express');
const multer = require('multer');
const XLSX = require('xlsx');
const { authenticateToken } = require('../middleware/auth');
const { executeQuery } = require('../config/database');
const { importAttendanceOverall } = require('../services/attendanceOverallImporter');
const { getIdNumberFromEmail } = require('../utils/idNumber');
const {
  getClassAttendanceSummary,
  getStudentAttendanceSummary
} = require('../services/attendanceOverallService');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB
  }
});

const EXCEL_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const parseBooleanParam = (value, fallback = false) => {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'boolean') return value;
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'y'].includes(normalized)) return true;
  if (['false', '0', 'no', 'n'].includes(normalized)) return false;
  return fallback;
};

const parseYearParam = (value) => {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const normalized = String(value).trim().toLowerCase();
  if (normalized === 'all') return 'all';
  const parsed = Number(normalized);
  return Number.isInteger(parsed) ? parsed : null;
};

const parseSemesterParam = (value) => {
  if (value === undefined || value === null || value === '') {
    const month = new Date().getMonth() + 1;
    return month >= 6 && month <= 11 ? 1 : 2;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && [1, 2].includes(parsed) ? parsed : null;
};

const sanitizeSheetName = (value) => {
  const cleaned = String(value || 'Attendance Template')
    .replace(/[\\/*?:[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const fallback = cleaned || 'Attendance Template';
  return fallback.slice(0, 31);
};

const sanitizeFilePart = (value) =>
  String(value || 'template')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();

const toExcelColumn = (index) => {
  let n = index + 1;
  let label = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    label = String.fromCharCode(65 + rem) + label;
    n = Math.floor((n - 1) / 26);
  }
  return label;
};

const buildTemplateSheet = (students, subjects, options = {}) => {
  const includeTotals = Boolean(options.includeTotals);
  const sectionLabelPrefix = options.sectionLabelPrefix || 'Section-';

  const baseHeaderTop = ['S.No', 'Roll No.', 'ID Number', 'Name of the Student', 'Section', 'Email'];
  const baseHeaderBottom = ['', '', '', '', '', ''];

  const topRow = [...baseHeaderTop];
  const bottomRow = [...baseHeaderBottom];
  const merges = [
    XLSX.utils.decode_range('A1:A2'),
    XLSX.utils.decode_range('B1:B2'),
    XLSX.utils.decode_range('C1:C2'),
    XLSX.utils.decode_range('D1:D2'),
    XLSX.utils.decode_range('E1:E2'),
    XLSX.utils.decode_range('F1:F2')
  ];

  subjects.forEach((subject) => {
    const title = subject.name ? String(subject.name).trim() : String(subject.code || '').trim();
    const startCol = topRow.length;
    topRow.push(title, '');
    bottomRow.push('CC', 'CA');
    merges.push(
      XLSX.utils.decode_range(`${toExcelColumn(startCol)}1:${toExcelColumn(startCol + 1)}1`)
    );
  });

  if (includeTotals) {
    const totalStart = topRow.length;
    topRow.push('TOTAL', '');
    bottomRow.push('CC', 'CA');
    merges.push(
      XLSX.utils.decode_range(`${toExcelColumn(totalStart)}1:${toExcelColumn(totalStart + 1)}1`)
    );

    const percentCol = topRow.length;
    topRow.push('%');
    bottomRow.push('');
    merges.push(
      XLSX.utils.decode_range(`${toExcelColumn(percentCol)}1:${toExcelColumn(percentCol)}2`)
    );
  }

  const rows = [topRow, bottomRow];

  students.forEach((student, index) => {
    const dataRow = [
      index + 1,
      student.roll_number || '',
      getIdNumberFromEmail(student.email) || '',
      student.name || '',
      `${sectionLabelPrefix}${student.section || ''}`,
      student.email || ''
    ];

    subjects.forEach(() => {
      dataRow.push('', '');
    });

    if (includeTotals) {
      dataRow.push('', '', '');
    }

    rows.push(dataRow);
  });

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet['!merges'] = merges;

  // Keep email in template for import mapping, but hide it from users.
  const cols = [
    { wch: 8 },
    { wch: 10 },
    { wch: 14 },
    { wch: 34 },
    { wch: 12 },
    { wch: 28, hidden: true }
  ];

  subjects.forEach(() => {
    cols.push({ wch: 7 }, { wch: 7 });
  });

  if (includeTotals) {
    cols.push({ wch: 7 }, { wch: 7 }, { wch: 7 });
  }

  worksheet['!cols'] = cols;

  return worksheet;
};

const fetchStudentsForTemplate = async ({ year, semester, section }) => {
  const conditions = [`role = 'student'`, 'semester = ?'];
  const params = [semester];

  if (year !== 'all') {
    conditions.push('year = ?');
    params.push(year);
  }

  if (section !== 'all') {
    conditions.push('section = ?');
    params.push(section);
  }

  const [rows] = await executeQuery(
    `SELECT id, name, email, roll_number, section, year
       FROM users
      WHERE ${conditions.join(' AND ')}
      ORDER BY year ASC,
               section ASC,
               (CASE
                  WHEN TRIM(COALESCE(roll_number, '')) ~ '^[0-9]+$'
                  THEN TRIM(roll_number)::INTEGER
                  ELSE 999999
                END) ASC,
               roll_number ASC,
               name ASC`,
    params
  );

  return rows;
};

const fetchSubjectsForTemplate = async ({ year, semester, allSubjects, subjectId }) => {
  if (!allSubjects) {
    const conditions = ['id = ?', 'semester = ?'];
    const params = [subjectId, semester];

    if (year !== 'all') {
      conditions.push('year = ?');
      params.push(year);
    }

    const [rows] = await executeQuery(
      `SELECT id, name, code, year
         FROM subjects
        WHERE ${conditions.join(' AND ')}`,
      params
    );

    if (!rows.length) {
      return { byYear: new Map(), selectedSubjectMissing: true };
    }

    const byYear = new Map();
    byYear.set(Number(rows[0].year), rows);
    return { byYear, selectedSubjectMissing: false };
  }

  const conditions = ['semester = ?'];
  const params = [semester];

  if (year !== 'all') {
    conditions.push('year = ?');
    params.push(year);
  }

  const [rows] = await executeQuery(
    `SELECT id, name, code, year
       FROM subjects
      WHERE ${conditions.join(' AND ')}
      ORDER BY year ASC, name ASC`,
    params
  );

  const byYear = new Map();
  rows.forEach((row) => {
    const key = Number(row.year);
    if (!byYear.has(key)) {
      byYear.set(key, []);
    }
    byYear.get(key).push(row);
  });

  return { byYear, selectedSubjectMissing: false };
};

router.get('/template', authenticateToken, async (req, res, next) => {
  try {
    const year = parseYearParam(req.query.year);
    const sectionParam = req.query.section ? String(req.query.section).trim() : 'all';
    const section = sectionParam.toLowerCase() === 'all' ? 'all' : sectionParam.toUpperCase();
    const semester = parseSemesterParam(req.query.semester);
    const allSubjects = parseBooleanParam(req.query.allSubjects, true);
    const subjectIdRaw = req.query.subjectId;
    const subjectId = subjectIdRaw === undefined || subjectIdRaw === null || subjectIdRaw === ''
      ? null
      : Number(subjectIdRaw);

    if (year === null) {
      return res.status(400).json({ error: 'A valid year is required (1-4 or all).' });
    }

    if (year !== 'all' && ![1, 2, 3, 4].includes(year)) {
      return res.status(400).json({ error: 'Year must be between 1 and 4, or all.' });
    }

    if (![1, 2].includes(semester)) {
      return res.status(400).json({ error: 'A valid semester is required (1 or 2).' });
    }

    if (!allSubjects && (subjectId === null || Number.isNaN(subjectId))) {
      return res.status(400).json({ error: 'A valid subject is required when not selecting all subjects.' });
    }

    if (year === 'all' && !allSubjects) {
      return res.status(400).json({ error: 'Single-subject template is supported only for a specific year.' });
    }

    const students = await fetchStudentsForTemplate({ year, semester, section });
    const { byYear, selectedSubjectMissing } = await fetchSubjectsForTemplate({
      year,
      semester,
      allSubjects,
      subjectId
    });

    if (selectedSubjectMissing) {
      return res.status(404).json({ error: 'Selected subject was not found for the chosen semester.' });
    }

    const workbook = XLSX.utils.book_new();

    const addSheetForYear = (yearNumber, yearStudents, yearSubjects) => {
      const scopedStudents = (yearStudents || []).filter((student) => Number(student.year) === yearNumber);
      const sheetTitle = section === 'all'
        ? `E${yearNumber} All Sections`
        : `E${yearNumber} Section-${section}`;

      const worksheet = buildTemplateSheet(scopedStudents, yearSubjects || [], {
        includeTotals: allSubjects,
        sectionLabelPrefix: 'Section-'
      });
      XLSX.utils.book_append_sheet(workbook, worksheet, sanitizeSheetName(sheetTitle));
    };

    if (year === 'all') {
      for (const yearNumber of [1, 2, 3, 4]) {
        const yearSubjects = byYear.get(yearNumber) || [];
        addSheetForYear(yearNumber, students, yearSubjects);
      }
    } else {
      const yearSubjects = byYear.get(Number(year)) || [];
      addSheetForYear(Number(year), students, yearSubjects);
    }

    if (!workbook.SheetNames.length) {
      const fallbackSheet = buildTemplateSheet([], [], { includeTotals: allSubjects });
      XLSX.utils.book_append_sheet(workbook, fallbackSheet, 'Attendance Template');
    }

    const yearLabel = year === 'all' ? 'all_years' : `year_${year}`;
    const sectionLabel = section === 'all' ? 'all_sections' : `section_${sanitizeFilePart(section)}`;
    const subjectLabel = allSubjects ? 'all_subjects' : `subject_${subjectId}`;
    const filename = `attendance_template_${yearLabel}_sem_${semester}_${sectionLabel}_${subjectLabel}.xlsx`;

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Type', EXCEL_MIME);
    res.setHeader('Content-Disposition', `attachment; filename=\"${filename}\"`);
    res.send(buffer);
  } catch (error) {
    next(error);
  }
});

router.post('/import', authenticateToken, upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: 'Import file is required' });
    }

    const result = await importAttendanceOverall(req.file.buffer, {
      uploadedBy: req.user?.id || null,
      originalName: req.file.originalname,
      reportingPeriodStart: req.body?.reportingPeriodStart || null,
      reportingPeriodEnd: req.body?.reportingPeriodEnd || null
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const {
      classId,
      year,
      semester,
      section,
      department,
      subjectId,
      subjectCode,
      studentId,
      reportingPeriodStart,
      reportingPeriodEnd
    } = req.query;

    const summary = await getClassAttendanceSummary({
      classId: classId ? Number(classId) : undefined,
      year: year ? Number(year) : undefined,
      semester: semester ? Number(semester) : undefined,
      section,
      department,
      subjectId: subjectId ? Number(subjectId) : undefined,
      subjectCode,
      studentId: studentId ? Number(studentId) : undefined,
      reportingPeriodStart,
      reportingPeriodEnd
    });

    if (!summary.length) {
      return res.status(200).json({
        data: [],
        message: 'No attendance summaries found for the provided filters.'
      });
    }

    res.json({ data: summary });
  } catch (error) {
    next(error);
  }
});

router.get('/student/:id', authenticateToken, async (req, res, next) => {
  try {
    const studentId = Number(req.params.id);
    if (Number.isNaN(studentId)) {
      return res.status(400).json({ error: 'A valid student ID is required.' });
    }

    const {
      subjectId,
      subjectCode,
      reportingPeriodStart,
      reportingPeriodEnd
    } = req.query;

    const summary = await getStudentAttendanceSummary(studentId, {
      subjectId: subjectId ? Number(subjectId) : undefined,
      subjectCode,
      reportingPeriodStart,
      reportingPeriodEnd
    });

    if (!summary.length) {
      return res.status(200).json({
        data: [],
        message: 'No attendance summaries found for the requested student.'
      });
    }

    res.json({ data: summary });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
