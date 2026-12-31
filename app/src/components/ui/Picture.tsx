// A picture from a link: of a person, a community or a payment. Shown from memory whenever it is there,
// also when its link has run out, and downloaded again only when it is not (lib/pictures.ts).
import { Image, type ImageProps } from 'expo-image';
import { useEffect, useState } from 'react';
import {
  Dimensions,
  PixelRatio,
  StyleSheet,
  View,
  type StyleProp,
  type ImageStyle,
  type ViewStyle,
} from 'react-native';

import { newPictureLink } from '../../data/pictureLinks';
import {
  addressFailed,
  addressOf,
  fullOf,
  knownAddress,
  staysOnPhone,
  storedFile,
} from '../../lib/pictures';

/**
 * The round ones in lists are all unpacked at the first size and drawn smaller, so one download does
 * for every list. Android's memory holds two screens' worth of pixels: about 160 of these on a small
 * phone, and only 70 at the second size, which is for the two places that draw one larger.
 */
const FACES = [48, 72] as const;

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
  /** Where the box is lower than the picture, cut it from the bottom: a head at the top stays whole. */
  keepTop?: boolean;
  /** It cannot be had: show what stands in its place. */
  onGone?: () => void;
  /** It is on the screen now: until then its box is empty. */
  onDrawn?: () => void;
  style?: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
  testID?: string;
};

export function Picture(props: PictureProps) {
  const large = props.face === undefined && fullOf(storedFile(props.uri)) !== null;
  return large ? <LargePicture {...props} /> : <OnePicture {...props} />;
}

/**
 * A profile picture shown large, of which the server gave the small copy. That one is there at once, from
 * memory where a list showed it, and the full one comes over it. When that cannot be had, it stays. It is
 * drawn with whichever comes first: `onDrawn` may be called for each.
 */
function LargePicture({
  uri,
  fit,
  keepTop,
  onGone,
  onDrawn,
  style,
  accessibilityLabel,
  testID,
}: PictureProps) {
  const small = storedFile(uri)!.key;
  const known = () => knownAddress(fullOf(storedFile(uri))!);
  const [got, setGot] = useState(() => ({ small, full: known() }));
  const full = got.small === small ? got.full : known();
  useEffect(() => {
    const file = fullOf(storedFile(uri))!;
    if (knownAddress(file)) return;
    let on = true;
    void newPictureLink(file).then((link) => on && link && setGot({ small, full: link }));
    return () => {
      on = false;
    };
  }, [uri, small]);
  return (
    <View
      style={[(style as StyleProp<ViewStyle>) ?? StyleSheet.absoluteFill, styles.large]}
      testID={testID}
      {...(accessibilityLabel
        ? { accessible: true, accessibilityLabel, accessibilityRole: 'image' }
        : {})}
    >
      <OnePicture
        uri={uri}
        fit={fit}
        keepTop={keepTop}
        onDrawn={onDrawn}
        onGone={() => !full && onGone?.()}
      />
      {full ? (
        <OnePicture
          uri={full}
          fit={fit}
          keepTop={keepTop}
          onDrawn={onDrawn}
          onGone={() => setGot({ small, full: null })}
        />
      ) : null}
    </View>
  );
}

function OnePicture({
  uri,
  face,
  fit = 'cover',
  keepTop = false,
  onGone,
  onDrawn,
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
    const link = now.renewed ? null : await newPictureLink(file);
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
    // Only what does not fit moves: in a box as high as the picture this changes nothing.
    contentPosition: keepTop ? 'top center' : 'center',
    recyclingKey: key,
    onError: () => void failed(),
    onDisplay: onDrawn,
    accessibilityIgnoresInvertColors: true,
    testID,
    ...(accessibilityLabel ? { accessible: true, accessibilityLabel } : {}),
  };
  if (face === undefined) return <Image {...image} style={style ?? StyleSheet.absoluteFill} />;
  const unpacked = face <= FACES[0] ? FACES[0] : FACES[1];
  return (
    <View style={[styles.face, { width: face, height: face, borderRadius: face / 2 }, style]}>
      <Image
        {...image}
        enforceEarlyResizing
        style={[
          styles.unpacked,
          { width: unpacked, height: unpacked, transform: [{ scale: face / unpacked }] },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  face: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  unpacked: { flexShrink: 0 },
  large: { overflow: 'hidden' },
});
