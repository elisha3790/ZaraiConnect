class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** Parse `data` with a zod schema or throw a 400 listing the invalid fields. */
function validate(schema, data) {
  const result = schema.safeParse(data ?? {}); // Express 5 leaves req.body undefined when there is no body
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    throw new HttpError(400, 'Validation failed', details);
  }
  return result.data;
}

/** Normalise Pakistani mobile numbers (+923001234567, 923001234567, 03001234567) to 03001234567. */
function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  let local = digits;
  if (digits.startsWith('92') && digits.length === 12) local = `0${digits.slice(2)}`;
  else if (digits.startsWith('3') && digits.length === 10) local = `0${digits}`;
  return /^03\d{9}$/.test(local) ? local : null;
}

module.exports = { HttpError, validate, normalizePhone };
