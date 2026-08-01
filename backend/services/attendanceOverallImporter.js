const XLSX = require('xlsx');
const { connectDB } = require('../config/database');
const { ensureSubjectAttendanceSummaryTable } = require('./attendanceOverallTable');

const HEADER_ALIASES = {
  studentEmail: ['student email', 'email', 'student_email'],
  idNumber: ['id number', 'id no', 'id no.', 'idnumber', 'id_number', 'student id', 'student id number'],
  rollNumber: ['roll no', 'roll no.', 'roll number', 'roll_number', 'rollno'],
  subjectCode: ['subject code', 'code', 'subject_code'],
  subjectName: ['subject name', 'name', 'subject'],
  totalClasses: ['total classes', 'total classes held', 'classes total', 'total'],
  attendedClasses: ['classes attended', 'attended classes', 'present', 'attended'],
  attendancePercentage: ['attendance percentage', 'attendance %', 'percentage', 'attendance_percent'],
  section: ['section']
};

const STUDENT_IDENTIFIER_FIELDS = ['studentEmail', 'idNumber', 'rollNumber'];

const SUMMARY_HEADER_KEYWORDS = ['total', 'summary', 'overall'];

const normalize = (value) => (value || '').toString().trim();
const normalizeLower = (value) => normalize(value).toLowerCase();
const normalizeIdLookup = (value) => normalizeLower(value);
const normalizeRollLookup = (value) => normalize(value);
const normalizeSectionCode = (value) =>
  normalize(value).replace(/^section[-\s]*/i, '').toUpperCase();

const findHeaderIndexes = (rows) => {
  const headerRowPrimary = rows[0] || [];
  const headerRowSecondary = rows[1] || [];
  const normalizedRows = [headerRowPrimary, headerRowSecondary]
    .map((row) => row.map((cell) => normalizeLower(cell)));

  const headerIndexes = {};

  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    let index = -1;
    for (const normalizedHeaders of normalizedRows) {
      index = normalizedHeaders.findIndex((header) => aliases.includes(header));
      if (index !== -1) {
        break;
      }
    }
    if (index !== -1) {
      headerIndexes[field] = index;
    }
  }

  const hasAnyStudentIdentifier = STUDENT_IDENTIFIER_FIELDS.some(
    (field) => headerIndexes[field] !== undefined
  );

  if (!hasAnyStudentIdentifier) {
    throw new Error('Missing required header: Email, ID Number, or Roll No.');
  }

  const hasTwoRowHeader = normalizedRows[1]?.some((header) => header === 'cc' || header === 'ca') || false;

  return {
    headerIndexes,
    headerRows: [headerRowPrimary, headerRowSecondary],
    hasTwoRowHeader
  };
};

const buildSubjectGroups = (headerRowPrimary = [], headerRowSecondary = [], startIndex = 0) => {
  if (!headerRowSecondary.length) {
    return [];
  }

  const groups = [];
  let activeLabel = '';

  for (let col = Math.max(startIndex, 0); col < headerRowSecondary.length - 1; col += 1) {
    const secondaryCell = normalizeLower(headerRowSecondary[col]);
    const nextSecondaryCell = normalizeLower(headerRowSecondary[col + 1]);

    const primaryCell = normalize(headerRowPrimary[col]);
    if (primaryCell) {
      activeLabel = primaryCell;
    }

    const subjectLabel = normalize(activeLabel);
    const normalizedLabel = normalizeLower(subjectLabel);
    if (!subjectLabel || SUMMARY_HEADER_KEYWORDS.some((keyword) => normalizedLabel.includes(keyword))) {
      continue;
    }

    if (secondaryCell === 'cc' && nextSecondaryCell === 'ca') {
      groups.push({
        subjectLabel,
        ccIndex: col,
        caIndex: col + 1
      });
      col += 1;
    }
  }

  return groups;
};

const parseNumber = (value) => {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const numeric = Number(value);
  if (Number.isNaN(numeric)) {
    return null;
  }
  return numeric;
};

const clampPercentage = (value) => {
  if (value === null || value === undefined) return null;
  if (value < 0) return 0;
  if (value > 100) return 100;
  return value;
};

