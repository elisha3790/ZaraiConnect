/* CNN crop disease detection: photograph a leaf -> MobileNetV2 diagnosis -> treatment plan read aloud in Urdu. */
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { api, toForm } from '../api/client';
import { pickImages } from '../hooks';
import { pick, useI18n } from '../i18n';
import { colors, radius } from '../theme';
import { Badge, Button, Card, Chips, ErrorBox, Icon, IconButton, Row, Screen, Section, Txt } from '../components/ui';
import { speak } from '../components/VoiceAssistant';
import { VoiceButton } from '../components/nav';

const DETECTABLE = ['wheat', 'rice', 'maize', 'cotton'];
const SEVERITY = {
  high: [colors.chilli, colors.chilliTint],
  medium: [colors.amber, colors.amberTint],
  low: [colors.kashi, colors.kashiTint],
  none: [colors.fieldDeep, colors.fieldTint],
};

function Item({ label, value }) {
  if (!value) return null;
  return (
    <View style={{ marginBottom: 14 }}>
      <Txt weight="bold" size={13} color={colors.fieldDeep} style={{ marginBottom: 2 }}>{label}</Txt>
      <Txt>{value}</Txt>
    </View>
  );
}

export function TreatmentCard({ result }) {
  const { t, lang } = useI18n();
  const tr = result.treatment;
  const [fg, bg] = SEVERITY[tr?.severity] || SEVERITY.medium;
  const pct = Math.round(result.confidence * 100);
  return (
    <>
      <View style={[styles.verdict, { backgroundColor: bg }]}>
        <Row between style={{ gap: 12, alignItems: 'flex-start' }}>
          <Txt variant="title" size={lang === 'ur' ? 20 : 28} color={fg} style={{ flex: 1 }}>{pick(tr.name, lang)}</Txt>
          <Badge label={`${pct}%`} color={fg} bg={colors.slip} />
        </Row>
        <View style={styles.meter} accessibilityLabel={`${t('confidence')} ${pct}%`}>
          <View style={{ width: `${pct}%`, height: 6, borderRadius: 3, backgroundColor: fg }} />
        </View>
        <Txt style={{ marginTop: 10 }}>{pick(tr.summary, lang)}</Txt>
        <Button small icon="volume-high" title={t('listen')} variant="secondary" onPress={() => speak(pick(tr.summary, lang), lang)} style={{ alignSelf: 'flex-start', marginTop: 10, borderColor: fg }} />
      </View>
      <Card>
        <Item label={t('symptoms')} value={pick(tr.symptoms, lang)} />
        {!tr.healthy ? (
          <>
            <Item label={t('spray')} value={tr.treatment.spray} />
            <Item label={t('dose')} value={tr.treatment.dose} />
            <Item label={t('method')} value={tr.treatment.method} />
          </>
        ) : (
          <Item label={t('method')} value={tr.treatment.method} />
        )}
        <Item label={t('fertilizer')} value={tr.treatment.fertilizer} />
        {!tr.healthy ? <Item label={t('safety')} value={pick(tr.safety, lang)} /> : null}
        <Txt muted size={12}>{pick(tr.disclaimer, lang)}</Txt>
        {!tr.reviewed ? (
          <Row style={{ gap: 6, marginTop: 8, alignItems: 'flex-start' }}>
            <Icon name="alert-outline" size={16} color={colors.amber} />
            <Txt size={12} color={colors.amber} weight="semibold" style={{ flex: 1 }}>{t('notReviewed')}</Txt>
          </Row>
        ) : null}
      </Card>
    </>
  );
}

/** Empty viewfinder: four corner brackets around the hint. */
function Viewfinder({ text }) {
  const c = { position: 'absolute', width: 28, height: 28, borderColor: colors.field };
  return (
    <View style={styles.finder}>
      <View style={[c, { top: 14, left: 14, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 8 }]} />
      <View style={[c, { top: 14, right: 14, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 8 }]} />
      <View style={[c, { bottom: 14, left: 14, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 8 }]} />
      <View style={[c, { bottom: 14, right: 14, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 8 }]} />
      <Icon name="leaf" size={44} color={colors.field} />
      <Txt center muted style={{ marginTop: 10, maxWidth: 260 }}>{text}</Txt>
    </View>
  );
}

