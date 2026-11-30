/* HTTP client for the Python ML service (disease CNN + price regression). */
const fs = require('fs');
const axios = require('axios');
const FormData = require('form-data');
const config = require('../config');
const { HttpError } = require('../utils/http');

const client = axios.create({ baseURL: config.mlServiceUrl, timeout: 30_000 });

function unwrap(err, what) {
  if (err.response) {
    const detail = err.response.data?.detail || err.response.statusText;
    return new HttpError(err.response.status === 503 ? 503 : 502, `${what}: ${detail}`);
  }
  return new HttpError(503, `${what}: ML service is not reachable at ${config.mlServiceUrl}`);
}

async function predictDisease(filePath, crop) {
  const form = new FormData();
  form.append('file', fs.createReadStream(filePath));
  if (crop) form.append('crop', crop);
  try {
    const { data } = await client.post('/predict/disease', form, { headers: form.getHeaders() });
    return data; // { label, confidence, top: [{label, confidence}], model }
  } catch (err) {
    throw unwrap(err, 'Disease detection failed');
  }
}

/** @param {{crop, grade, quantity, district, month}} input */
async function predictPrice(input) {
  try {
    const { data } = await client.post('/predict/price', input);
    return data; // { predicted, low, high, model }
  } catch (err) {
    throw unwrap(err, 'Price prediction failed');
  }
}

/** Same as predictPrice but returns null instead of throwing (used when creating listings). */
async function tryPredictPrice(input) {
  try {
    return await predictPrice(input);
  } catch {
    return null;
  }
}

async function health() {
  try {
    const { data } = await client.get('/health', { timeout: 3000 });
    return data;
  } catch {
    return { status: 'unreachable' };
  }
}

module.exports = { predictDisease, predictPrice, tryPredictPrice, health };
