// One hangout (21.6, 21.7, 21.9, 21.10), and the sheets that ask before leaving it (21.18) and before
// cancelling it (21.17). A notice and a link open it too, also while signed out.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { HangoutView } from '../../../components/hangouts/HangoutView';
import { NoHangout, SureSheet } from '../../../components/hangouts/parts';
import { useHangoutAct, useToHangouts } from '../../../components/hangouts/useHangoutAct';
import { HangoutFooterOutline, HangoutOutline } from '../../../components/outlines/hangouts';
import { PeopleTop } from '../../../components/people/parts';
import { signInHref } from '../../../components/SignInGate';
import { dataNow, hangoutsData, useHangoutPage, useVerification } from '../../../data';
import { useAuthIfAny } from '../../../lib/auth';
import { chatPath } from '../../../lib/chats';
import { openWalkingDirections } from '../../../lib/directions';
import {
  changePath,
  hangoutPath,
  HANGOUTS_PATH,
  NOT_AVAILABLE,
  personPath,
  reportPath,
  requestsPath,
} from '../../../lib/hangouts';
import { VERIFY } from '../../../lib/verify/gate';

type Sheet = 'leave' | 'cancel' | null;
const nothing = () => {};

export default function HangoutScreen() {
  const router = useRouter();
  const { id, one, ask } = useLocalSearchParams<{
    id: string;
    /** Start a hangout was tapped: this one is still to come. */
    one?: string;
    /** From the chat: opens with the question whether to leave. */
    ask?: 'leave' | 'cancel';
  }>();
  const loaded = useHangoutPage(id);
  const mine = useVerification();
  const signedOut = useAuthIfAny()?.status === 'signedOut';
  const toTab = useToHangouts();
  const { act, busy, error, setError, first, sheets } = useHangoutAct();
  const [sheet, setSheet] = useState<Sheet>(ask ?? null);
  const page = loaded.status === 'ready' ? loaded.data : null;
  const back = () => (router.canGoBack() ? router.back() : router.replace(HANGOUTS_PATH as Href));

  if (!page) {
    return (
      <NoHangout
        testID="hangout"
        status={loaded.status}
        outline={<HangoutOutline />}
        foot={<HangoutFooterOutline />}
        missing={NOT_AVAILABLE}
        top={<PeopleTop onBack={back} />}
        onSignIn={signedOut ? () => router.push(signInHref(hangoutPath(id))) : undefined}
        signInText="Sign in to see this hangout."
      />
    );
  }

  const open = (next: Sheet) => {
    setError(null);
    setSheet(next);
  };
  const leaving = sheet === 'leave' && page.mine === 'going';
  const cancelling = sheet === 'cancel' && page.mine === 'starter' && page.status === 'coming';
  const told = [
    page.going ? 'everyone going' : null,
    page.waiting ? 'everyone waiting for an answer' : null,
  ].filter(Boolean);
  return (
    <>
      <HangoutView
        loaded={loaded}
        page={page}
        now={dataNow()}
        check={mine.status === 'ready' ? (mine.data?.state ?? null) : null}
        one={one !== undefined && page.mine === 'starter' && page.status === 'coming'}
        busy={busy}
        error={leaving || cancelling ? null : error}
        onBack={back}
        onReport={() => router.push(reportPath(id) as Href)}
        onPerson={(person) => router.push(personPath(person, id) as Href)}
        onVerify={() => router.push(VERIFY)}
        onAsk={() => first(() => void act(() => hangoutsData().ask(id), nothing))}
        onWithdraw={() => void act(() => hangoutsData().withdraw(id), nothing)}
        onLeave={() => open('leave')}
        onChat={() => router.push(chatPath(page.chatId!) as Href)}
        onRoute={() => {
          if (page.place?.kind !== 'cafe') return;
          void openWalkingDirections(page.place.cafe).then(
            (opened) => !opened && setError('Google Maps did not open. Try again.'),
          );
        }}
        onRequests={() => router.push(requestsPath(id) as Href)}
        onChange={() => router.push(changePath(id) as Href)}
        onCancel={() => open('cancel')}
      />
      <SureSheet
        visible={leaving}
        testID="leave-hangout"
        title="Leave this hangout?"
        body={`You are out of the chat, and you do not see the place any more. ${
          page.starter?.name ?? 'The starter'
        } is told. You can ask to join again.`}
        yes="Leave"
        no="Stay"
        busy={busy}
        error={error}
        onYes={() => void act(() => hangoutsData().leave(id), toTab)}
        onNo={() => open(null)}
      />
      <SureSheet
        visible={cancelling}
        testID="cancel-hangout"
        title="Cancel your hangout?"
        body={`${
          told.length > 0
            ? `We tell ${told.join(' and ')}, and the chat closes.`
            : 'Nobody is going yet, so nobody is told.'
        } You cannot undo this, but you can start a new one straight away.`}
        yes="Cancel hangout"
        no="Keep it"
        busy={busy}
        error={error}
        onYes={() => void act(() => hangoutsData().cancel(id), toTab)}
        onNo={() => open(null)}
      />
      {sheets}
    </>
  );
}
