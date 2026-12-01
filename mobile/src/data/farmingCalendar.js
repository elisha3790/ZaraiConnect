const pair = (en, ur) => ({ en, ur });
const window = (season, sow, harvest, note) => ({ season, sow, harvest, note });

export const farmingSources = {
  punjab: ['Punjab Crop Reporting Service', 'https://agripunjab.punjab.gov.pk/index.php/crs-services'],
  potohar: ['Barani Agricultural Research Institute', 'https://barichakwal.punjab.gov.pk/system/files/Wheat%20Production%20Technology_0.pdf'],
  wheat: ['Wheat Research Institute, Faisalabad', 'https://agripunjab.gov.pk/aari-cvwheat'],
  rice: ['Agricultural Policy Institute', 'https://api.gov.pk/SiteImage/Policy/Rice%20Policy%20Analysis%20For%202020-21.pdf'],
  maize: ['Punjab Agriculture Department maize manual', 'https://agripunjab.gov.pk/system/files/Maize-Cultivation-with-HEIS.pdf'],
  vegetables: ['Punjab winter vegetable production plan', 'https://agripunjab.gov.pk/system/files/Prod%20Plan%20Winter%20Veg.pdf'],
  horticulture: ['State Bank horticulture calendar', 'https://www.sbp.org.pk/assets/documents/circulars/ACD-Annex-C6-24-12-2007.pdf#page=13'],
  pulses: ['ACIAR Pakistan pulses field research', 'https://www.aciar.gov.au/sites/default/files/2024-06/cim-2015-041-final-report.pdf'],
  sindh: ['Sindh district sowing guide', 'https://www.sagpme.com/assets/docs/Sindh-Major-Crop-Sowing-Dates.pdf'],
  sindhTomato: ['Sindh Agriculture Department', 'https://agri.sindh.gov.pk/Tomato-Crop'],
  kpWheat: ['Khyber Pakhtunkhwa Agriculture Extension', 'https://zarat.kp.gov.pk/crops/view_crop/3'],
  kpMaize: ['Khyber Pakhtunkhwa maize guide', 'https://zarat.kp.gov.pk/assets/uploads/publications/Maize%20Production%20Technology.pdf'],
  balochWheat: ['Balochistan Agriculture Extension wheat guide', 'https://www.balochistankissan.gob.pk/pages/crop-detail/3'],
  balochOnion: ['Balochistan Agriculture Extension onion guide', 'https://www.balochistankissan.gob.pk/pages/crop-detail/19'],
  baloch: ['Balochistan crop calendar', 'https://www.balochistankissan.gob.pk/pages/calender'],
  fertilizer: ['FAO fertilizer use by crop in Pakistan', 'https://www.fao.org/4/y5460e/y5460e08.htm'],
  market: ['AMIS Punjab mandi prices', 'https://www.amis.pk/'],
};

