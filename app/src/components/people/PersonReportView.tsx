// Report a person or a photo (7.20), then Report sent (7.21). The person is never told who
// reported them. The team answers within 24 hours (D117; the board still says 3 days).
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  PAGE_LIMITS,
  PERSON_REPORT_REASONS,
  type OpenPage,
  type PersonReportReason,
} from '../../data';
import { borderWidth, colors, POLAROID_SHAPE, radii, space, tapTarget } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { Field, Input, Radio } from '../organiser/parts';
import { Button, FilterChip, Heading, Text } from '../ui';
import { firstNameOf, MessageScreen, Middle, PeopleScreen, PeopleTop, RowsCard } from './parts';
import { PILES } from './PersonPageView';
import { FramePhoto } from './Polaroid';

/** What it is about: the person, their profile picture, or one of their photos by its id. */
export type ReportAbout = 'person' | 'picture' | { photoId: string };
export type PersonReport = { about: ReportAbout; reason: PersonReportReason; note: string };

export function PersonReportView({
  page,
  startPhoto = null,
  sending,
  error,
  onClose,
  onSend,
}: {
  page: OpenPage;
  /** The photo it was opened from (7.34): already picked. */
  startPhoto?: string | null;
  sending: boolean;
  error: string | null;
  onClose: () => void;
  onSend: (report: PersonReport) => void;
}) {
  const { photos, picture } = page;
  const [about, setAbout] = useState<ReportAbout>(() =>
    photos.some((photo) => photo.id === startPhoto) ? { photoId: startPhoto! } : 'person',
  );
  const [first] = photos;
  const aPhoto: ReportAbout | null = picture ? 'picture' : first ? { photoId: first.id } : null;
  const [reason, setReason] = useState<PersonReportReason>(PERSON_REPORT_REASONS[0]);
  const [note, setNote] = useState('');

  return (
    <PeopleScreen
      testID="person-report"
      top={<PeopleTop close title="Report" onBack={onClose} />}
      bottom={
        <View style={styles.bottom}>
          {error ? <ErrorLine text={error} testID="report-error" /> : null}
          <Button
            label={sending ? 'Sending' : 'Send report'}
            disabled={sending}
            onPress={() => onSend({ about, reason, note: note.trim() })}
            testID="report-send"
          />
        </View>
      }
    >
      <View style={styles.head}>
        <Heading>What is wrong?</Heading>
        <Text variant="small" color="textMuted">
          {page.name}
        </Text>
      </View>

      {aPhoto ? (
        <View>
          <Text variant="small" weight="semibold">
            What are you reporting
          </Text>
          <View style={styles.chips} accessibilityLabel="What are you reporting">
            <FilterChip
              label="This person"
              selected={about === 'person'}
              onPress={() => setAbout('person')}
              testID="report-person"
            />
            <FilterChip
              label="A photo"
              selected={about !== 'person'}
              onPress={() => setAbout((now) => (now === 'person' ? aPhoto : now))}
              testID="report-photo"
            />
          </View>
        </View>
      ) : null}

      {about !== 'person' ? (
        <View style={styles.group}>
          <Text variant="small" weight="semibold">
            Which photo
          </Text>
          <View
            style={styles.which}
            accessibilityRole="radiogroup"
            accessibilityLabel="Which photo"
          >
            {picture ? (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: about === 'picture' }}
                accessibilityLabel="Profile picture"
                onPress={() => setAbout('picture')}
                style={[styles.picture, about === 'picture' ? styles.photoOn : null]}
                testID="which-picture"
              >
                <Text variant="label" color={about === 'picture' ? 'text' : 'textMuted'}>
                  Profile picture
                </Text>
              </Pressable>
            ) : null}
            <View style={styles.piles}>
              {PILES.map(({ key, name }) => {
                const inPile = photos.filter((photo) => photo.pile === key);
                if (inPile.length === 0) return null;
                return (
                  <View key={key} style={styles.pile}>
                    <Text variant="label" color="textMuted">
                      {name}
                    </Text>
                    <View style={styles.photos}>
                      {inPile.map((photo, i) => {
                        const on = typeof about === 'object' && about.photoId === photo.id;
                        return (
                          <Pressable
                            key={photo.id}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: on }}
                            accessibilityLabel={`${name} photo ${i + 1}`}
                            onPress={() => setAbout({ photoId: photo.id })}
                            style={[styles.photo, on ? styles.photoOn : null]}
                            testID={`which-photo-${key}-${i + 1}`}
                          >
                            {photo.uri ? (
                              <FramePhoto photo={photo} />
                            ) : (
                              <Text variant="label" color={on ? 'text' : 'textMuted'} tabular>
                                {String(i + 1)}
                              </Text>
                            )}
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        </View>
      ) : null}

      <Reasons value={reason} onChange={setReason} />
      <ReportNote value={note} onChange={setNote} />
      <Text variant="small" color="textMuted">
        {`${firstNameOf(page.name)} is not told who reported it.`}
      </Text>
    </PeopleScreen>
  );
}

/** Why: one of the five, or those of them a screen gives. */
export function Reasons({
  reasons = PERSON_REPORT_REASONS,
  value,
  onChange,
}: {
  reasons?: readonly PersonReportReason[];
  value: PersonReportReason;
  onChange: (reason: PersonReportReason) => void;
}) {
  return (
    <RowsCard accessibilityRole="radiogroup" accessibilityLabel="Reason" style={styles.reasons}>
      {reasons.map((one, i) => (
        <Pressable
          key={one}
          accessibilityRole="radio"
          accessibilityState={{ checked: one === value }}
          accessibilityLabel={one}
          onPress={() => onChange(one)}
          style={[styles.reason, i > 0 ? styles.divider : null]}
          testID={`reason-${i}`}
        >
          <Text style={styles.flex}>{one}</Text>
          <Radio on={one === value} />
        </Pressable>
      ))}
    </RowsCard>
  );
}

export const ReportNote = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (note: string) => void;
}) => (
  <Field label="Anything to add (optional)">
    <Input
      value={value}
      onChange={onChange}
      label="Anything to add, optional"
      placeholder="For the Commotion team only"
      max={PAGE_LIMITS.reportNote}
      lines={2}
      testID="report-note"
    />
  </Field>
);

/** `name` null: nobody to hide. */
export function PersonReportSentView({
  name,
  hiding,
  error,
  onDone,
  onHide,
  done = 'Done',
}: {
  name: string | null;
  /** What the main button says: where it goes back to. */
  done?: string;
  hiding: boolean;
  error: string | null;
  onDone: () => void;
  onHide: () => void;
}) {
  return (
    <MessageScreen
      testID="person-report-sent"
      top={<PeopleTop close onBack={onDone} />}
      bottom={
        <View style={styles.bottom}>
          {error ? <ErrorLine text={error} testID="hide-error" /> : null}
          <Button label={done} onPress={onDone} testID="report-done" />
          {name ? (
            <Button
              variant="secondary"
              size="compact"
              label={`Hide everything from ${firstNameOf(name)}`}
              disabled={hiding}
              onPress={onHide}
              testID="report-hide"
            />
          ) : null}
        </View>
      }
    >
      <Middle icon={Check} title="Thank you for telling us">
        The Commotion team will look at it within 24 hours.
      </Middle>
    </MessageScreen>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  head: { gap: 6 },
  group: { gap: space[2] },
  bottom: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  which: { gap: 10 },
  picture: {
    alignSelf: 'flex-start',
    minHeight: tapTarget.regular,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: radii.chip,
    borderWidth: borderWidth.strong,
    borderColor: colors.surfaceInner,
    backgroundColor: colors.surfaceInner,
  },
  // The two piles stand side by side where both fit, three of 48 each.
  piles: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 10 },
  pile: { flexGrow: 1, flexBasis: 3 * tapTarget.regular + 2 * 6, gap: space[1] },
  photos: { flexDirection: 'row', gap: 6 },
  photo: {
    flex: 1,
    minWidth: tapTarget.regular,
    maxWidth: 72,
    aspectRatio: POLAROID_SHAPE,
    borderRadius: radii.chip,
    borderWidth: borderWidth.strong,
    borderColor: colors.surfaceInner,
    backgroundColor: colors.surfaceInner,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoOn: { borderColor: colors.text },
  reasons: { paddingVertical: 0 },
  reason: {
    minHeight: 56,
    paddingVertical: space[2],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  divider: { borderTopWidth: borderWidth.hairline, borderTopColor: colors.line },
});
