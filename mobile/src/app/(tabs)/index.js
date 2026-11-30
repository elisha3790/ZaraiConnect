import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { api } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { useLoader } from '../../hooks';
import { pick, useI18n } from '../../i18n';
import { ADVISORY_COLORS, colors, radius } from '../../theme';
import { Button, Group, Icon, ListRow, Reveal, Row, Screen, Section, SkeletonList, Txt, wxIcon } from '../../components/ui';
import { FieldRows } from '../../components/Mark';
import ListingCard from '../../components/ListingCard';
import AdminDashboard from '../../screens/AdminDashboard';

function Tile({ icon, label, onPress, primary }) {
  const { lang } = useI18n();
  const fg = primary ? colors.white : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.tile,
        primary ? { backgroundColor: colors.field, borderColor: colors.field } : { backgroundColor: colors.slip, borderColor: colors.rule },
        pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
        { alignItems: lang === 'ur' ? 'flex-end' : 'flex-start' },
      ]}
    >
      <Icon name={icon} size={34} color={primary ? colors.wheat : colors.field} />
      <Txt weight="bold" size={18} color={fg} numberOfLines={2}>{label}</Txt>
    </Pressable>
  );
}

function WeatherPanel() {
  const { lang, t } = useI18n();
  const { data } = useLoader(() => api.get('/weather'), []);
  if (!data) return <View style={[styles.panel, { minHeight: 176 }]} />;
  const today = data.daily[0];
  const adv = data.advisories[0];
  const tone = adv ? ADVISORY_COLORS[adv.level] : null;
  return (
    <Pressable onPress={() => router.push('/weather')} accessibilityRole="button" accessibilityLabel={t('weather')} style={styles.panel}>
      <View style={styles.panelRows} pointerEvents="none">
        <FieldRows rowOpacity={0.22} sunColor="transparent" horizon={0.6} />
      </View>
      <Row between style={{ alignItems: 'flex-start' }}>
        <View>
          <Txt size={13} weight="semibold" color={colors.canalSoft}>{t('weather')}</Txt>
          <Row style={{ alignItems: 'flex-start' }}>
            <Txt num weight="heavy" size={68} color={colors.white} style={{ lineHeight: 72 }}>{Math.round(data.current.temp)}</Txt>
            <Txt num weight="bold" size={28} color={colors.wheat} style={{ marginTop: 6 }}>°C</Txt>
          </Row>
          <Txt color={colors.white} weight="semibold">{pick(data.current.conditionText, lang)}</Txt>
          <Txt size={14} color={colors.canalSoft}>{Math.round(today.max)}° / {Math.round(today.min)}°</Txt>
        </View>
        <Icon name={wxIcon(data.current.conditionText.icon)} size={72} color={colors.wheat} />
      </Row>
      {adv ? (
        <View style={[styles.advice, { backgroundColor: tone.bg }]}>
          <Row style={{ gap: 8, alignItems: 'flex-start' }}>
            <Icon name={tone.icon} size={20} color={tone.fg} />
            <Txt size={14} color={tone.fg} weight="semibold" style={{ flex: 1 }} numberOfLines={3}>{pick(adv, lang)}</Txt>
          </Row>
        </View>
      ) : null}
    </Pressable>
  );
}

export default function Home() {
  const { user } = useApp();
  const { t, lang } = useI18n();
  const isFarmer = user?.role === 'farmer';
  const recent = useLoader(() => (isFarmer ? api.get('/listings/mine') : api.get('/listings', { limit: 5 })), [isFarmer]);

  if (user?.role === 'admin') return <AdminDashboard />;

  const go = (p) => () => router.push(p);
  const items = (recent.data?.items || []).slice(0, 4);

  return (
    <Screen refreshControl={<RefreshControl refreshing={recent.refreshing} onRefresh={recent.refresh} tintColor={colors.field} colors={[colors.field]} />}>
      <Txt variant="headline" size={lang === 'ur' ? 26 : 34} style={{ marginBottom: 16 }}>
        {t('greeting', { name: user?.name?.split(' ')[0] || '' })}
      </Txt>
      <WeatherPanel />

      <Row style={{ gap: 12, marginBottom: 12, alignItems: 'stretch' }}>
        {isFarmer ? (
          <>
            <Tile primary icon="plus-circle-outline" label={t('sellCrop')} onPress={go('/listing/new')} />
            <Tile icon="chart-line" label={t('checkPrice')} onPress={go('/price')} />
          </>
        ) : (
          <>
            <Tile primary icon="storefront-outline" label={t('market')} onPress={go('/market')} />
            <Tile icon="map-marker-radius-outline" label={t('nearbyCrops')} onPress={go('/map')} />
          </>
        )}
      </Row>

      <Group>
        {isFarmer ? (
          <>
            <ListRow icon="bug-outline" title={t('detectDisease')} onPress={go('/disease')} />
            <ListRow icon="map-marker-radius-outline" title={t('nearbyCrops')} onPress={go('/map')} />
            <ListRow icon="history" title={t('scanHistory')} onPress={go('/disease-history')} />
          </>
        ) : (
          <>
            <ListRow icon="chart-line" title={t('checkPrice')} onPress={go('/price')} />
            <ListRow icon="gavel" title={t('myBids')} onPress={go('/orders')} />
            <ListRow icon="bug-outline" title={t('detectDisease')} onPress={go('/disease')} />
          </>
        )}
      </Group>

      <Section
        title={isFarmer ? t('myListings') : t('market')}
        right={<Button small variant="ghost" title={t('all')} onPress={go(isFarmer ? '/my-listings' : '/market')} />}
        style={{ marginTop: 12 }}
      >
        {recent.loading ? <SkeletonList count={2} /> : null}
        {items.map((l, i) => (
          <Reveal key={l.id} delay={i * 50}>
            <ListingCard listing={l} showStatus={isFarmer} />
          </Reveal>
        ))}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.canal, borderRadius: radius.lg, padding: 18, marginBottom: 12, overflow: 'hidden' },
  panelRows: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '70%' },
  advice: { borderRadius: radius.md, padding: 12, marginTop: 14 },
  tile: { flex: 1, minHeight: 116, borderRadius: radius.lg, borderWidth: 1.5, padding: 16, justifyContent: 'space-between' },
});
