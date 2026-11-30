/*
 * KisaanAwaaz: turns a farmer's Urdu question into an answer and an app action.
 * Every reply is bilingual; `action` tells the app which screen to open (with prefilled params).
 */
const { detectIntent } = require('./intent');
const { synthesize } = require('./tts');
const { cropById, districtById } = require('../../data/crops');
const FAQ = require('../../data/faq');
const ml = require('../mlClient');
const { getWeather } = require('../weather');
const nlu = require('./nlu');

const fmt = (n) => Math.round(n).toLocaleString('en-PK');

function locate(user, lat, lng, district) {
  if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  const d = districtById[district] || districtById[user?.district];
  if (d) return { lat: d.lat, lng: d.lng };
  if (user?.location?.coordinates?.length) return { lng: user.location.coordinates[0], lat: user.location.coordinates[1] };
  return { lat: 33.7667, lng: 72.3667 }; // Attock
}

const handlers = {
  async disease_detect({ params }) {
    return {
      reply: {
        ur: 'کیمرہ کھول رہا ہوں۔ بیمار پتے کی قریب سے، روشنی میں صاف تصویر لیں۔',
        en: 'Opening the camera. Take a clear, close photo of the affected leaf in good light.',
      },
      action: { screen: 'Disease', params: { crop: params.crop } },
    };
  },

  async price_check({ params, user }) {
    if (!params.crop) {
      return {
        reply: { ur: 'آپ کس فصل کی قیمت معلوم کرنا چاہتے ہیں؟', en: 'Which crop do you want the price for?' },
        action: { screen: 'Price', params: {} },
      };
    }
    const crop = cropById[params.crop];
    const districtId = params.district || user?.district || 'lahore';
    const district = districtById[districtId] || districtById.lahore;
    const input = { crop: crop.id, grade: 'B', quantity: params.quantity || 100, district: district.id, month: new Date().getMonth() + 1 };
    try {
      const p = await ml.predictPrice(input);
      return {
        reply: {
          ur: `${district.ur} میں ${crop.ur} کی منصفانہ قیمت تقریباً ${fmt(p.predicted)} روپے فی من ہے، یعنی ${fmt(p.low)} سے ${fmt(p.high)} روپے تک۔`,
          en: `The fair price of ${crop.en} in ${district.en} is about PKR ${fmt(p.predicted)} per maund (range ${fmt(p.low)}–${fmt(p.high)}).`,
        },
        action: { screen: 'Price', params: input },
        data: p,
      };
    } catch {
      return {
        reply: { ur: 'معاف کیجیے، قیمت کی سروس ابھی دستیاب نہیں۔', en: 'Sorry, the price service is not available right now.' },
        action: { screen: 'Price', params: input },
      };
    }
  },

  async weather({ params, user, lat, lng }) {
    const loc = locate(user, lat, lng, params.district);
    try {
      const w = await getWeather(loc.lat, loc.lng);
      const today = w.daily[0];
      const adv = w.advisories[0];
      return {
        reply: {
          ur: `آج موسم ${today.conditionText.ur} ہے، زیادہ سے زیادہ درجہ حرارت ${Math.round(today.max)} اور کم سے کم ${Math.round(today.min)} ڈگری رہے گا۔${adv ? ` ${adv.ur}` : ''}`,
          en: `Today: ${today.conditionText.en}, high ${Math.round(today.max)}°C, low ${Math.round(today.min)}°C.${adv ? ` ${adv.en}` : ''}`,
        },
        action: { screen: 'Weather', params: loc },
        data: { today, advisories: w.advisories },
      };
    } catch {
      return {
        reply: { ur: 'معاف کیجیے، موسم کی معلومات ابھی دستیاب نہیں۔', en: 'Sorry, weather is not available right now.' },
        action: { screen: 'Weather', params: loc },
      };
    }
  },

  async create_listing({ params, user }) {
    if (user?.role !== 'farmer') {
      return {
        reply: { ur: 'فصل بیچنے کے لیے کسان اکاؤنٹ ضروری ہے۔', en: 'You need a farmer account to sell crops.' },
        action: null,
      };
    }
    const crop = cropById[params.crop];
    return {
      reply: {
        ur: crop
          ? `${crop.ur} کا نیا اشتہار کھول رہا ہوں۔ مقدار، قیمت اور تصویریں شامل کریں۔`
          : 'نیا اشتہار کھول رہا ہوں۔ فصل، مقدار اور قیمت منتخب کریں۔',
        en: crop ? `Opening a new ${crop.en} listing. Add quantity, price and photos.` : 'Opening a new listing. Choose the crop, quantity and price.',
      },
      action: { screen: 'CreateListing', params: { crop: params.crop, quantity: params.quantity } },
    };
  },

  async browse_market({ params }) {
    const crop = cropById[params.crop];
    return {
      reply: {
        ur: crop ? `منڈی میں ${crop.ur} کے اشتہارات دکھا رہا ہوں۔` : 'منڈی کھول رہا ہوں۔',
        en: crop ? `Showing ${crop.en} listings in the market.` : 'Opening the market.',
      },
      action: { screen: 'Market', params: { crop: params.crop } },
    };
  },

  async map() {
    return {
      reply: { ur: 'آپ کے قریب کی فصلیں نقشے پر دکھا رہا ہوں۔', en: 'Showing crops near you on the map.' },
      action: { screen: 'Map', params: {} },
    };
  },

  async my_orders() {
    return {
      reply: { ur: 'آپ کی بولیاں اور سودے کھول رہا ہوں۔', en: 'Opening your bids and orders.' },
      action: { screen: 'Orders', params: {} },
    };
  },

  async farming_question({ params, text }) {
    const t = nlu.normalize(text);
    const tokens = t.split(' ');
    const topicHit = (e) => e.topics.some((k) => tokens.some((tok) => tok.startsWith(k.toLowerCase())));
    const match =
      FAQ.find((e) => e.crop && params.crop && params.crop.startsWith(e.crop.split('_')[0]) && topicHit(e)) ||
      FAQ.find((e) => !e.crop && topicHit(e));
    if (match) return { reply: { ur: match.ur, en: match.en }, action: null };
    return {
      reply: {
        ur: 'اس سوال کا جواب میرے پاس نہیں۔ براہ کرم محکمہ زراعت کی ہیلپ لائن سے رابطہ کریں۔',
        en: "I don't have an answer for that yet. Please contact the agriculture department helpline.",
      },
      action: null,
    };
  },

  async help() {
    return {
      reply: {
        ur: 'میں کسان آواز ہوں۔ آپ مجھ سے فصل کی بیماری، قیمت، موسم، فصل بیچنے، منڈی اور اپنے سودوں کے بارے میں پوچھ سکتے ہیں۔',
        en: "I'm KisaanAwaaz. Ask me about crop diseases, prices, weather, selling your crop, the market, or your orders.",
      },
      action: null,
    };
  },

  async greeting(ctx) {
    const r = await handlers.help(ctx);
    return { ...r, reply: { ur: `وعلیکم السلام! ${r.reply.ur}`, en: `Hello! ${r.reply.en}` } };
  },

  async unknown() {
    return {
      reply: {
        ur: 'معاف کیجیے، میں سمجھ نہیں سکا۔ آپ قیمت، موسم، بیماری یا فصل بیچنے کے بارے میں پوچھ سکتے ہیں۔',
        en: "Sorry, I didn't understand. You can ask about prices, weather, diseases or selling your crop.",
      },
      action: null,
    };
  },
};

async function handleQuery({ text, user, lat, lng, lang, withAudio = true }) {
  const language = lang || user?.language || 'ur';
  const detected = await detectIntent(text, String(user?._id || 'anon'));
  const handler = handlers[detected.intent] || handlers.unknown;
  const result = await handler({ ...detected, user, lat, lng });
  const speakText = result.reply[language] || result.reply.ur;
  return {
    transcript: text,
    intent: detected.intent,
    engine: detected.engine,
    params: detected.params,
    ...result,
    speakText,
    language,
    audio: withAudio ? await synthesize(speakText, language) : null,
  };
}

module.exports = { handleQuery, handlers };
