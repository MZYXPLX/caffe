// Propose an event (13.5). `from` fills it in from a declined or lapsed event (13.6); `title`,
// `description` and `note` fill those in, as the board draws it. Sent, it shows as waiting in Your
// events, and the café sees it on the counter phone (17.1) and in Manage café (14.3).
import { useState } from 'react';

import { PageMessage } from '../../../components/communities/parts';
import { refusalText } from '../../../components/organiser/copy';
import { ProposeEventView } from '../../../components/organiser/ProposeEventView';
import { NOT_ORGANISER, useOrganiserRoute } from '../../../components/organiser/useOrganiserRoute';
import { keepPrice } from '../../../components/payments/keptPrice';
import { ProposeEventOutline } from '../../../components/outlines/organiser';
import {
  communitiesData,
  paymentsData,
  useCommunityPage,
  useCommunityPushes,
  useMayCharge,
} from '../../../data';
import { needsVerification, useVerifyGate } from '../../../lib/verify/gate';
import { ENOUGH_FOR_TODAY } from '../../../lib/dayLimit';

export default function ProposeEventScreen() {
  const { view, loaded, now, params, communityId, swap, back } = useOrganiserRoute<{
    from?: string;
    title?: string;
    description?: string;
    note?: string;
    paid?: string;
  }>();
  const page = useCommunityPage(communityId);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The first version sends no pushes and has no invite links, whatever the source can do.
  const pushes = useCommunityPushes();
  const verify = useVerifyGate();
  const may = useMayCharge();

  if (!view || page.status !== 'ready') {
    return (
      <PageMessage
        testID="propose-event"
        outline={<ProposeEventOutline />}
        status={loaded.status === 'ready' ? page.status : loaded.status}
        missing={NOT_ORGANISER}
        onBack={() => back()}
      />
    );
  }
  const theirs = page.data ? page.data.meetsAt.map((m) => m.cafe.id) : [];
  return (
    <ProposeEventView
      view={view}
      theirCafes={theirs}
      now={now}
      draft={{
        title: params.title,
        description: params.description,
        note: params.note,
        from: view.events.find((e) => e.id === params.from) ?? null,
        paid: params.paid === '1',
      }}
      sending={sending || verify.checking}
      error={error ?? verify.error}
      pushes={pushes}
      mayCharge={may.status === 'ready' && may.data}
      onBack={() => back()}
      // Verified first, and then it goes out as it was written: the form stays open underneath.
      onSend={(input, cafeName, price) => {
        const send = async () => {
          setSending(true);
          setError(null);
          try {
            const result = await communitiesData().propose(input);
            if (needsVerification(result)) return verify.open(() => void send());
            if (!result.ok)
              return setError(
                result.reason === 'day'
                  ? ENOUGH_FOR_TODAY
                  : refusalText(result.reason, { cafe: cafeName }),
              );
            // The price goes on the event the café was just asked for. If that fails, the event stands
            // and its price is asked for again on its own screen.
            const [eventId] = result.eventIds;
            const priced =
              price && eventId
                ? await paymentsData()
                    .setPrice(eventId, price, input.repeat !== 'none')
                    .catch(() => ({ ok: false as const, reason: 'not_saved' }))
                : null;
            if (price && eventId && priced && !priced.ok) {
              keepPrice(eventId, price);
              return swap('/organiser/[communityId]/event/[eventId]/price', {
                eventId,
                failed: priced.reason,
              });
            }
            swap('/organiser/[communityId]');
          } finally {
            setSending(false);
          }
        };
        void verify.run(() => void send());
      }}
    />
  );
}
