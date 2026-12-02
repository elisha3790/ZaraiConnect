/* CNN crop disease detection: photograph a leaf -> MobileNetV2 diagnosis -> treatment plan read aloud in Urdu. */
import { useRef, useState } from 'react';
import { Image, Linking, StyleSheet, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { api, toForm } from '../api/client';
import { pickImages, useLoader } from '../hooks';
import { pick, useI18n } from '../i18n';
import { colors, radius } from '../theme';
import { Badge, Button, Card, Chips, ErrorBox, Icon, IconButton, Loading, PageColumns, Row, Screen, Section, Select, Txt } from '../components/ui';
import { speak } from '../components/VoiceAssistant';
import { VoiceButton } from '../components/nav';
import { notify } from '../dialogs';

const CROPS = {
  wheat: { en: 'Wheat', ur: 'گندم' },
  rice: { en: 'Rice', ur: 'دھان' },
  maize: { en: 'Maize', ur: 'مکئی' },
  cotton: { en: 'Cotton', ur: 'کپاس' },
};
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAIZE_SIGN_OPTIONS = [
  ['', 'diseaseMaizeUnsure'],
  ['rectangular_spots', 'diseaseMaizeRectangular'],
  ['raised_pustules', 'diseaseMaizePustules'],
  ['long_lesions', 'diseaseMaizeLong'],
  ['no_visible_signs', 'diseaseSymptomsNo'],
];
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
          <Badge label={`${t('diseaseModelScore')} ${pct}%`} color={fg} bg={colors.slip} />
        </Row>
        <View style={styles.meter} accessibilityLabel={`${t('diseaseModelScore')} ${pct}%`}>
          <View style={{ width: `${pct}%`, height: 6, borderRadius: 3, backgroundColor: fg }} />
        </View>
        <Txt style={{ marginTop: 10 }}>{pick(tr.summary, lang)}</Txt>
        <Txt muted size={13} style={{ marginTop: 6 }}>{t(tr.healthy ? 'diseaseHealthyLimit' : 'diseaseMatchLimit')}</Txt>
        <Button small icon="volume-high" title={t('listen')} variant="secondary" onPress={() => speak(pick(tr.summary, lang), lang)} style={{ alignSelf: 'flex-start', marginTop: 10, borderColor: fg }} />
      </View>
      <Section title={tr.healthy ? t('cropCare') : t('treatmentManagement')}>
        <Card>
          <Item label={t('crop')} value={pick(CROPS[tr.crop], lang)} />
          <Item label={t('symptoms')} value={pick(tr.symptoms, lang)} />
          <Item label={t('managementMethods')} value={text(guidance.method)} />
          <Item label={t('organicOption')} value={text(guidance.organic)} />
          <Item label={t('chemicalOptions')} value={text(guidance.spray ?? guidance.chemicalNote)} />
          {tr.reviewNotice ? <Item label={t('diseaseTreatmentReview')} value={pick(tr.reviewNotice, lang)} /> : null}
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
  const params = useLocalSearchParams();
  const requested = typeof params.crop === 'string' ? params.crop.replace(/^rice_(basmati|irri)$/, 'rice') : '';
  return <DiseaseCapture key={requested} requested={requested} />;
}

