// Announcement posted (13.4): See it on the page goes back to the community page (13.1); Delete
// takes it off the page. A push already sent cannot be called back.
import { useState } from 'react';

import { AnnouncementPostedView } from '../../../components/organiser/AnnounceViews';
import { refusalText } from '../../../components/organiser/copy';
import { useOrganiserRoute } from '../../../components/organiser/useOrganiserRoute';
import { communitiesData, useCommunityPushes } from '../../../data';

export default function AnnouncementPostedScreen() {
  const { params, back } = useOrganiserRoute<{ id?: string; counts?: string }>();
  const pushes = useCommunityPushes();
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <AnnouncementPostedView
      deleting={deleting}
      deleted={deleted}
      error={error}
      pushes={pushes}
      counts={params.counts !== '0'}
      onClose={() => back('page')}
      onSeePage={() => back('page')}
      onDelete={async () => {
        if (!params.id) return;
        setDeleting(true);
        setError(null);
        try {
          const result = await communitiesData().deleteAnnouncement(params.id);
          if (result.ok) setDeleted(true);
          else setError(refusalText(result.reason));
        } finally {
          setDeleting(false);
        }
      }}
    />
  );
}
