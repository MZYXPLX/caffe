// The camera that reads a friend's code (7.44): QR codes only, and only while this screen shows. It
// fills the screen, with a frame in the shape of the print the code is on. Before the phone asks for the
// camera our own words say why; refused for good, the way on is its settings.
import { CameraView, useCameraPermissions } from 'expo-camera';
import {
  CameraOff,
  Flashlight,
  FlashlightOff,
  QrCode as QrIcon,
  ScanLine,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { SimulatedFriendCode } from '../../data';
import { getAppEnv } from '../../lib/appEnv';
import { borderWidth, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { AskSheet } from '../communities/parts';
import { Middle, MoreUnder, PeopleTop, useLowScreen, useMoreUnder } from '../people/parts';
import { Body, Button, Icon, Text } from '../ui';
import { ON_PAPER } from './Print';

const WHY = "The camera reads the code on your friend's phone. Nothing is recorded.";
const OFF =
  "Turn it on in your phone's settings, then come back. Or let your friend scan your code.";

export function FriendCamera({
  onRead,
  onBack,
  onMyCode,
  off = false,
  codes,
}: {
  /** Called once, with the text of the code read. */
  onRead: (text: string) => void;
  onBack: () => void;
  onMyCode: () => void;
  /** Boards: opens as if the phone had not been asked yet, or had refused for good. */
  off?: false | 'ask' | 'refused';
  /** The codes to scan without a second phone. On the simulated world only. */
  codes?: () => Promise<SimulatedFriendCode[]>;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const low = useLowScreen();
  const { more, measure } = useMoreUnder();
  const gutter = screenGutter(width);
  const [torch, setTorch] = useState(false);
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [drawn, setDrawn] = useState(off);
  const [failed, setFailed] = useState(false);

  // The camera reports a code many times a second; only the first counts.
  const read = useRef(false);
  const handle = useCallback(
    (text: string) => {
      if (read.current) return;
      read.current = true;
      onRead(text);
    },
    [onRead],
  );

  // Back from the phone's settings: the permission may have changed there.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void getPermission();
    });
    return () => subscription.remove();
  }, [getPermission]);

  const granted = permission?.granted === true && !drawn;
  const running = granted && !failed;
  const canAsk = drawn ? drawn === 'ask' : permission?.canAskAgain === true;

  let middle: ReactNode;
  let action: ReactNode = null;
  if (permission === null && !drawn) {
    middle = <ActivityIndicator color={colors.text} accessibilityLabel="Starting the camera" />;
  } else if (granted) {
    middle = (
      <Middle wordsFirst icon={CameraOff} title="The camera could not start">
        Close other apps that use the camera, then try again.
      </Middle>
    );
    action = (
      <Button label="Try again" onPress={() => setFailed(false)} testID="friend-camera-retry" />
    );
  } else if (canAsk) {
    middle = (
      <Middle wordsFirst icon={CameraOff} title="Commotion needs the camera to scan">
        {WHY}
      </Middle>
    );
    action = (
      <Button
        label="Continue"
        onPress={() => {
          setDrawn(false);
          void requestPermission();
        }}
        testID="friend-camera-allow"
      />
    );
  } else {
    middle = (
      <Middle wordsFirst icon={CameraOff} title="The camera is off for Commotion">
        {OFF}
      </Middle>
    );
    action =
      Platform.OS === 'web' ? null : (
        <Button
          label="Open settings"
          onPress={() => void Linking.openSettings()}
          testID="friend-camera-settings"
        />
      );
  }

  const simulated =
    getAppEnv() !== 'prod' && codes ? <Simulated codes={codes} onPick={handle} /> : null;
  if (running) {
    // As wide as the board's, and smaller on a short phone, so that all of the frame shows.
    const frame = low ? 232 : 296;
    const shade = { paddingHorizontal: gutter, backgroundColor: colors.scrim };
    return (
      <View style={styles.screen} testID="friend-scan">
        <CameraView
          testID="friend-camera"
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => handle(data)}
          onMountError={() => setFailed(true)}
        />
        <ScrollView contentContainerStyle={styles.over} bounces={false}>
          <View style={{ backgroundColor: colors.scrim, paddingTop: insets.top }}>
            <PeopleTop close onBack={onBack} />
          </View>
          <View style={[shade, styles.head]}>
            <Text variant="code" accessibilityRole="header" style={styles.centred}>
              {"Scan a friend's code"}
            </Text>
          </View>
          <View style={styles.across}>
            <View style={styles.shade} />
            <View style={[styles.frame, { width: frame }]}>
              <View style={{ height: frame - 2 * EDGE }} />
              <View style={styles.band}>
                <Text
                  variant="section"
                  color="bg"
                  accessibilityRole="text"
                  maxFontSizeMultiplier={ON_PAPER}
                  style={styles.centred}
                >
                  Hold their code here
                </Text>
              </View>
            </View>
            <View style={styles.shade} />
          </View>
          <View style={[shade, styles.under, { paddingBottom: insets.bottom + space[4] }]}>
            <Text variant="small" style={styles.centred}>
              They open Friends, then Add a friend.
            </Text>
            {simulated}
            <View style={styles.ways}>
              <Button
                variant="quiet"
                label="Show my code instead"
                onPress={onMyCode}
                style={styles.mine}
                testID="friend-scan-mine"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={torch ? 'Turn off the torch' : 'Turn on the torch'}
                accessibilityState={{ selected: torch }}
                onPress={() => setTorch((on) => !on)}
                style={styles.torch}
                testID="friend-torch"
              >
                <Icon icon={torch ? FlashlightOff : Flashlight} />
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]} testID="friend-scan-off">
      <PeopleTop close onBack={onBack} />
      <ScrollView
        {...measure}
        contentContainerStyle={[styles.middle, { paddingHorizontal: gutter }]}
      >
        {middle}
      </ScrollView>
      <View
        style={[
          styles.foot,
          { paddingHorizontal: gutter, paddingBottom: insets.bottom + space[4] },
        ]}
      >
        {more ? <MoreUnder /> : null}
        {action}
        <Button
          variant="secondary"
          icon={QrIcon}
          label="Show my code instead"
          onPress={onMyCode}
          testID="friend-scan-mine"
        />
        {simulated}
      </View>
    </View>
  );
}

