import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { TextScalePreviewContext } from '../components/ui/textScale';
import { UpdateNotice } from '../components/UpdateNotice';
import { getAppEnv } from '../lib/appEnv';
import { AuthProvider } from '../lib/auth';
import { CounterGate, CounterProvider } from '../lib/counterMode';
import { colors } from '../theme/colors';
import { fontAssets } from '../theme/fonts';

// Keep the splash up until the fonts are ready, so no screen draws in a fallback face.
SplashScreen.preventAutoHideAsync();

/** Web previews only (dev and staging): open any screen with ?text=200 to draw text at 200%. */
function initialTextScale(): number {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || getAppEnv() === 'prod') return 1;
  return new URLSearchParams(window.location.search).get('text') === '200' ? 2 : 1;
}

export default function RootLayout() {
  const [loaded, error] = useFonts(fontAssets);
  const [textScale] = useState(initialTextScale);

  useEffect(() => {
    if (loaded || error) SplashScreen.hide();
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <TextScalePreviewContext.Provider value={textScale}>
      <AuthProvider>
        <CounterProvider>
          <StatusBar style="light" />
          {/* Gestures run on the UI thread (D56): every screen sits inside the gesture root. */}
          <GestureHandlerRootView style={styles.app}>
            <View style={styles.navigator}>
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: colors.bg },
                }}
              />
            </View>
            <UpdateNotice />
          </GestureHandlerRootView>
          {/* After the navigator: on a counter phone, keeps the app on the counter screen. */}
          <CounterGate />
        </CounterProvider>
      </AuthProvider>
    </TextScalePreviewContext.Provider>
  );
}

const styles = StyleSheet.create({
  app: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  navigator: {
    flex: 1,
  },
});
