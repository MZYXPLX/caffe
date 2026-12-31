// The host's scanner (11.4 to 11.6, 11.11, 11.12 and the states of 11.3): how many are here, the camera with a
// frame in the shape of a ticket, and under it what the ticket was. It reads the next guest without a tap. What
// it says stands under the frame at every text size, and Mark by hand and the torch stay in reach.
import {
  CameraOff,
  CalendarCheck,
  CalendarX,
  ChevronLeft,
  Clock,
  Flashlight,
  FlashlightOff,
  UserCheck,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { DoorClosed, DoorCount, OrganiserEvent } from '../../data';
import { useOnline } from '../../lib/connection';
import {
  borderWidth,
  colors,
  HEADING_MAX_FONT_SCALE,
  radii,
  screenGutter,
  space,
  tapTarget,
  typeScale,
} from '../../theme';
import { CodeCameraView } from '../camera/CodeCameraView';
import { useCodeCamera } from '../camera/useCodeCamera';
import { useInFront } from '../camera/useInFront';
import { useFootLine } from '../FootLine';
import { refusalText, stateAt } from '../organiser/copy';
import { linesOf } from '../people/fitWords';
import { useLowScreen } from '../people/parts';
import { Arrive, Button, Icon, Text, useLargeText } from '../ui';
import { say } from '../verify/parts';
import { AnswerCard, CARD_EDGE } from './AnswerCard';
import {
  BY_HAND_LATER,
  CANCELLED,
  doorTimes,
  hereText,
  NOTHING_CHECKED,
  opensText,
  OVER,
  untilWhen,
} from './copy';
import { SimulatedTickets, type TicketCodes } from './SimulatedTickets';
import { useScanning } from './useScanning';

/** The words stand this long before the scanner closes by itself to the event's page. */
export const CLOSES_AFTER_MS = 2500;

/** Scanning is over for this host here: they go on from the event's page. */
const LEAVES: readonly DoorClosed[] = ['cancelled', 'notHost'];

export function DoorScanner({
  event,
  now,
  count,
  camera = false,
  codes,
  first,
  onClose,
  onMark,
  onProof,
}: {
  event: OrganiserEvent;
  now: number;
  /** How many are here, of how many. Null until it is known. */
  count: DoorCount | null;
  /** Boards: the camera not allowed yet, refused for good, or the frame drawn on a phone that has none. */
  camera?: false | 'ask' | 'refused' | 'drawn';
  /** The tickets to scan without a second phone. On the simulated world only. */
  codes?: TicketCodes;
  /** Boards: one of `codes` by its label, as if the camera had read it. */
  first?: string;
  /** To the event's page. By itself when it was cancelled, or this person no longer runs it. */
  onClose: () => void;
  onMark: () => void;
  onProof: (paymentId: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const { opens, ends, marksUntil } = doorTimes(event);
  const { reading, read, letIn } = useScanning(event.id, opens);
  const { answer, busy, turn } = reading;
  const online = useOnline();
  const inFront = useInFront();
  const phone = useCodeCamera(camera === 'drawn' ? false : camera);
  const [torch, setTorch] = useState(false);
  const { measure, line } = useFootLine();
  const { frame, over } = useFrame();

  const opened = useRef(false);
  useEffect(() => {
    const code = first && !opened.current ? codes?.().find((c) => c.label === first) : undefined;
    if (!code) return;
    opened.current = true;
    void code.read().then((payload) => read(payload, true));
  }, [first, codes, read]);

  const state = stateAt(event, now);
  let closed: DoorClosed | null = null;
  if (state === 'cancelled') closed = 'cancelled';
  else if (answer?.kind === 'closed' && answer.why !== 'notYet') closed = answer.why;
  else if (state === 'done' || now >= ends) closed = 'over';
  else if (now < opens) closed = 'notYet';

  const leaves = closed !== null && LEAVES.includes(closed);
  const why = closed === 'notHost' ? refusalText('not_organiser') : CANCELLED;
  useEffect(() => {
    if (!leaves) return;
    say(why);
    const timer = setTimeout(onClose, CLOSES_AFTER_MS);
    return () => clearTimeout(timer);
    // Once, whatever else changes on the page meanwhile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaves]);

  const byHand = (
    <Button
      variant="quiet"
      icon={UserCheck}
      label="Mark by hand"
      onPress={onMark}
      style={styles.byHand}
      testID="door-mark"
    />
  );

  if (closed) {
    const canMark = closed === 'over' && now < marksUntil;
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]} testID={`door-${closed}`}>
        <DoorTop count={count} onClose={onClose} />
        <ScrollView {...measure} contentContainerStyle={[styles.message, pad(gutter)]}>
          <Notice
            icon={closed === 'notYet' ? Clock : closed === 'over' ? CalendarCheck : CalendarX}
            title={closed === 'notYet' ? opensText(opens, now) : closed === 'over' ? OVER : why}
          >
            {canMark
              ? `You can mark people who weren't scanned until ${untilWhen(marksUntil, now)}.`
              : undefined}
          </Notice>
        </ScrollView>
        <View style={[styles.foot, pad(gutter), { paddingBottom: insets.bottom + space[4] }]}>
          {line}
          {canMark ? (
            <Button label="Mark by hand" icon={UserCheck} onPress={onMark} testID="door-mark" />
          ) : closed === 'notYet' ? (
            <Button
              variant="secondary"
              icon={ChevronLeft}
              label="Back to the event"
              onPress={onClose}
              testID="door-back"
            />
          ) : null}
        </View>
      </View>
    );
  }

  const running = phone.state === 'running' && inFront;
  // A picked ticket stands in for the camera, so what it leads to is drawn as with one.
  const standsIn = codes !== undefined && (turn > 0 || camera === 'drawn');
  const framed = phone.state === 'running' || standsIn;
  /** Over the camera's picture, so that words can be read in any light. */
  const shade = running ? styles.shade : null;
  const simulate = codes ? (
    <SimulatedTickets codes={codes} onPick={(payload) => read(payload, true)} />
  ) : null;

  let under: ReactNode;
  if (!online || answer?.kind === 'offline') {
    under = <NoConnection />;
  } else if (answer) {
    under = (
      <Arrive key={turn} style={styles.card}>
        <AnswerCard answer={answer} opensAt={opens} busy={busy} onProof={onProof} onLetIn={letIn} />
      </Arrive>
    );
  } else if (busy) {
    under = <Checking />;
  } else if (framed) {
    under = (
      <View style={styles.words}>
        <Text variant="code" style={styles.centred} maxFontSizeMultiplier={HEADING_MAX_FONT_SCALE}>
          Point at their ticket
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.screen} testID="door-scanner">
      {running ? (
        <CodeCameraView testID="door-camera" torch={torch} onRead={read} onFail={phone.fail} />
      ) : null}
      <View style={[shade, { paddingTop: insets.top }]}>
        <DoorTop count={count} onClose={onClose} right={simulate} />
      </View>
      <ScrollView {...measure} contentContainerStyle={styles.grow} bounces={false}>
        {framed ? (
          <>
            <View style={[shade, { height: over }]} />
            <View style={styles.across}>
              <View style={[styles.side, shade]} />
              <Frame size={frame} good={answer?.kind === 'in'} />
              <View style={[styles.side, shade]} />
            </View>
          </>
        ) : (
          <NoCamera phone={phone} gutter={gutter} />
        )}
        <View style={[styles.under, shade]}>{under}</View>
      </ScrollView>
      <View style={[styles.ways, shade, { paddingBottom: insets.bottom + space[4] }]}>
        {line}
        {/* What is marked goes to the server, so not without internet. */}
        {online ? byHand : <View />}
        {phone.state === 'running' ? (
          <Square
            icon={torch ? FlashlightOff : Flashlight}
            label={torch ? 'Turn off the torch' : 'Turn on the torch'}
            selected={torch}
            onPress={() => setTorch((on) => !on)}
            testID="door-torch"
          />
        ) : null}
      </View>
    </View>
  );
}

/** Most answers come at once. One that does not is asked for again, so the words say what is going on. */
export const SLOW_MS = 1000;

function Checking() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View style={styles.words} accessibilityLiveRegion="polite" testID="door-checking">
      <ActivityIndicator
        color={colors.text}
        accessibilityLabel={slow ? undefined : 'Checking the ticket'}
      />
      {slow ? (
        <Text style={styles.centred} maxFontSizeMultiplier={HEADING_MAX_FONT_SCALE}>
          Checking the ticket
        </Text>
      ) : null}
    </View>
  );
}

