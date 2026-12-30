// Add a photo (7.26): place it in the frame, then use it. On Edit your page it shows as a tile
// while it is sent; anywhere else this screen waits for it.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PeopleScreen, PeopleTop } from '../../../components/people/parts';
import { PhotoFrame } from '../../../components/people/PhotoFrame';
import { ErrorLine } from '../../../components/ErrorLine';
import { Button, Text } from '../../../components/ui';
import { PAGE_LIMITS, peopleData, useMyPage, type ReadyPhoto } from '../../../data';
import { cropPhoto } from '../../../lib/cropPhoto';
import { addPagePhoto } from '../../../lib/pageChanges';
import { pageRefusal } from '../../../lib/pageRefusal';
import { CENTRED, coverSize, cropOf, largeEnough, PHOTO_SHAPE } from '../../../lib/photoCrop';
import { keepPicked, pickedPhoto, pickPhoto, type PickedPhoto } from '../../../lib/pickPhoto';

/** The middle of the photo, when it was not moved. */
const middleOf = (photo: PickedPhoto) => {
  const frame = { width: PHOTO_SHAPE, height: 1 };
  return cropOf(CENTRED, coverSize(photo, frame), frame);
};

export default function AddPhotoScreen() {
  const router = useRouter();
  const { from = 'edit', sample } = useLocalSearchParams<{
    from?: 'edit' | 'page' | 'nudge';
    /** Boards: a marked placeholder in the frame. */
    sample?: string;
  }>();
  const [photo, setPhoto] = useState(pickedPhoto);
  const [crop, setCrop] = useState(() => (photo ? middleOf(photo) : null));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const small = photo !== null && !largeEnough(photo);
  const page = useMyPage();
  // The first pile with room.
  const coffees =
    page.status === 'ready' ? page.data?.photos.filter((p) => p.pile === 'coffee') : [];
  const pile = (coffees?.length ?? 0) < PAGE_LIMITS.pile ? 'coffee' : 'activities';

  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile/page' as Href));

  const pickAnother = async () => {
    setError(null);
    try {
      const next = await pickPhoto();
      if (!next) return;
      keepPicked(next);
      setPhoto(next);
      setCrop(middleOf(next));
    } catch {
      setError('Could not open your photos. Try again.');
    }
  };
  const use = async () => {
    setBusy(true);
    setError(null);
    let ready: ReadyPhoto;
    try {
      ready = photo && crop ? await cropPhoto(photo.uri, crop) : { uri: null, bytes: null };
    } catch {
      setBusy(false);
      return setError('This photo could not be read. Pick another.');
    }
    if (from === 'edit') {
      keepPicked(null);
      void addPagePhoto(ready, pile);
      return back();
    }
    const done = await peopleData()
      .addPhoto(ready, pile)
      .catch(() => null);
    setBusy(false);
    if (!done?.ok) {
      const reason = done?.reason ?? 'not_saved';
      return setError(reason === 'not_saved' ? 'Could not add. Try again' : pageRefusal(reason));
    }
    keepPicked(null);
    back();
  };

  return (
    <PeopleScreen
      testID="add-photo"
      top={<PeopleTop close title="Add a photo" onBack={back} />}
      bottom={
        <View style={styles.bottom}>
          {error ? <ErrorLine text={error} testID="photo-error" /> : null}
          {small ? <ErrorLine text="Pick a larger photo" testID="photo-small" /> : null}
          <Button
            label={busy ? 'Adding' : 'Use this photo'}
            disabled={busy || small || (photo === null && !sample)}
            onPress={() => void use()}
            testID="photo-use"
          />
          <Button
            variant="secondary"
            size="compact"
            label="Pick another"
            disabled={busy}
            onPress={() => void pickAnother()}
            testID="photo-another"
          />
        </View>
      }
    >
      <PhotoFrame photo={photo} onCrop={setCrop} />
      <Text variant="small" color="textMuted">
        Drag to move it and pinch to make it bigger. The frame is the shape people see.
      </Text>
      <Text>Your own photos only. The first should show your face.</Text>
    </PeopleScreen>
  );
}

const styles = StyleSheet.create({ bottom: { gap: 10 } });
