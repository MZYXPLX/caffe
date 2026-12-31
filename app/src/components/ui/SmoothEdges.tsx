// A print that lies at an angle. Neither phone smooths the edges of boxes that are turned: they run in steps,
// and between a photo and its white frame the photo's own box shows as a thin dark line. So the print is
// drawn into a bitmap as a whole, still straight and at the screen's own scale, and only the bitmap is
// turned: every edge lies inside it and is blended as a picture is.
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { paperShadow } from '../../theme';

/** Clear space round the print inside the bitmap, so that its own edge has something to blend with. */
const RIM = 2;

/** `children` is the print, with nothing round it: its shadow is drawn here. Turn this, or what it is in. */
export function SmoothEdges({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <View style={style}>
      {/* By itself, as a bitmap would cut it off. */}
      <View style={styles.shadow} />
      <View
        shouldRasterizeIOS
        renderToHardwareTextureAndroid
        collapsable={false}
        style={styles.bitmap}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // A little smaller than the print, so that no edge of its own shows beside it.
  shadow: { position: 'absolute', top: 1, left: 1, right: 1, bottom: 1, boxShadow: paperShadow },
  bitmap: { flexGrow: 1, margin: -RIM, padding: RIM },
});
