// Marking by hand (11.7): opened from the scanner, from the event's page, and from the notice that some guests
// were not scanned. Back leads to where the host came from.
import { useState } from 'react';

import { PageMessage } from '../../../../../components/communities/parts';
import { doorTimes } from '../../../../../components/door/copy';
import { MarkView } from '../../../../../components/door/MarkView';
import {
  NOT_ORGANISER,
  useOrganiserRoute,
} from '../../../../../components/organiser/useOrganiserRoute';
import { MarkOutline } from '../../../../../components/outlines/door';
import { useDoor, useDoorCount } from '../../../../../data';

export default function MarkGuestsScreen() {
  const { view, now, params, router, eventPage } = useOrganiserRoute<{ eventId: string }>();
  const { eventId } = params;
  const event = view?.events.find((e) => e.id === eventId);
  const back = () => (router.canGoBack() ? router.back() : eventPage(eventId));
  // The names come and go with the hours in which people can be marked: at those times it is read again.
  const early = event !== undefined && now < doorTimes(event).opens;
  return <Guests key={`${eventId} ${early}`} eventId={eventId} now={now} onBack={back} />;
}

function Guests({ eventId, now, onBack }: { eventId: string; now: number; onBack: () => void }) {
  const loaded = useDoor(eventId);
  // `useDoor` asks for it.
  const counted = useDoorCount(eventId, false);
  const [out, setOut] = useState(false);
  const door = loaded.status === 'ready' && !out ? loaded.data : null;
  if (!door) {
    return (
      <PageMessage
        testID="mark-guests"
        outline={<MarkOutline />}
        status={loaded.status}
        missing={NOT_ORGANISER}
        onBack={onBack}
      />
    );
  }
  return (
    <MarkView
      door={door}
      now={now}
      counted={counted}
      onBack={onBack}
      onNotHost={() => setOut(true)}
    />
  );
}
