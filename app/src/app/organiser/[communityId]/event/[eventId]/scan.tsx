// The host's scanner (11.4): opened from the event's page and from the notice that tickets can be scanned.
// Closing it always leads to the event's page.
import { useCallback } from 'react';

import { PageMessage } from '../../../../../components/communities/parts';
import { DoorScanner, ScannerOffline } from '../../../../../components/door/DoorScanner';
import { stateAt } from '../../../../../components/organiser/copy';
import {
  NOT_ORGANISER,
  useOrganiserRoute,
} from '../../../../../components/organiser/useOrganiserRoute';
import { ScannerLoading } from '../../../../../components/outlines/door';
import { doorData, useDoorCount } from '../../../../../data';
import { getAppEnv } from '../../../../../lib/appEnv';
import { useOnline } from '../../../../../lib/connection';

/** Not asked at a café that said no, or that nobody has answered for yet. */
const HAS_DOOR = ['confirmed', 'cancelled', 'done'];

export default function ScanTicketsScreen() {
  const { view, loaded, now, params, go, eventPage } = useOrganiserRoute<{
    eventId: string;
    /** Boards: the camera not allowed yet, refused for good, or the frame drawn on a phone that has none. */
    camera?: 'ask' | 'refused' | 'drawn';
    /** Boards: a ticket by its label, as if the camera had read it. */
    read?: string;
  }>();
  const { eventId } = params;
  const count = useDoorCount(eventId, view !== null);
  const simulated = doorData().simulatedCodes;
  const inTest = getAppEnv() !== 'prod' && simulated !== undefined;
  const codes = useCallback(() => simulated?.(eventId) ?? [], [simulated, eventId]);
  const event = view?.events.find((e) => e.id === eventId) ?? null;

  const online = useOnline();

  if (loaded.status === 'loading') return <ScannerLoading onClose={() => eventPage(eventId)} />;
  if (loaded.status === 'error' && !online) {
    return <ScannerOffline onClose={() => eventPage(eventId)} />;
  }
  if (!view || !event || !HAS_DOOR.includes(stateAt(event, now))) {
    return (
      <PageMessage
        testID="door-scanner"
        close
        outline={null}
        status={loaded.status}
        missing={
          view
            ? event
              ? 'Tickets can be scanned once the event is on.'
              : 'This event is not one of yours any more.'
            : NOT_ORGANISER
        }
        onBack={() => eventPage(eventId)}
      />
    );
  }
  return (
    <DoorScanner
      key={eventId}
      event={event}
      now={now}
      count={count}
      camera={params.camera ?? false}
      codes={inTest ? codes : undefined}
      first={inTest ? params.read : undefined}
      onClose={() => eventPage(eventId)}
      onMark={() => go('/organiser/[communityId]/event/[eventId]/mark', { eventId })}
      onProof={(first) =>
        go('/organiser/[communityId]/event/[eventId]/payments', { eventId, first })
      }
    />
  );
}
