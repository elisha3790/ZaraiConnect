/*
 * Design tokens for ZaraiConnect ("mandi rate board"). See docs/UI-DIRECTION.md.
 * Legacy names (primary, primaryLight, text, muted, card, ...) stay as aliases so older call sites keep working.
 */
export const colors = {
  paper: '#F4F0E4', // page: warm bahi-khata paper
  slip: '#FCFAF3', // surface: a lighter slip on the paper
  paperDeep: '#EAE3CF', // pressed / inset areas
  rule: '#DDD5BF', // hairline
  ink: '#14241A', // text, dark green-black
  inkSoft: '#4F5B50', // secondary text
  field: '#1D6A3A', // primary action green
  fieldDeep: '#14502B',
  fieldTint: '#E3EBD6', // green tint surface
  canal: '#0E2E1C', // dark hero panels
  canalSoft: '#9DB8A4', // secondary text on canal
  wheat: '#E3A71F', // the highlight (price on dark, marker, focus)
  wheatTint: '#F6E7BD',
  kashi: '#1F4E9E', // escrow / info / links
  kashiTint: '#DFE8F6',
  chilli: '#B3392B', // danger
  chilliTint: '#F5DED8',
  amber: '#8F5600', // warning text
  amberTint: '#F6E4BF',
  white: '#FFFFFF',

  // legacy aliases
  primary: '#1D6A3A',
  primaryDark: '#0E2E1C',
  primaryLight: '#E3EBD6',
  accent: '#E3A71F',
  danger: '#B3392B',
  dangerLight: '#F5DED8',
  warning: '#8F5600',
  warningLight: '#F6E4BF',
  info: '#1F4E9E',
  infoLight: '#DFE8F6',
  text: '#14241A',
  muted: '#4F5B50',
  border: '#DDD5BF',
  bg: '#F4F0E4',
  card: '#FCFAF3',
};

export const radius = { sm: 8, md: 12, lg: 14, pill: 999 };
export const space = (n) => n * 4;
export const MIN_TOUCH = 48;
export const MAX_WIDTH = 880; // readable column on wide screens
export const WIDE = 900; // breakpoint where tabs become a rail

export const FONT_FILES = {
  'Display-700': require('@expo-google-fonts/big-shoulders-display/BigShouldersDisplay_700Bold.ttf'),
  'Display-800': require('@expo-google-fonts/big-shoulders-display/BigShouldersDisplay_800ExtraBold.ttf'),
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
 * display = Big Shoulders (Latin) / Nastaliq (Urdu); everything else = Source Sans 3 / Naskh.
 */
export const TYPE = {
  hero: { size: 44, display: true, weight: 'heavy', lh: 1.0 },
  headline: { size: 30, display: true, weight: 'bold', lh: 1.1 },
  title: { size: 22, display: true, weight: 'bold', lh: 1.2 },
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
  if (display) return { fontFamily: weight === 'heavy' ? 'Display-800' : 'Display-700', lineMul: 1 };
  return { fontFamily: weight === 'regular' ? 'Sans-400' : weight === 'semibold' ? 'Sans-600' : 'Sans-700', lineMul: 1 };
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
