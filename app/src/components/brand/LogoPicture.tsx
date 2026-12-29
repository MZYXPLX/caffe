// The centred logo, the icon above the name (6.9, 6.17): the picture as it is, never retyped.
import { Image } from 'expo-image';

const PICTURE = require('../../../assets/splash-icon.png') as number;

/** `size` is the side of the whole picture, with the empty space it has around the logo. */
export function LogoPicture({ size, onDrawn }: { size: number; onDrawn?: () => void }) {
  return (
    <Image
      source={PICTURE}
      style={{ width: size, height: size }}
      contentFit="contain"
      cachePolicy="memory"
      priority="high"
      accessibilityIgnoresInvertColors
      onDisplay={onDrawn}
      onError={onDrawn}
    />
  );
}
