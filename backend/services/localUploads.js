const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { randomUUID } = require('crypto');

const EXTENSION_FROM_MIME = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
};

let ensuredRoot;
let ensurePromise;

function getUploadsRoot() {
  const configured = process.env.LOCAL_UPLOADS_DIR;
  if (configured) {
    return path.resolve(configured);
  }
  return path.resolve(__dirname, '..', 'uploads');
}

function ensureUploadDirectories(root) {
  if (ensurePromise && ensuredRoot === root) {
    return ensurePromise;
  }

  const chatDir = path.join(root, 'chat');
  const profileDir = path.join(root, 'profile');
  const internshipDir = path.join(root, 'internships');
  const extracurricularDir = path.join(root, 'extracurriculars');
  const medicalLeaveDir = path.join(root, 'medical-leaves');
  const alumniJoinRequestDir = path.join(root, 'alumni-join-requests');

  ensurePromise = Promise.all([
    fsp.mkdir(chatDir, { recursive: true }),
    fsp.mkdir(profileDir, { recursive: true }),
    fsp.mkdir(internshipDir, { recursive: true }),
    fsp.mkdir(extracurricularDir, { recursive: true }),
    fsp.mkdir(medicalLeaveDir, { recursive: true }),
    fsp.mkdir(alumniJoinRequestDir, { recursive: true }),
  ])
    .then(() => {
      ensuredRoot = root;
    })
    .catch(error => {
      ensurePromise = null;
      throw error;
    });

  return ensurePromise;
}

function normalizeKey(key) {
  if (!key) return null;
  const withoutUploadsPrefix = key.replace(/^\/?uploads\/?/i, '');
  const sanitized = withoutUploadsPrefix
    .split(/[\\/]+/)
    .filter(Boolean)
    .join('/');
  return sanitized || null;
}

function getLocalFileInfo(key) {
  const normalized = normalizeKey(key);
  if (!normalized) return null;

  const root = getUploadsRoot();
  const absolutePath = path.join(root, ...normalized.split('/'));
  const resolvedRoot = path.resolve(root);
  const resolvedPath = path.resolve(absolutePath);

  if (!resolvedPath.startsWith(resolvedRoot + path.sep) && resolvedPath !== resolvedRoot) {
    return null;
  }

  return { key: normalized, absolutePath: resolvedPath };
}

async function findExistingLocalFile(key) {
  const info = getLocalFileInfo(key);
  if (!info) return null;

  try {
    await fsp.access(info.absolutePath, fs.constants.R_OK);
    return info;
  } catch (error) {
    if (error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

function getExtension(file) {
  const ext = path.extname(file?.originalname || '').toLowerCase();
  if (ext) {
    return ext;
  }
  const mimeExt = EXTENSION_FROM_MIME[file?.mimetype];
  if (mimeExt) {
    return mimeExt;
  }
  return '';
}

function getBaseUrl(req) {
  const configured = process.env.API_BASE_URL?.trim();
  if (configured) {
    const trimmed = configured.replace(/\/$/, '');
    const withoutApi = trimmed.replace(/\/api$/i, '');
    return withoutApi || trimmed;
  }

  if (!req) return '';

  const forwardedHost = req.headers?.['x-forwarded-host'];
  const host = forwardedHost || (typeof req.get === 'function' ? req.get('host') : undefined);
  if (!host) {
    return '';
  }

  const forwardedProto = req.headers?.['x-forwarded-proto'];
  const protocol = forwardedProto || req.protocol || 'http';
  return `${protocol}://${host}`;
}

function buildPublicUrl(req, key) {
  const info = getLocalFileInfo(key);
  if (!info) return null;

  const base = getBaseUrl(req);
  const encodedKey = info.key
    .split('/')
    .map(segment => encodeURIComponent(segment))
    .join('/');

  if (!base) {
    return `/uploads/${encodedKey}`;
  }

  return `${base}/uploads/${encodedKey}`;
}

async function saveFile({ req, file, folder }) {
  if (!file || (!file.path && !Buffer.isBuffer(file.buffer))) {
    throw new Error('A valid file is required');
  }

  const root = getUploadsRoot();
  await ensureUploadDirectories(root);

  const extension = getExtension(file);
  const filename = `${randomUUID()}${extension}`;
  const relativeKey = `${folder}/${filename}`;
  const absolutePath = path.join(root, folder, filename);

  if (file.path) {
    // Disk storage — rename/move the temp file
    await fsp.rename(file.path, absolutePath).catch(async () => {
      // Cross-device rename fails; fall back to copy + delete
      await fsp.copyFile(file.path, absolutePath);
      await fsp.unlink(file.path).catch(() => {});
    });
  } else {
    await fsp.writeFile(absolutePath, file.buffer);
  }

  const url = buildPublicUrl(req, relativeKey);
  return { key: relativeKey, url, absolutePath };
}

async function saveChatAttachment(req, file) {
  return saveFile({ req, file, folder: 'chat' });
}

async function saveProfileImage(req, file) {
  return saveFile({ req, file, folder: 'profile' });
}

async function saveInternshipAttachment(req, file) {
  return saveFile({ req, file, folder: 'internships' });
}

async function saveExtracurricularAttachment(req, file) {
  return saveFile({ req, file, folder: 'extracurriculars' });
}

async function saveMedicalLeaveAttachment(req, file) {
  return saveFile({ req, file, folder: 'medical-leaves' });
}

async function saveAlumniJoinRequestAttachment(req, file) {
  return saveFile({ req, file, folder: 'alumni-join-requests' });
}

module.exports = {
  saveChatAttachment,
  saveProfileImage,
  saveInternshipAttachment,
  saveExtracurricularAttachment,
  saveMedicalLeaveAttachment,
  saveAlumniJoinRequestAttachment,
  getUploadsRoot,
  buildPublicUrl,
  getLocalFileInfo,
  findExistingLocalFile,
  ensureUploadDirectories,
};
