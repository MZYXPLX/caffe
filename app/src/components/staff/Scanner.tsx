// The shift's home screen (canvas StaffScanner): the camera reads the customer's check-in code.
// QR codes only. While the last visit this phone recorded can still be undone, a button under
// the camera leads to it.
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Check, Flashlight, FlashlightOff, SlidersVertical, Undo2 } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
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

import { getAppEnv } from '../../lib/appEnv';
import type { LastVisit } from '../../lib/staffCopy';
import { borderWidth, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { Body, Button, Heading, Icon, Text } from '../ui';
import { focusRingStyle, useFocusRing } from '../ui/focus';
import { BandButton, StaffFrame } from './StaffFrame';
import { useUndoMinutes } from './useUndoMinutes';

export type ScannerProps = {
  cafeName: string;
  onActivity: () => void;
  /** The last visit this phone recorded, offered for undo while it is recent. */
  lastVisit: LastVisit | null;
  /** Said once under the camera, for example after an undo. */
  notice?: string;
  /** Called once with the text of the code read. */
  onScanned: (payload: string) => void;
  onOpenUndo: () => void;
  onOpenSettings: () => void;
};

export function Scanner({
  cafeName,
  onActivity,
  lastVisit,
  notice,
  onScanned,
  onOpenUndo,
  onOpenSettings,
}: ScannerProps) {
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [failed, setFailed] = useState(false);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const minutesLeft = useUndoMinutes(lastVisit?.recordedAt ?? null);

  // The camera reports a code many times a second; only the first counts.
  const read = useRef(false);
  const handle = useCallback(
    (payload: string) => {
      if (read.current) return;
      read.current = true;
      onScanned(payload);
    },
    [onScanned],
  );

  // Back from the phone's settings: the permission may have changed there.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') getPermission();
    });
    return () => subscription.remove();
  }, [getPermission]);

  // Dev web preview only: the browser cannot run a real camera scan, so a test can hand the
  // screen a code as the camera would, with window.caffeMockScan('caffe1:...'). Never on a phone
  // and never in a production build.
  useEffect(() => {
    if (!__DEV__ || Platform.OS !== 'web' || getAppEnv() === 'prod') return;
    const target = globalThis as { caffeMockScan?: (payload: string) => void };
    target.caffeMockScan = handle;
    return () => {
      delete target.caffeMockScan;
    };
  }, [handle]);

  const granted = permission?.granted === true;
  const running = granted && !failed;
  const showBar = Boolean(notice) || minutesLeft > 0;

  return (
    <StaffFrame
      cafeName={cafeName}
      onActivity={onActivity}
      trailing={
        <BandButton
          icon={SlidersVertical}
          label="Staff settings"
          onPress={onOpenSettings}
          testID="staff-settings"
        />
      }
    >
      <ScrollView contentContainerStyle={styles.fill}>
        <View style={styles.camera} testID="scanner">
          {running ? (
            <CameraView
              testID="scanner-camera"
              style={StyleSheet.absoluteFill}
              facing="back"
              enableTorch={torch}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => handle(data)}
              onMountError={() => setFailed(true)}
            />
          ) : null}
          <View style={[styles.overlay, { paddingHorizontal: gutter }]}>
            {running ? <TorchButton on={torch} onPress={() => setTorch((v) => !v)} /> : null}
            {permission === null ? (
              <ActivityIndicator color={colors.text} accessibilityLabel="Starting the camera" />
            ) : !granted ? (
              <NoPermission
                canAsk={permission.canAskAgain}
                onAllow={() => {
                  requestPermission();
                }}
              />
            ) : failed ? (
              <View style={styles.message}>
                <Heading level="section" style={styles.centre}>
                  The camera could not start
                </Heading>
                <Button size="staff" label="Try again" onPress={() => setFailed(false)} />
              </View>
            ) : (
              <>
                <Corners />
                <View style={styles.prompt}>
                  <Heading level="section" style={styles.centre}>
                    {"Scan the customer's code"}
                  </Heading>
                  <Body small color="textMuted" style={styles.centre}>
                    It is on their Check in screen and changes every 30 seconds.
                  </Body>
                </View>
              </>
            )}
          </View>
        </View>

        {showBar ? (
          <View
            style={[
              styles.bar,
              { paddingHorizontal: gutter, paddingBottom: insets.bottom + space[8] },
            ]}
          >
            {notice ? (
              <View style={styles.notice} accessibilityLiveRegion="polite" testID="scanner-notice">
                <Icon icon={Check} size="inline" color="pink" />
                <Body small style={styles.noticeText}>
                  {notice}
                </Body>
              </View>
            ) : null}
            {minutesLeft > 0 ? <UndoLink minutesLeft={minutesLeft} onPress={onOpenUndo} /> : null}
          </View>
        ) : null}
      </ScrollView>
    </StaffFrame>
  );
}