const ERROR_REPORT_COLUMNS = [
  { key: 'rowNumber', header: 'Row Number' },
  { key: 'studentEmail', header: 'Student Email' },
  { key: 'idNumber', header: 'ID Number' },
  { key: 'rollNumber', header: 'Roll Number' },
  { key: 'section', header: 'Section' },
  { key: 'subjectCode', header: 'Subject Code' },
  { key: 'subjectName', header: 'Subject Name' },
  { key: 'totalClasses', header: 'Total Classes' },
  { key: 'attendedClasses', header: 'Attended Classes' },
  { key: 'attendancePercentage', header: 'Attendance Percentage' },
  { key: 'error', header: 'Error' }
];

const toDisplayString = (value) => {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value.toString() : '';
  }
  return String(value);
};

const sanitizeFilenameComponent = (value) => {
  if (!value) {
    return '';
  }
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
};

const buildErrorReport = (failedRows, metadata = {}) => {
  if (!failedRows.length) {
    return null;
  }

  const generatedAt = new Date().toISOString();
  const baseName = sanitizeFilenameComponent(metadata.originalName?.split('.')?.[0])
    || 'attendance_overall_import';
  const timestamp = generatedAt.replace(/[:.]/g, '-');

  return {
    generatedAt,
    suggestedFilename: `${baseName}_errors_${timestamp}.csv`,
    columns: ERROR_REPORT_COLUMNS,
    rows: failedRows.map((entry) => ({
      rowNumber: toDisplayString(entry.rowNumber),
      studentEmail: toDisplayString(entry.values?.studentEmail),
      idNumber: toDisplayString(entry.values?.idNumber),
      rollNumber: toDisplayString(entry.values?.rollNumber),
      section: toDisplayString(entry.values?.section),
      subjectCode: toDisplayString(entry.values?.subjectCode),
      subjectName: toDisplayString(entry.values?.subjectName),
      totalClasses: toDisplayString(entry.values?.totalClasses),
      attendedClasses: toDisplayString(entry.values?.attendedClasses),
      attendancePercentage: toDisplayString(entry.values?.attendancePercentage),
      error: toDisplayString(entry.message)
    }))
  };
};

const buildInClause = (items) => {
  if (!items.length) {
    return { clause: '', params: [] };
  }
  const placeholders = items.map(() => '?').join(',');
  return {
    clause: `(${placeholders})`,
    params: items
  };
};

const createUniqueMap = () => ({
  values: new Map(),
  ambiguous: new Set()
});

const setUniqueMatch = (mapState, key, value) => {
  if (!key) {
    return;
  }

  if (mapState.ambiguous.has(key)) {
    return;
  }

  if (!mapState.values.has(key)) {
    mapState.values.set(key, value);
    return;
  }

  if (mapState.values.get(key) !== value) {
    mapState.values.set(key, null);
    mapState.ambiguous.add(key);
  }
};

