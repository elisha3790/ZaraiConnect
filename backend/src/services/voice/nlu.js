/*
 * Built-in Urdu / Roman-Urdu intent classifier and entity extractor.
 * Used when Dialogflow CX is not configured, and as a fallback when Dialogflow returns no match.
 * The same keyword sets seed the Dialogflow agent (scripts/setup-dialogflow.js).
 */
const { CROPS, DISTRICTS } = require('../../data/crops');

const INTENTS = {
  disease_detect: {
    priority: 9,
    keywords: ['بیماری', 'بیمار', 'دھبے', 'دھبہ', 'پتے', 'کیڑا', 'سنڈی', 'جھلس', 'کنگی', 'مرجھا', 'تشخیص',
      'bimari', 'beemari', 'bemari', 'disease', 'dhabbe', 'keera', 'scan', 'diagnose', 'leaf', 'patte'],
    phrases: ['میری فصل بیمار ہے', 'گندم کے پتوں پر دھبے ہیں', 'پتوں کی بیماری چیک کرو', 'meri fasal ko bimari hai', 'check my crop disease'],
  },
  weather: {
    priority: 8,
    keywords: ['موسم', 'بارش', 'گرمی', 'سردی', 'درجہ حرارت', 'آندھی', 'کورا',
      'mosam', 'mausam', 'barish', 'baarish', 'weather', 'rain', 'temperature', 'garmi', 'sardi'],
    phrases: ['آج موسم کیسا ہے', 'کل بارش ہوگی', 'اس ہفتے کا موسم بتاؤ', 'aaj mausam kaisa hai', 'will it rain tomorrow'],
  },
  price_check: {
    priority: 7,
    keywords: ['قیمت', 'ریٹ', 'بھاؤ', 'بھاو', 'نرخ', 'دام', 'کتنے کی',
      'qeemat', 'keemat', 'qimat', 'rate', 'bhao', 'bhaao', 'price', 'daam'],
    phrases: ['گندم کی قیمت کیا ہے', 'آج کپاس کا ریٹ کیا ہے', 'چاول کا بھاؤ بتاؤ', 'gandum ka rate kya hai', 'price of wheat'],
  },
  create_listing: {
    priority: 6,
    keywords: ['بیچنا', 'بیچنی', 'بیچنے', 'بیچ', 'فروخت', 'اشتہار', 'لسٹ', 'لگانا',
      'bech', 'bechna', 'bechni', 'bechne', 'sell', 'farokht', 'farokhat', 'listing', 'ishtehar'],
    phrases: ['مجھے گندم بیچنی ہے', 'پچاس من کپاس فروخت کرنی ہے', 'نیا اشتہار لگاؤ', 'mujhe gandum bechni hai', 'i want to sell rice'],
  },
  my_orders: {
    priority: 5,
    keywords: ['آرڈر', 'سودا', 'سودے', 'بولی', 'بولیاں', 'ادائیگی', 'پیسے',
      'order', 'orders', 'bid', 'bids', 'boli', 'sauda', 'payment', 'paise'],
    phrases: ['میری بولیاں دکھاؤ', 'میرے سودے کہاں ہیں', 'میرا آرڈر', 'meri boliyan dikhao', 'show my orders'],
  },
  map: {
    priority: 4,
    keywords: ['نقشہ', 'نقشے', 'قریب', 'نزدیک', 'آس پاس', 'map', 'naqsha', 'nazdeek', 'qareeb', 'nearby'],
    phrases: ['قریب کی فصلیں نقشے پر دکھاؤ', 'نزدیک کون بیچ رہا ہے', 'naqshay par dikhao', 'show nearby crops on map'],
  },
  browse_market: {
    priority: 3,
    keywords: ['خریدنا', 'خریدنی', 'خرید', 'مارکیٹ', 'منڈی', 'kharidna', 'khareedna', 'kharid', 'buy', 'market', 'mandi'],
    phrases: ['مجھے آلو خریدنے ہیں', 'منڈی دکھاؤ', 'mujhe aloo kharidne hain', 'open the market'],
  },
  farming_question: {
    priority: 2,
    keywords: ['کھاد', 'آبپاشی', 'پانی', 'بوائی', 'کاشت', 'بیج', 'یوریا', 'ڈی اے پی',
      'khad', 'khaad', 'fertilizer', 'urea', 'dap', 'irrigation', 'pani', 'sowing', 'bijai', 'kasht', 'beej'],
    phrases: ['گندم کو کتنی کھاد ڈالیں', 'کپاس کی کاشت کب کریں', 'gandum ko pani kab lagayen', 'when to sow wheat'],
  },
  help: {
    priority: 1,
    keywords: ['مدد', 'کیا کر سکتے', 'کیسے', 'madad', 'help', 'what can you do'],
    phrases: ['آپ کیا کر سکتے ہیں', 'مدد چاہیے', 'help me'],
  },
  greeting: {
    priority: 0,
    keywords: ['السلام', 'سلام', 'ہیلو', 'assalam', 'salam', 'hello', 'hi'],
    phrases: ['السلام علیکم', 'ہیلو', 'assalam o alaikum'],
  },
};

