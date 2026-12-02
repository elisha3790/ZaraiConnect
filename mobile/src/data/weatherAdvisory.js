const HOUR = 3_600_000;
const PKT = 5 * HOUR;
const dayOf = (time) => new Date(time + PKT).toISOString().slice(0, 10);
const between = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const has = (hours, fields) => hours.every((h) => h && fields.every((key) => Number.isFinite(h[key])));
const storm = (h) => h.code >= 95;
const wet = (h) => h.rainMm >= 0.1 || h.rainChance >= 30;
const sumRain = (hours) => hours.reduce((sum, h) => sum + h.rainMm, 0);
const rainFields = ['rainMm', 'rainChance', 'code'];
const workFields = [...rainFields, 'temp', 'gustKmh', 'daylight'];

const cropDisease = {
  wheat: 'stripeRust', rice_basmati: 'riceBlast', rice_irri: 'riceBlast',
  cotton: 'cottonBlight', potato: 'lateBlight', tomato: 'lateBlight',
  maize: 'grayLeaf', onion: 'downyMildew',
};

// Weather screens prioritize scouting. Humidity and precipitation are proxies for leaf wetness.
const diseaseRules = {
  stripeRust: { min: 7, max: 20, humidity: 90, moderate: 3, high: 6, rain: true },
  riceBlast: { min: 17, max: 28, humidity: 90, moderate: 4, high: 8 },
  cottonBlight: { min: 24, max: 35, humidity: 85, moderate: 3, high: 6, rain: true },
  lateBlight: { min: 10, max: 29, humidity: 90, moderate: 6, high: 6 },
  grayLeaf: { min: 24, max: 35, humidity: 90, moderate: 6, high: 12, repeated: true },
  downyMildew: { min: 6, max: 20, humidity: 95, moderate: 2, high: 5 },
};

function diseaseRisk(crop, stage, firstHour, byTime) {
  const id = cropDisease[crop];
  if (!id) return { level: 'unavailable', reason: 'noDiseaseRule' };
  if (stage === 'planting') return { id, level: 'unavailable', reason: 'noCanopy' };
  const sample = Array.from({ length: 48 }, (_, i) => byTime.get(firstHour + i * HOUR));
  if (!has(sample, ['temp', 'humidity', 'rainMm'])) return { id, level: 'unavailable', reason: 'insufficient' };
  const rule = diseaseRules[id];
  const favourable = (h) => between(h.temp, rule.min, rule.max) && h.humidity >= rule.humidity;
  let consecutive = 0;
  let longest = 0;
  for (const h of sample) {
    consecutive = favourable(h) ? consecutive + 1 : 0;
    longest = Math.max(longest, consecutive);
  }
  const rainMm = sumRain(sample);
  let high = longest >= rule.high && (!rule.rain || rainMm >= 1);
  if (rule.repeated) {
    high = [sample.slice(0, 24), sample.slice(24)].every((day) => day.filter(favourable).length >= rule.high);
  }
  if (id === 'lateBlight') {
    // Hutton-style screen uses two complete local calendar days. Shorter wet spells remain moderate.
    const firstDay = Date.parse(dayOf(firstHour) + 'T00:00:00+05:00');
    const days = [firstDay, firstDay + HOUR * 24, firstDay + HOUR * 48];
    const meetsHutton = (start) => {
      const day = Array.from({ length: 24 }, (_, i) => byTime.get(start + i * HOUR));
      return has(day, ['temp', 'humidity']) && day.every((h) => h.temp >= 10)
        && day.filter((h) => h.humidity >= 90).length >= 6;
    };
    high = days.some((day, i) => i > 0 && meetsHutton(days[i - 1]) && meetsHutton(day));
  }
  const level = high ? 'high' : longest >= rule.moderate ? 'moderate' : 'low';
  return { id, level, longest, rainMm, reason: level === 'low' ? 'lowerRisk' : id };
}