const fetchStudentsByIdentifiers = async (pool, { emails, idNumbers, rollNumbers }) => {
  const emailList = Array.from(new Set(emails.filter(Boolean)));
  const idNumberList = Array.from(new Set(idNumbers.filter(Boolean)));
  const rollNumberList = Array.from(new Set(rollNumbers.filter(Boolean)));

  if (!emailList.length && !idNumberList.length && !rollNumberList.length) {
    return {
      byEmail: new Map(),
      byIdNumber: new Map(),
      byRoll: new Map(),
      byRollSection: new Map(),
      ambiguousRolls: new Set(),
      ambiguousRollSections: new Set()
    };
  }

  const clauses = [];
  const params = [];

  if (emailList.length) {
    const { clause, params: clauseParams } = buildInClause(emailList);
    clauses.push(`LOWER(email) IN ${clause}`);
    params.push(...clauseParams);
  }

  if (idNumberList.length) {
    const { clause, params: clauseParams } = buildInClause(idNumberList);
    clauses.push(`LOWER(SPLIT_PART(email, '@', 1)) IN ${clause}`);
    params.push(...clauseParams);
  }

  if (rollNumberList.length) {
    const { clause, params: clauseParams } = buildInClause(rollNumberList);
    clauses.push(`TRIM((COALESCE(roll_number, ''))::text) IN ${clause}`);
    params.push(...clauseParams);
  }

  const [rows] = await pool.query(
    `SELECT
        id,
        LOWER(email) AS email,
        LOWER(SPLIT_PART(email, '@', 1)) AS id_number,
        TRIM((COALESCE(roll_number, ''))::text) AS roll_number,
        UPPER(TRIM((COALESCE(section, ''))::text)) AS section
      FROM users
      WHERE role = 'student'
        AND (${clauses.join(' OR ')})`,
    params
  );

  const byEmail = createUniqueMap();
  const byIdNumber = createUniqueMap();
  const byRoll = createUniqueMap();
  const byRollSection = createUniqueMap();

  for (const row of rows) {
    const studentId = Number(row.id);
    const email = normalizeLower(row.email);
    const idNumber = normalizeIdLookup(row.id_number);
    const roll = normalizeRollLookup(row.roll_number);
    const section = normalizeSectionCode(row.section);

    if (email) {
      setUniqueMatch(byEmail, email, studentId);
    }
    if (idNumber) {
      setUniqueMatch(byIdNumber, idNumber, studentId);
    }
    if (roll) {
      setUniqueMatch(byRoll, roll, studentId);
    }
    if (roll && section) {
      setUniqueMatch(byRollSection, `${section}|${roll}`, studentId);
    }
  }

  return {
    byEmail: byEmail.values,
    byIdNumber: byIdNumber.values,
    byRoll: byRoll.values,
    byRollSection: byRollSection.values,
    ambiguousRolls: byRoll.ambiguous,
    ambiguousRollSections: byRollSection.ambiguous
  };
};

const fetchSubjects = async (pool, codes, names) => {
  const conditions = [];
  const params = [];

  if (codes.length) {
    const placeholders = codes.map(() => '?').join(',');
    conditions.push(`UPPER(code) IN (${placeholders})`);
    params.push(...codes);
  }

  if (names.length) {
    const placeholders = names.map(() => '?').join(',');
    conditions.push(`LOWER(name) IN (${placeholders})`);
    params.push(...names);
  }

  if (!conditions.length) {
    return { byCode: new Map(), byName: new Map() };
  }

  const [rows] = await pool.query(
    `SELECT id, code, name FROM subjects WHERE ${conditions.join(' OR ')}`,
    params
  );

  const byCode = new Map();
  const byName = new Map();

  for (const row of rows) {
    if (row.code) {
      byCode.set(row.code.toUpperCase(), row.id);
    }
    if (row.name) {
      byName.set(row.name.toLowerCase(), row.id);
    }
  }

  return { byCode, byName };
};

const createRowSnapshot = (row, headerIndexes, overrides = {}) => ({
  studentEmail: headerIndexes.studentEmail !== undefined ? normalize(row[headerIndexes.studentEmail]) : '',
  idNumber: headerIndexes.idNumber !== undefined ? normalize(row[headerIndexes.idNumber]) : '',
  rollNumber: headerIndexes.rollNumber !== undefined ? normalize(row[headerIndexes.rollNumber]) : '',
  section: headerIndexes.section !== undefined ? normalize(row[headerIndexes.section]) : '',
  subjectCode: headerIndexes.subjectCode !== undefined ? normalize(row[headerIndexes.subjectCode]) : '',
  subjectName: headerIndexes.subjectName !== undefined ? normalize(row[headerIndexes.subjectName]) : '',
  totalClasses: headerIndexes.totalClasses !== undefined ? row[headerIndexes.totalClasses] : '',
  attendedClasses: headerIndexes.attendedClasses !== undefined ? row[headerIndexes.attendedClasses] : '',
  attendancePercentage:
    headerIndexes.attendancePercentage !== undefined
      ? row[headerIndexes.attendancePercentage]
      : '',
  ...overrides
});

const createValidationError = (message) => {
  const error = new Error(message);
  error.status = 400;
  return error;
};

const parseReportingPeriodDate = (value, fieldName) => {
  const normalized = normalize(value);
  if (!normalized) {
    return null;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    throw createValidationError(`${fieldName} must be provided in YYYY-MM-DD format.`);
  }

  return normalized;
};

