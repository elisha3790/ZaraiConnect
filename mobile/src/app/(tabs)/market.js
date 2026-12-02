import { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { api } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { demoMarketListings, filterMarketListings } from '../../data/marketDemo';
import { useI18n } from '../../i18n';
import { colors } from '../../theme';
import { Card, Chips, Empty, ErrorBox, Input, Reveal, Row, Segmented, Select, SkeletonList, Txt, useColumn, useIsWide } from '../../components/ui';
import ListingCard from '../../components/ListingCard';

function useMarketListings({ category, crop, district, sort, searchAll, enabled }) {
  const [response, setResponse] = useState(null);
  const [version, setVersion] = useState(0);
  const key = JSON.stringify([category, crop, district, sort, searchAll]);

  useFocusEffect(useCallback(() => {
    if (!enabled) return undefined;
    let current = true;
    async function load() {
      try {
        const query = { category, crop, district, sort, limit: 50 };
        const first = await api.get('/listings', query);
        const items = new Map(first.items.map((listing) => [listing.id, listing]));
        // Text search runs locally. Read the backend's other matching pages only while searching.
        for (let page = 2; current && searchAll && page <= first.pages; page += 3) {
          const pages = Array.from({ length: Math.min(3, first.pages - page + 1) },
            (_, offset) => api.get('/listings', { ...query, page: page + offset }));
          for (const result of await Promise.all(pages)) {
            for (const listing of result.items) items.set(listing.id, listing);
          }
        }
        if (current) setResponse({ key, version, items: [...items.values()] });
      } catch (error) {
        if (current) setResponse((previous) => ({
          key, version, error, items: previous?.key === key ? previous.items : [],
        }));
      }
    }
    load();
    return () => { current = false; };
  }, [category, crop, district, enabled, key, searchAll, sort, version]));

  const active = enabled && response?.key === key ? response : null;
  return {
    items: active?.items || [],
    error: active?.error,
    loading: enabled && !active,
    refreshing: Boolean(active && active.version !== version),
    refresh: () => setVersion((value) => value + 1),
  };
}

export default function Market() {
  const { t } = useI18n();
  const params = useLocalSearchParams();
  const wide = useIsWide();
  const column = useColumn();
  const { crops: allCrops, districts, cropOptions, categoryOptions, districtOptions } = useApp();
  const [category, setCategory] = useState('');
  const [crop, setCrop] = useState(params.crop || '');
  const [district, setDistrict] = useState(params.district || '');
  const [sort, setSort] = useState('newest');
  const [source, setSource] = useState('');
  const [search, setSearch] = useState('');

  // Opened again by the voice assistant with a new crop filter: adopt it (adjust-state-during-render pattern).
  const [paramCrop, setParamCrop] = useState(params.crop);
  if (params.crop !== paramCrop) {
    setParamCrop(params.crop);
    if (params.crop) {
      setCategory('');
      setCrop(params.crop);
      setSearch('');
      setSource('');
    }
  }
  const [paramDistrict, setParamDistrict] = useState(params.district);
  if (params.district !== paramDistrict) {
    setParamDistrict(params.district);
    if (params.district) {
      setDistrict(params.district);
      setSearch('');
      setSource('');
    }
  }

  const enabled = source !== 'demo';
  const { items, error, loading, refreshing, refresh } = useMarketListings({
    category, crop, district, sort, searchAll: enabled && Boolean(search.trim()), enabled,
  });
  const demos = useMemo(() => demoMarketListings(allCrops, districts), [allCrops, districts]);
  const listings = filterMarketListings(items, demos, { category, crop, district, source, sort, search }, allCrops);

  const cropOptionsInCategory = cropOptions.filter((o) => !category || allCrops.find((c) => c.id === o.value)?.category === category);

  return (
    <FlatList
      key={wide ? 'wide' : 'narrow'}
      numColumns={wide ? 2 : 1}
      columnWrapperStyle={wide ? { gap: 12 } : undefined}
      style={{ backgroundColor: colors.paper }}
      contentContainerStyle={column}
      keyboardShouldPersistTaps="handled"
      refreshControl={enabled ? <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.field} colors={[colors.field]} /> : undefined}
      ListHeaderComponent={
        <>
          <Card style={{ marginBottom: 18 }}>
          <Input label={t('search')} placeholder={t('marketSearchHint')} value={search}
            onChangeText={setSearch} autoCorrect={false} returnKeyType="search" />
          <Chips wrap value={source} onChange={setSource} options={[
            { value: '', label: t('marketAllSources') },
            { value: 'market', label: t('marketSource') },
            { value: 'demo', label: t('marketDemoSource') },
          ]} style={{ marginBottom: 12 }} />
          {source !== 'market' ? <Txt size={13} muted style={{ marginBottom: 14 }}>{t('marketDemoNotice')}</Txt> : null}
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
            <View style={{ flex: 1, minWidth: 0 }}>
              <Select label={t('crop')} value={crop} onChange={setCrop} options={[{ value: '', label: t('anyCrop') }, ...cropOptionsInCategory]} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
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
          <ErrorBox error={error} onRetry={refresh} />
          {loading && !listings.length ? <SkeletonList /> : null}
        </>
      }
      data={listings}
      keyExtractor={(l) => l.id}
      renderItem={({ item, index }) => (
        <Reveal delay={index < 6 ? index * 40 : 0} style={{ flex: 1 }}>
          <ListingCard listing={item} demo={item.demo} />
        </Reveal>
      )}
      ListEmptyComponent={!loading && !error ? (
        <Empty text={t(search.trim() || crop || category || district ? 'marketNoMatches' : 'noListings')} icon="barley-off" />
      ) : null}
    />
  );
}
