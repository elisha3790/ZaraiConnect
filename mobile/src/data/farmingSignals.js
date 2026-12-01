export function pakistanMonth(date = new Date()) {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', month: 'numeric' }).format(date));
}

export function localMarket(history, crop, district, districts) {
  const records = history.crops[crop];
  if (!records || !district) return null;
  if (records[district.id]) return { id: district.id, ...records[district.id] };
  if (!['Punjab', 'ICT'].includes(district.province)) return null;

  const distance = (market) => Math.hypot(
    market.lat - district.lat,
    (market.lng - district.lng) * Math.cos(district.lat * Math.PI / 180),
  ) * 111;
  const nearest = districts.filter((market) => records[market.id] && distance(market) <= 150)
    .reduce((best, market) => !best || distance(market) < distance(best) ? market : best, null);
  return nearest ? { id: nearest.id, ...records[nearest.id] } : null;
}

export function marketMonths(market, month) {
  return Array.from({ length: 3 }, (_, offset) => (month + offset - 1) % 12 + 1)
    .flatMap((number) => market.months[number] ? [{ month: number, price: market.months[number][0], years: market.months[number][1] }] : []);
}

export function typicalOffer(items) {
  const prices = items.map((item) => Number(item.askingPrice)).filter((price) => price > 0).sort((a, b) => a - b);
  if (!prices.length) return null;
  const mid = Math.floor(prices.length / 2);
  return Math.round(prices.length % 2 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2);
}

export function farmingWeather(weather) {
  const days = weather.daily || [];
  return {
    wet: days.slice(0, 3).find((day) => day.rainChance >= 60 || day.rainMm >= 5),
    hot: days.find((day) => day.max >= 35),
    frost: days.find((day) => day.min <= 2),
    wind: days.slice(0, 2).find((day) => day.windKmh >= 25),
  };
}
