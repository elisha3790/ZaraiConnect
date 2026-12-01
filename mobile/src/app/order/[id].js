/* Escrow order: pay -> deliver -> inspect (confirm or dispute) -> automatic settlement. */
import { useState } from 'react';
import { Image, Linking, ScrollView, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { api, toForm } from '../../api/client';
import { fileUrl } from '../../config';
import { useApp, useRealtime } from '../../context/AppContext';
import { pickImages, useLoader, useNow } from '../../hooks';
import { formatPKR, pick, useI18n } from '../../i18n';
import { colors, radius } from '../../theme';
import { Button, Card, Chips, ErrorBox, Icon, Input, LedgerRow, Loading, PageColumns, Perforation, Price, Row, Screen, Section, Segmented, Stepper, StatusBadge, Txt, orderStep } from '../../components/ui';
import PhotoSlot from '../../components/PhotoSlot';
import { notify, confirmAction } from '../../dialogs';

function Countdown({ until, label }) {
  const { t } = useI18n();
  const now = useNow();
  const ms = Math.max(0, new Date(until) - now);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return (
    <Row style={{ gap: 8, marginBottom: 12, backgroundColor: colors.amberTint, borderRadius: radius.md, padding: 12 }}>
      <Icon name="timer-sand" size={20} color={colors.amber} />
      <Txt weight="semibold" color={colors.amber} style={{ flex: 1 }}>{label}: {t('timeLeft', { h, m })}</Txt>
    </Row>
  );
}

function PhotoPicker({ photos, setPhotos, label }) {
  return (
    <>
      <Txt weight="semibold" size={14} style={{ marginBottom: 6 }}>{label}</Txt>
      <ScrollView horizontal contentContainerStyle={{ gap: 8 }} style={{ marginBottom: 16, flexGrow: 0 }}>
        {photos.map((p) => (
          <Image key={p.uri} source={{ uri: p.uri }} style={{ width: 72, height: 72, borderRadius: radius.md }} />
        ))}
        <PhotoSlot icon="camera-outline" label={label} size={72} onPress={async () => setPhotos([...photos, ...(await pickImages({ camera: true }))].slice(0, 6))} />
      </ScrollView>
    </>
  );
}

function Photos({ list }) {
  if (!list?.length) return null;
  return (
    <ScrollView horizontal contentContainerStyle={{ gap: 6 }} style={{ marginVertical: 8, flexGrow: 0 }}>
      {list.map((src) => (
        <Image key={src} source={{ uri: fileUrl(src) }} style={{ width: 64, height: 64, borderRadius: radius.sm }} />
      ))}
    </ScrollView>
  );
}

export default function OrderDetail() {
  const { id } = useLocalSearchParams();
  const { t, lang } = useI18n();
  const { user } = useApp();
  const { data, setData, loading, error, reload } = useLoader(() => api.get(`/orders/${id}`), [id]);
  useRealtime('order:updated', (p) => p.id === id && reload());

  const [method, setMethod] = useState('jazzcash');
  const [account, setAccount] = useState(user?.phone || user?.email || '');
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState([]);
  const [reason, setReason] = useState('quantity_short');
  const [receivedQuantity, setReceivedQuantity] = useState('');
  const [receivedGrade, setReceivedGrade] = useState('C');
  const [refund, setRefund] = useState('');
  const [busy, setBusy] = useState(false);

  const o = data?.order;
  if (loading) return <Loading />;
  if (!o) return <Screen><ErrorBox error={error} onRetry={reload} /></Screen>;

  const role = user?.role;
  const other = role === 'farmer' ? o.buyer : o.farmer;
  const { step, problem } = orderStep(o.status);

  async function run(fn) {
    setBusy(true);
    try {
      const r = await fn();
      setData({ order: r.order });
      setNote('');
      setPhotos([]);
    } catch (e) {
      notify(t('error'), e.message);
    } finally {
      setBusy(false);
    }
  }

  const pay = () => run(() => api.post(`/orders/${id}/pay`, { method, payerAccount: account }));
  const deliver = () => run(() => api.upload(`/orders/${id}/deliver`, toForm({ note }, { photos })));
  const confirm = () =>
    confirmAction(t('confirmReceipt'), '', () => run(() => api.post(`/orders/${id}/confirm`)), { okLabel: t('ok'), cancelLabel: t('cancel') });
  const dispute = () =>
    run(() =>
      api.upload(
        `/orders/${id}/dispute`,
        toForm(
          { reason, description: note, receivedQuantity: reason === 'quantity_short' ? receivedQuantity : undefined, receivedGrade: reason === 'quality_issue' ? receivedGrade : undefined },
          { photos }
        )
      )
    );
  const respond = () => run(() => api.upload(`/orders/${id}/respond`, toForm({ note }, { photos })));
  const override = () => run(() => api.post(`/admin/orders/${id}/resolve`, { buyerRefund: Number(refund) || 0, note: note || 'Admin decision' }));

  const summary = (
      <Card tone="tint" style={{ padding: 22 }}>
        <Row between style={{ alignItems: 'flex-start', gap: 8 }}>
          <Txt variant="headline" size={lang === 'ur' ? 26 : 34} style={{ flex: 1 }}>{pick(o.cropName, lang)}</Txt>
          <StatusBadge status={o.status} />
        </Row>
        <LedgerRow label={t('quantity')} value={`${o.quantity} ${t('maund')}`} num={false} style={{ marginTop: 8 }} />
        <LedgerRow label={t('perMaund')} value={formatPKR(o.pricePerUnit)} />
        <Perforation />
        <Row between style={{ gap: 8 }}>
          <Txt weight="semibold" size={16}>{t('orderTotal')}</Txt>
          <Price value={o.amount} size={40} color={colors.fieldDeep} />
        </Row>
      </Card>
  );
  const statusAndContact = step >= 0 || other ? (
    <>
      {step >= 0 ? (
        <Card style={{ paddingVertical: 18 }}>
          <Stepper steps={[t('stepPay'), t('stepEscrow'), t('stepDelivered'), t('stepDone')]} current={step} problem={problem} />
        </Card>
      ) : null}
    </>
  ) : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: t('orders') }} />
      <PageColumns aside={statusAndContact}>{summary}</PageColumns>
      {other ? (
        <Card>
          <Txt muted size={13}>{t('contact')} ({role === 'farmer' ? t('buyer') : t('farmer')})</Txt>
          <Row between style={{ gap: 8, marginTop: 4 }}>
            <View style={{ flex: 1 }}>
              <Txt weight="bold" size={18} numberOfLines={1}>{other.name}</Txt>
              <Txt size={13} muted numberOfLines={1}>{other.email || `@${other.username}`}</Txt>
            </View>
            {other.phone ? (
              <Button small icon="phone-outline" title={other.phone} variant="secondary" onPress={() => Linking.openURL(`tel:${other.phone}`)} />
            ) : null}
          </Row>
        </Card>
      ) : null}

      {/* ---- actions ---- */}
      {role === 'buyer' && o.status === 'awaiting_payment' ? (
        <Section title={t('payNow')}>
          <Card>
            <Segmented value={method} onChange={setMethod} options={[{ value: 'jazzcash', label: 'JazzCash' }, { value: 'easypaisa', label: 'EasyPaisa' }, { value: 'bank', label: 'Bank' }]} style={{ marginBottom: 16 }} />
            <Input label={t('payAccount')} value={account} onChangeText={setAccount} keyboardType="number-pad" />
            <Button icon="lock-outline" title={`${t('payNow')} · ${t('rs')} ${formatPKR(o.amount)}`} onPress={pay} loading={busy} />
            <Txt muted size={12} style={{ marginTop: 4 }}>{t('sandboxNote')}</Txt>
          </Card>
        </Section>
      ) : null}

      {role === 'farmer' && o.status === 'funded' ? (
        <Section title={t('markDelivered')}>
          <Card>
            <Input label={t('deliveryNote')} value={note} onChangeText={setNote} />
            <PhotoPicker photos={photos} setPhotos={setPhotos} label={t('deliveryPhotos')} />
            <Button icon="package-variant-closed" title={t('markDelivered')} onPress={deliver} loading={busy} />
          </Card>
        </Section>
      ) : null}

      {role === 'buyer' && o.status === 'delivered' ? (
        <Section title={t('inspectionWindow')}>
          <Card>
            <Countdown until={o.inspectionDeadline} label={t('inspectionWindow')} />
            <Photos list={o.delivery?.photos} />
            <Button icon="check-all" title={t('confirmReceipt')} onPress={confirm} loading={busy} />
          </Card>
          <Card>
            <Txt weight="bold" size={17} style={{ marginBottom: 10 }}>{t('raiseDispute')}</Txt>
            <Chips value={reason} onChange={setReason} options={['not_delivered', 'quantity_short', 'quality_issue'].map((r) => ({ value: r, label: t(r) }))} style={{ marginBottom: 16 }} />
            {reason === 'quantity_short' ? <Input label={t('receivedQuantity')} value={receivedQuantity} onChangeText={setReceivedQuantity} keyboardType="numeric" /> : null}
            {reason === 'quality_issue' ? (
              <>
                <Txt weight="semibold" size={14} style={{ marginBottom: 6 }}>{t('receivedGrade')}</Txt>
                <Segmented value={receivedGrade} onChange={setReceivedGrade} options={['A', 'B', 'C'].map((g) => ({ value: g, label: g }))} style={{ marginBottom: 16 }} />
              </>
            ) : null}
            <Input label={t('description')} value={note} onChangeText={setNote} multiline />
            <PhotoPicker photos={photos} setPhotos={setPhotos} label={t('evidencePhotos')} />
            <Button icon="flag-outline" title={t('submit')} variant="danger" onPress={dispute} loading={busy} />
          </Card>
        </Section>
      ) : null}

      {o.status === 'disputed' ? (
        <Section title={t('st_disputed')}>
          <Card tone="danger">
            <Txt weight="bold" size={17} color={colors.chilli}>{t(o.dispute.reason)}</Txt>
            {o.dispute.receivedQuantity !== undefined && o.dispute.receivedQuantity !== null ? <Txt>{t('receivedQuantity')}: {o.dispute.receivedQuantity}</Txt> : null}
            {o.dispute.receivedGrade ? <Txt>{t('receivedGrade')}: {o.dispute.receivedGrade}</Txt> : null}
            {o.dispute.description ? <Txt>{o.dispute.description}</Txt> : null}
            <Photos list={o.dispute.photos} />
            <Countdown until={o.dispute.responseDeadline} label={t('responseWindow')} />
          </Card>
          {role === 'farmer' && !o.dispute.farmerResponse?.at ? (
            <Card>
              <Input label={t('yourResponse')} value={note} onChangeText={setNote} multiline />
              <PhotoPicker photos={photos} setPhotos={setPhotos} label={t('evidencePhotos')} />
              <Button icon="send-outline" title={t('respondDispute')} onPress={respond} loading={busy} />
            </Card>
          ) : null}
        </Section>
      ) : null}

      {role === 'admin' && ['delivered', 'disputed'].includes(o.status) ? (
        <Section title={t('overrideResolve')}>
          <Card>
            <Input label={t('refundAmount')} value={refund} onChangeText={setRefund} keyboardType="numeric" placeholder="0" prefix={t('rs')} />
            <Input label={t('note')} value={note} onChangeText={setNote} />
            <Button icon="gavel" title={t('submit')} onPress={override} loading={busy} />
          </Card>
        </Section>
      ) : null}

      {o.resolution?.outcome ? (
        <Section title={t('resolution')}>
          <Card tone="tint">
            <LedgerRow label={t('paidToFarmer')} value={`${t('rs')} ${formatPKR(o.resolution.farmerAmount)}`} />
            <LedgerRow label={t('refundedToBuyer')} value={`${t('rs')} ${formatPKR(o.resolution.buyerRefund)}`} />
            <Txt muted size={13} style={{ marginTop: 4 }}>{o.resolution.rule}</Txt>
          </Card>
        </Section>
      ) : null}

      <Section title={t('timeline')}>
        <Card>
          {o.timeline.map((e, i) => (
            <Row key={i} style={{ alignItems: 'flex-start', gap: 12, minHeight: 52 }}>
              <View style={{ alignItems: 'center', alignSelf: 'stretch', width: 14 }}>
                <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: i === o.timeline.length - 1 ? colors.wheat : colors.field, marginTop: 4 }} />
                {i < o.timeline.length - 1 ? <View style={{ flex: 1, width: 2, backgroundColor: colors.rule }} /> : null}
              </View>
              <View style={{ flex: 1, paddingBottom: 14, gap: 4 }}>
                <Row style={{ gap: 8, flexWrap: 'wrap' }}>
                  <StatusBadge status={e.status} />
                  <Txt muted size={12}>{new Date(e.at).toLocaleString()}</Txt>
                </Row>
                {e.note ? <Txt size={14}>{e.note}</Txt> : null}
              </View>
            </Row>
          ))}
        </Card>
      </Section>
    </Screen>
  );
}
