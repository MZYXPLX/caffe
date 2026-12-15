import { punchCounts, spokenCount } from './MiniPunchRow';
import { Text } from './Text';

export type RewardLineProps = {
  /** Punches on the card now. */
  punches: number;
  /** Slots on the card. */
  slots: number;
};

/**
 * The pink line under every customer card: how close the reward is (canvas D53). Screen readers
 * hear the count with it.
 */
export function RewardLine({ punches, slots }: RewardLineProps) {
  const { have, total, full } = punchCounts(punches, slots);
  return (
    <Text
      variant="body"
      weight="semibold"
      color="pink"
      tabular
      accessibilityLabel={spokenCount(punches, slots)}
    >
      {full ? 'Reward ready' : `${total - have} more for your reward`}
    </Text>
  );
}