function sprayCheck(hours) {
  const [hour] = hours;
  if (!has(hours, rainFields) || !has([hour], [...workFields, 'humidity', 'windKmh', 'windFrom'])) return 'insufficient';
  if (hours.some(storm)) return 'storm';
  if (!hour.daylight) return 'daylight';
  if (hours.some(wet)) return 'rainfast';
  // Conservative drift screen. The product label and readings at the nozzle govern application.
  if (hour.windKmh < 5) return 'calm';
  if (hour.windKmh > 13 || hour.gustKmh >= 16) return 'drift';
  if (hour.temp >= 30 || hour.humidity < 45) return 'evaporation';
  if (hour.temp < 10) return 'coldSpray';
  return 'suitable';
}

function fieldCheck(id, hour, around) {
  if (!has([hour], workFields) || !has(around, rainFields)) return 'insufficient';
  if (around.some(storm)) return 'storm';
  if (!hour.daylight) return 'daylight';
  if (hour.temp <= 2) return 'frost';
  if (hour.temp >= (id === 'irrigation' ? 30 : 35)) return 'heat';
  if (hour.gustKmh >= (id === 'fertilizer' ? 25 : 40)) return 'drift';
  if (id === 'harvest') {
    if (!has([hour], ['humidity'])) return 'insufficient';
    return around.some(wet) || hour.humidity >= 85 ? 'wetHarvest' : 'suitable';
  }
  if (wet(hour) || around.some((h) => h.rainMm >= 4 || h.rainChance >= 60) || sumRain(around) >= 5) return 'fieldRain';
  return 'suitable';
}

function schedule(id, upcoming, byTime, today, stage, dryHours) {
  if (id === 'harvest' && stage !== 'harvest') {
    return { id, status: 'check', reason: 'harvestStage', windows: [] };
  }
  if (id === 'fertilizer' && stage === 'harvest') {
    return { id, status: 'check', reason: 'lateFeeding', windows: [] };
  }
  if (id === 'irrigation' && stage === 'harvest') {
    return { id, status: 'check', reason: 'harvestIrrigation', windows: [] };
  }
  const checks = upcoming.map((hour) => {
    const slots = (before, after) => Array.from({ length: before + after + 1 },
      (_, i) => byTime.get(hour.time + (i - before) * HOUR));
    return { hour, reason: id === 'spray' ? sprayCheck(slots(0, dryHours - 1))
      : fieldCheck(id, hour, id === 'harvest' ? slots(2, 1) : slots(0, 5)) };
  });
  const windows = [];
  const reasons = new Map();
  for (const { hour, reason } of checks) {
    const day = dayOf(hour.time);
    if (reason !== 'suitable') {
      if (day === today && reason !== 'daylight') reasons.set(reason, (reasons.get(reason) || 0) + 1);
      continue;
    }
    const last = windows.at(-1);
    if (last?.end === hour.time && last.day === day) {
      last.end += HOUR;
      last.hours.push(hour);
    } else {
      windows.push({ start: hour.time, end: hour.time + HOUR, day, hours: [hour] });
    }
  }
  const available = windows.filter((window) => id !== 'harvest' || window.hours.length >= 2);
  const todayWindow = available.some((window) => window.day === today);
  // Prefer longer, steady spray windows within each day, then fall back to the earliest.
  const ordered = id === 'spray' ? [...available].sort((a, b) => a.day.localeCompare(b.day)
    || b.hours.length - a.hours.length || a.start - b.start) : available;
  const typical = [...reasons].filter(([reason]) => reason !== 'insufficient').sort((a, b) => b[1] - a[1])[0]?.[0];
  const usableToday = checks.some(({ hour, reason }) => dayOf(hour.time) === today && !['insufficient', 'daylight'].includes(reason));
  return {
    id,
    status: todayWindow ? (['irrigation', 'sowing'].includes(id) ? 'check' : 'suitable')
      : usableToday ? 'delay' : 'unavailable',
    reason: todayWindow ? id === 'irrigation' ? 'checkSoil' : 'todayWindow'
      : usableToday ? typical || 'shortWindow' : reasons.has('insufficient') ? 'insufficient' : 'noDaylight',
    windows: ordered.slice(0, 3).map(({ hours, ...window }) => {
      if (id !== 'spray') return window;
      const dryPeriod = Array.from({ length: dryHours }, (_, i) => byTime.get(window.start + i * HOUR));
      return {
        ...window,
        temp: hours[0].temp, humidity: hours[0].humidity, windKmh: hours[0].windKmh,
        windFrom: hours[0].windFrom, gustKmh: Math.max(...hours.map((h) => h.gustKmh)),
        rainChance: Math.max(...dryPeriod.map((h) => h.rainChance)),
        rainMm: sumRain(dryPeriod),
      };
    }),
  };
}

