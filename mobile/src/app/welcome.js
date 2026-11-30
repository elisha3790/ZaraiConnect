import { ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Button, Txt } from '../components/ui';
import { FieldRows, LogoMark } from '../components/Mark';
import LangSwitch from '../components/LangSwitch';
import { useI18n } from '../i18n';
import { colors, radius } from '../theme';

export default function Welcome() {
  const { t, lang } = useI18n();
  return (
    <View style={styles.wrap}>
      <StatusBar style="light" />
      <View style={styles.rows} pointerEvents="none">
        <FieldRows horizon={0.2} />
      </View>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.col}>
          <View style={{ paddingTop: 24 }}>
            <LogoMark size={56} bg={colors.wheat} sun={colors.canal} line={colors.canal} />
            <Txt
              num={lang !== 'ur'}
              variant="hero"
              weight="heavy"
              size={lang === 'ur' ? 48 : 60}
              color={colors.white}
              style={{ marginTop: 20, textTransform: 'none', letterSpacing: lang === 'ur' ? 0 : 0.5 }}
            >
              {t('appName')}
            </Txt>
            <Txt size={19} color={colors.canalSoft} style={{ marginTop: lang === 'ur' ? 0 : 6 }}>{t('tagline')}</Txt>
          </View>

          <View style={{ flex: 1, minHeight: 120 }} />

          <View style={styles.panel}>
            <Txt weight="semibold" size={14} muted style={{ marginBottom: 10 }}>{t('chooseLanguage')}</Txt>
            <LangSwitch style={{ marginBottom: 16 }} />
            <Button title={t('continue')} icon={lang === 'ur' ? 'arrow-left' : 'arrow-right'} onPress={() => router.push('/login')} />
          </View>

        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.canal },
  rows: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '62%' },
  scroll: { flexGrow: 1, padding: 24 },
  col: { flex: 1, width: '100%', maxWidth: 460, alignSelf: 'center' },
  panel: { backgroundColor: colors.slip, borderRadius: radius.lg, padding: 20 },
});
