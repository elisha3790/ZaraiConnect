// Crops traded on the platform. Prices across the app are PKR per maund (40 kg), the unit used in Pakistani mandis.
const CATEGORIES = {
  cereals: { en: 'Cereals', ur: 'اناج' },
  cash_crops: { en: 'Cash crops', ur: 'نقد آور فصلیں' },
  vegetables: { en: 'Vegetables', ur: 'سبزیاں' },
  fruits: { en: 'Fruits', ur: 'پھل' },
  pulses: { en: 'Pulses', ur: 'دالیں' },
};

const CROPS = [
  { id: 'wheat', category: 'cereals', en: 'Wheat', ur: 'گندم', aliases: ['gandum', 'wheat'] },
  { id: 'rice_basmati', category: 'cereals', en: 'Rice (Basmati)', ur: 'چاول باسمتی', aliases: ['basmati', 'chawal', 'چاول', 'دھان', 'dhaan'] },
  { id: 'rice_irri', category: 'cereals', en: 'Rice (IRRI)', ur: 'چاول اری', aliases: ['irri', 'ari'] },
  { id: 'maize', category: 'cereals', en: 'Maize', ur: 'مکئی', aliases: ['makai', 'makki', 'corn', 'مکی'] },
  { id: 'cotton', category: 'cash_crops', en: 'Cotton (Phutti)', ur: 'کپاس', aliases: ['kapas', 'phutti', 'پھٹی', 'cotton'] },
  { id: 'sugarcane', category: 'cash_crops', en: 'Sugarcane', ur: 'گنا', aliases: ['ganna', 'گنا', 'sugarcane'] },
  { id: 'potato', category: 'vegetables', en: 'Potato', ur: 'آلو', aliases: ['aloo', 'alu', 'potato'] },
  { id: 'onion', category: 'vegetables', en: 'Onion', ur: 'پیاز', aliases: ['pyaz', 'piaz', 'onion'] },
  { id: 'tomato', category: 'vegetables', en: 'Tomato', ur: 'ٹماٹر', aliases: ['tamatar', 'tomato'] },
  { id: 'mango', category: 'fruits', en: 'Mango', ur: 'آم', aliases: ['aam', 'mango'] },
  { id: 'kinnow', category: 'fruits', en: 'Kinnow', ur: 'کینو', aliases: ['kinno', 'kinnow', 'کنو'] },
  { id: 'banana', category: 'fruits', en: 'Banana', ur: 'کیلا', aliases: ['kela', 'banana'] },
  { id: 'chickpea', category: 'pulses', en: 'Chickpea (Gram)', ur: 'چنا', aliases: ['chana', 'chanay', 'چنے', 'gram'] },
  { id: 'lentil', category: 'pulses', en: 'Lentil (Masoor)', ur: 'مسور', aliases: ['masoor', 'lentil'] },
  { id: 'mung', category: 'pulses', en: 'Mung bean', ur: 'مونگ', aliases: ['moong', 'mung'] },
];

const GRADES = ['A', 'B', 'C'];

