/* Browser version of the nearby-crops view: react-native-maps has no web support, so show a distance-sorted list. */
import { ScrollView, View } from 'react-native';
import ListingCard from './ListingCard';
import { Empty, Row, useColumn, useIsWide } from './ui';
import { useI18n } from '../i18n';

export default function NearbyMap({ items }) {
  const { t } = useI18n();
  const column = useColumn();
  const wide = useIsWide();
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={column}>
      {items.length ? (
        <Row style={{ flexWrap: 'wrap', alignItems: 'stretch', marginHorizontal: -5 }}>
          {items.map((listing) => (
            <View key={listing.id} style={{ width: wide ? '50%' : '100%', paddingHorizontal: 5 }}>
              <ListingCard listing={listing} />
            </View>
          ))}
        </Row>
      ) : <Empty text={t('noListings')} icon="map-marker-off-outline" />}
    </ScrollView>
  );
}

// On the web the filter panel sits above the list instead of floating over a map.
export const OVERLAY_PANEL = false;
