// Pieces the hangout screens share: a person in a row, a hangout in a row, and the sheet that asks
// before leaving.
import { ChevronRight, MessagesSquare } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Hangout, HangoutPerson } from '../../data';
import { hangoutArea, hangoutWhen, placesText, sinceText, yoursText } from '../../lib/hangouts';
import { borderWidth, colors, space, tapTarget } from '../../theme';
import { AskSheet } from '../communities/parts';
import { ErrorLine } from '../ErrorLine';
import { PersonCircle } from '../friends/parts';
import { MessageScreen, Middle, PeopleScreen } from '../people/parts';
import { ReadFailed } from '../states';
import { Body, Button, Icon, NotYet, PressableScale, Text, useLargeText } from '../ui';

/** "Since Jun 2026 · Margin Notes, Tuesday Boards". Never a phone number. */
const aboutText = ({ since, communities }: HangoutPerson) =>
  [sinceText(since), communities.map((c) => c.name).join(', ')].filter(Boolean).join(' · ');

export function PersonRow({
  person,
  onPress,
  divider = false,
  right,
}: {
  person: HangoutPerson;
  /** Opens their page. */
  onPress: () => void;
  divider?: boolean;
  /** Beside the row, or under it with large text. */
  right?: ReactNode;
}) {
  const large = useLargeText();
  const about = aboutText(person);
  return (
    <View
      style={[styles.row, divider ? styles.divider : null, large && right ? styles.stacked : null]}
    >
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

/** A hangout in the tab (21.1): one of Yours says how it stands, the others how many places are left. */
export function HangoutRow({
  hangout,
  now,
  yours = false,
  old = false,
  divider = false,
  onPress,
}: {
  hangout: Hangout;
  now: Date;
  yours?: boolean;
  /** Read a while ago: how it stands is not said. */
  old?: boolean;
  divider?: boolean;
  /** Left out: only a picture of the row (21.5). */
  onPress?: () => void;
}) {
  const large = useLargeText();
  const { starter, locked, womenOnly } = hangout;
  const state = old
    ? { text: null, caution: false }
    : yours
      ? yoursText(hangout)
      : { text: placesText(hangout), caution: false };
  const place = [hangoutWhen(hangout, now), hangoutArea(hangout)].join(' · ');
  const by = [
    starter && hangout.mine !== 'starter' ? `${starter.name} started it` : null,
    womenOnly ? 'Women only' : null,
  ]
    .filter(Boolean)
    .join(' · ');
  // A copy knows neither: what is not known holds its room and says nothing. Locked, it never comes.
  const status = state.text ? (
    <Text
      variant="small"
      weight="semibold"
      tabular
      color={state.caution ? 'caution' : 'text'}
      style={large || yours ? null : styles.right}
    >
      {state.text}
    </Text>
  ) : locked || old ? null : (
    <NotYet width={72} height={16} />
  );
  const inside = (
    <>
      {starter && !yours ? <PersonCircle person={starter} /> : null}
      <View style={styles.words}>
        <Text weight="semibold">{hangout.title}</Text>
        <Text variant="small" color="textMuted" tabular>
          {place}
        </Text>
        {by ? (
          <Text variant="small" color="textMuted">
            {by}
          </Text>
        ) : null}
        {yours || large ? status : null}
      </View>
      {yours || large ? null : status}
      {onPress && yours ? <Icon icon={ChevronRight} size="inline" color="textMuted" /> : null}
    </>
  );
  const label = [hangout.title, place, by, state.text].filter(Boolean).join(', ');
  const style = [styles.hangout, divider ? styles.divider : null];
  return onPress ? (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={style}
      testID={`hangout-${hangout.id}`}
    >
      {inside}
    </PressableScale>
  ) : (
    <View accessible accessibilityLabel={label} style={style} testID="hangout-row">
      {inside}
    </View>
  );
}

/** The page while it loads, when it did not load, and when it is not there for this person. */
export function NoHangout({
  status,
  top,
  outline,
  foot,
  missing,
  onSignIn,
  signInText,
  testID,
}: {
  status: 'loading' | 'error' | 'ready';
  top: ReactNode;
  outline: ReactNode;
  /** What goes at the bottom, while it loads. */
  foot?: ReactNode;
  missing: string;
  /** Nobody is signed in: the way to sign in, and back here. */
  onSignIn?: () => void;
  signInText: string;
  testID: string;
}) {
  if (status !== 'ready') {
    return (
      <PeopleScreen top={top} testID={testID} bottom={status === 'loading' ? foot : undefined}>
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
        ) : undefined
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

export const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  stacked: { flexDirection: 'column', alignItems: 'stretch', paddingBottom: space[3] },
  whole: { flex: 0 },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
  person: {
    flex: 1,
    minWidth: 0,
    minHeight: 64,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  words: { flex: 1, minWidth: 0, gap: 2 },
  right: { flexShrink: 0, textAlign: 'right' },
  hangout: {
    minHeight: Math.max(72, tapTarget.regular),
    paddingVertical: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  answers: { gap: 10 },
});
