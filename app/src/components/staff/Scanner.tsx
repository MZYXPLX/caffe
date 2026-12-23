// The shift's home screen (canvas 12): the camera reads the customer's check-in code. QR codes
// only, and only while this screen is what the phone shows. Under the camera: add a customer by
// number, undo the last punch while it can be undone, and end the shift.
import { CameraView, useCameraPermissions } from 'expo-camera';
import { usePathname } from 'expo-router';
import {
  CalendarPlus,
  CameraOff,
  Check,
  Flashlight,
  FlashlightOff,
  LogOut,
  ScanLine,
  Tickets,
  Undo2,
  UserPlus,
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

import { getAppEnv } from '../../lib/appEnv';
import { COUNTER_PATH } from '../../lib/counterMode';
import { PHONE_CODES } from '../../lib/phoneCodes';
import { checkInOnly, type LastVisit } from '../../lib/staffCopy';
import { borderWidth, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { InitialsCircle } from '../counter/InitialsCircle';
import { IconTile } from '../counter/CounterPage';
import { Body, Button, Heading, Icon, Label, Text } from '../ui';
import { focusRingStyle, useFocusRing } from '../ui/focus';
import { FadeIn, StaffFrame, type StaffScreen } from './StaffFrame';
import { useUndoMinutes } from './useUndoMinutes';

/** A line under the camera: pink when it is about punches (an undo), white otherwise. */
export type ScannerNotice = { text: string; tone: 'pink' | 'text' };

export type ScannerProps = StaffScreen & {
  /** Who is on shift, in full. */
  displayName: string;
  /** The last visit this phone recorded, offered for undo while it is recent. */
  lastVisit: LastVisit | null;
  /** Said once under the camera, after an undo or a check-in without a drink. */
  notice?: ScannerNotice;
  /** Opens as if the phone had refused the camera (board 12 of the preview page). */
  cameraOff?: boolean;
  /** Called once with the text of the code read. */
  onScanned: (payload: string) => void;
  onAddCustomer: () => void;
  /** The printed cards that are on or were used. */
  onPrintedCards?: () => void;
  onOpenUndo: () => void;
  onEndShift: () => void;
  /** Opens the codes to scan without a camera. On the simulated world only. */
  onSimulate?: () => void;
  /** Event requests waiting for this café, shown to an owner on shift only (17.1). */
  requests?: { eventId: string; communityName: string }[];
  onOpenRequest?: (eventId: string) => void;
};

export function Scanner({
  cafeName,
  onActivity,
  moves,
  displayName,
  lastVisit,
  notice,
  cameraOff = false,
  onScanned,
  onAddCustomer,
  onPrintedCards,
  onOpenUndo,
  onEndShift,
  onSimulate,
  requests = [],
  onOpenRequest,
}: ScannerProps) {
  const [request] = requests;
  // The preview page, in dev and staging, opens over the counter: no camera runs behind it.
  const showing = usePathname() === COUNTER_PATH;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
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

  return (
    <StaffFrame cafeName={cafeName} onActivity={onActivity}>
      <ScrollView contentContainerStyle={styles.fill} testID="scanner">
        <View style={styles.onShift} accessible accessibilityLabel={`${displayName} on shift`}>
          <InitialsCircle name={displayName} size={32} />
          <Body small style={styles.flex}>
            <Text variant="small" weight="semibold">
              {displayName}
            </Text>{' '}
            on shift
          </Body>
        </View>

        <View style={styles.camera}>
          {showing ? <LiveCamera off={cameraOff} onRead={handle} onSimulate={onSimulate} /> : null}
        </View>

        <View
          style={[
            styles.actions,
            { paddingHorizontal: screenGutter(width), paddingBottom: insets.bottom + space[6] },
          ]}
        >
          {notice ? (
            // "Undone. Ayesha's card is back to 4 of 6.", where the undo row was.
            <FadeIn moves={moves} style={styles.notice} testID="scanner-notice">
              <Icon icon={Check} size="inline" color={notice.tone} />
              <Body small style={styles.flex}>
                {notice.text}
              </Body>
            </FadeIn>
          ) : null}
          {request && onOpenRequest ? (
            <Button
              testID="scanner-request"
              variant="secondary"
              icon={CalendarPlus}
              label={
                requests.length === 1
                  ? `Event request: ${request.communityName}`
                  : `${requests.length} event requests`
              }
              onPress={() => onOpenRequest(request.eventId)}
            />
          ) : null}
          {/* By phone number, so only while phone codes are on. */}
          {PHONE_CODES ? (
            <Button
              testID="scanner-add"
              variant="secondary"
              icon={UserPlus}
              label="Add a new customer"
              onPress={onAddCustomer}
            />
          ) : null}
          {/* Above the printed cards: it is only there for ten minutes, so it is never below the fold. */}
          {minutesLeft > 0 ? (
            <UndoLink
              what={lastVisit && checkInOnly(lastVisit) ? 'check-in' : 'punch'}
              minutesLeft={minutesLeft}
              onPress={onOpenUndo}
            />
          ) : null}
          {onPrintedCards ? (
            <Button
              testID="scanner-printed"
              variant="secondary"
              icon={Tickets}
              label="Printed cards"
              onPress={onPrintedCards}
            />
          ) : null}
          <Button
            testID="counter-end-shift"
            variant="secondary"
            icon={LogOut}
            label="End shift"
            onPress={onEndShift}
          />
        </View>
      </ScrollView>
    </StaffFrame>
  );
}

/**
 * The camera, its torch and what it says. It is taken down while the scanner is not what the phone
 * shows, so nothing is read and the torch is out; coming back starts it again.
 */
function LiveCamera({
  off,
  onRead,
  onSimulate,
}: {
  off: boolean;
  onRead: (payload: string) => void;
  onSimulate?: () => void;
}) {
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [failed, setFailed] = useState(false);
  const [drawnOff, setDrawnOff] = useState(off);
  const { width } = useWindowDimensions();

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
    target.caffeMockScan = onRead;
    return () => {
      delete target.caffeMockScan;
    };
  }, [onRead]);

  const granted = permission?.granted === true && !drawnOff;
  const running = granted && !failed;

  let middle: ReactNode;
  if (running) {
    middle = (
      <>
        <Corners />
        <View style={styles.prompt}>
          <Heading level="section" style={styles.centre}>
            {"Scan the customer's code"}
          </Heading>
          <Body small color="textMuted" style={styles.centre}>
            It is on their Check in screen and changes every 30 seconds. Printed cards scan here
            too.
          </Body>
        </View>
      </>
    );
  } else if (permission === null) {
    middle = <ActivityIndicator color={colors.text} accessibilityLabel="Starting the camera" />;
  } else if (granted) {
    middle = (
      <CameraMessage title="The camera could not start">
        <Button size="staff" label="Try again" onPress={() => setFailed(false)} />
      </CameraMessage>
    );
  } else if (permission.canAskAgain || drawnOff) {
    middle = (
      <CameraMessage title="Commotion needs the camera to scan codes.">
        <Button
          testID="scanner-allow"
          size="staff"
          label="Allow camera"
          onPress={() => {
            setDrawnOff(false);
            void requestPermission();
          }}
        />
      </CameraMessage>
    );
  } else {
    // Refused for good: the phone no longer asks, so the way on is its settings.
    middle = (
      <CameraMessage
        title="Commotion needs the camera to scan codes."
        line="Turn on the camera for Commotion in this phone's settings, then come back."
      >
        {Platform.OS === 'web' ? null : (
          <Button
            testID="scanner-open-settings"
            size="staff"
            label="Open settings"
            onPress={() => Linking.openSettings()}
          />
        )}
      </CameraMessage>
    );
  }

  return (
    <>
      {running ? (
        <CameraView
          testID="scanner-camera"
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => onRead(data)}
          onMountError={() => setFailed(true)}
        />
      ) : null}
      <View style={styles.tools}>
        {running ? (
          <Label color="textMuted" style={styles.view}>
            Camera view
          </Label>
        ) : (
          <View style={styles.view} />
        )}
        {onSimulate ? <SimulateButton onPress={onSimulate} /> : null}
        {running ? <TorchButton on={torch} onPress={() => setTorch((v) => !v)} /> : null}
      </View>
      <View style={[styles.middle, { paddingHorizontal: screenGutter(width) }]}>{middle}</View>
    </>
  );
}

