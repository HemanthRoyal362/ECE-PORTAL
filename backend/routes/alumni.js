const express = require('express');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const { randomBytes, randomUUID } = require('crypto');
const { executeQuery } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const { sendAlumniApprovalEmail, sendMentorshipRequestEmail } = require('../utils/otp');
const { buildPublicUrl, saveAlumniJoinRequestAttachment } = require('../services/localUploads');
const { insertActivityLogs } = require('../utils/activityLogs');
const { emitConversationUpdate } = require('../utils/conversations');
const { sendToUsers } = require('../services/pushService');
const sanitizePhone = require('../utils/phone');

const router = express.Router();

const allowedProofTypes = [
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
    if (allowedProofTypes.includes(file.mimetype)) {
      cb(null, true);
      return;
    }
    cb(new Error('Invalid proof file type'));
  },
});

const isAdminOrHod = (req) => ['admin', 'hod'].includes(String(req.user?.role || '').toLowerCase());
const isStaff = (role) => ['admin', 'hod', 'professor'].includes(String(role || '').toLowerCase());
const isNumeric = (value) => Number.isFinite(Number(value));
const toInt = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};
const boolToDb = (value, fallback = 0) => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'number') return value ? 1 : 0;
  const normalized = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return 1;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return 0;
  return fallback;
};
const dbToBool = (value) => Number(value || 0) === 1;
const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj || {}, key);
const cleanString = (value) => {
  if (value === undefined || value === null) return null;
  const normalized = String(value).trim();
  return normalized || null;
};
const toJsonArray = (value) => {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch (error) {
      return trimmed.split(',').map((item) => item.trim()).filter(Boolean);
    }
  }
  return [];
};
const toNullableJsonArray = (value) => {
  if (value === undefined) return null;
  return JSON.stringify(toJsonArray(value));
};
const parseJsonField = (value, fallback = []) => {
  if (Array.isArray(value)) return value;
  if (!value) return fallback;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return fallback;
    try {
      return JSON.parse(trimmed);
    } catch (error) {
      return trimmed.split(',').map((item) => item.trim()).filter(Boolean);
    }
  }
  try {
    const parsed = JSON.parse(value);
    return parsed;
  } catch (error) {
    return fallback;
  }
};
const normalizeMonth = (value) => {
  const normalized = cleanString(value);
  if (!normalized) return null;
  const parsed = Number(normalized);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 12) return null;
  return String(parsed).padStart(2, '0');
};
const normalizeYear = (value) => {
  const parsed = toInt(value);
  if (!parsed) return null;
  return parsed;
};
const normalizeEducationEntries = (value) => {
  const parsed = parseJsonField(value, []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map((entry) => {
      const institution = cleanString(entry?.institution);
      const degree = cleanString(entry?.degree);
      const fieldOfStudy = cleanString(entry?.fieldOfStudy);
      const startMonth = normalizeMonth(entry?.startMonth);
      const startYear = normalizeYear(entry?.startYear);
      const isCurrentlyStudying = Boolean(entry?.isCurrentlyStudying);
      const endMonth = isCurrentlyStudying ? null : normalizeMonth(entry?.endMonth);
      const endYear = isCurrentlyStudying ? null : normalizeYear(entry?.endYear);
      if (!institution || !degree || !fieldOfStudy || !startYear) return null;
      return {
        id: cleanString(entry?.id) || randomUUID(),
        institution,
        degree,
        fieldOfStudy,
        startMonth,
        startYear,
        endMonth,
        endYear,
        isCurrentlyStudying,
        grade: cleanString(entry?.grade),
      };
    })
    .filter(Boolean);
};
const normalizeExperienceEntries = (value) => {
  const parsed = parseJsonField(value, []);
  if (!Array.isArray(parsed)) return [];
  const items = parsed
    .map((entry) => {
      const title = cleanString(entry?.title);
      const employmentType = cleanString(entry?.employmentType);
      const company = cleanString(entry?.company);
      const startMonth = normalizeMonth(entry?.startMonth);
      const startYear = normalizeYear(entry?.startYear);
      const isCurrentRole = Boolean(entry?.isCurrentRole);
      const endMonth = isCurrentRole ? null : normalizeMonth(entry?.endMonth);
      const endYear = isCurrentRole ? null : normalizeYear(entry?.endYear);
      if (!title || !employmentType || !company || !startYear) return null;
      return {
        id: cleanString(entry?.id) || randomUUID(),
        title,
        employmentType,
        company,
        isCurrentRole,
        startMonth,
        startYear,
        endMonth,
        endYear,
        location: cleanString(entry?.location),
        locationType: cleanString(entry?.locationType),
        description: cleanString(entry?.description),
      };
    })
    .filter(Boolean);

  let currentAssigned = false;
  return items.map((entry) => {
    if (!entry.isCurrentRole) return entry;
    if (currentAssigned) {
      return { ...entry, isCurrentRole: false };
    }
    currentAssigned = true;
    return entry;
  });
};
const normalizeAchievementEntries = (value) => {
  const parsed = parseJsonField(value, []);
  if (!Array.isArray(parsed)) return [];
  const allowedTypes = new Set(['paper_presentation', 'research_paper', 'patent', 'award', 'project', 'other']);
  return parsed
    .map((entry) => {
      const title = cleanString(entry?.title);
      const type = cleanString(entry?.type) || 'other';
      if (!title) return null;
      return {
        id: cleanString(entry?.id) || randomUUID(),
        type: allowedTypes.has(type) ? type : 'other',
        title,
        organization: cleanString(entry?.organization),
        year: normalizeYear(entry?.year),
        link: cleanString(entry?.link),
        description: cleanString(entry?.description),
      };
    })
    .filter(Boolean);
};
const toNullableJson = (value, normalizer) => {
  if (value === undefined) return null;
  return JSON.stringify(normalizer(value));
};
const getMostRecentExperience = (entries) => {
  if (!Array.isArray(entries) || !entries.length) return null;
  const current = entries.find((entry) => entry.isCurrentRole);
  if (current) return current;
  return [...entries].sort((a, b) => {
    const aEnd = (a.endYear || a.startYear || 0) * 100 + Number(a.endMonth || 0);
    const bEnd = (b.endYear || b.startYear || 0) * 100 + Number(b.endMonth || 0);
    return bEnd - aEnd;
  })[0];
};

const requireRoles = (roles) => (req, res, next) => {
  const role = String(req.user?.role || '').toLowerCase();
  if (!roles.includes(role)) {
    return res.status(403).json({ error: 'Unauthorized' });
  }
  return next();
};

const sendNotificationSafely = async (userId, title, message, type, data) => {
  try {
    await executeQuery(
      'INSERT INTO notifications (title, message, type, user_id, data) VALUES (?, ?, ?, ?, ?)',
      [title, message, type || 'alumni', userId, JSON.stringify(data || {})]
    );
  } catch (error) {
    console.warn('Skipping alumni notification persistence:', error?.message || error);
  }

  sendToUsers([userId], {
    title,
    body: message,
    data: data || {},
  }).catch((error) => {
    console.warn('Skipping alumni push notification:', error?.message || error);
  });
};

const serializeAlumniDirectoryRow = (row, requesterRole) => {
  const canViewSensitive = ['admin', 'hod'].includes(String(requesterRole || '').toLowerCase());
  const allowEmail = canViewSensitive || dbToBool(row.allow_email) || String(row.contact_visibility || '') === 'public';
  const allowPhone = canViewSensitive || dbToBool(row.allow_phone) || String(row.contact_visibility || '') === 'public';

  return {
    id: row.id,
    name: row.name,
    email: allowEmail ? row.email : null,
    phone: allowPhone ? row.phone : null,
    profileImage: row.profile_image || null,
    graduationYear: row.graduation_year,
    department: row.department,
    company: row.company || row.current_company || null,
    position: row.position || row.current_position || null,
    location: row.location || null,
    bio: row.bio || null,
    linkedin: row.linkedin || null,
    github: row.github || null,
    website: row.website || null,
    skills: parseJsonField(row.skills, []),
    domains: parseJsonField(row.domains, []),
    yearsExperience: row.years_experience,
    isAvailableForMentoring: dbToBool(row.is_available_for_mentoring),
    verificationStatus: row.verification_status || 'pending_verification',
    profileVisibility: row.profile_visibility || 'visible_to_students_staff',
    contactVisibility: row.contact_visibility || 'opt_in',
    allowEmail: dbToBool(row.allow_email),
    allowPhone: dbToBool(row.allow_phone),
  };
};

const ensureAlumniProfileRecord = async (userId, values = {}) => {
  const educationEntries = normalizeEducationEntries(values.educationEntries);
  const experienceEntries = normalizeExperienceEntries(values.experienceEntries);
  const achievementEntries = normalizeAchievementEntries(values.achievementEntries);
  const currentExperience = getMostRecentExperience(experienceEntries);
  const derivedCompany = currentExperience?.company || null;
  const derivedPosition = currentExperience?.title || null;
  const shouldSyncCurrentRole =
    hasOwn(values, 'experienceEntries') || experienceEntries.length > 0 || hasOwn(values, 'company') || hasOwn(values, 'position');
  const payload = {
    company: derivedCompany ?? cleanString(values.company),
    position: derivedPosition ?? cleanString(values.position),
    graduationYear: toInt(values.graduationYear),
    fieldOfStudy: cleanString(values.fieldOfStudy),
    location: cleanString(values.location),
    bio: cleanString(values.bio),
    linkedin: cleanString(values.linkedin),
    github: cleanString(values.github),
    website: cleanString(values.website),
    achievements: toNullableJsonArray(values.achievements),
    skills: toNullableJsonArray(values.skills),
    workExperience: toNullableJsonArray(values.workExperience),
    education: toNullableJsonArray(values.education),
    achievementEntries: toNullableJson(values.achievementEntries, normalizeAchievementEntries),
    experienceEntries: toNullableJson(values.experienceEntries, normalizeExperienceEntries),
    educationEntries: toNullableJson(values.educationEntries, normalizeEducationEntries),
    verificationStatus: values.verificationStatus || 'pending_verification',
    verifiedBy: toInt(values.verifiedBy),
    verifiedAt: values.verifiedAt || null,
    isAvailableForMentoring: boolToDb(values.isAvailableForMentoring, 1),
    contactVisibility: values.contactVisibility || 'opt_in',
    profileVisibility: values.profileVisibility || 'visible_to_students_staff',
    domains: toNullableJsonArray(values.domains),
    yearsExperience: toInt(values.yearsExperience),
    allowEmail: boolToDb(values.allowEmail, 0),
    allowPhone: boolToDb(values.allowPhone, 0),
  };

  await executeQuery(
    `INSERT INTO alumni_profiles
      (user_id, company, position, graduation_year, field_of_study, location, bio, linkedin, github, website,
       achievements, skills, work_experience, education, achievement_entries, experience_entries, education_entries,
       verification_status, verified_by, verified_at, is_available_for_mentoring,
       contact_visibility, profile_visibility, domains, years_experience, allow_email, allow_phone,
       created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     ON CONFLICT (user_id) DO UPDATE SET
       company = CASE WHEN ? = 1 THEN EXCLUDED.company ELSE alumni_profiles.company END,
       position = CASE WHEN ? = 1 THEN EXCLUDED.position ELSE alumni_profiles.position END,
       graduation_year = COALESCE(EXCLUDED.graduation_year, alumni_profiles.graduation_year),
       field_of_study = COALESCE(EXCLUDED.field_of_study, alumni_profiles.field_of_study),
       location = COALESCE(EXCLUDED.location, alumni_profiles.location),
       bio = COALESCE(EXCLUDED.bio, alumni_profiles.bio),
       linkedin = COALESCE(EXCLUDED.linkedin, alumni_profiles.linkedin),
       github = COALESCE(EXCLUDED.github, alumni_profiles.github),
       website = COALESCE(EXCLUDED.website, alumni_profiles.website),
       achievements = COALESCE(EXCLUDED.achievements, alumni_profiles.achievements),
       skills = COALESCE(EXCLUDED.skills, alumni_profiles.skills),
       work_experience = COALESCE(EXCLUDED.work_experience, alumni_profiles.work_experience),
       education = COALESCE(EXCLUDED.education, alumni_profiles.education),
       achievement_entries = COALESCE(EXCLUDED.achievement_entries, alumni_profiles.achievement_entries),
       experience_entries = COALESCE(EXCLUDED.experience_entries, alumni_profiles.experience_entries),
       education_entries = COALESCE(EXCLUDED.education_entries, alumni_profiles.education_entries),
       verification_status = COALESCE(EXCLUDED.verification_status, alumni_profiles.verification_status),
       verified_by = COALESCE(EXCLUDED.verified_by, alumni_profiles.verified_by),
       verified_at = COALESCE(EXCLUDED.verified_at, alumni_profiles.verified_at),
       is_available_for_mentoring = COALESCE(EXCLUDED.is_available_for_mentoring, alumni_profiles.is_available_for_mentoring),
       contact_visibility = COALESCE(EXCLUDED.contact_visibility, alumni_profiles.contact_visibility),
       profile_visibility = COALESCE(EXCLUDED.profile_visibility, alumni_profiles.profile_visibility),
       domains = COALESCE(EXCLUDED.domains, alumni_profiles.domains),
       years_experience = COALESCE(EXCLUDED.years_experience, alumni_profiles.years_experience),
       allow_email = COALESCE(EXCLUDED.allow_email, alumni_profiles.allow_email),
       allow_phone = COALESCE(EXCLUDED.allow_phone, alumni_profiles.allow_phone),
       updated_at = CURRENT_TIMESTAMP`,
    [
      userId,
      payload.company,
      payload.position,
      payload.graduationYear,
      payload.fieldOfStudy,
      payload.location,
      payload.bio,
      payload.linkedin,
      payload.github,
      payload.website,
      payload.achievements,
      payload.skills,
      payload.workExperience,
      payload.education,
      payload.achievementEntries,
      payload.experienceEntries,
      payload.educationEntries,
      payload.verificationStatus,
      payload.verifiedBy,
      payload.verifiedAt,
      payload.isAvailableForMentoring,
      payload.contactVisibility,
      payload.profileVisibility,
      payload.domains,
      payload.yearsExperience,
      payload.allowEmail,
      payload.allowPhone,
      shouldSyncCurrentRole ? 1 : 0,
      shouldSyncCurrentRole ? 1 : 0,
    ]
  );
};

const ensureVerifiedAlumniUser = async (userId) => {
  const [rows] = await executeQuery(
    `SELECT COALESCE(ap.verification_status, 'pending_verification') AS verification_status
     FROM users u
     LEFT JOIN alumni_profiles ap ON ap.user_id = u.id
     WHERE u.id = ? AND u.role = 'alumni'`,
    [userId]
  );
  if (!rows.length) return false;
  return String(rows[0].verification_status || '').toLowerCase() === 'approved';
};

// Public/alumni external onboarding request
router.post('/join-requests', upload.single('proof'), async (req, res, next) => {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const graduationYear = Number.parseInt(String(req.body?.graduationYear || ''), 10);
    const department = String(req.body?.department || '').trim();
    const rollOrIdNumber = String(req.body?.rollOrIdNumber || req.body?.idNumber || '').trim();
    const currentCompany = String(req.body?.currentCompany || '').trim() || null;
    const currentPosition = String(req.body?.currentPosition || '').trim() || null;
    const location = String(req.body?.location || '').trim() || null;
    const linkedinUrl = String(req.body?.linkedinUrl || '').trim() || null;
    const note = String(req.body?.note || '').trim() || null;

    if (!name || !email || !Number.isInteger(graduationYear) || !department || !rollOrIdNumber) {
      return res.status(400).json({
        error: 'name, email, graduationYear, department and rollOrIdNumber are required',
      });
    }

    const [existingPending] = await executeQuery(
      `SELECT id
       FROM alumni_join_requests
       WHERE LOWER(email) = ?
         AND status = 'pending'
       ORDER BY created_at DESC
       LIMIT 1`,
      [email]
    );
    if (existingPending.length) {
      return res.status(409).json({
        error: 'A pending request already exists for this email',
      });
    }

    const [matchedUsers] = await executeQuery(
      'SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1',
      [email]
    );
    const matchedUserId = matchedUsers[0]?.id || null;

    const savedProof = req.file ? await saveAlumniJoinRequestAttachment(req, req.file) : null;

    const [insertResult] = await executeQuery(
      `INSERT INTO alumni_join_requests
        (name, email, graduation_year, department, roll_or_id_number,
         current_company, current_position, location, linkedin_url, note,
         proof_key, proof_name, proof_type, matched_user_id, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [
        name,
        email,
        graduationYear,
        department,
        rollOrIdNumber,
        currentCompany,
        currentPosition,
        location,
        linkedinUrl,
        note,
        savedProof?.key || '',
        req.file?.originalname || '',
        req.file?.mimetype || '',
        matchedUserId,
      ]
    );

    await insertActivityLogs([
      {
        actorId: null,
        action: 'alumni_join_request_created',
        title: 'Alumni join request submitted',
        details: `${name} (${email}) submitted alumni join request`,
      },
    ]);

    res.status(201).json({
      id: insertResult.insertId,
      status: 'pending',
      proofUrl: savedProof?.url || null,
      message: 'Join request submitted successfully',
    });
  } catch (error) {
    next(error);
  }
});

router.get('/join-requests', authenticateToken, requireRoles(['admin', 'hod']), async (req, res, next) => {
  try {
    const requestedStatus = String(req.query?.status || '').trim().toLowerCase();
    const params = [];
    let whereClause = '1=1';

    if (requestedStatus) {
      whereClause += ' AND jr.status = ?';
      params.push(requestedStatus);
    }

    const [rows] = await executeQuery(
      `SELECT
        jr.*,
        reviewer.name AS reviewed_by_name,
        matched.name AS matched_user_name
      FROM alumni_join_requests jr
      LEFT JOIN users reviewer ON reviewer.id = jr.reviewed_by
      LEFT JOIN users matched ON matched.id = jr.matched_user_id
      WHERE ${whereClause}
      ORDER BY jr.created_at DESC`,
      params
    );

    res.json(
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        graduationYear: row.graduation_year,
        department: row.department,
        rollOrIdNumber: row.roll_or_id_number,
        currentCompany: row.current_company,
        currentPosition: row.current_position,
        location: row.location,
        linkedinUrl: row.linkedin_url,
        note: row.note,
        proofKey: row.proof_key || null,
        proofName: row.proof_name || null,
        proofType: row.proof_type || null,
        proofUrl: buildPublicUrl(req, row.proof_key || null),
        matchedUserId: row.matched_user_id,
        matchedUserName: row.matched_user_name,
        status: row.status,
        reviewedBy: row.reviewed_by,
        reviewedByName: row.reviewed_by_name,
        reviewedAt: row.reviewed_at,
        reviewNotes: row.review_notes,
        createdAt: row.created_at,
      }))
    );
  } catch (error) {
    next(error);
  }
});

router.patch('/join-requests/:id', authenticateToken, requireRoles(['admin', 'hod']), async (req, res, next) => {
  try {
    const requestId = Number(req.params.id);
    const nextStatus = String(req.body?.status || '').trim().toLowerCase();
    const reviewNotes = String(req.body?.reviewNotes || '').trim() || null;

    if (!Number.isInteger(requestId)) {
      return res.status(400).json({ error: 'Invalid request id' });
    }
    if (!['approved', 'rejected'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Status must be approved or rejected' });
    }

    const [requestRows] = await executeQuery(
      'SELECT * FROM alumni_join_requests WHERE id = ? LIMIT 1',
      [requestId]
    );
    const joinRequest = requestRows[0];
    if (!joinRequest) {
      return res.status(404).json({ error: 'Join request not found' });
    }
    if (String(joinRequest.status).toLowerCase() !== 'pending') {
      return res.status(400).json({ error: 'Only pending requests can be reviewed' });
    }

    let linkedUserId = joinRequest.matched_user_id ? Number(joinRequest.matched_user_id) : null;

    if (nextStatus === 'approved') {
      const normalizedEmail = String(joinRequest.email || '').trim().toLowerCase();
      const [existingUsers] = await executeQuery(
        'SELECT id, role FROM users WHERE LOWER(email) = ? LIMIT 1',
        [normalizedEmail]
      );

      if (existingUsers.length) {
        const existingRole = String(existingUsers[0].role || '').toLowerCase();
        if (['admin', 'hod', 'professor'].includes(existingRole)) {
          return res.status(400).json({
            error: 'Join request email belongs to a staff/admin account and cannot be converted to alumni',
          });
        }
        linkedUserId = Number(existingUsers[0].id);
        await executeQuery(
          `UPDATE users
           SET role = 'alumni',
               year = NULL,
               semester = NULL,
               section = NULL,
               department = COALESCE(department, ?),
               graduation_year = COALESCE(graduation_year, ?),
               current_company = COALESCE(current_company, ?),
               current_position = COALESCE(current_position, ?),
               updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`,
          [
            joinRequest.department,
            joinRequest.graduation_year,
            joinRequest.current_company,
            joinRequest.current_position,
            linkedUserId,
          ]
        );
      } else {
        const temporaryPassword = randomBytes(12).toString('hex');
        const hashedPassword = await bcrypt.hash(temporaryPassword, 10);
        const [userInsert] = await executeQuery(
          `INSERT INTO users
            (name, email, password, role, department, graduation_year, current_company, current_position, created_at, updated_at)
           VALUES (?, ?, ?, 'alumni', ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
          [
            joinRequest.name,
            normalizedEmail,
            hashedPassword,
            joinRequest.department,
            joinRequest.graduation_year,
            joinRequest.current_company,
            joinRequest.current_position,
          ]
        );
        linkedUserId = Number(userInsert.insertId);
      }

      if (linkedUserId) {
        await ensureAlumniProfileRecord(linkedUserId, {
          company: joinRequest.current_company,
          position: joinRequest.current_position,
          graduationYear: joinRequest.graduation_year,
          location: joinRequest.location,
          linkedin: joinRequest.linkedin_url,
          verificationStatus: 'approved',
          verifiedBy: req.user.id,
          verifiedAt: new Date().toISOString(),
          isAvailableForMentoring: 1,
          contactVisibility: 'opt_in',
          profileVisibility: 'visible_to_students_staff',
          allowEmail: 0,
          allowPhone: 0,
        });

        await sendNotificationSafely(
          linkedUserId,
          'Alumni Verification Approved',
          'Your alumni account is now approved and visible in the alumni network.',
          'alumni_verification',
          {
            type: 'alumni_verification_approved',
            requestId,
          }
        );

        try {
          await sendAlumniApprovalEmail(joinRequest.email, joinRequest.name);
        } catch (mailError) {
          console.warn('Skipping alumni approval email:', mailError?.message || mailError);
        }
      }
    }

    await executeQuery(
      `UPDATE alumni_join_requests
       SET status = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP,
           review_notes = ?, matched_user_id = COALESCE(?, matched_user_id), updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [nextStatus, req.user.id, reviewNotes, linkedUserId, requestId]
    );

    await insertActivityLogs([
      {
        actorId: req.user.id,
        action: 'alumni_join_request_reviewed',
        title: `Alumni join request ${nextStatus}`,
        details: `${joinRequest.email} request marked ${nextStatus}`,
      },
    ]);

    res.json({
      message: `Join request ${nextStatus}`,
      status: nextStatus,
      userId: linkedUserId,
    });
  } catch (error) {
    next(error);
  }
});

// Directory endpoints
router.get('/directory', authenticateToken, async (req, res, next) => {
  try {
    const search = String(req.query?.search || '').trim().toLowerCase();
    const year = req.query?.graduationYear;
    const mentoringOnly = String(req.query?.mentoringOnly || '').toLowerCase() === 'true';

    const params = [];
    let whereClause = `
      u.role = 'alumni'
      AND COALESCE(ap.verification_status, 'pending_verification') = 'approved'
      AND COALESCE(ap.profile_visibility, 'visible_to_students_staff') <> 'hidden'
    `;

    if (search) {
      whereClause += ' AND (LOWER(u.name) LIKE ? OR LOWER(COALESCE(ap.company, u.current_company, \'\')) LIKE ? OR LOWER(COALESCE(ap.position, u.current_position, \'\')) LIKE ? OR LOWER(COALESCE(ap.skills, \'\')) LIKE ?)';
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern);
    }

    if (isNumeric(year)) {
      whereClause += ' AND COALESCE(ap.graduation_year, u.graduation_year) = ?';
      params.push(Number(year));
    }

    if (mentoringOnly) {
      whereClause += ' AND COALESCE(ap.is_available_for_mentoring, 1) = 1';
    }

    const [rows] = await executeQuery(
      `SELECT
        u.id,
        u.name,
        u.email,
        u.phone,
        u.profile_image,
        u.department,
        u.current_company,
        u.current_position,
        COALESCE(ap.graduation_year, u.graduation_year) AS graduation_year,
        ap.company,
        ap.position,
        ap.location,
        ap.bio,
        ap.linkedin,
        ap.github,
        ap.website,
        ap.skills,
        ap.domains,
        ap.years_experience,
        ap.is_available_for_mentoring,
        ap.verification_status,
        ap.profile_visibility,
        ap.contact_visibility,
        ap.allow_email,
        ap.allow_phone
      FROM users u
      LEFT JOIN alumni_profiles ap ON ap.user_id = u.id
      WHERE ${whereClause}
      ORDER BY graduation_year DESC NULLS LAST, u.name ASC`,
      params
    );

    res.json(rows.map((row) => serializeAlumniDirectoryRow(row, req.user?.role)));
  } catch (error) {
    next(error);
  }
});

router.get('/', authenticateToken, async (req, res, next) => {
  try {
    req.query = req.query || {};
    const search = String(req.query?.search || '').trim().toLowerCase();
    const year = req.query?.graduationYear;
    const mentoringOnly = String(req.query?.mentoringOnly || '').toLowerCase() === 'true';

    const params = [];
    let whereClause = `
      u.role = 'alumni'
      AND COALESCE(ap.verification_status, 'pending_verification') = 'approved'
      AND COALESCE(ap.profile_visibility, 'visible_to_students_staff') <> 'hidden'
    `;

    if (search) {
      whereClause += ' AND (LOWER(u.name) LIKE ? OR LOWER(COALESCE(ap.company, u.current_company, \'\')) LIKE ? OR LOWER(COALESCE(ap.position, u.current_position, \'\')) LIKE ? OR LOWER(COALESCE(ap.skills, \'\')) LIKE ?)';
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern);
    }

    if (isNumeric(year)) {
      whereClause += ' AND COALESCE(ap.graduation_year, u.graduation_year) = ?';
      params.push(Number(year));
    }

    if (mentoringOnly) {
      whereClause += ' AND COALESCE(ap.is_available_for_mentoring, 1) = 1';
    }

    const [rows] = await executeQuery(
      `SELECT
        u.id,
        u.name,
        u.email,
        u.phone,
        u.profile_image,
        u.department,
        u.current_company,
        u.current_position,
        COALESCE(ap.graduation_year, u.graduation_year) AS graduation_year,
        ap.company,
        ap.position,
        ap.location,
        ap.bio,
        ap.linkedin,
        ap.github,
        ap.website,
        ap.skills,
        ap.domains,
        ap.years_experience,
        ap.is_available_for_mentoring,
        ap.verification_status,
        ap.profile_visibility,
        ap.contact_visibility,
        ap.allow_email,
        ap.allow_phone
      FROM users u
      LEFT JOIN alumni_profiles ap ON ap.user_id = u.id
      WHERE ${whereClause}
      ORDER BY graduation_year DESC NULLS LAST, u.name ASC`,
      params
    );

    res.json(rows.map((row) => serializeAlumniDirectoryRow(row, req.user?.role)));
  } catch (error) {
    next(error);
  }
});

// Mentorship requests
router.post('/mentorship-requests', authenticateToken, requireRoles(['student']), async (req, res, next) => {
  try {
    const alumniId = Number(req.body?.alumniId);
    const message = String(req.body?.message || '').trim() || null;

    if (!Number.isInteger(alumniId)) {
      return res.status(400).json({ error: 'alumniId is required' });
    }

    const [alumniRows] = await executeQuery(
      `SELECT u.id, u.name AS alumni_name, u.email AS alumni_email
       FROM users u
       LEFT JOIN alumni_profiles ap ON ap.user_id = u.id
       WHERE u.id = ? AND u.role = 'alumni'
         AND COALESCE(ap.verification_status, 'pending_verification') = 'approved'
       LIMIT 1`,
      [alumniId]
    );
    if (!alumniRows.length) {
      return res.status(404).json({ error: 'Alumni profile not found or not approved' });
    }
    const alumni = alumniRows[0];

    const [studentRows] = await executeQuery(
      'SELECT name FROM users WHERE id = ? LIMIT 1',
      [req.user.id]
    );
    const studentName = studentRows[0]?.name || 'A student';

    const [existing] = await executeQuery(
      `SELECT id
       FROM alumni_mentorship_requests
       WHERE student_id = ? AND alumni_id = ? AND status = 'pending'
       LIMIT 1`,
      [req.user.id, alumniId]
    );
    if (existing.length) {
      return res.status(409).json({ error: 'A pending mentorship request already exists' });
    }

    const [insertResult] = await executeQuery(
      `INSERT INTO alumni_mentorship_requests
        (student_id, alumni_id, message, status, created_at, updated_at)
       VALUES (?, ?, ?, 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [req.user.id, alumniId, message]
    );

    await sendNotificationSafely(
      alumniId,
      'New Mentorship Request',
      `${studentName} requested mentorship guidance from you.`,
      'mentorship_request',
      {
        type: 'mentorship_request_created',
        requestId: insertResult.insertId,
      }
    );

    try {
      await sendMentorshipRequestEmail(alumni.alumni_email, {
        alumniName: alumni.alumni_name,
        studentName,
        studentEmail: req.user.email,
        message,
      });
    } catch (mailError) {
      console.warn('Skipping mentorship request email:', mailError?.message || mailError);
    }

    await insertActivityLogs([
      {
        actorId: req.user.id,
        action: 'alumni_mentorship_request_created',
        title: 'Mentorship request created',
        details: `Student ${req.user.id} requested mentorship from alumni ${alumniId}`,
      },
    ]);

    res.status(201).json({
      id: insertResult.insertId,
      status: 'pending',
      message: 'Mentorship request sent',
    });
  } catch (error) {
    next(error);
  }
});