function TorchButton({ on, onPress }: { on: boolean; onPress: () => void }) {
  const { focused, focusHandlers } = useFocusRing();
  return (
    <Pressable
      testID="scanner-torch"
      accessibilityRole="button"
      accessibilityLabel={on ? 'Turn off torch' : 'Turn on torch'}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      {...focusHandlers}
      style={[styles.torch, on ? styles.torchOn : null, focused ? focusRingStyle() : null]}
    >
      <Icon icon={on ? FlashlightOff : Flashlight} />
    </Pressable>
  );
}

function NoPermission({ canAsk, onAllow }: { canAsk: boolean; onAllow: () => void }) {
  return (
    <View style={styles.message} testID="scanner-permission">
      <Heading level="section" style={styles.centre}>
        {canAsk ? 'Allow the camera' : 'Camera access is off'}
      </Heading>
      <Body color="textMuted" style={styles.centre}>
        {canAsk
          ? 'Caffe uses the camera only to scan check-in codes.'
          : "Turn on the camera for Caffe in this phone's settings, then come back."}
      </Body>
      {canAsk ? (
        <Button testID="scanner-allow" size="staff" label="Allow camera" onPress={onAllow} />
      ) : Platform.OS !== 'web' ? (
        <Button
          testID="scanner-open-settings"
          size="staff"
          label="Open settings"
          onPress={() => Linking.openSettings()}
        />
      ) : null}
    </View>
  );
}

function Corners() {
  return (
    <View
      style={styles.frame}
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

function UndoLink({ minutesLeft, onPress }: { minutesLeft: number; onPress: () => void }) {
  const { focused, focusHandlers } = useFocusRing();
  return (
    <Pressable
      testID="scanner-undo"
      accessibilityRole="button"
      accessibilityLabel={`Undo last punch, ${minutesLeft} min left`}
      onPress={onPress}
      {...focusHandlers}
      style={({ pressed }) => [
        styles.undo,
        pressed ? styles.undoPressed : null,
        focused ? focusRingStyle() : null,
      ]}
    >
      <Icon icon={Undo2} size="inline" />
      <Text weight="semibold" tabular style={styles.undoText}>
        Undo last punch <Text color="textMuted">{`· ${minutesLeft} min left`}</Text>
      </Text>
    </Pressable>
  );
}

const FRAME = 248;
const CORNER = 44;
const EDGE = 4;

const styles = StyleSheet.create({
  fill: {
    flexGrow: 1,
  },
  camera: {
    flexGrow: 1,
    minHeight: 360,
    backgroundColor: colors.mapTile,
  },
  overlay: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[6],
    // Clear of the torch button.
    paddingTop: tapTarget.staff + space[4],
    paddingBottom: space[6],
  },
  torch: {
    position: 'absolute',
    top: space[2],
    right: space[2],
    width: tapTarget.staff,
    height: tapTarget.staff,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    backgroundColor: colors.surface,
  },
  torchOn: {
    backgroundColor: colors.surfaceInner,
  },
  message: {
    alignSelf: 'stretch',
    gap: space[4],
  },
  centre: {
    textAlign: 'center',
  },
  // Behind the words so they read over any camera picture.
  prompt: {
    alignItems: 'center',
    gap: space[1],
    paddingVertical: space[3],
    paddingHorizontal: space[4],
    borderRadius: radii.inner,
    backgroundColor: colors.scrim,
  },
  frame: {
    width: FRAME,
    height: FRAME,
  },
  corner: {
    position: 'absolute',
    width: CORNER,
    height: CORNER,
    borderColor: colors.text,
  },
  topLeft: {
    left: 0,
    top: 0,
    borderLeftWidth: EDGE,
    borderTopWidth: EDGE,
    borderTopLeftRadius: radii.inner,
  },
  topRight: {
    right: 0,
    top: 0,
    borderRightWidth: EDGE,
    borderTopWidth: EDGE,
    borderTopRightRadius: radii.inner,
  },
  bottomLeft: {
    left: 0,
    bottom: 0,
    borderLeftWidth: EDGE,
    borderBottomWidth: EDGE,
    borderBottomLeftRadius: radii.inner,
  },
  bottomRight: {
    right: 0,
    bottom: 0,
    borderRightWidth: EDGE,
    borderBottomWidth: EDGE,
    borderBottomRightRadius: radii.inner,
  },
  bar: {
    gap: 10,
    paddingTop: space[4],
    backgroundColor: colors.bg,
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  noticeText: {
    flex: 1,
  },
  undo: {
    minHeight: tapTarget.staff,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    borderRadius: radii.button,
  },
  undoPressed: {
    backgroundColor: colors.surfaceInner,
  },
  undoText: {
    flexShrink: 1,
    textAlign: 'center',
  },
});
