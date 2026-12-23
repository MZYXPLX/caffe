// Propose an event (13.5). `from` fills it in from a declined or lapsed event (13.6); `title`,
// `description` and `note` fill those in, as the board draws it. Sent, it shows as waiting in Your
// events, and the café sees it on the counter phone (17.1) and in Manage café (14.3).
import { useState } from 'react';

import { PageMessage } from '../../../components/communities/parts';
import { refusalText } from '../../../components/organiser/copy';
import { ProposeEventView } from '../../../components/organiser/ProposeEventView';
import { NOT_ORGANISER, useOrganiserRoute } from '../../../components/organiser/useOrganiserRoute';
import { ProposeEventOutline } from '../../../components/outlines/organiser';
import { communitiesData, useCommunityPage, useCommunityPushes } from '../../../data';

export default function ProposeEventScreen() {
  const { view, loaded, now, params, communityId, swap, back } = useOrganiserRoute<{
    from?: string;
    title?: string;
    description?: string;
    note?: string;
  }>();
  const page = useCommunityPage(communityId);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The first version sends no pushes and has no invite links, whatever the source can do.
  const pushes = useCommunityPushes();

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
      }}
      sending={sending}
      error={error}
      pushes={pushes}
      onBack={() => back()}
      onSend={async (input, cafeName) => {
        setSending(true);
        setError(null);
        try {
          const result = await communitiesData().propose(input);
          if (!result.ok) return setError(refusalText(result.reason, { cafe: cafeName }));
          swap('/organiser/[communityId]');
        } finally {
          setSending(false);
        }
      }}
    />
  );
}
