const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const mongoose = require('mongoose');
const { HttpError } = require('../utils/http');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const IMAGE_TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

const rawImages = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${IMAGE_TYPES[file.mimetype] || '.jpg'}`),
  }),
  limits: { fileSize: 8 * 1024 * 1024, files: 6 },
  fileFilter: (_req, file, cb) =>
    IMAGE_TYPES[file.mimetype] ? cb(null, true) : cb(new HttpError(400, 'Only JPEG, PNG or WEBP images are allowed')),
});

// Voice clips are kept in memory: they go straight to speech-to-text and are never stored.
const audio = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
});

/** Public URL path for a stored upload. */
const fileUrl = (file) => `/uploads/${file.filename}`;

/*
 * Free hosts (Render free, Hugging Face, Railway) wipe the container disk on every restart, so a
 * copy of each upload is also kept in MongoDB (GridFS bucket "uploads"). /uploads serves the disk
 * copy when present and falls back to the database copy.
 */
const SAFE_NAME = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;

function bucket() {
  if (mongoose.connection.readyState !== 1) return null;
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'uploads' });
}

async function backupUploads(files) {
  const store = bucket();
  if (!store) return;
  await Promise.all([].concat(files || []).filter(Boolean).map((file) => new Promise((resolve, reject) => {
    fs.createReadStream(file.path)
      .pipe(store.openUploadStream(file.filename, { metadata: { contentType: file.mimetype } }))
      .on('finish', resolve)
      .on('error', reject);
  })));
}

/** Multer middleware that also backs the saved files up to GridFS before the route runs. */
const withBackup = (middleware) => (req, res, next) => middleware(req, res, (err) => {
  if (err) return next(err);
  return backupUploads(req.file ? [req.file] : req.files).then(() => next(), next);
});

const images = {
  single: (field) => withBackup(rawImages.single(field)),
  array: (field, max) => withBackup(rawImages.array(field, max)),
};

async function serveBackup(req, res, next) {
  const name = req.params.name;
  const store = bucket();
  if (!SAFE_NAME.test(name) || !store) return next();
  const [file] = await store.find({ filename: name }).limit(1).toArray();
  if (!file) return next();
  const type = file.metadata?.contentType || { '.png': 'image/png', '.webp': 'image/webp' }[path.extname(name)] || 'image/jpeg';
  res.set({ 'Content-Type': type, 'Cache-Control': 'public, max-age=604800', 'Cross-Origin-Resource-Policy': 'cross-origin' });
  store.openDownloadStream(file._id).on('error', next).pipe(res);
  // Restore the disk copy so later requests are served directly.
  const target = path.join(UPLOAD_DIR, name);
  const temp = `${target}.${process.pid}.part`;
  store.openDownloadStream(file._id).on('error', () => {}).pipe(fs.createWriteStream(temp))
    .on('finish', () => fs.rename(temp, target, () => {}))
    .on('error', () => fs.unlink(temp, () => {}));
}

module.exports = { images, rawImages, audio, fileUrl, backupUploads, serveBackup, UPLOAD_DIR };
