// Pieces the hangout screens share: a hangout in the tab, what its card says, the people in it, and the
// sheet that asks before leaving.
import type { LucideIcon } from 'lucide-react-native';
import { MessagesSquare } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { HangoutPerson } from '../../data';
import { sinceText } from '../../lib/hangouts';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { AskSheet } from '../communities/parts';
import { ErrorLine } from '../ErrorLine';
import { PersonCircle } from '../friends/parts';
import { MessageScreen, Middle, PeopleScreen } from '../people/parts';
import { ReadFailed } from '../states';
import { Body, Button, Heading, Icon, PressableScale, Text, useLargeText } from '../ui';

/** What the check is, in one line (21.42). */
export const VERIFY_ONCE = 'Verify once, with a picture and a short video, to join.';

/** What a full one says (21.7). `people` is null while how many it is for is not known. */
export const fullText = (people: number | null) =>
  `${people === null ? 'Every place is' : people === 2 ? 'Both places are' : `All ${people} places are`} taken. If someone leaves, it opens again.`;

/** "Women only", "You started it": a line around it, and nothing to tap. */
export const Tag = ({ children, testID }: { children: string; testID?: string }) => (
  <View style={styles.tag} testID={testID}>
    <Text variant="label" weight="semibold">
      {children}
    </Text>
  </View>
);

/** A section's name, and a few words on its right: "2 people", "Soonest first". */
export const SectionHead = ({ title, right }: { title: string; right?: string }) => (
  <View style={styles.sectionHead}>
    <Heading level="section" style={styles.shrink}>
      {title}
    </Heading>
    {right ? (
      <Text variant="label" color="textMuted" tabular>
        {right}
      </Text>
    ) : null}
  </View>
);

export const peopleText = (n: number) => (n === 1 ? '1 person' : `${n} people`);

/** A small word at the end of a row that does something: Remove (21.13), Route (21.14). */
export function RowAction({
  label,
  spoken,
  disabled = false,
  onPress,
  testID,
}: {
  label: string;
  spoken: string;
  disabled?: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={styles.action}
      testID={testID}
    >
      <Text variant="small" weight="semibold" color={disabled ? 'textMuted' : 'text'}>
        {label}
      </Text>
    </PressableScale>
  );
}

/** When, where or how many (21.6): an icon in its tile, the words, and what they mean under them. */
export function HangoutFact({
  icon,
  text,
  note,
  testID,
}: {
  icon: LucideIcon;
  text: string;
  note?: string | null;
  testID?: string;
}) {
  return (
    <View style={styles.fact} testID={testID} accessible accessibilityRole="text">
      <View style={styles.factTile}>
        <Icon icon={icon} size="detail" />
      </View>
      <View style={[styles.factWords, note ? null : styles.factAlone]}>
        <Text weight="semibold" tabular>
          {text}
        </Text>
        {note ? (
          <Text variant="label" color="textMuted">
            {note}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** "On Commotion since June 2026 · Margin Notes, Tuesday Boards". Never a phone number. */
const aboutText = ({ since, communities }: HangoutPerson) =>
  [sinceText(since), communities.map((c) => c.name).join(', ')].filter(Boolean).join(' · ');

export function PersonRow({
  person,
  onPress,
  started = false,
  right,
}: {
  person: HangoutPerson;
  /** Opens their page. */
  onPress: () => void;
  /** Among the others who are going: they started it (21.9). */
  started?: boolean;
  /** Beside the row, or under it with large text. */
  right?: ReactNode;
}) {
  const large = useLargeText();
  const about = `${started ? 'Started it · ' : ''}${aboutText(person)}`;
  return (
    <View style={[styles.row, large && right ? styles.stacked : null]}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${person.name}, ${about}. Open their page`}
        onPress={onPress}
        style={[styles.person, large && right ? styles.whole : null]}
        testID={`person-${person.id}`}
      >
        <PersonCircle person={person} />
        <View style={styles.words}>
          <Text weight="semibold">{person.name}</Text>
          <Text variant="label" color="textMuted">
            {about}
          </Text>
        </View>
      </PressableScale>
      {right}
    </View>
  );
}

/** The page while it loads, when it did not load, and when it is not there for this person. */
export function NoHangout({
  status,
  top,
  outline,
  foot,
  gap,
  missing,
  onHangouts,
  onSignIn,
  signInText,
  testID,
}: {
  status: 'loading' | 'error' | 'ready';
  top: ReactNode;
  outline: ReactNode;
  /** What goes at the bottom, while it loads. */
  foot?: ReactNode;
  /** As the page that comes has it, or the outline stands higher. */
  gap?: number;
  missing: string;
  /** Not there for this person: the way back to the others. */
  onHangouts: () => void;
  /** Nobody is signed in: the way to sign in, and back here. */
  onSignIn?: () => void;
  signInText: string;
  testID: string;
}) {
  if (status !== 'ready') {
    return (
      <PeopleScreen
        top={top}
        testID={testID}
        gap={gap}
        bottom={status === 'loading' ? foot : undefined}
      >
        {status === 'loading' ? outline : <ReadFailed />}
      </PeopleScreen>
    );
  }
  return (
    <MessageScreen
      top={top}
      testID={testID}
      bottom={
        onSignIn ? (
          <Button label="Sign in" onPress={onSignIn} testID="hangout-sign-in" />
        ) : (
          <Button
            variant="secondary"
            label="Back to Hangouts"
            onPress={onHangouts}
            testID="hangout-to-tab"
          />
        )
      }
    >
      <Middle icon={MessagesSquare} title={onSignIn ? signInText : missing} />
    </MessageScreen>
  );
}

/** Asks once before something that cannot be taken back: leaving, cancelling, taking somebody out. */
export function SureSheet({
  visible,
  title,
  body,
  yes,
  no,
  busy,
  error,
  onYes,
  onNo,
  testID,
}: {
  visible: boolean;
  title: string;
  body: string;
  yes: string;
  no: string;
  busy: boolean;
  error: string | null;
  onYes: () => void;
  onNo: () => void;
  testID: string;
}) {
  return (
    <AskSheet visible={visible} title={title} onClose={onNo} testID={testID}>
      <Body small>{body}</Body>
      {error ? <ErrorLine text={error} testID={`${testID}-error`} /> : null}
      <View style={styles.answers}>
        <Button
          variant="destructive"
          label={yes}
          disabled={busy}
          onPress={onYes}
          testID={`${testID}-yes`}
        />
        <Button
          variant="secondary"
          size="compact"
          label={no}
          disabled={busy}
          onPress={onNo}
          testID={`${testID}-no`}
        />
      </View>
    </AskSheet>
  );
}

const TILE = 36;

export const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  tag: {
    alignSelf: 'flex-start',
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: radii.chip,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  sectionHead: {
    marginBottom: space[3],
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: space[3],
  },
  action: {
    minWidth: tapTarget.regular,
    minHeight: tapTarget.regular,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  fact: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
  factTile: {
    width: TILE,
    height: TILE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.iconTile,
    backgroundColor: colors.surfaceInner,
  },
  factWords: { flex: 1, minWidth: 0 },
  // One line stands in the middle of its tile.
  factAlone: { paddingTop: 6 },
  // A card of people: each row is a whole tap target, so the card's own edge is that much less.
  people: {
    paddingVertical: space[3],
    paddingHorizontal: space[4],
    gap: 6,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: 0 },
  whole: { flex: 0 },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
  person: {
    flex: 1,
    minWidth: 0,
    minHeight: tapTarget.regular,
    paddingVertical: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  words: { flex: 1, minWidth: 0 },
  answers: { gap: 14 },
});
