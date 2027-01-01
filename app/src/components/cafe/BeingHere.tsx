// Who is at a café, on its sheet, its page and in the map's box (5.16, 8.5, 9.5 to 9.11): the friends who
// let this person see them, the person's own check-in, the question about friends, and the line that says
// it did not work.
import { useRouter, type Href } from 'expo-router';
import { Check, Clock, MapPinCheck, WifiOff } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';

import { useFriends, type MapCafe } from '../../data';
import {
  hangoutOf,
  hangoutOnText,
  hereWords,
  isSeen,
  untilText,
  whoIsHere,
  type AtCafe,
} from '../../lib/beingHere';
import { SCAN_FRIEND_PATH } from '../../lib/friends';
import { personPath, waitingText } from '../../lib/hangouts';
import { space, tapTarget, UNSEEN } from '../../theme';
import type { BeingHere, HereProblem } from '../checkIn/useBeingHere';
import { ErrorLine } from '../ErrorLine';
import { CountFace, FriendFace } from '../map/FriendFace';
import { Button, Icon, PressableScale, Text, useLargeText } from '../ui';

const YOURE_IN = "You're checked in";
/** The words on the button of 9.5, and what the quiet link of 9.8 and Home does. */
export const ALLOW = "Allow friends to see you're here";

/** A line of small text is 20 tall: a tap on it counts over 48. */
const SLOP = { top: 14, bottom: 14 };

/** The friend who came last, then how many more. */
const Faces = ({ friends }: Pick<AtCafe, 'friends'>) => (
  <View style={styles.faces}>
    <FriendFace friend={friends[0]!.person} size="line" />
    {friends.length > 1 ? <CountFace more={friends.length - 1} size="line" /> : null}
  </View>
);

const friendWords = ({ friends }: AtCafe) =>
  hereWords(
    friends.map((friend) => friend.person.name),
    false,
  );

/** In the map's box, where the whole box is one button: words only (5.16, 9.10). */
export function HereNote({ at }: { at: AtCafe }) {
  const { mine, friends } = at;
  const seen = isSeen(at);
  const hangout = hangoutOf(at);
  return (
    <>
      {hangout ? (
        <View style={styles.line} testID="map-card-hangout">
          <Icon icon={MapPinCheck} size="detail" />
          <Text variant="small" weight="semibold" tabular style={styles.words}>
            {hangoutOnText(mine!)}
          </Text>
        </View>
      ) : null}
      {mine && !seen ? (
        <View style={styles.line} testID="map-card-checked-in">
          <Icon icon={Check} size="detail" color="textMuted" />
          <Text variant="small" color="textMuted" style={styles.words}>
            {YOURE_IN}
          </Text>
        </View>
      ) : null}
      {(seen && !hangout) || friends.length > 0 ? (
        <View style={styles.line} testID="map-card-here">
          {seen && !hangout ? (
            <Icon icon={MapPinCheck} size="detail" />
          ) : (
            <Faces friends={friends} />
          )}
          <Text variant="small" weight="semibold" tabular style={styles.words}>
            {seen && friends.length === 0
              ? `You're here · ${untilText(mine!.until)}`
              : whoIsHere(at)}
          </Text>
        </View>
      ) : null}
    </>
  );
}

/** The same line for a screen reader, as part of the box's one label. */
export function spokenHere(at: AtCafe): string | null {
  if (!at.mine && at.friends.length === 0) return null;
  if (hangoutOf(at)) {
    const on = `your hangout is on, ${untilText(at.mine!.until)}`;
    return at.friends.length > 0 ? `${on}, ${whoIsHere(at)}` : on;
  }
  const until = isSeen(at) ? `friends can see you ${untilText(at.mine!.until)}` : null;
  return [at.mine && !isSeen(at) ? YOURE_IN : null, whoIsHere(at), until]
    .filter(Boolean)
    .join(', ');
}

/**
 * Under the name on the sheet and the page: "You're here · until 4:30 pm" and "I've left" (9.7), "You and
 * Sana are here" (9.9), "You're checked in · Let friends see you" (9.8), or "Sana is here" (8.5). Nothing
 * where nobody is. While their own hangout is on, that comes first.
 */
