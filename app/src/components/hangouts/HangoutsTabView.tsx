// The Hangouts tab (docs/LAUNCH-FLOWS.md, flows 12 and 13; boards 21.1, 21.2, 21.21, 21.22, 21.40, 21.41): what
// is on now with your own first, then yours, then the ones to join. The chips narrow all of it, and a heading
// with nothing under it never shows.
import { Bell, MessagesSquare, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Hangout, HangoutsTab, Loaded } from '../../data';
import { daysBetween } from '../../lib/dates';
import { dayOfHangout } from '../../lib/hangouts';
import { borderWidth, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { HangoutChipsOutline, HangoutsOutline, PlanOutline } from '../outlines/hangouts';
import { ScreenScroll } from '../ScreenScroll';
import { NoticeBox, ReadFailed, SavedLine } from '../states';
import { Body, Button, FilterChip, Heading, Icon, PressableScale, Text } from '../ui';
import { WalletTicket } from '../WalletTicket';
import { HangoutRow } from './HangoutRow';
import { HangoutsEmpty } from './HangoutsEmpty';
import { VERIFY_ONCE } from './parts';

export const CHIPS = ['Today', 'This week', 'Women only'] as const;
type Narrow = (typeof CHIPS)[number];
/** The bar's title grows to 150% and no more, so the ticket and the bell keep their room (21.22). */
const BAR_TITLE_MAX = 1.5;

const NOTHING_READ: Loaded<null> = { status: 'loading' };

const fits = (h: Hangout, narrow: readonly Narrow[], now: Date) => {
  // One that is on now is today's, also when it began before midnight.
  const days = h.now ? 0 : daysBetween(now, dayOfHangout(h.day));
  return narrow.every((one) =>
    one === 'Today' ? days === 0 : one === 'This week' ? days < 7 : h.womenOnly,
  );
};

export type HangoutsTabProps = {
  loaded: Loaded<HangoutsTab | null>;
  now: Date;
  /** A verified woman, who alone has the chip for women only. */
  women?: boolean;
  /** Not verified, and the team is looking at the video. */
  checking?: boolean;
  /** Plan was tapped and is being looked at. */
  busy?: boolean;
  error?: string | null;
  onHangout: (hangout: Hangout) => void;
  onPlan: () => void;
  onVerify: () => void;
  onNotifications: () => void;
  /** Nobody is signed in: the way to sign in. */
  onSignIn?: () => void;
};

export function HangoutsTabView({
  loaded,
  now,
  women = false,
  checking = false,
  busy = false,
  error = null,
  onHangout,
  onPlan,
  onVerify,
  onNotifications,
  onSignIn,
}: HangoutsTabProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = { paddingHorizontal: screenGutter(width) };
  const [narrow, setNarrow] = useState<Narrow[]>([]);
  const tab = loaded.status === 'ready' ? loaded.data : null;
  const updating = loaded.status === 'ready' && loaded.updating === true;
  const old = loaded.status === 'ready' && loaded.asOf !== undefined;
  const none = tab !== null && [tab.onNow, tab.yours, tab.open].every((list) => list.length === 0);
  // A copy with nothing in it does not say that there is nothing: what is on now is never in one.
  const loading = loaded.status === 'loading' || (updating && none);
  const failed = loaded.status === 'error' || (old && none);
  // A copy does not say how the person stands with the team either.
  const access = updating ? undefined : tab?.access;
  const mayPlan = tab !== null && !loading && access !== 'suspended';

  const chips = CHIPS.filter((one) => one !== 'Women only' || women);
  const on = narrow.filter((one) => chips.includes(one));
  const groups = tab
    ? [
        { title: 'On now', testID: 'hangouts-now', list: tab.onNow },
        { title: 'Yours', testID: 'hangouts-yours', list: tab.yours },
        { title: 'Open to join', testID: 'hangouts-open', list: tab.open },
      ]
        .map((group) => ({ ...group, list: group.list.filter((h) => fits(h, on, now)) }))
        .filter(({ list }) => list.length > 0)
    : [];

  const head = (
    <>
      <View style={[styles.topBar, gutter]}>
        <Icon icon={MessagesSquare} />
        <Text
          variant="topBar"
          weight="regular"
          accessibilityRole="header"
          style={styles.flex}
          maxFontSizeMultiplier={BAR_TITLE_MAX}
        >
          Hangouts
        </Text>
        <View style={styles.icons}>
          <WalletTicket />
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            onPress={onNotifications}
            style={styles.icon}
          >
            <Icon icon={Bell} />
          </PressableScale>
        </View>
      </View>
      <Text variant="small" color="textMuted" style={gutter}>
        Lahore · small plans, open to join
      </Text>
    </>
  );
  const plan = (
    <>
      {error ? <ErrorLine text={error} testID="hangouts-error" /> : null}
      <Button label="Plan a hangout" disabled={busy} onPress={onPlan} testID="hangouts-start" />
    </>
  );

  if (none && mayPlan && !failed) return <HangoutsEmpty head={head} foot={plan} />;

  return (
    <View style={styles.screen}>
      <ScreenScroll
        testID="hangouts"
        contentContainerStyle={[styles.content, { paddingTop: insets.top }]}
      >
        {head}
        {loading ? <HangoutChipsOutline /> : null}
        {tab && !none ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.chips, gutter]}
            accessibilityLabel="Which hangouts"
          >
            {chips.map((label) => (
              <FilterChip
                key={label}
                label={label}
                selected={on.includes(label)}
                onPress={() =>
                  setNarrow((was) =>
                    was.includes(label) ? was.filter((one) => one !== label) : [...was, label],
                  )
                }
                testID={`chip-${label}`}
              />
            ))}
          </ScrollView>
        ) : null}

        <View style={[styles.body, gutter, failed ? styles.fills : null]}>
          {/* Nothing of an empty copy shows, so no line says how old it is, here or under the screen. */}
          <SavedLine loaded={failed ? NOTHING_READ : loaded} what="hangouts" />
          {failed ? <ReadFailed needs={old ? 'Hangouts need' : undefined} plain={old} /> : null}
          {loading ? <HangoutsOutline /> : null}

          {loaded.status === 'ready' && !tab && onSignIn ? (
            <View style={styles.note} testID="hangouts-sign-in">
              <Body>Sign in to see who is meeting, or to plan a hangout yourself.</Body>
              <Button label="Sign in" onPress={onSignIn} testID="hangouts-sign-in-button" />
            </View>
          ) : null}

          {access === 'verify' && !failed ? (
            <View style={styles.verify} testID="hangouts-verify">
              <Text variant="small">
                {checking
                  ? 'Our team is checking your video. You can ask to join once you are verified.'
                  : VERIFY_ONCE}
              </Text>
              {checking ? null : (
                <Button
                  variant="secondary"
                  size="compact"
                  label="Verify to join"
                  onPress={onVerify}
                  testID="hangouts-verify-button"
                />
              )}
            </View>
          ) : null}
          {access === 'suspended' ? (
            <NoticeBox
              icon={ShieldCheck}
              strong="You cannot join hangouts now."
              text="The Commotion team has stopped your hangouts, photos and messages."
              testID="hangouts-suspended"
            />
          ) : null}

          {groups.map(({ title, testID, list }) => (
            <View key={title} style={styles.group} testID={testID}>
              <Heading level="section" accessibilityRole="header">
                {title}
              </Heading>
              <View>
                {list.map((h, i) => (
                  <HangoutRow
                    key={h.id}
                    hangout={h}
                    now={now}
                    old={old}
                    first={i === 0}
                    onPress={() => onHangout(h)}
                  />
                ))}
              </View>
            </View>
          ))}
          {tab && !none && groups.length === 0 ? (
            <Body color="textMuted" accessibilityLiveRegion="polite" testID="hangouts-no-fit">
              No hangout like that. Switch a filter off to see the others.
            </Body>
          ) : null}
        </View>
      </ScreenScroll>
      {/* Under the list, so that it is there however far the page is scrolled. */}
      {mayPlan && !failed ? <View style={[styles.plan, gutter]}>{plan}</View> : null}
      {loading ? (
        <View style={[styles.plan, gutter]}>
          <PlanOutline />
        </View>
      ) : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { flexGrow: 1, paddingBottom: space[8] },
  topBar: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  flex: { flex: 1 },
  icons: { marginRight: -space[3], flexDirection: 'row' },
  icon: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: { gap: space[2], paddingTop: space[3] },
  body: { marginTop: 28, gap: 28 },
  // Nothing but the words that it did not load (18.6, 18.9).
  fills: { flexGrow: 1 },
  group: { gap: space[1] },
  note: {
    gap: 14,
    padding: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  verify: { gap: space[3] },
  plan: {
    paddingVertical: space[3],
    gap: space[2],
    backgroundColor: colors.bg,
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
});
