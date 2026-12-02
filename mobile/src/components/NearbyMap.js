/* Native map of nearby listings. The browser build uses NearbyMap.web.js. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';
import { router } from 'expo-router';
import { formatPKR, pick, useI18n } from '../i18n';
import { colors } from '../theme';
import { Button, Row, Txt } from './ui';
import { groupListingPoints, hasListingPoint } from '../data/listingLocations';

export default function NearbyMap({ center, radiusKm, items, ready, onSelectLocation }) {
  const { t, lang } = useI18n();
  const map = useRef(null);
  const camera = useRef(null);
  const [mapReady, setMapReady] = useState(false);
  const [selectedKey, setSelectedKey] = useState(null);
  const points = useMemo(() => groupListingPoints(items), [items]);
  const selected = points.find((point) => point.key === selectedKey);
  const delta = ((radiusKm ?? 100) / 111) * 2.4;
  const { lat, lng } = center;

  useEffect(() => {
    if (!mapReady) return;
    if (ready && points.length > 1) {
      map.current?.fitToCoordinates(points.map((point) => ({ latitude: point.lat, longitude: point.lng })),
        { edgePadding: { top: 150, bottom: 120, left: 35, right: 35 }, animated: false });
    } else {
      const target = points[0] || { lat, lng };
      map.current?.animateToRegion({ latitude: target.lat, longitude: target.lng,
        latitudeDelta: points.length ? 0.06 : delta, longitudeDelta: points.length ? 0.06 : delta }, 1);
    }
  }, [mapReady, ready, points, lat, lng, delta]);

  function showListing(listing) {
    setSelectedKey(`${listing.lat},${listing.lng}`);
    map.current?.animateToRegion({ latitude: listing.lat, longitude: listing.lng, latitudeDelta: 0.06, longitudeDelta: 0.06 }, 250);
  }

  return (
    <View style={StyleSheet.absoluteFill}>
      <MapView ref={map} style={StyleSheet.absoluteFill}
        initialRegion={{ latitude: lat, longitude: lng, latitudeDelta: delta, longitudeDelta: delta }}
        onMapReady={() => setMapReady(true)}
        onRegionChangeComplete={(region) => { camera.current = region; }} showsUserLocation>
        {radiusKm === null ? null : (
          <Circle center={{ latitude: lat, longitude: lng }} radius={radiusKm * 1000}
            strokeColor={colors.field} fillColor="rgba(29,106,58,0.08)" />
        )}
        {points.map((point) => (
          <Marker key={point.key} coordinate={{ latitude: point.lat, longitude: point.lng }}
            pinColor={selectedKey === point.key ? colors.amber : colors.field}
            title={point.items.length > 1 ? t('mapSharedLocation', { count: point.items.length }) : pick(point.items[0].cropName, lang)}
            onPress={() => setSelectedKey(point.key)} />
        ))}
      </MapView>
      <View style={styles.results}>
        <Row style={{ gap: 6, flexWrap: 'wrap' }}>
          <Button small variant="secondary" title={t('mapSearchArea')} disabled={!mapReady} onPress={() => {
            setSelectedKey(null);
            const { latitude, longitude } = camera.current || { latitude: lat, longitude: lng };
            onSelectLocation({ lat: latitude, lng: longitude });
          }} />
          {selected ? <Button small variant="secondary" title={t('mapAllListings')} onPress={() => setSelectedKey(null)} /> : null}
        </Row>
        {ready && !points.length ? <Txt muted size={13}>{t('mapNoLocations')}</Txt> : null}
        <FlatList horizontal style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}
          data={selected?.items || items} keyExtractor={(listing) => listing.id} renderItem={({ item }) => (
            <View style={styles.listing}>
              <Txt weight="bold" numberOfLines={1}>{pick(item.cropName, lang)} · {item.quantity} {t('maund')}</Txt>
              <Txt numberOfLines={1}>{t('rs')} {formatPKR(item.askingPrice)} / {t('maund')}</Txt>
              {item.farmer?.name ? <Txt muted numberOfLines={1}>{item.farmer.name}</Txt> : null}
              <Row style={{ gap: 6, flexWrap: 'wrap' }}>
                <Button small variant="secondary" title={t('viewListing')} onPress={() => router.push(`/listing/${item.id}`)} />
                {hasListingPoint(item) ? (
                  <Button small variant="secondary" title={t('mapShowListing')} onPress={() => showListing(item)} />
                ) : <Txt size={12} muted>{t('mapListingUnavailable')}</Txt>}
              </Row>
            </View>
          )} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  results: { position: 'absolute', bottom: 12, left: 10, right: 10, gap: 6 },
  listing: { width: 230, backgroundColor: colors.slip, borderRadius: 10, padding: 10, gap: 3 },
});

export const OVERLAY_PANEL = true;