export function HereLine({
  at,
  here,
  onLetSee,
}: {
  at: AtCafe;
  here: Pick<BeingHere, 'leave'>;
  onLetSee: () => void;
}) {
  const { mine, friends } = at;
  const seen = isSeen(at);
  if (hangoutOf(at)) {
    return (
      <>
        <HangoutOn at={at} here={here} testID="cafe-here" />
        {friends.length > 0 ? <FriendsHere at={at} /> : null}
      </>
    );
  }
  return (
    <>
      {seen ? (
        <View style={styles.row} testID="cafe-here">
          <View style={styles.grow}>
            {friends.length > 0 ? (
              <FriendsHere at={at} />
            ) : (
              <View style={styles.line}>
                <Icon icon={MapPinCheck} size="detail" />
                <Text variant="small" tabular style={styles.words}>
                  {`You're here · ${untilText(mine!.until)}`}
                </Text>
              </View>
            )}
          </View>
          <Left at={at} here={here} />
        </View>
      ) : null}
      {seen && friends.length > 0 ? (
        <Text
          variant="small"
          color="textMuted"
          tabular
          style={styles.under}
          testID="cafe-here-until"
        >
          {`Friends can see you ${untilText(mine!.until)}`}
        </Text>
      ) : null}
      {mine && !seen ? (
        <View style={styles.line} testID="cafe-checked-in">
          <Icon icon={Check} size="detail" color="textMuted" />
          <LetSee words={YOURE_IN} onLetSee={onLetSee} style={styles.words} />
        </View>
      ) : null}
      {!seen && friends.length > 0 ? <FriendsHere at={at} /> : null}
    </>
  );
}

/**
 * "Friends don't see you · Let friends see you", and a tap on the second is the yes. With large text that goes under
 * the words, and then no dot stands loose at their end.
 */
export function LetSee({
  words,
  onLetSee,
  style,
}: {
  words: string;
  onLetSee: () => void;
  style?: ViewStyle;
}) {
  // The press part has a view of its own around it, so its place says nothing: taller than the words means under.
  const [tall, setTall] = useState({ row: 0, words: 0 });
  const measure =
    (part: keyof typeof tall) =>
    ({ nativeEvent }: LayoutChangeEvent) => {
      const { height } = nativeEvent.layout;
      setTall((was) => (was[part] === height ? was : { ...was, [part]: height }));
    };
  const under = tall.words > 0 && tall.row > tall.words + 1;
  return (
    <View style={[styles.wraps, style]} onLayout={measure('row')} testID="let-see">
      <Text variant="small" color="textMuted" onLayout={measure('words')} testID="let-see-words">
        {words}
        <Text variant="small" color="textMuted" style={under ? styles.unseen : null}>
          {' ·'}
        </Text>
      </Text>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={ALLOW}
        hitSlop={SLOP}
        onPress={onLetSee}
        testID="let-friends-see"
      >
        <Text variant="small" weight="semibold">
          Let friends see you
        </Text>
      </PressableScale>
    </View>
  );
}

/**
 * "Your hangout is on · until 4:30 pm" and "I've left", the same on the sheet, the page and Home (7.37), and
 * under it whether somebody waits for an answer.
 */
export function HangoutOn({
  at,
  here,
  testID,
}: {
  at: AtCafe;
  here: Pick<BeingHere, 'leave'>;
  testID: string;
}) {
  const large = useLargeText();
  const waiting = hangoutOf(at)?.waiting ?? 0;
  return (
    <>
      <View style={[styles.row, large ? styles.wraps : null]} testID={testID}>
        <View style={[styles.line, large ? styles.whole : styles.grow]}>
          <Icon icon={MapPinCheck} size="detail" />
          <Text variant="small" weight="semibold" tabular style={styles.words}>
            {hangoutOnText(at.mine!)}
          </Text>
        </View>
        <Left at={at} here={here} />
      </View>
      {waiting > 0 ? (
        <Text
          variant="small"
          weight="semibold"
          color="caution"
          tabular
          style={styles.under}
          testID="hangout-waiting"
        >
          {waitingText(waiting)}
        </Text>
      ) : null}
    </>
  );
}

/** "Sana is here", or with the person among them; it opens the page of the friend it names first. */
export function FriendsHere({ at }: { at: AtCafe }) {
  const router = useRouter();
  const { person } = at.friends[0]!;
  const seen = isSeen(at);
  const words = seen ? whoIsHere(at) : friendWords(at);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${words}. Opens ${person.name}'s page`}
      hitSlop={SLOP}
      onPress={() => router.push(personPath(person.id) as Href)}
      style={styles.line}
      testID="friends-here"
    >
      {seen ? <Icon icon={MapPinCheck} size="detail" /> : <Faces friends={at.friends} />}
      <Text variant="small" weight="semibold" style={styles.words}>
        {words}
      </Text>
    </PressableScale>
  );
}

