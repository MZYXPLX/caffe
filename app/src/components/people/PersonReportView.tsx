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
import { PHOTO_SHAPE } from '../../lib/photoCrop';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { Field, Input, Radio } from '../organiser/parts';
import { Button, FilterChip, Heading, Text } from '../ui';
import {
  firstNameOf,
  MessageScreen,
  Middle,
  PeopleScreen,
  PeopleTop,
  PhotoFill,
  RowsCard,
} from './parts';

/** What is sent: the photo's id, or null for the person. */
export type PersonReport = { photoId: string | null; reason: PersonReportReason; note: string };

export function PersonReportView({
  page,
  startPhoto = null,
  sending,
  error,
  onClose,
  onSend,
}: {
  page: OpenPage;
  /** A photo already picked, from 1, as the board draws it. */
  startPhoto?: number | null;
  sending: boolean;
  error: string | null;
  onClose: () => void;
  onSend: (report: PersonReport) => void;
}) {
  const { photos } = page;
  const [photoId, setPhotoId] = useState<string | null>(
    () => photos[(startPhoto ?? 0) - 1]?.id ?? null,
  );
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
            onPress={() => onSend({ photoId, reason, note: note.trim() })}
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

      {photos.length > 0 ? (
        <View>
          <Text variant="small" weight="semibold">
            What are you reporting
          </Text>
          <View style={styles.chips} accessibilityLabel="What are you reporting">
            <FilterChip
              label="This person"
              selected={photoId === null}
              onPress={() => setPhotoId(null)}
              testID="report-person"
            />
            <FilterChip
              label="A photo"
              selected={photoId !== null}
              onPress={() => setPhotoId((now) => now ?? photos[0]!.id)}
              testID="report-photo"
            />
          </View>
        </View>
      ) : null}

      {photoId !== null ? (
        <View style={styles.group}>
          <Text variant="small" weight="semibold">
            Which photo
          </Text>
          <View
            style={styles.photos}
            accessibilityRole="radiogroup"
            accessibilityLabel="Which photo"
          >
            {photos.map((photo, i) => {
              const on = photo.id === photoId;
              return (
                <Pressable
                  key={photo.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`Photo ${i + 1}`}
                  onPress={() => setPhotoId(photo.id)}
                  style={styles.photoTap}
                  testID={`which-photo-${i + 1}`}
                >
                  <View style={[styles.photo, on ? styles.photoOn : null]}>
                    {photo.uri ? (
                      <PhotoFill photo={photo} />
                    ) : (
                      <Text variant="label" color={on ? 'text' : 'textMuted'} tabular>
                        {String(i + 1)}
                      </Text>
                    )}
                  </View>
                </Pressable>
              );
            })}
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
  // Six fit on one line at 360 wide, each at least 48 wide with its gap.
  photos: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -space[1] },
  photoTap: {
    width: `${100 / 6}%`,
    minWidth: tapTarget.regular,
    minHeight: tapTarget.regular,
    padding: space[1],
  },
  photo: {
    width: '100%',
    aspectRatio: PHOTO_SHAPE,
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
