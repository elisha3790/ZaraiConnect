import { useState } from 'react';
import { View } from 'react-native';
import { api } from '../../api/client';
import { API_URL } from '../../config';
import { useApp } from '../../context/AppContext';
import { getPosition } from '../../hooks';
import { useI18n } from '../../i18n';
import { colors } from '../../theme';
import { Badge, Button, Card, Icon, Input, PageColumns, Row, Screen, Section, Segmented, Select, Txt } from '../../components/ui';
import LangSwitch from '../../components/LangSwitch';
import { notify } from '../../dialogs';

export default function Profile() {
  const { t } = useI18n();
  const { user, setUser, logout, districtOptions } = useApp();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [district, setDistrict] = useState(user?.district || 'attock');
  const [payout, setPayout] = useState(user?.payoutAccount || { method: 'easypaisa', accountNumber: '', accountTitle: '' });
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState({ current: '', next: '' });
  const [pwBusy, setPwBusy] = useState(false);

  async function changePassword() {
    setPwBusy(true);
    try {
      await api.post('/auth/password/change', { currentPassword: pw.current, newPassword: pw.next });
      setPw({ current: '', next: '' });
      notify(t('authPasswordChanged'));
    } catch (e) {
      notify(t('error'), e.message);
    } finally {
      setPwBusy(false);
    }
  }

  async function save(extra = {}) {
    setBusy(true);
    try {
      const body = { name, district, phone, ...extra };
      if (user.role === 'farmer' && payout.accountNumber) body.payoutAccount = payout;
      const r = await api.patch('/auth/me', body);
      setUser(r.user);
      notify(t('saved'));
    } catch (e) {
      notify(t('error'), e.message);
    } finally {
      setBusy(false);
    }
  }

  const initial = (user?.name || '?').trim().charAt(0).toUpperCase();

  return (
    <Screen>
      <Card tone="tint" style={{ padding: 22 }}>
        <Row style={{ gap: 14 }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.wheat, alignItems: 'center', justifyContent: 'center' }}>
            <Txt num weight="heavy" size={32} color={colors.ink} style={{ lineHeight: 36 }}>{initial}</Txt>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="title" size={22} numberOfLines={1}>{user?.name}</Txt>
            <Txt muted num={false}>{user?.email}</Txt>
            <Txt size={13} muted>@{user?.username}</Txt>
          </View>
          <Badge label={t(user?.role)} />
        </Row>
      </Card>

      <PageColumns aside={(
        <View>
          <Section title={t('language')}>
            <Card><LangSwitch /></Card>
          </Section>
          <Section title={t('authChangePassword')}>
            <Card>
              <Input label={t('authCurrentPassword')} value={pw.current} onChangeText={(v) => setPw({ ...pw, current: v })} secureTextEntry keyboardType="default" autoCapitalize="none" autoComplete="current-password" />
              <Input label={t('authNewPassword')} value={pw.next} onChangeText={(v) => setPw({ ...pw, next: v })} placeholder={t('passwordHint')} secureTextEntry keyboardType="default" autoCapitalize="none" autoComplete="new-password" />
              <Button small variant="secondary" icon="lock-reset" title={t('authChangePassword')} onPress={changePassword} loading={pwBusy} disabled={!pw.current || pw.next.length < 8} style={{ alignSelf: 'flex-start' }} />
            </Card>
          </Section>
          <Button title={t('logout')} icon="logout" variant="secondary" onPress={logout} />
          <Row style={{ gap: 6, justifyContent: 'center', marginTop: 14 }}>
            <Icon name="server-network" size={14} color={colors.inkSoft} />
            <Txt size={12} muted>{API_URL}</Txt>
          </Row>
        </View>
      )}>
      <Section title={t('profile')}>
        <Card>
        <Input label={t('name')} value={name} onChangeText={setName} />
        <Input
          label={t('phone')}
          value={phone}
          onChangeText={setPhone}
          placeholder={t('phoneHint')}
          keyboardType="phone-pad"
        />
        <Select label={t('district')} value={district} options={districtOptions} onChange={setDistrict} />
        <Button
          small
          variant="secondary"
          icon="crosshairs-gps"
          title={t('useMyLocation')}
          onPress={async () => {
            const p = await getPosition();
            if (p) save({ lat: p.lat, lng: p.lng });
          }}
          style={{ alignSelf: 'flex-start' }}
        />
        </Card>
      </Section>

      {user?.role === 'farmer' ? (
        <Section title={t('payoutAccount')}>
          <Card>
          <Segmented
            value={payout.method}
            onChange={(m) => setPayout({ ...payout, method: m })}
            options={[
              { value: 'easypaisa', label: 'EasyPaisa' },
              { value: 'jazzcash', label: 'JazzCash' },
              { value: 'bank', label: 'Bank' },
            ]}
            style={{ marginBottom: 16 }}
          />
          <Input label={t('accountNumber')} value={payout.accountNumber} onChangeText={(v) => setPayout({ ...payout, accountNumber: v })} keyboardType="number-pad" />
          <Input label={t('accountTitle')} value={payout.accountTitle} onChangeText={(v) => setPayout({ ...payout, accountTitle: v })} />
          </Card>
        </Section>
      ) : null}

      <Button title={t('save')} icon="content-save-outline" onPress={() => save()} loading={busy} />
      </PageColumns>
    </Screen>
  );
}
