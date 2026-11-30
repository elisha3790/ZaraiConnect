const multer = require('multer');
const mongoose = require('mongoose');
const { HttpError } = require('../utils/http');

function notFound(req, _res, next) {
  next(new HttpError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  let status = err.status || 500;
  let message = err.message || 'Something went wrong';

  if (err instanceof multer.MulterError) status = 400;
  if (err instanceof mongoose.Error.CastError) {
    status = 400;
    message = `Invalid ${err.path}`;
  }
  if (err.code === 11000) {
    status = 409;
    message = `${Object.keys(err.keyPattern || {}).join(', ') || 'Value'} is already registered`;
  }
  if (status >= 500) console.error(err);

  res.status(status).json({ error: status >= 500 && !(err instanceof HttpError) ? 'Internal server error' : message, details: err.details });
}

module.exports = { notFound, errorHandler };