export default function Disease() {
  const { t, lang } = useI18n();
  const params = useLocalSearchParams();
  const [crop, setCrop] = useState(DETECTABLE.find((c) => params.crop?.startsWith(c)) || '');
  const [photo, setPhoto] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function choose(camera) {
    const [asset] = await pickImages({ camera });
    if (asset) {
      setPhoto(asset);
      setResult(null);
      setError(null);
    }
  }

  async function analyze() {
    setBusy(true);
    setError(null);
    try {
      const r = await api.upload('/disease/detect', toForm({ crop }, { image: photo }));
      setResult(r);
      const text = r.treatment ? pick(r.treatment.summary, lang) : pick(r.message, lang);
      if (text) speak(text, lang);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const names = { wheat: lang === 'ur' ? 'گندم' : 'Wheat', rice: lang === 'ur' ? 'دھان' : 'Rice', maize: lang === 'ur' ? 'مکئی' : 'Maize', cotton: lang === 'ur' ? 'کپاس' : 'Cotton' };

  return (
    <Screen>
      <Stack.Screen options={{ title: t('detectDisease'), headerRight: () => (<Row><IconButton icon="history" label={t('scanHistory')} onPress={() => router.push('/disease-history')} /><VoiceButton /></Row>) }} />
      <Txt weight="semibold" size={14} style={{ marginBottom: 8 }}>{t('whichCrop')}</Txt>
      <Chips value={crop} onChange={setCrop} options={[{ value: '', label: '?' }, ...DETECTABLE.map((c) => ({ value: c, label: names[c] }))]} style={{ marginBottom: 16 }} />

      {photo ? <Image source={{ uri: photo.uri }} style={styles.photo} resizeMode="cover" accessibilityIgnoresInvertColors /> : <Viewfinder text={t('takeLeafPhoto')} />}

      <Row style={{ gap: 8, marginTop: 12 }}>
        <Button icon="camera-outline" title={t('camera')} onPress={() => choose(true)} style={{ flex: 1 }} />
        <Button icon="image-multiple-outline" title={t('gallery')} variant="secondary" onPress={() => choose(false)} style={{ flex: 1 }} />
      </Row>
      {photo ? <Button icon="line-scan" title={busy ? t('analyzing') : t('analyze')} variant="tonal" onPress={analyze} loading={busy} style={{ marginTop: 8 }} /> : null}

      <View style={{ marginTop: 20 }}>
        <ErrorBox error={error} />
        {result && !result.treatment ? (
          <Card tone="warn">
            <Txt color={colors.amber} weight="semibold">{pick(result.message, lang)}</Txt>
          </Card>
        ) : null}
        {result?.treatment ? <TreatmentCard result={result} /> : null}
        {result?.top?.length > 1 ? (
          <Section title={t('otherPossibilities')}>
            {result.top.slice(1).map((p) => (
              <Row between key={p.label} style={{ paddingVertical: 6 }}>
                <Txt>{pick(p.name, lang)}</Txt>
                <Txt num weight="bold" size={16} muted>{Math.round(p.confidence * 100)}%</Txt>
              </Row>
            ))}
          </Section>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  finder: { height: 240, borderRadius: radius.lg, backgroundColor: colors.slip, borderWidth: 1, borderColor: colors.rule, alignItems: 'center', justifyContent: 'center', padding: 24 },
  photo: { width: '100%', height: 280, borderRadius: radius.lg },
  verdict: { borderRadius: radius.lg, padding: 16, marginBottom: 12 },
  meter: { height: 6, borderRadius: 3, backgroundColor: 'rgba(20,36,26,0.12)', marginTop: 12, overflow: 'hidden' },
});
