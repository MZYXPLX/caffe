import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DoorTop, Frame, styles as door, useFrame } from '../door/DoorScanner';
import { styles as many } from '../door/HowMany';
import { styles as mark } from '../door/MarkView';
import { styles as parts } from '../organiser/parts';
import { Heading } from '../ui';
import { OrganiserFrame } from './forms';
import { Line, Outline, Round } from './parts';

/** The host's scanner (11.4): the frame a ticket goes in, before the camera runs. */
export function ScannerOutline() {
  const { frame, over } = useFrame();
  return (
    <Outline name="the scanner" fill>
      <View style={{ height: over }} />
      <View style={door.across}>
        <View style={door.side} />
        <Frame size={frame} waiting />
        <View style={door.side} />
      </View>
    </Outline>
  );
}

/** The scanner while it is not known yet which event it is for: only Close works. */
export function ScannerLoading({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[door.screen, { paddingTop: insets.top }]} testID="door-scanner">
      <DoorTop onClose={onClose} />
      <ScannerOutline />
    </View>
  );
}

/** Marking by hand (11.7): how many came, and a row for each guest. */
export const MarkOutline = () => (
  <OrganiserFrame name="your guests">
    <View style={mark.head}>
      <Heading>Who came?</Heading>
      <Line width="84%" large={2} />
      <Line variant="small" width="62%" large={2} />
    </View>
    <View style={many.many}>
      <Line variant="code" width={132} />
      <View style={parts.track} />
    </View>
    <View>
      {Array.from({ length: 7 }, (_, i) => (
        <View key={i} style={[mark.row, i > 0 ? mark.divider : null]}>
          <Round size={mark.circle.width} />
          <View style={mark.words}>
            <Line width={`${[46, 58, 38][i % 3]!}%`} />
            <Line variant="label" width="30%" />
          </View>
          <Round size={mark.box.width} />
        </View>
      ))}
    </View>
  </OrganiserFrame>
);