const NoConnection = () => (
  <View style={styles.words} accessibilityLiveRegion="polite" testID="door-offline">
    <Text variant="code" style={styles.centred} maxFontSizeMultiplier={HEADING_MAX_FONT_SCALE}>
      No connection.
    </Text>
    <Text style={styles.centred} maxFontSizeMultiplier={HEADING_MAX_FONT_SCALE}>
      {NOTHING_CHECKED}
    </Text>
    <Text
      variant="small"
      color="textMuted"
      style={styles.centred}
      maxFontSizeMultiplier={HEADING_MAX_FONT_SCALE}
    >
      {BY_HAND_LATER}
    </Text>
  </View>
);

/** Opened without internet: it is not known which event it is for, and nothing could be checked. */
export function ScannerOffline({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { frame, over } = useFrame();
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]} testID="door-scanner">
      <DoorTop onClose={onClose} />
      <ScrollView contentContainerStyle={styles.grow} bounces={false}>
        <View style={{ height: over }} />
        <View style={styles.across}>
          <View style={styles.side} />
          <Frame size={frame} waiting />
          <View style={styles.side} />
        </View>
        <View style={[styles.under, { paddingBottom: insets.bottom + space[4] }]}>
          <NoConnection />
        </View>
      </ScrollView>
    </View>
  );
}

