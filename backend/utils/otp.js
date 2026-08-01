const nodemailer = require('nodemailer');

function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

const getFromAddress = () => {
  const fromName = String(process.env.EMAIL_FROM_NAME || 'ECE RKV').trim();
  const fromAddress = String(process.env.EMAIL_FROM_ADDRESS || process.env.EMAIL_USER || '').trim();
  if (!fromAddress) {
    return '';
  }

  // Use "Display Name <email@domain>" so inboxes show a friendly sender name.
  return fromName ? `${fromName} <${fromAddress}>` : fromAddress;
};

const createTransporter = () => {
  const host = String(process.env.EMAIL_HOST || '').trim();
  const port = Number(process.env.EMAIL_PORT || 0);
  const user = String(process.env.EMAIL_USER || '').trim();
  const pass = String(process.env.EMAIL_PASS || '').trim();

  if (!host || !port || !user || !pass) {
    throw new Error('Email service is not configured. Set EMAIL_HOST, EMAIL_PORT, EMAIL_USER, and EMAIL_PASS.');
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user,
      pass,
    },
  });
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

async function sendEmail({ to, subject, text, html }) {
  const transporter = createTransporter();
  const from = getFromAddress();
  if (!from) {
    throw new Error('Email sender is not configured. Set EMAIL_USER (or EMAIL_FROM_ADDRESS).');
  }
  await transporter.sendMail({
    from,
    to,
    subject,
    text,
    html,
  });
}

async function sendOTPEmail(to, otp) {
  try {
    await sendEmail({
      to,
      subject: 'Password Reset OTP',
      text: `Your OTP for password reset is ${otp}`,
    });
  } catch (error) {
    console.error(error.message);
    throw error;
  }
}

async function sendLoginOtpEmail(to, otp, expiryMinutes = 10) {
  try {
    await sendEmail({
      to,
      subject: 'Portal Login OTP',
      text: `Your OTP for login is ${otp}. It expires in ${expiryMinutes} minutes.`,
    });
  } catch (error) {
    console.error(error.message);
    throw error;
  }
}

