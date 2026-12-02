import { useState } from 'react';
import { Linking, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { notify } from '../dialogs';
import { useLoader } from '../hooks';
import { pick, useI18n } from '../i18n';
import { colors } from '../theme';
import { Button, Card, ErrorBox, Icon, Input, PageColumns, Row, Screen, Segmented, Select, Txt } from '../components/ui';
import CropTile from '../components/CropTile';
import { parseWeight, sellingValue } from '../data/priceQuantity';

const unavailable = {
  unsupported_crop: 'priceUnsupported',
  unknown_variant: 'priceVariantUnavailable',
  no_recent_report: 'priceNoRecentQuote',
  source_unavailable: 'priceSourceUnavailable',
};

function Quote({ quote, weight, canSell }) {
  const { t, lang } = useI18n();
  const { districtName } = useApp();
  const locale = lang === 'ur' ? 'ur-PK' : 'en-PK';
  const fmt = (value, places = 2) => new Intl.NumberFormat(locale, { maximumFractionDigits: places }).format(value);
  const date = (day) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Karachi' })
    .format(new Date(`${day}T00:00:00+05:00`));
  const money = (value) => `${t('rs')} ${fmt(value)}`;
  if (quote.kind === 'unavailable') {
    return (
      <Card tone="tint">
        <Txt variant="heading">{t('priceUnavailable')}</Txt>
        <Txt style={{ marginTop: 8 }}>{t(unavailable[quote.reason] || 'priceUnavailable')}</Txt>
      </Card>
    );
  }

  const hasRate = Number.isFinite(quote.pricePerMaund);
  const hasRange = Number.isFinite(quote.low) && Number.isFinite(quote.high);
  const total = sellingValue(quote.pricePerMaund, weight);
  const totalLow = sellingValue(quote.low, weight);
  const totalHigh = sellingValue(quote.high, weight);
  return (
    <Card tone="tint">
      <Txt size={14} weight="semibold" muted>{t('priceReportedMarket')}</Txt>
      <Txt variant="heading" style={{ marginTop: 4 }}>{pick(quote.commodity, lang)}</Txt>
      <Txt size={15} weight="semibold">{pick(quote.market, lang)} · {date(quote.date)}</Txt>
      {quote.nearby && !quote.marketRequested ? (
        <Txt muted size={13}>{t('priceNearbyReference', { district: districtName(quote.input.district) })}</Txt>
      ) : null}
      <Txt variant="title" num size={hasRate ? 39 : 26} color={colors.fieldDeep} style={{ marginTop: 16 }}>
        {hasRate ? money(quote.pricePerMaund) : `${money(quote.low)} – ${fmt(quote.high)}`}
      </Txt>
      <Txt muted>{hasRate ? t('priceReportedPerMaund') : t('priceRangePerMaund')}</Txt>
      {hasRate ? <Txt size={14} muted>{money(quote.pricePerKg)} {t('pricePerKgLabel')}</Txt> : null}
      {hasRange && hasRate ? <Txt size={14} muted>{t('priceReportedRange', { low: fmt(quote.low), high: fmt(quote.high) })}</Txt> : null}

      <View style={{ borderTopWidth: 1, borderTopColor: colors.rule, paddingTop: 16, marginTop: 16, gap: 6 }}>
        <Txt weight="semibold">{t('priceTotalWeight')}</Txt>
        {weight ? (
          <>
            <Txt>{t('priceWeightSummary', { maunds: fmt(weight.maunds, 8), kg: fmt(weight.kg, 8) })}</Txt>
            <Txt weight="semibold" style={{ marginTop: 6 }}>{t(hasRate ? 'priceEstimatedTotal' : 'priceEstimatedTotalRange')}</Txt>
            <Txt num variant="title" color={colors.fieldDeep}>{hasRate ? money(total) : `${money(totalLow)} – ${fmt(totalHigh)}`}</Txt>
            {hasRange && hasRate ? <Txt muted size={13}>{t('priceTotalRangeNote', { low: fmt(totalLow), high: fmt(totalHigh) })}</Txt> : null}
          </>
        ) : <Txt muted>{t('priceInvalidWeight')}</Txt>}
      </View>
      <Row style={{ gap: 6, marginTop: 14, alignItems: 'flex-start' }}>
        <Icon name="information-outline" size={16} color={colors.inkSoft} />
        <Txt muted size={13} style={{ flex: 1 }}>{t('priceSaleDisclaimer')}</Txt>
      </Row>
      {quote.sourceUrl ? (
        <Txt size={13} color={colors.fieldDeep} weight="semibold" accessibilityRole="link" style={{ marginTop: 10, textDecorationLine: 'underline' }}
          onPress={() => Linking.openURL(quote.sourceUrl).catch(() => notify(t('error'), t('sourceLinkUnavailable')))}>
          {t('priceAmisSource')}
        </Txt>
      ) : null}
      {canSell && weight && hasRate ? (
        <Button
          icon="plus"
          title={t('sellCrop')}
          variant="tonal"
          onPress={() => router.push({ pathname: '/listing/new', params: {
            crop: quote.input.crop, grade: quote.input.grade, district: quote.input.district,
            quantity: String(weight.maunds), price: String(quote.pricePerMaund),
          } })}
          style={{ marginTop: 14 }}
        />
      ) : null}
    </Card>
  );
}

export default function CropPrice() {
  const { t, lang } = useI18n();
  const params = useLocalSearchParams();
  const { user, cropOptions, districtOptions, cropName } = useApp();
  const { data: options } = useLoader(() => api.get('/price/options'), []);
  const [crop, setCrop] = useState(String(params.crop || 'wheat'));
  const [selectedDistrict, setDistrict] = useState(typeof params.district === 'string' ? params.district : null);
  const [market, setMarket] = useState('');
  const [variant, setVariant] = useState('');
  const [quantity, setQuantity] = useState(String(params.quantity ?? ''));
  const [unit, setUnit] = useState(params.quantityUnit === 'kg' ? 'kg' : 'maund');
  const [response, setResponse] = useState(null);
  const [busy, setBusy] = useState(false);

  const district = selectedDistrict ?? user?.district ?? 'attock';
  const varieties = options?.variants?.[crop] || [];
  const chosenVariant = variant || varieties[0]?.key || '';
  const selection = JSON.stringify([crop, district, market, variant]);
  const active = response?.selection === selection ? response : null;
  const weight = parseWeight(quantity, unit);

  function changeUnit(next) {
    if (next === unit) return;
    if (weight) {
      const converted = next === 'kg' ? weight.kg : weight.maunds;
      setQuantity(new Intl.NumberFormat('en-US', { useGrouping: false, maximumSignificantDigits: 15 }).format(converted));
    }
    setUnit(next);
  }

  async function checkPrice() {
    if (!weight || busy) return;
    setBusy(true);
    setResponse(null);
    try {
      const quote = await api.post('/price/predict', {
        crop, district, market: market || undefined, variant: variant || undefined,
        grade: ['A', 'B', 'C'].includes(params.grade) ? params.grade : 'B',
        quantity: weight.value, quantityUnit: unit,
      });
      if (!['reported_market', 'market_range', 'unavailable'].includes(quote.kind)) {
        setResponse({ selection, quote: { kind: 'unavailable', reason: 'source_unavailable' } });
      } else {
        setResponse({ selection, quote });
      }
    } catch (error) {
      setResponse({ selection, error });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: t('checkPrice') }} />
      <PageColumns aside={active?.quote ? <Quote quote={active.quote} weight={weight} canSell={user?.role === 'farmer'} /> : null}>
        <Card>
          <CropTile cropId={crop} name={cropName(crop)} height={140} style={{ marginBottom: 16 }} />
          <Row style={{ gap: 12, alignItems: 'flex-start' }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Select label={t('crop')} value={crop} options={cropOptions} onChange={(value) => { setCrop(value); setVariant(''); }} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Select label={t('district')} value={district} options={districtOptions} onChange={(value) => { setDistrict(value); setMarket(''); }} />
            </View>
          </Row>
          {varieties.length > 1 ? (
            <Select label={t('priceVariety')} value={chosenVariant} onChange={setVariant}
              options={varieties.map((item) => ({ value: item.key, label: pick(item.name, lang) }))} />
          ) : null}
          <Select label={t('priceMarketDistrict')} value={market}
            options={[{ value: '', label: t('priceNearbyAuto') }, ...districtOptions]} onChange={setMarket} />
          <Txt weight="bold" size={14} style={{ marginBottom: 7 }}>{t('priceQuantityUnit')}</Txt>
          <Segmented value={unit} onChange={changeUnit}
            options={[{ value: 'maund', label: t('maund') }, { value: 'kg', label: t('priceKilograms') }]}
            style={{ marginBottom: 16 }} />
          <Input label={t('priceQuantityInput', { unit: t(unit === 'kg' ? 'priceKgUnit' : 'maund') })}
            value={quantity} onChangeText={setQuantity} keyboardType="decimal-pad"
            hint={t('priceConversion')} error={quantity && !weight ? t('priceInvalidWeight') : undefined} />
          <Button icon="chart-line" title={t('priceCheckMarket')} onPress={checkPrice} disabled={!weight} loading={busy} />
        </Card>
        <ErrorBox error={active?.error} />
      </PageColumns>
    </Screen>
  );
}
