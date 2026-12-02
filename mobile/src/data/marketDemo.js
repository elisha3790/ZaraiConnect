// Fictional lots for the Market screen. Keep these out of listing, bidding and order APIs.
const sellers = {
  khan: { en: 'Adeel Khan', ur: 'عدیل خان' },
  akram: { en: 'Nadia Akram', ur: 'نادیہ اکرم' },
  jamal: { en: 'Jamal Raza', ur: 'جمال رضا' },
  imran: { en: 'Imran Sandhu', ur: 'عمران سندھو' },
  zahra: { en: 'Zahra Javed', ur: 'زہرا جاوید' },
  rafiq: { en: 'Rafiq Chandio', ur: 'رفیق چانڈیو' },
  samina: { en: 'Samina Magsi', ur: 'ثمینہ مگسی' },
  zafar: { en: 'Zafar Baloch', ur: 'ظفر بلوچ' },
  nadeem: { en: 'Nadeem Cheema', ur: 'ندیم چیمہ' },
  saba: { en: 'Saba Nawaz', ur: 'صبا نواز' },
  iqbal: { en: 'Haris Iqbal', ur: 'حارث اقبال' },
  gul: { en: 'Maryam Gul', ur: 'مریم گل' },
  tariq: { en: 'Usman Tariq', ur: 'عثمان طارق' },
  shah: { en: 'Sajid Shah', ur: 'ساجد شاہ' },
  arif: { en: 'Saira Arif', ur: 'سائرہ عارف' },
  mirza: { en: 'Bashir Mirza', ur: 'بشیر مرزا' },
};

// ID, crop, district, seller, grade, maunds (40 kg), example PKR/maund, example availability.
const lots = [
  ['attock-wheat', 'wheat', 'attock', 'khan', 'A', 120, 3150, 'ready'],
  ['okara-potato', 'potato', 'okara', 'akram', 'A', 85, 2560, 'ready'],
  ['sialkot-basmati', 'rice_basmati', 'sialkot', 'nadeem', 'A', 175, 7450, 'ready'],
  ['vehari-cotton', 'cotton', 'vehari', 'zahra', 'A', 92, 8750, 'scheduled'],
  ['sahiwal-maize', 'maize', 'sahiwal', 'imran', 'A', 145, 2840, 'ready'],
  ['jhang-sugarcane', 'sugarcane', 'jhang', 'tariq', 'B', 720, 480, 'scheduled'],
  ['quetta-tomato', 'tomato', 'quetta', 'zafar', 'A', 45, 3480, 'ready'],
  ['sukkur-onion', 'onion', 'sukkur', 'samina', 'A', 110, 2240, 'ready'],
  ['larkana-irri', 'rice_irri', 'larkana', 'rafiq', 'B', 215, 4890, 'ready'],
  ['multan-mango', 'mango', 'multan', 'saba', 'A', 58, 5100, 'scheduled'],
  ['hyderabad-banana', 'banana', 'hyderabad', 'shah', 'A', 64, 3100, 'ready'],
  ['bahawalpur-chickpea', 'chickpea', 'bahawalpur', 'iqbal', 'A', 80, 6400, 'ready'],
  ['rawalpindi-wheat', 'wheat', 'rawalpindi', 'mirza', 'B', 62, 2920, 'reserved'],
  ['kasur-potato', 'potato', 'kasur', 'arif', 'B', 130, 2180, 'scheduled'],
  ['gujranwala-basmati', 'rice_basmati', 'gujranwala', 'nadeem', 'B', 210, 6700, 'ready'],
  ['bahawalnagar-cotton', 'cotton', 'bahawalnagar', 'jamal', 'B', 138, 7920, 'ready'],
  ['mardan-maize', 'maize', 'mardan', 'gul', 'B', 96, 2610, 'ready'],
  ['rahim-yar-khan-sugarcane', 'sugarcane', 'rahim_yar_khan', 'tariq', 'A', 950, 510, 'ready'],
  ['peshawar-tomato', 'tomato', 'peshawar', 'gul', 'B', 31, 2920, 'scheduled'],
  ['faisalabad-onion', 'onion', 'faisalabad', 'imran', 'B', 54, 1920, 'reserved'],
  ['sukkur-irri', 'rice_irri', 'sukkur', 'rafiq', 'A', 160, 5280, 'scheduled'],
  ['khanewal-lentil', 'lentil', 'khanewal', 'iqbal', 'A', 37, 8050, 'ready'],
  ['muzaffargarh-mung', 'mung', 'muzaffargarh', 'arif', 'B', 34, 7350, 'ready'],
  ['sargodha-wheat', 'wheat', 'sargodha', 'mirza', 'A', 246, 3275, 'ready'],
  ['sahiwal-potato', 'potato', 'sahiwal', 'akram', 'C', 72, 1780, 'ready'],
  ['sheikhupura-basmati', 'rice_basmati', 'sheikhupura', 'zahra', 'A', 92, 7680, 'reserved'],
  ['multan-cotton', 'cotton', 'multan', 'saba', 'A', 70, 9120, 'ready'],
  ['toba-maize', 'maize', 'toba_tek_singh', 'imran', 'A', 185, 2950, 'scheduled'],
  ['mardan-sugarcane', 'sugarcane', 'mardan', 'gul', 'B', 480, 455, 'reserved'],
  ['lahore-tomato', 'tomato', 'lahore', 'akram', 'A', 52, 3640, 'ready'],
  ['quetta-onion', 'onion', 'quetta', 'zafar', 'A', 76, 2480, 'scheduled'],
  ['rahim-yar-khan-mango', 'mango', 'rahim_yar_khan', 'tariq', 'B', 82, 4320, 'reserved'],
  ['larkana-banana', 'banana', 'larkana', 'samina', 'B', 48, 2670, 'scheduled'],
  ['attock-chickpea', 'chickpea', 'attock', 'khan', 'B', 43, 5880, 'scheduled'],
  ['bahawalnagar-lentil', 'lentil', 'bahawalnagar', 'jamal', 'B', 48, 7520, 'scheduled'],
  ['vehari-mung', 'mung', 'vehari', 'zahra', 'A', 66, 8190, 'scheduled'],
];

