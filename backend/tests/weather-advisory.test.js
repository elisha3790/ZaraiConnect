require('./setup');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const { getWeather } = require('../src/services/weather');

const hour = 3_600_000;
const midnight = Date.parse('2026-12-02T00:00:00+05:00');
const now = midnight + 8 * hour;
const slots = (overrides = () => ({})) => Array.from({ length: 96 }, (_, i) => ({
  time: midnight + i * hour,
  temp: 22, humidity: 67, windKmh: 8, gustKmh: 10, windFrom: 315,
  rainMm: 0, rainChance: 5, code: 0, daylight: Number(i % 24 >= 7 && i % 24 < 17),
  ...overrides(i),
}));
const data = (forecast, daily = [], extra = {}) => ({
  hourly: forecast ? { slots: forecast } : null, daily, ...extra,
});
const task = (plan, id) => plan.tasks.find((value) => value.id === id);

test('Open-Meteo hourly opt-in preserves daily callers and aligns precipitation to the interval it describes', async (t) => {
  const get = t.mock.method(axios, 'get', async (_url, { params }) => ({
    data: {
      current: { temperature_2m: 18, relative_humidity_2m: 50, wind_speed_10m: 10, weather_code: 0 },
      daily: {
        time: ['2026-12-02'], weather_code: [0], temperature_2m_min: [10], temperature_2m_max: [25],
        precipitation_sum: [2], precipitation_probability_max: [65], wind_speed_10m_max: [14],
      },
      ...(params.hourly ? {
        hourly: {
          time: ['2026-12-02T08:00', '2026-12-02T09:00', '2026-12-02T11:00'],
          temperature_2m: [21, 22, 23], relative_humidity_2m: [55, 61, 70],
          wind_speed_10m: [8, 9, 7], wind_direction_10m: [315, 270, 90], is_day: [1, 1, 1],
          wind_gusts_10m: [9, 13, 18], weather_code: [0, 1, 3], precipitation: [0, 2, 3],
          precipitation_probability: [5, 60, 80],
        },
      } : {}),
    },
  }));
  const basic = await getWeather(30.58, 72.29);
  const detailed = await getWeather(30.58, 72.29, { includeHourly: true });
  assert.equal(get.mock.calls[0].arguments[1].params.hourly, undefined);
  assert.match(get.mock.calls[1].arguments[1].params.hourly, /precipitation_probability/);
  assert.equal(basic.hourly, undefined);
  assert.deepEqual(detailed.daily, basic.daily);
  assert.deepEqual(detailed.current, basic.current);
  assert.deepEqual(detailed.hourly.slots[0], {
    time: now, temp: 21, humidity: 55, windKmh: 8, windFrom: 315, daylight: 1, code: 0,
    gustKmh: 13, rainMm: 2, rainChance: 60,
  });
  assert.equal(detailed.hourly.slots[1].rainMm, null);
});

test('field windows respect crop stage, daylight and eligible start times', async () => {
  const { buildWeatherPlan } = await import('../../mobile/src/data/weatherAdvisory.js');
  const forecast = data(slots());
  const planted = buildWeatherPlan(forecast, 'wheat', 'planting', 4, now);
  assert.equal(planted.sowing.status, 'check');
  assert.equal(planted.disease.reason, 'noCanopy');
  assert.equal(task(planted, 'harvest').reason, 'harvestStage');
  assert.equal(task(planted, 'irrigation').reason, 'checkSoil');
  assert.equal(task(planted, 'fertilizer').windows[0].start, now);
  assert.equal(task(planted, 'spray').windows[0].end, midnight + 17 * hour);
  const ready = buildWeatherPlan(forecast, 'wheat', 'harvest', 4, now + 20 * 60_000);
  assert.equal(task(ready, 'harvest').windows[0].start, now + hour);
  assert.equal(task(ready, 'fertilizer').reason, 'lateFeeding');
  assert.equal(task(ready, 'irrigation').reason, 'harvestIrrigation');
});