// District centroids, used for the price model's location feature and as map defaults.
const DISTRICTS = [
  { id: 'attock', en: 'Attock', ur: 'اٹک', province: 'Punjab', lat: 33.7667, lng: 72.3667 },
  { id: 'rawalpindi', en: 'Rawalpindi', ur: 'راولپنڈی', province: 'Punjab', lat: 33.5651, lng: 73.0169 },
  { id: 'islamabad', en: 'Islamabad', ur: 'اسلام آباد', province: 'ICT', lat: 33.6844, lng: 73.0479 },
  { id: 'lahore', en: 'Lahore', ur: 'لاہور', province: 'Punjab', lat: 31.5204, lng: 74.3587 },
  { id: 'faisalabad', en: 'Faisalabad', ur: 'فیصل آباد', province: 'Punjab', lat: 31.4504, lng: 73.135 },
  { id: 'multan', en: 'Multan', ur: 'ملتان', province: 'Punjab', lat: 30.1575, lng: 71.5249 },
  { id: 'bahawalpur', en: 'Bahawalpur', ur: 'بہاولپور', province: 'Punjab', lat: 29.3956, lng: 71.6836, aliases: ['BahawalPur'] },
  { id: 'sahiwal', en: 'Sahiwal', ur: 'ساہیوال', province: 'Punjab', lat: 30.6682, lng: 73.1114 },
  { id: 'gujranwala', en: 'Gujranwala', ur: 'گوجرانوالہ', province: 'Punjab', lat: 32.1877, lng: 74.1945 },
  { id: 'sargodha', en: 'Sargodha', ur: 'سرگودھا', province: 'Punjab', lat: 32.0836, lng: 72.6711 },
  { id: 'okara', en: 'Okara', ur: 'اوکاڑہ', province: 'Punjab', lat: 30.8138, lng: 73.4534 },
  { id: 'rahim_yar_khan', en: 'Rahim Yar Khan', ur: 'رحیم یار خان', province: 'Punjab', lat: 28.4202, lng: 70.2952, aliases: ['RahimYarKhan'] },
  { id: 'sheikhupura', en: 'Sheikhupura', ur: 'شیخوپورہ', province: 'Punjab', lat: 31.7167, lng: 73.985 },
  { id: 'kasur', en: 'Kasur', ur: 'قصور', province: 'Punjab', lat: 31.1187, lng: 74.4508 },
  // AMIS Punjab markets added so real mandi history can be used by the price model.
  { id: 'bahawalnagar', en: 'Bahawalnagar', ur: 'بہاولنگر', province: 'Punjab', lat: 29.3976, lng: 72.6751 },
  { id: 'dera_ghazi_khan', en: 'Dera Ghazi Khan', ur: 'ڈیرہ غازی خان', province: 'Punjab', lat: 30.0496, lng: 70.9731, aliases: ['DGKHAN'] },
  { id: 'jhang', en: 'Jhang', ur: 'جھنگ', province: 'Punjab', lat: 31.2727, lng: 72.3196 },
  { id: 'khanewal', en: 'Khanewal', ur: 'خانیوال', province: 'Punjab', lat: 30.3039, lng: 71.9206 },
  { id: 'muzaffargarh', en: 'Muzaffargarh', ur: 'مظفرگڑھ', province: 'Punjab', lat: 30.0727, lng: 71.1824, aliases: ['MuzafarGhar'] },
  { id: 'sialkot', en: 'Sialkot', ur: 'سیالکوٹ', province: 'Punjab', lat: 32.4945, lng: 74.5229 },
  { id: 'toba_tek_singh', en: 'Toba Tek Singh', ur: 'ٹوبہ ٹیک سنگھ', province: 'Punjab', lat: 30.9812, lng: 72.391, aliases: ['TTSingh'] },
  { id: 'vehari', en: 'Vehari', ur: 'وہاڑی', province: 'Punjab', lat: 30.0458, lng: 72.3308 },
  { id: 'hyderabad', en: 'Hyderabad', ur: 'حیدرآباد', province: 'Sindh', lat: 25.396, lng: 68.3578 },
  { id: 'sukkur', en: 'Sukkur', ur: 'سکھر', province: 'Sindh', lat: 27.7052, lng: 68.8574 },
  { id: 'larkana', en: 'Larkana', ur: 'لاڑکانہ', province: 'Sindh', lat: 27.5598, lng: 68.2264 },
  { id: 'peshawar', en: 'Peshawar', ur: 'پشاور', province: 'KPK', lat: 34.0151, lng: 71.5249 },
  { id: 'mardan', en: 'Mardan', ur: 'مردان', province: 'KPK', lat: 34.1986, lng: 72.0404 },
  { id: 'quetta', en: 'Quetta', ur: 'کوئٹہ', province: 'Balochistan', lat: 30.1798, lng: 66.975 },
];

const cropById = Object.fromEntries(CROPS.map((c) => [c.id, c]));
const districtById = Object.fromEntries(DISTRICTS.map((d) => [d.id, d]));

module.exports = { CATEGORIES, CROPS, GRADES, DISTRICTS, cropById, districtById };
