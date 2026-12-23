import { View } from 'react-native';

import { CODE_WINDOW_SECONDS } from '../../lib/checkIn';
import { colors } from '../../theme';
import { QR_SIZE } from '../checkIn/PassCode';
import { PassHeader, styles as pass } from '../checkIn/PassView';
import { FormScreen } from '../FormScreen';
import { Body, Button, Heading } from '../ui';
import { styles as code } from '../ui/QrCode';
import { styles as redeem } from '../wallet/RedeemView';
import { Block, ChipPlace, Line, Outline, useLineHeight } from './parts';

/** Room for "Your screen is bright", which comes over the button as soon as the code shows. */
const BrightPlace = () => <View style={{ height: useLineHeight('label') }} />;

/** Your check-in code (3.1): the code, its timer, and what a drink adds. */
export const PassOutline = ({ own, onClose }: { own: boolean; onClose: () => void }) => (
  <FormScreen
    testID="check-in-loading"
    footer={
      <>
        <BrightPlace />
        <Button
          variant="secondary"
          size="compact"
          label="Done"
          onPress={onClose}
          testID="pass-done"
        />
      </>
    }
  >
    <View style={pass.page}>
      <PassHeader title={own ? 'Check in' : ''} onClose={onClose} />
      <View style={pass.intro}>
        <Heading level="cafeName" style={pass.centred}>
          Show this to the barista
        </Heading>
        <Body small color="textMuted" style={pass.centred}>
          {`Your personal code changes every ${CODE_WINDOW_SECONDS} seconds.`}
        </Body>
      </View>
      <Outline name="your code" style={{ gap: pass.page.gap }}>
        <View style={pass.card}>
          <Block width={QR_SIZE} height={QR_SIZE} />
          <View style={pass.timer}>
            <View style={code.timer}>
              <View style={code.track} />
              <View style={code.timerRow}>
                <Line variant="small" width={84} />
                <Line variant="small" width={32} />
              </View>
            </View>
          </View>
        </View>
        {own ? null : (
          <View style={pass.adds}>
            <View style={pass.addsRow}>
              <Line variant="small" width={74} on="inner" />
              <Line variant="small" width={112} on="inner" />
            </View>
            <Line variant="label" lines={2} large={4} on="inner" />
          </View>
        )}
      </Outline>
    </View>
  </FormScreen>
);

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
      <PassHeader title="" onClose={onClose} />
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
