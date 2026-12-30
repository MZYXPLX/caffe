// Add a photo (7.26): place it in the frame, say which pile it goes in, then use it. On Edit your page it shows as a tile
// while it is sent; anywhere else this screen waits for it.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PeopleScreen, PeopleTop } from '../../../components/people/parts';
import { PILES } from '../../../components/people/PersonPageView';
import { PhotoFrame } from '../../../components/people/PhotoFrame';
import { Polaroid } from '../../../components/people/Polaroid';
import { ErrorLine } from '../../../components/ErrorLine';
import { Button, FilterChip, Text } from '../../../components/ui';
import { PAGE_LIMITS, peopleData, useMyPage, type PhotoPile, type ReadyPhoto } from '../../../data';
import { cropPhoto } from '../../../lib/cropPhoto';
import { addPagePhoto } from '../../../lib/pageChanges';
import { pageRefusal } from '../../../lib/pageRefusal';
import { CENTRED, coverSize, cropOf, largeEnough, PHOTO_SHAPE } from '../../../lib/photoCrop';
import { keepPicked, pickedPhoto, pickPhoto, type PickedPhoto } from '../../../lib/pickPhoto';
import { printToAdd, space } from '../../../theme';

/** The middle of the photo, when it was not moved. */
const middleOf = (photo: PickedPhoto) => {
  const frame = { width: PHOTO_SHAPE, height: 1 };
  return cropOf(CENTRED, coverSize(photo, frame), frame);
};

export default function AddPhotoScreen() {
  const router = useRouter();
  const {
    from = 'edit',
    pile: asked,
    sample,
  } = useLocalSearchParams<{
    from?: 'edit' | 'page' | 'nudge';
    /** The pile they came from: it is picked already. */
    pile?: PhotoPile;
    /** Boards: a marked placeholder in the frame. */
    sample?: string;
  }>();
  const [photo, setPhoto] = useState(pickedPhoto);
  const [crop, setCrop] = useState(() => (photo ? middleOf(photo) : null));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const small = photo !== null && !largeEnough(photo);
  const page = useMyPage();
  const photos = page.status === 'ready' ? (page.data?.photos ?? []) : [];
  const full = (one: PhotoPile) => photos.filter((p) => p.pile === one).length >= PAGE_LIMITS.pile;
  const [chosen, setChosen] = useState<PhotoPile | null>(asked ?? null);
  // What was picked, or else the first pile with room.
  const pile = [chosen, 'coffee' as const, 'activities' as const].find((one) => one && !full(one));
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();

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
    if (!pile) return;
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
          {pile ? null : <ErrorLine text={pageRefusal('six_photos')} testID="photo-full" />}
          {small ? <ErrorLine text="Pick a larger photo" testID="photo-small" /> : null}
          <Button
            label={busy ? 'Adding' : 'Use this photo'}
            disabled={busy || small || !pile || (photo === null && !sample)}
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
      <View style={styles.frame}>
        <Polaroid width={printToAdd(screen, insets)}>
          <PhotoFrame inPolaroid photo={photo} onCrop={setCrop} />
        </Polaroid>
      </View>
      <Text variant="small" color="textMuted">
        Drag to move it and pinch to make it bigger.
      </Text>
      <View style={styles.piles}>
        <Text variant="small" weight="semibold">
          Which pile
        </Text>
        <View style={styles.chips} accessibilityLabel="Which pile">
          {PILES.map(({ key, name }) => (
            <FilterChip
              key={key}
              label={name}
              selected={key === pile}
              disabled={busy || full(key)}
              accessibilityHint={full(key) ? 'This pile has three photos' : undefined}
              onPress={() => setChosen(key)}
              testID={`photo-pile-${key}`}
            />
          ))}
        </View>
      </View>
      <Text>Your own photos only.</Text>
    </PeopleScreen>
  );
}

const styles = StyleSheet.create({
  bottom: { gap: 10 },
  frame: { alignItems: 'center' },
  piles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
