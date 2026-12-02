/*
 * 7-day weather + farm advisories.
 * Standard OpenWeather endpoints use the configured key. Open-Meteo fills in the seven-day forecast
 * and serves as a fallback. One Call 3.0 is available for accounts with its separate subscription.
 */
const axios = require('axios');
const config = require('../config');
const { HttpError } = require('../utils/http');

const CACHE_MS = 15 * 60_000;
const REQUEST_TIMEOUT = 6_000;
const cache = new Map();

// WMO weather codes (Open-Meteo) grouped into the conditions we show.
const CONDITIONS = {
  clear: { en: 'Clear', ur: 'صاف', icon: 'sunny' },
  cloudy: { en: 'Cloudy', ur: 'ابر آلود', icon: 'cloudy' },
  fog: { en: 'Fog', ur: 'دھند', icon: 'cloudy' },
  drizzle: { en: 'Drizzle', ur: 'ہلکی بارش', icon: 'rainy' },
  rain: { en: 'Rain', ur: 'بارش', icon: 'rainy' },
  snow: { en: 'Snow', ur: 'برف باری', icon: 'snow' },
  storm: { en: 'Thunderstorm', ur: 'آندھی اور طوفان', icon: 'thunderstorm' },
};

function wmoToCondition(code) {
  if (code === 0 || code === 1) return 'clear';
  if (code === 2 || code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'drizzle';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'cloudy';
}

function owmToCondition(main = '') {
  const m = main.toLowerCase();
  if (m === 'clear') return 'clear';
  if (m === 'drizzle') return 'drizzle';
  if (m === 'rain') return 'rain';
  if (m === 'snow') return 'snow';
  if (m === 'thunderstorm') return 'storm';
  if (['mist', 'fog', 'haze', 'smoke', 'dust'].includes(m)) return 'fog';
  return 'cloudy';
}

const HOURLY_FIELDS = {
  temp: 'temperature_2m',
  humidity: 'relative_humidity_2m',
  windKmh: 'wind_speed_10m',
  windFrom: 'wind_direction_10m',
  daylight: 'is_day',
  code: 'weather_code',
};
const INTERVAL_FIELDS = {
  gustKmh: 'wind_gusts_10m',
  rainMm: 'precipitation',
  rainChance: 'precipitation_probability',
};

function hourlyForecast(data) {
  const hours = data.hourly;
  if (!Array.isArray(hours?.time) || hours.time.length < 2) return null;
  const read = (field, index) => Number.isFinite(hours[field]?.[index]) ? hours[field][index] : null;
  // Five local days cover 72 hours of eligible starts plus a 24-hour rainfast check.
  const slots = hours.time.slice(0, 120).map((start, i) => {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:00$/.test(start)) return null;
    const time = Date.parse(`${start}+05:00`);
    if (!Number.isFinite(time)) return null;
    const contiguous = Date.parse(`${hours.time[i + 1]}+05:00`) - time === 3_600_000;
    return {
      time,
      ...Object.fromEntries(Object.entries(HOURLY_FIELDS).map(([key, field]) => [key, read(field, i)])),
      // Open-Meteo sums rain and reports max gust for the hour ending at its timestamp.
      ...Object.fromEntries(Object.entries(INTERVAL_FIELDS).map(([key, field]) => [
        key, contiguous ? read(field, i + 1) : null,
      ])),
    };
  }).filter(Boolean);
  return slots.length ? { source: 'open-meteo', timezone: 'Asia/Karachi', slots } : null;
}

async function fromOpenMeteo(lat, lng, includeHourly) {
  const { data } = await axios.get('https://api.open-meteo.com/v1/forecast', {
    timeout: REQUEST_TIMEOUT,
    params: {
      latitude: lat,
      longitude: lng,
      current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
      daily:
        'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,relative_humidity_2m_mean',
      timezone: 'Asia/Karachi',
      forecast_days: 7,
      ...(includeHourly ? { hourly: [...Object.values(HOURLY_FIELDS), ...Object.values(INTERVAL_FIELDS)].join(',') } : {}),
    },
  });
  const d = data.daily;
  return {
    source: 'open-meteo',
    ...(includeHourly ? { hourly: hourlyForecast(data) } : {}),
    current: {
      temp: data.current.temperature_2m,
      humidity: data.current.relative_humidity_2m,
      windKmh: data.current.wind_speed_10m,
      condition: wmoToCondition(data.current.weather_code),
    },
    daily: d.time.map((date, i) => ({
      date,
      min: d.temperature_2m_min[i],
      max: d.temperature_2m_max[i],
      rainMm: d.precipitation_sum[i] ?? 0,
      rainChance: d.precipitation_probability_max[i] ?? 0,
      windKmh: d.wind_speed_10m_max[i],
      humidity: d.relative_humidity_2m_mean?.[i] ?? null,
      condition: wmoToCondition(d.weather_code[i]),
    })),
  };
}

async function openWeather(path, lat, lng, options = {}) {
  const { data } = await axios.get(`https://api.openweathermap.org/data/${path}`, {
    timeout: REQUEST_TIMEOUT,
    params: { lat, lon: lng, units: 'metric', appid: config.weather.openWeatherKey, ...options },
  });
  return data;
}

