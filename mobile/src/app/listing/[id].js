/* Listing detail with live bidding (Socket.IO). Buyers bid; the farmer accepts or rejects. */
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { api } from '../../api/client';
import { useApp, useRealtime } from '../../context/AppContext';
import { useLoader } from '../../hooks';
import { formatPKR, pick, useI18n } from '../../i18n';
import { colors, radius } from '../../theme';
import { Badge, Button, Card, ErrorBox, Icon, Input, LedgerRow, Loading, PageColumns, Price, Row, Screen, Section, Stamp, StatusBadge, Txt } from '../../components/ui';
import CropTile from '../../components/CropTile';
import RateRuler, { RulerVerdict } from '../../components/RateRuler';
import { notify, confirmAction } from '../../dialogs';

function BidItem({ bid, isOwner, listingActive, onAccept, onReject }) {
  const { t } = useI18n();
  return (
    <Card style={bid.isMine && { borderColor: colors.field, borderWidth: 2 }}>
      <Row between>
        <Price value={bid.pricePerUnit} size={26} />
        <StatusBadge status={bid.status} />
      </Row>
      <Row style={{ gap: 6, marginTop: 4 }}>
        <Icon name="account-outline" size={16} color={colors.inkSoft} />
        <Txt size={14} muted style={{ flex: 1 }}>{bid.buyer?.name} · {bid.quantity} {t('maund')}</Txt>
      </Row>
      {bid.message ? <Txt size={14} style={{ marginTop: 6 }}>“{bid.message}”</Txt> : null}
      {isOwner && listingActive && bid.status === 'pending' ? (
        <Row style={{ gap: 8, marginTop: 8 }}>
          <Button small icon="check" title={t('accept')} onPress={() => onAccept(bid)} style={{ flex: 1 }} />
          <Button small icon="close" title={t('reject')} variant="secondary" onPress={() => onReject(bid)} style={{ flex: 1 }} />
        </Row>
      ) : null}
    </Card>
  );
}