router.get('/mentorship-requests', authenticateToken, async (req, res, next) => {
  try {
    const role = String(req.user?.role || '').toLowerCase();
    const requestedStatus = String(req.query?.status || '').trim().toLowerCase();
    const params = [];
    let whereClause = '1=1';

    if (requestedStatus) {
      whereClause += ' AND mr.status = ?';
      params.push(requestedStatus);
    }

    if (role === 'student') {
      whereClause += ' AND mr.student_id = ?';
      params.push(req.user.id);
    } else if (role === 'alumni') {
      whereClause += ' AND mr.alumni_id = ?';
      params.push(req.user.id);
    } else if (!['admin', 'hod', 'professor'].includes(role)) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const [rows] = await executeQuery(
      `SELECT
        mr.*,
        s.name AS student_name,
        s.email AS student_email,
        a.name AS alumni_name,
        a.email AS alumni_email,
        responder.name AS responded_by_name
      FROM alumni_mentorship_requests mr
      JOIN users s ON s.id = mr.student_id
      JOIN users a ON a.id = mr.alumni_id
      LEFT JOIN users responder ON responder.id = mr.responded_by
      WHERE ${whereClause}
      ORDER BY mr.created_at DESC`,
      params
    );

    res.json(
      rows.map((row) => ({
        id: row.id,
        studentId: row.student_id,
        studentName: row.student_name,
        studentEmail: row.student_email,
        alumniId: row.alumni_id,
        alumniName: row.alumni_name,
        alumniEmail: row.alumni_email,
        message: row.message,
        status: row.status,
        scheduleNotes: row.schedule_notes,
        respondedBy: row.responded_by,
        respondedByName: row.responded_by_name,
        respondedAt: row.responded_at,
        createdAt: row.created_at,
        meetLink: row.meet_link || null,
        calendarEventId: row.calendar_event_id || null,
        scheduledAt: row.scheduled_at || null,
        scheduledDurationMinutes: row.scheduled_duration_minutes || null,
        meetingTopic: row.meeting_topic || null,
      }))
    );
  } catch (error) {
    next(error);
  }
});

