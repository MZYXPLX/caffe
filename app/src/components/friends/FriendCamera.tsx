// The camera that reads a friend's code: QR codes only, and only while this screen shows. Before the
// phone asks for the camera our own words say why; refused for good, the way on is its settings.
import { CameraView, useCameraPermissions } from 'expo-camera';
import { CameraOff, QrCode as QrIcon, ScanLine } from 'lucide-react-native';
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
import { borderWidth, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { AskSheet } from '../communities/parts';
import { Middle, PeopleTop } from '../people/parts';
import { Body, Button, Heading, Icon, Text } from '../ui';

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
  const gutter = screenGutter(width);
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
  if (running) {
    middle = <Corners />;
  } else if (permission === null && !drawn) {
    middle = <ActivityIndicator color={colors.text} accessibilityLabel="Starting the camera" />;
  } else if (granted) {
    middle = (
      <Middle icon={CameraOff} title="The camera could not start">
        Close other apps that use the camera, then try again.
      </Middle>
    );
    action = (
      <Button label="Try again" onPress={() => setFailed(false)} testID="friend-camera-retry" />
    );
  } else if (canAsk) {
    middle = (
      <Middle icon={CameraOff} title="Commotion needs the camera to scan">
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
      <Middle icon={CameraOff} title="The camera is off for Commotion">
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

  return (
    <View style={styles.screen} testID={running ? 'friend-scan' : 'friend-scan-off'}>
      {running ? (
        <CameraView
          testID="friend-camera"
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => handle(data)}
          onMountError={() => setFailed(true)}
        />
      ) : null}
      <View style={[styles.bar, { paddingTop: insets.top }]}>
        <PeopleTop title="Scan a friend's code" onBack={onBack} />
      </View>
      <ScrollView contentContainerStyle={[styles.middle, { paddingHorizontal: gutter }]}>
        {middle}
      </ScrollView>
      <View
        style={[
          styles.foot,
          { paddingHorizontal: gutter, paddingBottom: insets.bottom + space[4] },
        ]}
      >
        {running ? (
          <View style={styles.words}>
            <Heading level="section" style={styles.centred}>
              {"Point at your friend's code"}
            </Heading>
            <Body small color="textMuted" style={styles.centred}>
              It is in their Profile, under Friends, My code.
            </Body>
          </View>
        ) : null}
        {action}
        <Button
          variant="secondary"
          icon={QrIcon}
          label="Show my code instead"
          onPress={onMyCode}
          testID="friend-scan-mine"
        />
        {codes ? <Simulated codes={codes} onPick={handle} /> : null}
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

/** Where to hold the code. Drawn over the picture, and read out by nobody. */
function Corners() {
  return (
    <View
      style={styles.corners}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.corner, styles.topLeft]} />
      <View style={[styles.corner, styles.topRight]} />
      <View style={[styles.corner, styles.bottomLeft]} />
      <View style={[styles.corner, styles.bottomRight]} />
    </View>
  );
}

const EDGE = 3;
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  bar: { backgroundColor: colors.bg },
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  foot: {
    paddingTop: space[4],
    gap: space[3],
    backgroundColor: colors.bg,
  },
  words: { gap: space[1] },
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
  corners: { width: 232, height: 232 },
  corner: { position: 'absolute', width: 40, height: 40, borderColor: colors.text },
  topLeft: {
    top: 0,
    left: 0,
    borderTopWidth: EDGE,
    borderLeftWidth: EDGE,
    borderTopLeftRadius: radii.inner,
  },
  topRight: {
    top: 0,
    right: 0,
    borderTopWidth: EDGE,
    borderRightWidth: EDGE,
    borderTopRightRadius: radii.inner,
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: EDGE,
    borderLeftWidth: EDGE,
    borderBottomLeftRadius: radii.inner,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: EDGE,
    borderRightWidth: EDGE,
    borderBottomRightRadius: radii.inner,
  },
});
