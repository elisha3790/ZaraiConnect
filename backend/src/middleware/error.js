const fs = require('fs');
const multer = require('multer');
const mongoose = require('mongoose');
const { HttpError } = require('../utils/http');

/** Remove photos saved for a request that then failed (disk copy and database backup). */
function discardUploads(req) {
  const files = req.file ? [req.file] : Array.isArray(req.files) ? req.files : [];
  for (const file of files) {
    fs.unlink(file.path, () => {});
    if (mongoose.connection.readyState === 1) {
      const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'uploads' });
      bucket.find({ filename: file.filename }).toArray()
        .then((found) => Promise.all(found.map((f) => bucket.delete(f._id))))
        .catch(() => {});
    }
  }
}

function notFound(req, _res, next) {
  next(new HttpError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let status = err.status || 500;
  let message = err.message || 'Something went wrong';

  if (err instanceof multer.MulterError) status = 400;
  if (err instanceof mongoose.Error.ValidationError) {
    status = 400;
    message = Object.values(err.errors).map((e) => e.message).join(', ') || 'Invalid data';
  }
  if (err instanceof mongoose.Error.CastError) {
    status = 400;
    message = `Invalid ${err.path}`;
  }
  if (err.code === 11000) {
    status = 409;
    message = `${Object.keys(err.keyPattern || {}).join(', ') || 'Value'} is already registered`;
  }
  if (status >= 500) console.error(err);
  discardUploads(req);

  res.status(status).json({ error: status >= 500 && !(err instanceof HttpError) ? 'Internal server error' : message, details: err.details });
}

module.exports = { notFound, errorHandler };
