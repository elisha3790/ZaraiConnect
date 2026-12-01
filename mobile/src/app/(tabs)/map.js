/* Map-based crop discovery: active listings near the user (MongoDB $geoNear on the backend). */
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { getPosition } from '../../hooks';
import { useI18n } from '../../i18n';
import { colors, radius } from '../../theme';
import { Chips, ErrorBox, Icon, Loading, Row, Select, Txt } from '../../components/ui';
import NearbyMap, { OVERLAY_PANEL } from '../../components/NearbyMap';

const RADII = [25, 50, 100, 250];
const DEFAULT_CENTER = { lat: 33.7667, lng: 72.3667 };

export default function CropMap() {
  const { t } = useI18n();
  const { user, districtCoords, cropOptions } = useApp();
  const [position, setPosition] = useState(null);
  const [radiusKm, setRadiusKm] = useState(100);
  const [crop, setCrop] = useState('');
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const { lat, lng } = position || user?.location || districtCoords(user?.district) || DEFAULT_CENTER;

  useEffect(() => {
    let active = true;
    getPosition().then((pos) => {
      if (active && pos) setPosition(pos);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    api
      .get('/listings/nearby', { lat, lng, radiusKm, crop })
      .then((r) => {
        if (!active) return;
        setItems(r.items);
        setError(null);
      })
      .catch((err) => { if (active) setError(err); });
    return () => { active = false; };
  }, [lat, lng, radiusKm, crop]);

  const panel = (
    <View style={[styles.panel, OVERLAY_PANEL && styles.floating]}>
      <Select label={t('crop')} value={crop} onChange={setCrop} options={[{ value: '', label: t('anyCrop') }, ...cropOptions]} />
      <Chips value={radiusKm} onChange={setRadiusKm} options={RADII.map((r) => ({ value: r, label: `${r} ${t('km')}` }))} />
      {items ? (
        <Row style={{ gap: 6, marginTop: 10 }}>
          <Icon name="map-marker-radius-outline" size={18} color={colors.field} />
          <Txt size={14} weight="semibold"><Txt num weight="bold" size={16}>{items.length}</Txt> {t('listings')}</Txt>
        </Row>
      ) : null}
      <ErrorBox error={error} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      {OVERLAY_PANEL ? null : panel}
      {OVERLAY_PANEL || items ? <NearbyMap center={{ lat, lng }} radiusKm={radiusKm} items={items || []} /> : null}
      {!items && !error ? <Loading inline /> : null}
      {OVERLAY_PANEL ? panel : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.slip, padding: 16, paddingBottom: 12, borderBottomWidth: 1, borderColor: colors.rule },
  floating: { position: 'absolute', top: 10, left: 10, right: 10, borderRadius: radius.lg, borderWidth: 1 },
});
