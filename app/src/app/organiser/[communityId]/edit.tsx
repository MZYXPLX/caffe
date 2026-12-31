// Edit the page (13.2). Saved, it shows at once on the community page (13.1), which is under it.
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';

import { PageMessage } from '../../../components/communities/parts';
import { refusalText } from '../../../components/organiser/copy';
import {
  EditPageView,
  type EditedPage,
  type PickedPicture,
} from '../../../components/organiser/EditPageView';
import { NOT_ORGANISER, useOrganiserRoute } from '../../../components/organiser/useOrganiserRoute';
import { EditPageOutline } from '../../../components/outlines/organiser';
import {
  communitiesData,
  readMarksAgain,
  useCommunityPage,
  useCommunityRequest,
  type PageInput,
} from '../../../data';
import { cropPhoto } from '../../../lib/cropPhoto';
import { openedOnce } from '../../../lib/overTheApp';
import { middleOf, SQUARE } from '../../../lib/photoCrop';
import { smallPhoto } from '../../../lib/smallPhoto';

/** The phone's own photo picker: no storage permission is needed for it. */
const pickImage = openedOnce(async (square: boolean): Promise<PickedPicture | null> => {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: square,
    aspect: square ? [1, 1] : undefined,
    quality: 1,
  });
  const picked = result.canceled ? undefined : result.assets[0];
  return picked ? { uri: picked.uri, width: picked.width, height: picked.height } : null;
}, null);

/** A mark is 72 at its largest: sharp on any phone, and small to load. */
const MARK_PX = 512;

/**
 * The new pictures as they are sent: small, a mark square, and without where and when they were taken.
 * One after the other, so that six large photos are not in the phone's memory at once.
 */
async function readyToSend({ photos, mark, ...page }: EditedPage): Promise<PageInput> {
  if (communitiesData().invented) return { ...page, photos, mark };
  const made: PageInput['photos'] = photos && [];
  for (const photo of photos ?? []) {
    const isNew = !photo.path && photo.uri;
    made!.push(isNew ? { ...photo, bytes: (await smallPhoto(photo.uri!)).bytes } : photo);
  }
  const square = mark && (await cropPhoto(mark.uri, middleOf(mark, SQUARE), SQUARE, MARK_PX));
  return {
    ...page,
    photos: made,
    mark: mark && { uri: mark.uri, bytes: square?.bytes ?? undefined },
  };
}

export default function EditPageScreen() {
  const { view, loaded, communityId, back } = useOrganiserRoute();
  const page = useCommunityPage(communityId);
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
        outline={<EditPageOutline />}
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
      invented={communitiesData().invented}
      aboutDraft={request?.communityId === communityId ? request?.about : undefined}
      pickImage={pickImage}
      onClose={() => back('page')}
      onSave={async (input) => {
        setSaving(true);
        setError(null);
        try {
          const ready = await readyToSend(input).catch(() => null);
          if (!ready) return setError(refusalText('not_a_picture'));
          const result = await communitiesData().editPage(view.community.id, ready);
          if (!result.ok) {
            return setError(result.reason === 'whatsapp' ? 'whatsapp' : refusalText(result.reason));
          }
          if (input.mark !== undefined) readMarksAgain();
          back('page');
        } finally {
          setSaving(false);
        }
      }}
    />
  );
}
