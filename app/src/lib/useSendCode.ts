// The phone number field and Send code, as 6.2, 6.8 and 6.9 share them: checks the number, sends
// the code (or goes to the one sent less than a minute ago) and keeps the server's "not yet" for
// that number (6.3). Another number can be sent to straight away.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { useAuth } from './auth';
import { useSecondsLeft, type Wait } from './otp';
import { formatPkMobile, normalisePkMobile, pkMobileError } from './phone';
import { PREVIEW_PHONE, PREVIEW_WAIT_SECONDS, previewTooSoon } from './preview';
import { tripParams, type SignInTrip } from './signIn';

export function useSendCode(trip: SignInTrip) {
  const router = useRouter();
  const { preview } = useLocalSearchParams<{ preview?: string }>();
  const { sendCode, codeSentAt } = useAuth();
  const tooSoon = previewTooSoon(preview);

  const [value, setValue] = useState(() => (tooSoon ? formatPkMobile(PREVIEW_PHONE) : ''));
  const [error, setError] = useState<string | undefined>();
  const [sending, setSending] = useState(false);
  const [refused, setRefused] = useState<(Wait & { phone: string }) | null>(() =>
    tooSoon ? { phone: PREVIEW_PHONE, since: Date.now(), seconds: PREVIEW_WAIT_SECONDS } : null,
  );
  const left = useSecondsLeft(refused);
  const waiting = left > 0 && refused?.phone === normalisePkMobile(value);

  function openCodeScreen(phone: string, sentAt: number) {
    router.push({
      pathname: '/sign-in/code',
      params: { phone, sentAt: String(sentAt), ...tripParams(trip) },
    } as unknown as Href);
  }

  async function submit() {
    if (sending || waiting) return;
    const e164 = normalisePkMobile(value);
    if (!e164) {
      setError(pkMobileError(value));
      return;
    }
    setError(undefined);
    // A code went to this number less than a minute ago: go and type it in.
    const sentAt = codeSentAt(e164);
    if (sentAt !== null) {
      openCodeScreen(e164, sentAt);
      return;
    }
    setSending(true);
    const result = await sendCode(e164);
    setSending(false);
    if (!result.ok) {
      if (result.waitSeconds) {
        setRefused({ phone: e164, since: Date.now(), seconds: result.waitSeconds });
      } else {
        setError(result.message);
      }
      return;
    }
    openCodeScreen(e164, Date.now());
  }

  function change(text: string) {
    setValue(text);
    if (error) setError(undefined);
  }

  return { value, change, error, sending, waiting, left, submit, tooSoon };
}