const toKmh = (ms) => Math.round(ms * 36) / 10;
const localDate = (timestamp, offset = 0) => new Date((timestamp + offset) * 1000).toISOString().slice(0, 10);

async function fromOpenWeatherOneCall(lat, lng) {
  const data = await openWeather('3.0/onecall', lat, lng, { exclude: 'minutely,hourly,alerts' });
  return {
    source: 'openweathermap',
    current: {
      temp: data.current.temp,
      humidity: data.current.humidity,
      windKmh: toKmh(data.current.wind_speed),
      condition: owmToCondition(data.current.weather?.[0]?.main),
    },
    daily: data.daily.slice(0, 7).map((day) => ({
      date: localDate(day.dt, data.timezone_offset),
      min: day.temp.min,
      max: day.temp.max,
      rainMm: day.rain ?? 0,
      rainChance: Math.round((day.pop ?? 0) * 100),
      windKmh: toKmh(day.wind_speed),
      humidity: day.humidity,
      condition: owmToCondition(day.weather?.[0]?.main),
    })),
  };
}

async function fromOpenWeatherStandard(lat, lng) {
  const [current, forecast] = await Promise.all([openWeather('2.5/weather', lat, lng), openWeather('2.5/forecast', lat, lng)]);
  const byDate = new Map();
  for (const point of forecast.list) {
    const date = localDate(point.dt, forecast.city.timezone);
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date).push(point);
  }
  const daily = [...byDate].map(([date, points]) => {
    // Use the strongest precipitation condition or the middle forecast slot.
    const midday = points[Math.floor(points.length / 2)];
    const conditions = points.map((point) => owmToCondition(point.weather?.[0]?.main));
    const condition = ['storm', 'snow', 'rain', 'drizzle'].find((name) => conditions.includes(name));
    return {
      date,
      min: Math.min(...points.map((point) => point.main.temp_min)),
      max: Math.max(...points.map((point) => point.main.temp_max)),
      rainMm: points.reduce((sum, point) => sum + (point.rain?.['3h'] ?? 0), 0),
      rainChance: Math.round(Math.max(...points.map((point) => point.pop ?? 0)) * 100),
      windKmh: toKmh(Math.max(...points.map((point) => point.wind.speed))),
      humidity: Math.round(points.reduce((sum, point) => sum + point.main.humidity, 0) / points.length),
      condition: condition || owmToCondition(midday.weather?.[0]?.main),
      complete: points.length === 8,
    };
  });
  if (!daily.length) throw new Error('OpenWeather returned no forecast');
  return {
    source: 'openweathermap',
    current: {
      temp: current.main.temp,
      humidity: current.main.humidity,
      windKmh: toKmh(current.wind.speed),
      condition: owmToCondition(current.weather?.[0]?.main),
    },
    daily,
  };
}

async function fetchForecast(lat, lng, includeHourly) {
  const openMeteo = () => fromOpenMeteo(lat, lng, includeHourly).catch(() => fromOpenMeteo(lat, lng));
  if (!config.weather.openWeatherKey) return openMeteo();
  if (config.weather.openWeatherOneCall) {
    try {
      if (!includeHourly) return await fromOpenWeatherOneCall(lat, lng);
      const [oneCall, meteo] = await Promise.all([
        fromOpenWeatherOneCall(lat, lng), openMeteo().catch(() => null),
      ]);
      return { ...oneCall, hourly: meteo?.hourly ?? null };
    } catch (err) {
      console.warn('[weather] OpenWeather One Call unavailable:', err.response?.status || 'request failed');
    }
  }
  const [openWeatherResult, meteoResult] = await Promise.allSettled([fromOpenWeatherStandard(lat, lng), openMeteo()]);
  if (openWeatherResult.status === 'rejected') {
    console.warn('[weather] OpenWeather standard unavailable:', openWeatherResult.reason.response?.status || 'request failed');
    if (meteoResult.status === 'fulfilled') return meteoResult.value;
    throw meteoResult.reason;
  }
  const standard = openWeatherResult.value;
  if (meteoResult.status === 'rejected') return standard;
  const completeDays = new Map(standard.daily.filter((day) => day.complete).map((day) => [day.date, day]));
  const daily = meteoResult.value.daily.map((day) => completeDays.get(day.date) || day);
  const usesOpenWeatherDays = daily.some((day) => day.complete);
  return {
    ...standard, daily, forecastSource: usesOpenWeatherDays ? 'mixed' : 'open-meteo',
    ...(includeHourly ? { hourly: meteoResult.value.hourly ?? null } : {}),
  };
}

const isWet = (day) => day.rainChance >= 60 || day.rainMm >= 5;

