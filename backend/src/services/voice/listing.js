const { createHmac } = require('node:crypto');
const jwt = require('jsonwebtoken');
const { Types } = require('mongoose');
const config = require('../../config');
const { cropById, districtById } = require('../../data/crops');
const { createListing } = require('../../routes/listings');
const { classify, normalize, parseAmount } = require('./nlu');

const draftKey = createHmac('sha256', config.jwtSecret).update('kisaanawaaz-listing').digest();
const cancel = /^(?:cancel(?: listing)?|no|nahin|nahi|rad karo|منسوخ(?: کرو| کریں)?|نہیں|نہ)$/;
const publish = /^(?:publish(?: the listing)?|confirm(?: listing)?|yes publish|haan shaya karo|shaya karo|شائع (?:کرو|کریں)|ہاں شائع (?:کرو|کریں)|اشتہار شائع (?:کرو|کریں))$/;

const prompts = {
  crop: { en: 'Which crop are you selling?', ur: 'آپ کون سی فصل بیچنا چاہتے ہیں؟' },
  quantity: { en: 'How many maunds are you selling? One maund is 40 kilograms.', ur: 'آپ کتنے من بیچنا چاہتے ہیں؟ ایک من چالیس کلو ہے۔' },
  askingPrice: { en: 'What is your asking price in rupees per maund?', ur: 'آپ کی مانگی ہوئی قیمت فی من کتنے روپے ہے؟' },
  district: { en: 'Which district is the crop in?', ur: 'فصل کس ضلع میں ہے؟' },
};

function draftReply(draft, user) {
  const field = Object.keys(prompts).find((key) => !draft[key]);
  const { crop, district, quantity, askingPrice } = draft;
  const reply = field ? prompts[field] : {
    en: `${quantity} maunds of ${cropById[crop].en} in ${districtById[district].en}, at PKR ${askingPrice} per maund, grade B, without photos. Say “publish” to post it or “cancel” to discard it.`,
    ur: `${districtById[district].ur} میں ${cropById[crop].ur}، مقدار ${quantity} من، قیمت ${askingPrice} روپے فی من، گریڈ بی، بغیر تصاویر۔ اشتہار لگانے کے لیے کہیں «شائع کرو» یا ختم کرنے کے لیے کہیں «منسوخ کرو»۔`,
  };
  const listingDraft = jwt.sign({ draft, field: field || 'review' }, draftKey, { subject: String(user._id), expiresIn: '15m' });
  return { reply, action: null, listingDraft };
}

async function handleListing({ user, text, params, token }) {
  if (user?.role !== 'farmer') {
    return {
      reply: { ur: 'فصل بیچنے کے لیے کسان اکاؤنٹ ضروری ہے۔', en: 'You need a farmer account to sell crops.' },
      action: null,
    };
  }
  const spoken = normalize(text);
  if (!token) {
    return draftReply({
      id: new Types.ObjectId().toHexString(),
      crop: cropById[params?.crop]?.id,
      district: districtById[params?.district]?.id || districtById[user.district]?.id,
    }, user);
  }
  let state;
  try {
    state = jwt.verify(token, draftKey, { subject: String(user._id), algorithms: ['HS256'] });
  } catch {
    return {
      reply: { en: 'This listing draft expired. Say “sell a crop” to start again.', ur: 'یہ مسودہ ختم ہو گیا ہے۔ دوبارہ شروع کرنے کے لیے کہیں «فصل بیچنی ہے»۔' },
      action: null,
    };
  }
  if (cancel.test(spoken)) {
    return {
      reply: { en: 'Listing draft cancelled.', ur: 'اشتہار کا مسودہ منسوخ کر دیا گیا ہے۔' },
      action: null,
    };
  }

  const { draft, field } = state;
  if (field === 'review' && publish.test(spoken)) {
    const listing = await createListing(user, draft, [], draft.id);
    return {
      reply: { en: 'Your listing is published.', ur: 'آپ کا اشتہار شائع ہو گیا ہے۔' },
      action: { screen: 'Listing', params: { id: String(listing._id) } },
    };
  }

  switch (field) {
    case 'crop':
    case 'district': {
      const value = classify(text).params[field];
      if (value) draft[field] = value;
      break;
    }
    case 'quantity':
    case 'askingPrice': {
      const amount = parseAmount(text);
      if (amount >= 1) draft[field] = amount;
      break;
    }
  }
  return draftReply(draft, user);
}

module.exports = { handleListing };