async function sendLoginAlertEmail(to, context = {}) {
  const name = String(context.name || 'User');
  const loginMethod = String(context.loginMethod || 'Portal login');
  const ipAddress = String(context.ipAddress || 'unknown');
  const userAgent = String(context.userAgent || 'unknown');
  const occurredAt = context.occurredAt
    ? new Date(context.occurredAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
    : new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

  try {
    await sendEmail({
      to,
      subject: 'Login Alert - ECE Portal',
      text: [
        `Hi ${name},`,
        '',
        'A new login was detected in your account.',
        `Method: ${loginMethod}`,
        `Time: ${occurredAt}`,
        `IP: ${ipAddress}`,
        `Device: ${userAgent}`,
        '',
        'If this was not you, change your password immediately and contact admin.'
      ].join('\n')
    });
  } catch (error) {
    console.error(error.message);
    throw error;
  }
}

function getFrontendBaseUrl() {
  const configuredUrl = String(process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  if (configuredUrl) {
    return configuredUrl;
  }

  const allowedOrigins = String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const preferredOrigin =
    allowedOrigins.find((origin) => /^https?:\/\//i.test(origin) && !/localhost|127\.0\.0\.1/i.test(origin)) ||
    allowedOrigins.find((origin) => /^https?:\/\//i.test(origin)) ||
    '';

  return preferredOrigin;
}

function getForgotPasswordUrl() {
  const frontendUrl = getFrontendBaseUrl();
  return frontendUrl ? `${frontendUrl}/forgot-password` : '';
}

function getLoginUrl() {
  const frontendUrl = getFrontendBaseUrl();
  return frontendUrl ? `${frontendUrl}/login` : '';
}

async function sendAlumniApprovalEmail(to, name = 'Alumni') {
  const forgotPasswordUrl = getForgotPasswordUrl();
  const loginUrl = getLoginUrl();
  const safeName = escapeHtml(name);
  const safeForgotPasswordUrl = escapeHtml(forgotPasswordUrl);
  const safeLoginUrl = escapeHtml(loginUrl);
  const lines = [
    `Hi ${name},`,
    '',
    'Your alumni account for the ECE Portal has been approved.',
    '',
    forgotPasswordUrl
      ? `Please click Forgot Password and use this same email address to set your password: ${forgotPasswordUrl}`
      : 'Please open the portal Forgot Password page and use this same email address to set your password.',
    '',
    loginUrl
      ? `After setting your password, sign in from the login page: ${loginUrl}`
      : 'After setting your password, sign in normally with the same email address from the login page.',
    '',
    'Happy mentoring.',
    '',
    'If you did not submit this request, contact the department.',
  ];

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { margin: 0; padding: 0; font-family: 'Segoe UI', Arial, sans-serif; background-color: #f7f3ea; color: #2f2f2f; -webkit-font-smoothing: antialiased; }
    .wrapper { width: 100%; table-layout: fixed; background-color: #f7f3ea; padding: 40px 20px; box-sizing: border-box; }
    .main { margin: 0 auto; width: 100%; max-width: 600px; background-color: #ffffff; border-radius: 12px; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.05); overflow: hidden; border: 1px solid #f1d6c6; }
    .header { padding: 40px 30px; background: linear-gradient(135deg, #fff7f2 0%, #fff1e7 100%); border-bottom: 2px solid #f1d6c6; text-align: center; }
    .header-subtitle { font-size: 14px; letter-spacing: 0.15em; color: #b56a47; font-weight: 700; text-transform: uppercase; margin-bottom: 8px; display: block; }
    .header-title { margin: 0; font-size: 28px; line-height: 1.2; color: #8b0000; font-weight: 800; }
    .content { padding: 40px 30px; }
    .text-large { font-size: 18px; line-height: 1.6; margin: 0 0 16px; font-weight: 600; color: #1a1a1a; }
    .text-regular { font-size: 16px; line-height: 1.6; margin: 0 0 20px; color: #4a4a4a; }
    .btn { display: inline-block; padding: 14px 28px; border-radius: 8px; font-weight: 600; font-size: 16px; text-decoration: none; text-align: center; transition: all 0.3s ease; }
    .btn-primary { background-color: #8b0000; color: #ffffff !important; box-shadow: 0 4px 12px rgba(139, 0, 0, 0.2); border: 2px solid #8b0000; }
    .btn-secondary { background-color: #ffffff; color: #8b0000 !important; border: 2px solid #8b0000; }
    .btn-container { text-align: center; margin: 24px 0 32px; }
    .link-box { background: #fafafa; border: 1px dashed #d1d5db; border-radius: 6px; padding: 12px; margin-bottom: 20px; word-break: break-all; }
    .link-text { margin: 0 0 6px; font-size: 13px; color: #6b7280; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; }
    .link-url { margin: 0; font-size: 14px; line-height: 1.5; color: #b56a47; text-decoration: underline; }
    .footer { padding: 30px; border-top: 1px solid #e5e7eb; background: #fafafa; text-align: center; }
    .footer p { margin: 0 0 8px; font-size: 14px; line-height: 1.6; color: #6b7280; }
    .footer p:last-child { margin-bottom: 0; }
    @media screen and (max-width: 600px) {
      .wrapper { padding: 20px 10px; }
      .header { padding: 30px 20px; }
      .content { padding: 30px 20px; }
      .header-title { font-size: 24px; }
      .btn { display: block; width: 100%; box-sizing: border-box; margin-bottom: 12px; }
    }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="main">
      <div class="header">
        <span class="header-subtitle">ECE Portal Alumni</span>
        <h1 class="header-title">Account Approved</h1>
      </div>
      <div class="content">
        <p class="text-large">Hi ${safeName},</p>
        <p class="text-regular">Your alumni account for the ECE Portal has been approved.</p>
        
        ${forgotPasswordUrl ? `<p class="text-regular">Please use <strong>Forgot Password</strong> with this same email address to set your password.</p>
        <div class="btn-container">
          <a href="${safeForgotPasswordUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">Open Forgot Password</a>
        </div>` : '<p class="text-regular">Please open the portal Forgot Password page and use this same email address to set your password.</p>'}
        
        ${loginUrl ? `<p class="text-regular">After setting your password, sign in from the login page.</p>
        <div class="btn-container" style="margin-top: 0;">
          <a href="${safeLoginUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">Open Login Page</a>
        </div>` : '<p class="text-regular">After setting your password, sign in normally with the same email address from the login page.</p>'}

        ${(forgotPasswordUrl || loginUrl) ? `<div class="link-box">
          <p class="link-text">Alternative Links</p>
          ${forgotPasswordUrl ? `<p class="link-url"><a href="${safeForgotPasswordUrl}" target="_blank" rel="noopener noreferrer" style="color: #6b7280;">${safeForgotPasswordUrl}</a></p>` : ''}
          ${loginUrl && forgotPasswordUrl ? '<div style="height: 8px;"></div>' : ''}
          ${loginUrl ? `<p class="link-url"><a href="${safeLoginUrl}" target="_blank" rel="noopener noreferrer" style="color: #6b7280;">${safeLoginUrl}</a></p>` : ''}
        </div>` : ''}

        <p class="text-regular" style="margin-top: 24px; font-weight: 600; color: #1a1a1a;">Happy mentoring.</p>
      </div>
      <div class="footer">
        <p>If you did not submit this request, contact the department.</p>
      </div>
    </div>
  </div>
</body>
</html>
`;

  try {
    await sendEmail({
      to,
      subject: 'Alumni Account Approved - ECE Portal',
      text: lines.join('\n'),
      html,
    });
  } catch (error) {
    console.error(error.message);
    throw error;
  }
}

async function sendMentorshipRequestEmail(to, context = {}) {
  const alumniName = context.alumniName || 'Alumni';
  const studentName = context.studentName || 'A student';
  const studentEmail = context.studentEmail || '';
  const requestMessage = context.message || '';

  const safeAlumniName = escapeHtml(alumniName);
  const safeStudentName = escapeHtml(studentName);
  const safeStudentEmail = escapeHtml(studentEmail);
  const safeMessage = escapeHtml(requestMessage);

  const frontendUrl = getFrontendBaseUrl();
  const dashboardUrl = frontendUrl ? `${frontendUrl}/dashboard/alumni/mentorship` : '';
  const safeDashboardUrl = escapeHtml(dashboardUrl);

  const lines = [
    `Hi ${alumniName},`,
    '',
    `${studentName} has requested mentorship guidance from you on the ECE Portal.`,
    '',
    `Student Name: ${studentName}`,
    studentEmail ? `Student Email: ${studentEmail}` : '',
    '',
    requestMessage ? `Message: ${requestMessage}` : '',
    requestMessage ? '' : '',
    dashboardUrl
      ? `You can review and respond to this request from your mentorship dashboard: ${dashboardUrl}`
      : 'Please log in to the ECE Portal to review and respond to this request.',
    '',
    'Thank you for supporting our students.',
    '',
    'You received this email because a student requested mentorship on the ECE Portal.',
  ].filter((line) => line !== false && line !== undefined);

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { margin: 0; padding: 0; font-family: 'Segoe UI', Arial, sans-serif; background-color: #f7f3ea; color: #2f2f2f; -webkit-font-smoothing: antialiased; }
    .wrapper { width: 100%; table-layout: fixed; background-color: #f7f3ea; padding: 40px 20px; box-sizing: border-box; }
    .main { margin: 0 auto; width: 100%; max-width: 600px; background-color: #ffffff; border-radius: 12px; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.05); overflow: hidden; border: 1px solid #f1d6c6; }
    .header { padding: 40px 30px; background: linear-gradient(135deg, #fff7f2 0%, #fff1e7 100%); border-bottom: 2px solid #f1d6c6; text-align: center; }
    .header-subtitle { font-size: 14px; letter-spacing: 0.15em; color: #b56a47; font-weight: 700; text-transform: uppercase; margin-bottom: 8px; display: block; }
    .header-title { margin: 0; font-size: 28px; line-height: 1.2; color: #8b0000; font-weight: 800; }
    .content { padding: 40px 30px; }
    .text-large { font-size: 18px; line-height: 1.6; margin: 0 0 16px; font-weight: 600; color: #1a1a1a; }
    .text-regular { font-size: 16px; line-height: 1.6; margin: 0 0 20px; color: #4a4a4a; }
    .btn { display: inline-block; padding: 14px 28px; border-radius: 8px; font-weight: 600; font-size: 16px; text-decoration: none; text-align: center; transition: all 0.3s ease; }
    .btn-primary { background-color: #8b0000; color: #ffffff !important; box-shadow: 0 4px 12px rgba(139, 0, 0, 0.2); border: 2px solid #8b0000; }
    .btn-container { text-align: center; margin: 24px 0 32px; }
    .link-box { background: #fafafa; border: 1px dashed #d1d5db; border-radius: 6px; padding: 12px; margin-bottom: 20px; word-break: break-all; }
    .link-text { margin: 0 0 6px; font-size: 13px; color: #6b7280; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; }
    .link-url { margin: 0; font-size: 14px; line-height: 1.5; color: #b56a47; text-decoration: underline; }
    .footer { padding: 30px; border-top: 1px solid #e5e7eb; background: #fafafa; text-align: center; }
    .footer p { margin: 0 0 8px; font-size: 14px; line-height: 1.6; color: #6b7280; }
    .footer p:last-child { margin-bottom: 0; }
    @media screen and (max-width: 600px) {
      .wrapper { padding: 20px 10px; }
      .header { padding: 30px 20px; }
      .content { padding: 30px 20px; }
      .header-title { font-size: 24px; }
      .btn { display: block; width: 100%; box-sizing: border-box; margin-bottom: 12px; }
    }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="main">
      <div class="header">
        <span class="header-subtitle">ECE Portal Mentorship</span>
        <h1 class="header-title">New Mentorship Request</h1>
      </div>
      <div class="content">
        <p class="text-large">Hi ${safeAlumniName},</p>
        <p class="text-regular">A student has requested mentorship guidance from you on the ECE Portal.</p>

        <div style="background: #fafafa; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; margin-bottom: 20px;">
          <p style="margin: 0 0 8px; font-size: 15px; color: #1a1a1a;"><strong>Student:</strong> ${safeStudentName}</p>
          ${safeStudentEmail ? `<p style="margin: 0; font-size: 15px; color: #1a1a1a;"><strong>Email:</strong> <a href="mailto:${safeStudentEmail}" style="color: #b56a47;">${safeStudentEmail}</a></p>` : ''}
        </div>

        ${safeMessage ? `
        <div style="background: #fff7f2; border-left: 4px solid #8b0000; border-radius: 6px; padding: 16px; margin-bottom: 20px;">
          <p style="margin: 0 0 4px; font-size: 13px; color: #6b7280; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">Student's Message</p>
          <p style="margin: 0; font-size: 15px; line-height: 1.6; color: #4a4a4a;">${safeMessage}</p>
        </div>` : ''}

        <p class="text-regular">Please review and respond to this request from your mentorship dashboard.</p>

        ${dashboardUrl ? `<div class="btn-container">
          <a href="${safeDashboardUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">View Mentorship Requests</a>
        </div>` : ''}

        ${dashboardUrl ? `<div class="link-box">
          <p class="link-text">Direct Link</p>
          <p class="link-url"><a href="${safeDashboardUrl}" target="_blank" rel="noopener noreferrer" style="color: #6b7280;">${safeDashboardUrl}</a></p>
        </div>` : ''}

        <p class="text-regular" style="margin-top: 24px; font-weight: 600; color: #1a1a1a;">Thank you for supporting our students.</p>
      </div>
      <div class="footer">
        <p>You received this email because a student requested mentorship on the ECE Portal.</p>
      </div>
    </div>
  </div>
</body>
</html>
`;

  try {
    await sendEmail({
      to,
      subject: 'New Mentorship Request - ECE Portal',
      text: lines.join('\n'),
      html,
    });
  } catch (error) {
    console.error(error.message);
    throw error;
  }
}

async function sendAlumniProfileUpdateReminderEmail(to, context = {}) {
  const name = escapeHtml(context.name || 'Alumni');
  const company = escapeHtml(context.company || '');
  const position = escapeHtml(context.position || '');
  const graduationYear = escapeHtml(context.graduationYear || '');
  const lastUpdated = context.lastUpdated
    ? new Date(context.lastUpdated).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', year: 'numeric', month: 'long', day: 'numeric' })
    : 'a while ago';
  const safeLastUpdated = escapeHtml(lastUpdated);

  const frontendUrl = getFrontendBaseUrl();
  const profileUrl = frontendUrl ? `${frontendUrl}/dashboard/alumni/profile` : '';
  const safeProfileUrl = escapeHtml(profileUrl);

  const currentInfoItems = [
    position ? `<strong>Position:</strong> ${position}` : null,
    company ? `<strong>Company:</strong> ${company}` : null,
    graduationYear ? `<strong>Graduation Year:</strong> ${graduationYear}` : null,
  ].filter(Boolean);

  const lines = [
    `Hi ${context.name || 'Alumni'},`,
    '',
    'It\'s been a month since your last profile update on the ECE Portal.',
    '',
    'Keeping your profile up to date helps current students discover mentorship and career opportunities.',
    '',
    'Here are a few things you might want to review:',
    '  - Current company and position',
    '  - Skills and expertise',
    '  - Mentoring availability',
    '  - Work experience and achievements',
    '',
    profileUrl
      ? `Update your profile here: ${profileUrl}`
      : 'Please log in to the ECE Portal to update your profile.',
    '',
    'Thank you for staying connected with the ECE community.',
  ];

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { margin: 0; padding: 0; font-family: 'Segoe UI', Arial, sans-serif; background-color: #f7f3ea; color: #2f2f2f; -webkit-font-smoothing: antialiased; }
    .wrapper { width: 100%; table-layout: fixed; background-color: #f7f3ea; padding: 40px 20px; box-sizing: border-box; }
    .main { margin: 0 auto; width: 100%; max-width: 600px; background-color: #ffffff; border-radius: 12px; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.05); overflow: hidden; border: 1px solid #f1d6c6; }
    .header { padding: 40px 30px; background: linear-gradient(135deg, #fff7f2 0%, #fff1e7 100%); border-bottom: 2px solid #f1d6c6; text-align: center; }
    .header-subtitle { font-size: 14px; letter-spacing: 0.15em; color: #b56a47; font-weight: 700; text-transform: uppercase; margin-bottom: 8px; display: block; }
    .header-title { margin: 0; font-size: 28px; line-height: 1.2; color: #8b0000; font-weight: 800; }
    .content { padding: 40px 30px; }
    .text-large { font-size: 18px; line-height: 1.6; margin: 0 0 16px; font-weight: 600; color: #1a1a1a; }
    .text-regular { font-size: 16px; line-height: 1.6; margin: 0 0 20px; color: #4a4a4a; }
    .btn { display: inline-block; padding: 14px 28px; border-radius: 8px; font-weight: 600; font-size: 16px; text-decoration: none; text-align: center; transition: all 0.3s ease; }
    .btn-primary { background-color: #8b0000; color: #ffffff !important; box-shadow: 0 4px 12px rgba(139, 0, 0, 0.2); border: 2px solid #8b0000; }
    .btn-container { text-align: center; margin: 24px 0 32px; }
    .info-card { background: #fafafa; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; margin-bottom: 24px; }
    .info-card p { margin: 0 0 8px; font-size: 15px; color: #1a1a1a; }
    .info-card p:last-child { margin-bottom: 0; }
    .checklist { list-style: none; padding: 0; margin: 0 0 24px; }
    .checklist li { padding: 10px 0 10px 32px; font-size: 15px; line-height: 1.5; color: #4a4a4a; border-bottom: 1px solid #f3f4f6; position: relative; }
    .checklist li:last-child { border-bottom: none; }
    .checklist li::before { content: '\\2714'; position: absolute; left: 4px; top: 10px; font-size: 14px; color: #8b0000; }
    .highlight-box { background: #fff7f2; border-left: 4px solid #8b0000; border-radius: 6px; padding: 16px; margin-bottom: 24px; }
    .link-box { background: #fafafa; border: 1px dashed #d1d5db; border-radius: 6px; padding: 12px; margin-bottom: 20px; word-break: break-all; }
    .link-text { margin: 0 0 6px; font-size: 13px; color: #6b7280; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; }
    .link-url { margin: 0; font-size: 14px; line-height: 1.5; color: #b56a47; text-decoration: underline; }
    .footer { padding: 30px; border-top: 1px solid #e5e7eb; background: #fafafa; text-align: center; }
    .footer p { margin: 0 0 8px; font-size: 14px; line-height: 1.6; color: #6b7280; }
    .footer p:last-child { margin-bottom: 0; }
    @media screen and (max-width: 600px) {
      .wrapper { padding: 20px 10px; }
      .header { padding: 30px 20px; }
      .content { padding: 30px 20px; }
      .header-title { font-size: 24px; }
      .btn { display: block; width: 100%; box-sizing: border-box; }
    }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="main">
      <div class="header">
        <span class="header-subtitle">ECE Portal Alumni</span>
        <h1 class="header-title">Time to Update Your Profile</h1>
      </div>
      <div class="content">
        <p class="text-large">Hi ${name},</p>
        <p class="text-regular">It's been a while since you last updated your alumni profile on the ECE Portal. Keeping your profile current helps students discover mentorship and career opportunities.</p>

        ${currentInfoItems.length ? `
        <div class="info-card">
          <p style="font-size: 13px; color: #6b7280; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 12px;">Your Current Info</p>
          ${currentInfoItems.map(item => '<p>' + item + '</p>').join('\n          ')}
          <p style="margin-top: 12px; font-size: 13px; color: #9ca3af;">Last updated: ${safeLastUpdated}</p>
        </div>` : ''}

        <div class="highlight-box">
          <p style="margin: 0; font-size: 13px; color: #6b7280; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">Things to Review</p>
        </div>

        <ul class="checklist">
          <li>Current company &amp; position</li>
          <li>Skills &amp; areas of expertise</li>
          <li>Mentoring availability</li>
          <li>Work experience &amp; achievements</li>
          <li>LinkedIn, GitHub &amp; portfolio links</li>
          <li>Contact visibility preferences</li>
        </ul>

        ${profileUrl ? `
        <div class="btn-container">
          <a href="${safeProfileUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">Update My Profile</a>
        </div>` : '<p class="text-regular">Please log in to the ECE Portal to update your profile.</p>'}

        ${profileUrl ? `
        <div class="link-box">
          <p class="link-text">Direct Link</p>
          <p class="link-url"><a href="${safeProfileUrl}" target="_blank" rel="noopener noreferrer" style="color: #6b7280;">${safeProfileUrl}</a></p>
        </div>` : ''}

        <p class="text-regular" style="margin-top: 24px; font-weight: 600; color: #1a1a1a;">Thank you for staying connected with the ECE community.</p>
      </div>
      <div class="footer">
        <p>You received this email because you are a registered alumni on the ECE Portal.</p>
        <p style="font-size: 12px; color: #9ca3af;">This is a monthly reminder. Your profile helps students find mentors and career guidance.</p>
      </div>
    </div>
  </div>
</body>
</html>
`;

  try {
    await sendEmail({
      to,
      subject: 'Update Your Alumni Profile - ECE Portal',
      text: lines.join('\n'),
      html,
    });
  } catch (error) {
    console.error(error.message);
    throw error;
  }
}

module.exports = {
  generateOTP,
  sendOTPEmail,
  sendLoginOtpEmail,
  sendLoginAlertEmail,
  sendAlumniApprovalEmail,
  sendMentorshipRequestEmail,
  sendAlumniProfileUpdateReminderEmail,
};

