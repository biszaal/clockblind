import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { track } from '@/analytics';
import { SettingsProvider, useSettings } from '@/settings/SettingsProvider';
import { fontAssets } from '@/ui/fonts';
import { applyDeviceOrientation } from '@/ui/orientation';
import { useTheme } from '@/ui/theme';

SplashScreen.preventAutoHideAsync();
// Once per cold start.
track('app_opened');

export default function RootLayout() {
  return (
    <SettingsProvider>
      <App />
    </SettingsProvider>
  );
}

function App() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const { loaded: settingsLoaded } = useSettings();
  const theme = useTheme();
  const scheme = useColorScheme();
  // Wait for settings too, so high contrast is right from the first frame.
  const ready = (fontsLoaded || fontError !== null) && settingsLoaded;

  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync();
    }
  }, [ready]);

  useEffect(() => {
    void applyDeviceOrientation();
  }, []);

  if (!ready) {
    return null;
  }

  return (
    <>
      <StatusBar style={scheme === 'light' ? 'dark' : 'light'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.ground } }}>
        {/* No swipe-back mid-round or from a result: leave with the explicit buttons. */}
        <Stack.Screen name="round" options={{ gestureEnabled: false }} />
        <Stack.Screen name="daily" options={{ gestureEnabled: false }} />
        <Stack.Screen name="result" options={{ gestureEnabled: false }} />
        <Stack.Screen name="party/play" options={{ gestureEnabled: false }} />
      </Stack>
    </>
  );
}
