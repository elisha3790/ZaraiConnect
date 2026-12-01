/*
 * KisaanAwaaz — microphone in the signed-in app header.
 * Records Urdu speech -> backend (Speech-to-Text -> intent -> answer -> Text-to-Speech) -> plays the answer
 * and opens the matching screen. Falls back to typed questions and on-device speech when the server has
 * no Google credentials.
 */
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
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
import { Button, Icon, IconButton, Row, Txt, useIsWide } from './ui';

// Intents that should jump straight to their screen; others show the answer first.
const AUTO_OPEN = new Set(['disease_detect', 'browse_market', 'map', 'my_orders']);

const ROUTES = {
  Disease: '/disease',
  Price: '/price',
  Weather: '/weather',
  Listing: '/listing/[id]',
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

let stopPlayer = null;

function stopSpeaking() {
  Speech.stop();
  stopPlayer?.();
}

export async function speak(text, lang, audioBase64) {
  stopSpeaking();
  if (audioBase64) {
    let file;
    try {
      let uri = `data:audio/mpeg;base64,${audioBase64}`;
      if (Platform.OS !== 'web') {
        file = new File(Paths.cache, `kisaanawaaz-${Date.now()}.mp3`);
        file.create({ overwrite: true });
        file.writeSync(audioBase64, { encoding: 'base64' });
        uri = file.uri;
      }
      const player = createAudioPlayer(uri);
      const timer = setTimeout(() => stopPlayer?.(), 60_000);
      stopPlayer = () => {
        stopPlayer = null;
        clearTimeout(timer);
        player.remove();
        if (file?.exists) file.delete();
      };
      player.play();
      return;
    } catch {
      stopPlayer?.();
      if (file?.exists) file.delete();
      // fall through to on-device speech
    }
  }
  Speech.speak(text, { language: lang === 'ur' ? 'ur-PK' : 'en-US', rate: 0.9 });
}

export default function VoiceAssistant() {
  const { t, lang } = useI18n();
  const wide = useIsWide();
  const pathname = usePathname();
  const inputFont = fontFor(lang, { weight: 'regular', size: 16 }).fontFamily;
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState('idle'); // idle | recording | thinking
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState(null);
  const [text, setText] = useState('');
  const [sttAvailable, setSttAvailable] = useState(true);
  const listingDraft = useRef(null);
  const asking = useRef(false);
  const position = useRef(null);
  const conversation = useRef(null);
  const nextMessageId = useRef(0);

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
    if (asking.current) return;
    asking.current = true;
    setPhase('thinking');
    setError(null);
    try {
      const fields = { lang, listingDraft: listingDraft.current || undefined, lat: position.current?.lat, lng: position.current?.lng };
      const res = typed
        ? await api.post('/voice/query', {
          ...fields,
          mode: 'chat',
          text: typed,
          history: messages.slice(-4).map((message) => ({ user: message.transcript, assistant: message.speakText.slice(0, 1500) })),
        })
        : await api.upload('/voice/query', toForm(fields, { audio: { uri: audioUri, fileName: 'voice.m4a', mimeType: 'audio/m4a' } }));
      listingDraft.current = res.listingDraft || null;
      const message = { ...res, id: nextMessageId.current++ };
      setMessages((previous) => [...previous.slice(-19), message]);
      setText('');
      if (!typed) speak(res.speakText, res.language, res.audio);
      if (!typed && AUTO_OPEN.has(res.intent) && res.action) {
        setOpen(false);
        openAction(res.action);
      }
    } catch (e) {
      setError(e.message);
      if (audioUri && e.status === 503) setSttAvailable(false);
    } finally {
      asking.current = false;
      setPhase('idle');
    }
  }

  async function toggleRecording() {
    try {
      if (phase === 'recording') {
        await recorder.stop();
        await setAudioModeAsync({ allowsRecording: false });
        if (recorder.uri) await ask({ audioUri: recorder.uri });
        else setPhase('idle');
        return;
      }
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setError(t('microphonePermission'));
        return;
      }
      stopSpeaking();
      setError(null);
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setPhase('recording');
    } catch {
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      setPhase('idle');
      setError(t('recordingFailed'));
    }
  }

  async function close() {
    if (asking.current) return;
    if (phase === 'recording') {
      await recorder.stop().catch(() => {});
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      setPhase('idle');
    }
    stopSpeaking();
    listingDraft.current = null;
    setError(null);
    setText('');
    setOpen(false);
  }

  const onAuthScreens = pathname.startsWith('/welcome') || pathname.startsWith('/login');
  if (onAuthScreens) return null;

  return (
    <>
      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        <View style={[styles.backdrop, wide && { justifyContent: 'center', padding: 24 }]}>
          <View style={[styles.sheet, wide && { borderRadius: radius.lg, minHeight: 330 }]}>
            <Row between style={{ marginBottom: 10, paddingBottom: 7, borderBottomWidth: 1, borderColor: colors.rule }}>
              <Row style={{ gap: 8 }}>
                <Icon name="message-text-outline" size={23} color={colors.field} />
                <Txt variant="title" size={lang === 'ur' ? 18 : 24}>{t('kisaanAwaaz')}</Txt>
              </Row>
              <IconButton
                icon="close"
                label={t('cancel')}
                onPress={close}
              />
            </Row>

            <ScrollView
              ref={conversation}
              style={styles.conversation}
              contentContainerStyle={styles.messages}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={() => conversation.current?.scrollToEnd({ animated: true })}
            >
              {!messages.length ? <Txt muted size={13}>{t('examples')}</Txt> : null}
              {messages.map((message) => (
                <View key={message.id} style={{ gap: 6 }}>
                  <Txt size={15} style={styles.question}>{message.transcript}</Txt>
                  <View style={styles.answer}>
                    {message.replySource === 'gemini' ? <Txt muted size={12}>{t('geminiReply')}</Txt> : null}
                    <Txt size={16}>{message.reply[lang] || message.speakText}</Txt>
                    <Row style={{ gap: 8, marginTop: 8 }}>
                      <Button small variant="secondary" icon="volume-high" title={t('listen')} onPress={() => speak(message.speakText, message.language, message.audio)} />
                      {message.action ? (
                        <Button small title={t('open')} onPress={() => { setOpen(false); openAction(message.action); }} />
                      ) : null}
                    </Row>
                  </View>
                </View>
              ))}
              {phase === 'thinking' ? (
                <Row style={{ gap: 8 }}>
                  <ActivityIndicator size="small" color={colors.field} />
                  <Txt muted size={13}>{t('thinking')}</Txt>
                </Row>
              ) : null}
            </ScrollView>
            {error ? <Txt color={colors.chilli} weight="semibold" style={{ marginTop: 8 }}>{error}</Txt> : null}

            <Row style={{ gap: 8, marginTop: 14 }}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={t('voiceMessage')}
                placeholderTextColor={colors.inkSoft}
                accessibilityLabel={t('voiceMessage')}
                maxLength={500}
                editable={phase === 'idle'}
                style={[styles.input, { fontFamily: inputFont, textAlign: lang === 'ur' ? 'right' : 'left' }]}
                onSubmitEditing={() => phase === 'idle' && text.trim() && ask({ typed: text.trim() })}
                returnKeyType="send"
              />
              <Button small title={t('sendMessage')} disabled={!text.trim() || phase !== 'idle'} onPress={() => ask({ typed: text.trim() })} />
              <Pressable
                onPress={toggleRecording}
                disabled={phase === 'thinking' || !sttAvailable}
                accessibilityRole="button"
                accessibilityLabel={phase === 'recording' ? t('listening') : t('holdToSpeak')}
                style={[styles.mic, phase === 'recording' && styles.micActive, !sttAvailable && { opacity: 0.4 }]}
              >
                <Icon name={phase === 'recording' ? 'stop' : 'microphone'} size={22} color={colors.white} />
              </Pressable>
            </Row>
            {phase === 'recording' || !sttAvailable ? (
              <Txt muted size={12} style={{ marginTop: 6 }}>{phase === 'recording' ? t('listening') : t('voiceUnavailable')}</Txt>
            ) : null}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(14,46,28,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.slip,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 32,
    width: '100%',
    maxHeight: '88%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  mic: {
    alignSelf: 'center',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micActive: { backgroundColor: colors.chilli },
  conversation: { flexGrow: 0, flexShrink: 1 },
  messages: { gap: 14, paddingTop: 8 },
  question: { backgroundColor: colors.fieldTint, borderRadius: radius.md, padding: 10 },
  answer: { backgroundColor: colors.paper, borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: colors.rule },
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
