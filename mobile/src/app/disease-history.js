import { FlatList, Image, View } from 'react-native';
import { Stack } from 'expo-router';
import { api } from '../api/client';
import { fileUrl } from '../config';
import { useLoader } from '../hooks';
import { pick, useI18n } from '../i18n';
import { colors, radius } from '../theme';
import { Badge, Card, Empty, ErrorBox, Loading, Row, Txt, useColumn } from '../components/ui';

export default function DiseaseHistory() {
  const { t, lang } = useI18n();
  const column = useColumn();
  const { data, error, loading, reload, refreshing, refresh } = useLoader(() => api.get('/disease/history'), []);
  return (
    <FlatList
      style={{ backgroundColor: colors.paper }}
      contentContainerStyle={column}
      onRefresh={refresh}
      refreshing={refreshing}
      ListHeaderComponent={<>
        <Stack.Screen options={{ title: t('scanHistory') }} />
        {loading ? <Loading inline /> : null}
        <ErrorBox error={error} onRetry={reload} />
        {data?.items?.length ? <Txt muted style={{ marginBottom: 12 }}>{t('diseaseHistoryLimit')}</Txt> : null}
      </>}
      data={data?.items || []}
      keyExtractor={(s) => s._id}
      ListEmptyComponent={!loading && !error ? <Empty text={t('takeLeafPhoto')} icon="line-scan" /> : null}
      renderItem={({ item: s }) => (
        <Card>
          <Row style={{ gap: 12 }}>
            <Image source={{ uri: fileUrl(s.image) }} style={{ width: 64, height: 64, borderRadius: radius.md, backgroundColor: colors.paperDeep }} accessibilityIgnoresInvertColors />
            <View style={{ flex: 1, gap: 2 }}>
              <Txt size={13} muted>{t(s.weakMatch ? 'uncertainScan' : 'possibleMatches')}</Txt>
              <Txt weight="bold" size={17}>{s.name ? pick(s.name, lang) : s.label?.replace(/_+/g, ' ')}</Txt>
              <Txt muted size={12}>{new Date(s.createdAt).toLocaleString()}</Txt>
            </View>
            {Number.isFinite(s.confidence) ? <Badge label={`${Math.round(s.confidence * 100)}%`} /> : null}
          </Row>
        </Card>
      )}
    />
  );
}
