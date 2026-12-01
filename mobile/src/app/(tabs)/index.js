import { ImageBackground, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { api } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { fieldPhotos } from '../../cropPhotos';
import { useLoader } from '../../hooks';
import { pick, useI18n } from '../../i18n';
import { ADVISORY_COLORS, colors, radius } from '../../theme';
import { Button, Chevron, Empty, ErrorBox, Icon, Reveal, Row, Screen, Section, SkeletonList, Txt, useIsWide, wxIcon } from '../../components/ui';
import ListingCard from '../../components/ListingCard';
import AdminDashboard from '../../screens/AdminDashboard';

const FARM_ACTIONS = [
  ['farmingGuidelines', '/farming-guidelines', 'book-open-variant', 'green'],
  ['sellCrop', '/listing/new', 'plus-circle-outline', 'green'],
  ['checkPrice', '/price', 'chart-line', 'sage'],
  ['detectDisease', '/disease', 'leaf-circle-outline', 'green'],
  ['nearbyCrops', '/map', 'map-marker-radius-outline', 'blue'],
  ['scanHistory', '/disease-history', 'history', 'sage'],
];

const BUYER_ACTIONS = [
  ['market', '/market', 'storefront-outline', 'green'],
  ['nearbyCrops', '/map', 'map-marker-radius-outline', 'blue'],
  ['checkPrice', '/price', 'chart-line', 'sage'],
  ['myBids', '/orders', 'gavel', 'blue'],
  ['detectDisease', '/disease', 'leaf-circle-outline', 'green'],
];

const TONES = {
  green: [colors.fieldTint, colors.fieldDeep],
  sage: [colors.wheatTint, colors.fieldDeep],
  blue: [colors.kashiTint, colors.kashi],
};

function Shortcut({ action }) {
  const { t } = useI18n();
  const [label, path, icon, tone] = action;
  const [backgroundColor, color] = TONES[tone];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t(label)} onPress={() => router.push(path)} style={({ pressed }) => [styles.shortcut, pressed && { backgroundColor: colors.fieldTint }]}>
      <Row between>
        <View style={[styles.shortcutIcon, { backgroundColor }]}>
          <Icon name={icon} size={24} color={color} />
        </View>
        <Chevron size={18} />
      </Row>
      <Txt weight="bold" size={16} numberOfLines={2}>{t(label)}</Txt>
    </Pressable>
  );
}

