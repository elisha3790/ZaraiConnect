/* Phone + OTP login. New numbers also complete registration (name, CNIC, role, district) on this screen. */
import { useState } from 'react';
import { Button, Card, Icon, Input, Row, Screen, Select, Txt } from '../components/ui';
import { Pressable, View } from 'react-native';
import { LogoMark } from '../components/Mark';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { getPosition } from '../hooks';
import { useI18n } from '../i18n';
import { colors, radius } from '../theme';
import { notify } from '../dialogs';

const formatCnic = (v) => {
  const d = v.replace(/\D/g, '').slice(0, 13);
  return [d.slice(0, 5), d.slice(5, 12), d.slice(12)].filter(Boolean).join('-');
};

function Header({ title, sub }) {
  const { lang } = useI18n();
  return (
    <View style={{ marginBottom: 24 }}>
      <LogoMark size={48} />
      <Txt variant="headline" size={lang === 'ur' ? 28 : 36} style={{ marginTop: 16 }}>{title}</Txt>
      {sub ? <Txt muted style={{ marginTop: 4 }}>{sub}</Txt> : null}
    </View>
  );
}

export default function Login() {
  const { t, lang } = useI18n();
  const { login, districtOptions } = useApp();
  const [step, setStep] = useState('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState(null);
  const [isRegistered, setIsRegistered] = useState(true);
  const [form, setForm] = useState({ name: '', cnic: '', role: 'farmer', district: 'attock' });
  const [gps, setGps] = useState(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  async function requestCode() {
    setBusy(true);
    setErrors({});
    try {
      const r = await api.post('/auth/otp/request', { phone });
      setPhone(r.phone);
      setIsRegistered(r.isRegistered);
      setDevCode(r.devCode || null);
      setStep('code');
    } catch (e) {
      setErrors({ phone: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setBusy(true);
    setErrors({});
    try {
      const body = { phone, code };
      if (!isRegistered) Object.assign(body, form, gps ? { lat: gps.lat, lng: gps.lng } : {}, { language: lang });
      const r = await api.post('/auth/otp/verify', body);
      await login(r.token, r.user);
    } catch (e) {
      if (e.details) setErrors(Object.fromEntries(e.details.map((d) => [d.field, d.message])));
      else notify(t('error'), e.message);
    } finally {
      setBusy(false);
    }
  }

  if (step === 'phone') {
    return (
      <Screen>
        <Header title={t('appName')} sub={t('tagline')} />
        <Input label={t('phone')} value={phone} onChangeText={setPhone} placeholder={t('phoneHint')} keyboardType="phone-pad" error={errors.phone} autoFocus />
        <Button title={t('sendCode')} icon="message-text-outline" onPress={requestCode} loading={busy} disabled={phone.replace(/\D/g, '').length < 10} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title={t('code')} sub={t('enterCode', { phone })} />
      {devCode ? (
        <Card tone="warn">
          <Row style={{ gap: 10 }}>
            <Icon name="information-outline" size={22} color={colors.amber} />
            <Txt weight="semibold" color={colors.amber} style={{ flex: 1 }}>{t('devCode', { code: devCode })}</Txt>
          </Row>
        </Card>
      ) : null}
      <Input
        label={t('code')}
        value={code}
        onChangeText={setCode}
        keyboardType="number-pad"
        maxLength={6}
        error={errors.code}
        style={{ fontFamily: 'Display-700', fontSize: 28, letterSpacing: 8 }}
      />

      {!isRegistered ? (
        <>
          <Txt variant="heading" style={{ marginTop: 8, marginBottom: 12 }}>{t('newAccount')}</Txt>
          <Input label={t('name')} value={form.name} onChangeText={set('name')} error={errors.name} />
          <Input
            label={t('cnic')}
            value={form.cnic}
            onChangeText={(v) => set('cnic')(formatCnic(v))}
            placeholder="37101-1234567-1"
            keyboardType="number-pad"
            error={errors.cnic}
          />
          <Txt weight="semibold" size={14} style={{ marginBottom: 8 }}>{t('iAm')}</Txt>
          <Row style={{ gap: 10, marginBottom: 16, alignItems: 'stretch' }}>
            {[
              ['farmer', 'barley'],
              ['buyer', 'storefront-outline'],
            ].map(([role, icon]) => {
              const on = form.role === role;
              return (
                <Pressable
                  key={role}
                  onPress={() => set('role')(role)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={{ flex: 1, minHeight: 96, borderRadius: radius.lg, borderWidth: 1.5, borderColor: on ? colors.field : colors.rule, backgroundColor: on ? colors.fieldTint : colors.slip, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 12 }}
                >
                  <Icon name={icon} size={32} color={on ? colors.field : colors.inkSoft} />
                  <Txt weight="bold" size={16} color={on ? colors.fieldDeep : colors.ink}>{t(role)}</Txt>
                </Pressable>
              );
            })}
          </Row>
          <Select label={t('district')} value={form.district} options={districtOptions} onChange={set('district')} error={errors.district} />
          <Row style={{ marginBottom: 12 }}>
            <Button
              small
              variant={gps ? 'tonal' : 'secondary'}
              icon={gps ? 'check' : 'crosshairs-gps'}
              title={gps ? t('locationSet') : t('useMyLocation')}
              onPress={async () => setGps(await getPosition())}
            />
          </Row>
        </>
      ) : null}

      <Button title={t('verify')} icon="check-circle-outline" onPress={verify} loading={busy} disabled={code.length !== 6} />
      <Button title={t('resend')} variant="ghost" onPress={requestCode} disabled={busy} />
    </Screen>
  );
}