/** Why there is no camera picture, and the way to get one (canvas 12, camera off). */
function CameraMessage({
  title,
  line,
  children,
}: {
  title: string;
  line?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.message} testID="scanner-message">
      <IconTile icon={CameraOff} />
      <Heading level="section" style={styles.centre}>
        {title}
      </Heading>
      {line ? (
        <Body color="textMuted" style={styles.centre}>
          {line}
        </Body>
      ) : null}
      <View style={styles.stretch}>{children}</View>
    </View>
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

/** Marked as not part of the app: a dashed edge and its name (D63). Dev and staging only. */
function SimulateButton({ onPress }: { onPress: () => void }) {
  const { focused, focusHandlers } = useFocusRing();
  return (
    <Pressable
      testID="scanner-simulate"
      accessibilityRole="button"
      onPress={onPress}
      {...focusHandlers}
      style={[styles.simulate, focused ? focusRingStyle({ onBorder: true }) : null]}
    >
      <Icon icon={ScanLine} size="inline" />
      <Text variant="small" weight="semibold" style={styles.shrink}>
        Simulated scan
      </Text>
    </Pressable>
  );
}

/** The frame the code is held in: as drawn, or what a short phone has room for. */
function Corners() {
  const [size, setSize] = useState(SMALL_FRAME);
  return (
    <View
      style={styles.finder}
      onLayout={({ nativeEvent: { layout } }) =>
        setSize(Math.floor(Math.min(FRAME, layout.width, layout.height)))
      }
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={{ width: size, height: size }}>
        <View style={[styles.corner, styles.topLeft]} />
        <View style={[styles.corner, styles.topRight]} />
        <View style={[styles.corner, styles.bottomLeft]} />
        <View style={[styles.corner, styles.bottomRight]} />
      </View>
    </View>
  );
}

function UndoLink({
  what,
  minutesLeft,
  onPress,
}: {
  what: 'punch' | 'check-in';
  minutesLeft: number;
  onPress: () => void;
}) {
  const { focused, focusHandlers } = useFocusRing();
  return (
    <Pressable
      testID="scanner-undo"
      accessibilityRole="button"
      accessibilityLabel={`Undo last ${what}, ${minutesLeft} min left`}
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
        {`Undo last ${what} `}
        <Text color="textMuted">{`· ${minutesLeft} min left`}</Text>
      </Text>
    </Pressable>
  );
}

/** The frame on the canvas, and the smallest it gets. */
const FRAME = 248;
const SMALL_FRAME = 168;
const CORNER = 44;
const EDGE = 4;

const styles = StyleSheet.create({
  fill: {
    flexGrow: 1,
  },
  flex: {
    flex: 1,
  },
  shrink: {
    flexShrink: 1,
  },
  stretch: {
    alignSelf: 'stretch',
  },
  centre: {
    textAlign: 'center',
  },
  onShift: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: space[5],
    backgroundColor: colors.surface,
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: colors.line,
  },
  camera: {
    flexGrow: 1,
    minHeight: 320,
    backgroundColor: colors.mapTile,
  },
  // Large text puts the words on a line above the buttons.
  tools: {
    minHeight: tapTarget.staff,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[2],
    paddingTop: space[2],
    paddingLeft: space[5],
    paddingRight: space[2],
  },
  view: {
    flexGrow: 1,
  },
  simulate: {
    minHeight: tapTarget.staff,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingHorizontal: space[3],
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderStyle: 'dashed',
    borderColor: colors.textMuted,
    backgroundColor: colors.surface,
  },
  torch: {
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
  middle: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[4],
    paddingTop: space[2],
    paddingBottom: space[4],
  },
  message: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: space[4],
  },
  // Behind the words so they read over any camera picture.
  prompt: {
    alignItems: 'center',
    gap: space[1],
    paddingVertical: space[2],
    paddingHorizontal: space[4],
    borderRadius: radii.inner,
    backgroundColor: colors.scrim,
  },
  finder: {
    flexGrow: 1,
    flexBasis: SMALL_FRAME,
    maxHeight: FRAME,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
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
  actions: {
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
  undo: {
    minHeight: tapTarget.staff,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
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
