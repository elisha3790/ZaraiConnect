const KG_PER_MAUND = 40;

export function parseWeight(input, unit) {
  const normalized = input.trim()
    .replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15))
    .replace('٫', '.');
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) return null;
  const value = Number(normalized);
  const maunds = unit === 'kg' ? value / KG_PER_MAUND : value;
  if (!Number.isFinite(value) || maunds <= 0 || maunds > 10_000_000) return null;
  return { value, maunds, kg: unit === 'kg' ? value : value * KG_PER_MAUND };
}

export function sellingValue(pricePerMaund, weight) {
  if (!weight || !Number.isFinite(pricePerMaund) || pricePerMaund <= 0) return null;
  return Math.round(pricePerMaund * weight.maunds * 100) / 100;
}
