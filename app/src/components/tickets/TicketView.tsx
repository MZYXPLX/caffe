// Your ticket (11.1, 11.9, 11.10): the code the host scans at the door, in a white bubble that points at the
// café on its street, how long it is new for, and whose ticket it is. White, never pink: pink is the punch
// card's. Without internet it is the last code, with "Saved" in place of the time. With large text the code
// comes first and everything else goes under it: the code is never made smaller for words.
import { WifiOff, X } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { PixelRatio, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { FriendTag, Ticket } from '../../data';
import { useBrightScreen } from '../../lib/brightness';
import { easing, timeTo } from '../../lib/motion';
import { colors, screenGutter, space, tapTarget } from '../../theme';
import { ChangingCode } from '../checkIn/PassCode';
import { PassStreet } from '../checkIn/PassView';
import { PersonCircle } from '../friends/parts';
import { ScreenScroll } from '../ScreenScroll';
import { CommunityMark, formatSeconds, Icon, PressableScale, Text } from '../ui';
import { useLargeText } from '../ui/textScale';
import {
  isLowTicket,
  ticketFrame as frame,
  ticketGround,
  ticketStreet,
  ticketTitle,
  ticketWidth,
} from './frame';
import { spokenTime, ticketWhen } from './words';

export type ReadyTicket = Extract<Ticket, { state: 'ready' }>;

/** The page around the code: also its outline's, so that nothing moves when the code comes. */
export function TicketPage({
  mark,
  behind,
  onClose,
  children,
  testID,
}: {
  /** The community's mark, at the top. */
  mark: ReactNode;
  /** What stands behind everything. */
  behind?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  testID: string;
}) {
  const insets = useSafeAreaInsets();
  const low = isLowTicket(useWindowDimensions().height);
  return (
    <View testID={testID} style={styles.screen}>
      <ScreenScroll
        bounces={false}
        contentContainerStyle={[
          styles.page,
          { paddingTop: insets.top, paddingBottom: insets.bottom + (low ? space[2] : space[4]) },
        ]}
      >
        {behind}
        <View style={styles.top}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Close the ticket"
            onPress={onClose}
            style={styles.close}
            testID="ticket-close"
          >
            <Icon icon={X} />
          </PressableScale>
          {mark}
        </View>
        {children}
      </ScreenScroll>
    </View>
  );
}

export function TicketView({
  ticket,
  secondsLeft,
  saved = false,
  face,
  now,
  onClose,
}: {
  ticket: ReadyTicket;
  /** Until the next code. Null while it is not known: the phone was away. */
  secondsLeft: number | null;
  /** It is the last one this phone got, and there is no way to get the next. */
  saved?: boolean;
  /** The person's own round. */
  face: Pick<FriendTag, 'initials' | 'photo'>;
  now: Date;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const large = useLargeText();
  const gutter = screenGutter(width);
  const size = ticketWidth(width, gutter);
  const street = ticketStreet(height, large);
  const low = isLowTicket(height);
  /** Where the café stands: right under the bubble, wherever the words above put that, and its room. */
  const [ground, setGround] = useState<{ top: number; room: number } | null>(null);
  // Brighter while the code shows, so that the host's camera reads it; back as it closes.
  useBrightScreen(true);
  const { event, name, code, freshFor } = ticket;
  const pad = { paddingHorizontal: gutter };
  const what = (
    <View style={[styles.what, low ? styles.whatLow : null, pad]} testID="ticket-what">
      <Text variant={ticketTitle(height, large)} accessibilityRole="header" style={styles.centred}>
        {event.title}
      </Text>
      <Text tabular style={styles.centred}>
        {ticketWhen(event, now)}
      </Text>
    </View>
  );
  return (
    <TicketPage
      testID="ticket"
      onClose={onClose}
      mark={<CommunityMark id={event.community.id} name={event.community.name} size="list" />}
      behind={
        ground === null ? null : (
          <PassStreet
            // The name and what to do go first: on a low phone the café stands there only with room for it.
            cafe={ground.room < Math.floor(frame.street * street) ? null : event.cafe}
            pink={false}
            top={ground.top}
            width={width}
            size={street}
          />
        )
      }
    >
      {large ? null : what}
      {saved ? (
        <SavedCode width={size - 2 * frame.timerInset} low={low} />
      ) : (
        <TicketTimer
          left={secondsLeft ?? 0}
          period={freshFor}
          width={size - 2 * frame.timerInset}
          low={low}
        />
      )}
      <TicketCode code={code} size={size} low={low} />
      <View
        style={[styles.street, { minHeight: ticketGround(height, large) }]}
        onLayout={({ nativeEvent: { layout } }) =>
          setGround({ top: layout.y, room: layout.height })
        }
        pointerEvents="none"
        testID="ticket-ground"
      />
      {large ? what : null}
      <View style={[styles.whose, large ? styles.whoseLarge : null, pad]} testID="ticket-whose">
        <View style={styles.person}>
          <PersonCircle person={face} size={frame.face} />
          <View style={styles.name}>
            <Text variant="code">{name}</Text>
            {large ? null : <Text>{SHOW}</Text>}
          </View>
        </View>
        {large ? <Text style={styles.centred}>{SHOW}</Text> : null}
      </View>
    </TicketPage>
  );
}
const SHOW = 'Show this to the host.';

/** The code in its white bubble. A new one fades in over the one before it, which still works meanwhile. */
function TicketCode({ code, size, low }: { code: string; size: number; low: boolean }) {
  const [shown, setShown] = useState({ turn: 0, now: code, before: code });
  if (shown.now !== code) setShown({ turn: shown.turn + 1, now: code, before: shown.now });
  return (
    <View
      style={[styles.bubble, low ? styles.closer : null, { width: size, height: size }]}
      testID="ticket-bubble"
    >
      <View style={styles.point} />
      <ChangingCode
        codeFor={(turn) => (turn === shown.turn ? shown.now : shown.before)}
        window={shown.turn}
        // The code itself, and the 16 of white that QrCode draws around it.
        size={frame.code + 2 * space[4]}
        name="ticket"
        label="Your ticket code"
      />
    </View>
  );
}

/** "New code in 1:42" over a white bar that runs down. It is information, so it also runs with less motion. */
export function TicketTimer({
  left,
  period,
  width,
  low = false,
}: {
  left: number;
  period: number;
  width: number;
  low?: boolean;
}) {
  const at = period > 0 ? Math.min(1, Math.max(0, left / period)) : 0;
  const next = period > 0 ? Math.max(0, (left - 1) / period) : 0;
  const progress = useSharedValue(at);
  // From second to second, so that it is never apart from the number beside it.
  useEffect(() => {
    progress.set(at);
    progress.set(timeTo(next, 1000, easing.linear));
  }, [at, next, progress]);
  const pixel = PixelRatio.get();
  const moved = useDerivedValue(() => Math.round((progress.value - 1) * width * pixel) / pixel);
  const look = useAnimatedStyle(() => ({ transform: [{ translateX: moved.value }] }));
  return (
    <View
      style={[styles.timer, low ? styles.closer : null, { width }]}
      accessible
      accessibilityRole="timer"
      accessibilityLabel={`New code in ${spokenTime(left)}`}
      testID="ticket-timer"
    >
      <View style={styles.timerRow}>
        <Text variant="small" color="textMuted">
          New code in
        </Text>
        <Text variant="small" weight="semibold" tabular>
          {formatSeconds(left)}
        </Text>
      </View>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, look]} testID="ticket-timer-fill" />
      </View>
    </View>
  );
}

