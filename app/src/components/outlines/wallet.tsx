import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { borderWidth, colors, screenGutter, space } from '../../theme';
import { Heading } from '../ui';
import { HEADER_HEIGHT, styles as detail } from '../wallet/CardDetail';
import { ActionBar, BackToWallet, cafeIconIn, styles as parts } from '../wallet/parts';
import { SCENE_HEIGHT, SCENE_ICON_TOP, styles as reward } from '../wallet/RewardReady';
import { CARD_HUT, styles as wallet } from '../wallet/WalletList';
import {
  Block,
  Building,
  BuildingAt,
  ButtonPlace,
  CupGrid,
  CupRow,
  IconPlace,
  Line,
  Outline,
  Page,
} from './parts';

const NAME = 'your punch cards';

/** The line under "Your punch cards": how many cards, and where punches stay. */
export const WalletSummaryOutline = () => (
  <Outline name={NAME} quiet>
    <Line variant="small" lines={2} large={4} />
  </Outline>
);

/** The wallet (10.1): one card under the other. */
export const WalletOutline = () => (
  <Outline name={NAME} style={wallet.cards}>
    {[0, 1, 2].map((i) => (
      <View key={i} style={wallet.card}>
        <Building width={CARD_HUT} style={wallet.hut} />
        <View style={wallet.name}>
          <Line variant="section" width="64%" />
          <Line variant="label" width="40%" />
        </View>
        <View style={wallet.bottom}>
          <CupRow />
          <Line variant="small" width={118} style={wallet.rule} />
        </View>
      </View>
    ))}
  </Outline>
);

/** One card (10.3): its café on the street, the cups, the rules, rewards and history. */
export function CardOutline({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const top = insets.top + space[2];
  return (
    <View style={detail.screen}>
      <Outline name="your card" fill>
        <Page style={[detail.content, { paddingTop: top, paddingHorizontal: gutter }]}>
          <View style={[detail.header, { marginTop: -top, marginHorizontal: -gutter }]}>
            <BuildingAt at={cafeIconIn(width, HEADER_HEIGHT)} />
          </View>
          <View style={detail.title}>
            <View style={detail.titleWords}>
              <Line variant="cafeName" width="72%" large={2} />
              <Line variant="small" width="66%" large={2} />
            </View>
          </View>
          <View style={detail.punchCard}>
            <View style={detail.punchHead}>
              <Heading level="section" style={detail.shrink}>
                Punch card
              </Heading>
              <Line variant="small" width={40} />
            </View>
            <CupGrid tile={52} />
            <Line width="68%" />
          </View>
          <View style={detail.section}>
            <Line variant="section" width="48%" />
            <View style={detail.rules}>
              <Line variant="small" width="80%" large={2} />
              <Line variant="small" lines={2} large={3} />
            </View>
          </View>
          <View style={detail.section}>
            <Heading level="section">Rewards available</Heading>
            <View style={detail.none}>
              <Line width="44%" />
              <Line variant="small" lines={2} large={3} />
            </View>
          </View>
          <View style={detail.section}>
            <Heading level="section">History</Heading>
            <View style={detail.history}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={[detail.visit, i < 2 ? detail.divider : null]}>
                  <View style={{ flex: 1 }}>
                    <Line variant="small" width="50%" />
                    <Line variant="label" width="76%" />
                  </View>
                  <Line variant="small" width={20} />
                </View>
              ))}
            </View>
          </View>
        </Page>
        <ActionBar gutter={gutter}>
          <ButtonPlace words={140} />
        </ActionBar>
      </Outline>
      <View style={[detail.headerBack, { top, left: gutter }]}>
        <BackToWallet onPress={onBack} />
      </View>
    </View>
  );
}

/** A reward that is ready (10.4): the lit café, the full card, the reward and Redeem. */
export function RewardOutline({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = screenGutter(width);
  const inside = width - 2 * gutter - 2 * borderWidth.hairline;
  return (
    <View style={reward.screen}>
      <Page
        style={[reward.content, { paddingTop: insets.top + space[2], paddingHorizontal: gutter }]}
      >
        <BackToWallet onPress={onBack} />
        <Outline name="your reward" style={{ gap: reward.content.gap }}>
          <View style={[reward.ready, { borderColor: colors.line }]}>
            <View style={[parts.scene, { width: inside, height: SCENE_HEIGHT }]}>
              <BuildingAt at={cafeIconIn(inside, SCENE_HEIGHT, SCENE_ICON_TOP)} />
            </View>
            <View style={reward.readyWords}>
              <Line variant="cafeName" width="70%" />
              <Line variant="small" lines={2} large={4} />
            </View>
          </View>
          <View style={reward.grid}>
            <View style={reward.gridHead}>
              <Line variant="section" width="46%" />
              <Line variant="small" width={92} />
            </View>
            <CupGrid tile={32} />
            <Line variant="label" width="72%" large={2} />
          </View>
          <View style={reward.section}>
            <Heading level="section">Your reward</Heading>
            <View style={[parts.reward, { borderColor: colors.line }]}>
              <Block width={24} height={24} on="inner" radius={4} />
              <View style={parts.rewardWords}>
                <Line width="48%" on="inner" />
                <Line variant="label" width="80%" large={2} on="inner" />
              </View>
              <IconPlace on="inner" />
            </View>
          </View>
        </Outline>
      </Page>
      <Outline name="your reward" quiet>
        <ActionBar gutter={gutter}>
          <ButtonPlace words={130} />
        </ActionBar>
      </Outline>
    </View>
  );
}