/** Close, and how many are here. */
export function DoorTop({
  count = null,
  right,
  onClose,
}: {
  count?: DoorCount | null;
  right?: ReactNode;
  onClose: () => void;
}) {
  const { width } = useWindowDimensions();
  return (
    <View style={styles.top}>
      <Square icon={X} label="Close the scanner" onPress={onClose} testID="door-close" />
      <View style={styles.count}>
        {count && count.guests > 0 ? (
          <Count count={count} room={width - 2 * SQUARE - 2 * space[2]} />
        ) : null}
      </View>
      {right ?? <View style={styles.square} />}
    </View>
  );
}

/** "9 of 14 here", on one line where that is possible at the size the phone asks for. */
function Count({ count, room }: { count: DoorCount; room: number }) {
  const words = hereText(count);
  const size = typeScale.code.fontSize;
  const most = [HEADING_MAX_FONT_SCALE, 1.3, 1.15].find(
    (by) => linesOf(words, room, size * by) < 2,
  );
  return (
    <Text
      variant="code"
      tabular
      style={styles.centred}
      maxFontSizeMultiplier={most ?? 1}
      testID="door-count"
    >
      {words}
    </Text>
  );
}

/** The frame as on the boards, and smaller on a low phone, so that the answer under it shows whole. */
export function useFrame(): { frame: number; over: number } {
  const { width, height } = useWindowDimensions();
  const low = useLowScreen();
  const large = useLargeText();
  if (low) return { frame: large ? 152 : 200, over: space[2] };
  return { frame: Math.min(FRAME, width - 80), over: height < 760 ? space[6] : 56 };
}

