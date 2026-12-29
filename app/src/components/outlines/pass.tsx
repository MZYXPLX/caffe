import { X } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { colors, space, tapTarget } from '../../theme';
import { passFrame } from '../checkIn/frame';
import { QR_SIZE } from '../checkIn/PassCode';
import { passFrameSize, PassPage, styles as pass } from '../checkIn/PassView';
import { FormScreen } from '../FormScreen';
import { Button, Heading, Icon, PressableScale } from '../ui';
import { styles as redeem } from '../wallet/RedeemView';
import { Block, ChipPlace, Line, Outline, useLineHeight } from './parts';

/** Room for "Your screen is bright", which comes over the button as soon as the code shows. */
const BrightPlace = () => <View style={{ height: useLineHeight('label') }} />;

/** Show my card (9.1): the frame of the code, its timer, and the cups. */
export function PassOutline({ onClose }: { onClose: () => void }) {
  const { width } = useWindowDimensions();
  const size = passFrameSize(width);
  return (
    <PassPage
      testID="check-in-loading"
      onClose={onClose}
      under={<Line width={168} style={{ alignSelf: 'center' }} />}
    >
      <Outline name="your code" style={styles.outline}>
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
    </PassPage>
  );
}

/** Close at the left, where the reward's own bar has it. */
const CloseBar = ({ onClose }: { onClose: () => void }) => (
  <View style={styles.bar}>
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel="Close"
      onPress={onClose}
      style={styles.close}
      testID="pass-close"
    >
      <Icon icon={X} />
    </PressableScale>
  </View>
);

const styles = StyleSheet.create({
  outline: {
    alignItems: 'center',
  },
  bar: {
    minHeight: tapTarget.regular,
    marginHorizontal: -space[3],
    flexDirection: 'row',
    alignItems: 'center',
  },
  close: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

/** The code for a reward (3.6). */
export const RedeemOutline = ({ onClose }: { onClose: () => void }) => (
  <FormScreen
    testID="redeem-loading"
    footer={
      <>
        <BrightPlace />
        <Button
          variant="secondary"
          size="compact"
          label="Not now, keep my reward"
          onPress={onClose}
          testID="keep-reward"
        />
      </>
    }
  >
    <View style={redeem.page}>
      <CloseBar onClose={onClose} />
      <Outline name="your reward" style={{ gap: redeem.page.gap }}>
        <View style={redeem.intro}>
          <ChipPlace words={76} />
          <Heading level="cafeName" style={redeem.centred}>
            Show this to the barista
          </Heading>
          <Line variant="small" width="84%" large={2} />
        </View>
        <View style={[redeem.code, { borderColor: colors.line }]}>
          <Block width={QR_SIZE} height={QR_SIZE} />
          <View style={redeem.changes}>
            <Line variant="label" width={64} />
            <Line width={40} />
          </View>
        </View>
      </Outline>
    </View>
  </FormScreen>
);
