import { ImageBackground, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useI18n } from '../i18n';
import { WIDE, colors, radius } from '../theme';
import { Wordmark } from './Mark';
import { Txt } from './ui';

export default function AuthFrame({ children, compact = false }) {
  const { t, lang } = useI18n();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const logoWidth = wide ? 330 : Math.min(compact ? 226 : 280, width - 84);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.paper }} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={[styles.frame, wide && { flexDirection: lang === 'ur' ? 'row-reverse' : 'row' }]}>
        <ImageBackground
          source={require('../../assets/farm-landscape.jpg')}
          resizeMode="cover"
          style={[styles.photo, wide ? { flex: 1, minHeight: 480 } : { minHeight: compact ? 147 : 245 }]}
          imageStyle={styles.bannerPhoto}
        >
          <View style={styles.overlay} pointerEvents="none" />
          <View style={[styles.brand, lang === 'ur' && { alignItems: 'flex-end' }]}>
            <Wordmark width={logoWidth} inverse />
            {!compact || wide ? <Txt size={18} color={colors.canalSoft}>{t('tagline')}</Txt> : null}
          </View>
        </ImageBackground>
        <View style={[styles.panel, wide && { width: '43%', justifyContent: 'center', padding: 32 }]}>
          {children}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 18 },
  frame: { width: '100%', maxWidth: 1120, alignSelf: 'center', gap: 14 },
  photo: { backgroundColor: colors.canal, borderRadius: radius.lg, overflow: 'hidden', justifyContent: 'flex-end' },
  bannerPhoto: { width: '100%', height: '100%', borderRadius: radius.lg },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15, 38, 28, 0.66)' },
  brand: { padding: 24, gap: 8, alignItems: 'flex-start' },
  panel: { backgroundColor: colors.slip, borderWidth: 1, borderColor: colors.rule, borderRadius: radius.lg, padding: 22 },
});
