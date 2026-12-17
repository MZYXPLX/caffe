import { View } from 'react-native';

import { HutCanvasLoader } from './HutCanvasLoader';
import { hutLabel, hutLook, hutSize, type HutState } from './hutLook';

export type HutProps = HutState & {
  /** The café's name, read out with what the colour means. */
  name: string;
  /** Width in px. Height follows the canvas ratio. Default 96. */
  width?: number;
  testID?: string;
};

/**
 * A café on the map: a glowing glass hut. Pink if you hold a card there, cyan if it counts
 * toward an active challenge, white otherwise, with a soft halo under it. Only the hut; the map
 * scene comes in M7.
 */
export function Hut({ name, width, testID, ...state }: HutProps) {
  const size = hutSize(width);
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={hutLabel(name, state)}
      style={size}
    >
      <HutCanvasLoader look={hutLook(state)} width={size.width} height={size.height} />
    </View>
  );
}
