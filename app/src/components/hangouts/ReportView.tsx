// Report a hangout, or somebody met in it (21.19). A message is reported from the chat, and a photo
// from the person's page. The person it is about is never told who reported them.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { HANGOUT_REPORT_REASONS, type HangoutPerson, type PersonReportReason } from '../../data';
import { borderWidth, colors, space } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { PersonCircle } from '../friends/parts';
import { Radio } from '../organiser/parts';
import { PeopleScreen, PeopleTop, RowsCard } from '../people/parts';
import { Reasons, ReportNote, styles as reports } from '../people/PersonReportView';
import { Button, FilterChip, Heading, Text } from '../ui';

/** `personId` null: the hangout. */
export type HangoutReport = { personId: string | null; reason: PersonReportReason; note: string };
export type Reportable = Pick<HangoutPerson, 'id' | 'name' | 'initials' | 'photo'>;

export function HangoutReportView({
  title,
  starter,
  people,
  startPerson = null,
  yours,
  sending,
  error,
  onClose,
  onSend,
}: {
  title: string;
  /** Who started it; null when it is their own, or nobody is left to name. */
  starter: string | null;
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
  const [aboutPerson, setAboutPerson] = useState(yours || startPerson !== null);
  const [picked, setPicked] = useState(startPerson);
  // With one person to report there is nothing to pick.
  const personId = !aboutPerson ? null : people.length === 1 ? people[0]!.id : picked;
  const [reason, setReason] = useState<PersonReportReason>(HANGOUT_REPORT_REASONS[0]);
  const [note, setNote] = useState('');
  const about = aboutPerson ? people.find((p) => p.id === personId)?.name : starter;
  return (
    <PeopleScreen
      testID="hangout-report-page"
      top={<PeopleTop close title="Report" onBack={onClose} />}
      bottom={
        <View style={styles.bottom}>
          {error ? <ErrorLine text={error} testID="report-error" /> : null}
          <Button
            label={sending ? 'Sending' : 'Send report'}
            disabled={sending || (aboutPerson && personId === null)}
            onPress={() => onSend({ personId, reason, note: note.trim() })}
            testID="report-send"
          />
        </View>
      }
    >
      <View style={styles.head}>
        <Heading>What is wrong?</Heading>
        <Text variant="small" color="textMuted">
          {starter ? `${title}, started by ${starter}` : title}
        </Text>
      </View>
      <View>
        <Text variant="small" weight="semibold">
          What are you reporting
        </Text>
        {yours ? null : (
          <View style={reports.chips}>
            <FilterChip
              label="The hangout"
              selected={!aboutPerson}
              onPress={() => setAboutPerson(false)}
              testID="report-hangout"
            />
            {people.length > 0 ? (
              <FilterChip
                label="A person"
                selected={aboutPerson}
                onPress={() => setAboutPerson(true)}
                testID="report-person"
              />
            ) : null}
          </View>
        )}
        {aboutPerson ? (
          <RowsCard
            style={styles.people}
            accessibilityRole="radiogroup"
            accessibilityLabel="Which person"
          >
            {people.map((person, i) => (
              <Pressable
                key={person.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: personId === person.id }}
                accessibilityLabel={person.name}
                onPress={() => setPicked(person.id)}
                style={[styles.row, i > 0 ? styles.divider : null]}
                testID={`report-who-${person.id}`}
              >
                <PersonCircle person={person} />
                <Text style={styles.flex}>{person.name}</Text>
                <Radio on={personId === person.id} />
              </Pressable>
            ))}
          </RowsCard>
        ) : null}
        <Text variant="label" color="textMuted" style={styles.elsewhere}>
          For a message, hold it in the chat. For a photo, open the page it is on.
        </Text>
      </View>
      <Reasons reasons={HANGOUT_REPORT_REASONS} value={reason} onChange={setReason} />
      <ReportNote value={note} onChange={setNote} />
      <Text variant="small" color="textMuted">
        {about ? `${about} is not told who reported it.` : 'Nobody is told who reported it.'}
      </Text>
    </PeopleScreen>
  );
}

export const styles = StyleSheet.create({
  page: { gap: space[4] },
  flex: { flex: 1, minWidth: 0 },
  head: { gap: 6 },
  people: { marginTop: space[1] },
  elsewhere: { marginTop: space[2] },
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