const parseWorkbook = (buffer, recordFailure = () => {}) => {
  if (!buffer || !buffer.length) {
    throw new Error('Empty file provided');
  }

  const workbook = XLSX.read(buffer, { type: 'buffer' });
  if (!workbook.SheetNames.length) {
    throw new Error('Workbook contains no sheets');
  }

  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null });

  if (!rows.length) {
    throw new Error('Sheet is empty');
  }

  const { headerIndexes, headerRows, hasTwoRowHeader } = findHeaderIndexes(rows);
  const [primaryHeaders = [], secondaryHeaders = []] = headerRows;
  const subjectStartIndex = headerIndexes.section !== undefined
    ? headerIndexes.section + 1
    : Math.max(
      -1,
      headerIndexes.studentEmail ?? -1,
      headerIndexes.idNumber ?? -1,
      headerIndexes.rollNumber ?? -1,
      headerIndexes.subjectName ?? -1,
      headerIndexes.subjectCode ?? -1
    ) + 1;
  const subjectGroups = hasTwoRowHeader
    ? buildSubjectGroups(primaryHeaders, secondaryHeaders, subjectStartIndex)
    : [];

  if (!subjectGroups.length) {
    const legacyRequired = ['subjectCode', 'subjectName', 'totalClasses', 'attendedClasses'];
    for (const field of legacyRequired) {
      if (headerIndexes[field] === undefined) {
        throw new Error(`Missing required header: ${field}`);
      }
    }
  }

  const dataRowStart = subjectGroups.length ? 2 : 1;
  const parsedRows = [];
  let encounteredRows = 0;

  for (let i = dataRowStart; i < rows.length; i += 1) {
    const row = rows[i] || [];
    const rowNumber = i + 1;
    const isEmpty = row.every((cell) => {
      if (cell === null || cell === undefined) return true;
      return normalize(cell) === '';
    });

    if (isEmpty) {
      continue;
    }

    encounteredRows += 1;

    const snapshot = createRowSnapshot(row, headerIndexes);

    const studentEmail = normalizeLower(snapshot.studentEmail);
    const studentIdNumber = normalizeIdLookup(snapshot.idNumber);
    const studentRollNumber = normalizeRollLookup(snapshot.rollNumber);
    const sectionCode = normalizeSectionCode(snapshot.section);

    if (!studentEmail && !studentIdNumber && !studentRollNumber) {
      recordFailure(rowNumber, 'Missing student identifier (Email, ID Number, or Roll Number)', snapshot);
      continue;
    }

    if (subjectGroups.length) {
      let subjectValuesFound = false;
      let subjectValuesEncountered = false;

      for (const group of subjectGroups) {
        const subjectLabel = normalize(group.subjectLabel);
        if (!subjectLabel) {
          continue;
        }

        const rawTotalClasses = row[group.ccIndex];
        const rawAttendedClasses = row[group.caIndex];
        const hasValues = normalize(rawTotalClasses) !== '' || normalize(rawAttendedClasses) !== '';

        if (!hasValues) {
          continue;
        }

        subjectValuesEncountered = true;

        const totalClasses = parseNumber(rawTotalClasses);
        if (totalClasses === null) {
          const reportValues = createRowSnapshot(row, headerIndexes, {
            subjectCode: subjectLabel,
            subjectName: subjectLabel,
            totalClasses: rawTotalClasses,
            attendedClasses: rawAttendedClasses
          });
          recordFailure(rowNumber, `Invalid CC value for subject ${subjectLabel}`, reportValues);
          continue;
        }

        const attendedClasses = parseNumber(rawAttendedClasses);
        if (attendedClasses === null) {
          const reportValues = createRowSnapshot(row, headerIndexes, {
            subjectCode: subjectLabel,
            subjectName: subjectLabel,
            totalClasses: rawTotalClasses,
            attendedClasses: rawAttendedClasses
          });
          recordFailure(rowNumber, `Invalid CA value for subject ${subjectLabel}`, reportValues);
          continue;
        }

        const attendancePercentage = totalClasses > 0
          ? (attendedClasses / totalClasses) * 100
          : 0;

        const normalizedPercentage = clampPercentage(Number(attendancePercentage.toFixed(2)));
        const reportValues = createRowSnapshot(row, headerIndexes, {
          subjectCode: subjectLabel,
          subjectName: subjectLabel,
          totalClasses,
          attendedClasses,
          attendancePercentage: normalizedPercentage
        });

        parsedRows.push({
          rowNumber,
          studentEmail,
          studentIdNumber,
          studentRollNumber,
          sectionCode,
          subjectCode: subjectLabel.toUpperCase(),
          subjectName: subjectLabel.toLowerCase(),
          subjectDisplayName: subjectLabel,
          totalClasses,
          attendedClasses,
          attendancePercentage: normalizedPercentage,
          reportValues
        });
        subjectValuesFound = true;
      }

      if (!subjectValuesFound && !subjectValuesEncountered) {
        recordFailure(rowNumber, 'No subject attendance data found for row', snapshot);
      }

      continue;
    }

    const subjectCodeRaw = headerIndexes.subjectCode !== undefined
      ? normalize(row[headerIndexes.subjectCode])
      : '';
    const subjectNameRaw = headerIndexes.subjectName !== undefined
      ? normalize(row[headerIndexes.subjectName])
      : '';

    if (!subjectCodeRaw && !subjectNameRaw) {
      recordFailure(rowNumber, 'Subject code or name must be provided', snapshot);
      continue;
    }

    const totalClasses = parseNumber(row[headerIndexes.totalClasses]);
    if (totalClasses === null) {
      recordFailure(rowNumber, 'Invalid total classes value', snapshot);
      continue;
    }

    const attendedClasses = parseNumber(row[headerIndexes.attendedClasses]);
    if (attendedClasses === null) {
      recordFailure(rowNumber, 'Invalid attended classes value', snapshot);
      continue;
    }

    let attendancePercentage = null;
    if (headerIndexes.attendancePercentage !== undefined) {
      attendancePercentage = parseNumber(row[headerIndexes.attendancePercentage]);
    }

    if (attendancePercentage === null && totalClasses > 0) {
      attendancePercentage = (attendedClasses / totalClasses) * 100;
    }

    if (attendancePercentage === null) {
      recordFailure(rowNumber, 'Unable to determine attendance percentage', snapshot);
      continue;
    }

    const normalizedPercentage = clampPercentage(Number(attendancePercentage.toFixed(2)));
    const reportValues = {
      ...snapshot,
      totalClasses,
      attendedClasses,
      attendancePercentage: normalizedPercentage
    };

    parsedRows.push({
      rowNumber,
      studentEmail,
      studentIdNumber,
      studentRollNumber,
      sectionCode,
      subjectCode: subjectCodeRaw.toUpperCase(),
      subjectName: subjectNameRaw.toLowerCase(),
      subjectDisplayName: subjectNameRaw || subjectCodeRaw,
      totalClasses,
      attendedClasses,
      attendancePercentage: normalizedPercentage,
      reportValues
    });
  }

  return { rows: parsedRows, encountered: encounteredRows };
};