/** Where the ticket is held: four corners, and closed in white for a guest who is in. */
export function Frame({
  size,
  good = false,
  waiting = false,
}: {
  size: number;
  good?: boolean;
  /** Nothing can be held in it yet. */
  waiting?: boolean;
}) {
  const corner = [styles.corner, waiting ? styles.waiting : null];
  return (
    <View
      style={[{ width: size, height: size }, good ? styles.good : null]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={good ? 'door-frame-good' : 'door-frame'}
    >
      {good ? null : (
        <>
          <View style={[corner, styles.topLeft]} />
          <View style={[corner, styles.topRight]} />
          <View style={[corner, styles.bottomLeft]} />
          <View style={[corner, styles.bottomRight]} />
        </>
      )}
    </View>
  );
}

/** Why there is no camera picture, and the way to get one. */
function NoCamera({ phone, gutter }: { phone: ReturnType<typeof useCodeCamera>; gutter: number }) {
  if (phone.state === 'starting') {
    return (
      <View style={[styles.noCamera, pad(gutter)]}>
        <ActivityIndicator color={colors.text} accessibilityLabel="Starting the camera" />
      </View>
    );
  }
  const failed = phone.state === 'failed';
  const refused = phone.state === 'refused';
  return (
    <View style={[styles.noCamera, pad(gutter)]} testID="door-no-camera">
      <Notice
        icon={CameraOff}
        title={
          failed ? 'The camera could not start' : 'Commotion needs the camera to scan tickets.'
        }
      >
        {refused ? "Turn it on in your phone's settings, then come back." : undefined}
      </Notice>
      {failed ? (
        <Button label="Try again" onPress={phone.retry} testID="door-retry" />
      ) : !refused ? (
        <Button label="Allow camera" onPress={phone.allow} testID="door-allow" />
      ) : Platform.OS === 'web' ? null : (
        <Button
          label="Open settings"
          onPress={() => void Linking.openSettings()}
          testID="door-settings"
        />
      )}
    </View>
  );
}

/** An icon in a tile, a line in Lora and one under it. */
function Notice({ icon, title, children }: { icon: LucideIcon; title: string; children?: string }) {
  return (
    <View style={styles.notice} accessibilityLiveRegion="polite">
      <View style={styles.tile}>
        <Icon icon={icon} size="tile" />
      </View>
      <Text
        variant="code"
        accessibilityRole="header"
        maxFontSizeMultiplier={HEADING_MAX_FONT_SCALE}
        style={styles.centred}
      >
        {title}
      </Text>
      {children ? (
        <Text color="textMuted" style={styles.centred}>
          {children}
        </Text>
      ) : null}
    </View>
  );
}

function Square({
  icon,
  label,
  selected,
  onPress,
  testID,
}: {
  icon: LucideIcon;
  label: string;
  /** For the torch: on or off. */
  selected?: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      style={[styles.square, selected === undefined ? null : styles.torch]}
      testID={testID}
    >
      <Icon icon={icon} />
    </Pressable>
  );
}

const pad = (gutter: number) => ({ paddingHorizontal: gutter });

/** The frame on the boards. */
const FRAME = 280;
const CORNER = 56;
const EDGE = 4;
const SQUARE = tapTarget.staff;

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.mapTile },
  shade: { backgroundColor: colors.scrim },
  grow: { flexGrow: 1 },
  top: {
    minHeight: SQUARE,
    paddingHorizontal: space[2],
    flexDirection: 'row',
    alignItems: 'center',
  },
  square: {
    width: SQUARE,
    height: SQUARE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
  },
  torch: { backgroundColor: colors.bg },
  count: { flex: 1, minWidth: 0 },
  centred: { textAlign: 'center' },
  across: { flexDirection: 'row' },
  side: { flex: 1 },
  good: { borderWidth: 6, borderColor: colors.text, borderRadius: 28 },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: colors.text },
  waiting: { borderColor: colors.line },
  topLeft: {
    left: 0,
    top: 0,
    borderLeftWidth: EDGE,
    borderTopWidth: EDGE,
    borderTopLeftRadius: radii.card,
  },
  topRight: {
    right: 0,
    top: 0,
    borderRightWidth: EDGE,
    borderTopWidth: EDGE,
    borderTopRightRadius: radii.card,
  },
  bottomLeft: {
    left: 0,
    bottom: 0,
    borderLeftWidth: EDGE,
    borderBottomWidth: EDGE,
    borderBottomLeftRadius: radii.card,
  },
  bottomRight: {
    right: 0,
    bottom: 0,
    borderRightWidth: EDGE,
    borderBottomWidth: EDGE,
    borderBottomRightRadius: radii.card,
  },
  under: { flexGrow: 1, paddingTop: space[4], paddingHorizontal: CARD_EDGE },
  // In the middle of what is left under the frame; the card right above the buttons.
  words: { flexGrow: 1, justifyContent: 'center', gap: space[2] },
  card: { marginTop: 'auto' },
  ways: {
    paddingTop: space[2],
    paddingLeft: space[1],
    paddingRight: CARD_EDGE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
  },
  byHand: { flexShrink: 1, minHeight: SQUARE },
  noCamera: { flexGrow: 1, justifyContent: 'center', gap: space[5], paddingVertical: space[4] },
  notice: { alignItems: 'center', gap: space[5] },
  tile: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.button,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.bg,
  },
  message: { flexGrow: 1, justifyContent: 'center', paddingVertical: space[4] },
  foot: { paddingTop: space[3] },
});
