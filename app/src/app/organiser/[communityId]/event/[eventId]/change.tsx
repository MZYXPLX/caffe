// Change an event (13.8). Save or Send goes back to Manage one event (13.7): places and description
// have changed there at once, and a new time or café shows as waiting on the café.
import { useState } from 'react';

import { PageMessage } from '../../../../../components/communities/parts';
import { VerifyFirst } from '../../../../../components/organiser/VerifyFirst';
import { ChangeEventView } from '../../../../../components/organiser/ChangeEventView';
import { refusalText } from '../../../../../components/organiser/copy';
import { cafeOrder } from '../../../../../components/organiser/ProposeEventView';
import {
  NOT_ORGANISER,
  useOrganiserRoute,
} from '../../../../../components/organiser/useOrganiserRoute';
import { ChangeEventOutline } from '../../../../../components/outlines/organiser';
import { communitiesData, useCommunityPage, useCommunityPushes } from '../../../../../data';
import { readAgain } from '../../../../../data/useData';
import { useVerifyGate } from '../../../../../lib/verify/gate';
import { ENOUGH_FOR_TODAY } from '../../../../../lib/dayLimit';

export default function ChangeEventScreen() {
  const { view, loaded, now, params, communityId, back } = useOrganiserRoute<{
    eventId: string;
    startsAt?: string;
    endsAt?: string;
  }>();
  const page = useCommunityPage(communityId);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The first version sends no pushes and has no invite links, whatever the source can do.
  const pushes = useCommunityPushes();
  const verify = useVerifyGate();
  const event = view?.events.find((e) => e.id === params.eventId) ?? null;

  if (!view || !event) {
    return (
      <PageMessage
        testID="change-event"
        close
        title="Change details"
        outline={<ChangeEventOutline />}
        status={loaded.status}
        missing={view ? 'This event is not one of yours any more.' : NOT_ORGANISER}
        onBack={() => back()}
      />
    );
  }
  if (event.verification) {
    return (
      <VerifyFirst
        testID="change-event"
        title={event.title}
        onBack={() => back()}
        verify={verify}
        onVerified={readAgain}
      />
    );
  }
  const theirs =
    page.status === 'ready' && page.data ? page.data.meetsAt.map((m) => m.cafe.id) : [];
  const initial =
    params.startsAt && params.endsAt
      ? { start: Number(params.startsAt), end: Number(params.endsAt) }
      : null;
  return (
    <ChangeEventView
      community={view.community}
      event={event}
      cafes={cafeOrder(view.cafes, [event.cafe.id, ...theirs])}
      now={now}
      initial={initial}
      sending={sending}
      error={error}
      pushes={pushes}
      onClose={() => back()}
      onSave={async (edit, sendsTo) => {
        setSending(true);
        setError(null);
        try {
          const result = await communitiesData().change(event.id, edit);
          if (!result.ok) {
            return setError(
              result.reason === 'day'
                ? ENOUGH_FOR_TODAY
                : refusalText(result.reason, {
                    cafe: sendsTo ?? event.cafe.name,
                    going: event.going,
                  }),
            );
          }
          back();
        } finally {
          setSending(false);
        }
      }}
    />
  );
}