/** In place of the time: the host cannot be sure to read this one, and has another way. */
function SavedCode({ width, low }: { width: number; low: boolean }) {
  return (
    <View
      style={[styles.saved, low ? styles.closer : null, { width }]}
      accessible
      accessibilityLiveRegion="polite"
      testID="ticket-saved"
    >
      <View style={styles.savedRow}>
        <Icon icon={WifiOff} size="detail" />
        <Text variant="small" weight="semibold">
          Saved
        </Text>
      </View>
      <Text variant="small" color="textMuted">
        No connection. The host can mark you by hand.
      </Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  page: {
    flexGrow: 1,
    alignItems: 'center',
    overflow: 'hidden',
  },
  top: {
    alignSelf: 'stretch',
    minHeight: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  close: {
    position: 'absolute',
    left: space[2],
    top: 0,
    zIndex: 1,
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  what: {
    marginTop: 6,
    alignSelf: 'stretch',
    gap: space[1],
  },
  whatLow: {
    marginTop: 0,
    gap: 2,
  },
  closer: {
    marginTop: space[2],
  },
  centred: {
    textAlign: 'center',
  },
  // The outline's lines, and the outline itself.
  middle: {
    alignSelf: 'center',
  },
  outline: {
    flexGrow: 1,
    alignSelf: 'stretch',
  },
  outlined: {
    alignItems: 'center',
  },
  timer: {
    marginTop: space[4],
    gap: 6,
  },
  timerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: space[2],
  },
  track: {
    height: frame.timerBar,
    borderRadius: frame.timerBar / 2,
    backgroundColor: colors.line,
    overflow: 'hidden',
  },
  fill: {
    width: '100%',
    height: '100%',
    borderRadius: frame.timerBar / 2,
    backgroundColor: colors.text,
  },
  saved: {
    marginTop: space[3],
    alignItems: 'center',
  },
  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  bubble: {
    marginTop: space[3],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: frame.radius,
    backgroundColor: colors.qrLight,
  },
  point: {
    position: 'absolute',
    bottom: -frame.pointOut,
    left: '50%',
    marginLeft: -frame.point / 2,
    width: frame.point,
    height: frame.point,
    borderBottomRightRadius: 6,
    backgroundColor: colors.qrLight,
    transform: [{ rotate: '45deg' }],
  },
  street: {
    alignSelf: 'stretch',
    flexGrow: 1,
  },
  whose: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: space[2],
  },
  whoseLarge: {
    marginTop: space[3],
  },
  person: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
  },
  name: {
    flexShrink: 1,
    gap: 2,
  },
});
