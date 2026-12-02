import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { api } from '../../api/client';
import { useLoader } from '../../hooks';
import { pick, useI18n } from '../../i18n';
import { colors } from '../../theme';
import { Card, Chips, Empty, ErrorBox, Icon, SkeletonList, Price, Row, StatusBadge, TableRow, Txt, useColumn, useIsWide } from '../../components/ui';

export default function AdminOrders() {
  const { t, lang } = useI18n();
  const column = useColumn();
  const wide = useIsWide();
  const widths = [1.2, 1.7, 1.1, 1];
  const [status, setStatus] = useState('disputed');
  const { data, loading, error, reload } = useLoader(() => api.get('/admin/orders', { status }), [status]);
  const statuses = ['disputed', 'delivered', 'funded', 'awaiting_payment', 'released', 'resolved', 'cancelled'];
  return (
    <FlatList
      style={{ backgroundColor: colors.paper }}
      contentContainerStyle={column}
      ListHeaderComponent={
        <>
          <Stack.Screen options={{ title: `${t('orders')} / ${t('disputes')}` }} />
          <Card><Chips value={status} onChange={setStatus} options={[{ value: '', label: t('all') }, ...statuses.map((s) => ({ value: s, label: t(`st_${s}`) }))]} /></Card>
          {wide && data?.items?.length ? <TableRow heading widths={widths} cells={[t('crop'), `${t('seller')} / ${t('buyer')}`, t('status'), t('orderTotal')]} /> : null}
        </>
      }
      data={data?.items || []}
      keyExtractor={(o) => o.id}
      ListEmptyComponent={loading ? <SkeletonList /> : error ? <ErrorBox error={error} onRetry={reload} /> : <Empty text={t('noOrders')} icon="receipt-text-outline" />}
      renderItem={({ item: o }) => wide ? (
        <TableRow onPress={() => router.push(`/order/${o.id}`)} widths={widths} cells={[
          <View key="crop"><Txt weight="bold">{pick(o.cropName, lang)}</Txt><Txt size={13} muted>{o.quantity} {t('maund')}</Txt></View>,
          <View key="parties"><Txt size={14}>{o.farmer?.name}</Txt><Txt size={14} muted>{o.buyer?.name}</Txt></View>,
          <View key="status" style={{ gap: 5 }}>
            <StatusBadge status={o.status} />
            {o.dispute?.reason ? <Txt size={13} color={colors.chilli}>{t(o.dispute.reason)}</Txt> : null}
          </View>,
          <Price key="price" value={o.amount} size={20} />,
        ]} />
      ) : (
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
