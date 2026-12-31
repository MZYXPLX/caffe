// The profile picture: taken now or picked, then placed in a square with the frame the person page has.
import { useState } from 'react';

import type { CameraScene, ReadyPhoto } from '../../data';
import { cropPhoto } from '../../lib/cropPhoto';
import { largeEnough, middleOf, SQUARE, type Crop } from '../../lib/photoCrop';
import { pickPhoto, takePhoto, type PickedPhoto } from '../../lib/pickPhoto';
import { useTightScreen } from '../people/parts';
import { PhotoFrame } from '../people/PhotoFrame';
import { ErrorLine } from '../ErrorLine';
import { Body, Button, Text } from '../ui';
import { VerifyScreen } from './parts';

/** The simulated camera takes a marked placeholder. */
const SAMPLE = 'sample';
type Chosen = PickedPhoto | typeof SAMPLE | null;

export function PictureStep({
  scene,
  sample = false,
  onBack,
  onPicture,
}: {
  scene: CameraScene;
  /** Boards: opens with the placeholder in the frame. */
  sample?: boolean;
  onBack: () => void;
  onPicture: (picture: ReadyPhoto) => void;
}) {
  const [chosen, setChosen] = useState<Chosen>(sample ? SAMPLE : null);
  const [crop, setCrop] = useState<Crop | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photo = chosen === SAMPLE ? null : chosen;
  const small = photo !== null && !largeEnough(photo, SQUARE);

  const choose = async (from: 'camera' | 'gallery') => {
    setError(null);
    try {
      let next: Chosen | 'refused';
      if (from === 'gallery') next = await pickPhoto();
      else next = scene === 'phone' ? await takePhoto() : SAMPLE;
      if (next === 'refused') {
        return setError(
          "The camera is off for Commotion. Turn it on in your phone's settings, or choose a picture.",
        );
      }
      if (!next) return;
      setChosen(next);
      setCrop(next === SAMPLE ? null : middleOf(next, SQUARE));
    } catch {
      setError(
        from === 'camera'
          ? 'Could not open the camera. Try again.'
          : 'Could not open your photos. Try again.',
      );
    }
  };
  const use = async () => {
    setBusy(true);
    setError(null);
    try {
      onPicture(
        photo && crop ? await cropPhoto(photo.uri, crop, SQUARE) : { uri: null, bytes: null },
      );
    } catch {
      setError('This picture could not be read. Choose another.');
    }
    setBusy(false);
  };

  const camera = (
    <Button
      variant={chosen ? 'secondary' : 'primary'}
      size={chosen ? 'compact' : 'regular'}
      label={chosen ? 'Take another' : 'Take a picture'}
      disabled={busy}
      onPress={() => void choose('camera')}
      testID="verify-take-picture"
    />
  );
  const gallery = (
    <Button
      variant="secondary"
      size={chosen ? 'compact' : 'regular'}
      label={chosen ? 'Choose another' : 'Choose from your photos'}
      disabled={busy}
      onPress={() => void choose('gallery')}
      testID="verify-choose-picture"
    />
  );
  // Three tall buttons would leave the picture no room there: the two for another one go on the page.
  const onPage = useTightScreen() && chosen !== null;
  return (
    <VerifyScreen
      testID="verify-picture-step"
      title="Your profile picture"
      onBack={onBack}
      bottom={
        <>
          {error ? <ErrorLine text={error} testID="verify-picture-error" /> : null}
          {small ? <ErrorLine text="Pick a larger picture" testID="verify-picture-small" /> : null}
          {chosen ? (
            <Button
              label="Use this picture"
              disabled={busy || small}
              onPress={() => void use()}
              testID="verify-use-picture"
            />
          ) : null}
          {onPage ? null : camera}
          {onPage ? null : gallery}
        </>
      }
    >
      <Body>Your face should be clear, with nobody else in the picture.</Body>
      {chosen ? (
        <>
          <PhotoFrame photo={photo} shape={SQUARE} onCrop={setCrop} />
          <Text variant="small" color="textMuted">
            Drag to move it and pinch to make it bigger.
          </Text>
          {onPage ? camera : null}
          {onPage ? gallery : null}
        </>
      ) : null}
    </VerifyScreen>
  );
}
