/* Email + username/password login. Registration also takes a name, role, district and optional contact number. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Icon, Input, Row, Segmented, Select, Txt } from '../components/ui';
import AuthFrame from '../components/AuthFrame';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { getPosition } from '../hooks';
import { useI18n } from '../i18n';
import { colors, radius } from '../theme';
import { notify } from '../dialogs';

function Header({ title, sub }) {
  const { lang } = useI18n();
  return (
    <View style={{ marginBottom: 24 }}>
      <Txt variant="headline" size={lang === 'ur' ? 28 : 34}>{title}</Txt>
      {sub ? <Txt muted style={{ marginTop: 4 }}>{sub}</Txt> : null}
    </View>
  );
}

export default function Login() {
  const { t, lang } = useI18n();
  const { login, districtOptions } = useApp();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [form, setForm] = useState({
    username: '',
    name: '',
    email: '',
    password: '',
    phone: '',
    role: 'farmer',
    district: 'attock',
  });
  const [gps, setGps] = useState(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  function switchMode(next) {
    setMode(next);
    setErrors({});
  }

  async function submit() {
    if (busy || (mode === 'login' && (!identifier.trim() || !password))) return;
    setBusy(true);
    setErrors({});
    try {
      if (mode === 'login') {
        const r = await api.post('/auth/login', { identifier, password });
        await login(r.token, r.user);
        return;
      }

      const { phone, ...registration } = form;
      const body = {
        ...registration,
        ...(phone ? { phone } : {}),
        ...(gps ? { lat: gps.lat, lng: gps.lng } : {}),
        language: lang,
      };
      const r = await api.post('/auth/register', body);
      await login(r.token, r.user);
    } catch (e) {
      if (e.details) setErrors(Object.fromEntries(e.details.map((d) => [d.field, d.message])));
      else notify(t('error'), e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame compact>
      <Header
        title={mode === 'login' ? t('signIn') : t('newAccount')}
        sub={mode === 'login' ? t('signInSub') : t('createAccountSub')}
      />
      <Segmented
        value={mode}
        onChange={switchMode}
        options={[
          { value: 'login', label: t('signIn') },
          { value: 'register', label: t('createAccount') },
        ]}
        style={{ marginBottom: 20 }}
      />

      {mode === 'login' ? (
        <>
          <Input
            label={t('emailOrUsername')}
            value={identifier}
            onChangeText={setIdentifier}
            placeholder={t('emailHint')}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            error={errors.identifier}
            autoFocus
          />
          <Input
            label={t('password')}
            value={password}
            onChangeText={setPassword}
            placeholder={t('passwordHint')}
            secureTextEntry
            keyboardType="default"
            returnKeyType="go"
            onSubmitEditing={submit}
            autoCapitalize="none"
            error={errors.password}
          />
          <Button
            title={t('signIn')}
            icon="login"
            onPress={submit}
            loading={busy}
            disabled={!identifier.trim() || !password}
          />
          <Button
            title={t('noAccount')}
            icon="account-plus-outline"
            variant="ghost"
            onPress={() => switchMode('register')}
            style={{ marginTop: 8 }}
          />
        </>
      ) : (
        <>
          <Input
            label={t('username')}
            value={form.username}
            onChangeText={set('username')}
            placeholder={t('usernameHint')}
            keyboardType="default"
            autoCapitalize="none"
            autoCorrect={false}
            error={errors.username}
          />
          <Input label={t('name')} value={form.name} onChangeText={set('name')} error={errors.name} />
          <Input
            label={t('email')}
            value={form.email}
            onChangeText={set('email')}
            placeholder={t('emailHint')}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            error={errors.email}
          />
          <Input
            label={t('password')}
            value={form.password}
            onChangeText={set('password')}
            placeholder={t('passwordHint')}
            secureTextEntry
            keyboardType="default"
            autoCapitalize="none"
            error={errors.password}
          />
          <Input
            label={t('phone')}
            value={form.phone}
            onChangeText={set('phone')}
            placeholder={t('phoneHint')}
            keyboardType="phone-pad"
            error={errors.phone}
          />

          <Txt weight="semibold" size={14} style={{ marginBottom: 8, marginTop: 4 }}>{t('iAm')}</Txt>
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
          <Row style={{ marginBottom: 12, marginTop: 12 }}>
            <Button
              small
              variant={gps ? 'tonal' : 'secondary'}
              icon={gps ? 'check' : 'crosshairs-gps'}
              title={gps ? t('locationSet') : t('useMyLocation')}
              onPress={async () => setGps(await getPosition())}
            />
          </Row>

          <Button
            title={t('createAccount')}
            icon="account-plus-outline"
            onPress={submit}
            loading={busy}
            disabled={!form.username || !form.name || !form.email || !form.password}
          />
          <Button
            title={t('haveAccount')}
            icon="login"
            variant="ghost"
            onPress={() => switchMode('login')}
            style={{ marginTop: 8 }}
          />
        </>
      )}
    </AuthFrame>
  );
}
