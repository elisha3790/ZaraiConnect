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

/**
 * CNIC format check (XXXXX-XXXXXXX-X). Real identity verification needs NADRA's paid
 * Verisys service, which is outside the scope of this project, so we validate format and uniqueness.
 */
function normalizeCnic(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length !== 13) return null;
  if (!/^[1-7]/.test(digits)) return null; // first digit encodes the province (1-7)
  return digits;
}

module.exports = { HttpError, validate, normalizePhone, normalizeCnic };
