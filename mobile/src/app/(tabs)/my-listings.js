import { FlatList, RefreshControl } from 'react-native';
import { router } from 'expo-router';
import { api } from '../../api/client';
import { useRealtime } from '../../context/AppContext';
import { useLoader } from '../../hooks';
import { useI18n } from '../../i18n';
import { colors } from '../../theme';
import { Button, Empty, ErrorBox, Reveal, SkeletonList, useColumn, useIsWide } from '../../components/ui';
import ListingCard from '../../components/ListingCard';

export default function MyListings() {
  const { t } = useI18n();
  const column = useColumn();
  const wide = useIsWide();
  const { data, error, loading, refreshing, refresh, reload } = useLoader(() => api.get('/listings/mine'), []);
  useRealtime('bid:new', reload); // live bid counts
  const create = () => router.push('/listing/new');

  return (
    <FlatList
      key={wide ? 'grid' : 'list'}
      numColumns={wide ? 2 : 1}
      columnWrapperStyle={wide ? { gap: 14 } : undefined}
      style={{ backgroundColor: colors.paper }}
      contentContainerStyle={column}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.field} colors={[colors.field]} />}
      ListHeaderComponent={
        <>
          <Button icon="plus" title={t('createListing')} onPress={create} style={{ marginBottom: 16, alignSelf: 'flex-start' }} />
          <ErrorBox error={error} onRetry={reload} />
          {loading ? <SkeletonList /> : null}
        </>
      }
      data={data?.items || []}
      keyExtractor={(l) => l.id}
      renderItem={({ item, index }) => (
        <Reveal delay={index < 6 ? index * 40 : 0} style={{ flex: 1 }}>
          <ListingCard listing={item} showStatus />
        </Reveal>
      )}
      ListEmptyComponent={!loading ? <Empty text={t('noListings')} icon="barley-off" action={<Button icon="plus" title={t('createListing')} onPress={create} />} /> : null}
    />
  );
}
