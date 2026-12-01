import { FlatList, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { useLoader } from '../hooks';
import { pick, useI18n } from '../i18n';
import { colors, radius } from '../theme';
import { Button, Card, Empty, Icon, Row, Txt, useColumn } from '../components/ui';

export default function Notifications() {
  const { t, lang } = useI18n();
  const { setUnread } = useApp();
  const column = useColumn();
  const { data, setData, loading } = useLoader(() => api.get('/notifications'), []);

  async function open(n) {
    if (!n.read) {
      api.post(`/notifications/${n._id}/read`).catch(() => {});
      setData((d) => ({ ...d, items: d.items.map((x) => (x._id === n._id ? { ...x, read: true } : x)) }));
      setUnread((u) => Math.max(0, u - 1));
    }
    if (n.data?.orderId) router.push(`/order/${n.data.orderId}`);
    else if (n.data?.listingId) router.push(`/listing/${n.data.listingId}`);
  }

  async function readAll() {
    await api.post('/notifications/read-all').catch(() => {});
    setData((d) => ({ ...d, items: d.items.map((x) => ({ ...x, read: true })) }));
    setUnread(0);
  }

  return (
    <FlatList
      style={{ backgroundColor: colors.paper }}
      contentContainerStyle={column}
      ListHeaderComponent={
        <>
          <Stack.Screen options={{ title: t('notifications') }} />
          {data?.items?.length ? <Button small variant="ghost" icon="check-all" title={t('markAllRead')} onPress={readAll} style={{ alignSelf: 'flex-end', marginBottom: 8 }} /> : null}
        </>
      }
      data={data?.items || []}
      keyExtractor={(n) => n._id}
      ListEmptyComponent={!loading ? <Empty text={t('noNotifications')} icon="bell-off-outline" /> : null}
      renderItem={({ item: n }) => (
        <Card onPress={() => open(n)} tone={n.read ? 'default' : 'tint'}>
          <Row style={{ gap: 10, alignItems: 'flex-start' }}>
            <View style={{ width: 38, height: 38, borderRadius: radius.md, backgroundColor: n.read ? colors.paperDeep : colors.wheat, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={n.read ? 'bell-outline' : 'bell-ring-outline'} size={19} color={colors.fieldDeep} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt weight="bold" size={16}>{pick(n.title, lang)}</Txt>
              <Txt>{pick(n.body, lang)}</Txt>
              <Txt muted size={12}>{new Date(n.createdAt).toLocaleString()}</Txt>
            </View>
          </Row>
        </Card>
      )}
    />
  );
}
