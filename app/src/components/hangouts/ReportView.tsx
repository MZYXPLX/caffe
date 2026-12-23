// Report a hangout, or somebody met in it (21.19). A message is reported from the chat, and a photo
// from the person's page. Nobody is told who reported them.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { PERSON_REPORT_REASONS, type HangoutPerson, type PersonReportReason } from '../../data';
import { borderWidth, colors, space } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { PersonCircle } from '../friends/parts';
import { Radio } from '../organiser/parts';
import { PeopleScreen, PeopleTop, RowsCard } from '../people/parts';
import { Reasons, ReportNote } from '../people/PersonReportView';
import { Button, Heading, Text } from '../ui';

/** `personId` null: the hangout. */
export type HangoutReport = { personId: string | null; reason: PersonReportReason; note: string };
export type Reportable = Pick<HangoutPerson, 'id' | 'name' | 'initials' | 'photo'>;

/** All but the one about a photo. */
const REASONS = PERSON_REPORT_REASONS.slice(1);

export function HangoutReportView({
  title,
  people,
  startPerson = null,
  yours,
  sending,
  error,
  onClose,
  onSend,
}: {
  title: string;
  /** Who can be reported from here. */
  people: Reportable[];
  startPerson?: string | null;
  /** Their own hangout: only the people in it can be reported. */
  yours: boolean;
  sending: boolean;
  error: string | null;
  onClose: () => void;
  onSend: (report: HangoutReport) => void;
}) {
  const [personId, setPersonId] = useState(startPerson ?? (yours ? (people[0]?.id ?? null) : null));
  const [reason, setReason] = useState<PersonReportReason>(REASONS[0]!);
  const [note, setNote] = useState('');
  const what = (id: string | null, label: string, i: number, person?: Reportable) => (
    <Pressable
      key={id ?? 'hangout'}
      accessibilityRole="radio"
      accessibilityState={{ checked: personId === id }}
      accessibilityLabel={label}
      onPress={() => setPersonId(id)}
      style={[styles.row, i > 0 ? styles.divider : null]}
      testID={id ? `report-who-${id}` : 'report-hangout'}
    >
      {person ? <PersonCircle person={person} size={32} /> : null}
      <Text style={styles.flex}>{label}</Text>
      <Radio on={personId === id} />
    </Pressable>
  );
  return (
    <PeopleScreen
      testID="hangout-report-page"
      gap={space[5]}
      top={<PeopleTop close title="Report" onBack={onClose} />}
      bottom={
        <View style={styles.bottom}>
          {error ? <ErrorLine text={error} testID="report-error" /> : null}
          <Button
            label={sending ? 'Sending' : 'Send report'}
            disabled={sending || (yours && personId === null)}
            onPress={() => onSend({ personId, reason, note: note.trim() })}
            testID="report-send"
          />
        </View>
      }
    >
      <View style={styles.head}>
        <Heading>What is wrong?</Heading>
        <Text variant="small" color="textMuted">
          {title}
        </Text>
      </View>
      <View style={styles.group}>
        <Text variant="small" weight="semibold">
          What are you reporting
        </Text>
        <RowsCard accessibilityRole="radiogroup" accessibilityLabel="What are you reporting">
          {yours ? null : what(null, 'This hangout', 0)}
          {people.map((person, i) => what(person.id, person.name, yours ? i : i + 1, person))}
        </RowsCard>
        <Text variant="label" color="textMuted">
          For a message, hold it in the chat. For a photo, open the page it is on.
        </Text>
      </View>
      <Reasons reasons={REASONS} value={reason} onChange={setReason} />
      <ReportNote value={note} onChange={setNote} />
      <Text variant="small" color="textMuted">
        Nobody is told who reported it.
      </Text>
    </PeopleScreen>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  head: { gap: 6 },
  group: { gap: space[2] },
  bottom: { gap: 10 },
  row: {
    minHeight: 56,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
});
