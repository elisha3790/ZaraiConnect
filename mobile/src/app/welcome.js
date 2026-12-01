import { router } from 'expo-router';
import AuthFrame from '../components/AuthFrame';
import { Button, Txt } from '../components/ui';
import LangSwitch from '../components/LangSwitch';
import { useI18n } from '../i18n';

export default function Welcome() {
  const { t, lang } = useI18n();
  return (
    <AuthFrame>
      <Txt variant="headline" style={{ marginBottom: 14 }}>{t('chooseLanguage')}</Txt>
      <LangSwitch style={{ marginBottom: 16 }} />
      <Button title={t('continue')} icon={lang === 'ur' ? 'arrow-left' : 'arrow-right'} onPress={() => router.push('/login')} />
    </AuthFrame>
  );
}
