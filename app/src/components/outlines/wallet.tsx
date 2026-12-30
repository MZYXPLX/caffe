import { X } from 'lucide-react-native';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { screenGutter, space } from '../../theme';
import { Heading, Icon, PressableScale } from '../ui';
import { HEADER_HEIGHT, styles as detail } from '../wallet/CardDetail';
import { ActionBar, BackToWallet, cafeIconIn } from '../wallet/parts';
import { rewardStreet, styles as reward } from '../wallet/RewardReady';
import { ROW_PICTURE } from '../wallet/rows';
import { RowPlace, Scene } from './home';
import { Building, BuildingAt, ButtonPlace, CupGrid, CupRow, Line, Outline, Page } from './parts';

const NAME = 'your punch cards';

/** All punch cards (10.1): what stands on the street, and a row for each card. */
export const WalletOutline = () => (
  <Outline name={NAME} style={{ gap: space[5] }}>
    <View style={{ marginTop: space[3] }}>
      <Scene size="wallet" />
    </View>
    <View>
      {/* A card has 6 to 12 cups: ten and more take a second line on a narrow phone. */}
      {[6, 6, 10].map((cups, i) => (
        <RowPlace key={i} first={i === 0} picture={<Building width={ROW_PICTURE} />}>
          <Line width="44%" />
          <CupRow cups={cups} />
          <Line variant="small" width="66%" />
        </RowPlace>
      ))}
    </View>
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

/** A reward that waits (10.4): its café on the street, and what is said under it. */
export function RewardOutline({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const gutter = screenGutter(width);
  const at = rewardStreet(width, height);
  return (
    <View style={reward.screen}>
      <Outline name="your reward" fill>
        <View style={reward.street}>
          <BuildingAt at={at.icon} />
        </View>
        <View style={[reward.content, reward.page, { paddingHorizontal: gutter }]}>
          <View style={[reward.words, { marginTop: at.words }]}>
            <Line variant="headline" width="72%" lines={2} style={reward.middle} />
            <Line width="36%" style={reward.middle} />
            <Line variant="small" width="52%" style={reward.middle} />
          </View>
          <View style={reward.footer}>
            <ButtonPlace words={120} />
          </View>
        </View>
      </Outline>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Close"
        onPress={onBack}
        style={[reward.close, { top: insets.top }]}
        testID="reward-close"
      >
        <Icon icon={X} />
      </PressableScale>
    </View>
  );
}
