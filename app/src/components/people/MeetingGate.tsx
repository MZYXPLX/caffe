// What comes before a first hangout, photo or message (D117): the terms, where accepting
// confirms 18 or over, in the look of the step before a first review, and the photo nudge, asked once
// (7.28). `run` goes straight on when there is nothing left to ask. For hangouts: call
// `run(start, { nudge: true })` and draw `sheets` on the screen.
import { useRouter, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { peopleData, type MeetingAccess, type PhotoPile } from '../../data';
import { failedText } from '../../lib/connection';
import { keepPicked, pickPhoto } from '../../lib/pickPhoto';
import { space } from '../../theme';
import { AskSheet } from '../communities/parts';
import { ErrorLine } from '../ErrorLine';
import { LegalLine } from '../LegalLine';
import { Body, Button } from '../ui';

const RULES = [
  'Be yourself: your own name and your own photos.',
  'No insults, threats or pressure, and never ask anyone for money.',
  'Meet somewhere public the first time.',
  'The Commotion team can remove a photo, or stop someone who breaks these rules.',
] as const;

export function MeetingTermsSheet({
  visible,
  sending = false,
  error = null,
  onAccept,
  onClose,
}: {
  visible: boolean;
  sending?: boolean;
  error?: string | null;
  onAccept: () => void;
  onClose: () => void;
}) {
  return (
    <AskSheet
      visible={visible}
      title="Before you meet people"
      onClose={onClose}
      testID="meeting-terms"
    >
      <View style={styles.stack}>
        {RULES.map((rule) => (
          <Body key={rule}>{rule}</Body>
        ))}
      </View>
      <LegalLine doing="accepting" />
      {error ? <ErrorLine text={error} testID="meeting-terms-error" /> : null}
      <View style={styles.stack}>
        <Button
          label={sending ? 'Saving' : 'Accept'}
          disabled={sending}
          onPress={onAccept}
          testID="meeting-terms-accept"
        />
        <Button
          variant="secondary"
          label="Not now"
          onPress={onClose}
          testID="meeting-terms-not-now"
        />
      </View>
    </AskSheet>
  );
}

export function PhotoNudgeSheet({
  visible,
  onAdd,
  onClose,
}: {
  visible: boolean;
  onAdd: () => void;
  onClose: () => void;
}) {
  return (
    <AskSheet
      visible={visible}
      title="Add a photo so people can recognise you"
      onClose={onClose}
      testID="photo-nudge"
    >
      <Body small>
        People decide whether to meet from your page. A photo of your face helps them find you at
        the café.
      </Body>
      <View style={styles.answers}>
        <Button label="Add a photo" onPress={onAdd} testID="nudge-add" />
        <Button
          variant="secondary"
          size="compact"
          label="Not now"
          onPress={onClose}
          testID="nudge-not-now"
        />
      </View>
    </AskSheet>
  );
}

type From = 'edit' | 'page' | 'nudge';
type Step = 'terms' | 'nudge' | 'suspended' | null;
type Asked = { access: MeetingAccess; then: () => void; nudge: boolean };

const NOT_CHECKED = 'Could not open this. Check your connection and try again.';

export function useMeetingGate(start: Step = null): {
  run: (then: () => void, options?: { nudge?: boolean }) => void;
  /**
   * Tapped Add a photo: the phone's picker, then 7.26. `from` says where it goes back to, `pile` the
   * one that is picked there. Without it that is the first with room.
   */
  addPhoto: (from: From, pile?: PhotoPile) => void;
  error: string | null;
  sheets: ReactNode;
} {
  const router = useRouter();
  const [step, setStep] = useState<Step>(start);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const goOn = ({ access, then, nudge }: Asked, accepted: boolean) => {
    if (access.suspended !== null) return setStep('suspended');
    if (access.terms && !accepted) return setStep('terms');
    if (nudge && access.askPhoto) {
      // Shown once, whichever button is tapped. If this does not get through it may show again.
      void peopleData()
        .photoAsked()
        .catch(() => {});
      return setStep('nudge');
    }
    setStep(null);
    then();
  };

  const run = (then: () => void, { nudge = false }: { nudge?: boolean } = {}) => {
    setError(null);
    peopleData()
      .access()
      .then(
        (access) => {
          if (!access) return setError(NOT_CHECKED);
          const now = { access, then, nudge };
          setAsked(now);
          goOn(now, false);
        },
        () => setError(NOT_CHECKED),
      );
  };

  const pick = async (from: From, pile?: PhotoPile) => {
    try {
      const photo = await pickPhoto();
      if (!photo) return;
      keepPicked(photo);
      router.push(`/profile/page/photo?from=${from}${pile ? `&pile=${pile}` : ''}` as Href);
    } catch {
      setError('Could not open your photos. Try again.');
    }
  };
  const addPhoto = (from: From, pile?: PhotoPile) => run(() => void pick(from, pile));

  const accept = async () => {
    setSending(true);
    setError(null);
    // The board has no request behind it: it asks for the version now.
    const access =
      asked?.access ??
      (await peopleData()
        .access()
        .catch(() => null));
    const done = access?.terms
      ? await peopleData()
          .acceptTerms(access.terms)
          .catch(() => null)
      : null;
    setSending(false);
    if (!done?.ok) return setError(failedText('Could not save. Try again.'));
    if (asked) goOn(asked, true);
    else setStep(null);
  };
  const close = () => setStep(null);

  return {
    run,
    addPhoto,
    error: step === 'terms' ? null : error,
    sheets: (
      <>
        <MeetingTermsSheet
          visible={step === 'terms'}
          sending={sending}
          error={error}
          onAccept={() => void accept()}
          onClose={close}
        />
        <PhotoNudgeSheet
          visible={step === 'nudge'}
          onAdd={() => {
            close();
            addPhoto('nudge');
          }}
          onClose={() => {
            close();
            asked?.then();
          }}
        />
        <AskSheet
          visible={step === 'suspended'}
          title="You cannot do this now"
          onClose={close}
          testID="meeting-suspended"
        >
          <Body>
            The Commotion team has stopped your hangouts, photos and messages. This is why:
          </Body>
          <Body>{asked?.access.suspended ?? ''}</Body>
          <Button variant="secondary" size="compact" label="Close" onPress={close} />
        </AskSheet>
      </>
    ),
  };
}

const styles = StyleSheet.create({
  stack: { gap: space[3] },
  answers: { gap: 10 },
});
