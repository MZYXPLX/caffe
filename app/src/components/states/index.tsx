// The states every screen shares (page 18): the line over what was saved (18.4), nothing saved to
// show (18.6) and a read that failed (18.9). What shows while something loads is each screen's own
// outline: components/outlines (18.7, 18.8).
import { useRouter, type Href } from 'expo-router';
import { CircleAlert, TriangleAlert, WifiOff, type LucideIcon } from 'lucide-react-native';
import { useContext, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dataNow, readAgain, type Loaded } from '../../data';
import { useAuthIfAny } from '../../lib/auth';
import { useNoInternet, useOnline } from '../../lib/connection';
import { clock, dayMonth, daysBetween } from '../../lib/dates';
import { OnScreen, type ScreenFocus } from '../../lib/onScreen';
import { loadFailed } from '../../lib/outlineVoice';
import { AND_REWARDS } from '../../lib/xpWords';
import { borderWidth, colors, radii, screenGutter, space } from '../../theme';
import { Body, Button, Heading, Icon, Text } from '../ui';

/** The barista's code with no café in particular: it is the same at every one. */
export const MY_CODE = '/check-in?own=1';

/** "5:14 pm", or "22 Dec, 5:14 pm" from another day. */
export function asOfText(at: number, now: Date): string {
  const when = new Date(at);
  return daysBetween(when, now) === 0 ? clock(when) : `${dayMonth(when)}, ${clock(when)}`;
}

