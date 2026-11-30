require('./setup');
const { describe, test, before, after } = require('node:test');
const { expect } = require('expect');
const { buildAdvisories } = require('../src/services/weather');
const { classify } = require('../src/services/voice/nlu');
const { normalizePhone, normalizeCnic } = require('../src/utils/http');
const { TREATMENTS } = require('../src/data/treatments');
const labels = require('../../ml-service/labels.json');

const day = (o) => ({ date: '2026-01-01', min: 15, max: 28, rainMm: 0, rainChance: 0, windKmh: 8, humidity: 50, ...o });
const forecast = (days, current = { humidity: 50 }) => ({ current, daily: days });

describe('weather advisories', () => {
  const ids = (f) => buildAdvisories(f).map((a) => a.id);

  test('rain in the next two days delays spraying and blocks the spray window', () => {
    const f = forecast([day({}), day({ rainChance: 80, rainMm: 12 }), ...Array(5).fill(day({}))]);
    expect(ids(f)).toContain('delay_spray');
    expect(ids(f)).not.toContain('spray_window');
  });
  test('frost, heat, heavy rain and wind', () => {
    expect(ids(forecast([day({}), day({}), day({ min: 1 })]))).toContain('frost');
    expect(ids(forecast([day({ max: 43 })]))).toContain('heat');
    expect(ids(forecast([day({}), day({}), day({ rainMm: 40 })]))).toContain('heavy_rain');
    expect(ids(forecast([day({ windKmh: 30 })]))).toContain('wind');
  });
  test('calm dry day is a good spray window', () => {
    expect(ids(forecast(Array(7).fill(day({}))))).toContain('spray_window');
  });
  test('every advisory is bilingual', () => {
    const all = buildAdvisories(forecast([day({ windKmh: 30, max: 41, min: 1, rainMm: 30, rainChance: 90 }), day({ humidity: 90, max: 20 })]));
    for (const a of all) {
      expect(a.en).toBeTruthy();
      expect(a.ur).toBeTruthy();
    }
  });
});

describe('KisaanAwaaz intent classifier', () => {
  const cases = [
    ['گندم کی قیمت کیا ہے', 'price_check', 'wheat'],
    ['آج کپاس کا ریٹ بتاؤ', 'price_check', 'cotton'],
    ['gandum ka rate kya hai', 'price_check', 'wheat'],
    ['میری فصل کے پتوں پر دھبے ہیں', 'disease_detect', null],
    ['کل بارش ہوگی؟', 'weather', null],
    ['aaj mausam kaisa hai', 'weather', null],
    ['مجھے پچاس من چاول بیچنے ہیں', 'create_listing', 'rice_basmati'],
    ['میری بولیاں دکھاؤ', 'my_orders', null],
    ['قریب کی فصلیں نقشے پر دکھاؤ', 'map', null],
    ['گندم کو کتنی کھاد ڈالیں', 'farming_question', 'wheat'],
    ['السلام علیکم', 'greeting', null],
    ['آلو', 'price_check', 'potato'],
  ];
  for (const [text, intent, crop] of cases) {
    test(`${text} -> ${intent}`, () => {
      const r = classify(text);
      expect(r.intent).toBe(intent);
      if (crop) expect(r.params.crop).toBe(crop);
    });
  }

  test('extracts quantity and district', () => {
    const r = classify('ملتان میں 50 من کپاس بیچنی ہے');
    expect(r.params).toMatchObject({ crop: 'cotton', district: 'multan', quantity: 50 });
    expect(classify('پچاس من گندم بیچنی ہے').params.quantity).toBe(50);
  });

  test('short crop names do not match inside other words', () => {
    expect(classify('میری آمدنی کم ہے').params.crop).toBeNull();
  });
});

describe('validation helpers', () => {
  test('phone numbers', () => {
    expect(normalizePhone('+92 300 1234567')).toBe('03001234567');
    expect(normalizePhone('3001234567')).toBe('03001234567');
    expect(normalizePhone('0421234567')).toBeNull();
  });
  test('CNIC', () => {
    expect(normalizeCnic('37101-1234567-1')).toBe('3710112345671');
    expect(normalizeCnic('12345')).toBeNull();
    expect(normalizeCnic('9710112345671')).toBeNull();
  });
});

test('every disease class the model can output has a treatment entry', () => {
  const all = Object.entries(labels).filter(([k]) => !k.startsWith('_')).flatMap(([, v]) => v);
  for (const label of all) expect(TREATMENTS[label]).toBeDefined();
  expect(Object.keys(TREATMENTS).sort()).toEqual([...all].sort());
});
