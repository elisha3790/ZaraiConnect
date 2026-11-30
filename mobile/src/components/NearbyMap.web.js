/* Browser version of the nearby-crops view: react-native-maps has no web support, so show a distance-sorted list. */
import { ScrollView } from 'react-native';
import ListingCard from './ListingCard';
import { Empty, useColumn } from './ui';
import { useI18n } from '../i18n';

export default function NearbyMap({ items }) {
  const { t } = useI18n();
  const column = useColumn();
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={column}>
      {items.length ? items.map((l) => <ListingCard key={l.id} listing={l} />) : <Empty text={t('noListings')} icon="map-marker-off-outline" />}
    </ScrollView>
  );
}

// On the web the filter panel sits above the list instead of floating over a map.
export const OVERLAY_PANEL = false;
