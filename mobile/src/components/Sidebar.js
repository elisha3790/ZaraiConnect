import { useEffect, useState } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n';
import { colors, radius } from '../theme';
import { Wordmark } from './Mark';
import { Icon, IconButton, Row, Txt } from './ui';

const SIDEBAR_WIDTH = 228;

const HOME = ['/', 'home', 'view-dashboard-outline'];
const MARKET = ['/market', 'market', 'storefront-outline'];
const MAP = ['/map', 'nearbyCrops', 'map-marker-radius-outline'];
const ORDERS = ['/orders', 'orders', 'receipt-text-outline'];
const TOOLS = [
  ['/price', 'checkPrice', 'chart-line'],
  ['/weather', 'weather', 'weather-partly-cloudy'],
  ['/disease', 'detectDisease', 'leaf-circle-outline'],
];
const FARMING_GUIDELINES = ['/farming-guidelines', 'farmingGuidelines', 'book-open-variant'];

const MENUS = {
  farmer: [[HOME, ['/my-listings', 'myListings', 'barley'], MARKET, ORDERS], [FARMING_GUIDELINES, ...TOOLS, MAP]],
  buyer: [[HOME, MARKET, MAP, ORDERS], TOOLS],
  admin: [[['/', 'dashboard', 'view-dashboard-outline'], ['/admin/users', 'users', 'account-group-outline'], ['/admin/orders', 'orders', 'receipt-text-outline'], MARKET]],
};

function isCurrent(pathname, path) {
  if (pathname === path) return true;
  if (path === '/orders') return pathname.startsWith('/order/');
  if (path === '/my-listings') return pathname === '/listing/new';
  if (path === '/market') return pathname.startsWith('/listing/') && pathname !== '/listing/new';
  if (path === '/disease') return pathname === '/disease-history';
  return false;
}

export default function Sidebar({ onClose }) {
  const { user } = useApp();
  const { t } = useI18n();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const groups = MENUS[user?.role] || MENUS.buyer;

  function navigate(path) {
    onClose?.();
    router.navigate(path);
  }

  return (
    <View style={[styles.sidebar, onClose && styles.drawerSidebar, { paddingTop: Math.max(20, insets.top), paddingBottom: Math.max(16, insets.bottom) }]}>
      <Row between style={styles.brand}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('appName')} onPress={() => navigate('/')}>
          <Wordmark width={onClose ? 133 : 179} inverse decorative />
        </Pressable>
        {onClose ? <IconButton icon="close" label={t('closeSidebar')} onPress={onClose} color={colors.canalSoft} /> : null}
      </Row>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 18 }}>
        {groups.map((group) => (
          <View key={group[0][0]} style={styles.group}>
            {group.map(([path, label, icon]) => {
              const active = isCurrent(pathname, path);
              const fg = active ? colors.canal : colors.canalSoft;
              return (
                <Pressable key={path} accessibilityRole="button" accessibilityLabel={t(label)} accessibilityState={{ selected: active }} onPress={() => navigate(path)}>
                  {({ pressed, hovered }) => (
                    <Row style={[styles.link, active && styles.active, !active && (pressed || hovered) && styles.hovered]}>
                      <Icon name={icon} size={20} color={fg} />
                      <Txt size={15} weight={active ? 'bold' : 'semibold'} color={fg} style={{ flex: 1 }} numberOfLines={2}>{t(label)}</Txt>
                    </Row>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel={t('profile')} onPress={() => navigate('/profile')}>
        <Row style={[styles.profile, pathname === '/profile' && styles.hovered]}>
          <View style={styles.avatar}><Icon name="account-outline" size={20} color={colors.canal} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt size={15} weight="bold" color={colors.white} numberOfLines={1}>{user?.name || t('profile')}</Txt>
            <Txt size={12} color={colors.canalSoft}>{t('profile')}</Txt>
          </View>
        </Row>
      </Pressable>
    </View>
  );
}

export function SidebarDrawer({ open, onClose, onHidden }) {
  const { lang } = useI18n();
  const [progress] = useState(() => new Animated.Value(0));
  const rtl = lang === 'ur';

  useEffect(() => {
    const transition = Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: open ? 240 : 190,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    });
    transition.start(({ finished }) => {
      if (finished && !open) onHidden();
    });
    return () => transition.stop();
  }, [open, onHidden, progress]);

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [rtl ? SIDEBAR_WIDTH : -SIDEBAR_WIDTH, 0],
  });

  return (
    <Modal transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Animated.View style={[styles.scrim, { opacity: progress }]}>
          <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={onClose} />
        </Animated.View>
        <Animated.View style={[styles.drawer, rtl ? { right: 0 } : { left: 0 }, { transform: [{ translateX }] }]}>
          <Sidebar onClose={onClose} />
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sidebar: { width: SIDEBAR_WIDTH, backgroundColor: colors.canal, paddingHorizontal: 14 },
  drawerSidebar: { flex: 1 },
  brand: { marginHorizontal: 8, marginBottom: 30, minHeight: 48 },
  group: { gap: 4 },
  link: { minHeight: 46, gap: 10, paddingHorizontal: 11, borderRadius: radius.md },
  active: { backgroundColor: colors.wheat },
  hovered: { backgroundColor: '#264838' },
  profile: { minHeight: 56, marginTop: 12, paddingHorizontal: 9, borderRadius: radius.md, gap: 10, backgroundColor: '#204234' },
  avatar: { width: 34, height: 34, borderRadius: 12, backgroundColor: colors.wheat, alignItems: 'center', justifyContent: 'center' },
  overlay: { flex: 1, overflow: 'hidden' },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(23, 56, 44, 0.42)' },
  drawer: { position: 'absolute', top: 0, bottom: 0, width: SIDEBAR_WIDTH },
});
