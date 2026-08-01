const express = require('express');
const http = require('http');
const https = require('https');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { executeQuery } = require('../config/database');
const { resolveProfileImage } = require('../utils/images');
const { generateOTP, sendOTPEmail, sendLoginOtpEmail, sendLoginAlertEmail } = require('../utils/otp');
const { authenticateToken } = require('../middleware/auth');
const { sendToUsers } = require('../services/pushService');
const {
  SECURITY_ROLES,
  TWO_FACTOR_ROLES,
  normalizeRole,
  getSecurityPreferences,
} = require('../services/userSettingsService');
const router = express.Router();

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  throw new Error('JWT_SECRET is not defined');
}

const otpExpiryMinutes = (() => {
  const value = parseInt(process.env.OTP_EXPIRY_MINUTES, 10);
  return Number.isNaN(value) || value <= 0 ? 10 : value;
})();

const loginOtpExpiryMinutes = (() => {
  const value = parseInt(process.env.LOGIN_OTP_EXPIRY_MINUTES, 10);
  return Number.isNaN(value) || value <= 0 ? 20 : value;
})();

const supabaseAuthUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || '').trim();

let ensuredLoginOtpColumns = false;
let ensureLoginOtpColumnsPromise = null;

const ensureLoginOtpColumns = async () => {
  if (ensuredLoginOtpColumns) return;
  if (!ensureLoginOtpColumnsPromise) {
    ensureLoginOtpColumnsPromise = (async () => {
      await executeQuery(
        'ALTER TABLE users ADD COLUMN IF NOT EXISTS login_otp_hash VARCHAR(255)'
      );
      await executeQuery(
        'ALTER TABLE users ADD COLUMN IF NOT EXISTS login_otp_expires TIMESTAMP'
      );
      ensuredLoginOtpColumns = true;
    })().finally(() => {
      ensureLoginOtpColumnsPromise = null;
    });
  }

  await ensureLoginOtpColumnsPromise;
};

