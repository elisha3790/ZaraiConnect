/*
 * Sign in, sign up and password reset.
 *
 * Sign-up is two steps: the form is sent to the API, which emails a 6-digit code to the address;
 * the account is created only after the code is entered here. Forgot-password works the same way.
 */
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Icon, Input, Row, Segmented, Select, Txt } from '../components/ui';
import AuthFrame from '../components/AuthFrame';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { getPosition } from '../hooks';
import { useI18n } from '../i18n';
import { colors, radius } from '../theme';
import { notify } from '../dialogs';
import { useLocalSearchParams } from 'expo-router';
import { handledTickets, startGoogleSignIn } from '../auth/google';

const emailPattern = /^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const onlyDigits = (v) => v.replace(/\D/g, '').slice(0, 6);

function Header({ title, sub }) {
  const { lang } = useI18n();
  return (
    <View style={{ marginBottom: 24 }}>
      <Txt variant="headline" size={lang === 'ur' ? 28 : 34}>{title}</Txt>
      {sub ? <Txt muted style={{ marginTop: 4 }}>{sub}</Txt> : null}
    </View>
  );
}

/** Seconds left before another code may be requested. */
function useCountdown() {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return undefined;
    const id = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);
  return [left, setLeft];
}

function CodeInput({ value, onChange, error, onSubmit }) {
  const { t } = useI18n();
  return (
    <Input
      label={t('authCode')}
      value={value}
      onChangeText={(v) => onChange(onlyDigits(v))}
      placeholder="123456"
      keyboardType="number-pad"
      textContentType="oneTimeCode"
      autoComplete="one-time-code"
      maxLength={6}
      returnKeyType="done"
      onSubmitEditing={onSubmit}
      error={error}
      autoFocus
      style={{ letterSpacing: 6 }}
    />
  );
}

