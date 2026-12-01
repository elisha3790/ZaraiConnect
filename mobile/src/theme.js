/*
 * Shared colors and typography for the ZaraiConnect interface.
 * Legacy names (primary, primaryLight, text, muted, card, ...) stay as aliases so older call sites keep working.
 */
export const colors = {
  paper: '#F4F6F0',
  slip: '#FFFFFF',
  paperDeep: '#E8EDE2',
  rule: '#DDE5D8',
  ink: '#1C2D24',
  inkSoft: '#526357',
  field: '#326448',
  fieldDeep: '#214C35',
  fieldTint: '#E6F0E5',
  canal: '#17382C',
  canalSoft: '#C1D7C9',
  wheat: '#D8E9AA',
  wheatTint: '#EFF4D9',
  kashi: '#2F5D72',
  kashiTint: '#E1EEF2',
  chilli: '#B3392B', // danger
  chilliTint: '#F5DED8',
  amber: '#8F5600', // warning text
  amberTint: '#F6E4BF',
  white: '#FFFFFF',

  // legacy aliases
  primary: '#326448',
  primaryDark: '#17382C',
  primaryLight: '#E6F0E5',
  accent: '#D8E9AA',
  danger: '#B3392B',
  dangerLight: '#F5DED8',
  warning: '#8F5600',
  warningLight: '#F6E4BF',
  info: '#2F5D72',
  infoLight: '#E1EEF2',
  text: '#1C2D24',
  muted: '#526357',
  border: '#DDE5D8',
  bg: '#F4F6F0',
  card: '#FFFFFF',
};

export const radius = { sm: 8, md: 12, lg: 18, pill: 999 };
export const space = (n) => n * 4;
export const MIN_TOUCH = 48;
export const MAX_WIDTH = 1120;
export const WIDE = 960;

export const FONT_FILES = {
  'Sans-400': require('@expo-google-fonts/source-sans-3/400Regular/SourceSans3_400Regular.ttf'),
  'Sans-600': require('@expo-google-fonts/source-sans-3/600SemiBold/SourceSans3_600SemiBold.ttf'),
  'Sans-700': require('@expo-google-fonts/source-sans-3/700Bold/SourceSans3_700Bold.ttf'),
  'Naskh-400': require('@expo-google-fonts/noto-naskh-arabic/400Regular/NotoNaskhArabic_400Regular.ttf'),
  'Naskh-600': require('@expo-google-fonts/noto-naskh-arabic/600SemiBold/NotoNaskhArabic_600SemiBold.ttf'),
  'Naskh-700': require('@expo-google-fonts/noto-naskh-arabic/700Bold/NotoNaskhArabic_700Bold.ttf'),
  'Nastaliq-400': require('@expo-google-fonts/noto-nastaliq-urdu/400Regular/NotoNastaliqUrdu_400Regular.ttf'),
  'Nastaliq-700': require('@expo-google-fonts/noto-nastaliq-urdu/700Bold/NotoNastaliqUrdu_700Bold.ttf'),
};

/*
 * Type roles. size is in sp (scales with the phone's font setting).
 * Urdu headlines use Nastaliq. Naskh and Source Sans keep long labels and figures legible.
 */
export const TYPE = {
  hero: { size: 44, display: true, weight: 'heavy', lh: 1.07 },
  headline: { size: 32, display: true, weight: 'bold', lh: 1.12 },
  title: { size: 23, display: true, weight: 'bold', lh: 1.22 },
  heading: { size: 18, weight: 'bold', lh: 1.3 },
  body: { size: 16, weight: 'regular', lh: 1.45 },
  small: { size: 14, weight: 'regular', lh: 1.4 },
  label: { size: 13, weight: 'semibold', lh: 1.3 },
};

/** Resolve font family + metrics for a role, language and weight. */
export function fontFor(lang, { display = false, weight = 'regular', size }) {
  if (lang === 'ur') {
    // Nastaliq has a very tall line box: use it only for big titles, Naskh for everything that must stay compact.
    if (display && size >= 20) return { fontFamily: weight === 'regular' ? 'Nastaliq-400' : 'Nastaliq-700', lineMul: 1.95 };
    return { fontFamily: weight === 'regular' ? 'Naskh-400' : weight === 'semibold' ? 'Naskh-600' : 'Naskh-700', lineMul: 1.75 };
  }
  return { fontFamily: weight === 'regular' && !display ? 'Sans-400' : weight === 'semibold' ? 'Sans-600' : 'Sans-700', lineMul: 1 };
}

export const ADVISORY_COLORS = {
  danger: { bg: colors.chilliTint, fg: colors.chilli, icon: 'alert-octagon-outline' },
  warning: { bg: colors.amberTint, fg: colors.amber, icon: 'alert-outline' },
  info: { bg: colors.kashiTint, fg: colors.kashi, icon: 'information-outline' },
  good: { bg: colors.fieldTint, fg: colors.fieldDeep, icon: 'check-circle-outline' },
};

// Per-crop tile colours for listings without a photo (crop ids come from backend/src/data/crops.js).
export const CROP_TONES = {
  wheat: ['#E3B85A', '#5A3E08'],
  rice_basmati: ['#E9E2C6', '#4A5B3A'],
  rice_irri: ['#DCE0BC', '#44562F'],
  maize: ['#E8C23C', '#5B4300'],
  cotton: ['#D9E1EA', '#2D4A66'],
  sugarcane: ['#B7CE8A', '#2F4A12'],
  potato: ['#D3B28A', '#4E3416'],
  onion: ['#D9A0A0', '#5A1F26'],
  tomato: ['#E39A86', '#6B1D12'],
  chickpea: ['#D8BE8E', '#5A4118'],
  lentil: ['#D9A77C', '#5E2F0C'],
  mung: ['#BFD08E', '#33480F'],
  kinnow: ['#F2B35C', '#6E3A00'],
  banana: ['#F1DC7A', '#5B4A00'],
  mango: ['#F0B25A', '#6B3A00'],
  default: ['#CBD9B8', '#1F4A2A'],
};