function WeatherPanel() {
  const { lang, t } = useI18n();
  const { user, districtName } = useApp();
  const { data } = useLoader(() => api.get('/weather'), []);
  const today = data?.daily[0];
  const advice = data?.advisories[0];
  const tone = advice && ADVISORY_COLORS[advice.level];
  return (
    <Pressable onPress={() => router.push('/weather')} accessibilityRole="button" accessibilityLabel={t('weather')} style={styles.weather}>
      <ImageBackground source={fieldPhotos.dashboard} resizeMode="cover" style={styles.weatherImage} imageStyle={styles.bannerPhoto}>
        <View style={styles.scrim} pointerEvents="none" />
        <Row between style={{ alignItems: 'flex-start', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Row style={{ gap: 6 }}>
              <Icon name="map-marker-outline" size={17} color={colors.wheat} />
              <Txt size={14} weight="semibold" color={colors.canalSoft}>{user?.district ? districtName(user.district) : t('weather')}</Txt>
            </Row>
            {data ? (
              <>
                <Txt num weight="bold" size={58} color={colors.white} style={{ lineHeight: 64 }}>{Math.round(data.current.temp)}°C</Txt>
                <Txt size={17} weight="semibold" color={colors.white}>{pick(data.current.conditionText, lang)}</Txt>
                {today ? <Txt size={14} color={colors.canalSoft}>{Math.round(today.max)}° / {Math.round(today.min)}°</Txt> : null}
              </>
            ) : null}
          </View>
          <View style={styles.weatherIcon}><Icon name={data ? wxIcon(data.current.conditionText.icon) : 'weather-partly-cloudy'} size={39} color={colors.canal} /></View>
        </Row>
        {tone ? (
          <Row style={[styles.advice, { backgroundColor: tone.bg }]}>
            <Icon name={tone.icon} size={18} color={tone.fg} />
            <Txt size={13} weight="semibold" color={tone.fg} style={{ flex: 1 }} numberOfLines={2}>{pick(advice, lang)}</Txt>
          </Row>
        ) : null}
        <Row between style={{ marginTop: 16, gap: 8, alignItems: 'center' }}>
          <Txt weight="bold" size={15} color={colors.white}>{t('weather')}</Txt>
          <Chevron color={colors.wheat} />
        </Row>
      </ImageBackground>
    </Pressable>
  );
}

function Dashboard({ user }) {
  const { t, lang } = useI18n();
  const wide = useIsWide();
  const isFarmer = user?.role === 'farmer';
  const recent = useLoader(() => (isFarmer ? api.get('/listings/mine') : api.get('/listings', { limit: 5 })), [isFarmer]);
  const items = (recent.data?.items || []).slice(0, 4);
  const destination = isFarmer ? '/my-listings' : '/market';
  const actions = isFarmer ? FARM_ACTIONS : BUYER_ACTIONS;
  return (
    <Screen refreshControl={<RefreshControl refreshing={recent.refreshing} onRefresh={recent.refresh} tintColor={colors.field} colors={[colors.field]} />}>
      <Txt variant="headline" size={lang === 'ur' ? 25 : wide ? 38 : 29} style={{ marginBottom: 16 }}>
        {t('greeting', { name: user?.name?.split(' ')[0] || '' })}
      </Txt>
      <WeatherPanel />
      <Section title={t('quickActions')}>
        <Row style={[styles.shortcuts, lang === 'ur' && { justifyContent: 'flex-start' }]}>
          {actions.map((action) => (
            <View key={action[0]} style={{ width: wide ? `${100 / actions.length}%` : '50%', paddingHorizontal: 5, marginBottom: 10 }}>
              <Shortcut action={action} />
            </View>
          ))}
        </Row>
      </Section>
      <Section title={isFarmer ? t('myListings') : t('market')} right={<Button small variant="ghost" title={t('all')} onPress={() => router.push(destination)} />}>
        <ErrorBox error={recent.error} onRetry={recent.reload} />
        {recent.loading ? <SkeletonList /> : null}
        {!recent.loading && !recent.error && !items.length ? <Empty text={t('noListings')} /> : null}
        <Row style={{ flexWrap: 'wrap', alignItems: 'stretch', marginHorizontal: -5 }}>
          {items.map((listing, index) => (
            <Reveal key={listing.id} delay={index * 35} style={{ width: wide ? '50%' : '100%', paddingHorizontal: 5 }}>
              <ListingCard listing={listing} showStatus={isFarmer} />
            </Reveal>
          ))}
        </Row>
      </Section>
    </Screen>
  );
}

export default function Home() {
  const { user } = useApp();
  return user?.role === 'admin' ? <AdminDashboard /> : <Dashboard user={user} />;
}

const styles = StyleSheet.create({
  weather: { backgroundColor: colors.canal, overflow: 'hidden', borderRadius: radius.lg, marginBottom: 26 },
  weatherImage: { padding: 23, minHeight: 190, justifyContent: 'space-between' },
  bannerPhoto: { width: '100%', height: '100%' },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(13, 37, 27, 0.63)' },
  weatherIcon: { width: 62, height: 62, borderRadius: 20, backgroundColor: colors.wheat, alignItems: 'center', justifyContent: 'center' },
  advice: { gap: 7, padding: 8, borderRadius: radius.sm, marginTop: 12 },
  shortcuts: { flexWrap: 'wrap', alignItems: 'stretch', marginHorizontal: -5 },
  shortcut: { flex: 1, minHeight: 108, padding: 13, gap: 10, backgroundColor: colors.slip, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.rule },
  shortcutIcon: { width: 43, height: 43, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
