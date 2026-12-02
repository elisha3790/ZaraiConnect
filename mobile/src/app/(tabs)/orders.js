import { useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { api } from '../../api/client';
import { useApp, useRealtime } from '../../context/AppContext';
import { useLoader } from '../../hooks';
import { notify } from '../../dialogs';
import { formatPKR, pick, useI18n } from '../../i18n';
import { colors } from '../../theme';
import { Button, Card, Empty, ErrorBox, Icon, Price, Reveal, Row, Segmented, SkeletonList, StatusBadge, Txt, orderStep, useColumn, useIsWide } from '../../components/ui';

/** Thin four-part progress track for the escrow stages. */
function Track({ status }) {
  const { step, problem } = orderStep(status);
  return (
    <Row style={{ gap: 4, marginTop: 12 }}>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? (problem && i === step ? colors.chilli : colors.field) : colors.rule }} />
      ))}
    </Row>
  );
}

function OrderRow({ o }) {
  const { t, lang } = useI18n();
  const { user } = useApp();
  const other = user?.role === 'farmer' ? o.buyer : o.farmer;
  return (
    <Card onPress={() => router.push(`/order/${o.id}`)}>
      <Row between style={{ gap: 8, alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Txt variant="title" size={lang === 'ur' ? 18 : 24} numberOfLines={1}>{pick(o.cropName, lang)}</Txt>
          <Txt size={13} muted>{o.quantity} {t('maund')}</Txt>
        </View>
        <StatusBadge status={o.status} />
      </Row>
      <Row between style={{ marginTop: 10 }}>
        <Row style={{ gap: 6, flex: 1 }}>
          <Icon name="account-outline" size={18} color={colors.inkSoft} />
          <Txt size={14} muted numberOfLines={1} style={{ flex: 1 }}>{other?.name}</Txt>
        </Row>
        <Price value={o.amount} size={24} />
      </Row>
      {o.status !== 'cancelled' ? <Track status={o.status} /> : null}
    </Card>
  );
}

function BidRow({ b, onWithdraw }) {
  const { t, lang } = useI18n();
  const { cropName } = useApp();
  const l = b.listing || {};
  const behind = l.highestBid && b.pricePerUnit < l.highestBid;
  return (
    <Card onPress={() => l._id && router.push(`/listing/${l._id}`)}>
      <Row between style={{ gap: 8, alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Txt variant="title" size={lang === 'ur' ? 18 : 24} numberOfLines={1}>{cropName(l.crop)}</Txt>
          <Txt size={13} muted>{b.quantity} {t('maund')}</Txt>
        </View>
        <StatusBadge status={b.status} />
      </Row>
      <Row between style={{ marginTop: 10 }}>
        <Txt size={14} muted>{t('yourBid')}</Txt>
        <Price value={b.pricePerUnit} size={24} />
      </Row>
      {l.highestBid ? (
        <Row between>
          <Txt size={13} muted>{t('highestBid')}</Txt>
          <Txt num weight="bold" size={16} color={behind ? colors.amber : colors.fieldDeep}>{formatPKR(l.highestBid)}</Txt>
        </Row>
      ) : null}
      {b.status === 'pending' ? <Button small variant="ghost" title={t('withdraw')} onPress={() => onWithdraw(b)} style={{ alignSelf: 'flex-start', marginTop: 4 }} /> : null}
    </Card>
  );
}

export default function Orders() {
  const { t } = useI18n();
  const { user } = useApp();
  const column = useColumn();
  const wide = useIsWide();
  const isBuyer = user?.role === 'buyer';
  const [view, setView] = useState('orders');
  const orders = useLoader(() => api.get('/orders'), []);
  const bids = useLoader(() => (isBuyer ? api.get('/bids/mine') : Promise.resolve({ items: [] })), [isBuyer]);
  useRealtime('order:updated', orders.reload);
  useRealtime('bid:updated', bids.reload);

  const showingBids = isBuyer && view === 'bids';
  const current = showingBids ? bids : orders;

  async function withdraw(b) {
    await api.post(`/bids/${b._id}/withdraw`).catch((e) => notify(t('error'), e.message));
    bids.reload();
  }

  return (
    <FlatList
      key={wide ? 'order-grid' : 'order-list'}
      numColumns={wide ? 2 : 1}
      columnWrapperStyle={wide ? { gap: 14 } : undefined}
      style={{ backgroundColor: colors.paper }}
      contentContainerStyle={column}
      refreshControl={<RefreshControl refreshing={current.refreshing} onRefresh={current.refresh} tintColor={colors.field} colors={[colors.field]} />}
      ListHeaderComponent={
        <>
          {isBuyer ? (
            <Card>
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: 'orders', label: t('orders') },
                { value: 'bids', label: t('myBids') },
              ]}
            />
            </Card>
          ) : null}
          <ErrorBox error={current.error} onRetry={current.reload} />
          {current.loading ? <SkeletonList count={2} /> : null}
        </>
      }
      data={current.data?.items || []}
      keyExtractor={(x) => x._id || x.id}
      renderItem={({ item, index }) => (
        <Reveal delay={index < 6 ? index * 40 : 0} style={{ flex: 1 }}>{showingBids ? <BidRow b={item} onWithdraw={withdraw} /> : <OrderRow o={item} />}</Reveal>
      )}
      ListEmptyComponent={!current.loading ? <Empty text={t('noOrders')} icon={showingBids ? 'gavel' : 'receipt-text-outline'} /> : null}
    />
  );
}
