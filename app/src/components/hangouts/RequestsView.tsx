// Who asked to join your hangout (21.11), when it is full (21.12), and who is going (21.13). In the
// order they asked. Their page says more: the first name is all a row has.
import { StyleSheet, View } from 'react-native';

import type { HangoutPerson, HangoutRequests, Loaded } from '../../data';
import { colors, radii, space } from '../../theme';
import { SectionTitle } from '../communities/parts';
import { ErrorLine } from '../ErrorLine';
import { PeopleScreen, PeopleTop, RowsCard } from '../people/parts';
import { SavedLine } from '../states';
import { Body, Button, Text, useLargeText } from '../ui';
import { PersonRow } from './parts';

export function RequestsView({
  loaded,
  requests,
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
  // An answer needs the list as it is now.
  const old = loaded.status === 'ready' && loaded.asOf !== undefined;
  return (
    <PeopleScreen
      testID="hangout-requests-page"
      gap={space[5]}
      top={<PeopleTop title="Requests" onBack={onBack} />}
      bottom={error ? <ErrorLine text={error} testID="requests-error" /> : undefined}
    >
      <SavedLine loaded={loaded} what="requests" />
      <View style={styles.head}>
        <Text weight="semibold">{requests.title}</Text>
        <Text variant="small" color="textMuted" tabular testID="requests-count">
          {`${going} of ${people} going`}
        </Text>
      </View>

      {full && waiting.length > 0 ? (
        <View style={styles.full} testID="requests-full">
          <Text>Your hangout is full. You can still answer no, or make room for more people.</Text>
          <Button
            variant="secondary"
            size="compact"
            label="Change the number of people"
            onPress={onChange}
            testID="requests-change"
          />
        </View>
      ) : null}

      {waiting.length > 0 ? (
        waiting.map((person) => (
          <RowsCard key={person.id}>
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
          </RowsCard>
        ))
      ) : (
        <Body color="textMuted" testID="requests-none">
          {coming
            ? 'Nobody is waiting for an answer.'
            : 'It has started. Requests that were still waiting have lapsed.'}
        </Body>
      )}

      {guests.length > 0 ? (
        <View testID="requests-guests">
          <SectionTitle>Going</SectionTitle>
          <RowsCard>
            {guests.map((person, i) => (
              <PersonRow
                key={person.id}
                person={person}
                divider={i > 0}
                onPress={() => onPerson(person.id, false)}
                right={
                  status === 'coming' || status === 'on' ? (
                    <Button
                      variant="quiet"
                      label="Remove"
                      accessibilityLabel={`Remove ${person.name}`}
                      disabled={busy || old}
                      onPress={() => onRemove(person)}
                      testID={`remove-${person.id}`}
                    />
                  ) : undefined
                }
              />
            ))}
          </RowsCard>
        </View>
      ) : null}
      {onChat && waiting.length === 0 ? (
        <Button variant="secondary" label="Open chat" onPress={onChat} testID="requests-chat" />
      ) : null}
    </PeopleScreen>
  );
}

export const styles = StyleSheet.create({
  head: { gap: 2 },
  full: {
    padding: space[4],
    gap: space[3],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  answers: { flexDirection: 'row', gap: 10, paddingBottom: space[3] },
  stacked: { gap: 10, paddingBottom: space[3] },
  half: { flex: 1, minWidth: 0 },
});
