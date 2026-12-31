// Who wants to join your hangout (21.11), when it is full (21.12), and who is going (21.13). In the
// order they asked. Their page says more: the first name is all a row has.
import { Info, MessageSquare } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { HangoutPerson, HangoutRequests, Loaded } from '../../data';
import { PUSHES_WORK } from '../../lib/firstVersion';
import { borderWidth, colors, radii, space } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { PlacesTaken } from '../organiser/parts';
import { PeopleScreen, PeopleTop, StandsBox } from '../people/parts';
import { SavedLine } from '../states';
import { Button, Heading, Text, useLargeText } from '../ui';
import { peopleText, PersonRow, RowAction, SectionHead, styles as parts } from './parts';

export function RequestsView({
  loaded,
  requests,
  when,
  busy,
  error,
  onBack,
  onPerson,
  onAnswer,
  onRemove,
  onChange,
  onChat,
}: {
  loaded: Loaded<unknown>;
  requests: HangoutRequests;
  /** "Sun 1 Nov, 5 pm"; null while the hangout is read. */
  when: string | null;
  busy: boolean;
  error: string | null;
  onBack: () => void;
  /** `asked`: their page then has Accept and Decline. */
  onPerson: (id: string, asked: boolean) => void;
  onAnswer: (id: string, accept: boolean) => void;
  onRemove: (person: HangoutPerson) => void;
  onChange: () => void;
  /** Null until somebody is going. */
  onChat: (() => void) | null;
}) {
  const large = useLargeText();
  const { waiting, guests, people, going, full, status } = requests;
  const coming = status === 'coming';
  // One that is on now takes requests until it ends.
  const taking = coming || (requests.now && status === 'on');
  const none = waiting.length === 0;
  // An answer needs the list as it is now.
  const old = loaded.status === 'ready' && loaded.asOf !== undefined;
  return (
    <PeopleScreen
      testID="hangout-requests-page"
      gap={styles.page.gap}
      top={<PeopleTop title="Your hangout" onBack={onBack} />}
      bottom={error ? <ErrorLine text={error} testID="requests-error" /> : undefined}
    >
      <SavedLine loaded={loaded} what="requests" />
      <View style={styles.head}>
        <Heading accessibilityRole="header">Who wants to join</Heading>
        <Text variant="small" color="textMuted" tabular>
          {[requests.title, when].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <View testID="requests-count">
        <PlacesTaken going={going} capacity={people} />
      </View>

      {full && !none ? (
        <StandsBox
          icon={Info}
          title="Your hangout is full"
          text={
            coming
              ? 'To accept someone else, raise the number of people or wait for a place to open.'
              : 'You can accept someone else once a place opens.'
          }
          testID="requests-full"
        />
      ) : null}

      {none ? (
        <View style={styles.none} testID="requests-none">
          <Text weight="semibold">Nobody is waiting</Text>
          <Text variant="small" color="textMuted">
            {!taking
              ? requests.now
                ? 'This hangout is over.'
                : 'It has started. Requests that were still waiting have lapsed.'
              : PUSHES_WORK
                ? 'New requests show here, and you get a push for each one.'
                : 'New requests show here.'}
          </Text>
        </View>
      ) : (
        <View style={styles.waiting}>
          <SectionHead title="Waiting for you" right={peopleText(waiting.length)} />
          {waiting.map((person) => (
            <View key={person.id} style={styles.one}>
              <PersonRow person={person} onPress={() => onPerson(person.id, true)} />
              <View style={large ? styles.stacked : styles.answers}>
                <Button
                  variant="secondary"
                  size="compact"
                  label="Accept"
                  accessibilityLabel={`Accept ${person.name}`}
                  accessibilityHint={full ? 'Your hangout is full' : undefined}
                  disabled={full || busy || old}
                  onPress={() => onAnswer(person.id, true)}
                  style={large ? undefined : styles.half}
                  testID={`accept-${person.id}`}
                />
                <Button
                  variant="secondary"
                  size="compact"
                  label="Decline"
                  accessibilityLabel={`Decline ${person.name}`}
                  disabled={busy || old}
                  onPress={() => onAnswer(person.id, false)}
                  style={large ? undefined : styles.half}
                  testID={`decline-${person.id}`}
                />
              </View>
            </View>
          ))}
        </View>
      )}
      {full && !none && coming ? (
        <Button
          variant="secondary"
          size="compact"
          label="Change the number of people"
          onPress={onChange}
          testID="requests-change"
        />
      ) : null}

      {guests.length > 0 ? (
        <View testID="requests-guests">
          <SectionHead title="Going" right={peopleText(guests.length)} />
          <View style={parts.people}>
            {guests.map((person) => (
              <PersonRow
                key={person.id}
                person={person}
                onPress={() => onPerson(person.id, false)}
                right={
                  coming || status === 'on' ? (
                    <RowAction
                      label="Remove"
                      spoken={`Remove ${person.name}`}
                      disabled={busy || old}
                      onPress={() => onRemove(person)}
                      testID={`remove-${person.id}`}
                    />
                  ) : undefined
                }
              />
            ))}
          </View>
        </View>
      ) : null}
      {onChat && none ? (
        <Button
          variant="secondary"
          size="compact"
          icon={MessageSquare}
          label="Open chat"
          onPress={onChat}
          testID="requests-chat"
        />
      ) : null}
      {none ? null : (
        <Text variant="small" color="textMuted">
          {`${PUSHES_WORK ? 'They get a push either way. ' : ''}Tap a person to open their page. Phone numbers are never shared.`}
        </Text>
      )}
    </PeopleScreen>
  );
}

export const styles = StyleSheet.create({
  page: { gap: 18 },
  head: { gap: 6 },
  none: {
    padding: space[4],
    gap: space[1],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  waiting: {
    paddingTop: space[4],
    paddingHorizontal: space[4],
    paddingBottom: 2,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  one: {
    paddingVertical: 14,
    gap: space[3],
    borderTopWidth: borderWidth.hairline,
    borderTopColor: colors.line,
  },
  answers: { flexDirection: 'row', gap: 10 },
  stacked: { gap: 10 },
  half: { flex: 1, minWidth: 0 },
});
