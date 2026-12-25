// The logo on 6.9, in the middle of the room between the back arrow and the title. Text and buttons
// come first: it shrinks before any of them leaves the screen (6.15, 6.16).
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { logoHeight, logoMiddle, logoSizeIn } from '../../lib/logo';
import { setLogoPlace, useOpening } from '../../lib/opening';
import { logo, space } from '../../theme';
import { LogoPicture } from '../brand/LogoPicture';
import { useLargeText } from '../ui/textScale';

export function SignInLogo({ onPress }: { onPress: () => void }) {
  const { width } = useWindowDimensions();
  const [height, setHeight] = useState<number | null>(null);
  const box = useRef<ComponentRef<typeof View>>(null);
  // The opening screen's own logo is on its way here (6.17): one of the two shows, never both.
  const landing = useOpening() === 'landing';
  const above = useLargeText() ? 0 : space[6];
  const size = logoSizeIn(width, height === null ? Infinity : height - above);

  useEffect(() => {
    if (height === null) return;
    box.current?.measureInWindow((x, y, wide) =>
      setLogoPlace({ x: x + wide / 2, y: y + logoMiddle(size), size }),
    );
  }, [height, size]);

  return (
    <View
      testID="sign-in-logo-room"
      style={[styles.room, { minHeight: above + logoHeight(logo.least) }]}
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
    >
      {/* Out of the flow, so the logo never makes the page taller. */}
      <View style={[styles.middle, { paddingTop: above }]}>
        <Pressable
          ref={box}
          accessible
          accessibilityRole="image"
          accessibilityLabel="Commotion"
          onPress={onPress}
          testID="sign-in-brand"
          style={[
            { width: size * logo.name, height: logoHeight(size) },
            // Nothing jumps: it shows once its size is known.
            landing || height === null ? styles.unseen : null,
          ]}
        >
          <View
            pointerEvents="none"
            style={[styles.picture, { top: -size * logo.over, left: (size * (logo.name - 1)) / 2 }]}
          >
            <LogoPicture size={size} />
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  room: {
    flexGrow: 1,
  },
  middle: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  picture: {
    position: 'absolute',
  },
  unseen: {
    opacity: 0,
  },
});
