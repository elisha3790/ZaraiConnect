const axios = require('axios');
const { DISTRICTS, districtById } = require('../data/crops');

const SOURCE = 'AMIS Punjab';
const BASE_URL = 'http://www.amis.pk/ViewPrices.aspx';
const MAUND_KG = 40;
const MAX_AGE_DAYS = 3;
const MAX_DISTANCE_KM = 150;
const DAY_MS = 86_400_000;
const field = (id, key, en, ur) => ({ id, key, name: { en, ur } });
const variants = {
  wheat: [field(1, 'wheat', 'Wheat', 'گندم')],
  potato: [
    field(21, 'fresh', 'Fresh potato', 'تازہ آلو'),
    field(22, 'cold_store', 'Cold-store potato', 'کولڈ اسٹور کے آلو'),
    field(134, 'sugar_free', 'Sugar-free potato', 'شوگر فری آلو'),
  ],
  rice_irri: [field(4, 'milled', 'IRRI rice', 'اری چاول'), field(6, 'paddy', 'IRRI paddy', 'اری دھان')],
  rice_basmati: [field(3, 'super_new', 'Super Basmati rice (new)', 'سپر باسمتی چاول (نیا)'), field(5, 'paddy', 'Basmati paddy', 'باسمتی دھان'), field(58, 'basmati_385', 'Basmati 385 rice', 'باسمتی 385 چاول')],
  maize: [field(17, 'maize', 'Maize grain', 'مکئی کے دانے')],
  cotton: [field(49, 'phutti', 'Seed cotton (Phutti)', 'پھٹی')],
  onion: [field(23, 'onion', 'Onion', 'پیاز')],
  tomato: [field(26, 'tomato', 'Tomato', 'ٹماٹر')],
  mango: [
    field(48, 'chaunsa', 'Chaunsa mango', 'چونسہ آم'), field(56, 'sindhri', 'Sindhri mango', 'سندھڑی آم'),
    field(62, 'anwar_ratol', 'Anwar Ratol mango', 'انور رٹول آم'), field(55, 'dasheri', 'Dasheri mango', 'دسہری آم'),
    field(78, 'malda', 'Malda mango', 'مالدہ آم'), field(92, 'desi', 'Desi mango', 'دیسی آم'),
    field(91, 'saharni', 'Saharni mango', 'سہارنی آم'),
  ],
  chickpea: [
    field(9, 'black_fine', 'Black gram (fine)', 'کالا چنا باریک'), field(144, 'black_large', 'Black gram (large)', 'کالا چنا موٹا'),
    field(8, 'white_fine', 'White gram (fine)', 'سفید چنا باریک'),
  ],
  lentil: [field(15, 'whole_local', 'Local whole lentil', 'مقامی ثابت مسور')],
  mung: [field(11, 'whole', 'Whole mung', 'ثابت مونگ')],
};

const normalize = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const districtsByMarket = new Map(DISTRICTS.flatMap((d) =>
  [d.id, d.en, ...(d.aliases || [])].map((name) => [normalize(name), d.id])));
const localMarkets = {
  hazro: ['attock', 'حضرو'],
  fatehjang: ['attock', 'فتح جنگ'],
  pindigheb: ['attock', 'پنڈی گھیب'],
  gujarkhan: ['rawalpindi', 'گوجر خان'],
  taxila: ['rawalpindi', 'ٹیکسلا'],
  chichawatni: ['sahiwal', 'چیچہ وطنی'],
  burewala: ['vehari', 'بورے والا'],
  mailsi: ['vehari', 'میلسی'],
};
const number = (value) => /^\d+(?:\.\d+)?$/.test(value.replace(/,/g, '')) ? Number(value.replace(/,/g, '')) : null;
const positive = (value) => Number.isFinite(value) && value > 0;
const roundMoney = (n) => Math.round(n * 100) / 100;
const dateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' });

function dayOffset(date, days) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function text(html) {
  return html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;?/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
}