test('spraying reacts to rainfast requirements, wind drift, evaporation and missing data', async () => {
  const { buildWeatherPlan, directionIndex } = await import('../../mobile/src/data/weatherAdvisory.js');
  const forecast = data(slots((i) => i === 11 ? { rainMm: 4, rainChance: 70 } : {}));
  const short = task(buildWeatherPlan(forecast, 'cotton', 'growing', 2, now), 'spray');
  assert.equal(short.windows[0].start, now + 4 * hour);
  assert.ok(short.windows.some((window) => window.start === now));
  const long = task(buildWeatherPlan(forecast, 'cotton', 'growing', 4, now), 'spray');
  assert.ok(!long.windows.some((window) => window.start === now));
  assert.equal(directionIndex(long.windows[0].windFrom), 7);
  for (const [override, reason] of [
    [{ windKmh: 2 }, 'calm'], [{ gustKmh: 25 }, 'drift'], [{ humidity: 30 }, 'evaporation'],
    [{ rainChance: 35 }, 'rainfast'], [{ windFrom: null }, 'insufficient'],
  ]) {
    const plan = buildWeatherPlan(data(slots(() => override)), 'wheat', 'growing', 4, now);
    assert.equal(task(plan, 'spray').reason, reason);
    assert.equal(task(plan, 'spray').windows.length, 0);
  }
});

test('humidity, temperature and rain produce crop-dependent disease screens', async () => {
  const { buildWeatherPlan } = await import('../../mobile/src/data/weatherAdvisory.js');
  const coolWet = data(slots((i) => ({ temp: 14, humidity: 96, rainMm: i === 10 ? 2 : 0 })));
  const risk = (crop, weather = coolWet) => buildWeatherPlan(weather, crop, 'growing', 4, now).disease;
  assert.equal(risk('wheat').level, 'high');
  assert.equal(risk('potato').level, 'high');
  assert.equal(risk('onion').level, 'high');
  assert.equal(risk('rice_irri').level, 'low');
  assert.equal(risk('banana').reason, 'noDiseaseRule');
  const hotWet = data(slots((i) => ({ temp: 26, humidity: 93, rainMm: i === 10 ? 2 : 0 })));
  assert.equal(risk('rice_basmati', hotWet).level, 'high');
  assert.equal(risk('cotton', hotWet).level, 'high');
  assert.equal(risk('maize', hotWet).level, 'high');
  const brief = data(slots((i) => ({ temp: 16, humidity: i >= 8 && i < 14 ? 92 : 60 })));
  assert.equal(risk('potato', brief).level, 'moderate');
  assert.equal(risk('wheat', data(slots(() => ({ humidity: null })))).level, 'unavailable');
});

test('extreme weather triggers precautions and stale data suppresses timed advice', async () => {
  const { buildWeatherPlan } = await import('../../mobile/src/data/weatherAdvisory.js');
  const forecast = data(slots((i) => i === 10 ? { rainMm: 15, rainChance: 90, gustKmh: 45, code: 95 }
    : i === 13 ? { temp: -3 } : {}), [
    { date: '2026-12-02', max: 42 }, { date: '2026-12-03', max: 43 }, { date: '2026-12-04', max: 42 },
  ]);
  const plan = buildWeatherPlan(forecast, 'potato', 'growing', 4, now);
  assert.deepEqual(new Set(plan.alerts.map((alert) => alert.id)),
    new Set(['heavyRain', 'strongWind', 'frost', 'extremeCold', 'extremeHeat', 'heatwave', 'thunder']));
  assert.ok(plan.tasks.every((item) => item.windows.every((window) => window.start !== midnight + 10 * hour)));
  const stale = buildWeatherPlan({ ...forecast, fetchedAt: new Date(now - 2 * hour).toISOString() }, 'potato', 'growing', 4, now);
  assert.equal(stale.hasHourly, false);
  assert.equal(stale.alerts.length, 0);
  assert.ok(stale.tasks.every((item) => item.windows.length === 0));
  const missing = buildWeatherPlan(data(null), 'potato', 'growing', 4, now);
  assert.equal(missing.disease.reason, 'insufficient');
  assert.equal(task(missing, 'spray').status, 'unavailable');
});
