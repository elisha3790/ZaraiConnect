import { useState } from 'react';
import { Linking, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { api } from '../api/client';
import { notify } from '../dialogs';
import { useApp } from '../context/AppContext';
import { useLoader } from '../hooks';
import { MONTHS, pick, useI18n } from '../i18n';
import { colors } from '../theme';
import CropTile from '../components/CropTile';
import { Badge, Button, Card, Chips, Icon, Loading, PageColumns, Row, Screen, Section, Select, Txt, wxIcon } from '../components/ui';
import { farmingCalendar, farmingSources, monthInWindow, regionalCalendarSources } from '../data/farmingCalendar';
import { farmingGuidance } from '../data/farmingGuidance';
import farmingMarkets from '../data/farmingMarkets.json';
import { farmingWeather, localMarket, marketMonths, pakistanMonth, typicalOffer } from '../data/farmingSignals';

const sections = ['guideCalendar', 'guideNutrition', 'guideDiseases', 'guideWeather', 'guideSelling'];
const seasons = { rabi: 'guideRabi', kharif: 'guideKharif', spring: 'guideSpring', autumn: 'guideAutumn', orchard: 'guideOrchard' };
const soils = {
  guideSoilUntested: 'guideTestFirst',
  guideSoilLowP: 'guideLowP',
  guideSoilLowK: 'guideLowK',
  guideSoilSaline: 'guideSaline',
};
const weatherProviders = { openweathermap: 'OpenWeather', 'open-meteo': 'Open-Meteo', mixed: 'OpenWeather + Open-Meteo' };

function GuideCard({ icon, title, children }) {
  return (
    <Card>
      <Row style={{ gap: 9, marginBottom: 10 }}>
        <Icon name={icon} color={colors.fieldDeep} size={21} />
        <Txt variant="heading" style={{ flex: 1 }}>{title}</Txt>
      </Row>
      <View style={{ gap: 8 }}>{children}</View>
    </Card>
  );
}

function Source({ entry }) {
  const { t } = useI18n();
  if (!entry) return null;
  const [name, url] = entry;
  return (
    <Txt size={13} color={colors.fieldDeep} weight="semibold" accessibilityRole="link"
      onPress={() => Linking.openURL(url).catch(() => notify(t('error'), t('sourceLinkUnavailable')))} style={{ textDecorationLine: 'underline' }}>
      {name}
    </Txt>
  );
}

function displayMonths(range, lang) {
  const [start, end] = range;
  const name = (month) => MONTHS[lang][month - 1];
  return start === end ? name(start) : `${name(start)} – ${name(end)}`;
}

function Calendar({ plan, district, month }) {
  const { t, lang } = useI18n();
  if (!plan) {
    return (
      <GuideCard icon="calendar-month-outline" title={t('guideCalendar')}>
        <Txt>{t(district ? 'guideNoCalendar' : 'guideChooseDistrict')}</Txt>
        <Source entry={regionalCalendarSources[district?.province]} />
      </GuideCard>
    );
  }
  return (
    <Section title={t('guideCalendar')}>
      {plan.windows.map(({ season, sow, harvest, note }) => {
        const plantingNow = monthInWindow(month, sow);
        const harvestingNow = monthInWindow(month, harvest);
        const status = plantingNow ? (harvestingNow ? 'guideSowAndHarvest' : 'guideSowNow')
          : harvestingNow ? 'guideHarvestNow' : 'guideOutsideWindow';
        return (
          <GuideCard key={season} icon="calendar-month-outline" title={t(seasons[season])}>
            <Txt weight="semibold" color={plantingNow || harvestingNow ? colors.fieldDeep : colors.inkSoft}>{t(status)}</Txt>
            <Txt>{t('guideSow')} · {displayMonths(sow, lang)}</Txt>
            <Txt>{t('guideHarvest')} · {harvest ? displayMonths(harvest, lang) : t('guideByMaturity')}</Txt>
            {note ? <Txt muted>{pick(note, lang)}</Txt> : null}
          </GuideCard>
        );
      })}
      <Txt muted size={13}>{t('guideCalendarScope')}</Txt>
      <Source entry={farmingSources[plan.source]} />
    </Section>
  );
}

function Nutrition({ guide, soil, onSoil }) {
  const { t, lang } = useI18n();
  return (
    <Section title={t('guideNutrition')}>
      <GuideCard icon="sprout-outline" title={t('guideCropDoses')}>
        <Txt>{pick(guide.nutrition, lang)}</Txt>
        <Source entry={farmingSources.fertilizer} />
      </GuideCard>
      <Card>
        <Select label={t('guideSoil')} options={Object.keys(soils).map((value) => ({ value, label: t(value) }))} value={soil} onChange={onSoil} />
        <Txt>{t(soils[soil])}</Txt>
        <Txt muted size={13} style={{ marginTop: 12 }}>{t('guideFertilizerSafety')}</Txt>
      </Card>
    </Section>
  );
}

function DiseaseLibrary({ crop }) {
  const { t, lang } = useI18n();
  const { data, loading } = useLoader(() => api.get('/disease/treatments'), []);
  const [selected, setSelected] = useState(null);
  const entries = (data?.items || []).filter((entry) => entry.crop === crop && !entry.healthy);
  if (loading) return <Loading />;
  if (!entries.length) return <Txt muted size={13}>{t('guideDiseaseLibraryUnavailable')}</Txt>;
  const entry = entries.find((item) => item.name.en === selected) ?? entries[0];
  const treatment = entry.treatment || {};
  const guidance = (field) => typeof field === 'string' ? field : pick(field, lang);
  const rows = [
    ['symptoms', entry.symptoms],
    ['managementMethods', treatment.method],
    ['organicOption', treatment.organic],
    ['chemicalOptions', treatment.spray || treatment.chemicalNote],
    ['fertilizer', treatment.fertilizer],
    ['preventionTips', treatment.prevention],
    ['additionalCare', treatment.care],
    ['safety', entry.safety],
  ];
  return (
    <GuideCard icon="medical-bag" title={t('guideDiseaseLibrary')}>
      <Select label={t('guideDiseaseName')} options={entries.map((item) => ({ value: item.name.en, label: pick(item.name, lang) }))} value={entry.name.en} onChange={setSelected} />
      {rows.map(([label, value]) => value ? <Txt key={label}><Txt weight="bold">{t(label)} · </Txt>{guidance(value)}</Txt> : null)}
      {entry.sources?.map(({ name, url }) => <Source key={url} entry={[name, url]} />)}
    </GuideCard>
  );
}

function Diseases({ guide }) {
  const { t, lang } = useI18n();
  return (
    <Section title={t('guideDiseases')}>
      <GuideCard icon="leaf-circle-outline" title={t('guideDiseaseSigns')}>
        <Txt>{pick(guide.disease, lang)}</Txt>
        <Txt><Txt weight="bold">{t('preventionTips')} · </Txt>{pick(guide.prevention, lang)}</Txt>
        <Txt muted size={13}>{t('guideDiseaseSafety')}</Txt>
        <Source entry={guide.source} />
        {guide.detector ? (
          <Button title={t('detectDisease')} icon="camera-outline" variant="secondary" small
            onPress={() => router.push({ pathname: '/disease', params: { crop: guide.detector } })} style={{ alignSelf: 'flex-start' }} />
        ) : null}
      </GuideCard>
      {guide.detector ? <DiseaseLibrary key={guide.detector} crop={guide.detector} /> : null}
    </Section>
  );
}

function dateLabel(date, lang) {
  return new Intl.DateTimeFormat(lang === 'ur' ? 'ur-PK' : 'en-PK', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Karachi' })
    .format(new Date(`${date}T00:00:00+05:00`));
}

function Forecast({ district, guide, districtName }) {
  const { t, lang } = useI18n();
  const { data, loading, error, reload } = useLoader(() => api.get('/weather', { district: district.id }), []);
  if (loading) return <Loading />;
  if (error || !data?.daily?.length) {
    return (
      <GuideCard icon="weather-partly-cloudy" title={t('guideWeather')}>
        <Txt>{t('guideForecastUnavailable')}</Txt>
        <Button small title={t('retry')} variant="secondary" onPress={reload} style={{ alignSelf: 'flex-start' }} />
      </GuideCard>
    );
  }
  const { wet, hot, frost, wind } = farmingWeather(data);
  const advice = [
    [wet, 'guideRainOn', pick(guide.wet, lang), null],
    [hot, 'guideHeatOn', pick(guide.heat, lang), hot?.max],
    [frost, 'guideFrostOn', t('guideFrost'), frost?.min],
    [wind, 'guideWindOn', t('guideWind'), null],
  ].filter(([day]) => day);
  return (
    <GuideCard icon="weather-partly-cloudy" title={t('guideWeather')}>
      <Row style={{ gap: 8, flexWrap: 'wrap' }}>
        <Icon name={wxIcon(data.current.conditionText?.icon)} color={colors.fieldDeep} />
        <Txt weight="bold">{districtName} · {Math.round(data.current.temp)}°C</Txt>
        <Txt muted>{pick(data.current.conditionText, lang)}</Txt>
      </Row>
      {data.daily.slice(0, 3).map((day) => (
        <Row between key={day.date} style={{ gap: 6, flexWrap: 'wrap' }}>
          <Txt size={13}>{dateLabel(day.date, lang)}</Txt>
          <Txt size={13} muted>{Math.round(day.min)}° / {Math.round(day.max)}° · {t('guideRainChance', { chance: day.rainChance })}</Txt>
        </Row>
      ))}
      <Txt weight="bold" color={colors.fieldDeep} style={{ marginTop: 6 }}>{t('guideClimate')}</Txt>
      {!advice.length ? <Txt>{t('guideMildForecast')}</Txt> : null}
      {advice.map(([day, key, tip, temp]) => (
        <View key={key} style={{ borderRadius: 10, backgroundColor: colors.fieldTint, padding: 10, gap: 3 }}>
          <Txt weight="bold" size={13}>{t(key, { date: dateLabel(day.date, lang), temp: temp == null ? '' : Math.round(temp) })}</Txt>
          <Txt>{tip}</Txt>
        </View>
      ))}
      <Txt muted size={12}>{t('weatherSource')} · {weatherProviders[data.forecastSource || data.source] || t('weather')}</Txt>
      <Button icon="weather-partly-cloudy" small variant="ghost" title={t('weather')}
        onPress={() => router.push({ pathname: '/weather', params: { lat: String(district.lat), lng: String(district.lng) } })}
        style={{ alignSelf: 'flex-start' }} />
    </GuideCard>
  );
}

function HistoricalMarket({ market, district, districtName, month }) {
  const { t, lang } = useI18n();
  const { districtName: nameMarket } = useApp();
  const months = market ? marketMonths(market, month) : [];
  const ranked = months.filter((item) => item.years >= 2).sort((a, b) => b.price - a.price);
  const fmt = (price) => new Intl.NumberFormat(lang === 'ur' ? 'ur-PK' : 'en-PK').format(price);
  return (
    <GuideCard icon="chart-timeline-variant" title={t('guideHistory')}>
      {!market ? <Txt>{t('guideNoHistory')}</Txt> : (
        <>
          <Txt weight="semibold">{t('guideHistoryMarket', { market: nameMarket(market.id) })}</Txt>
          {market.id !== district.id ? <Txt muted size={13}>{t('guideNearbyMarket', { district: districtName })}</Txt> : null}
          <Txt muted size={13}>{t('guideHistoryRange', { from: dateLabel(market.from, lang), through: dateLabel(market.through, lang) })}</Txt>
          {months.map((item) => (
            <Row key={item.month} between style={{ gap: 8, flexWrap: 'wrap' }}>
              <View>
                <Txt weight="bold">{MONTHS[lang][item.month - 1]}</Txt>
                <Txt muted size={12}>{t(item.years === 1 ? 'guideHistoryOneYear' : 'guideHistoryYears', { years: item.years })}</Txt>
              </View>
              <Txt weight="bold" num color={colors.fieldDeep}>{fmt(item.price)}</Txt>
            </Row>
          ))}
          {!months.length ? <Txt>{t('guideNoMonthHistory')}</Txt> : null}
          {months.length > 0 && ranked.length < 2 ? <Txt size={13}>{t('guideLimitedHistory')}</Txt> : null}
          {ranked.length > 1 && ranked[0].price > ranked[1].price ? <Txt size={13}>{t('guideHistoryHigh', { month: MONTHS[lang][ranked[0].month - 1] })}</Txt> : null}
          {market.trend ? <Txt size={13}>{t('guideHistoryTrend', { recent: fmt(market.trend[0]), prior: fmt(market.trend[1]) })}</Txt> : null}
          <Source entry={farmingSources.market} />
        </>
      )}
    </GuideCard>
  );
}

function CurrentListings({ crop, district }) {
  const { t, lang } = useI18n();
  const { data, loading, error, reload } = useLoader(() => api.get('/listings', { crop, district, limit: 50 }), []);
  const items = data?.items || [];
  const median = typicalOffer(items);
  const highestBid = Math.max(0, ...items.map((item) => Number(item.highestBid) || 0));
  const format = (price) => new Intl.NumberFormat(lang === 'ur' ? 'ur-PK' : 'en-PK').format(price);
  return (
    <GuideCard icon="storefront-outline" title={t('guideOffers')}>
      {loading ? <Loading /> : null}
      {!loading && error ? <><Txt>{t('guideOffersUnavailable')}</Txt><Button small title={t('retry')} variant="secondary" onPress={reload} style={{ alignSelf: 'flex-start' }} /></> : null}
      {!loading && !error && !items.length ? <Txt>{t('guideOffersEmpty')}</Txt> : null}
      {items.length && !error ? (
        <Txt>{t('guideOfferStats', { total: data.total, shown: items.length, bids: items.filter((item) => item.bidCount > 0).length })}</Txt>
      ) : null}
      {median !== null && !error ? <Txt muted>{t('guideOfferMedian', { price: format(median) })}</Txt> : null}
      {highestBid > 0 && !error ? <Txt muted>{t('guideTopBid', { price: format(highestBid) })}</Txt> : null}
      <Button small icon="storefront-outline" title={t('market')} variant="ghost"
        onPress={() => router.push({ pathname: '/market', params: { crop, district } })} style={{ alignSelf: 'flex-start' }} />
    </GuideCard>
  );
}

export default function FarmingGuidelines() {
  const { t, lang } = useI18n();
  const { user, cropOptions, cropName, districts, districtOptions, districtName } = useApp();
  const [crop, setCrop] = useState('wheat');
  const [chosenDistrict, selectDistrict] = useState(null);
  const [section, setSection] = useState('guideCalendar');
  const [soil, setSoil] = useState('guideSoilUntested');
  const district = districts.find((item) => item.id === (chosenDistrict ?? user?.district));
  const month = pakistanMonth();
  const guide = farmingGuidance[crop];
  const plan = farmingCalendar(crop, district);
  const forecast = district ? <Forecast key={district.id} district={district} guide={guide} districtName={districtName(district.id)} /> : null;
  const market = section === 'guideSelling' ? localMarket(farmingMarkets, crop, district, districts) : null;
  const harvestingNow = plan?.windows.some(({ harvest }) => monthInWindow(month, harvest));

  return (
    <Screen>
      <Stack.Screen options={{ title: t('farmingGuidelines') }} />
      <Card>
        <CropTile cropId={crop} name={cropName(crop)} height={150} style={{ marginBottom: 12 }} />
        <Row between style={{ gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          <Txt variant="title">{cropName(crop)}</Txt>
          <Badge label={t('guideCurrentMonth', { month: MONTHS[lang][month - 1] })} />
        </Row>
        <Row style={{ gap: 12, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Select label={t('crop')} options={cropOptions.filter(({ value }) => !!farmingGuidance[value])} value={crop} onChange={setCrop} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Select label={t('district')} options={districtOptions} value={district?.id || ''} onChange={(id) => { selectDistrict(id); setSoil('guideSoilUntested'); }} />
          </View>
        </Row>
        <Chips wrap value={section} options={sections.map((value) => ({ value, label: t(value) }))} onChange={setSection} />
      </Card>

      {section === 'guideCalendar' ? <PageColumns aside={forecast}><Calendar plan={plan} district={district} month={month} /></PageColumns> : null}
      {section === 'guideNutrition' ? <Nutrition guide={guide} soil={soil} onSoil={setSoil} /> : null}
      {section === 'guideDiseases' ? <Diseases guide={guide} /> : null}
      {section === 'guideWeather' ? forecast || <Card><Txt>{t('guideChooseDistrict')}</Txt></Card> : null}
      {section === 'guideSelling' ? (
        <PageColumns aside={district ? <CurrentListings key={`${crop}-${district.id}`} crop={crop} district={district.id} /> : null}>
          <GuideCard icon="scale-balance" title={t('guidePrepSale')}>
            <Txt>{pick(guide.sell, lang)}</Txt>
            {harvestingNow ? <Txt weight="semibold">{t('guideSaleHarvest')}</Txt> : null}
            <Txt muted size={13}>{t('guideNetPrice')}</Txt>
          </GuideCard>
          {district ? <HistoricalMarket market={market} district={district} districtName={districtName(district.id)} month={month} /> : <Card><Txt>{t('guideChooseDistrict')}</Txt></Card>}
        </PageColumns>
      ) : null}
    </Screen>
  );
}
