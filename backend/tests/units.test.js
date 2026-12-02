require('./setup');
const { describe, test, before, after } = require('node:test');
const { expect } = require('expect');
const axios = require('axios');
const config = require('../src/config');
const { buildAdvisories, getWeather } = require('../src/services/weather');
const { classify } = require('../src/services/voice/nlu');
const { normalizePhone } = require('../src/utils/http');
const { TREATMENTS } = require('../src/data/treatments');
const { parseReport, selectQuote } = require('../src/services/marketPrices');
const { districtById } = require('../src/data/crops');
const labels = require('../../ml-service/labels.json');

const day = (o) => ({ date: '2026-01-01', min: 15, max: 28, rainMm: 0, rainChance: 0, windKmh: 8, humidity: 50, ...o });
const forecast = (days, current = { humidity: 50 }) => ({ current, daily: days });

function meteoForecast() {
  return {
    current: { temperature_2m: 18, relative_humidity_2m: 40, wind_speed_10m: 10, weather_code: 0 },
    daily: {
      time: Array.from({ length: 7 }, (_, i) => `2026-01-0${i + 1}`),
      weather_code: Array(7).fill(0),
      temperature_2m_min: Array(7).fill(10),
      temperature_2m_max: Array(7).fill(20),
      precipitation_sum: Array(7).fill(0),
      precipitation_probability_max: Array(7).fill(0),
      wind_speed_10m_max: Array(7).fill(12),
    },
  };
}

describe('weather providers', () => {
  test('uses standard OpenWeather and extends the forecast with Open-Meteo', async (t) => {
    config.weather.openWeatherKey = 'weather-test-key';
    t.after(() => { config.weather.openWeatherKey = ''; });
    const midnight = Date.UTC(2025, 11, 31, 21) / 1000;
    const slots = Array.from({ length: 8 }, (_, i) => ({
      dt: midnight + i * 10800,
      main: { temp_min: 12 + i, temp_max: 14 + i, humidity: 55 },
      weather: [{ main: 'Rain' }],
      wind: { speed: 5 },
      rain: { '3h': 1 },
      pop: 0.6,
    }));
    const get = t.mock.method(axios, 'get', async (url, options) => {
      if (url.includes('open-meteo')) return { data: meteoForecast() };
      expect(options.params.appid).toBe('weather-test-key');
      if (url.endsWith('/weather')) {
        return { data: { main: { temp: 26, humidity: 50 }, wind: { speed: 4 }, weather: [{ main: 'Clear' }] } };
      }
      expect(url).toMatch(/\/2\.5\/forecast$/);
      return { data: { city: { timezone: 18000 }, list: slots } };
    });
    const result = await getWeather(33.77, 72.37);
    expect(get.mock.callCount()).toBe(3);
    expect(result).toMatchObject({ source: 'openweathermap', forecastSource: 'mixed', current: { temp: 26, windKmh: 14.4 } });
    expect(result.daily).toHaveLength(7);
    expect(result.daily[0]).toMatchObject({ date: '2026-01-01', min: 12, max: 21, rainMm: 8, rainChance: 60 });
    expect(result.daily[6]).toMatchObject({ date: '2026-01-07', max: 20 });
  });

  test('keeps the seven-day forecast available when OpenWeather rejects the key', async (t) => {
    config.weather.openWeatherKey = 'rejected-key';
    t.after(() => { config.weather.openWeatherKey = ''; });
    t.mock.method(axios, 'get', async (url) => {
      if (url.includes('open-meteo')) return { data: meteoForecast() };
      throw Object.assign(new Error('Unauthorized'), { response: { status: 401 } });
    });
    const result = await getWeather(31.55, 74.34);
    expect(result.source).toBe('open-meteo');
    expect(result.daily).toHaveLength(7);
  });
});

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
});

test('every disease class the model can output has a treatment entry', () => {
  const all = Object.entries(labels).filter(([k]) => !k.startsWith('_')).flatMap(([, v]) => v);
  for (const label of all) {
    const entry = TREATMENTS[label];
    expect(entry).toBeDefined();
    expect(entry.crop).toBe(label.split('__')[0]);
    for (const field of [entry.name, entry.symptoms, entry.treatment.method, entry.treatment.fertilizer, entry.treatment.prevention, entry.treatment.care]) {
      expect(field.en).toBeTruthy();
      expect(field.ur).toBeTruthy();
    }
    expect(entry.sources.length).toBeGreaterThan(0);
    if (entry.treatment.spray || entry.treatment.organic) expect(entry.safety.ur).toBeTruthy();
  }
  expect(Object.keys(TREATMENTS).sort()).toEqual([...all].sort());
});

test('AMIS tables preserve the date, market, variety, reported range and unit', () => {
  const header = ['Dated:01-12-2026', 'Graph', 'Min', 'Max', 'FQP', 'Quantity'];
  const row = (cells) => `<tr>${cells.map((part) => `<td>&nbsp;${part}</td>`).join('')}</tr>`;
  const market = (name) => `<b>1&nbsp;<a href='ViewPrices.aspx'>${name}</a></b>`;
  const chart = (id) => `<a href="/reports/CommodityChart.aspx?cmd=${id}&city=1">Graph</a>`;
  const html = `<span id="ctl00_cphPage_lblMsg">Potato Fresh</span>
    <span id="ctl00_cphPage_lblquintal">All Prices are in Rs/100Kg specified otherwise</span>
    <td id="ctl00_cphPage_Grd"><table>${row(header)}
      ${row([market('Hazro'), chart(21), '5,900', '6,400', '6,150', '-'])}
      ${row([market('Rawalpindi'), chart(21), '5900', '6400', '-', '-'])}
      ${row([market('Lahore'), chart(22), '2000', '3000', '2500', '-'])}
    </table></td>`;
  const quotes = parseReport(html, '2026-12-01', 21);
  expect(quotes).toHaveLength(2);
  expect(selectQuote(quotes, districtById.attock)).toMatchObject({
    date: '2026-12-01', reportedCommodity: 'Potato Fresh', market: { en: 'Hazro' },
    pricePerMaund: 2460, low: 2360, high: 2560,
  });
  expect(selectQuote(quotes, districtById.attock, 'rawalpindi').pricePerMaund).toBeNull();
  expect(selectQuote(quotes, districtById.attock, 'lahore')).toBeNull();
  expect(selectQuote(quotes, districtById.hyderabad)).toBeNull();
  expect(() => parseReport(html, '2026-12-02', 21)).toThrow(/date/);
  expect(() => parseReport(html.replace('100Kg', 'dozen'), '2026-12-01', 21)).toThrow(/unit/);
});
