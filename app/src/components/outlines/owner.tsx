import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { styles as counter } from '../../app/owner/[cafeId]/counter';
import { OWNER_REPORT_REASONS, OWNER_REVIEW_FILTERS, REPLY_MAX_CHARS } from '../../data';
import { BUILDINGS } from '../../lib/cafeIcon';
import { PAINTS, screenGutter, space } from '../../theme';
import { styles as look, lookAt, useLookTiles } from '../owner/CafeLookView';
import { styles as request } from '../owner/EventRequestView';
import { ownerHeroAt, styles as manage } from '../owner/ManageCafeView';
import { styles as report } from '../owner/OwnerReportViews';
import { styles as reviews } from '../owner/OwnerReviewsView';
import { OwnerBar, ownerStyles, styles as parts } from '../owner/parts';
import { styles as reply } from '../owner/ReplyView';
import { Card, FilterChip, Heading, InnerBox, Text } from '../ui';
import { useLargeText } from '../ui/textScale';
import {
  Building,
  BuildingAt,
  ButtonPlace,
  IconPlace,
  Line,
  Mark,
  Outline,
  Page,
  Round,
} from './parts';

/** What is under the bar of an owner's page (OwnerPage). */
function OwnerFrame({
  name,
  action,
  children,
}: {
  name: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const pad = { paddingHorizontal: screenGutter(useWindowDimensions().width) };
  return (
    <Outline name={name} fill>
      <Page>
        <View style={[parts.body, pad]}>{children}</View>
      </Page>
      {action ? (
        <View style={[parts.action, pad, { paddingBottom: insets.bottom + space[4] }]}>
          {action}
        </View>
      ) : null}
    </Outline>
  );
}

/** Manage café (14.1): the café on its street, the week in four figures, visits by day. */
export function ManageCafeOutline({ backTo, onBack }: { backTo?: string; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pad = { paddingHorizontal: screenGutter(width) };
  const { height, icon } = ownerHeroAt(width);
  const figures = (labels: [string, string]) => (
    <View style={manage.gridRow}>
      {labels.map((label) => (
        <View key={label} style={manage.figure}>
          <Line variant="code" width={40} on="inner" />
          <Text variant="small" color="textMuted">
            {label}
          </Text>
          <Line variant="label" width="72%" on="inner" />
        </View>
      ))}
    </View>
  );
  return (
    <View testID="manage-cafe-message" style={parts.screen}>
      <Outline name="Manage café" fill>
        <Page style={{ paddingTop: insets.top }}>
          <View style={[manage.hero, { height }]}>
            <BuildingAt at={icon} />
          </View>
          <View style={[parts.body, pad]}>
            <View style={manage.head}>
              <Line variant="headline" width="70%" />
              <Line variant="small" width="52%" />
            </View>
            <View style={manage.section}>
              <View style={manage.sectionHead}>
                <Heading level="section">Last 7 days</Heading>
                <Line variant="label" width={112} />
              </View>
              <View style={manage.grid}>
                {figures(['Visits', 'Punches given'])}
                {figures(['Rewards redeemed', 'New cards'])}
              </View>
            </View>
            <Card bordered padding="compact" style={manage.chart}>
              <Text variant="small" weight="semibold">
                Visits by day
              </Text>
              <View style={manage.bars}>
                {[34, 46, 28, 52, 60, 68, 40].map((bar) => (
                  <View key={bar} style={manage.barColumn}>
                    <Line variant="label" width={14} />
                    <View
                      style={[
                        manage.bar,
                        { height: bar, backgroundColor: manage.figure.backgroundColor },
                      ]}
                    />
                    <Line variant="label" width={20} />
                  </View>
                ))}
              </View>
            </Card>
          </View>
        </Page>
      </Outline>
      <View style={[manage.barOver, { top: insets.top + manage.barOver.top }]}>
        <OwnerBar label={backTo} onBack={onBack} />
      </View>
    </View>
  );
}

/** Icon and colour (14.8): the café as it stands, eight buildings, six paints. */
export function CafeLookOutline() {
  const { width } = useWindowDimensions();
  const inner = width - 2 * screenGutter(width);
  const { height, icon } = lookAt(inner);
  const { tile, swatch } = useLookTiles();
  return (
    <OwnerFrame name="the café's look" action={<ButtonPlace words={132} />}>
      <View style={look.head}>
        <Heading>Icon and colour</Heading>
        <Line variant="small" width="72%" />
      </View>
      <View style={[look.preview, { height }]}>
        <BuildingAt at={icon} />
      </View>
      <View style={look.group}>
        <View style={look.groupHead}>
          <Heading level="section">Building</Heading>
          <Line variant="small" width={82} />
        </View>
        <View style={look.grid}>
          {BUILDINGS.map((building) => (
            <View key={building} style={[look.tile, { width: tile, height: tile }]}>
              <Building width={tile * 0.86} />
            </View>
          ))}
        </View>
      </View>
      <View style={look.group}>
        <View style={look.groupHead}>
          <Heading level="section">Colour</Heading>
          <Line variant="small" width={56} />
        </View>
        <View style={look.swatches}>
          {PAINTS.map((paint) => (
            <View key={paint} style={[look.swatchTap, { width: swatch }]} />
          ))}
        </View>
      </View>
    </OwnerFrame>
  );
}

/** The counter phone (15.1): how a code gets there, before it is known which phones are on. */
export const OwnerCounterOutline = () => (
  <OwnerFrame name="the counter phone" action={<ButtonPlace words={92} />}>
    <View style={counter.block}>
      <Heading>Counter phone</Heading>
      <Line lines={3} large={5} />
    </View>
    <View style={counter.block}>
      {(['88%', '94%', '46%'] as const).map((width, i) => (
        <View key={width} style={counter.line}>
          <Text weight="semibold" tabular>
            {`${i + 1}.`}
          </Text>
          <View style={counter.flex}>
            <Line width={width} lines={i < 2 ? 2 : 1} large={i < 2 ? 3 : 1} />
          </View>
        </View>
      ))}
    </View>
  </OwnerFrame>
);

/** An event a community asks your café for (14.4). */
export function EventRequestOutline() {
  const large = useLargeText();
  return (
    <OwnerFrame
      name="the request"
      action={
        <>
          <ButtonPlace words={98} />
          <ButtonPlace kind="secondary" words={58} />
        </>
      }
    >
      <View style={request.head}>
        <Heading>Event request</Heading>
        <Line variant="small" width="84%" large={2} />
      </View>
      <Card style={request.card}>
        <View style={request.who}>
          <Mark size="list" />
          <View style={ownerStyles.flex}>
            <Line width="62%" />
            <Line variant="small" width="80%" />
          </View>
        </View>
        <View style={request.what}>
          <Line variant="section" width="70%" />
          <Line width="82%" large={2} />
          <Line width="54%" />
        </View>
        <InnerBox style={request.note}>
          <Line variant="label" width="60%" on="inner" />
          <Line variant="small" lines={2} large={4} on="inner" />
        </InnerBox>
      </Card>
      <View style={request.group}>
        <Text variant="small" weight="semibold">
          Event perk for attendees (optional)
        </Text>
        <View style={[request.perks, large ? request.stacked : null]}>
          {[40, 98].map((words) => (
            <View key={words} style={request.perk}>
              <Line width={words} />
            </View>
          ))}
        </View>
      </View>
    </OwnerFrame>
  );
}

const ReviewHeadPlace = () => (
  <View style={parts.reviewHead}>
    <Round size={parts.initials.width} />
    <View style={parts.flex}>
      <Line variant="small" width="46%" />
      <Line variant="label" width="68%" />
    </View>
    <View style={parts.stars}>
      <IconPlace size="small" />
      <Line variant="small" width={10} />
    </View>
  </View>
);

/** The café's reviews, for its owner (14.5). */
export function OwnerReviewsOutline() {
  const large = useLargeText();
  return (
    <OwnerFrame name="your reviews">
      <View style={reviews.head}>
        <Heading>Reviews</Heading>
        <Line variant="small" width="78%" large={2} />
      </View>
      <View style={reviews.filters}>
        {OWNER_REVIEW_FILTERS.map(({ key, label }) => (
          <FilterChip key={key} label={label} selected={key === 'all'} />
        ))}
      </View>
      <View style={reviews.list}>
        {[0, 1].map((i) => (
          <Card key={i} bordered style={reviews.review}>
            <ReviewHeadPlace />
            <Line lines={3} large={5} />
            <View style={[reviews.buttons, large ? reviews.stacked : null]}>
              <ButtonPlace kind="secondary" size="compact" words={44} style={reviews.button} />
              <ButtonPlace kind="secondary" size="compact" words={52} style={reviews.button} />
            </View>
          </Card>
        ))}
      </View>
    </OwnerFrame>
  );
}

/** Your reply to a review (14.6). */
export const ReplyOutline = () => (
  <OwnerFrame name="the review" action={<ButtonPlace words={82} />}>
    <Card bordered style={reply.review}>
      <ReviewHeadPlace />
      <Line lines={3} large={5} />
    </Card>
    <View style={reply.group}>
      <View style={reply.labelRow}>
        <Text variant="small" weight="semibold">
          Your reply
        </Text>
        <Text variant="label" color="textMuted" tabular>
          {`0 of ${REPLY_MAX_CHARS}`}
        </Text>
      </View>
      <View style={[ownerStyles.input, reply.input]} />
      <Line variant="label" width="92%" large={2} />
    </View>
  </OwnerFrame>
);

/** Report a review to the Commotion team (14.7). */
export const OwnerReportOutline = () => (
  <OwnerFrame name="the review to report" action={<ButtonPlace words={96} />}>
    <View style={report.head}>
      <Heading>What is wrong with it?</Heading>
      <Line variant="small" width="58%" />
    </View>
    <View style={parts.reasons}>
      {OWNER_REPORT_REASONS.map((reason, i) => (
        <View
          key={reason}
          style={[parts.reason, i < OWNER_REPORT_REASONS.length - 1 ? parts.divider : null]}
        >
          <Text color="textMuted" style={parts.flex}>
            {reason}
          </Text>
          <View style={parts.radio} />
        </View>
      ))}
    </View>
    <View style={report.group}>
      <Text variant="small" weight="semibold">
        Anything to add (optional)
      </Text>
      <View style={[ownerStyles.input, report.note]} />
    </View>
  </OwnerFrame>
);
