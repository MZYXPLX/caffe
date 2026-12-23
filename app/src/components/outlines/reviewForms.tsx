import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { REPORT_REASONS, REVIEW_MAX_TAGS, REVIEW_TAGS } from '../../data';
import { screenGutter } from '../../theme';
import { CloseBar, styles as report } from '../cafe/ReportViews';
import { styles as write, WriteTop } from '../cafe/WriteReviewView';
import { FilterChip, Heading, Text } from '../ui';
import { ButtonPlace, IconPlace, Line, Outline, Page } from './parts';

const usePad = () => ({ paddingHorizontal: screenGutter(useWindowDimensions().width) });

/** Five stars, before it is known how many you gave last time. */
const StarsPlace = ({ size }: { size: 'tile' | 'regular' }) => (
  <View style={write.stars}>
    {[0, 1, 2, 3, 4].map((i) => (
      <View key={i} style={write.star}>
        <IconPlace size={size} />
      </View>
    ))}
  </View>
);

/** Write a review (8.10). */
export function WriteReviewOutline({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const pad = usePad();
  return (
    <View style={[write.screen, { paddingTop: insets.top }]} testID="write-review">
      <WriteTop onClose={onClose} />
      <Outline name="your review" fill>
        <Page>
          <View style={[write.body, pad]}>
            <View style={write.verified}>
              <IconPlace size="small" />
              <Line variant="small" width="58%" />
            </View>
            <View style={write.group}>
              <Heading level="section">Overall</Heading>
              <StarsPlace size="tile" />
              <Line variant="small" width="62%" />
            </View>
            <View style={write.partRows}>
              {['Coffee', 'Atmosphere', 'Service'].map((label) => (
                <View key={label} style={write.partRow}>
                  <Text style={write.partLabel}>{label}</Text>
                  <StarsPlace size="regular" />
                </View>
              ))}
            </View>
            <View style={write.group}>
              <Heading level="section">What stood out</Heading>
              <View style={write.tags}>
                {REVIEW_TAGS.map((tag) => (
                  <FilterChip key={tag} label={tag} selected={false} compact outlined />
                ))}
              </View>
              <Text variant="label" color="textMuted">{`Up to ${REVIEW_MAX_TAGS}.`}</Text>
            </View>
          </View>
        </Page>
        <View style={[write.action, pad]}>
          <ButtonPlace words={92} />
        </View>
      </Outline>
    </View>
  );
}

/** Report a review (8.11). */
export function ReportReviewOutline({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const pad = usePad();
  return (
    <View style={[report.screen, { paddingTop: insets.top }]} testID="report-review">
      <CloseBar title="Report a review" onClose={onClose} />
      <Outline name="the review to report" fill>
        <Page>
          <View style={[report.body, pad]}>
            <View style={report.head}>
              <Heading>What is wrong?</Heading>
              <Line variant="small" width="58%" />
            </View>
            <View style={report.reasons}>
              {REPORT_REASONS.map((reason, i) => (
                <View
                  key={reason}
                  style={[report.reason, i < REPORT_REASONS.length - 1 ? report.divider : null]}
                >
                  <Text color="textMuted" style={report.flex}>
                    {reason}
                  </Text>
                  <View style={report.radio} />
                </View>
              ))}
            </View>
            <View style={report.group}>
              <Text variant="label" weight="semibold">
                Anything to add (optional)
              </Text>
              <View style={report.input} />
            </View>
          </View>
        </Page>
        <View style={[report.action, pad]}>
          <ButtonPlace words={96} />
        </View>
      </Outline>
    </View>
  );
}