/** Turn the raw forecast into farming advice (bilingual). Pure function — unit tested. */
function buildAdvisories(forecast) {
  const [today, tomorrow] = forecast.daily;
  const next2 = forecast.daily.slice(0, 2);
  const week = forecast.daily;
  const out = [];
  const add = (id, level, en, ur) => out.push({ id, level, en, ur });

  if (next2.some(isWet)) {
    add('delay_spray', 'warning',
      'Rain expected in the next 2 days. Delay pesticide and fertilizer spraying, and skip irrigation.',
      'اگلے دو دن میں بارش متوقع ہے۔ دوا اور کھاد کا اسپرے مؤخر کریں اور آبپاشی نہ کریں۔');
  }
  const heavy = week.find((d) => d.rainMm >= 25);
  if (heavy) {
    add('heavy_rain', 'danger',
      `Heavy rain (${Math.round(heavy.rainMm)} mm) expected on ${heavy.date}. Clear field drains and harvest mature crops early.`,
      `${heavy.date} کو تیز بارش (${Math.round(heavy.rainMm)} ملی میٹر) متوقع ہے۔ کھیت سے پانی کی نکاسی کا انتظام کریں اور پکی فصل جلد کاٹ لیں۔`);
  }
  const frost = week.find((d) => d.min <= 2);
  if (frost) {
    add('frost', 'danger',
      `Frost risk on ${frost.date} (${Math.round(frost.min)}°C). Cover seedlings and give a light irrigation in the evening.`,
      `${frost.date} کو کورا پڑنے کا خطرہ ہے (${Math.round(frost.min)} ڈگری)۔ چھوٹے پودوں کو ڈھانپیں اور شام کو ہلکا پانی لگائیں۔`);
  }
  const heat = week.find((d) => d.max >= 40);
  if (heat) {
    add('heat', 'warning',
      `Extreme heat on ${heat.date} (${Math.round(heat.max)}°C). Irrigate early morning or evening and avoid midday spraying.`,
      `${heat.date} کو شدید گرمی (${Math.round(heat.max)} ڈگری) ہوگی۔ صبح سویرے یا شام کو پانی لگائیں اور دوپہر میں اسپرے نہ کریں۔`);
  }
  if (today && today.windKmh >= 25) {
    add('wind', 'warning',
      `Strong wind today (${Math.round(today.windKmh)} km/h). Do not spray — the chemical will drift.`,
      `آج تیز ہوا (${Math.round(today.windKmh)} کلومیٹر فی گھنٹہ) ہے۔ اسپرے نہ کریں، دوا اُڑ جائے گی۔`);
  }
  const humid = next2.find((d) => (d.humidity ?? forecast.current.humidity) >= 80 && d.max <= 28 && d.min >= 10);
  if (humid) {
    add('fungal', 'info',
      'Cool and humid weather favours rust and blight. Check leaves for spots over the next few days.',
      'ٹھنڈا اور نم موسم کنگی اور جھلساؤ کی بیماری کے لیے سازگار ہے۔ اگلے چند دن پتوں پر دھبے چیک کریں۔');
  }
  if (week.length >= 7 && week.every((d) => d.complete !== false && d.rainMm < 1) && week.some((d) => d.max >= 35)) {
    add('dry_spell', 'info',
      'No rain expected this week with hot days. Plan irrigation for your crops.',
      'اس ہفتے بارش کا امکان نہیں اور دن گرم ہیں۔ فصل کو پانی دینے کی منصوبہ بندی کریں۔');
  }
  if (today && tomorrow && today.complete !== false && tomorrow.complete !== false && !isWet(today) && !isWet(tomorrow) && today.windKmh < 15 && today.max < 35) {
    add('spray_window', 'good',
      'Good conditions for spraying today: no rain, low wind. Spray in the morning or late afternoon.',
      'آج اسپرے کے لیے موسم موزوں ہے: بارش نہیں اور ہوا کم ہے۔ صبح یا شام کے وقت اسپرے کریں۔');
  }
  return out;
}

async function getWeather(lat, lng, { includeHourly = false } = {}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new HttpError(400, 'lat and lng are required');
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new HttpError(400, 'lat/lng out of range');
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}${includeHourly ? ':hourly' : ''}`;
  const hit = cache.get(key);
  const ttl = includeHourly && !hit?.value.hourly ? 60_000 : CACHE_MS;
  if (hit && Date.now() - hit.at < ttl) return hit.value;

  let forecast;
  try {
    forecast = await fetchForecast(lat, lng, includeHourly);
  } catch {
    if (hit) return includeHourly ? { ...hit.value, hourly: null, stale: true } : hit.value;
    throw new HttpError(503, 'Weather service temporarily unavailable');
  }
  const decorate = (x) => ({ ...x, conditionText: CONDITIONS[x.condition] });
  const value = {
    ...forecast,
    current: decorate(forecast.current),
    daily: forecast.daily.map(decorate),
    advisories: buildAdvisories(forecast),
    ...(includeHourly ? { hourly: forecast.hourly ?? null, fetchedAt: new Date().toISOString() } : {}),
  };
  if (cache.size >= 500) cache.delete(cache.keys().next().value); // bounded: drop the oldest entry
  cache.set(key, { at: Date.now(), value });
  return value;
}

module.exports = { getWeather, buildAdvisories, wmoToCondition };