function parseReport(html, date, commodityId) {
  const commodity = html.match(/<span\b[^>]*\bid=["']ctl00_cphPage_lblMsg["'][^>]*>(.*?)<\/span>/is)?.[1];
  const quoteUnit = html.match(/<span\b[^>]*\bid=["']ctl00_cphPage_lblquintal["'][^>]*>(.*?)<\/span>/is)?.[1];
  const table = html.match(/id=["']ctl00_cphPage_Grd["'][^>]*>\s*<table\b[^>]*>(.*?)<\/table>/is)?.[1];
  if (!commodity || !quoteUnit || !table
    || !/prices?\s+(?:are\s+)?in\s+(?:quintal|(?:rs\.?\s*\/\s*)?100\s*kg)/i.test(text(quoteUnit))) {
    throw new Error('Unrecognized AMIS wholesale report or weight unit');
  }
  const rows = [...table.matchAll(/<tr\b[^>]*>(.*?)<\/tr>/gis)].map((row) =>
    [...row[1].matchAll(/<t[dh]\b[^>]*>(.*?)<\/t[dh]>/gis)].map((cell) => cell[1]));
  const header = rows.shift()?.map(text);
  const [year, month, day] = date.split('-');
  if (header?.[0] !== `Dated:${day}-${month}-${year}` || header.slice(1, 5).join('|') !== 'Graph|Min|Max|FQP') {
    throw new Error('Unexpected AMIS report date or columns');
  }
  return rows.flatMap((cells) => {
    const market = cells[0]?.match(/<a\b[^>]*>(.*?)<\/a>/is)?.[1];
    const graphId = cells[1]?.match(/[?&]cmd=(\d+)/i)?.[1];
    if (!market || Number(graphId) !== commodityId || cells.length < 5) return [];
    const name = text(market);
    const key = normalize(name);
    const local = localMarkets[key];
    const district = local?.[0] || districtsByMarket.get(key);
    if (!district) return [];
    const [min, max, fqp] = cells.slice(2, 5).map((cell) => number(text(cell)));
    const validRange = positive(min) && positive(max) && min <= max;
    const rate = positive(fqp) && (!positive(min) || fqp >= min) && (!positive(max) || fqp <= max) ? fqp : null;
    if (rate === null && !validRange) return [];
    return [{
      date,
      district,
      market: { en: name, ur: local?.[1] || districtById[district].ur },
      reportedCommodity: text(commodity),
      pricePerMaund: rate === null ? null : roundMoney(rate * MAUND_KG / 100),
      low: validRange ? roundMoney(min * MAUND_KG / 100) : null,
      high: validRange ? roundMoney(max * MAUND_KG / 100) : null,
    }];
  });
}

const client = axios.create({ timeout: 4500, maxContentLength: 2_000_000, maxRedirects: 0 });
const cache = new Map();
const inFlight = new Map();

async function loadReports(commodity, today) {
  const url = `${BASE_URL}?searchType=0&commodityId=${commodity.id}`;
  const { data } = await client.get(url);
  const current = parseReport(data, today, commodity.id);
  // GET defaults to today. Use the same public date form AMIS exposes for earlier reports.
  const fields = new URLSearchParams();
  for (const input of data.matchAll(/<input\b[^>]*>/gi)) {
    const name = input[0].match(/\bname="(__[A-Z]+)"/)?.[1];
    const value = input[0].match(/\bvalue="([^"]*)"/)?.[1];
    if (name && value !== undefined) fields.set(name, value);
  }
  if (!fields.has('__VIEWSTATE')) return { rows: current, url, incomplete: true };
  const prior = await Promise.allSettled(Array.from({ length: MAX_AGE_DAYS }, async (_, i) => {
    const date = dayOffset(today, -i - 1);
    const [year, month, day] = date.split('-');
    const body = new URLSearchParams(fields);
    body.set('ctl00$cphPage$DateTextBox', `${month}/${day}/${year}`);
    body.set('ctl00$cphPage$ReminderButton', 'Show prices');
    const { data: html } = await client.post(url, body.toString(), { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    return parseReport(html, date, commodity.id);
  }));
  return { rows: current.concat(prior.flatMap((outcome) => outcome.status === 'fulfilled' ? outcome.value : [])), url,
    incomplete: prior.some((outcome) => outcome.status === 'rejected') };
}

function reportsFor(commodity, today) {
  const key = commodity.id;
  const hit = cache.get(key);
  if (hit?.date === today && hit.expires > Date.now()) return Promise.resolve(hit.data);
  const runningKey = `${key}:${today}`;
  if (!inFlight.has(runningKey)) {
    inFlight.set(runningKey, loadReports(commodity, today).then((data) => {
      cache.set(key, { date: today, expires: Date.now() + (data.incomplete ? 60_000 : 15 * 60_000), data });
      return data;
    }).catch((error) => {
      // An earlier successful fetch is still eligible within the same published-date limit.
      const rows = hit?.data.rows.filter((row) => row.date >= dayOffset(today, -MAX_AGE_DAYS) && row.date <= today);
      if (rows?.length) return { ...hit.data, rows, incomplete: true };
      throw error;
    }).finally(() => inFlight.delete(runningKey)));
  }
  return inFlight.get(runningKey);
}

function distanceKm(from, to) {
  return 111 * Math.hypot(to.lat - from.lat, (to.lng - from.lng) * Math.cos(from.lat * Math.PI / 180));
}

function selectQuote(rows, district, market) {
  const local = rows.filter((row) => row.district === (market || district.id));
  if (local.length || market) return local[0] || null;
  const province = district.province === 'ICT' ? 'Punjab' : district.province;
  const nearby = rows
    .map((row) => ({ row, km: distanceKm(district, districtById[row.district]) }))
    .filter(({ row, km }) => districtById[row.district].province === province && km <= MAX_DISTANCE_KM)
    .sort((a, b) => b.row.date.localeCompare(a.row.date) || a.km - b.km);
  return nearby[0]?.row || null;
}

const quoteOptions = Object.fromEntries(Object.entries(variants).map(([crop, options]) => [
  crop, options.map(({ key, name }) => ({ key, name })),
]));

async function getMarketQuote({ crop, variant, district, market }, now = new Date()) {
  const options = variants[crop] || [];
  const commodity = variant ? options.find((option) => option.key === variant) : options[0];
  const today = dateFormat.format(now);
  const requested = { source: SOURCE, requestedDate: today, marketRequested: market || null, variant: commodity?.key || null, commodity: commodity?.name || null };
  if (!commodity) return { ...requested, kind: 'unavailable', reason: variant && options.length ? 'unknown_variant' : 'unsupported_crop' };
  try {
    const { rows, url, incomplete } = await reportsFor(commodity, today);
    const quote = selectQuote(rows, districtById[district], market);
    if (!quote) return { ...requested, sourceUrl: url, kind: 'unavailable', reason: incomplete ? 'source_unavailable' : 'no_recent_report' };
    return {
      ...requested, ...quote, sourceUrl: url, kind: quote.pricePerMaund === null ? 'market_range' : 'reported_market',
      market_used: quote.district, nearby: quote.district !== district,
    };
  } catch {
    return { ...requested, kind: 'unavailable', reason: 'source_unavailable' };
  }
}

function quoteTotals(quote, quantity, unit) {
  const quantityMaunds = unit === 'kg' ? quantity / MAUND_KG : quantity;
  const quantityKg = unit === 'kg' ? quantity : quantity * MAUND_KG;
  const total = (price) => positive(price) ? roundMoney(price * quantityMaunds) : null;
  return {
    quantityMaunds, quantityKg,
    pricePerKg: positive(quote.pricePerMaund) ? roundMoney(quote.pricePerMaund / MAUND_KG) : null,
    totalPrice: total(quote.pricePerMaund),
    totalLow: total(quote.low),
    totalHigh: total(quote.high),
  };
}

module.exports = { getMarketQuote, quoteOptions, quoteTotals, parseReport, selectQuote };
