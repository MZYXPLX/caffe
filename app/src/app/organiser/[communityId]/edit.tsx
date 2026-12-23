// Edit the page (13.2). Saved, it shows at once on the community page (13.1), which is under it.
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';

import { PageMessage } from '../../../components/communities/parts';
import { refusalText } from '../../../components/organiser/copy';
import { EditPageView } from '../../../components/organiser/EditPageView';
import { NOT_ORGANISER, useOrganiserRoute } from '../../../components/organiser/useOrganiserRoute';
import { EditPageOutline } from '../../../components/outlines/organiser';
import {
  communitiesData,
  useCommunityPage,
  useCommunityRequest,
  useWholeCommunities,
} from '../../../data';

/** The phone's own photo picker: no storage permission is needed for it. */
async function pickImage(square: boolean): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: square,
    aspect: square ? [1, 1] : undefined,
    quality: 0.8,
  });
  return result.canceled ? null : (result.assets[0]?.uri ?? null);
}

export default function EditPageScreen() {
  const { view, loaded, communityId, back } = useOrganiserRoute();
  const page = useCommunityPage(communityId);
  const whole = useWholeCommunities();
  // Just approved: the About from the request waits here as a draft (13.13).
  const noAbout = page.status === 'ready' && page.data?.community.about === '';
  const asked = useCommunityRequest(noAbout);
  const request = asked.status === 'ready' ? asked.data : null;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!view || page.status !== 'ready' || !page.data || (noAbout && asked.status === 'loading')) {
    return (
      <PageMessage
        testID="edit-page"
        close
        title="Edit page"
        outline={<EditPageOutline uploads={whole} />}
        status={
          loaded.status !== 'ready'
            ? loaded.status
            : noAbout && asked.status === 'loading'
              ? 'loading'
              : page.status
        }
        missing={NOT_ORGANISER}
        onBack={() => back('page')}
      />
    );
  }
  return (
    <EditPageView
      view={view}
      organisers={page.data.organisers}
      saving={saving}
      error={error}
      uploads={whole}
      aboutDraft={request?.communityId === communityId ? request?.about : undefined}
      pickImage={pickImage}
      onClose={() => back('page')}
      onSave={async (input) => {
        setSaving(true);
        setError(null);
        try {
          const result = await communitiesData().editPage(view.community.id, input);
          if (!result.ok) {
            return setError(result.reason === 'whatsapp' ? 'whatsapp' : refusalText(result.reason));
          }
          back('page');
        } finally {
          setSaving(false);
        }
      }}
    />
  );
}