router.patch('/mentorship-requests/:id', authenticateToken, async (req, res, next) => {
  try {
    const requestId = Number(req.params.id);
    const nextStatus = String(req.body?.status || '').trim().toLowerCase();
    const scheduleNotes = String(req.body?.scheduleNotes || '').trim() || null;
    const role = String(req.user?.role || '').toLowerCase();

    if (!Number.isInteger(requestId)) {
      return res.status(400).json({ error: 'Invalid request id' });
    }
    if (!['accepted', 'rejected', 'cancelled', 'completed'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const [rows] = await executeQuery(
      `SELECT mr.*, s.name AS student_name, a.name AS alumni_name
       FROM alumni_mentorship_requests mr
       JOIN users s ON s.id = mr.student_id
       JOIN users a ON a.id = mr.alumni_id
       WHERE mr.id = ?`,
      [requestId]
    );
    const record = rows[0];
    if (!record) {
      return res.status(404).json({ error: 'Mentorship request not found' });
    }

    const isAdmin = ['admin', 'hod'].includes(role);
    const isOwnerAlumni = role === 'alumni' && Number(record.alumni_id) === Number(req.user.id);
    const isOwnerStudent = role === 'student' && Number(record.student_id) === Number(req.user.id);

    if (!isAdmin && !isOwnerAlumni && !isOwnerStudent) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    if (isOwnerStudent && nextStatus !== 'cancelled') {
      return res.status(400).json({ error: 'Students can only cancel requests' });
    }

    if (isOwnerAlumni && !['accepted', 'rejected', 'completed'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Alumni can only accept/reject/complete requests' });
    }

    await executeQuery(
      `UPDATE alumni_mentorship_requests
       SET status = ?, schedule_notes = ?,
           responded_by = CASE WHEN ? IN ('accepted', 'rejected', 'completed') THEN ? ELSE responded_by END,
           responded_at = CASE WHEN ? IN ('accepted', 'rejected', 'completed') THEN CURRENT_TIMESTAMP ELSE responded_at END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [nextStatus, scheduleNotes, nextStatus, req.user.id, nextStatus, requestId]
    );

    if (nextStatus === 'accepted') {
      await executeQuery(
        `INSERT INTO messages
          (sender_id, receiver_id, content, message_type, is_read, created_at)
         VALUES (?, ?, ?, 'text', 0, CURRENT_TIMESTAMP)`,
        [
          record.alumni_id,
          record.student_id,
          'Mentorship request accepted. Let us continue this in chat.',
        ]
      );

      await executeQuery(
        `INSERT INTO conversation_users (user_id, conversation_type, conversation_id, last_read_at, pinned)
         VALUES (?, 'direct', ?, CURRENT_TIMESTAMP, 0)
         ON DUPLICATE KEY UPDATE last_read_at = CURRENT_TIMESTAMP`,
        [record.alumni_id, record.student_id]
      );
      await executeQuery(
        `INSERT INTO conversation_users (user_id, conversation_type, conversation_id, last_read_at, pinned)
         VALUES (?, 'direct', ?, CURRENT_TIMESTAMP, 0)
         ON DUPLICATE KEY UPDATE last_read_at = CURRENT_TIMESTAMP`,
        [record.student_id, record.alumni_id]
      );

      const io = req.app.get('io');
      if (io) {
        await emitConversationUpdate(io, record.student_id, 'direct', record.alumni_id);
        await emitConversationUpdate(io, record.alumni_id, 'direct', record.student_id);
      }
    }

    if (['accepted', 'rejected', 'cancelled', 'completed'].includes(nextStatus)) {
      await sendNotificationSafely(
        record.student_id,
        'Mentorship Request Updated',
        `Your mentorship request was marked as ${nextStatus}.`,
        'mentorship_request',
        {
          type: 'mentorship_request_updated',
          requestId,
          status: nextStatus,
        }
      );
    }

    await insertActivityLogs([
      {
        actorId: req.user.id,
        action: 'alumni_mentorship_request_updated',
        title: `Mentorship request ${nextStatus}`,
        details: `${record.student_name} <-> ${record.alumni_name}`,
      },
    ]);

    res.json({ message: 'Mentorship request updated', status: nextStatus });
  } catch (error) {
    next(error);
  }
});

// Jobs and referrals
router.post('/jobs', authenticateToken, requireRoles(['alumni']), async (req, res, next) => {
  try {
    const isVerified = await ensureVerifiedAlumniUser(req.user.id);
    if (!isVerified) {
      return res.status(403).json({ error: 'Only verified alumni can post jobs' });
    }

    const title = String(req.body?.title || '').trim();
    const company = String(req.body?.company || '').trim();
    const description = String(req.body?.description || '').trim();
    const location = String(req.body?.location || '').trim() || null;
    const jobType = String(req.body?.jobType || '').trim() || null;
    const experienceLevel = String(req.body?.experienceLevel || '').trim() || null;
    const applyUrl = String(req.body?.applyUrl || '').trim() || null;
    const closesAt = String(req.body?.closesAt || '').trim() || null;
    const referralOpen = boolToDb(req.body?.referralOpen, 1);

    if (!title || !company || !description) {
      return res.status(400).json({ error: 'title, company and description are required' });
    }

    const [insertResult] = await executeQuery(
      `INSERT INTO alumni_jobs
        (alumni_id, title, company, location, job_type, experience_level, description, apply_url, referral_open, status, closes_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [
        req.user.id,
        title,
        company,
        location,
        jobType,
        experienceLevel,
        description,
        applyUrl,
        referralOpen,
        closesAt || null,
      ]
    );

    await insertActivityLogs([
      {
        actorId: req.user.id,
        action: 'alumni_job_created',
        title: 'Alumni job posted',
        details: `${title} at ${company}`,
      },
    ]);

    res.status(201).json({ id: insertResult.insertId, message: 'Job posted successfully' });
  } catch (error) {
    next(error);
  }
});

router.get('/jobs', authenticateToken, async (req, res, next) => {
  try {
    const role = String(req.user?.role || '').toLowerCase();
    const status = String(req.query?.status || '').trim().toLowerCase();
    const search = String(req.query?.search || '').trim().toLowerCase();
    const params = [];

    let whereClause = '1=1';
    if (role === 'student' || role === 'professor') {
      whereClause += ` AND j.status = 'published'`;
    } else if (role === 'alumni') {
      whereClause += ` AND (j.status = 'published' OR j.alumni_id = ?)`;
      params.push(req.user.id);
    }

    if (status) {
      whereClause += ' AND j.status = ?';
      params.push(status);
    }
    if (search) {
      const pattern = `%${search}%`;
      whereClause += ' AND (LOWER(j.title) LIKE ? OR LOWER(j.company) LIKE ? OR LOWER(COALESCE(j.description, \'\')) LIKE ?)';
      params.push(pattern, pattern, pattern);
    }

    const [rows] = await executeQuery(
      `SELECT
        j.*,
        u.name AS alumni_name,
        (
          SELECT COUNT(*)
          FROM alumni_referral_requests rr
          WHERE rr.job_id = j.id
        ) AS referral_request_count
      FROM alumni_jobs j
      JOIN users u ON u.id = j.alumni_id
      WHERE ${whereClause}
      ORDER BY j.created_at DESC`,
      params
    );

    res.json(
      rows.map((row) => ({
        id: row.id,
        alumniId: row.alumni_id,
        alumniName: row.alumni_name,
        title: row.title,
        company: row.company,
        location: row.location,
        jobType: row.job_type,
        experienceLevel: row.experience_level,
        description: row.description,
        applyUrl: row.apply_url,
        referralOpen: dbToBool(row.referral_open),
        status: row.status,
        closesAt: row.closes_at,
        referralRequestCount: Number(row.referral_request_count || 0),
        createdAt: row.created_at,
      }))
    );
  } catch (error) {
    next(error);
  }
});

router.patch('/jobs/:id', authenticateToken, async (req, res, next) => {
  try {
    const jobId = Number(req.params.id);
    if (!Number.isInteger(jobId)) {
      return res.status(400).json({ error: 'Invalid job id' });
    }

    const [jobRows] = await executeQuery('SELECT * FROM alumni_jobs WHERE id = ? LIMIT 1', [jobId]);
    const job = jobRows[0];
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const role = String(req.user?.role || '').toLowerCase();
    const canManage = isAdminOrHod(req) || (role === 'alumni' && Number(job.alumni_id) === Number(req.user.id));
    if (!canManage) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const nextStatus = req.body?.status ? String(req.body.status).trim().toLowerCase() : null;
    if (nextStatus && !['published', 'paused', 'closed', 'draft'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const title = req.body?.title !== undefined ? String(req.body.title).trim() : job.title;
    const company = req.body?.company !== undefined ? String(req.body.company).trim() : job.company;
    const description = req.body?.description !== undefined ? String(req.body.description).trim() : job.description;

    await executeQuery(
      `UPDATE alumni_jobs
       SET title = ?, company = ?, description = ?, location = ?, job_type = ?, experience_level = ?,
           apply_url = ?, referral_open = ?, status = ?, closes_at = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        title,
        company,
        description,
        req.body?.location !== undefined ? String(req.body.location || '').trim() || null : job.location,
        req.body?.jobType !== undefined ? String(req.body.jobType || '').trim() || null : job.job_type,
        req.body?.experienceLevel !== undefined ? String(req.body.experienceLevel || '').trim() || null : job.experience_level,
        req.body?.applyUrl !== undefined ? String(req.body.applyUrl || '').trim() || null : job.apply_url,
        req.body?.referralOpen !== undefined ? boolToDb(req.body.referralOpen, dbToBool(job.referral_open) ? 1 : 0) : job.referral_open,
        nextStatus || job.status,
        req.body?.closesAt !== undefined ? String(req.body.closesAt || '').trim() || null : job.closes_at,
        jobId,
      ]
    );

    res.json({ message: 'Job updated successfully' });
  } catch (error) {
    next(error);
  }
});

router.post('/jobs/:id/referral-requests', authenticateToken, requireRoles(['student']), async (req, res, next) => {
  try {
    const jobId = Number(req.params.id);
    const note = String(req.body?.note || '').trim() || null;
    const resumeUrl = String(req.body?.resumeUrl || '').trim() || null;

    if (!Number.isInteger(jobId)) {
      return res.status(400).json({ error: 'Invalid job id' });
    }

    const [jobRows] = await executeQuery(
      `SELECT id, alumni_id, title, referral_open, status
       FROM alumni_jobs
       WHERE id = ?`,
      [jobId]
    );
    const job = jobRows[0];
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }
    if (String(job.status).toLowerCase() !== 'published' || !dbToBool(job.referral_open)) {
      return res.status(400).json({ error: 'Referral requests are closed for this job' });
    }

    const [existing] = await executeQuery(
      `SELECT id
       FROM alumni_referral_requests
       WHERE job_id = ? AND student_id = ?
       LIMIT 1`,
      [jobId, req.user.id]
    );
    if (existing.length) {
      return res.status(409).json({ error: 'Referral request already exists for this job' });
    }

    const [insertResult] = await executeQuery(
      `INSERT INTO alumni_referral_requests
        (job_id, student_id, alumni_id, resume_url, note, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [jobId, req.user.id, job.alumni_id, resumeUrl, note]
    );

    await sendNotificationSafely(
      job.alumni_id,
      'New Referral Request',
      `${req.user.name} requested referral for "${job.title}".`,
      'alumni_referral',
      {
        type: 'alumni_referral_request_created',
        requestId: insertResult.insertId,
        jobId,
      }
    );

    res.status(201).json({ id: insertResult.insertId, status: 'pending' });
  } catch (error) {
    next(error);
  }
});

router.get('/referral-requests', authenticateToken, async (req, res, next) => {
  try {
    const role = String(req.user?.role || '').toLowerCase();
    const requestedStatus = String(req.query?.status || '').trim().toLowerCase();
    const params = [];
    let whereClause = '1=1';

    if (requestedStatus) {
      whereClause += ' AND rr.status = ?';
      params.push(requestedStatus);
    }

    if (role === 'student') {
      whereClause += ' AND rr.student_id = ?';
      params.push(req.user.id);
    } else if (role === 'alumni') {
      whereClause += ' AND rr.alumni_id = ?';
      params.push(req.user.id);
    } else if (!isStaff(role)) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const [rows] = await executeQuery(
      `SELECT
        rr.*,
        s.name AS student_name,
        s.email AS student_email,
        a.name AS alumni_name,
        a.email AS alumni_email,
        j.title AS job_title,
        j.company AS job_company,
        responder.name AS responded_by_name
      FROM alumni_referral_requests rr
      JOIN users s ON s.id = rr.student_id
      JOIN users a ON a.id = rr.alumni_id
      JOIN alumni_jobs j ON j.id = rr.job_id
      LEFT JOIN users responder ON responder.id = rr.responded_by
      WHERE ${whereClause}
      ORDER BY rr.created_at DESC`,
      params
    );

    res.json(
      rows.map((row) => ({
        id: row.id,
        jobId: row.job_id,
        jobTitle: row.job_title,
        jobCompany: row.job_company,
        studentId: row.student_id,
        studentName: row.student_name,
        studentEmail: row.student_email,
        alumniId: row.alumni_id,
        alumniName: row.alumni_name,
        alumniEmail: row.alumni_email,
        resumeUrl: row.resume_url,
        note: row.note,
        status: row.status,
        responseNote: row.response_note,
        respondedBy: row.responded_by,
        respondedByName: row.responded_by_name,
        respondedAt: row.responded_at,
        createdAt: row.created_at,
      }))
    );
  } catch (error) {
    next(error);
  }
});

router.patch('/referral-requests/:id', authenticateToken, async (req, res, next) => {
  try {
    const requestId = Number(req.params.id);
    const nextStatus = String(req.body?.status || '').trim().toLowerCase();
    const responseNote = String(req.body?.responseNote || '').trim() || null;

    if (!Number.isInteger(requestId)) {
      return res.status(400).json({ error: 'Invalid request id' });
    }
    if (!['pending', 'in_review', 'accepted', 'rejected'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const [rows] = await executeQuery(
      `SELECT rr.*, j.alumni_id AS job_owner
       FROM alumni_referral_requests rr
       JOIN alumni_jobs j ON j.id = rr.job_id
       WHERE rr.id = ?`,
      [requestId]
    );
    const request = rows[0];
    if (!request) {
      return res.status(404).json({ error: 'Referral request not found' });
    }

    const role = String(req.user?.role || '').toLowerCase();
    const canManage = isAdminOrHod(req) || (role === 'alumni' && Number(request.job_owner) === Number(req.user.id));
    if (!canManage) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    await executeQuery(
      `UPDATE alumni_referral_requests
       SET status = ?, response_note = ?, responded_by = ?, responded_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [nextStatus, responseNote, req.user.id, requestId]
    );

    await sendNotificationSafely(
      request.student_id,
      'Referral Request Updated',
      `Your referral request was marked as ${nextStatus}.`,
      'alumni_referral',
      {
        type: 'alumni_referral_request_updated',
        requestId,
        status: nextStatus,
      }
    );

    res.json({ message: 'Referral request updated', status: nextStatus });
  } catch (error) {
    next(error);
  }
});

// Events and RSVPs
router.post('/events', authenticateToken, requireRoles(['alumni', 'admin', 'hod']), async (req, res, next) => {
  try {
    if (String(req.user?.role || '').toLowerCase() === 'alumni') {
      const isVerified = await ensureVerifiedAlumniUser(req.user.id);
      if (!isVerified) {
        return res.status(403).json({ error: 'Only verified alumni can publish events' });
      }
    }

    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const eventType = String(req.body?.eventType || '').trim() || null;
    const eventMode = String(req.body?.eventMode || '').trim() || null;
    const eventLocation = String(req.body?.eventLocation || '').trim() || null;
    const eventLink = String(req.body?.eventLink || '').trim() || null;
    const startAt = String(req.body?.startAt || '').trim();
    const endAt = String(req.body?.endAt || '').trim() || null;
    const status = String(req.body?.status || 'published').trim().toLowerCase();

    if (!title || !description || !startAt) {
      return res.status(400).json({ error: 'title, description and startAt are required' });
    }
    if (!['published', 'draft', 'cancelled'].includes(status)) {
      return res.status(400).json({ error: 'Invalid event status' });
    }

    const [insertResult] = await executeQuery(
      `INSERT INTO alumni_events
        (created_by, title, description, event_type, event_mode, event_location, event_link, start_at, end_at, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [
        req.user.id,
        title,
        description,
        eventType,
        eventMode,
        eventLocation,
        eventLink,
        startAt,
        endAt,
        status,
      ]
    );

    await insertActivityLogs([
      {
        actorId: req.user.id,
        action: 'alumni_event_created',
        title: 'Alumni event created',
        details: title,
      },
    ]);

    res.status(201).json({
      id: insertResult.insertId,
      message: 'Event created successfully',
    });
  } catch (error) {
    next(error);
  }
});

router.get('/events', authenticateToken, async (req, res, next) => {
  try {
    const role = String(req.user?.role || '').toLowerCase();
    const status = String(req.query?.status || '').trim().toLowerCase();
    const params = [];

    let whereClause = '1=1';
    if (status) {
      whereClause += ' AND e.status = ?';
      params.push(status);
    }

    if (role === 'student' || role === 'professor') {
      whereClause += ` AND e.status = 'published'`;
    } else if (role === 'alumni') {
      whereClause += ` AND (e.status = 'published' OR e.created_by = ?)`;
      params.push(req.user.id);
    }

    const [rows] = await executeQuery(
      `SELECT
        e.*,
        creator.name AS creator_name,
        COALESCE(rsvp.status, 'not_responded') AS my_rsvp_status,
        (
          SELECT COUNT(*)
          FROM alumni_event_rsvps r
          WHERE r.event_id = e.id AND r.status = 'going'
        ) AS going_count
      FROM alumni_events e
      JOIN users creator ON creator.id = e.created_by
      LEFT JOIN alumni_event_rsvps rsvp ON rsvp.event_id = e.id AND rsvp.user_id = ?
      WHERE ${whereClause}
      ORDER BY e.start_at DESC`,
      [req.user.id, ...params]
    );

    res.json(
      rows.map((row) => ({
        id: row.id,
        createdBy: row.created_by,
        creatorName: row.creator_name,
        title: row.title,
        description: row.description,
        eventType: row.event_type,
        eventMode: row.event_mode,
        eventLocation: row.event_location,
        eventLink: row.event_link,
        startAt: row.start_at,
        endAt: row.end_at,
        status: row.status,
        myRsvpStatus: row.my_rsvp_status,
        goingCount: Number(row.going_count || 0),
        createdAt: row.created_at,
      }))
    );
  } catch (error) {
    next(error);
  }
});

router.patch('/events/:id', authenticateToken, async (req, res, next) => {
  try {
    const eventId = Number(req.params.id);
    if (!Number.isInteger(eventId)) {
      return res.status(400).json({ error: 'Invalid event id' });
    }

    const [rows] = await executeQuery(
      'SELECT * FROM alumni_events WHERE id = ? LIMIT 1',
      [eventId]
    );
    const event = rows[0];
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    const canManage = isAdminOrHod(req) || Number(event.created_by) === Number(req.user.id);
    if (!canManage) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const nextStatus = req.body?.status !== undefined ? String(req.body.status).trim().toLowerCase() : event.status;
    if (!['published', 'draft', 'cancelled'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid event status' });
    }

    await executeQuery(
      `UPDATE alumni_events
       SET title = ?, description = ?, event_type = ?, event_mode = ?, event_location = ?, event_link = ?,
           start_at = ?, end_at = ?, status = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        req.body?.title !== undefined ? String(req.body.title || '').trim() : event.title,
        req.body?.description !== undefined ? String(req.body.description || '').trim() : event.description,
        req.body?.eventType !== undefined ? String(req.body.eventType || '').trim() || null : event.event_type,
        req.body?.eventMode !== undefined ? String(req.body.eventMode || '').trim() || null : event.event_mode,
        req.body?.eventLocation !== undefined ? String(req.body.eventLocation || '').trim() || null : event.event_location,
        req.body?.eventLink !== undefined ? String(req.body.eventLink || '').trim() || null : event.event_link,
        req.body?.startAt !== undefined ? String(req.body.startAt || '').trim() : event.start_at,
        req.body?.endAt !== undefined ? String(req.body.endAt || '').trim() || null : event.end_at,
        nextStatus,
        eventId,
      ]
    );

    await insertActivityLogs([
      {
        actorId: req.user.id,
        action: 'alumni_event_updated',
        title: 'Alumni event updated',
        details: `${event.title} -> ${req.body?.title || event.title}`,
      },
    ]);

    res.json({ message: 'Event updated successfully' });
  } catch (error) {
    next(error);
  }
});

router.post('/events/:id/rsvp', authenticateToken, async (req, res, next) => {
  try {
    const eventId = Number(req.params.id);
    const status = String(req.body?.status || 'going').trim().toLowerCase();
    if (!Number.isInteger(eventId)) {
      return res.status(400).json({ error: 'Invalid event id' });
    }
    if (!['going', 'interested', 'not_going'].includes(status)) {
      return res.status(400).json({ error: 'Invalid RSVP status' });
    }

    const [events] = await executeQuery(
      `SELECT id FROM alumni_events
       WHERE id = ? AND status = 'published'`,
      [eventId]
    );
    if (!events.length) {
      return res.status(404).json({ error: 'Event not found or not published' });
    }

    await executeQuery(
      `INSERT INTO alumni_event_rsvps (event_id, user_id, role_snapshot, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       ON CONFLICT (event_id, user_id) DO UPDATE SET
         status = EXCLUDED.status,
         role_snapshot = EXCLUDED.role_snapshot,
         updated_at = CURRENT_TIMESTAMP`,
      [eventId, req.user.id, req.user.role, status]
    );

    res.json({ message: 'RSVP updated', status });
  } catch (error) {
    next(error);
  }
});

// Contributions
router.post('/contributions', authenticateToken, requireRoles(['alumni']), async (req, res, next) => {
  try {
    const isVerified = await ensureVerifiedAlumniUser(req.user.id);
    if (!isVerified) {
      return res.status(403).json({ error: 'Only verified alumni can add contributions' });
    }

    const contributionType = String(req.body?.contributionType || '').trim().toLowerCase();
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const status = String(req.body?.status || 'active').trim().toLowerCase();

    if (!contributionType || !title || !description) {
      return res.status(400).json({ error: 'contributionType, title and description are required' });
    }

    const [insertResult] = await executeQuery(
      `INSERT INTO alumni_contributions
        (alumni_id, contribution_type, title, description, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [req.user.id, contributionType, title, description, status]
    );

    await insertActivityLogs([
      {
        actorId: req.user.id,
        action: 'alumni_contribution_created',
        title: 'Alumni contribution added',
        details: `${contributionType}: ${title}`,
      },
    ]);

    res.status(201).json({ id: insertResult.insertId, message: 'Contribution added' });
  } catch (error) {
    next(error);
  }
});

router.get('/contributions', authenticateToken, async (req, res, next) => {
  try {
    const role = String(req.user?.role || '').toLowerCase();
    const status = String(req.query?.status || '').trim().toLowerCase();
    const params = [];

    let whereClause = '1=1';
    if (status) {
      whereClause += ' AND c.status = ?';
      params.push(status);
    }

    if (role === 'alumni') {
      whereClause += ' AND c.alumni_id = ?';
      params.push(req.user.id);
    } else if (!['admin', 'hod'].includes(role)) {
      whereClause += ` AND c.status = 'active'`;
    }

    const [rows] = await executeQuery(
      `SELECT c.*, u.name AS alumni_name
       FROM alumni_contributions c
       JOIN users u ON u.id = c.alumni_id
       WHERE ${whereClause}
       ORDER BY c.created_at DESC`,
      params
    );

    res.json(
      rows.map((row) => ({
        id: row.id,
        alumniId: row.alumni_id,
        alumniName: row.alumni_name,
        contributionType: row.contribution_type,
        title: row.title,
        description: row.description,
        status: row.status,
        createdAt: row.created_at,
      }))
    );
  } catch (error) {
    next(error);
  }
});

// Dashboard summary
router.get('/summary', authenticateToken, async (req, res, next) => {
  try {
    const role = String(req.user?.role || '').toLowerCase();
    const params = [];
    let alumniFilter = '';
    if (role === 'alumni') {
      alumniFilter = 'WHERE alumni_id = ?';
      params.push(req.user.id);
    }

    const [summaryRows] = await executeQuery(
      `SELECT
        (SELECT COUNT(*) FROM alumni_jobs ${alumniFilter}) AS jobs_count,
        (SELECT COUNT(*) FROM alumni_referral_requests ${role === 'alumni' ? 'WHERE alumni_id = ?' : ''}) AS referral_requests_count,
        (SELECT COUNT(*) FROM alumni_mentorship_requests ${role === 'alumni' ? 'WHERE alumni_id = ?' : role === 'student' ? 'WHERE student_id = ?' : ''}) AS mentorship_requests_count,
        (SELECT COUNT(*) FROM alumni_events ${role === 'alumni' ? 'WHERE created_by = ?' : ''}) AS events_count,
        (SELECT COUNT(*) FROM alumni_contributions ${alumniFilter}) AS contributions_count`,
      role === 'alumni'
        ? [req.user.id, req.user.id, req.user.id, req.user.id, req.user.id]
        : role === 'student'
          ? [req.user.id]
          : []
    );

    const data = summaryRows[0] || {};
    res.json({
      jobsCount: Number(data.jobs_count || 0),
      referralRequestsCount: Number(data.referral_requests_count || 0),
      mentorshipRequestsCount: Number(data.mentorship_requests_count || 0),
      eventsCount: Number(data.events_count || 0),
      contributionsCount: Number(data.contributions_count || 0),
    });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', authenticateToken, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Invalid alumni id' });
    }

    const [rows] = await executeQuery(
      `SELECT
        u.id,
        u.name,
        u.email,
        u.phone,
        u.profile_image,
        u.department,
        u.current_company,
        u.current_position,
        COALESCE(ap.graduation_year, u.graduation_year) AS graduation_year,
        ap.company,
        ap.position,
        ap.field_of_study,
        ap.location,
        ap.bio,
        ap.linkedin,
        ap.github,
        ap.website,
        ap.achievements,
        ap.skills,
        ap.work_experience,
        ap.education,
        ap.achievement_entries,
        ap.experience_entries,
        ap.education_entries,
        ap.domains,
        ap.years_experience,
        ap.is_available_for_mentoring,
        ap.verification_status,
        ap.profile_visibility,
        ap.contact_visibility,
        ap.allow_email,
        ap.allow_phone
      FROM users u
      LEFT JOIN alumni_profiles ap ON ap.user_id = u.id
      WHERE u.id = ? AND u.role = 'alumni'
      LIMIT 1`,
      [id]
    );

    const row = rows[0];
    if (!row) {
      return res.status(404).json({ error: 'Alumni not found' });
    }

    const isSelf = Number(req.user.id) === id;
    const isApproved = String(row.verification_status || '').toLowerCase() === 'approved';
    if (!isSelf && !isAdminOrHod(req) && !isApproved) {
      return res.status(404).json({ error: 'Alumni not found' });
    }

    const base = serializeAlumniDirectoryRow(row, req.user?.role);
    res.json({
      ...base,
      email: isSelf ? row.email : base.email,
      phone: isSelf ? row.phone : base.phone,
      profileImage: row.profile_image || null,
      fieldOfStudy: row.field_of_study,
      achievements: parseJsonField(row.achievements, []),
      workExperience: parseJsonField(row.work_experience, []),
      education: parseJsonField(row.education, []),
      achievementEntries: normalizeAchievementEntries(row.achievement_entries),
      experienceEntries: normalizeExperienceEntries(row.experience_entries),
      educationEntries: normalizeEducationEntries(row.education_entries),
    });
  } catch (error) {
    next(error);
  }
});

router.put('/profile', authenticateToken, requireRoles(['alumni']), async (req, res, next) => {
  try {
    const userId = Number(req.user.id);
    if (!Number.isInteger(userId)) {
      return res.status(400).json({ error: 'Invalid user' });
    }

    const normalizedExperienceEntries = normalizeExperienceEntries(req.body?.experienceEntries);
    const currentExperience = getMostRecentExperience(normalizedExperienceEntries);
    const email = hasOwn(req.body, 'email') ? cleanString(req.body?.email) : undefined;
    const phone = hasOwn(req.body, 'phone') ? cleanString(sanitizePhone(req.body?.phone)) : undefined;
    const profileImage = hasOwn(req.body, 'profileImage') ? cleanString(req.body?.profileImage) : undefined;

    const payload = {
      graduationYear: req.body?.graduationYear,
      fieldOfStudy: req.body?.fieldOfStudy,
      location: req.body?.location,
      bio: req.body?.bio,
      linkedin: req.body?.linkedin,
      github: req.body?.github,
      website: req.body?.website,
      skills: req.body?.skills,
      educationEntries: req.body?.educationEntries,
      experienceEntries: normalizedExperienceEntries,
      achievementEntries: req.body?.achievementEntries,
      isAvailableForMentoring: req.body?.isAvailableForMentoring,
      contactVisibility: req.body?.contactVisibility || 'opt_in',
      profileVisibility: req.body?.profileVisibility || 'visible_to_students_staff',
      domains: req.body?.domains,
      yearsExperience: req.body?.yearsExperience,
      allowEmail: req.body?.allowEmail,
      allowPhone: req.body?.allowPhone,
    };

    await ensureAlumniProfileRecord(userId, payload);

    const userFields = [
      'current_company = ?',
      'current_position = ?',
      'graduation_year = COALESCE(?, graduation_year)',
    ];
    const userParams = [currentExperience?.company || null, currentExperience?.title || null, toInt(payload.graduationYear)];

    if (email !== undefined) {
      userFields.push('email = ?');
      userParams.push(email);
    }

    if (phone !== undefined) {
      userFields.push('phone = ?');
      userParams.push(phone);
    }

    if (profileImage !== undefined) {
      userFields.push('profile_image = ?');
      userParams.push(profileImage);
    }

    userFields.push('updated_at = CURRENT_TIMESTAMP');
    userParams.push(userId);

    await executeQuery(
      `UPDATE users
       SET ${userFields.join(', ')}
       WHERE id = ?`,
      userParams
    );

    const [updatedRows] = await executeQuery(
      `SELECT COALESCE(verification_status, 'pending_verification') AS verification_status
       FROM alumni_profiles
       WHERE user_id = ?`,
      [userId]
    );

    res.json({
      message: 'Alumni profile updated',
      verificationStatus: updatedRows[0]?.verification_status || 'pending_verification',
    });
  } catch (error) {
    next(error);
  }
});

// ─── Google Calendar / Meet Integration ─────────────────────────────────────

let googleCalendar;
try {
  googleCalendar = require('../services/googleCalendar');
} catch (_) {
  googleCalendar = null;
}

// Check if alumni has linked their Google account
router.get('/google/status', authenticateToken, requireRoles(['alumni']), async (req, res, next) => {
  try {
    const [rows] = await executeQuery(
      'SELECT google_email FROM user_google_tokens WHERE user_id = ?',
      [req.user.id]
    );
    if (rows.length > 0) {
      res.json({ connected: true, googleEmail: rows[0].google_email });
    } else {
      res.json({ connected: false });
    }
  } catch (error) {
    next(error);
  }
});

// Get Google OAuth consent URL
router.get('/google/connect', authenticateToken, requireRoles(['alumni']), async (req, res, next) => {
  try {
    if (!googleCalendar) {
      return res.status(503).json({ error: 'Google Calendar integration is not available.' });
    }
    const url = googleCalendar.getAuthUrl(req.user.id);
    res.json({ url });
  } catch (error) {
    next(error);
  }
});

// Google OAuth callback (browser redirect — no Bearer token)
router.get('/google/callback', async (req, res) => {
  try {
    if (!googleCalendar) {
      return res.status(503).send('Google Calendar integration is not available.');
    }

    const { code, state } = req.query;
    if (!code || !state) {
      return res.status(400).send('Missing code or state parameter.');
    }

    const payload = googleCalendar.verifyState(String(state));
    const userId = payload.userId;
    if (!userId) {
      return res.status(400).send('Invalid state.');
    }

    const tokens = await googleCalendar.exchangeCode(String(code));
    if (!tokens.refresh_token) {
      return res.status(400).send('Failed to get refresh token. Please try again.');
    }

    let googleEmail = null;
    if (tokens.access_token) {
      try {
        googleEmail = await googleCalendar.getGoogleEmail(tokens.access_token);
      } catch (_) { /* ignore */ }
    }

    await executeQuery(
      `INSERT INTO user_google_tokens (user_id, access_token, refresh_token, token_expiry, scope, google_email, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT (user_id) DO UPDATE SET
         access_token = EXCLUDED.access_token,
         refresh_token = EXCLUDED.refresh_token,
         token_expiry = EXCLUDED.token_expiry,
         scope = EXCLUDED.scope,
         google_email = EXCLUDED.google_email,
         updated_at = CURRENT_TIMESTAMP`,
      [
        userId,
        tokens.access_token || null,
        tokens.refresh_token,
        tokens.expiry_date ? new Date(tokens.expiry_date).toISOString() : null,
        tokens.scope || null,
        googleEmail,
      ]
    );

    const frontendUrl = process.env.FRONTEND_URL || 'https://ece.rguktrkv.ac.in';
    res.redirect(`${frontendUrl}/dashboard/settings?google=connected`);
  } catch (error) {
    console.error('Google OAuth callback error:', error.message);
    const frontendUrl = process.env.FRONTEND_URL || 'https://ece.rguktrkv.ac.in';
    res.redirect(`${frontendUrl}/dashboard/settings?google=error`);
  }
});

// Disconnect Google account
router.delete('/google/disconnect', authenticateToken, requireRoles(['alumni']), async (req, res, next) => {
  try {
    const [rows] = await executeQuery(
      'SELECT refresh_token FROM user_google_tokens WHERE user_id = ?',
      [req.user.id]
    );
    if (rows.length > 0 && googleCalendar) {
      await googleCalendar.revokeToken(rows[0].refresh_token);
    }
    await executeQuery('DELETE FROM user_google_tokens WHERE user_id = ?', [req.user.id]);
    res.json({ message: 'Google account disconnected' });
  } catch (error) {
    next(error);
  }
});

// Schedule a Google Meet for an accepted mentorship request
router.post('/mentorship-requests/:id/schedule-meet', authenticateToken, requireRoles(['alumni']), async (req, res, next) => {
  try {
    if (!googleCalendar) {
      return res.status(503).json({ error: 'Google Calendar integration is not available.' });
    }

    const requestId = Number(req.params.id);
    if (!Number.isInteger(requestId)) {
      return res.status(400).json({ error: 'Invalid request ID' });
    }

    const { date, time, duration, topic } = req.body;
    if (!date || !time || !duration) {
      return res.status(400).json({ error: 'Date, time, and duration are required.' });
    }

    const durationMinutes = Number(duration);
    if (![30, 60, 90, 120].includes(durationMinutes)) {
      return res.status(400).json({ error: 'Duration must be 30, 60, 90, or 120 minutes.' });
    }

    // Verify the mentorship request
    const [requests] = await executeQuery(
      'SELECT * FROM alumni_mentorship_requests WHERE id = ?',
      [requestId]
    );
    if (!requests.length) {
      return res.status(404).json({ error: 'Mentorship request not found.' });
    }
    const request = requests[0];
    if (request.alumni_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    if (request.status !== 'accepted') {
      return res.status(400).json({ error: 'Can only schedule a meet for accepted requests.' });
    }

    // Get alumni's Google token
    const [tokenRows] = await executeQuery(
      'SELECT refresh_token FROM user_google_tokens WHERE user_id = ?',
      [req.user.id]
    );
    if (!tokenRows.length) {
      return res.status(400).json({ error: 'Please connect your Google account first in Settings.' });
    }

    // Get student email
    const [studentRows] = await executeQuery('SELECT email, name FROM users WHERE id = ?', [request.student_id]);
    const studentEmail = studentRows[0]?.email;
    const studentName = studentRows[0]?.name || 'Student';
    if (!studentEmail) {
      return res.status(400).json({ error: 'Student email not found.' });
    }

    // Build start datetime in IST
    const startDateTime = `${date}T${time}:00+05:30`;
    const summary = topic ? String(topic).trim() : `Mentorship Session with ${studentName}`;

    const { meetLink, eventId } = await googleCalendar.createMeetEvent({
      refreshToken: tokenRows[0].refresh_token,
      summary,
      description: `Mentorship session via ECE-RKV Portal\nStudent: ${studentName} (${studentEmail})`,
      startDateTime,
      durationMinutes,
      attendeeEmail: studentEmail,
    });

    // Update the mentorship request
    await executeQuery(
      `UPDATE alumni_mentorship_requests
       SET meet_link = ?, calendar_event_id = ?, scheduled_at = ?, scheduled_duration_minutes = ?, meeting_topic = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [meetLink, eventId, startDateTime, durationMinutes, summary, requestId]
    );

    res.json({
      message: 'Meeting scheduled successfully',
      meetLink,
      scheduledAt: startDateTime,
    });
  } catch (error) {
    // If Google token is revoked/expired, clean up
    if (error.code === 401 || error.code === 403 || error.message?.includes('invalid_grant')) {
      await executeQuery('DELETE FROM user_google_tokens WHERE user_id = ?', [req.user.id]).catch(() => {});
      return res.status(401).json({ error: 'Google account access expired. Please reconnect in Settings.' });
    }
    next(error);
  }
});

module.exports = router;
