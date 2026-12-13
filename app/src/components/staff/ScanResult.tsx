// What the barista sees after a scan (canvas StaffScanResult): who it is, their card with this
// order previewed on it, the drinks stepper and one button that adds the punches. Scan to done
// is two taps: the scan, then Add.
import { X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  cardLine,
  customerLine,
  initials,
  previewLine,
  punchCount,
  xpLine,
  xpPreview,
} from '../../lib/staffCopy';
import type { ScanOk } from '../../lib/staffVisits';
import { borderWidth, circle, colors, screenGutter, space } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { Body, Button, Card, Heading, Stepper, Text } from '../ui';
import { PunchCells } from './PunchCells';
import { BandButton, StaffFrame } from './StaffFrame';

/** Why the barista stays on this screen after Add, and the café's limit if that was why. */
export type AddOutcome = { message: string; maxDrinks?: number };

export type ScanResultProps = {
  cafeName: string;
  onActivity: () => void;
  scan: ScanOk;
  /** Records the visit. Returns something only when the barista should stay and try again. */
  onAdd: (drinks: number) => Promise<AddOutcome | undefined>;
  onCancel: () => void;
};

const AVATAR = 56;

export function ScanResult({ cafeName, onActivity, scan, onAdd, onCancel }: ScanResultProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [drinks, setDrinks] = useState(1);
  const [max, setMax] = useState(scan.maxDrinks);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const { card } = scan;
  const xp = xpPreview(drinks, scan.xpDrinksLeft, scan.firstVisit);

  // Once Add is sent it cannot be taken back here, so Back waits too.
  useEffect(() => {
    if (!adding) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, [adding]);

  async function add() {
    if (busy.current) return;
    busy.current = true;
    setAdding(true);
    setError(null);
    const outcome = await onAdd(drinks);
    busy.current = false;
    setAdding(false);
    if (!outcome) return;
    if (outcome.maxDrinks) {
      setMax(outcome.maxDrinks);
      setDrinks((value) => Math.min(value, outcome.maxDrinks ?? value));
    }
    setError(outcome.message);
  }

  return (
    <StaffFrame
      cafeName={cafeName}
      onActivity={onActivity}
      trailing={
        <BandButton
          icon={X}
          label="Cancel and scan again"
          disabled={adding}
          onPress={onCancel}
          testID="scan-close"
        />
      }
    >
      <ScrollView
        testID="scan-result"
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: screenGutter(width),
            paddingBottom: insets.bottom + space[5],
          },
        ]}
      >
        <Card bordered padding="compact" style={styles.customer}>
          <View style={styles.who}>
            <View style={styles.avatar}>
              <Text variant="topBar" maxFontSizeMultiplier={1} accessible={false}>
                {initials(scan.customerName)}
              </Text>
            </View>
            <View style={styles.names}>
              <Heading level="cafeName">{scan.customerName}</Heading>
              <Body small color="textMuted" tabular>
                {customerLine(scan.phoneMasked, scan.memberSince)}
              </Body>
            </View>
          </View>
          <PunchCells punches={card.punches} slots={card.slots} drinks={drinks} />
          <Text weight="semibold" color="pink" tabular>
            {cardLine(card.brandName, card.punches, card.slots)}
          </Text>
        </Card>

        <View style={styles.drinks}>
          <Text weight="semibold">Drinks in this order</Text>
          <Stepper
            testID="drinks"
            size="large"
            value={drinks}
            max={max}
            onChange={(next) => {
              if (busy.current) return;
              setDrinks(next);
              setError(null);
            }}
          />
          <Body small color="textMuted" tabular testID="scan-preview">
            {previewLine(card.punches, card.slots, drinks)}{' '}
            <Text variant="small" color="lime" tabular>
              {xpLine(scan.customerName, xp)}
            </Text>
          </Body>
        </View>

        {error ? <ErrorLine text={error} testID="scan-error" /> : null}

        <View style={styles.spacer} />

        <Button
          testID="scan-add"
          size="staff"
          label={adding ? 'Adding' : `Add ${punchCount(drinks)}`}
          disabled={adding}
          onPress={add}
        />
        <Button
          testID="scan-cancel"
          variant="quiet"
          size="regular"
          label="Cancel"
          disabled={adding}
          onPress={onCancel}
        />
      </ScrollView>
    </StaffFrame>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingTop: space[5],
    gap: space[4],
  },
  customer: {
    gap: 14,
  },
  who: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: circle(AVATAR),
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
    backgroundColor: colors.surfaceInner,
  },
  names: {
    flex: 1,
  },
  drinks: {
    gap: 10,
  },
  spacer: {
    flexGrow: 1,
  },
});
