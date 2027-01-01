// The verification screens that ask or tell: the offer, the change of picture, the private question,
// and how things stand after sending.
import { BadgeCheck, CircleAlert, Hourglass, ScanFace } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { dataNow, type MyVerification } from '../../data';
import { againWords, hoursWords } from '../../lib/verify/words';
import { borderWidth, circle, colors, space, tapTarget } from '../../theme';
import { MessageScreen, Middle, PeopleTop, RowsCard } from '../people/parts';
import { Body, Button, Picture, Text } from '../ui';
import { VerifyScreen } from './parts';

/** The offer, in the owner's words. */
export function OfferScreen({
  first = false,
  onSeen,
  onStart,
  onNotNow,
}: {
  /** They tapped "Start a hangout" where they are checked in. */
  first?: boolean;
  onSeen: () => void;
  onStart: () => void;
  onNotNow: () => void;
}) {
  useEffect(() => onSeen(), [onSeen]);
  return (
    <MessageScreen
      testID="verify-offer"
      top={<PeopleTop close onBack={onNotNow} />}
      bottom={
        <View style={styles.buttons}>
          <Button label="Start" onPress={onStart} testID="verify-start" />
          <Button variant="secondary" label="Not now" onPress={onNotNow} testID="verify-not-now" />
        </View>
      }
    >
      <Middle icon={ScanFace} title="Verify it's you">
        {
          "Take a quick video so people know you're real. It's private, seen only by our verification team, and deleted after the check."
        }
      </Middle>
      {first ? (
        <Body style={styles.first} testID="verify-first">
          This comes before your first hangout, and our check takes a while. You stay checked in.
        </Body>
      ) : null}
    </MessageScreen>
  );
}

/** A new profile picture needs a new video. */
export function ChangeScreen({ onStart, onLeave }: { onStart: () => void; onLeave: () => void }) {
  return (
    <MessageScreen
      testID="verify-change"
      top={<PeopleTop close onBack={onLeave} />}
      bottom={
        <View style={styles.buttons}>
          <Button label="Start" onPress={onStart} testID="verify-start" />
          <Button variant="secondary" label="Not now" onPress={onLeave} testID="verify-not-now" />
        </View>
      }
    >
      <Middle icon={ScanFace} title="A new picture needs a new video">
        Our team compares the two, so people know the picture is you. Your old picture stays until
        the new one is approved.
      </Middle>
    </MessageScreen>
  );
}

const ANSWERS = [
  { label: 'Yes', value: true },
  { label: 'No', value: false },
];

