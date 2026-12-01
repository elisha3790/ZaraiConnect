import { useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { api } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { useLoader } from '../../hooks';
import { useI18n } from '../../i18n';
import { colors } from '../../theme';
import { Card, Chips, Empty, ErrorBox, Reveal, Row, Segmented, Select, SkeletonList, useColumn, useIsWide } from '../../components/ui';
import ListingCard from '../../components/ListingCard';

export default function Market() {
  const { t } = useI18n();
  const params = useLocalSearchParams();
  const wide = useIsWide();
  const column = useColumn();
  const { crops: allCrops, cropOptions, categoryOptions, districtOptions } = useApp();
  const [category, setCategory] = useState('');
  const [crop, setCrop] = useState(params.crop || '');
  const [district, setDistrict] = useState(params.district || '');
  const [sort, setSort] = useState('newest');

  // Opened again by the voice assistant with a new crop filter: adopt it (adjust-state-during-render pattern).
  const [paramCrop, setParamCrop] = useState(params.crop);
  if (params.crop !== paramCrop) {
    setParamCrop(params.crop);
    if (params.crop) setCrop(params.crop);
  }
  const [paramDistrict, setParamDistrict] = useState(params.district);
  if (params.district !== paramDistrict) {
    setParamDistrict(params.district);
    if (params.district) setDistrict(params.district);
  }

  const { data, error, loading, refreshing, refresh, reload } = useLoader(
    () => api.get('/listings', { category, crop, district, sort, limit: 50 }),
    [category, crop, district, sort]
  );

  const cropOptionsInCategory = cropOptions.filter((o) => !category || allCrops.find((c) => c.id === o.value)?.category === category);

  return (
    <FlatList
      key={wide ? 'wide' : 'narrow'}
      numColumns={wide ? 2 : 1}
      columnWrapperStyle={wide ? { gap: 12 } : undefined}
      style={{ backgroundColor: colors.paper }}
      contentContainerStyle={column}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.field} colors={[colors.field]} />}
      ListHeaderComponent={
        <>
          <Card style={{ marginBottom: 18 }}>
          <Chips
            value={category}
            onChange={(v) => {
              setCategory(v);
              setCrop('');
            }}
            options={[{ value: '', label: t('all') }, ...categoryOptions]}
            style={{ marginBottom: 14 }}
          />
          <Row style={{ gap: 12, alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Select label={t('crop')} value={crop} onChange={setCrop} options={[{ value: '', label: t('anyCrop') }, ...cropOptionsInCategory]} />
            </View>
            <View style={{ flex: 1 }}>
              <Select label={t('district')} value={district} onChange={setDistrict} options={[{ value: '', label: t('all') }, ...districtOptions]} />
            </View>
          </Row>
          <Segmented
            value={sort}
            onChange={setSort}
            options={[
              { value: 'newest', label: t('sortNewest') },
              { value: 'price_asc', label: t('sortPriceLow') },
              { value: 'price_desc', label: t('sortPriceHigh') },
            ]}
          />
          </Card>
          <ErrorBox error={error} onRetry={reload} />
          {loading ? <SkeletonList /> : null}
        </>
      }
      data={data?.items || []}
      keyExtractor={(l) => l.id}
      renderItem={({ item, index }) => (
        <Reveal delay={index < 6 ? index * 40 : 0} style={{ flex: 1 }}>
          <ListingCard listing={item} />
        </Reveal>
      )}
      ListEmptyComponent={!loading && !error ? <Empty text={t('noListings')} icon="barley-off" /> : null}
    />
  );
}