/** A grey box with an icon and a line, said out loud when it comes. */
export function NoticeBox({
  icon,
  strong,
  text,
  testID,
}: {
  icon: LucideIcon;
  strong: string;
  text: string;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${strong} ${text}`}
      style={styles.line}
    >
      <Icon icon={icon} size="inline" />
      <Text variant="small" style={styles.flex}>
        <Text variant="small" weight="semibold">
          {strong}
        </Text>
        {` ${text}`}
      </Text>
    </View>
  );
}

/**
 * Over what is on screen while it may be old (18.4): no internet, or the server did not answer.
 * Nothing while it is current.
 */
export function SavedLine({ loaded, what }: { loaded: Loaded<unknown>; what: string }) {
  const screen = useContext(OnScreen);
  useEffect(() => screen?.drawsLine(), [screen]);
  return loaded.status === 'ready' && loaded.asOf !== undefined ? (
    <OldLine asOf={loaded.asOf} what={what} />
  ) : null;
}

function OldLine({ asOf, what }: { asOf: number; what: string }) {
  const offline = useNoInternet();
  return (
    <NoticeBox
      testID="saved-line"
      icon={offline ? WifiOff : CircleAlert}
      strong={offline ? 'No internet.' : 'Could not update.'}
      text={`Showing ${what} as of ${asOfText(asOf, dataNow())}.`}
    />
  );
}

/** The same under a screen that has no place of its own for it. */
function SavedBar({ asOf }: { asOf: number }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return (
    <View
      style={[
        styles.bar,
        { paddingHorizontal: screenGutter(width), paddingBottom: insets.bottom + space[2] },
      ]}
    >
      <OldLine asOf={asOf} what="this page" />
    </View>
  );
}

type Navigation = {
  isFocused(): boolean;
  addListener(type: 'focus', call: () => void): () => void;
};

/**
 * How long a page that has been left takes no taps: longer than any page needs to come in over it.
 * After that a tap counts again, so a page can never stay blocked.
 */
export const LEFT_MS = 2000;

/**
 * Around every screen of a navigator: whether it shows, and the line when what it shows is old. A
 * page that is no longer in front takes no taps, so the second tap of a quick two does nothing while
 * the page the first one opened is still coming in (lib/openOnce has the other half).
 */
export function TrackScreen({
  navigation,
  children,
}: {
  navigation?: unknown;
  children: ReactNode;
}) {
  const latest = useRef(navigation as Navigation | undefined);
  useEffect(() => {
    latest.current = navigation as Navigation | undefined;
  });
  const [old, setOld] = useState<readonly number[]>([]);
  const [lines, setLines] = useState(0);
  // One object for the screen's life: a new one would make every read on it start over.
  const [screen] = useState<ScreenFocus>(() => ({
    isFocused: () => latest.current?.isFocused() ?? true,
    onFocus: (call) => latest.current?.addListener('focus', call) ?? (() => {}),
    markOld(at) {
      setOld((now) => [...now, at]);
      return () =>
        setOld((now) => {
          const i = now.indexOf(at);
          return i < 0 ? now : now.filter((_, n) => n !== i);
        });
    },
    drawsLine() {
      setLines((n) => n + 1);
      return () => setLines((n) => n - 1);
    },
  }));
  const leftAt = useRef<number | null>(null);
  const comesTooLate = () => {
    if (screen.isFocused()) {
      leftAt.current = null;
      return false;
    }
    leftAt.current ??= Date.now();
    return Date.now() - leftAt.current < LEFT_MS;
  };
  return (
    <OnScreen.Provider value={screen}>
      <View style={styles.flex} onStartShouldSetResponderCapture={comesTooLate}>
        {children}
        {old.length && !lines ? <SavedBar asOf={Math.min(...old)} /> : null}
      </View>
    </OnScreen.Provider>
  );
}

/** The `screenLayout` of a navigator inside a tab. */
export const trackScreen = ({
  navigation,
  children,
}: {
  navigation?: unknown;
  children: ReactElement;
}) => <TrackScreen navigation={navigation}>{children}</TrackScreen>;

/** The way to the code from any screen: it needs no internet (18.5). */
export function MyCodeButton({ primary = false }: { primary?: boolean }) {
  const router = useRouter();
  return (
    <Button
      testID="my-code"
      variant={primary ? undefined : 'secondary'}
      label="Show my card"
      // Cast: typed routes are generated by the dev server and are absent in CI.
      onPress={() => router.push(MY_CODE as Href)}
    />
  );
}

/**
 * A screen with nothing to show: 18.6 without internet, 18.9 when the server is the problem. It
 * tries again by itself when the internet is back (useData).
 */
export function ReadFailed({
  needs = 'This page needs',
  note,
  onRetry = readAgain,
  code = true,
  plain = false,
  children,
}: {
  /** "The map needs": what cannot show without internet. */
  needs?: string;
  /** One more line, for a screen that must say it: "Nothing was deleted." */
  note?: string;
  onRetry?: () => void;
  /** Offers their card's code to someone signed in. */
  code?: boolean;
  /** Always needs the internet, and shows Try again alone (7.30). */
  plain?: boolean;
  children?: ReactNode;
}) {
  const offline = useNoInternet();
  useEffect(loadFailed, []);
  const signedOut = useAuthIfAny()?.status === 'signedOut';
  const offersCode = code && !signedOut;
  const body = offline
    ? `${needs} the internet${plain ? '' : ' the first time'}.${offersCode ? ' Your card works without it.' : ''}`
    : `The problem is on our side. Your punches${AND_REWARDS} are safe.`;
  return (
    <View
      testID={offline ? 'offline-full' : 'load-error'}
      style={[styles.failed, plain ? styles.plain : null]}
    >
      <View style={styles.words} accessibilityLiveRegion="polite">
        <View style={styles.tile}>
          <Icon icon={offline ? WifiOff : TriangleAlert} size="tile" />
        </View>
        <Heading level="cafeName" style={styles.centred}>
          {offline ? 'You are offline' : 'This did not load'}
        </Heading>
        <Body color="textMuted" style={styles.centred}>
          {note ? `${body} ${note}` : body}
        </Body>
      </View>
      <View style={styles.actions}>
        <Button
          testID="try-again"
          label="Try again"
          variant={plain ? 'secondary' : 'primary'}
          size={plain ? 'compact' : 'regular'}
          onPress={onRetry}
        />
        {offersCode && !plain ? <MyCodeButton /> : null}
        {children}
      </View>
    </View>
  );
}

/** One part of a screen failed: only that part says so (18.9, odd cases). */
export function PartFailed({ onRetry = readAgain }: { onRetry?: () => void }) {
  const offline = useNoInternet();
  useEffect(loadFailed, []);
  return (
    <View testID="part-failed" style={styles.part}>
      <Text color="textMuted" accessibilityRole="alert">
        {offline ? 'Did not load. No internet.' : 'Did not load.'}
      </Text>
      <Button variant="secondary" size="compact" label="Try again" onPress={onRetry} />
    </View>
  );
}

/** Whether the screen must work alone now, for what a screen adds then. */
export const useOffline = (): boolean => !useOnline();

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { paddingTop: space[2], backgroundColor: colors.bg },
  line: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
    paddingVertical: space[3],
    paddingHorizontal: 14,
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  // The words in the middle of what is left, the buttons at the foot, where every other one is.
  failed: {
    flexGrow: 1,
    gap: space[8],
    paddingVertical: space[6],
  },
  words: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: space[3] },
  plain: { paddingBottom: 0 },
  tile: {
    width: 72,
    height: 72,
    marginBottom: space[2],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.card,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  centred: { textAlign: 'center' },
  actions: { gap: 10 },
  part: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
  },
});
