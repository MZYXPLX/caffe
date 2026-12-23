// The Hangouts tab (21.1, and 21.2 while there is none): the ones you are in, then the open ones, the
// soonest first, with chips that narrow them. Only the area shows here, never the place.
import { Bell, MessagesSquare, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Hangout, HangoutsTab, Loaded } from '../../data';
import { daysBetween } from '../../lib/dates';
import { dayOfHangout } from '../../lib/hangouts';
import { colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { SectionTitle } from '../communities/parts';
import { ErrorLine } from '../ErrorLine';
import { BlockTop } from '../map/BlockTop';
import { HangoutsOutline, OpenHangoutsOutline } from '../outlines/hangouts';
import { ScreenScroll } from '../ScreenScroll';
import { NoticeBox, ReadFailed, SavedLine } from '../states';
import { Body, Button, EmptyState, FilterChip, Heading, Icon, PressableScale, Text } from '../ui';
import { WalletTicket } from '../WalletTicket';
import { HangoutRow } from './parts';

export const CHIPS = ['Today', 'This week', 'Women only'] as const;
type Narrow = (typeof CHIPS)[number];
/** The word fits beside two icons at 360 wide. The headline under it says it at full size. */
const BAR_TITLE_MAX = 1.35;

const fits = (h: Hangout, narrow: readonly Narrow[], now: Date) => {
  const days = daysBetween(now, dayOfHangout(h.day));
  return narrow.every((one) =>
    one === 'Today' ? days === 0 : one === 'This week' ? days < 7 : h.womenOnly,
  );
};

export function HangoutsTabView({
  loaded,
  now,
  busy = false,
  error = null,
  onHangout,
  onStart,
  onNotifications,
  onSignIn,
}: {
  loaded: Loaded<HangoutsTab | null>;
  now: Date;
  /** Start was tapped and is being looked at. */
  busy?: boolean;
  error?: string | null;
  onHangout: (id: string) => void;
  onStart: () => void;
  onNotifications: () => void;
  /** Nobody is signed in: the way to sign in. */
  onSignIn?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = { paddingHorizontal: screenGutter(width) };
  const [narrow, setNarrow] = useState<Narrow[]>([]);
  const tab = loaded.status === 'ready' ? loaded.data : null;
  // A copy does not say how the person stands with the team.
  const access = loaded.status === 'ready' && !loaded.updating ? tab?.access : undefined;
  const old = loaded.status === 'ready' && loaded.asOf !== undefined;
  const yours = tab?.yours ?? [];
  const all = tab?.open ?? [];
  const chips = CHIPS.filter((one) => one !== 'Women only' || all.some((h) => h.womenOnly));
  const open = all.filter((h) =>
    fits(
      h,
      narrow.filter((one) => chips.includes(one)),
      now,
    ),
  );
  const nothing = tab !== null && yours.length === 0 && all.length === 0;

  const start = (
    <View style={styles.start}>
      <Button label="Start a hangout" disabled={busy} onPress={onStart} testID="hangouts-start" />
      {error ? <ErrorLine text={error} testID="hangouts-error" /> : null}
    </View>
  );

  return (
    <ScreenScroll
      testID="hangouts"
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space[2] }]}
    >
      <BlockTop />
      <View style={[styles.topBar, gutter]}>
        <Icon icon={MessagesSquare} />
        <Text
          variant="topBar"
          weight="semibold"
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

      <View style={[styles.body, gutter]}>
        <View style={styles.intro}>
          <Heading>Hangouts</Heading>
          <Body small color="textMuted">
            A few people, a place and a time
          </Body>
        </View>
        <SavedLine loaded={loaded} what="hangouts" />
        {loaded.status === 'error' ? <ReadFailed /> : null}
        {loaded.status === 'loading' ? <HangoutsOutline /> : null}

        {loaded.status === 'ready' && !tab && onSignIn ? (
          <View style={styles.note} testID="hangouts-sign-in">
            <Body>Sign in to see who is meeting, or to start a hangout yourself.</Body>
            <Button label="Sign in" onPress={onSignIn} testID="hangouts-sign-in-button" />
          </View>
        ) : null}

        {access === 'verify' ? (
          <NoticeBox
            icon={ShieldCheck}
            strong="Checked people only."
            text="Our team checks everyone once, before a first hangout. Until then you see the day and the area."
            testID="hangouts-verify"
          />
        ) : null}
        {access === 'suspended' ? (
          <NoticeBox
            icon={ShieldCheck}
            strong="You cannot join hangouts now."
            text="The Commotion team has stopped your hangouts, photos and messages."
            testID="hangouts-suspended"
          />
        ) : null}

        {nothing && access !== 'suspended' ? (
          <>
            <EmptyState
              icon={MessagesSquare}
              title="No hangouts yet"
              body="Ask a few people to meet, for a coffee or a walk. You say yes to each person before they see where it is."
              testID="hangouts-none"
            />
            {start}
          </>
        ) : null}

        {tab && yours.length > 0 ? (
          <View>
            <SectionTitle>Yours</SectionTitle>
            <View style={styles.list} testID="hangouts-yours">
              {yours.map((h, i) => (
                <HangoutRow
                  key={h.id}
                  hangout={h}
                  now={now}
                  yours
                  old={old}
                  divider={i > 0}
                  onPress={() => onHangout(h.id)}
                />
              ))}
            </View>
          </View>
        ) : null}
        {tab && !nothing && access !== 'suspended' ? start : null}
      </View>

      {loaded.status === 'loading' ? <OpenHangoutsOutline /> : null}
      {tab && !nothing && access !== 'suspended' ? (
        <View style={styles.open}>
          <View style={gutter}>
            <SectionTitle>Open hangouts</SectionTitle>
          </View>
          {all.length > 0 ? (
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
                  selected={narrow.includes(label)}
                  onPress={() =>
                    setNarrow((on) =>
                      on.includes(label) ? on.filter((one) => one !== label) : [...on, label],
                    )
                  }
                  testID={`chip-${label}`}
                />
              ))}
            </ScrollView>
          ) : null}
          <View style={gutter}>
            {open.length > 0 ? (
              <View style={styles.list} testID="hangouts-open">
                {open.map((h, i) => (
                  <HangoutRow
                    key={h.id}
                    hangout={h}
                    now={now}
                    old={old}
                    divider={i > 0}
                    onPress={() => onHangout(h.id)}
                  />
                ))}
              </View>
            ) : (
              <Body color="textMuted" testID="hangouts-no-open">
                {all.length > 0
                  ? 'No open hangout like that. Switch a filter off to see the others.'
                  : 'Nobody else has a hangout open now.'}
              </Body>
            )}
          </View>
        </View>
      ) : null}
    </ScreenScroll>
  );
}

export const styles = StyleSheet.create({
  content: { paddingBottom: space[8] },
  topBar: {
    minHeight: tapTarget.regular,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  flex: { flex: 1 },
  icons: { marginRight: -space[3], flexDirection: 'row' },
  icon: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { marginTop: space[4], gap: space[5] },
  intro: { gap: space[1] },
  note: {
    gap: space[4],
    padding: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  list: { paddingHorizontal: space[4], borderRadius: radii.card, backgroundColor: colors.surface },
  start: { gap: space[2] },
  open: { marginTop: space[6] },
  chips: { gap: space[2], paddingBottom: space[4] },
});