const regional = (source, ...windows) => ({ source, windows });
const calendars = {
  Punjab: {
    wheat: regional('wheat', window('rabi', [11, 12], [4, 5], pair('For irrigated fields, aim for November where the variety allows. In the warmer south, harvest can start earlier.', 'آبپاش کھیت میں قسم کے مطابق نومبر کو ترجیح دیں۔ گرم جنوبی علاقوں میں کٹائی پہلے شروع ہو سکتی ہے۔'))),
    rice_basmati: regional('rice', window('kharif', [5, 6], [10, 11], pair('Raise the nursery in May–June. Transplant in June–July according to variety. Check water before raising the nursery.', 'مئی سے جون میں پنیری لگائیں۔ قسم کے مطابق جون سے جولائی میں منتقلی کریں۔ پنیری سے پہلے پانی کی دستیابی دیکھیں۔'))),
    rice_irri: regional('rice', window('kharif', [5, 6], [9, 11], pair('These are nursery and broad harvest months for coarse rice. Check local transplant dates and the variety’s maturity.', 'یہ موٹے چاول کی پنیری اور کٹائی کے وسیع مہینے ہیں۔ منتقلی کی مقامی تاریخ اور قسم کی پختگی دیکھیں۔'))),
    maize: regional('maize',
      window('spring', [1, 2], [5, 6], pair('Sow after the cold spell passes. Northern Punjab may plant later than warmer districts.', 'سرد لہر ختم ہونے پر بوائی کریں۔ شمالی پنجاب میں گرم اضلاع کے مقابلے میں کچھ دیر سے کاشت ہو سکتی ہے۔')),
      window('autumn', [7, 8], [10, 11], pair('Keep seedlings out of standing monsoon water. Grain and fodder hybrids mature at different times.', 'مون سون میں چھوٹے پودوں کے گرد پانی کھڑا نہ رہنے دیں۔ دانے اور چارے کی ہائبرڈ اقسام الگ وقت پر پکتی ہیں۔'))),
    cotton: regional('punjab', window('kharif', [4, 5], [9, 11], pair('Check the current district cotton sowing notice. Pick dry, fully open bolls in rounds.', 'کپاس کی بوائی کا موجودہ ضلعی اعلان دیکھیں۔ خشک اور پوری طرح کھلے ٹینڈوں کی چنائی قسطوں میں کریں۔'))),
    sugarcane: regional('punjab',
      window('spring', [2, 3], [11, 3], pair('Harvest a mature stand in the following crushing season. Confirm the mill intake schedule first.', 'پختہ فصل اگلے کرشنگ سیزن میں کاٹیں۔ پہلے مل کی وصولی کا شیڈول معلوم کریں۔')),
      window('autumn', [9, 10], [11, 3], pair('Autumn cane normally stands longer than spring cane. Check ripeness and the mill’s delivery date.', 'خزاں کا گنا عموماً بہاری گنے سے زیادہ عرصہ کھیت میں رہتا ہے۔ پختگی اور مل کی وصولی کی تاریخ دیکھیں۔'))),
    potato: regional('vegetables', window('autumn', [10, 11], [1, 3], pair('This window is for the autumn crop on the plains. Confirm the variety and expected frost before planting.', 'یہ میدانی خزاں کی فصل کا عرصہ ہے۔ کاشت سے پہلے قسم اور کورے کا امکان دیکھیں۔'))),
    onion: regional('vegetables', window('rabi', [10, 11], [4, 6], pair('Raise the nursery in autumn and transplant healthy seedlings in winter according to the local variety.', 'خزاں میں پنیری اگائیں اور مقامی قسم کے مطابق سردیوں میں صحت مند پودے منتقل کریں۔'))),
    tomato: regional('horticulture', window('spring', [3, 4], [6, 7], pair('Indicative spring open-field crop. Adjust transplanting for frost, heat and the variety.', 'یہ کھلے کھیت کی بہاری فصل کا اندازہ ہے۔ پنیری کی منتقلی کورے، گرمی اور قسم کے مطابق بدلیں۔'))),
    mango: regional('horticulture', window('orchard', [2, 3], [6, 8], pair('Indicative for the southern Punjab mango belt. Some varieties start earlier or run into autumn. New trees take years to bear.', 'یہ جنوبی پنجاب کی آم کی پٹی کا اندازہ ہے۔ بعض اقسام جلد یا خزاں تک آتی ہیں۔ نئے درخت کئی سال بعد پھل دیتے ہیں۔'))),
    kinnow: regional('horticulture', window('orchard', [2, 3], [12, 3], pair('Most relevant to suitable citrus areas such as Sargodha. Harvest by maturity and buyer quality requirements.', 'یہ سرگودھا جیسے موزوں ترشاوہ علاقوں کے لیے ہے۔ پختگی اور خریدار کے معیار کے مطابق پھل توڑیں۔'))),
    chickpea: regional('pulses', window('rabi', [10, 11], [3, 4], pair('In rainfed areas, sow into stored soil moisture and choose a locally adapted desi or kabuli variety.', 'بارانی علاقوں میں محفوظ زمینی وتر پر بوائی کریں اور علاقے کی موزوں دیسی یا کابلی قسم لیں۔'))),
    lentil: regional('pulses', window('rabi', [10, 11], [3, 4], pair('Use a well-drained field and consult the local variety guide about the earliest safe sowing date.', 'اچھی نکاسی والا کھیت لیں اور ابتدائی محفوظ تاریخ کے لیے مقامی قسم کی ہدایت دیکھیں۔'))),
    mung: regional('pulses', window('spring', [3, 4], [5, 6]), window('kharif', [7, 7], [9, 10], pair('Check variety duration against the monsoon and the following crop. Pick mature pods before they shatter.', 'قسم کا دورانیہ مون سون اور اگلی فصل کے مطابق دیکھیں۔ پکی پھلیاں پھٹنے سے پہلے توڑیں۔'))),
  },
  Sindh: {
    wheat: regional('sindh', window('rabi', [11, 12], [3, 5])),
    rice_irri: regional('sindh', window('kharif', [5, 6], [9, 11], pair('Nursery timing varies by district and seed variety. Use the district schedule for transplanting.', 'پنیری کا وقت ضلع اور قسم کے مطابق بدلتا ہے۔ پنیری کی منتقلی کے لیے ضلعی ہدایت دیکھیں۔'))),
    cotton: regional('sindh', window('kharif', [4, 6], [9, 12], pair('Check the district sowing notice and pick only dry, open bolls.', 'ضلعی تاریخ دیکھیں اور صرف خشک کھلے ٹینڈے چنیں۔'))),
    sugarcane: regional('sindh', window('spring', [2, 3], [12, 2]), window('autumn', [9, 10], [12, 2], pair('The crop can stand into the next crushing season. Confirm with the mill before cutting.', 'فصل اگلے کرشنگ سیزن تک کھڑی رہ سکتی ہے۔ کاٹنے سے پہلے مل سے تصدیق کریں۔'))),
    mango: regional('horticulture', window('orchard', [2, 3], [5, 7], pair('Early Sindhri and later varieties have different picking dates. Check fruit maturity and arrange transport first.', 'ابتدائی سندھڑی اور بعد کی اقسام کی چنائی الگ وقت پر ہوتی ہے۔ پختگی دیکھیں اور پہلے گاڑی کا انتظام کریں۔'))),
    banana: regional('horticulture', window('orchard', [2, 3], null, pair('A second planting period is August–September. Harvest by bunch maturity, which varies with planting date and site.', 'کاشت کا دوسرا عرصہ اگست سے ستمبر ہے۔ گچھے کی پختگی پر کاٹیں، جو کاشت کی تاریخ اور جگہ پر منحصر ہے۔'))),
    chickpea: regional('sindh', window('rabi', [10, 11], [3, 4])),
    tomato: regional('sindhTomato', window('rabi', [9, 11], [12, 3], pair('This is a broad cool-season window. Adjust nursery and transplant timing with district advice.', 'یہ ٹھنڈے موسم کا عمومی عرصہ ہے۔ پنیری اور منتقلی کا وقت ضلعی مشورے سے طے کریں۔'))),
  },
  KPK: {
    wheat: regional('kpWheat', window('rabi', [10, 11], [4, 5], pair('For the Peshawar–Mardan plains, check the local irrigated or rainfed schedule. Higher elevations differ.', 'پشاور اور مردان کے میدانوں میں آبپاش یا بارانی ہدایت دیکھیں۔ بلند علاقوں میں وقت مختلف ہے۔'))),
    maize: regional('kpMaize', window('kharif', [6, 7], [9, 11], pair('Check the selected maize variety and local water supply. Dry grain fully before storage.', 'مکئی کی قسم اور مقامی پانی دیکھیں۔ ذخیرے سے پہلے دانے اچھی طرح خشک کریں۔'))),
  },
  Balochistan: {
    wheat: regional('balochWheat', window('rabi', [10, 11], [4, 5], pair('For the Quetta area, distinguish rainfed from irrigated sowing. Frost and variety can change the date.', 'کوئٹہ کے علاقے میں بارانی اور آبپاش بوائی الگ دیکھیں۔ کورا اور قسم تاریخ بدل سکتے ہیں۔'))),
    onion: regional('balochOnion', window('rabi', [9, 11], null, pair('Raise the nursery in September–November. Transplant in December–February where temperatures allow. Lift when bulbs mature and tops fall.', 'ستمبر سے نومبر میں پنیری لگائیں۔ موزوں درجہ حرارت پر دسمبر سے فروری میں منتقل کریں۔ گٹھے پکنے اور پتے گرنے پر نکالیں۔'))),
  },
};

