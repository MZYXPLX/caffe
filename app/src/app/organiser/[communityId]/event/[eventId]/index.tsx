// Manage one event (13.7), with Cancel event (13.9) over it: `cancel=1` opens it at once, as on the
// board. Cancelling goes back to Your events; the people going get a push from the data layer.
import { useState } from 'react';
import { Share } from 'react-native';

import { PageMessage } from '../../../../../components/communities/parts';
import { doorTimes } from '../../../../../components/door/copy';
import { refusalText } from '../../../../../components/organiser/copy';
import {
  ManageEventView,
  PastEventView,
} from '../../../../../components/organiser/ManageEventView';
import {
  NOT_ORGANISER,
  useOrganiserRoute,
} from '../../../../../components/organiser/useOrganiserRoute';
import { ManageEventOutline } from '../../../../../components/outlines/organiser';
import { rupees, waitingText } from '../../../../../components/payments/copy';
import {
  communitiesData,
  useCommunityPushes,
  useDoor,
  useDoorCount,
  useEventPayments,
  useMayCharge,
} from '../../../../../data';
import { readAgain } from '../../../../../data/useData';
import { needsCafe } from '../../../../../components/organiser/OrganiserEventsView';
import { failedText } from '../../../../../lib/connection';
import { useVerifyGate } from '../../../../../lib/verify/gate';

export default function ManageEventScreen() {
  const { view, loaded, now, params, go, swap, back, events } = useOrganiserRoute<{
    eventId: string;
    cancel?: string;
  }>();
  const [asking, setAsking] = useState(params.cancel === '1');
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const verify = useVerifyGate();
  const pushes = useCommunityPushes();
  const event = view?.events.find((e) => e.id === params.eventId) ?? null;
  const door = event && !event.verification ? doorTimes(event) : null;
  const count = useDoorCount(
    params.eventId,
    door !== null &&
      (event?.state === 'confirmed' || event?.state === 'done') &&
      now >= door.opens &&
      now < door.marksUntil,
  );
  // The list drops an event a day after its end, when the number of those who came is final.
  const past = useDoor(view && !event ? params.eventId : undefined);
  const loadedPayments = useEventPayments(params.eventId);
  const may = useMayCharge();
  const payments = loadedPayments.status === 'ready' ? loadedPayments.data : null;
  const terms = payments?.terms ?? null;
  const mayPrice = may.status === 'ready' && may.data && payments !== null;
  const paid = (payments?.payments ?? []).filter(
    (p) => p.ended === null && (p.state === 'sent' || p.state === 'received'),
  ).length;

  if (view && !event && past.status === 'ready' && past.data) {
    return (
      <PastEventView
        door={past.data}
        onBack={() => back()}
        onEventPage={() => go('/communities/event/[id]', { id: params.eventId })}
      />
    );
  }
  if (!view || !event) {
    return (
      <PageMessage
        testID="manage-event"
        title="Your events"
        outline={<ManageEventOutline />}
        status={view ? past.status : loaded.status}
        missing={view ? 'This event is not one of yours any more.' : NOT_ORGANISER}
        onBack={() => back()}
      />
    );
  }
  const eventId = event.id;
  return (
    <ManageEventView
      event={event}
      now={now}
      count={count}
      community={view.community.name}
      pushes={pushes}
      inviteLink={view.inviteLink ?? null}
      price={terms ? `${rupees(terms.rs)} for a place` : mayPrice ? 'Free' : null}
      paymentsWait={payments !== null && payments.counts.waiting + payments.counts.refundsOwed > 0}
      payments={
        terms || (payments && payments.payments.length > 0)
          ? (waitingText(payments!.counts.waiting, payments!.counts.refundsOwed) ??
            'Nothing waits for you')
          : null
      }
      paid={paid}
      again={needsCafe(event, view.events, now)}
      onAgain={() => go('/organiser/[communityId]/post', { from: eventId })}
      onPrice={() => go('/organiser/[communityId]/event/[eventId]/price', { eventId })}
      onPayments={() => go('/organiser/[communityId]/event/[eventId]/payments', { eventId })}
      showCancel={asking}
      cancelling={cancelling}
      error={error}
      onBack={() => back()}
      onVerify={() => void verify.run(readAgain)}
      onScan={() => go('/organiser/[communityId]/event/[eventId]/scan', { eventId })}
      onMark={() => go('/organiser/[communityId]/event/[eventId]/mark', { eventId })}
      onChange={() => go('/organiser/[communityId]/event/[eventId]/change', { eventId })}
      onRequests={() => go('/organiser/[communityId]/event/[eventId]/requests', { eventId })}
      onAnnounce={() => go('/organiser/[communityId]/announce', { eventId })}
      onEventPage={() => go('/communities/event/[id]', { id: eventId })}
      onShareQr={() =>
        void Share.share({
          message: `Join ${view.community.name} on Commotion: ${view.inviteLink}`,
        })
      }
      onCancelOpen={() => {
        setError(null);
        setAsking(true);
      }}
      onCancelClose={() => setAsking(false)}
      onCancel={async (reason, scope) => {
        setCancelling(true);
        setError(null);
        try {
          const result = await communitiesData().cancelEvent(eventId, reason, scope);
          if (!result.ok) return setError(refusalText(result.reason));
          setAsking(false);
          // Who paid and must be refunded comes next.
          if (paid > 0) {
            return swap('/organiser/[communityId]/event/[eventId]/payments', { eventId });
          }
          events();
        } catch {
          setError(failedText('It was not cancelled. Try again.'));
        } finally {
          setCancelling(false);
        }
      }}
    />
  );
}