export function Left({ at, here }: { at: AtCafe; here: Pick<BeingHere, 'leave'> }) {
  const { name } = at.mine!.cafe;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={
        hangoutOf(at)
          ? "I've left. This ends your hangout"
          : isSeen(at)
            ? `I've left. Friends stop seeing you at ${name}`
            : `I've left ${name}`
      }
      hitSlop={SLOP}
      onPress={() => void here.leave()}
      style={styles.left}
      testID="ive-left"
    >
      <Text variant="small" weight="semibold">
        {"I've left"}
      </Text>
    </PressableScale>
  );
}

/** 9.5: what friends would see. Nobody sees anything before the yes. */
export function AskFriends({ cafe }: { cafe: Pick<MapCafe, 'name'> }) {
  const large = useLargeText();
  return (
    <View style={styles.ask} testID="check-in-ask">
      <View style={styles.line}>
        <Icon icon={Check} size="detail" />
        <Text weight="semibold" style={styles.words}>
          {YOURE_IN}
        </Text>
      </View>
      {/* With large text the button says the first half: this has to be read without scrolling. */}
      <Text variant={large ? 'small' : 'body'} color="textMuted">
        {large
          ? 'For up to 2 hours.'
          : `Friends would see you at ${cafe.name} for 2 hours, or until you tap "I've left".`}
      </Text>
      {large ? <AddFirstFriend /> : null}
    </View>
  );
}

/** The way to a first friend, for somebody who has none. */
function AddFirstFriend() {
  const router = useRouter();
  const friends = useFriends();
  if (friends.status !== 'ready' || friends.data?.length !== 0) return null;
  return (
    <Button
      variant="quiet"
      size="compact"
      label="Add a friend"
      onPress={() => router.push(SCAN_FRIEND_PATH as Href)}
      testID="ask-add-friend"
    />
  );
}

/** The two answers of 9.5, in place of the café's buttons. */
export function AskAnswers({
  cafe,
  here,
  onAllow,
}: {
  cafe: Pick<MapCafe, 'id'>;
  here: BeingHere;
  onAllow: () => void;
}) {
  // With large text it is under the words, which scroll, so that the two answers stay in view.
  const large = useLargeText();
  return (
    <View style={styles.answers}>
      <HereProblemLine problem={here.problem} cafeId={cafe.id} />
      <Button label={ALLOW} onPress={onAllow} testID="allow-friends" />
      <Button
        variant="secondary"
        label="Not now"
        onPress={() => void here.answer(false)}
        testID="allow-not-now"
      />
      {large ? null : <AddFirstFriend />}
    </View>
  );
}

/** 9.6: what the yes did. The sheet opened again has all of the café (9.7). */
export function FriendsSeeYou({ at, here }: { at: AtCafe; here: BeingHere }) {
  return (
    <View style={styles.ask} testID="check-in-seen">
      <View style={styles.line}>
        <Icon icon={MapPinCheck} size="detail" />
        <Text weight="semibold" style={styles.words}>
          {"Friends can see you're here"}
        </Text>
      </View>
      <View style={styles.row}>
        <View style={[styles.line, styles.grow]}>
          <Icon icon={Clock} size="detail" />
          <Text variant="small" tabular style={styles.words} testID="check-in-until">
            {untilText(at.mine!.until).replace(/^u/, 'U')}
          </Text>
        </View>
        <Left at={at} here={here} />
      </View>
    </View>
  );
}

/** 9.11: over the buttons of the café it is about. */
export function HereProblemLine({
  problem,
  cafeId,
}: {
  problem: HereProblem | null;
  cafeId: string;
}) {
  if (problem?.cafeId !== cafeId) return null;
  const { text, offline } = problem;
  if (!offline) return <ErrorLine text={text} testID="check-in-error" />;
  return (
    <View style={styles.line} accessible accessibilityRole="alert" testID="check-in-offline">
      <Icon icon={WifiOff} size="detail" color="danger" />
      <Text variant="small" style={styles.words}>
        {text}
      </Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  words: {
    flexShrink: 1,
  },
  faces: {
    flexDirection: 'row',
    gap: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  grow: {
    flex: 1,
  },
  // So that long words go on under themselves, beside their icon.
  whole: {
    width: '100%',
  },
  // Level with the words of the line over it.
  under: {
    marginTop: -6,
    marginLeft: 28,
  },
  unseen: {
    color: UNSEEN,
  },
  wraps: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 5,
  },
  left: {
    minWidth: tapTarget.regular,
    alignItems: 'flex-end',
  },
  ask: {
    gap: 10,
  },
  answers: {
    gap: 10,
    marginTop: 6,
  },
});
