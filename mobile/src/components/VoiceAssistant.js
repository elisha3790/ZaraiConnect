/*
 * KisaanAwaaz — floating microphone available on every screen.
 * Records Urdu speech -> backend (Speech-to-Text -> intent -> answer -> Text-to-Speech) -> plays the answer
 * and opens the matching screen. Falls back to typed questions and on-device speech when the server has
 * no Google credentials.
 */
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import {
  createAudioPlayer,
  requestRecordingPermissionsAsync,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import * as Speech from 'expo-speech';
import { File, Paths } from 'expo-file-system';
import { api, toForm } from '../api/client';
import { getPosition } from '../hooks';
import { useI18n } from '../i18n';
import { colors, fontFor, radius } from '../theme';
import { Button, Icon, IconButton, Row, Txt } from './ui';

// Intents that should jump straight to their screen; others show the answer first.
const AUTO_OPEN = new Set(['disease_detect', 'create_listing', 'browse_market', 'map', 'my_orders']);

const ROUTES = {
  Disease: '/disease',
  Price: '/price',
  Weather: '/weather',
  CreateListing: '/listing/new',
  Market: '/market',
  Map: '/map',
  Orders: '/orders',
};

function openAction(action) {
  const pathname = action && ROUTES[action.screen];
  if (!pathname) return;
  const params = Object.fromEntries(Object.entries(action.params || {}).filter(([, v]) => v !== null && v !== undefined).map(([k, v]) => [k, String(v)]));
  router.navigate({ pathname, params });
}

// The mic lives in the header (see nav.js VoiceButton); it asks this assistant to open its sheet.
const openers = new Set();
export const openVoice = () => openers.forEach((fn) => fn());

export async function speak(text, lang, audioBase64) {
  Speech.stop();
  if (audioBase64) {
    try {
      const file = new File(Paths.cache, `kisaanawaaz-${Date.now()}.mp3`);
      file.create();
      await file.write(audioBase64, { encoding: 'base64' });
      const player = createAudioPlayer(file.uri);
      player.play();
      setTimeout(() => player.remove(), 60_000);
      return;
    } catch {
      // fall through to on-device speech
    }
  }
  Speech.speak(text, { language: lang === 'ur' ? 'ur-PK' : 'en-US', rate: 0.9 });
}

export default function VoiceAssistant() {
  const { t, lang } = useI18n();
  const pathname = usePathname();
  const inputFont = fontFor(lang, { weight: 'regular', size: 16 }).fontFamily;
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState('idle'); // idle | recording | thinking
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [text, setText] = useState('');
  const [sttAvailable, setSttAvailable] = useState(true);
  const position = useRef(null);

  useEffect(() => {
    const fn = () => setOpen(true);
    openers.add(fn);
    return () => openers.delete(fn);
  }, []);

  useEffect(() => {
    if (!open) return;
    api.get('/voice/status').then((s) => setSttAvailable(s.speechToText)).catch(() => {});
    getPosition().then((p) => (position.current = p));
  }, [open]);

  async function ask({ audioUri, typed }) {
    setPhase('thinking');
    setError(null);
    try {
      const fields = { lang, lat: position.current?.lat, lng: position.current?.lng };
      const res = typed
        ? await api.post('/voice/query', { ...fields, text: typed })
        : await api.upload('/voice/query', toForm(fields, { audio: { uri: audioUri, fileName: 'voice.m4a', mimeType: 'audio/m4a' } }));
      setResult(res);
      setText('');
      speak(res.speakText, res.language, res.audio);
      if (AUTO_OPEN.has(res.intent) && res.action) {
        setOpen(false);
        openAction(res.action);
      }
    } catch (e) {
      setError(e.message);
      if (e.status === 503) setSttAvailable(false);
    } finally {
      setPhase('idle');
    }
  }

  async function toggleRecording() {
    if (phase === 'recording') {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      if (recorder.uri) ask({ audioUri: recorder.uri });
      else setPhase('idle');
      return;
    }
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      setError('Microphone permission is required.');
      return;
    }
    Speech.stop();
    setResult(null);
    setError(null);
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setPhase('recording');
  }

  const onAuthScreens = pathname.startsWith('/welcome') || pathname.startsWith('/login');
  if (onAuthScreens) return null;

  return (
    <>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Row between style={{ marginBottom: 4 }}>
              <Txt variant="title" size={lang === 'ur' ? 18 : 26}>{t('kisaanAwaaz')}</Txt>
              <IconButton
                icon="close"
                label={t('cancel')}
                onPress={() => {
                  Speech.stop();
                  setOpen(false);
                }}
              />
            </Row>

            <Pressable
              onPress={toggleRecording}
              disabled={phase === 'thinking' || !sttAvailable}
              accessibilityRole="button"
              accessibilityLabel={phase === 'recording' ? t('listening') : t('holdToSpeak')}
              style={[styles.mic, phase === 'recording' && styles.micActive, !sttAvailable && { opacity: 0.4 }]}
            >
              {phase === 'thinking' ? <ActivityIndicator size="large" color={colors.white} /> : <Icon name={phase === 'recording' ? 'stop' : 'microphone'} size={52} color={colors.white} />}
            </Pressable>
            <Txt center muted style={{ marginBottom: 12 }}>
              {phase === 'recording' ? t('listening') : phase === 'thinking' ? t('thinking') : sttAvailable ? t('holdToSpeak') : t('voiceUnavailable')}
            </Txt>

            {result ? (
              <View style={styles.answer}>
                <Txt muted size={13}>{t('youSaid')}: “{result.transcript}”</Txt>
                <Txt size={17} style={{ marginTop: 6 }}>{result.reply[lang] || result.reply.ur}</Txt>
                <Row style={{ gap: 8, marginTop: 8 }}>
                  <Button small variant="secondary" icon="volume-high" title={t('listen')} onPress={() => speak(result.speakText, result.language, result.audio)} />
                  {result.action ? (
                    <Button
                      small
                      icon={lang === 'ur' ? 'arrow-left' : 'arrow-right'}
                      title={t('open')}
                      onPress={() => {
                        setOpen(false);
                        openAction(result.action);
                      }}
                    />
                  ) : null}
                </Row>
              </View>
            ) : (
              <Txt muted size={13} center>{t('examples')}</Txt>
            )}
            {error ? <Txt color={colors.chilli} weight="semibold" style={{ marginTop: 8 }}>{error}</Txt> : null}

            <Row style={{ gap: 8, marginTop: 14 }}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={t('orType')}
                placeholderTextColor={colors.inkSoft}
                accessibilityLabel={t('orType')}
                style={[styles.input, { fontFamily: inputFont, textAlign: lang === 'ur' ? 'right' : 'left' }]}
                onSubmitEditing={() => text.trim() && ask({ typed: text.trim() })}
                returnKeyType="send"
              />
              <Button small title={t('ask')} disabled={!text.trim() || phase !== 'idle'} onPress={() => ask({ typed: text.trim() })} />
            </Row>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(14,46,28,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.paper,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 32,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  mic: {
    alignSelf: 'center',
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: colors.field,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 12,
  },
  micActive: { backgroundColor: colors.chilli },
  answer: { backgroundColor: colors.slip, borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: colors.rule },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    backgroundColor: colors.slip,
    borderWidth: 1.5,
    borderColor: colors.rule,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colors.ink,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : null),
  },
});
