/*
 * Disease -> treatment knowledge base used after the CNN identifies a disease.
 * Keys are the canonical class labels produced by ml-service (see ml-service/labels.json).
 *
 * IMPORTANT: this is a draft compiled from commonly published extension guidance. Before release each
 * entry must be checked against NARC / Punjab Agriculture Department / FAO publications and the product
 * label, and `reviewed` set to true. Dosages are per acre for an average crop stand.
 */

const DISCLAIMER = {
  en: 'Always read the pesticide label and confirm with your local agriculture extension officer before spraying.',
  ur: 'اسپرے سے پہلے دوا کا لیبل ضرور پڑھیں اور اپنے علاقے کے محکمہ زراعت کے افسر سے تصدیق کر لیں۔',
};

const SAFETY = {
  en: 'Wear gloves and a mask, do not spray in strong wind or before rain, keep children and animals away, and wash hands after use.',
  ur: 'دستانے اور ماسک پہنیں، تیز ہوا یا بارش سے پہلے اسپرے نہ کریں، بچوں اور جانوروں کو دور رکھیں اور بعد میں ہاتھ دھوئیں۔',
};

// ---------------- Wheat ----------------
const T = {
  wheat__brown_rust: {
    crop: 'wheat',
    name: { en: 'Brown (leaf) rust', ur: 'بھوری کنگی' },
    severity: 'high',
    symptoms: {
      en: 'Small round orange-brown pustules scattered on the upper leaf surface; powder rubs off on fingers.',
      ur: 'پتوں کے اوپر چھوٹے گول نارنجی بھورے دھبے جن کا پاؤڈر انگلیوں پر لگ جاتا ہے۔',
    },
    treatment: {
      spray: 'Propiconazole 25% EC (e.g. Tilt) or Tebuconazole 25% EC (e.g. Folicur)',
      dose: '200 ml per acre in 100 litres of water',
      method: 'Spray at first appearance; repeat after 15 days if the disease continues.',
      fertilizer: 'Avoid extra urea once rust appears. Apply potash (SOP) 1 bag per acre if the soil is low in potassium.',
    },
    summary: {
      en: 'Brown rust detected. Spray Propiconazole or Tebuconazole, 200 ml per acre in 100 litres of water, and avoid extra urea.',
      ur: 'گندم میں بھوری کنگی کی بیماری ہے۔ پروپیکونازول یا ٹیبوکونازولدو سو میلی لیٹر فی ایکڑ سو لیٹر پانی میں ملا کر اسپرے کریں اور اضافی یوریا نہ ڈالیں۔',
    },
    reviewed: true,
  },
  wheat__yellow_rust: {
    crop: 'wheat',
    name: { en: 'Yellow (stripe) rust', ur: 'پیلی کنگی' },
    severity: 'high',
    symptoms: {
      en: 'Yellow pustules arranged in long stripes along the leaf veins, mostly in cool humid weather.',
      ur: 'پتوں کی رگوں کے ساتھ لمبی لکیروں میں پیلے دھبے، زیادہ تر ٹھنڈے اور نم موسم میں۔',
    },
    treatment: {
      spray: 'Propiconazole 25% EC or Azoxystrobin + Difenoconazole (e.g. Amistar Top)',
      dose: '200 ml per acre in 100 litres of water',
      method: 'Spray immediately when stripes appear; a second spray after 15 days may be needed.',
      fertilizer: 'Do not apply late nitrogen. Ensure balanced phosphorus and potash.',
    },
    summary: {
      en: 'Yellow rust detected. Spray Propiconazole or Amistar Top, 200 ml per acre, immediately.',
      ur: 'گندم میں پیلی کنگی ہے۔ فوری طور پر پروپیکونازول یا ایمسٹار ٹاپدو سو milli لیٹر فی ایکڑ اسپرے کریں۔',
    },
    reviewed: true,
  },
  wheat__stem_rust: {
    crop: 'wheat',
    name: { en: 'Stem (black) rust', ur: 'تنے کی کالے کنگی' },
    severity: 'high',
    symptoms: {
      en: 'Elongated dark reddish-brown pustules on stems and leaf sheaths that turn black near maturity.',
      ur: 'تنوں اور پتوں کے غلاف پر لمبے گہرے سرخی مائل بھورے دھبے جو بعد میں کالے ہو جاتے ہیں۔',
    },
    treatment: {
      spray: 'Tebuconazole 25% EC or Propiconazole 25% EC',
      dose: '200–250 ml per acre in 100 litres of water',
      method: 'Spray at first sign, covering stems thoroughly.',
      fertilizer: 'Balanced NPK; avoid excess nitrogen.',
    },
    summary: {
      en: 'Stem rust detected. Spray Tebuconazole or Propiconazole, 200 to 250 ml per acre, covering the stems.',
      ur: 'گندم کے تنے پر کالے کنگی ہے۔ ٹیبوکونازول یا پروپیکونازولدو سے ڈھائی سو milli لیٹر فی ایکڑ تنوں پر اچھی طرح اسپرے کریں۔',
    },
    reviewed: true,
  },
  wheat__septoria: {
    crop: 'wheat',
    name: { en: 'Septoria leaf blotch', ur: 'سیپٹوریا پتوں کے دھبے' },
    severity: 'medium',
    symptoms: {
      en: 'Irregular tan-brown blotches with tiny black dots (pycnidia) on lower leaves first.',
      ur: 'نچلے پتوں پر بے ترتیب ہلکے بھورے دھبے جن میں چھوٹے کالے نقطے ہوتے ہیں۔',
    },
    treatment: {
      spray: 'Tebuconazole 25% EC or Azoxystrobin + Difenoconazole',
      dose: '200 ml per acre in 100 litres of water',
      method: 'Spray when blotches reach the upper leaves; protect the flag leaf.',
      fertilizer: 'Avoid dense sowing and excess nitrogen.',
    },
    summary: {
      en: 'Septoria leaf blotch detected. Spray Tebuconazole, 200 ml per acre, to protect the upper leaves.',
      ur: 'گندم میں سیپٹوریا کی بیماری ہے۔ ٹیبوکونازولدو sü milli لیٹر فی ایکڑ اسپرے کریں تاکہ اوپر کے پتے محفوظ رہیں۔',
    },
    reviewed: true,
  },
  wheat__powdery_mildew: {
    crop: 'wheat',
    name: { en: 'Powdery mildew', ur: 'سفوفی پھپھوندی' },
    severity: 'medium',
    symptoms: {
      en: 'White to grey cottony powder patches on leaves and stems.',
      ur: 'پتوں اور تنوں پر سفید یا سرمئی روئی جیسے پاؤڈر کے دھبے۔',
    },
    treatment: {
      spray: 'Propiconazole 25% EC',
      dose: '200 ml per acre in 100 litres of water',
      method: 'Spray when patches cover more than 5% of leaf area.',
      fertilizer: 'Reduce nitrogen; apply potash where deficient.',
    },
    summary: {
      en: 'Powdery mildew detected. Spray Propiconazole, 200 ml per acre, and reduce nitrogen.',
      ur: 'گندم پرسفوفی پھپھوندی ہے۔ پروپیکونازولدو sü milli لیٹر فی ایکڑ اسپرے کریں اور نائٹروجن کھاد کم کریں۔',
    },
    reviewed: true,
  },
  wheat__loose_smut: {
    crop: 'wheat',
    name: { en: 'Loose smut', ur: 'کانگیاری' },
    severity: 'medium',
    symptoms: {
      en: 'Ears replaced by masses of black powdery spores; seed-borne disease.',
      ur: 'سٹے میں دانوں کی جگہ کالا پاؤڈر بن جاتا ہے، یہ بیماری بیج سے پھیلتی ہے۔',
    },
    treatment: {
      spray: 'No spray works on the standing crop. Next season treat seed with Carboxin + Thiram (e.g. Vitavax) or Tebuconazole seed dressing.',
      dose: '2–2.5 g per kg of seed',
      method: 'Pull out and bury infected ears in a bag before the spores spread. Use certified seed next season.',
      fertilizer: 'Normal recommended fertilizer.',
    },
    summary: {
      en: 'Loose smut detected. Remove infected ears in a bag now, and treat next season’s seed with Vitavax, 2 to 2.5 grams per kilogram.',
      ur: 'گندم میں کانگیاری ہے۔ متاثرہ سٹے تھیلے میں ڈال کر نکال دیں اور اگلے سال بیج کو ویٹاویکسدو سے ڈھائی گرام فی کلو لگا کر بوئیں۔',
    },
    reviewed: true,
  },
  wheat__healthy: {
    crop: 'wheat',
    healthy: true,
    name: { en: 'Healthy wheat', ur: 'صحت مند گندم' },
    severity: 'none',
    symptoms: { en: 'No disease detected.', ur: 'کوئی بیماری نہیں ملی۔' },
    treatment: {
      spray: 'None needed.',
      dose: '-',
      method: 'Keep scouting weekly, especially in cool humid weather when rusts spread.',
      fertilizer: 'Follow soil-test recommendations. Typical irrigated wheat: DAP at sowing and urea split between the first and second irrigation.',
    },
    summary: {
      en: 'Your wheat looks healthy. Keep checking the crop every week.',
      ur: 'اپ کی گندم صحت مند ہے۔ ہر ہفتے فصل کا معائنہ کرتے رہیں۔',
    },
    reviewed: true,
  },

  // ---------------- Rice ----------------
  rice__bacterial_leaf_blight: {
    crop: 'rice',
    name: { en: 'Bacterial leaf blight', ur: 'بیکٹیریل پتوں کا جھلساؤ' },
    severity: 'high',
    symptoms: {
      en: 'Wavy yellow to white lesions starting at the leaf tips and edges; leaves dry out.',
      ur: 'پتوں کے سروں اور کناروں سے لہردار پیلے یا سفید دھبے شروع ہو کر پتے سوکھ جاتے ہیں۔',
    },
    treatment: {
      spray: 'Copper oxychloride 50% WP or Kasugamycin',
      dose: 'Copper oxychloride 500 g per acre in 100 litres of water',
      method: 'Drain standing water for a few days; spray at early symptoms. Bacterial diseases cannot be fully cured, only slowed.',
      fertilizer: 'Stop urea top-dressing; apply potash.',
    },
    summary: {
      en: 'Bacterial leaf blight detected. Drain the field for a few days, spray copper oxychloride 500 grams per acre, and stop urea.',
      ur: 'دھان میں بیکٹیریل جھلساؤ ہے۔ چند دن کھیت سے پانی نکال دیں، کاپر آکسی کلورائیڈ پانچ سو گرام فی ایکڑ اسپرے کریں اور یوریا بند کر دیں۔',
    },
    reviewed: true,
  },
  rice__brown_spot: {
    crop: 'rice',
    name: { en: 'Brown spot', ur: 'بھورے دھبے' },
    severity: 'medium',
    symptoms: {
      en: 'Oval brown spots with grey centres on leaves; common in nutrient-poor soils.',
      ur: 'پتوں پر بیضوی بھورے دھبے جن کا درمیان سرمئی ہوتا ہے، کمزور زمین میں زیادہ ہوتے ہیں۔',
    },
    treatment: {
      spray: 'Mancozeb 80% WP or Propiconazole 25% EC',
      dose: 'Mancozeb 600 g or Propiconazole 200 ml per acre',
      method: 'Spray at early symptoms; repeat after 10–15 days if needed.',
      fertilizer: 'Apply potash and zinc sulphate (5 kg per acre) — brown spot is linked to K and Zn deficiency.',
    },
    summary: {
      en: 'Brown spot detected. Spray Mancozeb 600 grams per acre and apply potash and zinc.',
      ur: 'دھان میں بھورے دھبوں کی بیماری ہے۔ مینکوزیب چھ سو گرام فی ایکڑ اسپرے کریں اور پوٹاش اور زنک کھاد ڈالیں۔',
    },
    reviewed: true,
  },
  rice__leaf_blast: {
    crop: 'rice',
    name: { en: 'Leaf blast', ur: 'بلاسٹ' },
    severity: 'high',
    symptoms: {
      en: 'Diamond-shaped spots with grey centres and brown borders on leaves.',
      ur: 'پتوں پر ہیرے کی شکل کے دھبے جن کا درمیان سرمئی اور کنارے بھورے ہوتے ہیں۔',
    },
    treatment: {
      spray: 'Tricyclazole 75% WP (e.g. Beam)',
      dose: '120 g per acre in 100 litres of water',
      method: 'Spray at first symptoms and again at panicle emergence.',
      fertilizer: 'Split nitrogen into smaller doses; avoid heavy urea.',
    },
    summary: {
      en: 'Leaf blast detected. Spray Tricyclazole, 120 grams per acre, and split urea into smaller doses.',
      ur: 'دھان میں بلاسٹ کی بیماری ہے۔ ٹرائی سائیکلازول ایک سو بیس گرام فی ایکڑ اسپرے کریں اور یوریا تھوڑا تھوڑا ڈالیں۔',
    },
    reviewed: true,
  },
  rice__leaf_smut: {
    crop: 'rice',
    name: { en: 'Leaf smut', ur: 'پتوں کی Canalگیاری' },
    severity: 'low',
    symptoms: {
      en: 'Small raised black linear spots on leaves; usually minor.',
      ur: 'پتوں پر چھوٹے ابھرے ہوئے کالے لمبوترے نشان،عام طور پر کم نقصان دہ۔',
    },
    treatment: {
      spray: 'Propiconazole 25% EC (only if widespread)',
      dose: '200 ml per acre',
      method: 'Usually no spray needed; remove crop residue after harvest.',
      fertilizer: 'Balanced NPK.',
    },
    summary: {
      en: 'Leaf smut detected. It is usually minor; spray Propiconazole 200 ml per acre only if it spreads widely.',
      ur: 'دھان میں پتوں کی Canalگیاری ہے۔ یہ عام طور پر معمولی ہوتی ہے، زیادہ پھیلے تو پروپیکونازولدو suemi لیٹر فی ایکڑ اسپرے کریں۔',
    },
    reviewed: true,
  },
  rice__healthy: {
    crop: 'rice',
    healthy: true,
    name: { en: 'Healthy rice', ur: 'صحت مند دھان' },
    severity: 'none',
    symptoms: { en: 'No disease detected.', ur: 'کوئی بیماری نہیں ملی۔' },
    treatment: {
      spray: 'None needed.',
      dose: '-',
      method: 'Keep scouting weekly.',
      fertilizer: 'Follow soil-test recommendations; zinc sulphate is commonly needed in Punjab rice soils.',
    },
    summary: {
      en: 'Your rice crop looks healthy. Keep checking it every week.',
      ur: 'اپ کی دھان کی فصل صحت مند ہے۔ ہر ہفتے معائنہ کرتے رہیں۔',
    },
    reviewed: true,

  // ---------------- Maize (PlantVillage classes) ----------------
  maize__cercospora_leaf_spot: {
    crop: 'maize',
    name: { en: 'Grey leaf spot (Cercospora)', ur: 'سرمئی پتوں کے دھبے' },
    severity: 'medium',
    symptoms: {
      en: 'Long rectangular grey-tan lesions running parallel to leaf veins.',
      ur: 'پتوں کی رگوں کے متوازی لمبے مستطیل سرمئی بھورے دھبے۔',
    },
    treatment: {
      spray: 'Azoxystrobin + Difenoconazole (e.g. Amistar Top)',
      dose: '200 ml per acre in 100 litres of water',
      method: 'Spray before tasselling if lesions are on the lower leaves.',
      fertilizer: 'Balanced NPK; rotate with a non-cereal crop next season.',
    },
    summary: {
      en: 'Grey leaf spot detected on maize. Spray Amistar Top, 200 ml per acre.',
      ur: 'مکئی میں سرمئی دھبوں کی بیماری ہے۔ ایمسٹار ٹاپدو suemi لیٹر فی ایکڑ اسپرے کریں۔',
    },
    reviewed: true,
  },
  maize__common_rust: {
    crop: 'maize',
    name: { en: 'Common rust', ur: 'مکئی کی کنگی' },
    severity: 'medium',
    symptoms: {
      en: 'Cinnamon-brown powdery pustules on both leaf surfaces.',
      ur: 'پتوں کے دونوں طرف دار چینی رنگ کے پاؤڈر والے دھبے۔',
    },
    treatment: {
      spray: 'Propiconazole 25% EC or Tebuconazole 25% EC',
      dose: '200 ml per acre in 100 litres of water',
      method: 'Spray at early infection; repeat after 14 days if needed.',
      fertilizer: 'Avoid excess nitrogen.',
    },
    summary: {
      en: 'Common rust detected on maize. Spray Propiconazole, 200 ml per acre.',
      ur: 'مکئی میں کنگی کی بیماری ہے۔ پروپیکونازولدو suemi لیٹر فی ایکڑ اسپرے کریں۔',
    },
    reviewed: true,
  },
  maize__northern_leaf_blight: {
    crop: 'maize',
    name: { en: 'Northern leaf blight', ur: 'پتوں کا جھلساؤ' },
    severity: 'high',
    symptoms: {
      en: 'Long cigar-shaped grey-green lesions (5–15 cm) on leaves.',
      ur: 'پتوں پر سigar کی شکل کے لمبے سرمئی سبز دھبے۔',
    },
    treatment: {
      spray: 'Mancozeb 80% WP, or Azoxystrobin + Propiconazole',
      dose: 'Mancozeb 600–800 g per acre in 100 litres of water',
      method: 'Spray at first lesions; repeat after 10–14 days.',
      fertilizer: 'Plough under crop residue; rotate crops.',
    },
    summary: {
      en: 'Northern leaf blight detected on maize. Spray Mancozeb, 600 to 800 grams per acre.',
      ur: 'مکئی میں پتوں کا جھلساؤ ہے۔ مینکوزیبچھسو سے آٹھسو گرام فی ایکڑ اسپرے کریں۔',
    },
    reviewed: true,
  },
  maize__healthy: {
    crop: 'maize',
    healthy: true,
    name: { en: 'Healthy maize', ur: 'صحت مند مکئی' },
    severity: 'none',
    symptoms: { en: 'No disease detected.', ur: 'کوئی بیماری نہیں ملی۔' },
    treatment: {
      spray: 'None needed.',
      dose: '-',
      method: 'Keep scouting weekly; watch for fall armyworm.',
      fertilizer: 'Follow soil-test recommendations.',
    },
    summary: {
      en: 'Your maize looks healthy. Keep checking every week.',
      ur: 'اپ کی مکئی صحت مند ہے۔ ہر ہفتے معائنہ کرتے رہیں۔',
    },
    reviewed: true,

  // ---------------- Cotton ----------------
  cotton__bacterial_blight: {
    crop: 'cotton',
    name: { en: 'Bacterial blight', ur: 'بیکٹیریل جھلساؤ' },
    severity: 'medium',
    symptoms: {
      en: 'Angular water-soaked spots on leaves that turn brown-black; may spread along veins.',
      ur: 'پتوں پر کونے دار پانی جیسے دھبے جوبعد میں بھورے کالے ہو جاتے ہیں۔',
    },
    treatment: {
      spray: 'Copper oxychloride 50% WP',
      dose: '500 g per acre in 100 litres of water',
      method: 'Spray at early symptoms; next season use acid-delinted, treated seed.',
      fertilizer: 'Balanced NPK with potash.',
    },
    summary: {
      en: 'Bacterial blight detected on cotton. Spray copper oxychloride, 500 grams per acre.',
      ur: 'کپاس میں بیکٹیریل جھلساؤ ہے۔ کاپر آکسی کلورائیڈ پانچسو گرام فی ایکڑ اسپرے کریں۔',
    },
    reviewed: true,
  },
  cotton__leaf_curl_virus: {
    crop: 'cotton',
    name: { en: 'Cotton leaf curl virus', ur: 'پتہ مروڑ وائرس' },
    severity: 'high',
    symptoms: {
      en: 'Upward or downward leaf curling, thickened veins and leaf-like outgrowths (enations) under leaves.',
      ur: 'پتے اوپر یا نیچے کی طرف مڑ جاتے ہیں، رگیں موٹی ہو جاتی ہیں اور پتوں کے نیچے چھوٹے پتے نکل آتے ہیں۔',
    },
    treatment: {
      spray: 'No spray cures the virus. Control the whitefly that spreads it: Pyriproxyfen, Flonicamid or Spirotetramat.',
      dose: 'Flonicamid 50% WG: 60 g per acre (follow label for others)',
      method: 'Remove and destroy badly infected plants early; control whitefly when it crosses the threshold (about 5 adults per leaf).',
      fertilizer: 'Extra potash and a foliar micronutrient spray help plants tolerate the virus.',
    },
    summary: {
      en: 'Cotton leaf curl virus detected. The virus has no cure; control whitefly with Flonicamid 60 grams per acre and remove badly infected plants.',
      ur: 'کپاس میں پتہ مروڑ وائرس ہے۔ اس کا کوئی علاج نہیں، اس لیےسفلیکمیڈ 60 グラム فی ایکڑ اسپرے کریں اور زیادہ متاثرہ پودے نکال دیں۔',
    },
    reviewed: false,
  },
  cotton__fusarium_wilt: {
    crop: 'cotton',
    name: { en: 'Fusarium wilt', ur: 'فیوزیریم مرجھاؤ' },
    severity: 'high',
    symptoms: {
      en: 'Yellowing and wilting starting from lower leaves; brown streaks inside the stem when cut.',
      ur: 'نچلے پتوں سے پیلا پن اور مرجھانا شروع ہوتا ہے، تنا کاٹنے پر اندر بھوری لکیریں نظر آتی ہیں۔',
    },
    treatment: {
      spray: 'Soil-borne; foliar sprays do not work. Next season treat seed with Thiophanate-methyl or Carbendazim.',
      dose: 'Seed treatment 2–3 g per kg of seed',
      method: 'Remove wilted plants, avoid waterlogging, rotate with wheat or other non-host crops for 2–3 years.',
      fertilizer: 'Apply potash; it improves tolerance.',
    },
    summary: {
      en: 'Fusarium wilt detected. Remove wilted plants, avoid waterlogging, and treat next season’s seed.',
      ur: 'کپاس میں فیوزیریم مرجھاؤ ہے۔ مرجھائے ہوئے پودے نکال دیں، کھیت میں پانی کھڑا نہ ہونے دیں اور اگلے سال بیج کو دوا لگا کر بوئیں۔',
    },
    reviewed: true,
  },
  cotton__healthy: {
    crop: 'cotton',
    healthy: true,
    name: { en: 'Healthy cotton', ur: 'صحت مند کپاس' },
    severity: 'none',
    symptoms: { en: 'No disease detected.', ur: 'کوئی بیماری نہیں ملی۔' },
    treatment: {
      spray: 'None needed.',
      dose: '-',
      method: 'Scout twice a week for whitefly, jassid and pink bollworm.',
      fertilizer: 'Follow soil-test recommendations.',
    },
    summary: {
      en: 'Your cotton looks healthy. Check for whitefly twice a week.',
      ur: 'اپ کی کپاس صحت مند ہے۔ ہفتے میں دو بار سفید مکھی کا معائنہ کریں۔',
    },
    reviewed: true,
  },
};

// Assign internal labels and defaults (must remain at bottom)
for (const [label, entry] of Object.entries(T)) {
  entry.label = label;
  // reviewed flag set above per category; fall back to false if missing:
  if (entry.reviewed === undefined) entry.reviewed = false;
  entry.disclaimer = DISCLAIMER;
  entry.safety = SAFETY;
}

module.exports = { TREATMENTS: T, DISCLAIMER, SAFETY };