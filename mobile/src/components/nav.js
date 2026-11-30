/* Navigation chrome: header options, notification bell, tab icons. */
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n';
import { MIN_TOUCH, colors } from '../theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconButton, Row, Txt } from './ui';
import { openVoice } from './VoiceAssistant';

/** App header. Built on Row so Urdu mirrors it: back arrow and title on the right, actions on the left. */
export function AppHeader({ navigation, options, route, back }) {
  const insets = useSafeAreaInsets();
  const { lang, t } = useI18n();
  const title = typeof options.title === 'string' ? options.title : route?.name;
  return (
    <View style={{ backgroundColor: colors.paper, paddingTop: insets.top, borderBottomWidth: 1, borderBottomColor: colors.rule }}>
      <Row style={{ minHeight: 56, paddingHorizontal: 4 }}>
        {back ? <IconButton icon={lang === 'ur' ? 'arrow-right' : 'arrow-left'} label={t('back')} onPress={navigation.goBack} /> : <View style={{ width: 12 }} />}
        {lang === 'ur' ? (
          <Txt variant="heading" size={20} numberOfLines={1} style={{ flex: 1 }}>{title}</Txt>
        ) : (
          <Txt num weight="bold" size={26} numberOfLines={1} style={{ flex: 1 }}>{title}</Txt>
        )}
        {options.headerRight ? options.headerRight({ tintColor: colors.ink }) : null}
      </Row>
    </View>
  );
}

export function useHeaderOptions() {
  return {
    header: (props) => <AppHeader {...props} />,
    contentStyle: { backgroundColor: colors.paper },
  };
}

export function Bell() {
  const { unread } = useApp();
  const { t } = useI18n();
  return (
    <Pressable
      onPress={() => router.push('/notifications')}
      accessibilityRole="button"
      accessibilityLabel={`${t('notifications')}${unread ? ` (${unread})` : ''}`}
      style={({ pressed }) => ({ width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', marginHorizontal: 8, borderRadius: 12, backgroundColor: pressed ? colors.paperDeep : 'transparent' })}
    >
      <Icon name={unread > 0 ? 'bell-ring-outline' : 'bell-outline'} size={26} color={colors.ink} />
      {unread > 0 ? (
        <View style={{ position: 'absolute', top: 5, right: 3, backgroundColor: colors.wheat, borderRadius: 9, minWidth: 18, height: 18, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' }}>
          <Txt num size={12} weight="bold" color={colors.ink} style={{ lineHeight: 14 }}>{unread > 99 ? '99+' : unread}</Txt>
        </View>
      ) : null}
    </Pressable>
  );
}

/** Material 3 style tab icon: the active destination sits on a tinted pill. */
export function TabIcon({ name, activeName, focused }) {
  return (
    <View style={{ width: 58, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? colors.fieldTint : 'transparent' }}>
      <Icon name={focused ? activeName || name : name} size={24} color={focused ? colors.fieldDeep : colors.inkSoft} />
    </View>
  );
}

/** KisaanAwaaz microphone, in the header so it never sits on top of content. */
export function VoiceButton() {
  const { t } = useI18n();
  return (
    <Pressable
      onPress={openVoice}
      accessibilityRole="button"
      accessibilityLabel={t('kisaanAwaaz')}
      style={{ width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', marginHorizontal: 4 }}
    >
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.canal, borderWidth: 2, borderColor: colors.wheat, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="microphone-outline" size={22} color={colors.wheat} />
      </View>
    </Pressable>
  );
}

export function HeaderActions() {
  return (
    <Row>
      <VoiceButton />
      <Bell />
    </Row>
  );
}
