/* Native map of nearby listings (react-native-maps). The browser build uses NearbyMap.web.js instead. */
import { StyleSheet, View } from 'react-native';
import MapView, { Callout, Circle, Marker } from 'react-native-maps';
import { router } from 'expo-router';
import { formatPKR, pick, useI18n } from '../i18n';
import { colors } from '../theme';
import { Txt } from './ui';

export default function NearbyMap({ center, radiusKm, items }) {
  const { t, lang } = useI18n();
  const delta = (radiusKm / 111) * 2.4;
  return (
    <MapView
      style={StyleSheet.absoluteFill}
      region={{ latitude: center.lat, longitude: center.lng, latitudeDelta: delta, longitudeDelta: delta }}
      showsUserLocation
    >
      <Circle center={{ latitude: center.lat, longitude: center.lng }} radius={radiusKm * 1000} strokeColor={colors.field} fillColor="rgba(29,106,58,0.08)" />
      {items.map((l) => (
        <Marker key={l.id} coordinate={{ latitude: l.lat, longitude: l.lng }} pinColor={colors.field}>
          <Callout onPress={() => router.push(`/listing/${l.id}`)}>
            <View style={{ minWidth: 170, padding: 4 }}>
              <Txt weight="bold">{pick(l.cropName, lang)} · {l.quantity} {t('maund')}</Txt>
              <Txt>{t('rs')} {formatPKR(l.askingPrice)} / {t('maund')}</Txt>
              <Txt muted size={12}>{l.farmer?.name} · {l.distanceKm} {t('km')}</Txt>
              <Txt size={12} color={colors.field} weight="semibold">{t('viewListing')} ›</Txt>
            </View>
          </Callout>
        </Marker>
      ))}
    </MapView>
  );
}

// The native map sits behind the floating filter panel.
export const OVERLAY_PANEL = true;
