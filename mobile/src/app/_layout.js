import { useCallback, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import '../webStyles';
import { SidebarContext, VoiceButton, useHeaderOptions } from '../components/nav';
import { AppProvider, useApp } from '../context/AppContext';
import VoiceAssistant from '../components/VoiceAssistant';
import Sidebar, { SidebarDrawer } from '../components/Sidebar';
import { Loading } from '../components/ui';
import { useI18n } from '../i18n';
import { FONT_FILES, WIDE, colors } from '../theme';

// Screens pushed on top of the tabs (each sets its own translated title).
const DETAIL_SCREENS = [
  'listing/[id]',
  'listing/new',
  'order/[id]',
  'disease',
  'disease-history',
  'price',
  'weather',
  'farming-guidelines',
  'notifications',
  'admin/users',
  'admin/orders',
];

function RootNavigator() {
  const { booting, token } = useApp();
  const { lang } = useI18n();
  const { width } = useWindowDimensions();
  const [fontsReady, fontError] = useFonts(FONT_FILES);
  const header = useHeaderOptions();
  const loggedIn = Boolean(token);
  const wide = width >= WIDE;
  const drawerEnabled = loggedIn && !wide;
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [drawer, setDrawer] = useState({ enabled: drawerEnabled, open: false, visible: false });

  // Reset the overlay after switching to desktop or leaving the signed-in app.
  if (drawer.enabled !== drawerEnabled) {
    setDrawer({ enabled: drawerEnabled, open: false, visible: false });
  }

  const hideDrawer = useCallback(() => {
    setDrawer((current) => current.open ? current : { ...current, visible: false });
  }, []);
  const closeDrawer = () => setDrawer((current) => ({ ...current, open: false }));

  if (booting || !(fontsReady || fontError)) return <Loading />;

  function toggleSidebar() {
    if (wide) setDesktopOpen((open) => !open);
    else setDrawer((current) => ({ ...current, open: !current.open, visible: true }));
  }

  const sidebar = loggedIn ? {
    expanded: wide ? desktopOpen : drawer.open,
    toggle: toggleSidebar,
  } : null;

  return (
    <SidebarContext.Provider value={sidebar}>
      <View style={{ flex: 1, backgroundColor: colors.paper, flexDirection: lang === 'ur' ? 'row-reverse' : 'row' }}>
        {loggedIn && wide && desktopOpen ? <Sidebar /> : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Stack screenOptions={header}>
            <Stack.Screen name="auth" options={{ headerShown: false }} />
            <Stack.Protected guard={!loggedIn}>
              <Stack.Screen name="welcome" options={{ headerShown: false }} />
              <Stack.Screen name="login" options={{ title: '' }} />
            </Stack.Protected>
            <Stack.Protected guard={loggedIn} redirectTo="/welcome">
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              {DETAIL_SCREENS.map((name) => (
                <Stack.Screen key={name} name={name} options={{ headerRight: () => <VoiceButton /> }} />
              ))}
            </Stack.Protected>
          </Stack>
        </View>
        {loggedIn ? <VoiceAssistant /> : null}
        {drawerEnabled && drawer.visible ? <SidebarDrawer open={drawer.open} onClose={closeDrawer} onHidden={hideDrawer} /> : null}
      </View>
    </SidebarContext.Provider>
  );
}

export default function RootLayout() {
  return (
    <AppProvider>
      <StatusBar style="dark" />
      <RootNavigator />
    </AppProvider>
  );
}
