// Redeem a reward (canvas 8d): the code a barista scans to give it, renewed every 30 seconds like
// the check-in pass, with four digits to read out if the scan fails. Showing the code redeems
// nothing: only the barista's scan does (M5). "Not now" keeps the reward for later.
import { X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { RedeemPass } from '../../data';
import { useBrightScreen } from '../../lib/brightness';
import type { PassWindow } from '../../lib/usePassWindow';
import { expiryNotice, isChain, redeemNote } from '../../lib/wallet';
import { borderWidth, colors, radii, space, tapTarget } from '../../theme';
import { BrightLine, ChangingCode, ExpiredCode } from '../checkIn/PassCode';
import { FormScreen } from '../FormScreen';
import { Body, Button, formatSeconds, Heading, Icon, PressableScale, Text } from '../ui';
import { ExpiryLine } from './parts';

/** The top bar: "Redeem at Grove Coffee", or at any café of a chain (D48). */
export function redeemTitle(pass: RedeemPass): string {
  const { brand } = pass.card;
  return isChain(brand)
    ? `Redeem at any ${brand.shortName} café`
    : `Redeem at ${brand.cafes[0]?.name ?? brand.name}`;
}

export function RedeemView({
  pass,
  clock,
  now,
  onClose,
}: {
  pass: RedeemPass;
  clock: PassWindow;
  now: Date;
  /** Close, or "Not now, keep my reward": back, with the reward kept. */
  onClose: () => void;
}) {
  const { card, reward } = pass;
  const { expired, window } = clock;
  const notice = expiryNotice(new Date(reward.expiresAt), now);
  // Brighter while a live code shows, as on the check-in pass (7a).
  const bright = useBrightScreen(!expired);

  return (
    <FormScreen
      testID={expired ? 'redeem-expired' : 'redeem'}
      footer={
        <>
          {expired ? (
            <Button label="Show a new code" onPress={clock.renew} testID="redeem-new-code" />
          ) : (
            <BrightLine bright={bright} />
          )}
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
      <View style={styles.page}>
        <View style={styles.header}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={onClose}
            style={styles.close}
            testID="redeem-close"
          >
            <Icon icon={X} />
          </PressableScale>
          <Text weight="semibold" accessibilityRole="header" style={[styles.centred, styles.title]}>
            {redeemTitle(pass)}
          </Text>
          <View style={styles.close} />
        </View>

        <View style={styles.intro}>
          <View style={styles.chip}>
            <Text variant="label" weight="semibold" color="onNeon">
              {reward.item}
            </Text>
          </View>
          <Heading level="cafeName" style={styles.centred}>
            Show this to the barista
          </Heading>
          <Body small color="textMuted" style={styles.centred} testID="redeem-note">
            {redeemNote(card, reward)}
          </Body>
        </View>

        <View
          style={styles.code}
          accessibilityLabel={expired ? 'Redeem code, expired' : 'Redeem code'}
          testID="redeem-card"
        >
          {expired ? (
            <ExpiredCode
              value={pass.codeFor(window)}
              onRenew={clock.renew}
              name="redeem"
              testID="redeem-expired-code"
            />
          ) : (
            <ChangingCode codeFor={pass.codeFor} window={window} name="redeem" />
          )}
          {expired ? null : (
            <View style={styles.under}>
              <View
                style={styles.readOut}
                accessible
                // Read digit by digit, as the barista hears it.
                accessibilityLabel={`Or read out this code: ${pass.readOutFor(window).split('').join(' ')}`}
              >
                <Text variant="label" color="textMuted">
                  Or read out this code
                </Text>
                <Text
                  variant="body"
                  weight="semibold"
                  tabular
                  style={styles.digits}
                  testID="redeem-read-out"
                >
                  {pass.readOutFor(window)}
                </Text>
              </View>
              <View
                style={styles.changes}
                accessible
                accessibilityLabel={`Changes in ${clock.secondsLeft} seconds`}
              >
                <Text variant="label" color="textMuted">
                  Changes in
                </Text>
                <Text weight="semibold" tabular testID="redeem-countdown">
                  {formatSeconds(clock.secondsLeft)}
                </Text>
              </View>
            </View>
          )}
        </View>

        {notice ? <ExpiryLine text={notice} testID="redeem-expiry" /> : null}
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  page: {
    gap: space[5],
  },
  header: {
    minHeight: tapTarget.regular,
    marginHorizontal: -space[3],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  close: {
    width: tapTarget.regular,
    height: tapTarget.regular,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
  },
  centred: {
    textAlign: 'center',
  },
  intro: {
    marginTop: space[2],
    gap: space[2],
    alignItems: 'center',
  },
  chip: {
    paddingVertical: space[1],
    paddingHorizontal: 10,
    borderRadius: radii.chip,
    backgroundColor: colors.pink,
  },
  code: {
    paddingTop: space[6] - borderWidth.strong,
    paddingHorizontal: space[5] - borderWidth.strong,
    paddingBottom: space[5] - borderWidth.strong,
    gap: space[4],
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: borderWidth.strong,
    borderColor: colors.pink,
    borderRadius: radii.card,
  },
  under: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space[3],
  },
  readOut: {
    flexShrink: 1,
  },
  digits: {
    // Atkinson 600 at 24/30 (board 10.5), not Lora.
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: 4,
  },
  changes: {
    alignItems: 'flex-end',
    marginLeft: 'auto',
  },
});