export default function Login() {
  const { t, lang } = useI18n();
  const { login, districtOptions } = useApp();
  // 'login' | 'register' | 'verify' (sign-up code) | 'forgot' | 'reset' (reset code + new password)
  const [mode, setMode] = useState('login');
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
  const [codeEmail, setCodeEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [devCode, setDevCode] = useState('');
  const [resendIn, startCooldown] = useCountdown();
  const [googleOn, setGoogleOn] = useState(false);
  const [google, setGoogle] = useState(null); // { ticket, email } while a new Google user fills in the profile
  const { googleTicket, googleError } = useLocalSearchParams();

  useEffect(() => {
    let live = true;
    api.get('/auth/google/config').then((r) => live && setGoogleOn(Boolean(r.enabled))).catch(() => {});
    return () => { live = false; };
  }, []);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  function go(next) {
    if (next !== 'register') setGoogle(null);
    setMode(next);
    setErrors({});
    setCode('');
    setDevCode('');
  }

  // Fields shown on each screen; an error for a field that is not on screen is shown as a dialog.
  const VISIBLE = {
    login: ['identifier', 'password'],
    register: ['username', 'name', 'email', 'password', 'phone', 'district'],
    verify: ['code'],
    reset: ['code', 'password'],
    forgot: ['email'],
  };

  // The API answers in English; show the code errors in the app's language.
  function codeMessage(message) {
    const left = /(\d+) tr(?:y|ies) left/.exec(message);
    if (left) return t('authCodeWrong', { n: left[1] });
    if (/expired|too many|new code/i.test(message)) return t('authCodeExpired');
    return message;
  }

  function showError(error) {
    const details = Array.isArray(error.details) ? error.details.filter((d) => d.field) : [];
    const wait = details.find((d) => d.retryAfter)?.retryAfter;
    if (wait) startCooldown(wait);
    const inline = details.filter((d) => VISIBLE[mode]?.includes(d.field));
    if (inline.length) setErrors(Object.fromEntries(inline.map((d) => [d.field, d.field === 'code' ? codeMessage(d.message) : d.message])));
    else notify(t('error'), wait ? t('authCodeWait', { s: wait }) : error.message);
  }

  function codeSent(r, next) {
    setCodeEmail(r.email);
    setDevCode(r.devCode || '');
    setCode('');
    setErrors({});
    startCooldown(r.resendIn || 60);
    setMode(next);
  }

  async function run(task) {
    if (busy) return;
    setBusy(true);
    setErrors({});
    try {
      await task();
    } catch (e) {
      showError(e);
    } finally {
      setBusy(false);
    }
  }

  // ---- Continue with Google ----
  const redeemGoogleTicket = (ticket) => run(async () => {
    if (handledTickets.has(ticket)) return;
    handledTickets.add(ticket);
    const r = await api.post('/auth/google/exchange', { ticket });
    if (r.token) {
      await login(r.token, r.user);
      return;
    }
    setGoogle({ ticket, email: r.email });
    setForm((f) => ({ ...f, email: r.email, name: f.name || r.name || '', password: '' }));
    setErrors({});
    setMode('register');
  });

  const googleSignIn = () => run(async () => {
    const r = await startGoogleSignIn();
    if (r.ticket) {
      setBusy(false);
      await redeemGoogleTicket(r.ticket);
    } else if (r.error) {
      notify(t('error'), t(r.error === 'cancelled' ? 'authGoogleCancelled' : 'authGoogleFailed'));
    }
  });

  // Returning from Google on the web (or via the phone's return link).
  const pendingTicket = typeof googleTicket === 'string' ? googleTicket : '';
  const pendingError = typeof googleError === 'string' ? googleError : '';
  useEffect(() => {
    if (pendingTicket) Promise.resolve().then(() => redeemGoogleTicket(pendingTicket));
    else if (pendingError) notify(t('error'), t(pendingError === 'cancelled' ? 'authGoogleCancelled' : 'authGoogleFailed'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingTicket, pendingError]);

  const completeGoogle = () => run(async () => {
    const { phone, email: _email, password: _password, ...profile } = form;
    const r = await api.post('/auth/google/complete', {
      ticket: google.ticket,
      profile: { ...profile, ...(phone ? { phone } : {}), ...(gps ? { lat: gps.lat, lng: gps.lng } : {}), language: lang },
    });
    await login(r.token, r.user);
  });

  const googleButton = googleOn ? (
    <>
      <Row style={{ gap: 10, marginVertical: 14 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.rule }} />
        <Txt size={13} muted>{t('authOr')}</Txt>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.rule }} />
      </Row>
      <Button title={t('authContinueGoogle')} icon="google" variant="secondary" onPress={googleSignIn} disabled={busy} />
    </>
  ) : null;

  const signIn = () => run(async () => {
    const candidate = identifier.trim();
    if (!candidate || !password) return;
    if (candidate.includes('@') && !emailPattern.test(candidate)) {
      setErrors({ identifier: t('authInvalidEmail') });
      return;
    }
    try {
      const r = await api.post('/auth/login', { identifier: candidate, password });
      await login(r.token, r.user);
    } catch (e) {
      // Signed up but never entered the code: take them to the code screen.
      if (e.status === 403 && e.details?.[0]?.field === 'identifier') {
        setCodeEmail(candidate.toLowerCase());
        go('verify');
        notify(t('email'), t('authNotVerified'));
        return;
      }
      throw e;
    }
  });

  const register = () => run(async () => {
    const email = form.email.trim();
    if (!emailPattern.test(email)) {
      setErrors({ email: t('authInvalidEmail') });
      return;
    }
    const { phone, ...profile } = form;
    const r = await api.post('/auth/register', {
      ...profile,
      email,
      ...(phone ? { phone } : {}),
      ...(gps ? { lat: gps.lat, lng: gps.lng } : {}),
      language: lang,
    });
    codeSent(r, 'verify');
  });

  const verify = () => run(async () => {
    if (code.length !== 6) return;
    const r = await api.post('/auth/register/verify', { email: codeEmail, code });
    await login(r.token, r.user);
  });

  const resend = (purpose) => run(async () => {
    const r = await api.post('/auth/code/resend', { email: codeEmail, purpose });
    codeSent(r, purpose === 'register' ? 'verify' : 'reset');
    notify(t('email'), t('authCodeResent'));
  });

  const forgot = () => run(async () => {
    const email = (codeEmail || identifier).trim();
    if (!emailPattern.test(email)) {
      setErrors({ email: t('authInvalidEmail') });
      return;
    }
    const r = await api.post('/auth/password/forgot', { email });
    codeSent(r, 'reset');
  });

  const reset = () => run(async () => {
    if (code.length !== 6 || newPassword.length < 8) return;
    const r = await api.post('/auth/password/reset', { email: codeEmail, code, password: newPassword });
    await login(r.token, r.user);
    notify(t('email'), t('authPasswordChanged'));
  });

  const resendButton = (purpose) => (
    <Button
      title={resendIn > 0 ? t('authResendIn', { s: resendIn }) : t('authResendCode')}
      icon="email-sync-outline"
      variant="secondary"
      onPress={() => resend(purpose)}
      disabled={busy || resendIn > 0}
      style={{ marginTop: 8 }}
    />
  );

  const devHint = devCode ? (
    <View style={{ backgroundColor: colors.fieldTint, borderRadius: radius.md, padding: 12, marginBottom: 12 }}>
      <Txt size={14} color={colors.fieldDeep}>{t('authDevCode', { code: devCode })}</Txt>
    </View>
  ) : null;

  if (mode === 'verify' || mode === 'reset') {
    const signUp = mode === 'verify';
    return (
      <AuthFrame compact>
        <Header title={signUp ? t('authCodeTitle') : t('authForgotTitle')} sub={signUp ? t('authCodeSent', { email: codeEmail }) : t('authResetSent', { email: codeEmail })} />
        {devHint}
        <CodeInput value={code} onChange={setCode} error={errors.code} onSubmit={signUp ? verify : undefined} />
        {signUp ? null : (
          <Input
            label={t('authNewPassword')}
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder={t('passwordHint')}
            secureTextEntry
            keyboardType="default"
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={reset}
            error={errors.password}
          />
        )}
        <Button
          title={signUp ? t('authVerifyCreate') : t('authResetPassword')}
          icon={signUp ? 'check-decagram' : 'lock-reset'}
          onPress={signUp ? verify : reset}
          loading={busy}
          disabled={code.length !== 6 || (!signUp && newPassword.length < 8)}
        />
        {resendButton(signUp ? 'register' : 'reset')}
        <Button
          title={signUp ? t('authChangeEmail') : t('authBackToSignIn')}
          icon="arrow-left"
          variant="ghost"
          onPress={() => go(signUp ? 'register' : 'login')}
          disabled={busy}
          style={{ marginTop: 8 }}
        />
      </AuthFrame>
    );
  }

  if (mode === 'forgot') {
    return (
      <AuthFrame compact>
        <Header title={t('authForgotTitle')} sub={t('authForgotSub')} />
        <Input
          label={t('email')}
          value={codeEmail}
          onChangeText={setCodeEmail}
          placeholder={t('emailHint')}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          returnKeyType="send"
          onSubmitEditing={forgot}
          error={errors.email}
          autoFocus
        />
        <Button title={t('authSendCode')} icon="email-fast-outline" onPress={forgot} loading={busy} disabled={!codeEmail.trim()} />
        <Button title={t('authBackToSignIn')} icon="arrow-left" variant="ghost" onPress={() => go('login')} disabled={busy} style={{ marginTop: 8 }} />
      </AuthFrame>
    );
  }

  return (
    <AuthFrame compact>
      <Header
        title={mode === 'login' ? t('signIn') : google ? t('authGoogleFinish') : t('newAccount')}
        sub={mode === 'login' ? t('signInSub') : google ? t('authGoogleFinishSub', { email: google.email }) : t('createAccountSub')}
      />
      {google ? null : <Segmented
        value={mode}
        onChange={go}
        options={[
          { value: 'login', label: t('signIn') },
          { value: 'register', label: t('createAccount') },
        ]}
        style={{ marginBottom: 20 }}
      />}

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
            autoComplete="username"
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
            onSubmitEditing={signIn}
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
            error={errors.password}
          />
          <Button
            title={t('signIn')}
            icon="login"
            onPress={signIn}
            loading={busy}
            disabled={!identifier.trim() || !password}
          />
          {googleButton}
          <Button
            title={t('authForgot')}
            icon="lock-question"
            variant="ghost"
            onPress={() => {
              setCodeEmail(identifier.includes('@') ? identifier.trim() : '');
              go('forgot');
            }}
            style={{ marginTop: 8 }}
          />
          <Button
            title={t('noAccount')}
            icon="account-plus-outline"
            variant="ghost"
            onPress={() => go('register')}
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
          <Input label={t('name')} value={form.name} onChangeText={set('name')} error={errors.name} autoComplete="name" />
          {google ? null : (
            <>
              <Input
                label={t('email')}
                value={form.email}
                onChangeText={set('email')}
                placeholder={t('emailHint')}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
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
                autoComplete="new-password"
                textContentType="newPassword"
                error={errors.password}
              />
            </>
          )}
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
            icon={google ? 'account-check-outline' : 'email-fast-outline'}
            onPress={google ? completeGoogle : register}
            loading={busy}
            disabled={busy || !form.username || !form.name || (!google && (!form.email || form.password.length < 8))}
          />
          {google ? null : googleButton}
          <Button
            title={t('haveAccount')}
            icon="login"
            variant="ghost"
            onPress={() => go('login')}
            style={{ marginTop: 8 }}
          />
        </>
      )}
    </AuthFrame>
  );
}
