// Font files to load at start. Keys must match the family names in typography.ts.
// Both families are under the SIL Open Font License 1.1 (see the LICENSE_FONT file in each
// @expo-google-fonts package).
import { AtkinsonHyperlegibleNext_400Regular } from '@expo-google-fonts/atkinson-hyperlegible-next/400Regular';
import { AtkinsonHyperlegibleNext_600SemiBold } from '@expo-google-fonts/atkinson-hyperlegible-next/600SemiBold';
import { AtkinsonHyperlegibleNext_700Bold } from '@expo-google-fonts/atkinson-hyperlegible-next/700Bold';
import { Lora_500Medium } from '@expo-google-fonts/lora/500Medium';

import { fontFamily } from './typography';

export const fontAssets = {
  [fontFamily.heading]: Lora_500Medium,
  [fontFamily.body]: AtkinsonHyperlegibleNext_400Regular,
  [fontFamily.bodySemibold]: AtkinsonHyperlegibleNext_600SemiBold,
  [fontFamily.bodyBold]: AtkinsonHyperlegibleNext_700Bold,
};