function weatherAlerts(hours, daily, today) {
  const alerts = [];
  const add = (id, point, value) => {
    if (point) alerts.push({ id, time: point.time, date: point.date, value });
  };
  const days = daily.filter((d) => d.date >= today && d.complete !== false);
  const downpour = hours.find((h) => h.rainMm >= 10);
  const wetDay = days.find((d) => d.rainMm >= 25);
  add('heavyRain', downpour || wetDay, downpour ? downpour.rainMm : wetDay?.rainMm);
  const wind = hours.find((h) => h.gustKmh >= 40 || h.windKmh >= 30);
  const windyDay = days.find((d) => d.windKmh >= 30);
  add('strongWind', wind || windyDay, wind ? Math.max(wind.windKmh ?? 0, wind.gustKmh ?? 0) : windyDay?.windKmh);
  const frost = hours.find((h) => Number.isFinite(h.temp) && h.temp <= 2);
  const coldDay = days.find((d) => Number.isFinite(d.min) && d.min <= 2);
  add('frost', frost || coldDay, frost ? frost.temp : coldDay?.min);
  const freeze = hours.find((h) => Number.isFinite(h.temp) && h.temp <= -2);
  const freezeDay = days.find((d) => Number.isFinite(d.min) && d.min <= -2);
  add('extremeCold', freeze || freezeDay, freeze ? freeze.temp : freezeDay?.min);
  const hot = hours.find((h) => h.temp >= 40);
  const hotDay = days.find((d) => d.max >= 40);
  add('extremeHeat', hot || hotDay, hot ? hot.temp : hotDay?.max);
  const wave = days.find((d, i) => days.slice(i, i + 3).length === 3 && days.slice(i, i + 3)
    .every((day, offset) => day.max >= 42 && Date.parse(day.date) - Date.parse(d.date) === offset * 24 * HOUR));
  add('heatwave', wave, wave?.max);
  const thunder = hours.find(storm);
  add('thunder', thunder, null);
  return alerts;
}

export function buildWeatherPlan(weather, crop, stage, dryHours = 4, now = Date.now()) {
  const firstHour = Math.ceil(now / HOUR) * HOUR;
  const today = dayOf(now);
  // Reject stale responses left open on the screen, even if the payload has future slots.
  const fetched = Date.parse(weather.fetchedAt);
  const stale = weather.stale || (Number.isFinite(fetched) && now - fetched > HOUR);
  const hours = stale ? [] : weather.hourly?.slots || [];
  const byTime = new Map(hours.map((h) => [h.time, h]));
  const upcoming = hours.filter((h) => h.time >= firstHour && h.time < firstHour + 72 * HOUR).sort((a, b) => a.time - b.time);
  return {
    stale,
    hasHourly: upcoming.length > 0,
    partial: !has(Array.from({ length: 72 }, (_, i) => byTime.get(firstHour + i * HOUR)),
      [...workFields, 'humidity', 'windKmh', 'windFrom']),
    tasks: ['spray', 'irrigation', 'fertilizer', 'harvest']
      .map((id) => schedule(id, upcoming, byTime, today, stage, dryHours)),
    sowing: stage === 'planting' ? schedule('sowing', upcoming, byTime, today, stage, dryHours) : null,
    disease: diseaseRisk(crop, stage, firstHour, byTime),
    alerts: stale ? [] : weatherAlerts(upcoming, weather.daily, today),
  };
}

export function directionIndex(degrees) {
  return Math.round(degrees / 45) % 8;
}