function DiseaseCapture({ requested }) {
  const { t, lang } = useI18n();
  const { data, error: optionsError, loading, reload } = useLoader(() => api.get('/disease/options'));
  const [crop, setCrop] = useState(requested);
  const [symptoms, setSymptoms] = useState('no');
  const [maizeSign, setMaizeSign] = useState('');
  const [photo, setPhoto] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const supported = data?.crops || [];
  const selected = supported.find((item) => item.id === crop);
  const unsupported = Boolean(data && crop && !selected);
  const riceLimited = crop === 'rice' && selected && !selected.healthy;

  async function choose(camera) {
    try {
      const [asset] = await pickImages({ camera });
      if (!asset) return;
      setResult(null);
      setError(null);
      if (photo) {
        setMaizeSign('');
        setSymptoms('no');
      }
      const type = asset.file?.type || asset.mimeType;
      const validType = !type || ['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream'].includes(type);
      if (!validType || (asset.file?.size ?? asset.fileSize) > MAX_IMAGE_BYTES) {
        setPhoto(null);
        setError(new Error(t('diseaseUploadFormats')));
        return;
      }
      setPhoto(asset);
    } catch {
      setError(new Error(t('diseasePhotoReadError')));
    }
  }

  async function analyze() {
    if (pending.current || !photo || !data || unsupported) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const r = await api.upload('/disease/detect', toForm({
        crop, symptoms: riceLimited ? symptoms : undefined, maizeSign: crop === 'maize' ? maizeSign : undefined,
      }, { image: photo }));
      setResult(r);
      const text = r.treatment ? `${pick(r.treatment.name, lang)}. ${t(r.treatment.healthy ? 'diseaseHealthyLimit' : 'diseaseMatchLimit')} ${pick(r.treatment.summary, lang)}` : pick(r.message, lang);
      if (text) speak(text, lang).catch(() => {});
    } catch (e) {
      const title = e?.message?.split(':', 1)[0];
      const scanError = {
        'Invalid Image': 'diseaseInvalidLeaf',
        'Unsupported Crop': 'diseaseUnsupportedLeaf',
        'Uncertain Result': 'diseaseUncertainLeaf',
      }[title];
      setError(scanError && lang === 'ur' ? new Error(t(scanError)) : e);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function selectCrop(next) {
    if (busy || next === crop) return;
    setCrop(next);
    setSymptoms('no');
    setMaizeSign('');
    setResult(null);
    setError(null);
  }

  const capture = (
    <Card>
      <Txt weight="bold" size={14} style={{ marginBottom: 8 }}>{t('whichCrop')}</Txt>
      {loading ? <Loading inline /> : null}
      <ErrorBox error={optionsError} onRetry={reload} />
      {data ? (
        <Chips value={crop} onChange={selectCrop} options={[{ value: '', label: t('diseaseAutoCrop') },
          ...supported.map(({ id }) => ({ value: id, label: pick(CROPS[id], lang) || id }))]} style={{ marginBottom: 12 }} />
      ) : null}
      {unsupported ? <Txt muted style={{ marginBottom: 12 }}>{t('diseaseCropUnsupported', { crop: pick(CROPS[crop], lang) || crop })}</Txt> : null}
      {data && !crop ? <Txt muted style={{ marginBottom: 12 }}>{t('diseaseAutoLimit')}</Txt> : null}
      {riceLimited ? (
        <>
          <Txt size={14} muted style={{ marginBottom: 6 }}>{t('diseaseRiceLimit')}</Txt>
          <Chips value={symptoms} onChange={(value) => { if (!busy) { setSymptoms(value); setResult(null); setError(null); } }}
            options={[{ value: 'no', label: t('diseaseSymptomsNo') }, { value: 'yes', label: t('diseaseSymptomsYes') }]}
            style={{ marginBottom: 12 }} />
        </>
      ) : null}
      {selected && crop === 'maize' ? (
        <Select label={t('diseaseMaizeSigns')} value={maizeSign}
          onChange={(value) => { if (!busy) { setMaizeSign(value); setResult(null); setError(null); } }}
          options={MAIZE_SIGN_OPTIONS.map(([value, label]) => ({ value, label: t(label) }))} />
      ) : null}
      <Txt size={12} muted style={{ marginBottom: 8 }}>{t('diseaseUploadFormats')}</Txt>

      {photo ? <Image source={{ uri: photo.uri }} style={styles.photo} resizeMode="cover" accessibilityIgnoresInvertColors /> : <Viewfinder text={t('takeLeafPhoto')} />}

      <Row style={{ gap: 8, marginTop: 12 }}>
        <Button icon="camera-outline" title={t('camera')} onPress={() => choose(true)} disabled={busy} style={{ flex: 1 }} />
        <Button icon="image-multiple-outline" title={t('gallery')} variant="secondary" onPress={() => choose(false)} disabled={busy} style={{ flex: 1 }} />
      </Row>
      {photo ? <Button icon="line-scan" title={busy ? t('analyzing') : t('analyze')} variant="tonal" onPress={analyze}
        disabled={!data || unsupported} loading={busy} style={{ marginTop: 8 }} /> : null}
    </Card>
  );

  const possibilities = result?.reason === 'rice_symptoms_required' ? [] : (result?.top || []).slice(result?.confident ? 1 : 0);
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
