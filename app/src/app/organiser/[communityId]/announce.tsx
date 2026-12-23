// Write an announcement (13.3). `eventId` links it to one event (from Announce it, 13.7); `draft`
// is text already typed, as the board draws it. Posted, Announcement posted (13.4) takes its place.
import { useState } from 'react';

import { PageMessage } from '../../../components/communities/parts';
import { WriteAnnouncementView } from '../../../components/organiser/AnnounceViews';
import { refusalText } from '../../../components/organiser/copy';
import { NOT_ORGANISER, useOrganiserRoute } from '../../../components/organiser/useOrganiserRoute';
import { communitiesData, useCommunityPushes } from '../../../data';
import { AnnounceOutline } from '../../../components/outlines/organiser';

export default function WriteAnnouncementScreen() {
  const { view, loaded, now, params, swap, back } = useOrganiserRoute<{
    eventId?: string;
    draft?: string;
  }>();
  const pushes = useCommunityPushes();
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!view) {
    return (
      <PageMessage
        testID="write-announcement"
        close
        title="Announcement"
        outline={<AnnounceOutline />}
        status={loaded.status}
        missing={NOT_ORGANISER}
        onBack={() => back('page')}
      />
    );
  }
  return (
    <WriteAnnouncementView
      view={view}
      now={now}
      draft={params.draft ?? ''}
      eventId={params.eventId ?? null}
      posting={posting}
      error={error}
      pushes={pushes}
      onClose={() => back('page')}
      onPost={async (text, eventId, counts) => {
        setPosting(true);
        setError(null);
        try {
          const result = await communitiesData().announce(view.community.id, text, eventId);
          if (!result.ok) return setError(refusalText(result.reason));
          swap('/organiser/[communityId]/posted', {
            id: result.id,
            ...(counts ? {} : { counts: '0' }),
          });
        } finally {
          setPosting(false);
        }
      }}
    />
  );
}
