// A reward's code (10.5): what the barista scans to give it, in the pink frame of Show my card, with 4 digits to
// read out where the camera does not work. Opening it uses nothing up: only the barista's scan does.
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { RedeemPass } from '../../data';
import { useBrightScreen } from '../../lib/brightness';
import type { PassWindow } from '../../lib/usePassWindow';
import { rewardTitle, worksAt } from '../../lib/wallet';
import { screenGutter, space } from '../../theme';
import { passFrame as frame } from '../checkIn/frame';
import {
  PassFrame,
  passFrameSize,
  PassPage,
  PassStreet,
  PassTimer,
  styles as pass,
} from '../checkIn/PassView';
import { onStreet } from '../hangouts/SceneFrame';
import { Button, Text } from '../ui';
import { useLargeText } from '../ui/textScale';

/** The street gives way to the digits and the button under it: more under large text and on a short phone. */
const STREET = { board: 0.75, underLarge: 0.65, short: 0.5 };

export function RedeemView({
  pass: { card, reward, codeFor },
  digits: known,
  clock,
  onClose,
}: {
  pass: RedeemPass;
  /** To read out where the camera does not work. Null while there are none, as without internet. */
  digits: string | null;
  clock: PassWindow;
  /** Close, or "Not now, keep my reward": back, with the reward kept. */
  onClose: () => void;
}) {
  const { expired } = clock;
  const { width, height } = useWindowDimensions();
  const large = useLargeText();
  const size = height < frame.room ? STREET.short : large ? STREET.underLarge : STREET.board;
  const [streetTop, setStreetTop] = useState<number | null>(null);
  // Brighter while a live code shows, as on Show my card.
  useBrightScreen(!expired);
  const { brand } = card;
  const anywhere = worksAt(brand);
  const digits = expired ? null : known;

  return (
    <PassPage
      testID={expired ? 'redeem-expired' : 'redeem-page'}
      onClose={onClose}
      under={
        <>
          <Text weight="semibold" color="pink" style={styles.centred} testID="redeem-what">
            {rewardTitle(reward, brand)}
          </Text>
          {anywhere ? (
            <Text variant="small" color="textMuted" style={styles.centred} testID="redeem-place">
              {anywhere}
            </Text>
          ) : null}
        </>
      }
      behind={
        streetTop === null ? null : (
          <PassStreet
            cafe={brand.cafes[0] ?? null}
            pink
            top={streetTop}
            width={width}
            size={size}
            rewardReady
          />
        )
      }
    >
      <PassTimer clock={clock} width={passFrameSize(width)} />
      <View testID="redeem-card">
        <PassFrame
          codeFor={codeFor}
          clock={clock}
          size={passFrameSize(width)}
          name="redeem"
          label="Your reward code"
          kept="Your reward is kept."
        />
      </View>
      <View
        style={[pass.street, { minHeight: frame.street * size }]}
        onLayout={(event) => setStreetTop(event.nativeEvent.layout.y)}
        pointerEvents="none"
      />
      <View style={[styles.bottom, { paddingHorizontal: screenGutter(width) }]}>
        {digits ? (
          <View
            style={styles.digits}
            accessible
            accessibilityLabel={`Or read out this code: ${digits.split('').join(' ')}`}
            testID="redeem-read-out"
          >
            <Text style={styles.shrink}>Or read out this code</Text>
            <Text variant="code" tabular>
              {digits}
            </Text>
          </View>
        ) : null}
        {expired ? (
          <Button label="Show a new code" onPress={clock.renew} testID="redeem-new-code" />
        ) : null}
        <Button
          variant="secondary"
          label="Not now, keep my reward"
          onPress={onClose}
          style={onStreet}
          testID="keep-reward"
        />
      </View>
    </PassPage>
  );
}

const styles = StyleSheet.create({
  centred: {
    textAlign: 'center',
  },
  shrink: {
    flexShrink: 1,
  },
  bottom: {
    alignSelf: 'stretch',
    gap: space[4],
  },
  digits: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
});