/** Preserve the seller's photo carousel and show a labeled reference when photos are unavailable. */
function Hero({ l, name }) {
  const [w, setW] = useState(0);
  const uploads = (l.images || []).filter(Boolean);
  const height = w ? Math.max(212, Math.min(348, Math.round(w * 0.62))) : 212;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ width: '100%', borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.paperDeep }}>
      {uploads.length < 2 ? (
        <CropTile cropId={l.crop} name={name} upload={uploads[0]} height={height} markReference />
      ) : !w ? (
        <View style={{ height }} />
      ) : (
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ width: w }}>
          {uploads.map((src, index) => (
            <CropTile key={`${src}-${index}`} cropId={l.crop} name={name} upload={src} width={w} height={height} markReference style={{ borderRadius: 0 }} />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

export default function ListingDetail() {
  const { id } = useLocalSearchParams();
  const { t, lang } = useI18n();
  const { user, watchListing } = useApp();
  const listing = useLoader(() => api.get(`/listings/${id}`), [id]);
  const bids = useLoader(() => api.get(`/listings/${id}/bids`), [id]);
  const [price, setPrice] = useState('');
  const [qty, setQty] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => watchListing(id), [id, watchListing]);
  useRealtime('bid:new', (p) => {
    if (p.listingId === id) {
      listing.reload();
      bids.reload();
    }
  });
  useRealtime('listing:updated', (p) => p.id === id && (listing.reload(), bids.reload()));

  const l = listing.data?.listing;
  if (listing.loading) return <Loading />;
  if (!l) return <Screen><ErrorBox error={listing.error} onRetry={listing.reload} /></Screen>;

  const isBuyer = user?.role === 'buyer';
  const active = l.status === 'active';

  async function placeBid() {
    setBusy(true);
    try {
      await api.post(`/listings/${id}/bids`, { pricePerUnit: Number(price), quantity: qty ? Number(qty) : undefined, message });
      notify('✓', t('bidPlaced'));
      setMessage('');
      bids.reload();
      listing.reload();
    } catch (e) {
      notify(t('error'), e.message);
    } finally {
      setBusy(false);
    }
  }

  function accept(bid) {
    confirmAction(
      t('accept'),
      t('acceptConfirm', { price: formatPKR(bid.pricePerUnit), qty: bid.quantity }),
      async () => {
        try {
          const r = await api.post(`/bids/${bid.id}/accept`);
          router.replace(`/order/${r.order._id}`);
        } catch (e) {
          notify(t('error'), e.message);
        }
      },
      { okLabel: t('accept'), cancelLabel: t('cancel') }
    );
  }

  async function reject(bid) {
    await api.post(`/bids/${bid.id}/reject`).catch((e) => notify(t('error'), e.message));
    bids.reload();
    listing.reload();
  }

  function closeListing() {
    // Closing rejects every pending bid and cannot be undone, so ask first.
    confirmAction(t('closeListing'), t('closeListingConfirm'), async () => {
      await api.del(`/listings/${id}`).catch((e) => notify(t('error'), e.message));
      listing.reload();
    }, { okLabel: t('closeListing'), cancelLabel: t('cancel') });
  }

  const ai = l.aiPrice?.predicted ? l.aiPrice : null;
  const bidValue = Number(price);

  const summary = (
      <View>
        <Row between style={{ alignItems: 'flex-start', gap: 8 }}>
          <Txt variant="headline" size={lang === 'ur' ? 28 : 38} style={{ flex: 1 }}>{pick(l.cropName, lang)}</Txt>
          <StatusBadge status={l.status} />
        </Row>
        <Row style={{ gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          <Stamp label={`${t('grade')} ${l.grade}`} />
          <Badge label={`${l.quantity} ${t('maund')}`} color={colors.kashi} bg={colors.kashiTint} />
          <Badge label={pick(l.districtName, lang)} color={colors.inkSoft} bg={colors.paperDeep} />
        </Row>

        <Card tone="tint" style={{ marginTop: 14 }}>
          <Txt size={13} weight="semibold" muted>{t('rulerAsk')}</Txt>
          <Price value={l.askingPrice} size={46} unit={t('maund')} />
          {ai ? (
            <View style={{ marginTop: 16, gap: 10 }}>
              <RateRuler low={ai.low} high={ai.high} predicted={ai.predicted} value={l.askingPrice} valueLabel={t('rulerAsk')} />
              <Row between>
                <RulerVerdict low={ai.low} high={ai.high} value={l.askingPrice} />
                <Txt size={13} muted>{t('fairPrice')}: <Txt num weight="bold" size={15}>{formatPKR(ai.predicted)}</Txt></Txt>
              </Row>
            </View>
          ) : null}
        </Card>
      </View>
  );

  return (
    <Screen>
      <Stack.Screen options={{ title: pick(l.cropName, lang) }} />
      <PageColumns aside={summary}><Hero l={l} name={pick(l.cropName, lang)} /></PageColumns>
      <View style={{ marginTop: 12 }}>
        {l.description ? <Txt style={{ marginTop: 4, marginBottom: 8 }}>{l.description}</Txt> : null}
        <Row style={{ gap: 6, marginBottom: 16 }}>
          <Icon name="account-outline" size={18} color={colors.inkSoft} />
          <Txt muted>{t('seller')}: <Txt weight="semibold">{l.farmer?.name}</Txt></Txt>
        </Row>

        <Section
          title={`${t('bids')} (${l.bidCount})`}
          right={active ? <Badge label={t('live')} color={colors.chilli} bg={colors.chilliTint} dot /> : null}
          
        >
          {l.highestBid ? (
            <Card>
              <LedgerRow label={t('highestBid')} value={`${t('rs')} ${formatPKR(l.highestBid)}`} strong tone={colors.fieldDeep} style={{ paddingVertical: 0 }} />
            </Card>
          ) : null}

          {isBuyer && active ? (
            <Card>
              <Input label={t('yourBid')} value={price} onChangeText={setPrice} keyboardType="numeric" placeholder={String(l.highestBid || l.askingPrice)} prefix={t('rs')} />
              {ai && bidValue > 0 ? (
                <View style={{ marginTop: -4, marginBottom: 16, gap: 8 }}>
                  <RateRuler low={ai.low} high={ai.high} predicted={ai.predicted} value={bidValue} valueLabel={t('rulerBid')} animate={false} />
                  <RulerVerdict low={ai.low} high={ai.high} value={bidValue} />
                </View>
              ) : null}
              <Input label={t('bidQuantity')} value={qty} onChangeText={setQty} keyboardType="numeric" placeholder={String(l.quantity)} />
              <Input label={t('message')} value={message} onChangeText={setMessage} />
              <Button icon="gavel" title={t('placeBid')} onPress={placeBid} loading={busy} disabled={!price} />
            </Card>
          ) : null}

          {(bids.data?.items || []).length === 0 ? <Txt muted>{t('noBids')}</Txt> : null}
          {(bids.data?.items || []).map((b) => (
            <BidItem key={b.id} bid={b} isOwner={l.isOwner} listingActive={active} onAccept={accept} onReject={reject} />
          ))}
        </Section>

        {l.isOwner && active ? <Button icon="close-circle-outline" title={t('closeListing')} variant="danger" onPress={closeListing} /> : null}
      </View>
    </Screen>
  );
}
