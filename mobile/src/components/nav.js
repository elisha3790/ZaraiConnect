/* Navigation chrome: header options, notification bell, tab icons. */
import { createContext, useContext } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n';
import { MIN_TOUCH, WIDE, colors, radius } from '../theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconButton, Row, Txt } from './ui';
import { openVoice } from './VoiceAssistant';
import { Wordmark } from './Mark';

export const SidebarContext = createContext(null);

/** App header. Built on Row so Urdu mirrors it: back arrow and title on the right, actions on the left. */
export function AppHeader({ navigation, options, route, back }) {
  const insets = useSafeAreaInsets();
  const { lang, t } = useI18n();
  const { width } = useWindowDimensions();
  const sidebar = useContext(SidebarContext);
  const wide = width >= WIDE;
  const title = typeof options.title === 'string' ? options.title : route?.name;
  if (!title && !back) return null;
  return (
    <View style={{ backgroundColor: colors.slip, paddingTop: insets.top, borderBottomWidth: 1, borderBottomColor: colors.rule }}>
      <Row style={{ minHeight: wide ? 66 : 58, paddingHorizontal: wide ? 26 : 14, gap: 9 }}>
        {back ? <IconButton icon={lang === 'ur' ? 'arrow-right' : 'arrow-left'} label={t('back')} onPress={navigation.goBack} /> : null}
        {sidebar ? (
          <IconButton
            icon={sidebar.expanded ? 'menu-open' : 'menu'}
            label={t(sidebar.expanded ? 'closeSidebar' : 'openSidebar')}
            accessibilityState={{ expanded: sidebar.expanded }}
            onPress={sidebar.toggle}
          />
        ) : null}
        {!back && !wide ? (
          <View style={{ flex: 1, minWidth: 0, alignItems: lang === 'ur' ? 'flex-end' : 'flex-start' }}>
            <Wordmark width={sidebar ? Math.min(137, Math.max(80, width - 214)) : 137} />
            <Txt size={13} weight="semibold" muted numberOfLines={1}>{title}</Txt>
          </View>
        ) : (
          <Txt variant="heading" size={wide ? 21 : 19} numberOfLines={1} style={{ flex: 1 }}>{title}</Txt>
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
    <View style={{ width: 44, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? colors.fieldTint : 'transparent' }}>
      <Icon name={focused ? activeName || name : name} size={22} color={focused ? colors.fieldDeep : colors.inkSoft} />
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
      <View style={{ width: 38, height: 38, borderRadius: radius.md, backgroundColor: colors.fieldTint, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="microphone-outline" size={22} color={colors.fieldDeep} />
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
