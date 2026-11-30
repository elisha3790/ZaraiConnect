/* 7-day weather with farming advisories (spray windows, frost, heat, heavy rain, fungal risk). */
import { RefreshControl, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { api } from '../api/client';
import { useLoader } from '../hooks';
import { pick, useI18n } from '../i18n';
import { ADVISORY_COLORS, colors, radius } from '../theme';
import { Card, ErrorBox, Icon, Loading, Row, Screen, Section, Txt, wxIcon } from '../components/ui';
import { FieldRows } from '../components/Mark';

export default function Weather() {
  const { t, lang } = useI18n();
  const params = useLocalSearchParams();
  const { data: w, error, loading, refreshing, refresh, reload } = useLoader(
    () => api.get('/weather', params.lat ? { lat: params.lat, lng: params.lng } : {}),
    [params.lat, params.lng]
  );
  const dayName = (d) => new Date(`${d}T00:00:00`).toLocaleDateString(lang === 'ur' ? 'ur-PK' : 'en-PK', { weekday: 'short', day: 'numeric' });
  const lo = w ? Math.min(...w.daily.map((d) => d.min)) : 0;
  const hi = w ? Math.max(...w.daily.map((d) => d.max)) : 1;
  const span = Math.max(1, hi - lo);

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.field} colors={[colors.field]} />}>
      <Stack.Screen options={{ title: t('weather') }} />
      {loading ? <Loading inline /> : null}
      <ErrorBox error={error} onRetry={reload} />
      {w ? (
        <>
          <View style={styles.hero}>
            <View style={styles.rows} pointerEvents="none">
              <FieldRows rowOpacity={0.22} sunColor="transparent" horizon={0.6} />
            </View>
            <Row between style={{ alignItems: 'flex-start' }}>
              <View>
                <Txt size={14} weight="semibold" color={colors.canalSoft}>{t('today')}</Txt>
                <Row style={{ alignItems: 'flex-start' }}>
                  <Txt num weight="heavy" size={84} color={colors.white} style={{ lineHeight: 88 }}>{Math.round(w.current.temp)}</Txt>
                  <Txt num weight="bold" size={32} color={colors.wheat} style={{ marginTop: 8 }}>°C</Txt>
                </Row>
                <Txt size={18} weight="semibold" color={colors.white}>{pick(w.current.conditionText, lang)}</Txt>
              </View>
              <Icon name={wxIcon(w.current.conditionText.icon)} size={80} color={colors.wheat} />
            </Row>
            <Row style={{ gap: 24, marginTop: 16 }}>
              <Row style={{ gap: 6 }}>
                <Icon name="water-percent" size={20} color={colors.canalSoft} />
                <Txt color={colors.canalSoft}>{t('humidity')} <Txt num weight="bold" size={17} color={colors.white}>{w.current.humidity}%</Txt></Txt>
              </Row>
              <Row style={{ gap: 6 }}>
                <Icon name="weather-windy" size={20} color={colors.canalSoft} />
                <Txt color={colors.canalSoft}>{t('wind')} <Txt num weight="bold" size={17} color={colors.white}>{Math.round(w.current.windKmh)}</Txt> km/h</Txt>
              </Row>
            </Row>
          </View>

          <Section title={t('farmAdvice')}>
            {w.advisories.map((a) => {
              const tone = ADVISORY_COLORS[a.level];
              return (
                <View key={a.id} style={[styles.advice, { backgroundColor: tone.bg }]}>
                  <Row style={{ gap: 12, alignItems: 'flex-start' }}>
                    <Icon name={tone.icon} size={24} color={tone.fg} />
                    <Txt style={{ flex: 1 }} color={tone.fg} weight="semibold">{pick(a, lang)}</Txt>
                  </Row>
                </View>
              );
            })}
          </Section>

          <Section title={t('next7Days')}>
            <Card style={{ paddingVertical: 8 }}>
              {w.daily.map((d, i) => (
                <Row key={d.date} style={[styles.day, i > 0 && { borderTopWidth: 1, borderTopColor: colors.rule }]}>
                  <Txt style={{ width: 70 }} size={14} weight="semibold">{dayName(d.date)}</Txt>
                  <Icon name={wxIcon(d.conditionText.icon)} size={24} color={colors.field} />
                  <Row style={{ width: 58, gap: 2, marginHorizontal: 6 }}>
                    <Icon name="water-outline" size={14} color={colors.kashi} />
                    <Txt num weight="bold" size={14} color={colors.kashi}>{d.rainChance}%</Txt>
                  </Row>
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', direction: 'ltr' }}>
                    <Txt num weight="bold" size={15} muted style={{ width: 30, textAlign: 'right' }}>{Math.round(d.min)}°</Txt>
                    <View style={styles.rangeTrack}>
                      <View style={[styles.rangeFill, { left: `${((d.min - lo) / span) * 100}%`, width: `${Math.max(8, ((d.max - d.min) / span) * 100)}%` }]} />
                    </View>
                    <Txt num weight="bold" size={15} style={{ width: 30 }}>{Math.round(d.max)}°</Txt>
                  </View>
                </Row>
              ))}
            </Card>
            <Txt muted size={12}>Source: {w.source}</Txt>
          </Section>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.canal, borderRadius: radius.lg, padding: 20, marginBottom: 24, overflow: 'hidden' },
  rows: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '70%' },
  advice: { borderRadius: radius.lg, padding: 14, marginBottom: 10 },
  day: { minHeight: 52, paddingVertical: 6, gap: 6 },
  rangeTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.paperDeep, marginHorizontal: 4, minWidth: 40 },
  rangeFill: { position: 'absolute', height: 6, borderRadius: 3, backgroundColor: colors.wheat },
});
