import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { screenGutter } from '../../theme';
import { passFrame } from '../checkIn/frame';
import { passFrameSize, PassPage, styles as pass } from '../checkIn/PassView';
import { Button } from '../ui';
import { Block, Line, Outline } from './parts';

/** The pink frame's place, with the time over it. */
function FramePlace({ name }: { name: string }) {
  const { width } = useWindowDimensions();
  const size = passFrameSize(width);
  return (
    <Outline name={name} style={styles.outline}>
      <View style={[pass.timer, { width: size - 2 * passFrame.timerInset }]}>
        <View style={pass.timerRow}>
          <Line variant="small" width={84} />
          <Line variant="small" width={32} />
        </View>
        <View style={pass.track} />
      </View>
      <View style={{ marginTop: pass.frame.marginTop }}>
        <Block width={size} height={size} />
      </View>
    </Outline>
  );
}

/** Show my card (9.1): the frame of the code, its timer, and the cups. */
export function PassOutline({ onClose }: { onClose: () => void }) {
  return (
    <PassPage
      testID="check-in-loading"
      onClose={onClose}
      under={<Line width={168} style={{ alignSelf: 'center' }} />}
    >
      <FramePlace name="your code" />
    </PassPage>
  );
}

const styles = StyleSheet.create({
  outline: {
    alignItems: 'center',
  },
});

/** A reward's code (10.5): the same frame, and the way back with the reward kept. */
export function RedeemOutline({ onClose }: { onClose: () => void }) {
  const { width } = useWindowDimensions();
  return (
    <PassPage
      testID="redeem-loading"
      onClose={onClose}
      under={<Line width={210} style={{ alignSelf: 'center' }} />}
    >
      <FramePlace name="your reward" />
      <View style={pass.street} />
      <View style={[pass.bottom, { paddingHorizontal: screenGutter(width) }]}>
        <Button
          variant="secondary"
          label="Not now, keep my reward"
          onPress={onClose}
          testID="keep-reward"
        />
      </View>
    </PassPage>
  );
}
