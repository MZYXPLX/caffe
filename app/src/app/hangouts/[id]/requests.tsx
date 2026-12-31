// Requests to join your hangout, and who is going (21.11 to 21.13).
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { NoHangout, SureSheet } from '../../../components/hangouts/parts';
import { whenText } from '../../../components/hangouts/onNow';
import { RequestsView, styles } from '../../../components/hangouts/RequestsView';
import { useHangoutAct, useToHangouts } from '../../../components/hangouts/useHangoutAct';
import { RequestsOutline } from '../../../components/outlines/hangouts';
import { PeopleTop } from '../../../components/people/parts';
import { signInHref } from '../../../components/SignInGate';
import {
  dataNow,
  hangoutsData,
  useAnswered,
  useHangoutPage,
  useHangoutRequests,
  type HangoutAnswer,
  type HangoutPerson,
  type HangoutRequests,
} from '../../../data';
import { useAuthIfAny } from '../../../lib/auth';
import { chatPath } from '../../../lib/chats';
import {
  changePath,
  HANGOUTS_PATH,
  NOT_AVAILABLE,
  NOT_WAITING,
  personPath,
  requestsPath,
} from '../../../lib/hangouts';

export default function RequestsScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const loaded = useHangoutRequests(id);
  const page = useHangoutPage(id);
  const signedOut = useAuthIfAny()?.status === 'signedOut';
  const { act, busy, error, setError } = useHangoutAct();
  const [removing, setRemoving] = useState<HangoutPerson | null>(null);
  const { requests, answered } = useAnswered(loaded.status === 'ready' ? loaded.data : null);
  const chatId = page.status === 'ready' ? page.data?.chatId : null;
  const toTab = useToHangouts();
  const back = () => (router.canGoBack() ? router.back() : router.replace(HANGOUTS_PATH as Href));

  if (!requests) {
    return (
      <NoHangout
        testID="hangout-requests-page"
        status={loaded.status}
        outline={<RequestsOutline />}
        gap={styles.page.gap}
        missing={NOT_AVAILABLE}
        onHangouts={toTab}
        top={<PeopleTop title="Your hangout" onBack={back} />}
        onSignIn={signedOut ? () => router.push(signInHref(requestsPath(id))) : undefined}
        signInText="Sign in to answer the requests."
      />
    );
  }
  /** They took it back, or left, a moment before. */
  const gone = ({ reason }: Extract<HangoutAnswer<unknown>, { ok: false }>) => {
    if (reason !== 'not_found') return false;
    setError(NOT_WAITING);
    return true;
  };
  return (
    <>
      <RequestsView
        loaded={loaded}
        requests={requests}
        when={page.status === 'ready' && page.data ? whenText(page.data, dataNow()) : null}
        busy={busy}
        error={removing ? null : error}
        onBack={back}
        onPerson={(person, asked) => router.push(personPath(person, id, asked) as Href)}
        onAnswer={(person, accept) =>
          void act(() => hangoutsData().answer(id, person, accept), answered, gone)
        }
        onRemove={(person) => {
          setError(null);
          setRemoving(person);
        }}
        onChange={() => router.push(changePath(id) as Href)}
        onChat={chatId && requests.going > 0 ? () => router.push(chatPath(chatId) as Href) : null}
      />
      <SureSheet
        visible={removing !== null}
        testID="remove-guest"
        title={`Remove ${removing?.name ?? 'them'}?`}
        body={`${removing?.name ?? 'They'} is out of the hangout and its chat, does not see the place any more, and cannot ask again.`}
        yes={`Remove ${removing?.name ?? ''}`.trim()}
        no="Keep them"
        busy={busy}
        error={error}
        onYes={() =>
          void act(
            () => hangoutsData().remove(id, removing!.id),
            (after: HangoutRequests) => {
              answered(after);
              setRemoving(null);
            },
          )
        }
        onNo={() => {
          setError(null);
          setRemoving(null);
        }}
      />
    </>
  );
}
