import { useWindowDimensions } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../i18n';
import { WIDE, colors } from '../../theme';
import { HeaderActions, TabIcon, useHeaderOptions } from '../../components/nav';

// Which tabs each role sees (hidden tabs stay routable, e.g. the voice assistant can open /map for a farmer).
const VISIBLE = {
  farmer: ['index', 'my-listings', 'market', 'orders', 'profile'],
  buyer: ['index', 'market', 'map', 'orders', 'profile'],
  admin: ['index', 'market', 'profile'],
};

export default function TabsLayout() {
  const { user } = useApp();
  const { t, lang } = useI18n();
  const { width } = useWindowDimensions();
  const header = useHeaderOptions();
  const wide = width >= WIDE;
  const visible = VISIBLE[user?.role] || VISIBLE.buyer;
  const tab = (name, title, icon, activeIcon) => (
    <Tabs.Screen
      name={name}
      options={{
        title,
        href: visible.includes(name) ? undefined : null,
        tabBarIcon: ({ focused }) => <TabIcon name={icon} activeName={activeIcon} focused={focused} />,
        tabBarAccessibilityLabel: title,
      }}
    />
  );
  return (
    <Tabs
      screenOptions={{
        ...header,
        headerRight: () => <HeaderActions />,
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarVariant: wide ? 'material' : 'uikit',
        tabBarShowLabel: true,
        tabBarActiveTintColor: colors.fieldDeep,
        tabBarInactiveTintColor: colors.inkSoft,
        tabBarLabelStyle: { fontFamily: lang === 'ur' ? 'Naskh-600' : 'Sans-600', fontSize: 12 },
        tabBarStyle: {
          backgroundColor: colors.slip,
          borderTopWidth: wide ? 0 : 1,
          borderTopColor: colors.rule,
          borderRightWidth: wide ? 1 : 0,
          borderRightColor: colors.rule,
          height: wide ? undefined : 68,
          paddingTop: 6,
          paddingBottom: wide ? 12 : 8,
        },
      }}
    >
      {tab('index', user?.role === 'admin' ? t('dashboard') : t('home'), 'home-outline', 'home')}
      {tab('my-listings', t('myListings'), 'barley', 'barley')}
      {tab('market', t('market'), 'storefront-outline', 'storefront')}
      {tab('map', t('map'), 'map-marker-radius-outline', 'map-marker-radius')}
      {tab('orders', t('orders'), 'receipt-text-outline', 'receipt-text')}
      {tab('profile', t('profile'), 'account-circle-outline', 'account-circle')}
    </Tabs>
  );
}
