/* Stand-in for a crop photo: a crop-coloured tile with the crop name set like a sack stencil. */
import { StyleSheet, View } from 'react-native';
import { CROP_TONES, radius } from '../theme';
import { useI18n } from '../i18n';
import { Txt } from './ui';
import { FieldRows } from './Mark';

const shortName = (n) => String(n || '').split('(')[0].trim();

export default function CropTile({ cropId, name, width = 104, height = 104, big = false, style }) {
  const { lang } = useI18n();
  const [bg, fg] = CROP_TONES[cropId] || CROP_TONES.default;
  const label = shortName(name);
  const base = big ? 56 : Math.round(Math.min(width, height || 120) * 0.24);
  const fit = Math.floor(((width || 100) - 20) / (Math.max(label.length, 3) * 0.5));
  const size = Math.max(14, Math.min(base, fit));
  return (
    <View style={[styles.tile, { width, height, backgroundColor: bg, borderRadius: big ? 0 : radius.md }, style]}>
      {big ? (
        <View style={StyleSheet.absoluteFill}>
          <FieldRows rowColor={fg} sunColor={fg} rowOpacity={0.16} horizon={0.55} align="xMidYMid" />
        </View>
      ) : null}
      {!big ? (
        <Txt
          num={lang !== 'ur'}
          weight="heavy"
          size={size}
          color={fg}
          numberOfLines={2}
          style={[{ textTransform: lang === 'ur' ? 'none' : 'uppercase', letterSpacing: lang === 'ur' ? 0 : 0.5 }, lang !== 'ur' && { lineHeight: Math.round(size * 0.95) }]}
        >
          {label}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { justifyContent: 'flex-end', padding: 10, overflow: 'hidden' },
});
