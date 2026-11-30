import { FlatList, Image, View } from 'react-native';
import { Stack } from 'expo-router';
import { api } from '../api/client';
import { fileUrl } from '../config';
import { useLoader } from '../hooks';
import { pick, useI18n } from '../i18n';
import { colors, radius } from '../theme';
import { Card, Empty, Row, Txt, useColumn } from '../components/ui';

export default function DiseaseHistory() {
  const { t, lang } = useI18n();
  const column = useColumn();
  const { data, loading } = useLoader(() => api.get('/disease/history'), []);
  return (
    <FlatList
      style={{ backgroundColor: colors.paper }}
      contentContainerStyle={column}
      ListHeaderComponent={<Stack.Screen options={{ title: t('scanHistory') }} />}
      data={data?.items || []}
      keyExtractor={(s) => s._id}
      ListEmptyComponent={!loading ? <Empty text={t('takeLeafPhoto')} icon="line-scan" /> : null}
      renderItem={({ item: s }) => (
        <Card>
          <Row style={{ gap: 12 }}>
            <Image source={{ uri: fileUrl(s.image) }} style={{ width: 64, height: 64, borderRadius: radius.md, backgroundColor: colors.paperDeep }} accessibilityIgnoresInvertColors />
            <View style={{ flex: 1, gap: 2 }}>
              <Txt weight="bold" size={16}>{s.name ? pick(s.name, lang) : s.label}</Txt>
              <Txt muted size={12}>{new Date(s.createdAt).toLocaleString()}</Txt>
            </View>
            <Txt num weight="bold" size={22} color={colors.fieldDeep}>{Math.round(s.confidence * 100)}%</Txt>
          </Row>
        </Card>
      )}
    />
  );
}