export function demoMarketListings(crops, districts) {
  const cropById = new Map(crops.map((entry) => [entry.id, entry]));
  const districtById = new Map(districts.map((entry) => [entry.id, entry]));

  return lots.flatMap(([id, crop, district, seller, grade, quantity, askingPrice, availability]) => {
    const cropInfo = cropById.get(crop);
    const districtName = districtById.get(district);
    if (!cropInfo || !districtName) return [];
    return [{
      id: `demo-${id}`, crop, district, category: cropInfo.category, grade, quantity, askingPrice,
      cropName: cropInfo, districtName, demo: { seller: sellers[seller], availability },
    }];
  });
}

function words(value) {
  return String(value ?? '').normalize('NFKD').toLowerCase()
    .replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function filterMarketListings(live, demos, { category, crop, district, source, sort, search }, crops) {
  const listingKinds = source === 'demo' ? demos : source === 'market' ? live : [...live, ...demos];
  const terms = words(search).split(' ').filter(Boolean);
  const aliases = new Map(crops.map((entry) => [entry.id, entry.aliases || []]));
  const visible = listingKinds.filter((listing) => {
    if ((category && listing.category !== category) || (crop && listing.crop !== crop)
      || (district && listing.district !== district)) return false;
    if (!terms.length) return true;
    const text = words([
      listing.crop, listing.cropName?.en, listing.cropName?.ur, ...(aliases.get(listing.crop) || []),
      listing.district, listing.districtName?.en, listing.districtName?.ur,
      listing.farmer?.name, listing.farmer?.username, listing.demo?.seller.en, listing.demo?.seller.ur,
    ].filter(Boolean).join(' '));
    return terms.every((term) => text.includes(term));
  });
  // The API already orders newest marketplace results. Keep examples below them in that view.
  if (sort === 'price_asc') visible.sort((a, b) => a.askingPrice - b.askingPrice);
  if (sort === 'price_desc') visible.sort((a, b) => b.askingPrice - a.askingPrice);
  return visible;
}