const URDU_DIGITS = { '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9', '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };

const NUMBER_WORDS = {
  ایک: 1, دو: 2, تین: 3, چار: 4, پانچ: 5, چھ: 6, سات: 7, آٹھ: 8, نو: 9, دس: 10, بیس: 20, تیس: 30, چالیس: 40, پچاس: 50,
  ساٹھ: 60, ستر: 70, اسی: 80, نوے: 90, سو: 100,
  ek: 1, do: 2, teen: 3, char: 4, panch: 5, chay: 6, saat: 7, aath: 8, das: 10, bees: 20, tees: 30, chalees: 40, pachas: 50, sau: 100,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[ً-ْٰ]/g, '') // Arabic diacritics
    .replace(/[۰-۹٠-٩]/g, (d) => URDU_DIGITS[d])
    .replace(/(?<=\d)[,٬](?=\d{3}(?!\d))/g, '')
    .replace(/٫/g, '.')
    .replace(/(?<!\d)\.|\.(?!\d)|[؟?!،,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const tokensOf = (text) => text.split(' ');

/** Keywords match whole tokens for Latin text; Urdu keywords may match as a prefix of a token (inflections). */
function hasKeyword(text, tokens, kw) {
  if (kw.includes(' ')) return text.includes(kw);
  if (/[a-z]/.test(kw)) return tokens.includes(kw);
  return tokens.some((t) => t.startsWith(kw));
}

// Entity names must match whole tokens (short names like "آم" or "گنا" would otherwise match other words).
const hasName = (text, tokens, name) => (name.includes(' ') ? text.includes(name) : tokens.includes(name));

function extractCrop(text, tokens) {
  for (const crop of CROPS) {
    const names = [crop.ur, crop.ur.split(' ')[0], crop.en.toLowerCase(), ...crop.aliases.map((a) => a.toLowerCase())];
    if (names.some((n) => n && hasName(text, tokens, n))) return crop.id;
  }
  return null;
}

function extractDistrict(text, tokens) {
  for (const d of DISTRICTS) {
    if (hasName(text, tokens, d.ur) || hasName(text, tokens, d.en.toLowerCase())) return d.id;
  }
  return null;
}

function extractNumber(tokens) {
  for (const t of tokens) {
    if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  }
  for (const t of tokens) {
    if (NUMBER_WORDS[t]) return NUMBER_WORDS[t];
  }
  return null;
}

// A follow-up expects one amount. Parse the whole number phrase so "تین ہزار پانچ سو"
// cannot be mistaken for three, and reject replies containing ambiguous extra amounts.
function parseAmount(rawText) {
  const words = normalize(rawText).replace(/\s+(?:روپے|روپیہ|rupay|rupees|rs|pkr|من|مَن|mann|maunds?)(?:\s+(?:فی من|per maund))?$/, '');
  if (/^\d+(?:\.\d+)?$/.test(words)) return Number(words);
  const match = words.match(/^(?:(\S+)\s+(?:ہزار|hazar|hazaar|thousand)(?:\s+|$))?(?:(\S+)\s+(?:سو|sau|hundred)(?:\s+|$))?(\S+)?$/);
  if (!match) return null;
  const number = (word) => /^\d+$/.test(word) ? Number(word) : Object.hasOwn(NUMBER_WORDS, word) ? NUMBER_WORDS[word] : NaN;
  const [, thousands, hundreds, remainder] = match;
  const value = (thousands ? number(thousands) * 1000 : 0) + (hundreds ? number(hundreds) * 100 : 0) + (remainder ? number(remainder) : 0);
  return Number.isFinite(value) && value >= 1 ? value : null;
}

function classify(rawText) {
  const text = normalize(rawText);
  const tokens = tokensOf(text);
  let best = { intent: 'unknown', score: 0, priority: -1 };
  for (const [intent, def] of Object.entries(INTENTS)) {
    const score = def.keywords.filter((kw) => hasKeyword(text, tokens, kw.toLowerCase())).length;
    if (score > best.score || (score === best.score && score > 0 && def.priority > best.priority)) {
      best = { intent, score, priority: def.priority };
    }
  }
  const crop = extractCrop(text, tokens);
  // A bare crop name ("گندم") is most likely a price question.
  if (best.intent === 'unknown' && crop) best = { intent: 'price_check', score: 0.5 };

  return {
    intent: best.intent,
    confidence: Math.min(1, best.score / 2),
    params: { crop, district: extractDistrict(text, tokens), quantity: extractNumber(tokens) },
    text: rawText,
  };
}

module.exports = { classify, normalize, parseAmount, INTENTS };
