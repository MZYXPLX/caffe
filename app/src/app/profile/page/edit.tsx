// Edit your page (7.23). Every change shows at once and saves by itself (lib/pageChanges).
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { EditYourPageOutline } from '../../../components/outlines/people';
import { EditPageView } from '../../../components/people/EditPageView';
import { useMeetingGate } from '../../../components/people/MeetingGate';
import { PeopleScreen, PeopleTop } from '../../../components/people/parts';
import { SignInGate } from '../../../components/SignInGate';
import { ReadFailed } from '../../../components/states';
import {
  peopleData,
  useMyPage,
  useOwnPage,
  useVerification,
  type PagePhoto,
  type PhotoPiles,
} from '../../../data';
import {
  addPagePhoto,
  changePage,
  offerUndo,
  usePageChanges,
  type PageChange,
} from '../../../lib/pageChanges';
import { pageRefusal } from '../../../lib/pageRefusal';
import { CHANGE_PICTURE } from '../../../lib/verify/gate';
import { space } from '../../../theme';

/** The photos in their new piles. One that came or went in the meantime keeps its own place. */
function arranged(photos: PagePhoto[], piles: PhotoPiles): PagePhoto[] {
  const placed = (['coffee', 'activities'] as const).flatMap((pile) =>
    piles[pile].flatMap((id) => {
      const photo = photos.find((p) => p.id === id);
      return photo ? [{ ...photo, pile }] : [];
    }),
  );
  return [...placed, ...photos.filter((photo) => !placed.some((p) => p.id === photo.id))];
}

export default function EditPageScreen() {
  const router = useRouter();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile/page' as Href));
  const loaded = useMyPage();
  const { page, waiting, upload, undo } = usePageChanges(
    loaded.status === 'ready' ? loaded.data : null,
  );
  // Others read the larger area ("Gulberg"), which only the page itself knows.
  const own = useOwnPage();
  const seen = own.status === 'ready' && own.data?.state === 'open' ? own.data : null;
  const checked = useVerification();
  const gate = useMeetingGate();
  const [error, setError] = useState<string | null>(null);

  if (!page) {
    return (
      <PeopleScreen
        testID="edit-page"
        gap={space[6]}
        top={<PeopleTop title="Edit your page" onBack={back} />}
      >
        <SignInGate
          title="Sign in to change your page"
          next="/profile/page/edit"
          outline={<EditYourPageOutline />}
        >
          {loaded.status === 'loading' ? (
            <EditYourPageOutline />
          ) : (
            <ReadFailed needs="Your page needs" />
          )}
        </SignInGate>
      </PeopleScreen>
    );
  }

  const save = async (change: PageChange) => {
    setError(null);
    const done = await changePage(change);
    if (done !== 'waiting' && !done.ok) {
      offerUndo(null);
      setError(pageRefusal(done.reason));
    }
  };

  const removePhoto = (photo: PagePhoto) => {
    const at = page.photos.findIndex((p) => p.id === photo.id);
    offerUndo({
      text: 'Photo removed',
      change: {
        apply: (now) =>
          now.photos.some((p) => p.id === photo.id)
            ? now
            : { ...now, photos: [...now.photos.slice(0, at), photo, ...now.photos.slice(at)] },
        write: () => peopleData().restorePhoto(photo.id),
      },
    });
    void save({
      apply: (now) => ({ ...now, photos: now.photos.filter((p) => p.id !== photo.id) }),
      write: () => peopleData().removePhoto(photo.id),
    });
  };

  return (
    <>
      <EditPageView
        page={page}
        shownArea={[seen?.area, seen?.city].filter(Boolean).join(', ') || null}
        pictureWaits={
          // Never from a saved copy: only an answer of now says that something waits.
          checked.status === 'ready' &&
          checked.asOf === undefined &&
          checked.data?.state === 'waiting'
        }
        upload={upload}
        waiting={waiting}
        undo={undo}
        error={error ?? gate.error}
        onBack={back}
        onPicture={() => router.push(CHANGE_PICTURE)}
        onAddPhoto={(pile) => gate.addPhoto('edit', pile)}
        onRetryPhoto={() => upload && void addPagePhoto(upload.photo, upload.pile)}
        onRemovePhoto={removePhoto}
        onArrange={(piles) =>
          void save({
            apply: (now) => ({ ...now, photos: arranged(now.photos, piles) }),
            write: () => peopleData().arrangePhotos(piles),
          })
        }
        onPrompt={({ key }) => router.push(`/profile/page/answer?prompt=${key}` as Href)}
        onAddPrompt={() => router.push('/profile/page/prompt' as Href)}
        onArea={() => router.push('/profile' as Href)}
        onCommunity={(id) => router.push(`/communities/${id}/settings` as Href)}
        onAudience={(audience) =>
          void save({
            apply: (now) => ({ ...now, audience }),
            write: () => peopleData().setAudience(audience),
          })
        }
        onUndo={() => {
          if (undo) void save(undo.change);
          offerUndo(null);
        }}
        onUndoOver={() => offerUndo(null)}
      />
      {gate.sheets}
    </>
  );
}