const districtSchedules = {
  attock: {
    wheat: regional('potohar', window('rabi', [10, 11], [4, 5], pair('For rainfed wheat in Potohar, the reference window is 25 October–20 November. Wait for suitable seedbed moisture.', 'سطح مرتفع پوٹھوہار کی بارانی گندم کے لیے حوالہ جاتی وقت 25 اکتوبر سے 20 نومبر ہے۔ بوائی کے لیے مناسب وتر دیکھیں۔'))),
  },
  hyderabad: {
    wheat: regional('sindh', window('rabi', [11, 11], [3, 3], pair('The district guide lists early wheat sowing from 1–20 November. Confirm the chosen variety locally.', 'ضلعی رہنما میں ابتدائی گندم کی بوائی 1 سے 20 نومبر ہے۔ منتخب قسم کی مقامی تصدیق کریں۔'))),
    sugarcane: regional('sindh', window('spring', [1, 2], [12, 2], pair('Check stalk maturity and mill intake before cutting.', 'کاٹنے سے پہلے گنے کی پختگی اور مل کی وصولی دیکھیں۔'))),
  },
  sukkur: { sugarcane: regional('sindh', window('spring', [2, 3], [12, 2]), window('autumn', [8, 10], [12, 2])) },
};
districtSchedules.rawalpindi = districtSchedules.attock;
districtSchedules.islamabad = districtSchedules.attock;

const mangoBelt = new Set(['multan', 'muzaffargarh', 'rahim_yar_khan', 'khanewal', 'bahawalpur', 'vehari']);
const citrusBelt = new Set(['sargodha', 'multan']);

export function farmingCalendar(crop, district) {
  if (!district) return null;
  const direct = districtSchedules[district.id]?.[crop];
  if (direct) return direct;
  const { province, id } = district;
  // Keep planting windows scoped to the areas for which the crop is covered.
  if (province === 'Punjab' && (crop === 'mango' && !mangoBelt.has(id) || crop === 'kinnow' && !citrusBelt.has(id))) return null;
  if (province === 'Sindh' && id === 'larkana' && crop === 'sugarcane') return null;
  return calendars[province]?.[crop] ?? null;
}

export function monthInWindow(month, range) {
  if (!range) return false;
  const [start, end] = range;
  return start <= end ? month >= start && month <= end : month >= start || month <= end;
}

export const regionalCalendarSources = {
  Punjab: farmingSources.punjab,
  Sindh: farmingSources.sindh,
  KPK: ['Agriculture Extension KP', 'https://zarat.kp.gov.pk/'],
  Balochistan: farmingSources.baloch,
  ICT: farmingSources.potohar,
};
