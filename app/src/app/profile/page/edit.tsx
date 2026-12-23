// Edit your page (7.23). Every change shows at once and saves by itself (lib/pageChanges).
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { EditPageView } from '../../../components/people/EditPageView';
import { useMeetingGate } from '../../../components/people/MeetingGate';
import { PeopleScreen, PeopleTop } from '../../../components/people/parts';
import { SignInGate } from '../../../components/SignInGate';
import { ReadFailed } from '../../../components/states';
import { peopleData, useMyPage, type PagePhoto } from '../../../data';
import {
  addPagePhoto,
  changePage,
  offerUndo,
  usePageChanges,
  type PageChange,
} from '../../../lib/pageChanges';
import { pageRefusal } from '../../../lib/pageRefusal';
import { EditYourPageOutline } from '../../../components/outlines/people';
import { space } from '../../../theme';

export default function EditPageScreen() {
  const router = useRouter();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile/page' as Href));
  const loaded = useMyPage();
  const { page, waiting, upload, undo } = usePageChanges(
    loaded.status === 'ready' ? loaded.data : null,
  );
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

  const removePhoto = (photo: PagePhoto, at: number) => {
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
  const placeOf = (ids: string[], id: string) => {
    const at = ids.indexOf(id);
    return at < 0 ? ids.length : at;
  };

  return (
    <>
      <EditPageView
        page={page}
        upload={upload}
        waiting={waiting}
        undo={undo}
        error={error ?? gate.error}
        onBack={back}
        onAddPhoto={() => gate.addPhoto('edit')}
        onRetryPhoto={() => upload && void addPagePhoto(upload.photo)}
        onRemovePhoto={removePhoto}
        onOrder={(ids) =>
          void save({
            apply: (now) => ({
              ...now,
              photos: [...now.photos].sort((a, b) => placeOf(ids, a.id) - placeOf(ids, b.id)),
            }),
            write: () => peopleData().orderPhotos(ids),
          })
        }
        onPrompt={({ key }) => router.push(`/profile/page/answer?prompt=${key}` as Href)}
        onAddPrompt={() => router.push('/profile/page/prompt' as Href)}
        onArea={() => router.dismissTo('/profile' as Href)}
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
