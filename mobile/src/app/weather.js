/* Current conditions, seven-day forecast and hourly farming advice. */
import { useState } from 'react';
import { ImageBackground, RefreshControl, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { fieldPhotos } from '../cropPhotos';
import { useLoader } from '../hooks';
import { pick, useI18n } from '../i18n';
import { words } from '../data/weatherCopy';
import { colors, radius } from '../theme';
import WeatherAdvisory from '../components/WeatherAdvisory';
import { Card, ErrorBox, Icon, Loading, PageColumns, Row, Screen, Section, Select, Txt, wxIcon } from '../components/ui';

export default function Weather() {
  const { t } = useI18n();
  const { user, districtOptions, districtName } = useApp();
  const { lat, lng } = useLocalSearchParams();
  const [city, setCity] = useState('');
  const [crop, setCrop] = useState('wheat');
  const [stage, setStage] = useState('unknown');
  const hasRequestedLocation = typeof lat === 'string' && typeof lng === 'string';
  const defaultLabel = hasRequestedLocation ? t('weatherRequestedLocation')
    : user?.district ? t('weatherProfileCity', { city: districtName(user.district) })
      : t('weatherProfileLocation');
  const query = city ? { district: city } : hasRequestedLocation ? { lat, lng } : {};

  return (
    <WeatherForecast key={JSON.stringify(query)} query={query} location={city ? districtName(city) : defaultLabel}
      crop={crop} setCrop={setCrop} stage={stage} setStage={setStage}>
      <Card style={{ paddingBottom: 4 }}><Select
        label={t('weatherCity')}
        value={city}
        options={[{ value: '', label: defaultLabel }, ...districtOptions]}
        onChange={setCity}
      /></Card>
    </WeatherForecast>
  );
}

function WeatherForecast({ query, children, location, ...cropSelection }) {
  const { t, lang } = useI18n();
  const { data: w, error, loading, refreshing, refresh, reload } = useLoader(
    () => api.get('/weather', { ...query, detail: 'hourly' })
  );
  const local = (key) => words[key][lang === 'ur' ? 1 : 0];
  const dayName = (d) => new Date(`${d}T00:00:00`).toLocaleDateString(lang === 'ur' ? 'ur-PK' : 'en-PK', { weekday: 'short', day: 'numeric' });
  const lo = w ? Math.min(...w.daily.map((d) => d.min)) : 0;
  const hi = w ? Math.max(...w.daily.map((d) => d.max)) : 1;
  const span = Math.max(1, hi - lo);
  const sources = { openweathermap: 'OpenWeather', 'open-meteo': 'Open-Meteo', mixed: 'OpenWeather + Open-Meteo' };

  const conditions = w ? (
        <Section title={local('current')}>
          <ImageBackground source={fieldPhotos.weather} resizeMode="cover" style={styles.hero} imageStyle={styles.bannerPhoto}>
            <View style={styles.scrim} pointerEvents="none" />
            <Txt size={14} weight="bold" color={colors.white} style={styles.location}>{location}</Txt>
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
          </ImageBackground>

        </Section>
  ) : null;
  const forecast = w ? (
          <Section title={w.daily.length === 7 ? local('forecast') : t('nextWeatherDays', { count: w.daily.length })}>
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
            <Txt muted size={12}>{t('weatherSource')} · {sources[w.source] || w.source}</Txt>
            {w.forecastSource ? (
              <Txt muted size={12}>{t('weatherForecastSource')} · {sources[w.forecastSource]}</Txt>
            ) : null}
          </Section>
  ) : null;

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.field} colors={[colors.field]} />}>
      <Stack.Screen options={{ title: t('weather') }} />
      <PageColumns aside={forecast}>
        {children}
        {loading ? <Loading inline /> : null}
        <ErrorBox error={error} onRetry={reload} />
        {conditions}
        {w ? <WeatherAdvisory weather={w} {...cropSelection} onRefresh={refresh} refreshing={refreshing} /> : null}
      </PageColumns>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.canal, borderRadius: radius.lg, padding: 20, overflow: 'hidden' },
  location: { marginBottom: 10 },
  bannerPhoto: { width: '100%', height: '100%' },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(13, 37, 27, 0.66)' },
  day: { minHeight: 52, paddingVertical: 6, gap: 6 },
  rangeTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.paperDeep, marginHorizontal: 4, minWidth: 40 },
  rangeFill: { position: 'absolute', height: 6, borderRadius: 3, backgroundColor: colors.wheat },
});
