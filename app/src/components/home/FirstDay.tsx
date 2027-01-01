// The first day (7.2): nothing yet, so how far the first coffee is, where it is, and a friend to add. Nothing
// is invented to fill the page. The bubble is faint: it is where they could be.
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { MapCafe } from '../../data';
import { hoursStatus } from '../../lib/cafe';
import { hutTone, allDay, timeOfDay, walkTime } from '../../lib/map/cafes';
import { HEADING_MAX_FONT_SCALE, screenGutter, space } from '../../theme';
import { Body, Button, Heading, Text, useLargeText } from '../ui';
import { sceneAt, ScenePicture, useSceneOn } from './HomeScene';

const YOU_HERE = { you: 'asking', friend: null, more: 0, spoken: null } as const;

/** "Your first coffee is 4 minutes away"; with location off there is no way to say how far. */
export function firstCoffee(cafe: Pick<MapCafe, 'name' | 'walkMinutes'>): string {
  const { name, walkMinutes } = cafe;
  const far = walkTime(walkMinutes);
  if (walkMinutes === null || far === null) return `Your first coffee could be at ${name}`;
  // "4 min" in full, on the one screen with room for it; a long way stays in km.
  const words = far.endsWith(' min')
    ? `${walkMinutes} ${walkMinutes === 1 ? 'minute' : 'minutes'}`
    : far;
  return `Your first coffee is ${words.replace(' ', '\u00a0')} away`;
}

/** "Grove Coffee is open until 6 pm.", or when it opens. General hours are not said as a fact. */
export function openWords(cafe: MapCafe, now: number): string | null {
  if (cafe.hoursConfirmed === false) return null;
  if (allDay(cafe)) return `${cafe.name} is open 24 hours.`;
  if (hoursStatus(cafe, now) !== 'closed') {
    return `${cafe.name} is open until ${timeOfDay(cafe.closes % (24 * 60))}.`;
  }
  return `${cafe.name} is closed now. It opens at ${timeOfDay(cafe.opens)}${now >= cafe.opens ? ' tomorrow' : ''}.`;
}

export function FirstDay({
  cafe,
  clock,
  onCafe,
  onAddFriend,
}: {
  /** Null: no café is known, so there is only a friend to add. */
  cafe: MapCafe | null;
  /** Minutes after midnight. */
  clock: number;
  onCafe: (cafeId: string) => void;
  onAddFriend: () => void;
}) {
  const { width } = useWindowDimensions();
  const large = useLargeText();
  const room = sceneAt(width, useSceneOn('first')).height;
  const open = cafe ? openWords(cafe, clock) : null;
  const hours = open ? <Body style={styles.centre}>{open}</Body> : null;
  return (
    <View style={styles.section} testID="home-first-day">
      {cafe ? (
        <>
          <View
            style={[
              styles.scene,
              {
                height: room,
                marginHorizontal: -screenGutter(width),
              },
            ]}
          >
            <ScenePicture
              cafe={cafe}
              tone={hutTone(cafe)}
              closed={hoursStatus(cafe, clock) === 'closed'}
              people={YOU_HERE}
              size="first"
              runsOn
            />
          </View>
          <View style={styles.words}>
            {large ? (
              // A size smaller, and the hours under the button: it shows without a scroll.
              <Text
                variant="code"
                accessibilityRole="header"
                maxFontSizeMultiplier={HEADING_MAX_FONT_SCALE}
                style={styles.centre}
              >
                {firstCoffee(cafe)}
              </Text>
            ) : (
              <>
                <Heading level="headline" style={styles.centre}>
                  {firstCoffee(cafe)}
                </Heading>
                {hours}
              </>
            )}
          </View>
        </>
      ) : null}
      <View style={styles.actions}>
        {cafe ? (
          <Button
            label={`See ${cafe.name}`}
            onPress={() => onCafe(cafe.id)}
            testID="home-see-cafe"
          />
        ) : null}
        {large ? hours : null}
        <Button
          variant="quiet"
          label="Add a friend"
          accessibilityLabel="Add a friend: show your code, or scan theirs"
          onPress={onAddFriend}
          testID="home-add-friend"
        />
        <WillShow />
      </View>
    </View>
  );
}

/** What is not there yet, said once (7.2). */
export const WillShow = () => (
  <Text variant="small" style={styles.centre} testID="home-will-show">
    Your friends, events and punch cards will show here.
  </Text>
);

const styles = StyleSheet.create({
  section: {
    gap: space[5],
  },
  // Up to the date.
  scene: {
    marginTop: -space[3],
    marginBottom: -space[5],
  },
  words: {
    gap: 6,
  },
  centre: {
    textAlign: 'center',
  },
  actions: {
    gap: space[2],
  },
});