export function WomanStep({
  start,
  onBack,
  onAnswer,
}: {
  /** What they said before, if they did. */
  start: boolean | null;
  onBack: () => void;
  onAnswer: (woman: boolean) => void;
}) {
  const [woman, setWoman] = useState(start);
  return (
    <VerifyScreen
      testID="verify-woman"
      title="Are you a woman?"
      onBack={onBack}
      bottom={
        <Button
          label="Continue"
          disabled={woman === null}
          onPress={() => woman !== null && onAnswer(woman)}
          testID="verify-woman-next"
        />
      }
    >
      <Body>
        We ask because some events and hangouts are for women. Your answer is private, and the
        person who checks your video confirms it.
      </Body>
      <RowsCard accessibilityRole="radiogroup" accessibilityLabel="Are you a woman?">
        {ANSWERS.map(({ label, value }, i) => {
          const checked = woman === value;
          return (
            <Pressable
              key={label}
              accessibilityRole="radio"
              accessibilityState={{ checked }}
              accessibilityLabel={label}
              onPress={() => setWoman(value)}
              style={[styles.answer, i > 0 ? styles.divider : null]}
              testID={`verify-woman-${label.toLowerCase()}`}
            >
              <View style={[styles.ring, checked ? styles.ringOn : null]}>
                {checked ? <View style={styles.dot} /> : null}
              </View>
              <Text weight={checked ? 'semibold' : 'regular'} style={styles.flex}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </RowsCard>
    </VerifyScreen>
  );
}

type Told = { icon: typeof BadgeCheck; title: string; body: string; testID: string };

/** How the person stands, in words. Someone verified stays so while a new picture is checked. */
function toldOf(mine: MyVerification, now: Date): Told {
  const hours = `We check every day from ${hoursWords(mine.hours)}.`;
  const again = mine.againAt
    ? `You can try again ${againWords(mine.againAt, now)}.`
    : 'You can try again tomorrow.';
  if (mine.blockedBy === 'suspended') {
    return {
      icon: CircleAlert,
      testID: 'verify-suspended',
      title: 'You cannot verify now',
      body: 'Your account is suspended, so our team cannot check it.',
    };
  }
  if (mine.state === 'waiting') {
    return {
      icon: Hourglass,
      testID: 'verify-waiting',
      title: 'Waiting for our team',
      body: mine.verified
        ? `${hours} You stay verified, and your old picture stays until the new one is approved.`
        : `${hours} You can join events and hangouts once you are verified. The answer comes in your notifications.`,
    };
  }
  if (mine.state === 'declined') {
    const { text = '', note = '' } = mine.declined ?? {};
    return {
      icon: CircleAlert,
      testID: 'verify-declined',
      title: mine.verified ? 'Your new picture was not approved' : 'We could not verify you yet',
      body: [
        text && `${text.replace(/\.$/, '')}.`,
        note,
        mine.verified ? 'You stay verified, with your old picture.' : '',
        mine.blockedBy === 'limit' ? again : '',
      ]
        .filter(Boolean)
        .join(' '),
    };
  }
  if (mine.blockedBy === 'limit') {
    return {
      icon: Hourglass,
      testID: 'verify-limit',
      title: 'That was the last try for now',
      body: `There is a limit on tries in one day. ${again}`,
    };
  }
  return {
    icon: BadgeCheck,
    testID: 'verify-approved',
    title: 'You are verified',
    body: 'You can join and start events and hangouts, and see where they are.',
  };
}

export function StandingScreen({
  mine,
  onAgain,
  onChange,
  onLeave,
}: {
  mine: MyVerification;
  onAgain: () => void;
  onChange: () => void;
  onLeave: () => void;
}) {
  /** A picture that cannot be had: the screen says the same without it. */
  const [gone, setGone] = useState<string | null>(null);
  const { icon, title, body, testID } = toldOf(mine, dataNow());
  const declined = mine.state === 'declined' && mine.canStart;
  const approved = mine.state === 'approved' && mine.canStart;
  return (
    <MessageScreen
      testID={testID}
      top={<PeopleTop close onBack={onLeave} />}
      bottom={
        <View style={styles.buttons}>
          <Button
            label={declined ? 'Try again' : 'Done'}
            onPress={declined ? onAgain : onLeave}
            testID={declined ? 'verify-try-again' : 'verify-done'}
          />
          {declined ? (
            <Button variant="secondary" label="Not now" onPress={onLeave} testID="verify-not-now" />
          ) : null}
          {approved ? (
            <Button
              variant="secondary"
              label="Change your picture"
              onPress={onChange}
              testID="verify-change-picture"
            />
          ) : null}
        </View>
      }
    >
      {mine.picture && gone !== mine.picture ? (
        <Picture
          uri={mine.picture}
          onGone={() => setGone(mine.picture)}
          accessibilityLabel="Your profile picture"
          style={styles.picture}
          testID="verify-picture"
        />
      ) : null}
      <Middle icon={icon} title={title}>
        {body}
      </Middle>
    </MessageScreen>
  );
}

const PICTURE = 120;
const RING = 24;
const DOT = 12;

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  buttons: { gap: 10 },
  first: { textAlign: 'center' },
  answer: {
    minHeight: tapTarget.staff,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
  ring: {
    width: RING,
    height: RING,
    borderRadius: circle(RING),
    borderWidth: borderWidth.strong,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringOn: { borderColor: colors.text },
  dot: { width: DOT, height: DOT, borderRadius: circle(DOT), backgroundColor: colors.text },
  picture: {
    width: PICTURE,
    height: PICTURE,
    borderRadius: circle(PICTURE),
    alignSelf: 'center',
  },
});