const requestJson = (url, options = {}) =>
  new Promise((resolve, reject) => {
    const target = new URL(url);
    const transport = target.protocol === 'http:' ? http : https;
    const req = transport.request(
      target,
      {
        method: options.method || 'GET',
        headers: options.headers || {},
        timeout: options.timeoutMs || 15000,
      },
      (res) => {
        let raw = '';
        res.setEncoding('utf8');

        res.on('data', (chunk) => {
          raw += chunk;
        });

        res.on('end', () => {
          let payload = null;
          try {
            payload = raw ? JSON.parse(raw) : null;
          } catch {
            payload = raw || null;
          }

          resolve({
            statusCode: res.statusCode || 500,
            payload,
            raw,
          });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Request timed out'));
    });

    req.on('error', (error) => {
      reject(error);
    });

    if (options.body) {
      req.write(options.body);
    }

    req.end();
  });

const buildAppToken = (user) => {
  const id = Number(user.id);
  if (Number.isNaN(id)) {
    return null;
  }

  return jwt.sign(
    { id, email: user.email, role: user.role },
    jwtSecret,
    { expiresIn: '24h' }
  );
};

const buildUserPayload = async (user) => {
  const {
    password: _password,
    reset_otp: _resetOtp,
    reset_expires: _resetExpires,
    login_otp_hash: _loginOtpHash,
    login_otp_expires: _loginOtpExpires,
    profile_image,
    ...rest
  } = user;
  return {
    ...rest,
    profileImage: await resolveProfileImage(profile_image)
  };
};

const buildLoginAlertContext = (req, provider = 'password') => {
  const forwardedFor = String(req.headers['x-forwarded-for'] || '');
  const ipAddress =
    forwardedFor.split(',').map((value) => value.trim()).find(Boolean) ||
    req.ip ||
    req.socket?.remoteAddress ||
    'unknown';
  const userAgent = String(req.headers['user-agent'] || 'unknown');

  return {
    loginMethod: provider === 'google' ? 'Google Sign-In' : 'Password Sign-In',
    ipAddress,
    userAgent,
    occurredAt: new Date().toISOString(),
  };
};

const sendLoginAlerts = async (user, req, provider = 'password') => {
  const userId = Number(user?.id);
  const role = normalizeRole(user?.role);
  if (Number.isNaN(userId) || !SECURITY_ROLES.has(role)) {
    return;
  }

  const securitySettings = await getSecurityPreferences(userId, role);
  if (!securitySettings.loginAlerts) {
    return;
  }

  const context = buildLoginAlertContext(req, provider);
  const title = 'Login Alert';
  const message = `${context.loginMethod} on ${new Date(context.occurredAt).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })} from IP ${context.ipAddress}`;

  try {
    await executeQuery(
      'INSERT INTO notifications (title, message, type, user_id, data) VALUES (?, ?, ?, ?, ?)',
      [
        title,
        message,
        'security',
        userId,
        JSON.stringify({
          type: 'login_alert',
          method: context.loginMethod,
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
          occurredAt: context.occurredAt,
        }),
      ]
    );
  } catch (error) {
    console.error('Failed to save login alert notification:', error);
  }

  sendToUsers([userId], {
    title,
    body: message,
    data: {
      type: 'login_alert',
      method: context.loginMethod,
      occurredAt: context.occurredAt,
    },
  }).catch((error) => {
    console.error('Failed to send login alert push notification:', error);
  });

  sendLoginAlertEmail(user.email, {
    name: user.name,
    loginMethod: context.loginMethod,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
    occurredAt: context.occurredAt,
  }).catch((error) => {
    console.error('Failed to send login alert email:', error);
  });
};

const shouldRequireLoginOtp = async (user) => {
  const userId = Number(user?.id);
  const role = normalizeRole(user?.role);
  if (Number.isNaN(userId) || !TWO_FACTOR_ROLES.has(role)) {
    return false;
  }

  const securitySettings = await getSecurityPreferences(userId, role);
  return Boolean(securitySettings.twoFactorAuth);
};

const issueLoginOtp = async (user) => {
  const userId = Number(user?.id);
  if (Number.isNaN(userId)) {
    throw new Error('Invalid user ID');
  }

  await ensureLoginOtpColumns();

  const otp = generateOTP();
  const hashedOtp = await bcrypt.hash(otp, 10);
  await executeQuery(
    `UPDATE users
     SET login_otp_hash = ?,
         login_otp_expires = CURRENT_TIMESTAMP + (? * INTERVAL '1 minute')
     WHERE id = ?`,
    [hashedOtp, loginOtpExpiryMinutes, userId]
  );

  if (typeof sendLoginOtpEmail === 'function') {
    await sendLoginOtpEmail(user.email, otp, loginOtpExpiryMinutes);
    return;
  }

  await sendOTPEmail(user.email, otp);
};

const getGraduationYear = (user) => {
  const existingYear = Number(user?.graduation_year ?? user?.graduationYear);
  if (Number.isFinite(existingYear) && existingYear >= 1900) {
    return existingYear;
  }

  return new Date().getFullYear();
};

const isGraduatedStudent = (user) => {
  if (normalizeRole(user?.role) !== 'student') {
    return false;
  }

  const year = Number(user?.year);
  const section = String(user?.section || '').trim().toUpperCase();

  return (Number.isFinite(year) && year >= 5) || section === 'GRADUATED';
};

const ensureAlumniProfile = async (userId, graduationYear) => {
  const [profileRows] = await executeQuery(
    'SELECT id FROM alumni_profiles WHERE user_id = ?',
    [userId]
  );

  if (profileRows?.length) {
    await executeQuery(
      `UPDATE alumni_profiles
       SET graduation_year = COALESCE(graduation_year, ?),
           verification_status = 'approved',
           verified_at = COALESCE(verified_at, CURRENT_TIMESTAMP),
           profile_visibility = COALESCE(profile_visibility, 'visible_to_students_staff'),
           contact_visibility = COALESCE(contact_visibility, 'opt_in'),
           is_available_for_mentoring = COALESCE(is_available_for_mentoring, 1),
           allow_email = COALESCE(allow_email, 0),
           allow_phone = COALESCE(allow_phone, 0),
           updated_at = CURRENT_TIMESTAMP
       WHERE user_id = ?`,
      [graduationYear, userId]
    );
    return;
  }

  await executeQuery(
    `INSERT INTO alumni_profiles (
       user_id,
       graduation_year,
       verification_status,
       verified_at,
       profile_visibility,
       contact_visibility,
       is_available_for_mentoring,
       allow_email,
       allow_phone,
       created_at,
       updated_at
     ) VALUES (?, ?, 'approved', CURRENT_TIMESTAMP, 'visible_to_students_staff', 'opt_in', 1, 0, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
    [userId, graduationYear]
  );
};

const prepareAuthenticatedUser = async (user) => {
  if (!isGraduatedStudent(user)) {
    return { user, alumniProfileNeedsSetup: false };
  }

  const userId = Number(user?.id);
  if (Number.isNaN(userId)) {
    return { user, alumniProfileNeedsSetup: false };
  }

  const graduationYear = getGraduationYear(user);
  await executeQuery(
    `UPDATE users
     SET role = 'alumni',
         year = NULL,
         semester = NULL,
         section = NULL,
         graduation_year = COALESCE(graduation_year, ?)
     WHERE id = ? AND role = 'student'`,
    [graduationYear, userId]
  );
  await ensureAlumniProfile(userId, graduationYear);

  const [updatedRows] = await executeQuery('SELECT * FROM users WHERE id = ?', [userId]);
  const updatedUser = updatedRows?.[0] || {
    ...user,
    role: 'alumni',
    year: null,
    semester: null,
    section: null,
    graduation_year: user.graduation_year || graduationYear,
  };

  return { user: updatedUser, alumniProfileNeedsSetup: true };
};

const sendLoginSuccess = async (res, user, options = {}) => {
  const message = options.message || 'Login successful';
  const provider = options.provider || 'password';
  const req = options.req;
  const {
    user: authenticatedUser,
    alumniProfileNeedsSetup,
  } = await prepareAuthenticatedUser(user);

  const token = buildAppToken(authenticatedUser);
  if (!token) {
    return res.status(500).json({ error: 'Invalid user ID' });
  }

  const userWithoutPassword = await buildUserPayload(authenticatedUser);
  if (alumniProfileNeedsSetup) {
    userWithoutPassword.alumniProfileNeedsSetup = true;
  }

  if (req) {
    sendLoginAlerts(authenticatedUser, req, provider).catch((error) => {
      console.error('Login alert dispatch failed:', error);
    });
  }

  return res.json({
    message,
    token,
    user: userWithoutPassword
  });
};

// Login route
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const normalizedEmail = String(email || '').trim().toLowerCase();
    const [rows] = await executeQuery('SELECT * FROM users WHERE LOWER(email) = ?', [normalizedEmail]);
    const user = rows && rows[0];

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const requiresOtp = await shouldRequireLoginOtp(user);
    if (requiresOtp) {
      await issueLoginOtp(user);
      return res.json({
        requiresOtp: true,
        email: user.email,
        otpExpiresInMinutes: loginOtpExpiryMinutes,
        message: 'OTP sent to your email.',
      });
    }

    return sendLoginSuccess(res, user, { message: 'Login successful', provider: 'password', req });
  } catch (error) {
    console.error('Auth login error:', error);
    next(error);
  }
});

router.post('/google/supabase', async (req, res, next) => {
  try {
    if (!supabaseAuthUrl || !supabaseAnonKey) {
      return res.status(500).json({
        error: 'Google sign-in is not configured on server. Missing SUPABASE_URL or SUPABASE_ANON_KEY.'
      });
    }

    const accessToken =
      typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';

    if (!accessToken) {
      return res.status(400).json({ error: 'accessToken is required' });
    }

    const supabaseResponse = await requestJson(`${supabaseAuthUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${accessToken}`
      }
    });

    if (supabaseResponse.statusCode < 200 || supabaseResponse.statusCode >= 300) {
      const payload =
        supabaseResponse.payload && typeof supabaseResponse.payload === 'object'
          ? supabaseResponse.payload
          : {};
      const message =
        payload.error_description || payload.error || payload.msg || 'Invalid Google session token';
      return res.status(401).json({ error: message });
    }

    const supabaseUser =
      supabaseResponse.payload && typeof supabaseResponse.payload === 'object'
        ? supabaseResponse.payload
        : {};
    const provider =
      supabaseUser?.app_metadata?.provider ||
      supabaseUser?.identities?.[0]?.provider ||
      null;

    if (provider && provider !== 'google') {
      return res.status(400).json({ error: 'This endpoint supports Google provider only.' });
    }

    const email = typeof supabaseUser?.email === 'string'
      ? supabaseUser.email.trim().toLowerCase()
      : '';

    if (!email) {
      return res.status(400).json({ error: 'Google account email is missing from Supabase user.' });
    }

    const [rows] = await executeQuery('SELECT * FROM users WHERE LOWER(email) = ?', [email]);
    const user = rows && rows[0];

    if (!user) {
      return res.status(403).json({
        error: 'No portal account found for this Google email. Contact admin.'
      });
    }

    return sendLoginSuccess(res, user, {
      message: 'Google sign-in successful',
      provider: 'google',
      req,
    });
  } catch (error) {
    console.error('Supabase Google login error:', error);
    next(error);
  }
});

router.post('/verify-login-otp', async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const otp = String(req.body?.otp || '').trim();

    if (!email || !otp) {
      return res.status(400).json({ error: 'Email and OTP are required' });
    }

    await ensureLoginOtpColumns();

    const [rows] = await executeQuery(
      `SELECT *
       FROM users
       WHERE LOWER(email) = ?
         AND login_otp_hash IS NOT NULL
         AND login_otp_expires IS NOT NULL
         AND login_otp_expires > CURRENT_TIMESTAMP`,
      [email]
    );
    const user = rows?.[0];
    if (!user) {
      await executeQuery(
        'UPDATE users SET login_otp_hash = NULL, login_otp_expires = NULL WHERE LOWER(email) = ?',
        [email]
      );
      return res.status(400).json({ error: 'Invalid or expired OTP' });
    }

    const valid = await bcrypt.compare(otp, user.login_otp_hash);
    if (!valid) {
      return res.status(400).json({ error: 'Invalid OTP' });
    }

    await executeQuery(
      'UPDATE users SET login_otp_hash = NULL, login_otp_expires = NULL WHERE id = ?',
      [user.id]
    );

    return sendLoginSuccess(res, user, { message: 'Login successful', provider: 'password', req });
  } catch (error) {
    console.error('Verify login OTP error:', error);
    next(error);
  }
});

// Refresh JWT
router.get('/refresh', authenticateToken, async (req, res, next) => {
  try {
    const [rows] = await executeQuery('SELECT * FROM users WHERE id = ?', [req.user.id]);
    const currentUser = rows?.[0] || req.user;
    const {
      user: authenticatedUser,
      alumniProfileNeedsSetup,
    } = await prepareAuthenticatedUser(currentUser);
    const token = buildAppToken(authenticatedUser);
    if (!token) {
      return res.status(500).json({ error: 'Invalid user ID' });
    }

    const userPayload = await buildUserPayload(authenticatedUser);
    if (alumniProfileNeedsSetup) {
      userPayload.alumniProfileNeedsSetup = true;
    }

    res.json({ token, user: userPayload });
  } catch (error) {
    console.error('Auth refresh error:', error);
    next(error);
  }
});

router.post('/request-reset', async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const [rows] = await executeQuery('SELECT id FROM users WHERE LOWER(email) = ?', [email]);
    const user = rows && rows[0];
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const otp = generateOTP();
    const hashedOtp = await bcrypt.hash(otp, 10);
    await executeQuery(
      'UPDATE users SET reset_otp = ?, reset_expires = DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE) WHERE id = ?',
      [hashedOtp, otpExpiryMinutes, user.id]
    );
    await sendOTPEmail(email, otp);

    res.json({ message: 'OTP sent' });
  } catch (error) {
    next(error);
  }
});

router.post('/verify-otp', async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const otp = String(req.body?.otp || '').trim();
    if (!email || !otp) {
      return res.status(400).json({ error: 'Email and OTP are required' });
    }

    const [rows] = await executeQuery(
      'SELECT reset_otp FROM users WHERE LOWER(email) = ? AND reset_expires > CURRENT_TIMESTAMP',
      [email]
    );
    const user = rows && rows[0];
    if (!user || !user.reset_otp) {
      return res.status(400).json({ error: 'Invalid or expired OTP' });
    }

    const valid = await bcrypt.compare(otp, user.reset_otp);
    if (!valid) {
      return res.status(400).json({ error: 'Invalid OTP' });
    }

    res.json({ message: 'OTP verified' });
  } catch (error) {
    next(error);
  }
});

router.post('/reset-password', async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const otp = String(req.body?.otp || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    if (!email || !otp || !newPassword) {
      return res.status(400).json({ error: 'Email, OTP and newPassword are required' });
    }

    const [rows] = await executeQuery(
      `SELECT id, reset_otp
         FROM users
        WHERE LOWER(email) = ?
          AND reset_expires IS NOT NULL
          AND reset_expires > CURRENT_TIMESTAMP`,
      [email]
    );
    const user = rows && rows[0];
    if (!user || !user.reset_otp) {
      return res.status(400).json({ error: 'Invalid or expired OTP' });
    }

    const valid = await bcrypt.compare(otp, user.reset_otp);
    if (!valid) {
      return res.status(400).json({ error: 'Invalid OTP' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await executeQuery(
      'UPDATE users SET password = ?, reset_otp = NULL, reset_expires = NULL WHERE id = ?',
      [hashedPassword, user.id]
    );

    res.json({ message: 'Password reset successful' });
  } catch (error) {
    console.error('Password reset failed:', error);
    next(error);
  }
});

router.post('/change-password', authenticateToken, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res
        .status(400)
        .json({ error: 'currentPassword and newPassword are required' });
    }

    const { id } = req.user; // set by authenticateToken
    const [rows] = await executeQuery('SELECT password FROM users WHERE id = ?', [id]);
    const user = rows && rows[0];
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const ok = await bcrypt.compare(currentPassword, user.password);
    if (!ok) {
      return res.status(400).json({ error: 'Current password incorrect' });
    }

    const hashed = await bcrypt.hash(newPassword, 10);
    await executeQuery('UPDATE users SET password = ? WHERE id = ?', [hashed, id]);

    res.json({ message: 'Password updated' });
  } catch (error) {
    console.error('Change password error:', error);
    next(error);
  }
});

module.exports = router;
