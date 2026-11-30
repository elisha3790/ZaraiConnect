import { View } from 'react-native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import '../webStyles';
import { VoiceButton, useHeaderOptions } from '../components/nav';
import { AppProvider, useApp } from '../context/AppContext';
import VoiceAssistant from '../components/VoiceAssistant';
import { Loading } from '../components/ui';
import { FONT_FILES, colors } from '../theme';

// Screens pushed on top of the tabs (each sets its own translated title).
const DETAIL_SCREENS = [
  'listing/[id]',
  'listing/new',
  'order/[id]',
  'disease',
  'disease-history',
  'price',
  'weather',
  'notifications',
  'admin/users',
  'admin/orders',
];

function RootNavigator() {
  const { booting, token } = useApp();
  const [fontsReady, fontError] = useFonts(FONT_FILES);
  const header = useHeaderOptions();
  if (booting || !(fontsReady || fontError)) return <Loading />;
  const loggedIn = Boolean(token);
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <Stack
        screenOptions={header}
      >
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
      {loggedIn ? <VoiceAssistant /> : null}
    </View>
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
