// The Hangouts tab (21.1, and 21.2 while there is none): the ones you are in, then the open ones, the
// soonest first, with chips that narrow them. Only the area shows here, never the place.
import { Bell, MessagesSquare, Plus, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Hangout, HangoutsTab, Loaded } from '../../data';
import { daysBetween } from '../../lib/dates';
import { dayOfHangout } from '../../lib/hangouts';
import { buttonHeight, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { BlockTop } from '../map/BlockTop';
import { HangoutChipsOutline, HangoutsOutline, StartOutline } from '../outlines/hangouts';
import { ScreenScroll } from '../ScreenScroll';
import { NoticeBox, ReadFailed, SavedLine } from '../states';
import { Body, Button, FilterChip, Heading, Icon, PressableScale, Text } from '../ui';
import { WalletTicket } from '../WalletTicket';
import { OpenCard, SectionHead, YoursRow } from './parts';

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
  const edge = screenGutter(width);
  const gutter = { paddingHorizontal: edge };
  const [narrow, setNarrow] = useState<Narrow[]>([]);
  const tab = loaded.status === 'ready' ? loaded.data : null;
  const loading = loaded.status === 'loading';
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
  const mayStart = tab !== null && access !== 'suspended';

  const start = (
    <>
      {error ? (
        <View style={styles.error}>
          <ErrorLine text={error} testID="hangouts-error" />
        </View>
      ) : null}
      <Button
        icon={Plus}
        label="Start a hangout"
        disabled={busy}
        onPress={onStart}
        testID="hangouts-start"
      />
    </>
  );

  return (
    <View style={styles.screen}>
      <ScreenScroll
        testID="hangouts"
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + space[2] },
          (mayStart && !nothing) || loading ? styles.aboveStart : null,
        ]}
      >
        <BlockTop />
        <View style={[styles.topBar, gutter]}>
          <Icon icon={MessagesSquare} />
          <Text
            variant="topBar"
            weight="regular"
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

        <View style={[styles.intro, gutter]}>
          <Heading>Hangouts</Heading>
          <Body small color="textMuted">
            Lahore · small plans, open to join
          </Body>
        </View>

        {loading ? <HangoutChipsOutline /> : null}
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

        <View style={[styles.body, gutter]}>
          <SavedLine loaded={loaded} what="hangouts" />
          {loaded.status === 'error' ? <ReadFailed /> : null}
          {loading ? <HangoutsOutline /> : null}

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

          {nothing && mayStart ? (
            <View style={styles.none}>
              <View style={styles.note} testID="hangouts-none">
                <Heading level="section">No hangouts are open right now</Heading>
                <Body>
                  A hangout is a small plan anyone can start, like coffee on Sunday. People ask to
                  join and you choose who comes.
                </Body>
                {start}
              </View>
              <Body small color="textMuted">
                Hangouts you start or join show here, at the top.
              </Body>
            </View>
          ) : null}

          {yours.length > 0 ? (
            <View>
              <SectionHead title="Yours" />
              <View style={styles.list} testID="hangouts-yours">
                {yours.map((h, i) => (
                  <YoursRow
                    key={h.id}
                    hangout={h}
                    now={now}
                    old={old}
                    divider={i > 0}
                    onPress={() => onHangout(h.id)}
                  />
                ))}
              </View>
            </View>
          ) : null}

          {mayStart && !nothing ? (
            <View>
              <SectionHead
                title="Open hangouts"
                right={open.length > 1 ? 'Soonest first' : undefined}
              />
              {open.length > 0 ? (
                <View style={styles.open} testID="hangouts-open">
                  {open.map((h) => (
                    <OpenCard
                      key={h.id}
                      hangout={h}
                      now={now}
                      old={old}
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
          ) : null}
        </View>
      </ScreenScroll>
      {/* Over the list, so that it is there however far the page is scrolled. */}
      {mayStart && !nothing ? (
        <View style={[styles.start, { left: edge, right: edge }]}>{start}</View>
      ) : null}
      {loading ? (
        <View style={[styles.start, { left: edge, right: edge }]}>
          <StartOutline />
        </View>
      ) : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingBottom: space[8] },
  aboveStart: { paddingBottom: buttonHeight.regular + space[3] + space[6] },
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
  intro: { marginTop: space[4], gap: 6 },
  chips: { gap: space[2], paddingTop: space[4] },
  body: { marginTop: space[6], gap: space[6] },
  none: { gap: space[5] },
  note: {
    gap: 14,
    padding: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  list: {
    paddingVertical: space[1],
    paddingHorizontal: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  open: { gap: space[3] },
  start: { position: 'absolute', bottom: space[3], gap: space[2] },
  error: {
    paddingVertical: space[2],
    paddingHorizontal: space[3],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
});
