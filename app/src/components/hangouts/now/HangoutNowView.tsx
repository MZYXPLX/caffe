// The person's own hangout while it is on, on one screen (docs/LAUNCH-FLOWS.md, flows 9 and 11): it has started
// (21.28), somebody asks to join (21.30), they are coming (21.31), or it is over. The café stays in its place;
// only who is there and the words change. The cross leads to the map.
import { ChevronRight, X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { HangoutPerson } from '../../../data';
import { untilText } from '../../../lib/beingHere';
import type { CafeTone } from '../../../lib/cafeIcon';
import { comingText, sinceText, waitingText } from '../../../lib/hangouts';
import { colors, radii, screenGutter, sheet, sheetShadow, space, tapTarget } from '../../../theme';
import type { HereProblem } from '../../checkIn/useBeingHere';
import { HereProblemLine } from '../../cafe/BeingHere';
import { ErrorLine } from '../../ErrorLine';
import type { SceneCafe } from '../../home/HomeScene';
import { ReadFailed } from '../../states';
import { PersonCircle } from '../../friends/parts';
import { Arrive, Button, Heading, Icon, PressableScale, Text, useLargeText } from '../../ui';
import { HANGOUT_SCENE, HangoutScene, sceneGround, type SceneBubble } from './HangoutScene';

/** From where the café stands to a card under it, at the least. */
const OVER_CARD = 110;
/** On the board the café stands this much higher while somebody asks. */
const ASK_HIGHER = 56;
/** Where there is little room, as with large text, the café stands this high and the words come closer to it. */
const HIGH = 150;
const CLOSE = 76;
/** However little room there is, the café is still a café. */
const LEAST = 124;
/** What the words and the buttons take at normal text, until they are measured. */
const USUAL = { words: 116, buttons: 144, card: 232 };
/** Between the words and the buttons, at the least. */
const APART = space[6];

/** `failed`: opened without internet, and this phone does not know of it. */
export type HangoutNowState = 'loading' | 'failed' | 'on' | 'over';

export type HangoutNowProps = {
  state: HangoutNowState;
  /** As the map draws it; null while that is not known. */
  cafe: SceneCafe | null;
  tone: CafeTone;
  closed: boolean;
  /** Where it is, for the words. */
  cafeName: string | null;
  title: string | null;
  until: string | null;
  womenOnly: boolean;
  /** They have friends, so somebody was told. */
  told: boolean;
  /** Who waits for an answer, the first who asked first. */
  waiting: readonly HangoutPerson[];
  /** Who is coming, in the order they were accepted. */
  guests: readonly HangoutPerson[];
  /** Every place is taken: Accept is grey. */
  full: boolean;
  busy: boolean;
  error: string | null;
  /** "I've left" did not get through, or their check-in could not be read. */
  problem: HereProblem | null;
  /** Their check-in is known: before that "I've left" is grey. */
  canLeave: boolean;
  /** What stands for the words while nothing is known. */
  outline: ReactNode;
  /** Preview only: the card put away. */
  putAway?: boolean;
  onBack: () => void;
  onPerson: (person: HangoutPerson) => void;
  onAnswer: (person: HangoutPerson, accept: boolean) => void;
  /** Null until somebody was accepted. */
  onChat: (() => void) | null;
  /** The chat can only be read now. */
  chatClosed?: boolean;
  onLeave: () => void;
};

export function HangoutNowView(props: HangoutNowProps) {
  const { state, cafe, tone, closed, waiting, guests, full, busy, error, putAway = false } = props;
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const large = useLargeText();
  const [height, setHeight] = useState(window.height);
  const [size, setSize] = useState(USUAL);
  const measure =
    (part: keyof typeof USUAL) => (event: { nativeEvent: { layout: { height: number } } }) => {
      const next = Math.round(event.nativeEvent.layout.height);
      setSize((was) => (was[part] === next ? was : { ...was, [part]: next }));
    };
  /** Whom they put off, with the card's handle: the words then say that somebody waits. */
  const [later, setLater] = useState<string | null>(putAway ? (waiting[0]?.id ?? null) : null);

  const [first] = waiting;
  // With every place taken there is nobody to let in: it waits until they ask for it.
  const [opened, setOpened] = useState(false);
  const asking = state === 'on' && first && first.id !== later && (!full || opened) ? first : null;

  const base = sceneGround(window.width);
  const scale = window.width / 390;
  const bottom = Math.max(insets.bottom + space[4], space[8]);
  const far = HANGOUT_SCENE.words * scale;
  /** For the café, and the way from it to the words. */
  const room = height - bottom - size.buttons - APART - size.words;
  const near = Math.min(far, Math.max(CLOSE * scale, room - HIGH));
  const ground = Math.max(
    LEAST,
    asking
      ? Math.min(base - ASK_HIGHER * scale, height - bottom - size.card - OVER_CARD)
      : Math.min(base, room - near),
  );

  const you: SceneBubble = { name: null, look: 'here' };
  const last = guests[guests.length - 1];
  const people: SceneBubble[] =
    state !== 'on'
      ? []
      : asking
        ? [you, { name: asking.name, photo: asking.photo, look: 'asking' }]
        : last
          ? [
              you,
              {
                name: last.name,
                photo: last.photo,
                look: 'coming',
                ...(guests.length > 1 ? { count: guests.length } : {}),
              },
            ]
          : [you];

  return (
    <View
      style={styles.screen}
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
      testID="hangout-now"
    >
      <ScrollView
        bounces={false}
        contentContainerStyle={{ minHeight: height, paddingBottom: bottom }}
        showsVerticalScrollIndicator={false}
      >
        <HangoutScene cafe={cafe} tone={tone} closed={closed} people={people} ground={ground} />
        {state === 'failed' ? (
          <View style={{ marginTop: ground, paddingHorizontal: screenGutter(window.width) }}>
            <ReadFailed needs="Your hangout needs" />
          </View>
        ) : state === 'loading' ? (
          <View
            style={{
              paddingTop: ground + near,
              paddingHorizontal: screenGutter(window.width),
            }}
          >
            {props.outline}
          </View>
        ) : asking ? null : (
          <Words
            {...props}
            top={ground + near}
            onWords={measure('words')}
            onButtons={measure('buttons')}
            onAnswerNow={() => {
              setLater(null);
              setOpened(true);
            }}
          />
        )}
      </ScrollView>
      {asking ? (
        <View
          style={[
            styles.card,
            { bottom, maxHeight: height - insets.top - tapTarget.staff - bottom },
          ]}
          onLayout={measure('card')}
          accessibilityLabel={`${asking.name} would like to join`}
          testID="hangout-now-ask"
        >
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Answer later"
            hitSlop={{ top: 10, bottom: 14, left: 40, right: 40 }}
            onPress={() => {
              setLater(asking.id);
              setOpened(false);
            }}
            style={styles.handleArea}
            testID="ask-later"
          >
            <View style={styles.handle} />
          </PressableScale>
          <ScrollView bounces={false} contentContainerStyle={styles.ask}>
            <Arrive key={asking.id} style={styles.ask}>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={`${asking.name} would like to join. ${sinceText(asking.since)}${
                  waiting.length > 1 ? `. 1 of ${waiting.length}` : ''
                }. Opens ${asking.name}'s page`}
                onPress={() => props.onPerson(asking)}
                style={styles.asker}
                testID="ask-person"
              >
                <View style={styles.person}>
                  <PersonCircle person={asking} size={72} />
                  <View style={styles.about}>
                    <View style={styles.nameRow}>
                      <Text variant="code" style={styles.name}>
                        {asking.name}
                      </Text>
                      <View style={styles.end}>
                        {waiting.length > 1 ? (
                          <Text variant="small" color="textMuted" tabular testID="ask-count">
                            {`1 of ${waiting.length}`}
                          </Text>
                        ) : null}
                        <Icon icon={ChevronRight} size="inline" />
                      </View>
                    </View>
                    {large ? null : <Wish since={asking.since} />}
                  </View>
                </View>
                {/* Beside the picture large words would be cut in two. */}
                {large ? <Wish since={asking.since} /> : null}
              </PressableScale>
              {error ? (
                <ErrorLine text={error} testID="ask-error" />
              ) : full ? (
                <Text variant="small" testID="ask-full">
                  Every place is taken.
                </Text>
              ) : null}
              <View style={styles.answers}>
                <Button
                  label="Accept"
                  accessibilityLabel={`Accept ${asking.name}`}
                  disabled={busy || full}
                  onPress={() => props.onAnswer(asking, true)}
                  testID="ask-accept"
                />
                <Button
                  variant="quiet"
                  size="compact"
                  label="Decline"
                  accessibilityLabel={`Decline ${asking.name}`}
                  disabled={busy}
                  onPress={() => props.onAnswer(asking, false)}
                  testID="ask-decline"
                />
              </View>
            </Arrive>
          </ScrollView>
        </View>
      ) : null}
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Back to the map"
        onPress={props.onBack}
        style={[styles.close, { top: insets.top }]}
        testID="hangout-now-close"
      >
        <Icon icon={X} />
      </PressableScale>
    </View>
  );
}

/** What they ask, and since when they are here. */
function Wish({ since }: { since: string }) {
  return (
    <View>
      <Text>would like to join you</Text>
      <Text variant="small" color="textMuted">
        {sinceText(since)}
      </Text>
    </View>
  );
}

type Measured = (event: { nativeEvent: { layout: { height: number } } }) => void;

/** What it says, and the buttons at the bottom: its own words for each of the three. */
function Words({
  state,
  cafeName,
  title,
  until,
  womenOnly,
  told,
  waiting,
  guests,
  error,
  problem,
  canLeave,
  busy,
  onBack,
  onChat,
  chatClosed = false,
  onLeave,
  top,
  onWords,
  onButtons,
  onAnswerNow,
}: HangoutNowProps & {
  top: number;
  onWords: Measured;
  onButtons: Measured;
  onAnswerNow: () => void;
}) {
  const { width } = useWindowDimensions();
  const on = state === 'on';
  const headline = on
    ? guests.length > 0
      ? comingText(guests.map((guest) => guest.name))
      : 'Your hangout is on'
    : 'Your hangout is over';
  const what = [title, on && until ? untilText(until) : null].filter(Boolean).join(' · ');
  const lines = on
    ? guests.length > 0
      ? cafeName
        ? [
            `${guests.length === 1 ? guests[0]!.name : 'They'} can see now that you're at ${cafeName}.`,
          ]
        : []
      : [
          !told
            ? null
            : womenOnly
              ? "We've told your friends who are verified women."
              : "We've told your friends.",
          "We'll tell you when someone asks.",
        ].filter(Boolean)
    : onChat && !chatClosed
      ? ['The chat stays open for a day from the start.']
      : [];
  const pad = { paddingHorizontal: screenGutter(width) };
  return (
    <View style={[styles.column, { paddingTop: top }]}>
      <View style={[styles.words, pad]} onLayout={onWords} accessibilityLiveRegion="polite">
        <Arrive key={headline} style={styles.words}>
          <Heading level="headline" style={styles.centre} testID="hangout-now-title">
            {headline}
          </Heading>
          {what ? (
            <Text weight="semibold" tabular style={styles.centre}>
              {what}
            </Text>
          ) : null}
          {lines.length > 0 ? (
            <Text variant="small" tabular style={styles.centre} testID="hangout-now-lines">
              {lines.join('\n')}
            </Text>
          ) : null}
        </Arrive>
      </View>
      <View style={[styles.buttons, pad]} onLayout={onButtons}>
        {problem ? <HereProblemLine problem={problem} cafeId={problem.cafeId} /> : null}
        {error ? <ErrorLine text={error} testID="hangout-now-error" /> : null}
        {on && waiting.length > 0 ? (
          <PressableScale
            accessibilityRole="button"
            onPress={onAnswerNow}
            style={styles.waiting}
            testID="hangout-now-waiting"
          >
            <Text weight="semibold" color="caution" tabular style={styles.centre}>
              {waitingText(waiting.length)}
            </Text>
          </PressableScale>
        ) : null}
        {onChat ? (
          <Button
            variant={on ? 'primary' : 'secondary'}
            label="Open chat"
            onPress={onChat}
            testID="hangout-now-chat"
          />
        ) : null}
        {on ? (
          <Button
            variant="quiet"
            size="compact"
            label="I've left"
            accessibilityLabel="I've left. This ends your hangout"
            disabled={busy || !canLeave}
            onPress={onLeave}
            testID="hangout-now-left"
          />
        ) : (
          <Button
            variant="quiet"
            size="compact"
            label="Back to the map"
            onPress={onBack}
            testID="hangout-now-to-map"
          />
        )}
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  column: {
    flexGrow: 1,
    justifyContent: 'space-between',
    gap: APART,
  },
  words: {
    gap: 6,
  },
  centre: {
    textAlign: 'center',
  },
  /** A grey line of the outline. */
  middle: {
    alignSelf: 'center',
  },
  buttons: {
    gap: space[1],
  },
  waiting: {
    minHeight: tapTarget.regular,
    justifyContent: 'center',
  },
  card: {
    position: 'absolute',
    left: space[4],
    right: space[4],
    paddingTop: 10,
    paddingHorizontal: space[5],
    paddingBottom: space[2],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    boxShadow: sheetShadow,
  },
  handleArea: {
    alignSelf: 'center',
    paddingBottom: 14,
  },
  handle: {
    width: sheet.handleWidth,
    height: sheet.handleHeight,
    borderRadius: radii.barThin,
    backgroundColor: colors.line,
  },
  ask: {
    gap: 14,
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
  },
  asker: {
    gap: space[2],
  },
  about: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[2],
  },
  name: {
    flexShrink: 1,
  },
  end: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  answers: {
    gap: space[1],
  },
  close: {
    position: 'absolute',
    left: space[2],
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