/** Not part of the app (D63): whose code the camera sees, for testing with one phone. */
function Simulated({
  codes,
  onPick,
}: {
  codes: () => Promise<SimulatedFriendCode[]>;
  onPick: (text: string) => void;
}) {
  const [list, setList] = useState<SimulatedFriendCode[] | null>(null);
  const picked = useRef(false);
  const pick = async (code: SimulatedFriendCode) => {
    if (picked.current) return;
    picked.current = true;
    const text = await code.read();
    setList(null);
    onPick(text);
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Simulated scan"
        onPress={() => void codes().then(setList, () => {})}
        style={[styles.simulated, styles.open]}
        testID="friend-simulate"
      >
        <Icon icon={ScanLine} size="inline" />
        <Text variant="small">Simulated scan</Text>
      </Pressable>
      <AskSheet
        visible={list !== null}
        title="Simulated scan"
        onClose={() => setList(null)}
        testID="friend-codes"
      >
        <Body small color="textMuted">
          For testing with one phone. Pick whose code the camera sees.
        </Body>
        {list?.map((code) => (
          <Pressable
            key={code.label}
            accessibilityRole="button"
            onPress={() => void pick(code)}
            style={styles.simulated}
            testID={`friend-code-${code.label}`}
          >
            <Text weight="semibold">{code.label}</Text>
            <Text variant="label" color="textMuted">
              {code.note}
            </Text>
          </Pressable>
        ))}
      </AskSheet>
    </>
  );
}

const EDGE = 3;
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  // On the picture: what is around the frame is dimmed, so the words on it can be read in any light.
  over: { flexGrow: 1 },
  head: { paddingTop: space[4], paddingBottom: 28 },
  across: { flexDirection: 'row' },
  shade: { flex: 1, backgroundColor: colors.scrim },
  frame: { borderWidth: EDGE, borderColor: colors.text },
  band: {
    minHeight: 72,
    paddingHorizontal: space[2],
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.text,
  },
  under: { flexGrow: 1, paddingTop: 28, gap: space[4] },
  ways: {
    marginTop: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
  },
  mine: { flexShrink: 1 },
  torch: {
    width: tapTarget.staff,
    height: tapTarget.staff,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    backgroundColor: colors.bg,
  },
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  foot: { paddingTop: space[4], gap: space[3] },
  centred: { textAlign: 'center' },
  simulated: {
    minHeight: tapTarget.regular,
    justifyContent: 'center',
    paddingVertical: space[2],
    paddingHorizontal: space[4],
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderStyle: 'dashed',
    borderColor: colors.textMuted,
    backgroundColor: colors.surface,
  },
  open: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
});
