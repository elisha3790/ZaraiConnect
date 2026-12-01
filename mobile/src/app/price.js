/* ML fair-price prediction (XGBoost / Random Forest on mandi price history). */
import { useState } from 'react';
import { View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { MONTHS, useI18n } from '../i18n';
import { colors } from '../theme';
import { Button, Card, Chips, ErrorBox, Icon, Input, PageColumns, Price, Row, Screen, Segmented, Select, Txt } from '../components/ui';
import CropTile from '../components/CropTile';
import RateRuler from '../components/RateRuler';

export default function Price_() {
  const { t, lang } = useI18n();
  const params = useLocalSearchParams();
  const { user, cropOptions, districtOptions, cropName, districtName } = useApp();
  const [crop, setCrop] = useState(params.crop || 'wheat');
  const [district, setDistrict] = useState(params.district || user?.district || 'attock');
  const [grade, setGrade] = useState(params.grade || 'B');
  const [quantity, setQuantity] = useState(params.quantity || '100');
  const [month, setMonth] = useState(Number(params.month) || new Date().getMonth() + 1);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function predict() {
    setBusy(true);
    setError(null);
    try {
      const requestedQuantity = Number(quantity) || 100;
      const prediction = await api.post('/price/predict', { crop, district, grade, quantity: requestedQuantity, month });
      setResult({ ...prediction, requestedQuantity });
    } catch (e) {
      setError(e);
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  const estimate = result ? (
        <Card tone="tint">
          <Txt size={14} weight="semibold" muted>{t('fairPrice')} · {cropName(result.input.crop)} · {districtName(result.input.district)}</Txt>
          <View style={{ marginTop: 4 }}>
            <Price value={result.predicted} size={60} color={colors.fieldDeep} />
          </View>
          <Txt muted style={{ marginBottom: 18 }}>{t('perMaund')}</Txt>
          <RateRuler low={result.low} high={result.high} predicted={result.predicted} value={result.predicted} valueLabel={t('fairPrice')} />
          {result.market_used && result.market_used !== result.input.district ? (
            <Txt muted size={13} style={{ marginTop: 12 }}>
              {t('priceMarketFallback', { market: districtName(result.market_used), district: districtName(result.input.district) })}
            </Txt>
          ) : null}
          <Row style={{ gap: 6, marginTop: 14, alignItems: 'flex-start' }}>
            <Icon name="information-outline" size={16} color={colors.inkSoft} />
            <Txt muted size={12} style={{ flex: 1 }}>
              {t('priceModelNote', { model: result.model })}
              {result.data_source === 'synthetic' ? ' · demo data' : null}
              {result.data_source === 'real' ? ` · ${t('priceSourceNote')}` : null}
            </Txt>
          </Row>
          {user?.role === 'farmer' ? (
            <Button
              icon="plus"
              title={t('sellCrop')}
              variant="tonal"
              onPress={() => router.push({ pathname: '/listing/new', params: { crop: result.input.crop, grade: result.input.grade, district: result.input.district, quantity: String(result.requestedQuantity), price: String(result.predicted) } })}
              style={{ marginTop: 14 }}
            />
          ) : null}
        </Card>
  ) : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: t('checkPrice') }} />
      <PageColumns aside={estimate}>
        <Card>
          <CropTile cropId={crop} name={cropName(crop)} height={140} style={{ marginBottom: 16 }} />
          <Row style={{ gap: 12, alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Select label={t('crop')} value={crop} options={cropOptions} onChange={setCrop} />
            </View>
            <View style={{ flex: 1 }}>
              <Select label={t('district')} value={district} options={districtOptions} onChange={setDistrict} />
            </View>
          </Row>
          <Txt weight="bold" size={14} style={{ marginBottom: 7 }}>{t('grade')}</Txt>
          <Segmented value={grade} onChange={setGrade} options={['A', 'B', 'C'].map((g) => ({ value: g, label: g }))} style={{ marginBottom: 16 }} />
          <Input label={t('quantity')} value={String(quantity)} onChangeText={setQuantity} keyboardType="numeric" />
          <Txt weight="bold" size={14} style={{ marginBottom: 7 }}>{t('month')}</Txt>
          <Chips value={month} onChange={setMonth} options={MONTHS[lang].map((m, i) => ({ value: i + 1, label: m }))} style={{ marginBottom: 20 }} />
          <Button icon="chart-line" title={t('predictPrice')} onPress={predict} loading={busy} />
        </Card>
        <ErrorBox error={error} />
      </PageColumns>
    </Screen>
  );
}
