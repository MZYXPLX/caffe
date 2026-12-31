import { useFonts } from 'expo-font';
import { Stack, usePathname, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { WithKeyboard } from '../components/AboveKeyboard';
import { OpeningScreen } from '../components/brand/OpeningScreen';
import { WithPreviewBar } from '../components/PreviewBar';
import { gateRootScreen } from '../components/FirstVersionGate';
import { NameGate } from '../components/NameGate';
import { ChatLine } from '../components/chats/ChatLine';
import { Pushes } from '../components/Pushes';
import { SampleDataFrame } from '../components/SampleDataFrame';
import { SeasonResultOpener } from '../components/season/SeasonResultOpener';
import { SimBanner } from '../components/SimBanner';
import { UpdateGate } from '../components/states/UpdateGate';
import { VerifyOffer } from '../components/verify/VerifyOffer';
import { TextScalePreviewContext } from '../components/ui/textScale';
import { UpdateNotice } from '../components/UpdateNotice';
import { getAppEnv } from '../lib/appEnv';
import { installCrashCatcher, setCrashRoute } from '../lib/crashLog';
import { setReportScreen, startCrashReports } from '../lib/crashReports';
import { AuthProvider } from '../lib/auth';
import { clearOldPictures } from '../lib/oldPictures';
import { openOnce } from '../lib/openOnce';
import { CounterGate, CounterProvider } from '../lib/counterMode';
import { colors } from '../theme/colors';
import { fontAssets } from '../theme/fonts';

// The phone's own splash stays until the opening screen (6.17) is drawn, which is up until the fonts
// are ready: no screen draws in a fallback face.
SplashScreen.preventAutoHideAsync();
// Crash reports to the team: off until app.config.ts has an address for them.
startCrashReports();
// Dev and staging: keep the error that closes the app, for the next launch to show on Home.
installCrashCatcher();
// Faces that an older version left on the phone.
clearOldPictures();

/** Dev and staging: a screen's error is kept and shown, with Try again (see CaughtError). */
export { ErrorBoundary } from '../components/CaughtError';

/** Keeps the crash catcher and the crash reports told which screen is showing. */
function TrackRoute() {
  const path = usePathname();
  // The names of the screen's file, "communities/[id]", without what stands in the address.
  const screen = useSegments().join('/');
  useEffect(() => {
    setCrashRoute(path);
  }, [path]);
  useEffect(() => {
    setReportScreen(screen.split('/').filter(Boolean));
  }, [screen]);
  return null;
}

/**
 * Web previews only (dev and staging): open any screen with ?text=2 (or ?text=200) to draw text
 * at 200%. It holds for the whole visit, so /preview?board=5.1&text=2 opens the board at 200%.
 */
function initialTextScale(): number {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || getAppEnv() === 'prod') return 1;
  const text = new URLSearchParams(window.location.search).get('text');
  return text === '2' || text === '200' ? 2 : 1;
}

export default function RootLayout() {
  const [loaded, error] = useFonts(fontAssets);
  const [textScale] = useState(initialTextScale);

  const ready = loaded || Boolean(error);
  return (
    <View style={styles.app}>
      {ready ? (
        <WithKeyboard>
          <App textScale={textScale} />
        </WithKeyboard>
      ) : null}
      <OpeningScreen ready={ready} />
    </View>
  );
}

function App({ textScale }: { textScale: number }) {
  return (
    <TextScalePreviewContext.Provider value={textScale}>
      <AuthProvider>
        <CounterProvider>
          <StatusBar style="light" />
          {/* Gestures run on the UI thread (D56): every screen sits inside the gesture root. */}
          <GestureHandlerRootView style={styles.app}>
            {/* On the test database: the "Sample data" band, above everything the app draws. */}
            <SampleDataFrame>
              {/* Dev and staging: the way back from the counter phone to the preview page. */}
              <WithPreviewBar>
                <Stack
                  UNSTABLE_router={openOnce}
                  screenLayout={gateRootScreen}
                  screenOptions={{
                    headerShown: false,
                    contentStyle: { backgroundColor: colors.bg },
                  }}
                />
              </WithPreviewBar>
              <UpdateGate />
              <UpdateNotice />
              {/* Dev and staging: the simulated world's messages and pushes, over the screen. */}
              <SimBanner />
              <TrackRoute />
              <SeasonResultOpener />
              {/* "Verify it's you", once after signing up. */}
              <VerifyOffer />
              {/* After the navigator: on a counter phone, keeps the app on the counter screen. */}
              <CounterGate />
              {/* After the navigator: a name left unanswered is asked again at the start (6.10). */}
              <NameGate />
              {/* After the navigator: a tapped push opens its screen, and one that arrives is a banner. */}
              <Pushes />
              {/* After the navigator: the chats' line, while somebody is signed in and the app is open. */}
              <ChatLine />
            </SampleDataFrame>
          </GestureHandlerRootView>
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
});
