// A picture from a link: of a person, a community or a payment. Shown from memory whenever it is there,
// also when its link has run out, and downloaded again only when it is not (lib/pictures.ts).
import { Image, type ImageProps } from 'expo-image';
import { useState } from 'react';
import {
  Dimensions,
  PixelRatio,
  StyleSheet,
  View,
  type StyleProp,
  type ImageStyle,
} from 'react-native';

import { newPictureLink } from '../../data/pictureLinks';
import { addressFailed, addressOf, staysOnPhone, storedFile } from '../../lib/pictures';

/** Every small round one is unpacked at this size and drawn smaller, so one download does for all. */
const FACE = 72;

/** As wide as the phone, and no wider than we keep them. */
function photoPixels(): { width: number; height: number } {
  const { width, height } = Dimensions.get('window');
  const wide = Math.min(1080, Math.round(Math.min(width, height) * PixelRatio.get()));
  return { width: wide, height: Math.round(wide * 1.25) };
}

export type PictureProps = {
  uri: string;
  /** The width of a small round one. Left out: it fills the box it is in. */
  face?: number;
  fit?: 'cover' | 'contain';
  /** It cannot be had: show what stands in its place. */
  onGone?: () => void;
  style?: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
  testID?: string;
};

export function Picture({
  uri,
  face,
  fit = 'cover',
  onGone,
  style,
  accessibilityLabel,
  testID,
}: PictureProps) {
  const file = storedFile(uri);
  const key = file?.key ?? uri;
  // A new link to the picture on screen changes nothing: only another picture does.
  const [shown, setShown] = useState(() => ({ key, address: addressOf(uri), renewed: false }));
  const now = shown.key === key ? shown : { key, address: addressOf(uri), renewed: false };
  if (now !== shown) setShown(now);

  const failed = async () => {
    addressFailed(now.address);
    if (now.address !== uri && !now.renewed) {
      setShown({ key, address: addressOf(uri), renewed: false });
      return;
    }
    const link = now.renewed ? null : await newPictureLink(uri);
    if (link) setShown({ key, address: addressOf(link), renewed: true });
    else onGone?.();
  };

  const image: ImageProps = {
    source: file
      ? // Android unpacks at the size given here; a small one goes by its box.
        { uri: now.address, cacheKey: key, ...(face === undefined ? photoPixels() : {}) }
      : { uri: now.address },
    cachePolicy: staysOnPhone(file) ? 'memory-disk' : 'memory',
    contentFit: fit,
    recyclingKey: key,
    onError: () => void failed(),
    accessibilityIgnoresInvertColors: true,
    testID,
    ...(accessibilityLabel ? { accessible: true, accessibilityLabel } : {}),
  };
  if (face === undefined) return <Image {...image} style={style ?? StyleSheet.absoluteFill} />;
  return (
    <View style={[styles.face, { width: face, height: face, borderRadius: face / 2 }, style]}>
      <Image
        {...image}
        enforceEarlyResizing
        // Android: half the memory for each, so about 140 faces stay on a small phone and not 70.
        decodeFormat="rgb"
        style={[styles.unpacked, { transform: [{ scale: face / FACE }] }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  face: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  unpacked: { width: FACE, height: FACE, flexShrink: 0 },
});
