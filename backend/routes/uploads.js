const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream');
const { authenticateToken } = require('../middleware/auth');
const {
  saveChatAttachment,
  saveProfileImage,
  buildPublicUrl,
  findExistingLocalFile,
} = require('../services/localUploads');
const {
  getPublicViewUrl,
  getPublicDownloadUrl,
  downloadProfileImage,
} = require('../services/googleDrive');

const router = express.Router();

const allowedTypes = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];

const tmpDir = path.join(__dirname, '..', 'tmp-uploads');
fs.mkdirSync(tmpDir, { recursive: true });

const diskStorage = multer.diskStorage({
  destination: tmpDir,
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
});

const chatUpload = multer({
  storage: diskStorage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (allowedTypes.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Invalid file type'));
  },
});

const profileUpload = multer({
  storage: diskStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Invalid file type'));
  },
});

function decodeKey(param) {
  if (!param) return '';
  try {
    return decodeURIComponent(param);
  } catch (error) {
    return param;
  }
}

async function resolveLocalProfile(req, key) {
  const localFile = await findExistingLocalFile(key);
  if (!localFile) {
    return null;
  }

  const url = buildPublicUrl(req, localFile.key);
  return { ...localFile, url };
}

router.post('/chat', authenticateToken, (req, res, next) => {
  chatUpload.single('file')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: 'File too large. Maximum size is 20MB.' });
      }
      if (err.message === 'Invalid file type') {
        return res.status(400).json({ error: 'Invalid file type. Allowed: PNG, JPEG, WebP, PDF, DOCX, XLSX.' });
      }
      return next(err);
    }
    next();
  });
}, async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    const type = req.file.mimetype.startsWith('image/') ? 'image' : 'file';
    const saved = await saveChatAttachment(req, req.file);

    res.json({
      id: saved.key,
      url: saved.url,
      downloadUrl: saved.url,
      type,
      name: req.file.originalname,
    });
  } catch (error) {
    next(error);
  }
});

router.post('/profile', authenticateToken, profileUpload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    const saved = await saveProfileImage(req, req.file);

    res.json({
      key: saved.key,
      url: saved.url,
    });
  } catch (error) {
    next(error);
  }
});

router.get('/profile/:key', authenticateToken, async (req, res, next) => {
  try {
    const rawKey = req.params.key;
    if (!rawKey) {
      return res.status(400).json({ message: 'Profile key is required' });
    }

    const key = decodeKey(rawKey);
    const localFile = await resolveLocalProfile(req, key);
    if (localFile) {
      return res.json({ url: localFile.url, downloadUrl: localFile.url });
    }

    const url = getPublicViewUrl(key);
    const downloadUrl = getPublicDownloadUrl(key);
    res.json({ url, downloadUrl });
  } catch (error) {
    next(error);
  }
});

router.get('/profile/:key/cache', authenticateToken, async (req, res, next) => {
  try {
    const rawKey = req.params.key;
    if (!rawKey) {
      return res.status(400).json({ message: 'Profile key is required' });
    }

    const key = decodeKey(rawKey);
    const localFile = await resolveLocalProfile(req, key);

    res.set('Access-Control-Allow-Origin', req.get('origin') || '*');
    res.set('Cache-Control', 'no-store');

    if (localFile) {
      const extension = path.extname(localFile.key);
      if (extension) {
        res.type(extension);
      }

      const readStream = fs.createReadStream(localFile.absolutePath);
      return pipeline(readStream, res, err => {
        if (err) {
          next(err);
        }
      });
    }

    const { data, contentType } = await downloadProfileImage(key);

    if (contentType) {
      res.type(contentType);
    }

    if (data && typeof data.pipe === 'function') {
      return pipeline(data, res, err => {
        if (err) {
          next(err);
        }
      });
    }

    return res.send(data);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
