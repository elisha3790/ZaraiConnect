import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { api } from '../../api/client';
import { useLoader } from '../../hooks';
import { pick, useI18n } from '../../i18n';
import { colors } from '../../theme';
import { Card, Chips, Empty, Icon, Price, Row, StatusBadge, Txt, useColumn } from '../../components/ui';

export default function AdminOrders() {
  const { t, lang } = useI18n();
  const column = useColumn();
  const [status, setStatus] = useState('disputed');
  const { data } = useLoader(() => api.get('/admin/orders', { status }), [status]);
  const statuses = ['disputed', 'delivered', 'funded', 'awaiting_payment', 'released', 'resolved', 'cancelled'];
  return (
    <FlatList
      style={{ backgroundColor: colors.paper }}
      contentContainerStyle={column}
      ListHeaderComponent={
        <>
          <Stack.Screen options={{ title: `${t('orders')} / ${t('disputes')}` }} />
          <Chips value={status} onChange={setStatus} options={[{ value: '', label: t('all') }, ...statuses.map((s) => ({ value: s, label: t(`st_${s}`) }))]} style={{ marginBottom: 16 }} />
        </>
      }
      data={data?.items || []}
      keyExtractor={(o) => o.id}
      ListEmptyComponent={<Empty text={t('noOrders')} icon="receipt-text-outline" />}
      renderItem={({ item: o }) => (
        <Card onPress={() => router.push(`/order/${o.id}`)}>
          <Row between style={{ gap: 8, alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Txt variant="title" size={lang === 'ur' ? 18 : 24} numberOfLines={1}>{pick(o.cropName, lang)}</Txt>
              <Txt size={13} muted>{o.quantity} {t('maund')}</Txt>
            </View>
            <StatusBadge status={o.status} />
          </Row>
          <Txt size={14} muted style={{ marginTop: 6 }}>{o.farmer?.name} → {o.buyer?.name}</Txt>
          <Row between style={{ marginTop: 6 }}>
            {o.dispute?.reason ? (
              <Row style={{ gap: 6, flex: 1 }}>
                <Icon name="flag-outline" size={16} color={colors.chilli} />
                <Txt size={13} weight="semibold" color={colors.chilli}>{t(o.dispute.reason)}</Txt>
              </Row>
            ) : <View />}
            <Price value={o.amount} size={22} />
          </Row>
        </Card>
      )}
    />
  );
}
