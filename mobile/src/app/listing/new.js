import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { api, toForm } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { getPosition, pickImages } from '../../hooks';
import { formatPKR, useI18n } from '../../i18n';
import { radius } from '../../theme';
import { Button, Card, Input, PageColumns, Row, Screen, Segmented, Select, Txt } from '../../components/ui';
import PhotoSlot from '../../components/PhotoSlot';
import RateRuler, { RulerVerdict } from '../../components/RateRuler';
import { notify } from '../../dialogs';

export default function NewListing() {
  const { t } = useI18n();
  const params = useLocalSearchParams();
  const { user, cropOptions, districtOptions, districtName } = useApp();
  const [crop, setCrop] = useState(params.crop || 'wheat');
  const [grade, setGrade] = useState(params.grade || 'B');
  const [quantity, setQuantity] = useState(params.quantity || '');
  const [price, setPrice] = useState(params.price || '');
  const [district, setDistrict] = useState(params.district || user?.district || 'attock');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState([]);
  const [gps, setGps] = useState(null);
  const [suggestion, setSuggestion] = useState(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});

  async function suggest() {
    try {
      const r = await api.post('/price/predict', { crop, grade, district, quantity: Number(quantity) || 100 });
      setSuggestion(r);
    } catch (e) {
      notify(t('error'), e.message);
    }
  }

  async function addPhotos(camera) {
    const assets = await pickImages({ camera, multiple: true });
    setPhotos((p) => [...p, ...assets].slice(0, 6));
  }

  async function publish() {
    setBusy(true);
    setErrors({});
    try {
      const fields = { crop, grade, quantity, askingPrice: price, district, description, lat: gps?.lat, lng: gps?.lng };
      const r = await api.upload('/listings', toForm(fields, { images: photos }));
      notify('✓', t('listingCreated'));
      router.replace(`/listing/${r.listing.id}`);
    } catch (e) {
      if (e.details) setErrors(Object.fromEntries(e.details.map((d) => [d.field, d.message])));
      else notify(t('error'), e.message);
    } finally {
      setBusy(false);
    }
  }

  const priceNum = Number(price);
  const attachments = (
    <>
      <Card tone={suggestion ? 'default' : 'tint'} style={{ marginBottom: 16 }}>
        {suggestion ? (
          <View style={{ gap: 10 }}>
            <RateRuler low={suggestion.low} high={suggestion.high} predicted={suggestion.predicted} value={priceNum > 0 ? priceNum : suggestion.predicted} valueLabel={t('rulerAsk')} animate={false} />
            <Row between style={{ gap: 8 }}>
              <RulerVerdict low={suggestion.low} high={suggestion.high} value={priceNum > 0 ? priceNum : suggestion.predicted} />
              <Txt size={13} muted>{t('fairPrice')}: <Txt num weight="bold" size={15}>{formatPKR(suggestion.predicted)}</Txt></Txt>
            </Row>
            {suggestion.market_used && suggestion.market_used !== suggestion.input.district ? (
              <Txt size={13} muted>{t('priceMarketFallback', { market: districtName(suggestion.market_used), district: districtName(suggestion.input.district) })}</Txt>
            ) : null}
            <Button small variant="tonal" icon="check" title={t('useThisPrice')} onPress={() => setPrice(String(suggestion.predicted))} style={{ alignSelf: 'flex-start' }} />
          </View>
        ) : (
          <Button small icon="chart-line" title={t('suggestPrice')} variant="secondary" onPress={suggest} style={{ alignSelf: 'flex-start' }} />
        )}
      </Card>
      <Card>
      <Txt variant="heading" style={{ marginBottom: 12 }}>{t('photos')}</Txt>
      <ScrollView horizontal style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
        {photos.map((p, i) => (
          <Pressable key={p.uri} onLongPress={() => setPhotos(photos.filter((_, j) => j !== i))}>
            <Image source={{ uri: p.uri }} style={{ width: 88, height: 88, borderRadius: radius.md }} />
          </Pressable>
        ))}
        {photos.length < 6 ? (
          <>
            <PhotoSlot icon="camera-outline" label={t('camera')} onPress={() => addPhotos(true)} />
            <PhotoSlot icon="image-multiple-outline" label={t('gallery')} onPress={() => addPhotos(false)} />
          </>
        ) : null}
      </ScrollView>
      </Card>
      <Button icon="upload" title={t('publish')} onPress={publish} loading={busy} disabled={!quantity || !price} />
    </>
  );
  return (
    <Screen>
      <Stack.Screen options={{ title: t('createListing') }} />
      <PageColumns aside={attachments}>
        <Card>
          <Select label={t('crop')} value={crop} options={cropOptions} onChange={(c) => { setCrop(c); setSuggestion(null); }} error={errors.crop} />
          <Txt weight="bold" size={14} style={{ marginBottom: 7 }}>{t('grade')}</Txt>
          <Segmented value={grade} onChange={(g) => { setGrade(g); setSuggestion(null); }} options={['A', 'B', 'C'].map((g) => ({ value: g, label: g }))} style={{ marginBottom: 16 }} />
          <Input label={t('quantity')} value={String(quantity)} onChangeText={setQuantity} keyboardType="numeric" error={errors.quantity} />
          <Input label={t('askingPrice')} value={String(price)} onChangeText={setPrice} keyboardType="numeric" error={errors.askingPrice} prefix={t('rs')} />
          <Select label={t('district')} value={district} options={districtOptions} onChange={(d) => { setDistrict(d); setSuggestion(null); }} error={errors.district} />
          <Row style={{ marginBottom: 16 }}>
            <Button small variant={gps ? 'tonal' : 'secondary'} icon={gps ? 'check' : 'crosshairs-gps'} title={gps ? t('locationSet') : t('useMyLocation')} onPress={async () => setGps(await getPosition())} />
          </Row>
          <Input label={t('description')} value={description} onChangeText={setDescription} multiline />
        </Card>
      </PageColumns>
    </Screen>
  );
}
