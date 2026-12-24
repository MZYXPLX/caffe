// Change a hangout of your own, until it starts (21.16). Only what changed is sent.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { PageMessage } from '../../../components/communities/parts';
import {
  HangoutFormView,
  whenFields,
  type HangoutFields,
} from '../../../components/hangouts/FormView';
import { useHangoutAct } from '../../../components/hangouts/useHangoutAct';
import { HangoutFormOutline } from '../../../components/outlines/hangouts';
import { signInHref } from '../../../components/SignInGate';
import {
  dataNow,
  hangoutsData,
  useHangoutPage,
  useRankedCafes,
  useVerification,
  type HangoutChanges,
  type HangoutPage,
  type HangoutRefusal,
  type ListScope,
} from '../../../data';
import { useAuthIfAny } from '../../../lib/auth';
import {
  changePath,
  hangoutArea,
  hangoutPath,
  NOT_AVAILABLE,
  refusalText,
} from '../../../lib/hangouts';

const CITY: ListScope = { kind: 'city' };

/** The form as the hangout is now. */
export function fieldsOf(page: HangoutPage): HangoutFields {
  const { place } = page;
  return {
    title: page.title,
    ...whenFields(page.startsAt!),
    people: page.people!,
    womenOnly: page.womenOnly,
    place: place && {
      draft: null,
      name: place.kind === 'cafe' ? place.cafe.name : place.name,
      area: hangoutArea(page),
    },
  };
}

export default function ChangeHangoutScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const loaded = useHangoutPage(id);
  const cafes = useRankedCafes(CITY);
  const mine = useVerification();
  const signedOut = useAuthIfAny()?.status === 'signedOut';
  const { act, busy, error, sheets } = useHangoutAct('Could not save. Try again.');
  const [refused, setRefused] = useState<{ reason: HangoutRefusal; text: string } | null>(null);
  const back = () => (router.canGoBack() ? router.back() : router.replace(hangoutPath(id) as Href));

  const page = loaded.status === 'ready' ? loaded.data : null;
  const yours = page?.mine === 'starter' && page.status === 'coming' && page.startsAt !== null;
  if (!page || !yours || mine.status === 'loading') {
    return (
      <PageMessage
        testID="hangout-form"
        title="Change hangout"
        close
        status={loaded.status === 'ready' && yours ? 'loading' : loaded.status}
        outline={<HangoutFormOutline change />}
        missing={page?.mine === 'starter' ? 'It cannot be changed any more.' : NOT_AVAILABLE}
        onBack={back}
        onSignIn={signedOut ? () => router.push(signInHref(changePath(id))) : undefined}
        signInText="Sign in to change your hangout."
      />
    );
  }
  const check = mine.status === 'ready' ? mine.data : null;
  return (
    <>
      <HangoutFormView
        change
        start={fieldsOf(page)}
        cafes={cafes}
        women={check?.verified === true && check.saysWoman === true}
        going={page.going ?? 0}
        names={page.guests.map((p) => p.name)}
        now={dataNow().getTime()}
        sending={busy}
        refused={refused}
        error={error}
        onClose={back}
        onSend={(draft) => {
          const { title, startsAt, people, womenOnly, place } = draft;
          const changes: HangoutChanges = {
            ...(title === page.title ? {} : { title }),
            ...(Date.parse(startsAt) === Date.parse(page.startsAt!) ? {} : { startsAt }),
            ...(people === page.people ? {} : { people }),
            ...(womenOnly === page.womenOnly ? {} : { womenOnly }),
            ...(place ? { place } : {}),
          };
          if (Object.keys(changes).length === 0) return back();
          setRefused(null);
          void act(
            () => hangoutsData().change(id, changes),
            back,
            ({ reason, until }) => {
              setRefused({ reason, text: refusalText(reason, until, dataNow()) });
              return true;
            },
          );
        }}
      />
      {sheets}
    </>
  );
}
