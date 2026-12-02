/* Map-based crop discovery: active listings near the user (MongoDB $geoNear on the backend). */
import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';
import { api } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { getPosition } from '../../hooks';
import { getMapPosition } from '../../data/listingLocations';
import { useI18n } from '../../i18n';
import { colors, radius } from '../../theme';
import { Button, Chips, ErrorBox, Icon, Loading, Row, Select, Txt } from '../../components/ui';
import NearbyMap, { OVERLAY_PANEL } from '../../components/NearbyMap';

const RADII = [25, 50, 100, 250];
const DEFAULT_CENTER = { lat: 33.7667, lng: 72.3667 };
const EMPTY_ITEMS = [];

export default function CropMap() {
  const { t } = useI18n();
  const { user, districtCoords, cropOptions } = useApp();
  const [position, setPosition] = useState(null);
  const [selectedArea, setSelectedArea] = useState(null);
  const [locationBusy, setLocationBusy] = useState(false);
  const [locationDenied, setLocationDenied] = useState(false);
  const [radiusKm, setRadiusKm] = useState(null);
  const [crop, setCrop] = useState('');
  const [result, setResult] = useState(null);
  const [retryCount, setRetryCount] = useState(0);
  const { lat, lng } = selectedArea || position || user?.location || districtCoords(user?.district) || DEFAULT_CENTER;
  const countKey = JSON.stringify([radiusKm === null ? null : [lat, lng], radiusKm, crop, retryCount]);
  const items = result?.key === countKey ? result.items : null;
  const error = result?.key === countKey ? result.error : null;

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;
    getPosition().then((pos) => {
      if (active && pos) setPosition(pos);
    });
    return () => { active = false; };
  }, []);

  useFocusEffect(useCallback(() => {
    let active = true;
    async function loadListings() {
      const all = new Map();
      let page = 1;
      try {
        while (active) {
          const { items, hasMore } = await api.get('/listings/nearby', {
            ...(radiusKm === null ? { scope: 'all' } : { lat, lng, radiusKm }), crop, page,
          });
          if (!active) return;
          for (const item of items) all.set(item.id, item);
          if (!hasMore) {
            setResult({ key: countKey, items: [...all.values()] });
            return;
          }
          page += 1;
        }
      } catch (err) {
        if (active) setResult({ key: countKey, error: err });
      }
    }
    loadListings();
    return () => { active = false; };
  }, [lat, lng, radiusKm, crop, countKey]));

  async function locate() {
    setLocationBusy(true);
    setLocationDenied(false);
    try {
      const location = await getMapPosition();
      if (location) {
        setPosition(location);
        setSelectedArea(null);
        setRadiusKm((current) => current ?? 100);
      } else {
        setLocationDenied(true);
      }
    } catch {
      setLocationDenied(true);
    } finally {
      setLocationBusy(false);
    }
  }

  function selectArea(location) {
    setSelectedArea(location);
    setRadiusKm((current) => current ?? 100);
  }

  const panel = (
    <View style={[styles.panel, OVERLAY_PANEL && styles.floating]}>
      <Select label={t('crop')} value={crop} onChange={setCrop} options={[{ value: '', label: t('anyCrop') }, ...cropOptions]} />
      <Chips value={radiusKm} onChange={setRadiusKm} options={[
        { value: null, label: t('mapAllLocations') }, ...RADII.map((r) => ({ value: r, label: `${r} ${t('km')}` })),
      ]} />
      {!OVERLAY_PANEL ? (
        <Button icon="crosshairs-gps" title={t('mapUseLocation')} onPress={locate} variant="secondary" loading={locationBusy}
          disabled={locationBusy} style={{ alignSelf: 'flex-start', marginTop: 8 }} />
      ) : null}
      {locationDenied ? <Txt muted size={13} accessibilityLiveRegion="polite">{t('mapLocationUnavailable')}</Txt> : null}
      {items ? (
        <Row style={{ gap: 6, marginTop: 10 }}>
          <Icon name="map-marker-radius-outline" size={18} color={colors.field} />
          <Txt size={14} weight="semibold"><Txt num weight="bold" size={16}>{items.length}</Txt> {t('listings')}</Txt>
        </Row>
      ) : null}
      <ErrorBox error={error} onRetry={() => setRetryCount((count) => count + 1)} />
      {!items && !error ? <Loading inline /> : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      {OVERLAY_PANEL ? null : panel}
      <NearbyMap center={{ lat, lng }} userPosition={position} radiusKm={radiusKm} items={items || EMPTY_ITEMS}
        ready={Boolean(items)} onSelectLocation={selectArea} />
      {OVERLAY_PANEL ? panel : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.slip, padding: 16, paddingBottom: 12, borderBottomWidth: 1, borderColor: colors.rule },
  floating: { position: 'absolute', top: 10, left: 10, right: 10, borderRadius: radius.lg, borderWidth: 1 },
});