const importAttendanceOverall = async (buffer, metadata = {}) => {
  const errors = [];
  const failedRows = [];
  const recordFailure = (rowNumber, message, values = {}) => {
    errors.push({ rowNumber, message });
    failedRows.push({
      rowNumber: rowNumber ?? null,
      message,
      values
    });
  };

  const reportingPeriodStart = parseReportingPeriodDate(metadata.reportingPeriodStart, 'Reporting period start date');
  const reportingPeriodEnd = parseReportingPeriodDate(metadata.reportingPeriodEnd, 'Reporting period end date');

  if (reportingPeriodStart && reportingPeriodEnd && reportingPeriodStart > reportingPeriodEnd) {
    throw createValidationError('Reporting period start date must be on or before the end date.');
  }

  const sanitizedMetadata = {
    ...metadata,
    reportingPeriodStart,
    reportingPeriodEnd
  };

  const { rows: parsedRows, encountered } = parseWorkbook(buffer, recordFailure);
  const totalRows = encountered;

  if (!totalRows) {
    return {
      metadata: sanitizedMetadata,
      summary: {
        totalRows: 0,
        validated: 0,
        processed: 0,
        inserted: 0,
        updated: 0,
        failed: errors.length,
        success: 0
      },
      errors,
      errorReport: buildErrorReport(failedRows, sanitizedMetadata)
    };
  }

  const uniqueEmails = Array.from(new Set(parsedRows.map((row) => row.studentEmail).filter(Boolean)));
  const uniqueIdNumbers = Array.from(new Set(parsedRows.map((row) => row.studentIdNumber).filter(Boolean)));
  const uniqueRollNumbers = Array.from(new Set(parsedRows.map((row) => row.studentRollNumber).filter(Boolean)));
  const subjectCodes = Array.from(new Set(parsedRows.map((row) => row.subjectCode).filter(Boolean)));
  const subjectNames = Array.from(new Set(parsedRows.map((row) => row.subjectName).filter(Boolean)));

  const pool = await connectDB();
  await ensureSubjectAttendanceSummaryTable(pool);
  const studentLookups = await fetchStudentsByIdentifiers(pool, {
    emails: uniqueEmails,
    idNumbers: uniqueIdNumbers,
    rollNumbers: uniqueRollNumbers
  });
  const { byCode, byName } = await fetchSubjects(pool, subjectCodes, subjectNames);

  const stagedRows = [];

  for (const row of parsedRows) {
    let studentId = null;
    let ambiguousMatch = false;

    if (row.studentEmail) {
      const byEmail = studentLookups.byEmail.get(row.studentEmail);
      if (typeof byEmail === 'number') {
        studentId = byEmail;
      } else if (byEmail === null) {
        ambiguousMatch = true;
      }
    }

    if (!studentId && row.studentIdNumber) {
      const byIdNumber = studentLookups.byIdNumber.get(row.studentIdNumber);
      if (typeof byIdNumber === 'number') {
        studentId = byIdNumber;
      } else if (byIdNumber === null) {
        ambiguousMatch = true;
      }
    }

    if (!studentId && row.studentRollNumber && row.sectionCode) {
      const rollSectionKey = `${row.sectionCode}|${row.studentRollNumber}`;
      const byRollSection = studentLookups.byRollSection.get(rollSectionKey);
      if (typeof byRollSection === 'number') {
        studentId = byRollSection;
      } else if (
        byRollSection === null ||
        studentLookups.ambiguousRollSections.has(rollSectionKey)
      ) {
        ambiguousMatch = true;
      }
    }

    if (!studentId && row.studentRollNumber) {
      const byRoll = studentLookups.byRoll.get(row.studentRollNumber);
      if (typeof byRoll === 'number') {
        studentId = byRoll;
      } else if (byRoll === null || studentLookups.ambiguousRolls.has(row.studentRollNumber)) {
        ambiguousMatch = true;
      }
    }

    if (!studentId) {
      const identifierParts = [];
      if (row.studentEmail) {
        identifierParts.push(`email ${row.studentEmail}`);
      }
      if (row.studentIdNumber) {
        identifierParts.push(`ID number ${row.studentIdNumber}`);
      }
      if (row.studentRollNumber) {
        if (row.sectionCode) {
          identifierParts.push(`roll number ${row.studentRollNumber} in section ${row.sectionCode}`);
        } else {
          identifierParts.push(`roll number ${row.studentRollNumber}`);
        }
      }

      const matchLabel = identifierParts.join(', ') || 'provided identifiers';
      const message = ambiguousMatch
        ? `Multiple students matched ${matchLabel}. Please keep the hidden Email column or provide a unique ID Number.`
        : `Student not found for ${matchLabel}`;

      recordFailure(row.rowNumber, message, row.reportValues);
      continue;
    }

    let subjectId = null;
    if (row.subjectCode) {
      subjectId = byCode.get(row.subjectCode);
    }
    if (!subjectId && row.subjectName) {
      subjectId = byName.get(row.subjectName);
    }

    if (!subjectId) {
      const subjectIdentifier = normalize(row.subjectDisplayName)
        || normalize(row.reportValues?.subjectCode)
        || normalize(row.reportValues?.subjectName)
        || row.subjectCode
        || row.subjectName;
      const subjectMessage = subjectIdentifier
        ? `Subject not found for subject ${subjectIdentifier}`
        : 'Subject not found for provided code/name';
      recordFailure(row.rowNumber, subjectMessage, row.reportValues);
      continue;
    }

    stagedRows.push({
      ...row,
      studentId,
      subjectId
    });
  }

  if (!stagedRows.length) {
    return {
      metadata: sanitizedMetadata,
      summary: {
        totalRows,
        validated: parsedRows.length,
        processed: 0,
        inserted: 0,
        updated: 0,
        failed: errors.length,
        success: 0
      },
      errors,
      errorReport: buildErrorReport(failedRows, sanitizedMetadata)
    };
  }

  const connection = await pool.getConnection();
  let inserted = 0;
  let updated = 0;
  let transactionStarted = false;
  try {
    const [startColumnRows] = await connection.query(
      'SHOW COLUMNS FROM subject_attendance_summary LIKE ?',
      ['reporting_period_start']
    );
    const [endColumnRows] = await connection.query(
      'SHOW COLUMNS FROM subject_attendance_summary LIKE ?',
      ['reporting_period_end']
    );

    const hasReportingPeriodStart = startColumnRows.length > 0;
    const hasReportingPeriodEnd = endColumnRows.length > 0;

    if (hasReportingPeriodStart && !reportingPeriodStart) {
      throw createValidationError('Reporting period start date is required for this import.');
    }

    if (hasReportingPeriodEnd && !reportingPeriodEnd) {
      throw createValidationError('Reporting period end date is required for this import.');
    }

    if ((hasReportingPeriodStart || hasReportingPeriodEnd)
      && reportingPeriodStart && reportingPeriodEnd && reportingPeriodStart > reportingPeriodEnd) {
      throw createValidationError('Reporting period start date must be on or before the end date.');
    }

    await connection.beginTransaction();
    transactionStarted = true;

    for (const row of stagedRows) {
      const savepoint = `sp_${row.rowNumber}`;
      await connection.query(`SAVEPOINT ${savepoint}`);
      try {
        const insertColumns = [
          'student_id',
          'subject_id',
          'total_classes',
          'attended_classes',
          'attendance_percentage'
        ];
        const placeholders = ['?', '?', '?', '?', '?'];
        const values = [
          row.studentId,
          row.subjectId,
          row.totalClasses,
          row.attendedClasses,
          row.attendancePercentage
        ];
        const updateAssignments = [
          'total_classes = VALUES(total_classes)',
          'attended_classes = VALUES(attended_classes)',
          'attendance_percentage = VALUES(attendance_percentage)'
        ];

        if (hasReportingPeriodStart) {
          insertColumns.push('reporting_period_start');
          placeholders.push('?');
          values.push(reportingPeriodStart);
          updateAssignments.push('reporting_period_start = VALUES(reporting_period_start)');
        }

        if (hasReportingPeriodEnd) {
          insertColumns.push('reporting_period_end');
          placeholders.push('?');
          values.push(reportingPeriodEnd);
          updateAssignments.push('reporting_period_end = VALUES(reporting_period_end)');
        }

        updateAssignments.push('updated_at = NOW()');

        const [result] = await connection.query(
          `INSERT INTO subject_attendance_summary
            (${insertColumns.join(', ')}, updated_at)
           VALUES (${placeholders.join(', ')}, NOW())
           ON DUPLICATE KEY UPDATE
             ${updateAssignments.join(',\n             ')}`,
          values
        );

        if (result.affectedRows === 1) {
          inserted += 1;
        } else if (result.affectedRows === 2) {
          updated += 1;
        } else {
          inserted += 1;
        }
        await connection.query(`RELEASE SAVEPOINT ${savepoint}`);
      } catch (rowError) {
        recordFailure(row.rowNumber, `Database error: ${rowError.message}`, row.reportValues);
        console.error(`Attendance overall import failed for row ${row.rowNumber}:`, rowError);
        await connection.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
        await connection.query(`RELEASE SAVEPOINT ${savepoint}`);
      }
    }

    await connection.commit();
  } catch (transactionError) {
    if (transactionStarted) {
      await connection.rollback();
    }
    throw transactionError;
  } finally {
    connection.release();
  }

  return {
    metadata: {
      ...sanitizedMetadata,
      attemptedAt: new Date().toISOString()
    },
    summary: {
      totalRows,
      validated: parsedRows.length,
      processed: stagedRows.length,
      inserted,
      updated,
      failed: errors.length,
      success: inserted + updated
    },
    errors,
    errorReport: buildErrorReport(failedRows, sanitizedMetadata)
  };
};

module.exports = { importAttendanceOverall };
