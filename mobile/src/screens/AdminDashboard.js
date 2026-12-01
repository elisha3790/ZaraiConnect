import { RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { useLoader } from '../hooks';
import { formatPKR, useI18n } from '../i18n';
import { colors } from '../theme';
import { Button, Card, ErrorBox, Group, Icon, LedgerRow, ListRow, Loading, PageColumns, Row, Screen, Section, Txt, useIsWide } from '../components/ui';

function Bars({ rows, label }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return rows.map((r) => (
    <View key={r._id} style={{ marginBottom: 12 }}>
      <Row between style={{ marginBottom: 4, gap: 8 }}>
        <Txt size={14} style={{ flex: 1 }} numberOfLines={1}>{label(r._id)}</Txt>
        <Txt num weight="bold" size={18}>{r.count}</Txt>
      </Row>
      <View style={styles.track}>
        <View style={[styles.bar, { width: `${(r.count / max) * 100}%` }]} />
      </View>
    </View>
  ));
}

/** Escrow held vs paid to farmers, as one split bar. */
function MoneySplit({ held, paid }) {
  const total = held + paid;
  return (
    <View style={[styles.track, { height: 10, borderRadius: 5, flexDirection: 'row', overflow: 'hidden', marginTop: 8 }]}>
      {total > 0 ? (
        <>
          <View style={{ flex: held, backgroundColor: colors.kashi }} />
          <View style={{ flex: paid, backgroundColor: colors.field }} />
        </>
      ) : null}
    </View>
  );
}

export default function AdminDashboard() {
  const { t } = useI18n();
  const { cropName } = useApp();
  const wide = useIsWide();
  const { data: s, error, loading, refreshing, refresh, reload } = useLoader(() => api.get('/admin/stats'), []);
  if (loading) return <Loading />;
  if (!s) return <Screen><ErrorBox error={error} onRetry={reload} /></Screen>;
  const disputes = s.orders.disputed || 0;
  const totals = [
    [t('farmers'), s.users.farmers, 'account-outline'],
    [t('buyers'), s.users.buyers, 'account-group-outline'],
    [t('st_active'), s.listings.active, 'barley'],
    [t('st_sold'), s.listings.sold, 'check-circle-outline'],
    [t('bids'), s.bids, 'gavel'],
    [t('diseaseScans'), s.diseaseScans, 'leaf-circle-outline'],
  ];
  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.field} colors={[colors.field]} />}>
      {disputes ? (
        <Card tone="danger" onPress={() => router.push('/admin/orders')} style={{ padding: 18 }}>
          <Row between style={{ gap: 12 }}>
            <Row style={{ gap: 12, flex: 1 }}>
              <Icon name="alert-octagon-outline" size={32} color={colors.chilli} />
              <View style={{ flex: 1 }}>
                <Txt num weight="heavy" size={36} color={colors.chilli} style={{ lineHeight: 38 }}>{disputes}</Txt>
                <Txt weight="bold" color={colors.chilli}>{t('disputes')}</Txt>
              </View>
            </Row>
            <Button small variant="danger" title={t('viewListing')} onPress={() => router.push('/admin/orders')} />
          </Row>
        </Card>
      ) : null}

      <Row style={{ flexWrap: 'wrap', alignItems: 'stretch', marginHorizontal: -5 }}>
        {totals.map(([label, value, icon]) => (
          <View key={icon} style={{ width: wide ? '33.333%' : '50%', paddingHorizontal: 5 }}>
            <Card style={{ gap: 5, minHeight: 108 }}>
              <Icon name={icon} size={21} color={colors.field} />
              <Txt num weight="bold" size={30}>{value}</Txt>
              <Txt muted size={14} weight="semibold">{label}</Txt>
            </Card>
          </View>
        ))}
      </Row>
      <PageColumns aside={(
        <Group>
          <ListRow icon="account-group-outline" title={t('users')} onPress={() => router.push('/admin/users')} />
          <ListRow icon="receipt-text-outline" title={`${t('orders')} / ${t('disputes')}`} onPress={() => router.push('/admin/orders')} />
        </Group>
      )}>
        <Card tone="tint">
          <LedgerRow label={t('escrowHeld')} value={`${t('rs')} ${formatPKR(s.escrowHeld)}`} tone={colors.kashi} />
          <LedgerRow label={t('paidOut')} value={`${t('rs')} ${formatPKR(s.paidToFarmers)}`} tone={colors.fieldDeep} />
          <MoneySplit held={s.escrowHeld} paid={s.paidToFarmers} />
        </Card>
      </PageColumns>
      <PageColumns aside={(
        <Section title={t('topDiseases')}>
          <Card>{s.last30Days.diseases.length ? <Bars rows={s.last30Days.diseases} label={(l) => l.replace('__', ': ').replace(/_/g, ' ')} /> : <Txt muted>—</Txt>}</Card>
        </Section>
      )}>
        <Section title={t('topCrops')}>
          <Card>{s.last30Days.cropsListed.length ? <Bars rows={s.last30Days.cropsListed} label={cropName} /> : <Txt muted>—</Txt>}</Card>
        </Section>
      </PageColumns>
    </Screen>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, backgroundColor: colors.paperDeep, borderRadius: 4 },
  bar: { height: 8, backgroundColor: colors.field, borderRadius: 4 },
});
