// Force Node.js to use UTC internally — IST display is handled by the frontend
process.env.TZ = 'UTC';
const express = require('express');
const path = require('path');
const http = require('http');
const cors = require('cors');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { buildCorsOptions, createOriginPolicy } = require('./config/originPolicy');

const app = express();
const server = http.createServer(app);
// Allow long-running requests such as large Excel imports
server.setTimeout(15 * 60 * 1000); // 15 minutes
// TODO: Offload heavy processing (e.g., Excel parsing) to a background job queue
// so the API can respond immediately while work continues asynchronously.
const PORT = process.env.PORT || 6000;
const { setupSocket } = require('./socket');
const io = setupSocket(server);
app.set('io', io);

// Import routes
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const chatRoutes = require('./routes/chat');
const groupRoutes = require('./routes/groups');
const timetableRoutes = require('./routes/timetable');
const subjectRoutes = require('./routes/subjects');
const attendanceRoutes = require('./routes/attendance');
const marksRoutes = require('./routes/marks');
const announcementRoutes = require('./routes/announcements');
const analyticsRoutes = require('./routes/analytics');
const classRoutes = require('./routes/classes');
const studentRoutes = require('./routes/students');
const notificationRoutes = require('./routes/notifications');
const conversationRoutes = require('./routes/conversations');
const uploadRoutes = require('./routes/uploads');
const professorRoutes = require('./routes/professors');
const publicRoutes = require('./routes/public');
const deviceRoutes = require('./routes/devices');
const pushRoutes = require('./routes/push');
const complaintRoutes = require('./routes/complaints');
const extraClassRoutes = require('./routes/extraClasses');
const attendanceOverallImportRoutes = require('./routes/attendanceOverallImport');
const internshipRoutes = require('./routes/internships');
const extracurricularRoutes = require('./routes/extracurriculars');
const medicalLeaveRoutes = require('./routes/medicalLeaves');
const permissionRoutes = require('./routes/permissions');
const systemRoutes = require('./routes/system');
const { startAlumniProfileReminderScheduler } = require('./services/alumniProfileReminderScheduler');
const { startAttendanceAlertScheduler } = require('./services/attendanceAlertScheduler');

// Middleware
const originPolicy = createOriginPolicy(process.env);

const corsOptionsDelegate = (req, callback) => {
  const options = buildCorsOptions({
    origin: req.header('Origin'),
    requestHeaders: req.header('Access-Control-Request-Headers'),
    originPolicy,
  });

  if (options) {
    return callback(null, options);
  }

  return callback(new Error(`Not allowed by CORS: ${req.header('Origin')}`));
};

app.use(cors(corsOptionsDelegate));
app.options('*', cors(corsOptionsDelegate));
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(express.json({ limit: '1mb' }));

// Global API rate limit: 200 requests per minute per IP
const globalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
});
app.use('/api', globalLimiter);


// Rate limit for bulk operations: 5 per hour per IP
const bulkOpLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many bulk operations. Please try again later.' },
});
app.use('/api/users/bulk', bulkOpLimiter);

// Strict rate limit for chat message sending: 30 per minute per IP
const chatMessageLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Message rate limit exceeded. Please slow down.' },
});
app.use('/api/messages/send', chatMessageLimiter);
app.use('/api/chat/groups/:groupId/messages', (req, res, next) => {
  if (req.method === 'POST') return chatMessageLimiter(req, res, next);
  next();
});
const serveLocalUploads = process.env.SERVE_LOCAL_UPLOADS !== 'false';
if (serveLocalUploads) {
  const { getUploadsRoot } = require('./services/localUploads');
  app.use('/uploads', express.static(getUploadsRoot()));
}

// Add ngrok browser warning bypass
app.use((req, res, next) => {
  res.setHeader('ngrok-skip-browser-warning', 'true');
  next();
});

// Database connection
const { connectDB } = require('./config/database');

async function connectToDatabase() {
  try {
    await connectDB();
  } catch (error) {
    console.error('Database connection failed:', error);
    process.exit(1);
  }
}

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/timetable', timetableRoutes);
app.use('/api/subjects', subjectRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/internal-marks', marksRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/classes', classRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/professors', professorRoutes);
app.use('/api/resumes', require('./routes/resumes'));
app.use('/api/alumni', require('./routes/alumni'));
app.use('/api/messages', require('./routes/messages'));
app.use('/api/marks', require('./routes/marks'));
app.use('/api/public', publicRoutes);
app.use('/api/devices', deviceRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/extra-classes', extraClassRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/internships', internshipRoutes);
app.use('/api/extracurriculars', extracurricularRoutes);
app.use('/api/medical-leaves', medicalLeaveRoutes);
app.use('/api/permissions', permissionRoutes);
app.use('/api/attendance-overall', attendanceOverallImportRoutes);
app.use('/api/system', systemRoutes);

// Health check route
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Always return JSON for unmatched API routes (never HTML)
app.use('/api', (req, res) => {
  res.status(404).json({
    error: 'API route not found',
    path: req.originalUrl,
  });
});

// Global error handler
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }
  console.error('Unhandled error:', err.stack || err);
  const statusCode = /Not allowed by CORS/i.test(err?.message || '')
    ? 403
    : (err.status || err.statusCode || 500);

  // In production, never leak internal error details to clients
  const isProduction = process.env.NODE_ENV === 'production';
  let clientMessage;
  if (statusCode === 403) {
    clientMessage = 'Forbidden';
  } else if (statusCode >= 500 && isProduction) {
    clientMessage = 'An unexpected error occurred. Please try again later.';
  } else {
    clientMessage = err.message || 'Server error';
  }

  res.status(statusCode).json({ error: clientMessage });
});

// Start server
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Update backend/.env or stop the process using that port.`);
    process.exit(1);
  }
});

connectToDatabase().then(() => {
  startAttendanceAlertScheduler();
  server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
});

module.exports = app;

startAlumniProfileReminderScheduler();
  
