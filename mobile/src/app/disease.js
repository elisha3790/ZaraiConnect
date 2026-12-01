/* CNN crop disease detection: photograph a leaf -> MobileNetV2 diagnosis -> treatment plan read aloud in Urdu. */
import { useState } from 'react';
import { Image, Linking, StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { api, toForm } from '../api/client';
import { pickImages } from '../hooks';
import { pick, useI18n } from '../i18n';
import { colors, radius } from '../theme';
import { Badge, Button, Card, Chips, ErrorBox, Icon, IconButton, PageColumns, Row, Screen, Section, Txt } from '../components/ui';
import { speak } from '../components/VoiceAssistant';
import { VoiceButton } from '../components/nav';
import { notify } from '../dialogs';

const CROPS = {
  wheat: { en: 'Wheat', ur: 'گندم' },
  rice: { en: 'Rice', ur: 'دھان' },
  maize: { en: 'Maize', ur: 'مکئی' },
  cotton: { en: 'Cotton', ur: 'کپاس' },
};
const DETECTABLE = Object.keys(CROPS);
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
  const [fg, bg] = SEVERITY[tr.severity] || SEVERITY.medium;
  const pct = Math.round(result.confidence * 100);
  const guidance = tr.treatment;
  const text = (field) => typeof field === 'string' ? field : pick(field, lang);
  return (
    <>
      <View style={[styles.verdict, { backgroundColor: bg }]}>
        <Txt size={13} weight="bold" color={fg}>{tr.healthy ? t('scanResult') : t('possibleDiagnosis')}</Txt>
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
      <Section title={tr.healthy ? t('cropCare') : t('treatmentManagement')}>
        <Card>
          <Item label={t('crop')} value={pick(CROPS[tr.crop], lang)} />
          <Item label={t('symptoms')} value={pick(tr.symptoms, lang)} />
          <Item label={t('managementMethods')} value={text(guidance.method)} />
          <Item label={t('organicOption')} value={text(guidance.organic)} />
          <Item label={t('chemicalOptions')} value={text(guidance.spray ?? guidance.chemicalNote)} />
          <Item label={t('safety')} value={pick(tr.safety, lang)} />
          <Item label={t('fertilizer')} value={text(guidance.fertilizer)} />
          <Item label={t('preventionTips')} value={text(guidance.prevention)} />
          <Item label={t('additionalCare')} value={text(guidance.care)} />
          {tr.disclaimer ? <Txt muted size={12}>{pick(tr.disclaimer, lang)}</Txt> : null}
          {tr.sources?.length ? (
            <View style={{ marginTop: 12, gap: 5 }}>
              <Txt size={13} weight="bold" color={colors.fieldDeep}>{t('guidanceSources')}</Txt>
              {tr.sources.map(({ name, url }) => (
                <Button key={url} small variant="ghost" title={name} icon="open-in-new"
                  onPress={() => Linking.openURL(url).catch(() => notify(t('error'), t('sourceLinkUnavailable')))}
                  style={{ alignSelf: 'flex-start' }}
                />
              ))}
            </View>
          ) : null}
        </Card>
      </Section>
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
    setResult(null);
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

  function selectCrop(next) {
    if (busy || next === crop) return;
    setCrop(next);
    setResult(null);
    setError(null);
  }

  const capture = (
    <Card>
      <Txt weight="bold" size={14} style={{ marginBottom: 8 }}>{t('whichCrop')}</Txt>
      <Chips value={crop} onChange={selectCrop} options={[{ value: '', label: '?' }, ...DETECTABLE.map((c) => ({ value: c, label: pick(CROPS[c], lang) }))]} style={{ marginBottom: 16 }} />

      {photo ? <Image source={{ uri: photo.uri }} style={styles.photo} resizeMode="cover" accessibilityIgnoresInvertColors /> : <Viewfinder text={t('takeLeafPhoto')} />}

      <Row style={{ gap: 8, marginTop: 12 }}>
        <Button icon="camera-outline" title={t('camera')} onPress={() => choose(true)} disabled={busy} style={{ flex: 1 }} />
        <Button icon="image-multiple-outline" title={t('gallery')} variant="secondary" onPress={() => choose(false)} disabled={busy} style={{ flex: 1 }} />
      </Row>
      {photo ? <Button icon="line-scan" title={busy ? t('analyzing') : t('analyze')} variant="tonal" onPress={analyze} loading={busy} style={{ marginTop: 8 }} /> : null}
    </Card>
  );

  const possibilities = (result?.top || []).slice(result?.confident ? 1 : 0);
  const scanResults = result || error ? (
      <View>
        <ErrorBox error={error} />
        {result && !result.treatment ? (
          <Card tone={result.message ? 'warn' : 'tint'}>
            {result.message ? (
              <>
                <Txt variant="heading" color={colors.amber}>{t('uncertainScan')}</Txt>
                <Txt muted style={{ marginTop: 8 }}>{pick(result.message, lang)}</Txt>
              </>
            ) : (
              <>
                <Txt variant="heading">{result.label?.split('__').at(-1).replace(/_/g, ' ')}</Txt>
                <Txt weight="semibold">{t('confidence')} · {Math.round(result.confidence * 100)}%</Txt>
                <Txt muted style={{ marginTop: 8 }}>{t('noTreatmentAdvice')}</Txt>
              </>
            )}
          </Card>
        ) : null}
        {result?.treatment ? <TreatmentCard result={result} /> : null}
        {possibilities.length ? (
          <Section title={t(result.confident ? 'otherPossibilities' : 'possibleMatches')}>
            {possibilities.map((p) => (
              <Row between key={p.label} style={{ paddingVertical: 6 }}>
                <Txt>{pick(p.name, lang)}</Txt>
                <Txt num weight="bold" size={16} muted>{Math.round(p.confidence * 100)}%</Txt>
              </Row>
            ))}
          </Section>
        ) : null}
      </View>
  ) : null;
  return (
    <Screen>
      <Stack.Screen options={{ title: t('detectDisease'), headerRight: () => (<Row><IconButton icon="history" label={t('scanHistory')} onPress={() => router.push('/disease-history')} /><VoiceButton /></Row>) }} />
      <PageColumns aside={scanResults}>{capture}</PageColumns>
    </Screen>
  );
}

const styles = StyleSheet.create({
  finder: { height: 240, borderRadius: radius.lg, backgroundColor: colors.fieldTint, borderWidth: 1, borderColor: colors.rule, alignItems: 'center', justifyContent: 'center', padding: 24 },
  photo: { width: '100%', height: 280, borderRadius: radius.lg },
  verdict: { borderRadius: radius.lg, padding: 16, marginBottom: 12 },
  meter: { height: 6, borderRadius: 3, backgroundColor: 'rgba(20,36,26,0.12)', marginTop: 12, overflow: 'hidden' },
});
