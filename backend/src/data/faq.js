/*
 * Short farming answers KisaanAwaaz can speak. General Punjab extension guidance — to be reviewed by
 * the team against Punjab Agriculture Department crop production plans before release.
 * `crop` (optional) and `topics` are matched against the user's question.
 */
module.exports = [
  {
    crop: 'wheat',
    topics: ['کاشت', 'بوائی', 'بیج', 'kasht', 'bijai', 'sowing', 'sow', 'beej'],
    en: 'Irrigated wheat in Punjab is best sown from 1 to 20 November. Use about 50 kg of certified seed per acre; increase the seed rate for late sowing.',
    ur: 'پنجاب میں آبپاش گندم کی بہترین کاشت یکم سے بیس نومبر تک ہے۔ فی ایکڑ تقریباً پچاس کلو تصدیق شدہ بیج استعمال کریں، دیر سے کاشت پر بیج زیادہ ڈالیں۔',
  },
  {
    crop: 'wheat',
    topics: ['کھاد', 'یوریا', 'ڈی', 'khad', 'khaad', 'fertilizer', 'urea', 'dap'],
    en: 'For irrigated wheat a common plan is one to one and a half bags of DAP at sowing and about two bags of urea split between the first and second irrigation. A soil test gives the exact amount.',
    ur: 'آبپاش گندم کے لیے عام طور پر بوائی پر ایک سے ڈیڑھ بوری ڈی اے پی اور تقریباً دو بوری یوریا پہلے اور دوسرے پانی کے ساتھ تقسیم کر کے ڈالیں۔ درست مقدار کے لیے مٹی کا تجزیہ کروائیں۔',
  },
  {
    crop: 'wheat',
    topics: ['پانی', 'آبپاشی', 'pani', 'irrigation', 'water'],
    en: 'Wheat usually needs four to five irrigations. The first, about 20 to 25 days after sowing at crown root stage, is the most important; also water at booting and grain filling.',
    ur: 'گندم کو عام طور پر چار سے پانچ پانی چاہییں۔ سب سے اہم پہلا پانی بوائی کے بیس سے پچیس دن بعد ہے، پھر سٹے نکلتے وقت اور دانہ بنتے وقت پانی دیں۔',
  },
  {
    crop: 'cotton',
    topics: ['کاشت', 'بوائی', 'kasht', 'bijai', 'sowing', 'sow'],
    en: 'Cotton in Punjab is sown from April to the end of May. Sow on ridges or beds and use acid-delinted, treated seed.',
    ur: 'پنجاب میں کپاس کی کاشت اپریل سے مئی کے آخر تک کی جاتی ہے۔ پٹڑیوں یا کھیلیوں پر کاشت کریں اور دوا لگا ہوا بیج استعمال کریں۔',
  },
  {
    crop: 'cotton',
    topics: ['کھاد', 'یوریا', 'khad', 'fertilizer', 'urea'],
    en: 'Cotton needs phosphorus at sowing and nitrogen in split doses until flowering. Potash helps against leaf curl virus and improves boll weight.',
    ur: 'کپاس کو بوائی کے وقت فاسفورس اور پھول آنے تک نائٹروجن قسطوں میں دیں۔ پوٹاش پتہ مروڑ وائرس سے بچاؤ اور ٹینڈوں کے وزن کے لیے مفید ہے۔',
  },
  {
    crop: 'rice_basmati',
    topics: ['کاشت', 'لاب', 'منتقلی', 'kasht', 'transplant', 'sowing', 'paneeri', 'پنیری'],
    en: 'Basmati nursery is sown in late May to June and transplanted from late June to July. Transplant 25 to 30 day old seedlings, about 80,000 plants per acre.',
    ur: 'باسمتی کی پنیری مئی کے آخر سے جون تک لگائیں اور جون کے آخر سے جولائی تک منتقل کریں۔ پچیس سے تیس دن کی پنیری لگائیں، فی ایکڑ تقریباً اسی ہزار پودے۔',
  },
  {
    crop: 'maize',
    topics: ['کاشت', 'بوائی', 'kasht', 'sowing', 'sow'],
    en: 'Spring maize is sown from late January to February and autumn maize from late July to mid August.',
    ur: 'بہاریہ مکئی جنوری کے آخر سے فروری تک اور موسمی مکئی جولائی کے آخر سے اگست کے وسط تک کاشت کریں۔',
  },
  {
    crop: null,
    topics: ['کھاد', 'khad', 'fertilizer'],
    en: 'Get a soil test from the nearest agriculture department lab before buying fertilizer — it tells you exactly how much nitrogen, phosphorus and potash your field needs.',
    ur: 'کھاد خریدنے سے پہلے قریبی محکمہ زراعت کی لیبارٹری سے مٹی کا تجزیہ کروائیں، اس سے پتا چلتا ہے کہ کھیت کو کتنی نائٹروجن، فاسفورس اور پوٹاش چاہیے۔',
  },
];
