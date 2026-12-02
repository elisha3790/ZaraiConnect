import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { api, toForm } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { pickImages } from '../../hooks';
import { getMapPosition, hasListingPoint } from '../../data/listingLocations';
import { formatPKR, pick, useI18n } from '../../i18n';
import { radius } from '../../theme';
import { Button, Card, Input, PageColumns, Screen, Segmented, Select, Txt } from '../../components/ui';
import PhotoSlot from '../../components/PhotoSlot';
import { notify } from '../../dialogs';

export default function NewListing() {
  const { t, lang } = useI18n();
  const params = useLocalSearchParams();
  const { user, cropOptions, districtOptions } = useApp();
  const [crop, setCrop] = useState(params.crop || 'wheat');
  const [grade, setGrade] = useState(params.grade || 'B');
  const [quantity, setQuantity] = useState(params.quantity || '');
  const [price, setPrice] = useState(params.price || '');
  const [district, setDistrict] = useState(params.district || user?.district || 'attock');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState([]);
  const [gps, setGps] = useState({ lat: '', lng: '' });
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsError, setGpsError] = useState(false);
  const [suggestion, setSuggestion] = useState(null);
  const [checkingPrice, setCheckingPrice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});

  async function suggest() {
    if (checkingPrice) return;
    setCheckingPrice(true);
    try {
      const r = await api.post('/price/predict', { crop, grade, district, quantity: 1 });
      if (!['reported_market', 'market_range'].includes(r.kind)) {
        notify(t('priceUnavailable'), t('priceNoRecentQuote'));
        return;
      }
      setSuggestion(r);
    } catch (e) {
      notify(t('error'), e.message);
    } finally {
      setCheckingPrice(false);
    }
  }

  async function addPhotos(camera) {
    const assets = await pickImages({ camera, multiple: true });
    setPhotos((p) => [...p, ...assets].slice(0, 6));
  }

  async function publish() {
    const lat = gps.lat.trim();
    const lng = gps.lng.trim();
    const number = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
    if ((lat || lng) && (!number.test(lat) || !number.test(lng)
      || !hasListingPoint({ lat: Number(lat), lng: Number(lng) }))) {
      setErrors({ lat: t('listingCoordinatesInvalid') });
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      const fields = { crop, grade, quantity, askingPrice: price, district, description, lat: lat || undefined, lng: lng || undefined };
      const r = await api.upload('/listings', toForm(fields, { images: photos }));
      notify('✓', t('listingCreated'));
      router.replace(`/listing/${r.listing.id}`);
    } catch (e) {
      const shown = ['crop', 'grade', 'quantity', 'askingPrice', 'district', 'lat', 'lng'];
      if (e.details) setErrors(Object.fromEntries(e.details.map((d) => [d.field, d.message])));
      // Errors for fields without an error slot (description, photos) would otherwise be invisible.
      if (!e.details || e.details.some((d) => !shown.includes(d.field))) notify(t('error'), e.message);
    } finally {
      setBusy(false);
    }
  }

  async function locatePickup() {
    setGpsBusy(true);
    setGpsError(false);
    const point = await getMapPosition();
    if (point && hasListingPoint(point)) {
      setGps({ lat: String(point.lat), lng: String(point.lng) });
      setErrors((current) => ({ ...current, lat: undefined, lng: undefined }));
    } else {
      setGpsError(true);
    }
    setGpsBusy(false);
  }

  const quote = suggestion?.input.crop === crop && suggestion.input.district === district ? suggestion : null;
  const attachments = (
    <>
      <Card tone={quote ? 'default' : 'tint'} style={{ marginBottom: 16 }}>
        {quote ? (
          <View style={{ gap: 10 }}>
            <Txt weight="bold">{t('priceReportedMarket')}</Txt>
            <Txt size={13} muted>{pick(quote.commodity, lang)} · {pick(quote.market, lang)} · {quote.date}</Txt>
            {quote.pricePerMaund !== null ? <Txt>{formatPKR(quote.pricePerMaund)} · {t('perMaund')}</Txt> : null}
            {quote.low !== null && quote.high !== null ? (
              <Txt size={13} muted>{t('priceReportedRange', { low: quote.low, high: quote.high })}</Txt>
            ) : null}
            {quote.pricePerMaund !== null ? (
              <Button small variant="tonal" icon="check" title={t('useThisPrice')} onPress={() => setPrice(String(quote.pricePerMaund))} style={{ alignSelf: 'flex-start' }} />
            ) : null}
          </View>
        ) : (
          <Button small icon="chart-line" title={t('suggestPrice')} variant="secondary" onPress={suggest} loading={checkingPrice} style={{ alignSelf: 'flex-start' }} />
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
          <Txt weight="bold">{t('listingPickupLocation')}</Txt>
          <Txt muted size={13} style={{ marginBottom: 8 }}>{t('listingPickupHelp')}</Txt>
          <Button small variant="secondary" icon="crosshairs-gps" title={t('useMyLocation')} onPress={locatePickup}
            loading={gpsBusy} disabled={gpsBusy} style={{ alignSelf: 'flex-start', marginBottom: 8 }} />
          {gpsError ? <Txt muted size={13}>{t('listingGpsUnavailable')}</Txt> : null}
          <Input label={t('listingLatitude')} value={gps.lat} onChangeText={(lat) => setGps((point) => ({ ...point, lat }))} error={errors.lat} />
          <Input label={t('listingLongitude')} value={gps.lng} onChangeText={(lng) => setGps((point) => ({ ...point, lng }))} error={errors.lng} />
          <Input label={t('description')} value={description} onChangeText={setDescription} multiline />
        </Card>
      </PageColumns>
    </Screen>
  );
}
