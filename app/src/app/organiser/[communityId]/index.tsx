// Your events (13.6): an event opens Manage one event (13.7), the line about people waiting opens Approve
// people (13.10), and "Pick another café" the form with all of a declined or lapsed one filled in (13.5).
import { PageMessage } from '../../../components/communities/parts';
import { OrganiserEventsView } from '../../../components/organiser/OrganiserEventsView';
import { NOT_ORGANISER, useOrganiserRoute } from '../../../components/organiser/useOrganiserRoute';
import { OrganiserEventsOutline } from '../../../components/outlines/organiser';
import { usePaymentsWaiting } from '../../../data';

export default function OrganiserEventsScreen() {
  const { view, loaded, now, go, back } = useOrganiserRoute();
  const waiting = usePaymentsWaiting();
  if (!view) {
    return (
      <PageMessage
        testID="organiser-events"
        outline={<OrganiserEventsOutline />}
        status={loaded.status}
        missing={NOT_ORGANISER}
        onBack={() => back('page')}
      />
    );
  }
  return (
    <OrganiserEventsView
      view={view}
      now={now}
      waiting={waiting ?? []}
      onBack={() => back('page')}
      onPost={() => go('/organiser/[communityId]/post')}
      onEvent={(event, tap) => {
        if (tap === 'again') go('/organiser/[communityId]/post', { from: event.id });
        else if (tap === 'payments') {
          go('/organiser/[communityId]/event/[eventId]/payments', { eventId: event.id });
        } else if (tap === 'page') go('/communities/event/[id]', { id: event.id });
        else if (tap === 'requests') {
          go('/organiser/[communityId]/event/[eventId]/requests', { eventId: event.id });
        } else go('/organiser/[communityId]/event/[eventId]', { eventId: event.id });
      }}
    />
  );
}
