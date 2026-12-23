// Approve people (13.10 to 13.12): Approve, or Waitlist once the event is full, or Decline. Each
// answer is written at once and the person gets a push. With nobody waiting, Share the event.
import { useState } from 'react';
import { Share } from 'react-native';

import { PageMessage } from '../../../../../components/communities/parts';
import { ApproveView } from '../../../../../components/organiser/ApproveView';
import { refusalText } from '../../../../../components/organiser/copy';
import {
  NOT_ORGANISER,
  useOrganiserRoute,
} from '../../../../../components/organiser/useOrganiserRoute';
import { communitiesData, useJoinRequests, useCommunityPushes } from '../../../../../data';
import { ApproveOutline } from '../../../../../components/outlines/organiser';

export default function ApproveScreen() {
  const { view, loaded, params, back } = useOrganiserRoute<{ eventId: string }>();
  const requests = useJoinRequests(params.eventId);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The first version sends no pushes and has no invite links, whatever the source can do.
  const pushes = useCommunityPushes();
  const event = view?.events.find((e) => e.id === params.eventId) ?? null;
  const people = requests.status === 'ready' ? requests.data : null;

  if (!view || !event || !people) {
    return (
      <PageMessage
        testID="approve-people"
        title="Your events"
        outline={<ApproveOutline />}
        status={loaded.status === 'ready' ? requests.status : loaded.status}
        missing={view ? 'This event is not one of yours any more.' : NOT_ORGANISER}
        onBack={() => back()}
      />
    );
  }
  return (
    <ApproveView
      event={event}
      requests={people}
      busy={busy}
      error={error}
      pushes={pushes}
      onBack={() => back()}
      onShare={() =>
        void Share.share({
          message: `${event.title}, ${view.community.name} at ${event.cafe.name}. On Commotion.`,
        })
      }
      onAnswer={async (person, answer) => {
        setBusy(person.userId);
        setError(null);
        try {
          const result = await communitiesData().answerJoin(event.id, person.userId, answer);
          if (!result.ok) setError(refusalText(result.reason));
        } finally {
          setBusy(null);
        }
      }}
    />
  );
}
