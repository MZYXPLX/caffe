// Manage café (14.1) and its first week (14.2): the café on its street, the last 7 full days
// against the week before, visits by day, then the rows that need the owner and the ones the
// Commotion team changes. Until the first scan there are no numbers and no chart: a card says
// what will show and offers to set up the counter phone.
import type { LucideIcon } from 'lucide-react-native';
import { Calendar, ChevronRight, Coffee, PaintRoller, Star, Users } from 'lucide-react-native';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { ManageCafe, WeekFigure } from '../../data';
import { cafeIconHeight, BUILDING_NAME } from '../../lib/cafeIcon';
import { hutTone } from '../../lib/map/cafes';
import { borderWidth, colors, PAINT_NAME, radii, space, tapTarget } from '../../theme';
import { StreetCanvasLoader } from '../map/StreetCanvasLoader';
import { sheetMap } from '../map/streets/sheetMap';
import {
  Body,
  Button,
  Card,
  CafeIcon,
  FilterChip,
  Heading,
  Icon,
  PressableScale,
  Text,
  useLargeText,
} from '../ui';
import { changeLine, dayLine, OwnerBar, OwnerPage, rangeLine, ratingText, shortDay } from './parts';

/** Board 14.1 draws the street 390 by 240, the café standing at the middle. */
const HERO = { width: 390, height: 240, ground: 186 };
/** The street scene of board 3.11, where the café in focus stands. */
const SCENE = { width: 390, height: 576, ground: { x: 147, y: 242 } };
const ICON = 96;
/** The street is drawn 1.4 times the map's size so it fills the width, as on the café page. */
const STREET_ZOOM = 1.4;

/** The café lit up on its street, as on the map. Decorative: the page says everything. */
export function OwnerHero({ cafe }: { cafe: ManageCafe['cafe'] }) {
  const { width } = useWindowDimensions();
  const scale = width / HERO.width;
  const height = HERO.height * scale;
  const groundX = width / 2;
  const groundY = HERO.ground * scale;
  const iconWidth = ICON * scale;
  const iconHeight = cafeIconHeight(iconWidth);
  const sceneScale = scale * STREET_ZOOM;
  const sceneWidth = SCENE.width * sceneScale;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.hero, { height }]}
      testID="owner-hero"
    >
      <View
        style={{
          position: 'absolute',
          left: groundX - SCENE.ground.x * sceneScale,
          top: groundY - SCENE.ground.y * sceneScale,
        }}
      >
        <StreetCanvasLoader
          scene={sheetMap}
          width={sceneWidth}
          height={(SCENE.height * sceneWidth) / SCENE.width}
        />
      </View>
      <CafeIcon
        cafe={cafe}
        tone={hutTone(cafe)}
        focused
        width={iconWidth}
        style={{
          position: 'absolute',
          left: groundX - (56 / 112) * iconWidth,
          top: groundY - (88 / 118) * iconHeight,
        }}
      />
    </View>
  );
}

function Figure({
  value,
  label,
  figure,
  long,
  testID,
}: {
  value: number;
  label: string;
  figure: WeekFigure;
  long?: boolean;
  testID: string;
}) {
  const change = changeLine(figure, long ?? false);
  return (
    <View
      style={styles.figure}
      accessible
      accessibilityLabel={`${label}: ${value}. ${changeLine(figure, true)}.`}
      testID={testID}
    >
      <Text variant="code" tabular>
        {String(value)}
      </Text>
      <Text variant="small">{label}</Text>
      <Text variant="label" color="textMuted">
        {change}
      </Text>
    </View>
  );
}

const BAR_MAX = 68;

function VisitsByDay({ days }: { days: ManageCafe['days'] }) {
  const most = Math.max(1, ...days.map((d) => d.visits));
  // Large text: one letter a day, so the seven labels keep apart.
  const large = useLargeText();
  const spoken = days.map((d) => `${dayLine(new Date(d.day))}: ${d.visits}`).join(', ');
  return (
    <Card bordered padding="compact" style={styles.chart} testID="owner-chart">
      <Text variant="small" weight="semibold">
        Visits by day
      </Text>
      <View style={styles.bars} accessible accessibilityLabel={`Visits by day. ${spoken}.`}>
        {days.map((d) => (
          <View key={d.day} style={styles.barColumn}>
            <Text variant="label" weight="semibold" tabular>
              {String(d.visits)}
            </Text>
            <View
              style={[styles.bar, { height: Math.max(2, Math.round((d.visits / most) * BAR_MAX)) }]}
            />
            <Text variant="label" color="textMuted">
              {large ? shortDay(new Date(d.day)).charAt(0) : shortDay(new Date(d.day))}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

function Row({
  icon,
  title,
  line,
  count,
  onPress,
  last,
  testID,
}: {
  icon: LucideIcon;
  title: string;
  line: string;
  count?: number;
  onPress?: () => void;
  last?: boolean;
  testID: string;
}) {
  const inner = (
    <>
      <Icon icon={icon} />
      <View style={styles.rowText}>
        <Text>{title}</Text>
        <Text variant="small" color="textMuted">
          {line}
        </Text>
      </View>
      {count ? (
        <View style={styles.badge}>
          <Text variant="label" weight="semibold" color="bg" tabular>
            {String(count)}
          </Text>
        </View>
      ) : null}
      {onPress ? <Icon icon={ChevronRight} color="textMuted" /> : null}
    </>
  );
  const style = [styles.row, last ? null : styles.divider];
  if (!onPress) {
    return (
      <View style={style} accessible accessibilityLabel={`${title}. ${line}`} testID={testID}>
        {inner}
      </View>
    );
  }
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${line}`}
      onPress={onPress}
      style={style}
      testID={testID}
    >
      {inner}
    </PressableScale>
  );
}

export type ManageCafeViewProps = {
  manage: ManageCafe;
  onBack: () => void;
  onSwitch: (cafeId: string) => void;
  onEvents: () => void;
  onReviews: () => void;
  onLook: () => void;
  onCounter: () => void;
  /** Null where there is no number to message yet (production): the button is hidden. */
  onMessage: (() => void) | null;
};

export function ManageCafeView({
  manage,
  onBack,
  onSwitch,
  onEvents,
  onReviews,
  onLook,
  onCounter,
  onMessage,
}: ManageCafeViewProps) {
  const { cafe, requests, reviews } = manage;
  const eventsLine =
    requests.count === 0
      ? 'No requests waiting'
      : `${requests.count} ${requests.count === 1 ? 'request' : 'requests'} waiting` +
        (requests.answerBy ? `, answer by ${dayLine(new Date(requests.answerBy))}` : '');
  const reviewParts =
    reviews.count >= 5 && reviews.rating !== null
      ? [
          ratingText(reviews.rating),
          reviews.rank ? `#${reviews.rank.inArea} in ${reviews.rank.area}` : null,
          reviews.noReply > 0 ? `${reviews.noReply} without a reply` : null,
        ]
      : [
          'New · ranked from 5 reviews',
          reviews.noReply > 0 ? `${reviews.noReply} without a reply` : null,
        ];
  const reviewsLine = reviewParts.filter(Boolean).join(' · ');
  const lookLine = `${BUILDING_NAME[manage.look.building]} in ${PAINT_NAME[manage.look.paint].toLowerCase()}`;

  return (
    <OwnerPage
      street={false}
      testID={manage.firstWeek ? 'manage-first-week' : 'manage-cafe'}
      top={
        <View>
          <OwnerHero cafe={cafe} />
          <View style={styles.barOver}>
            <OwnerBar label="Profile" onBack={onBack} />
          </View>
        </View>
      }
    >
      <View style={styles.head}>
        <Heading accessibilityRole="header">{cafe.name}</Heading>
        <Text variant="small" color="textMuted">
          {`${cafe.area} · you are the owner`}
        </Text>
        {manage.cafes.length > 1 ? (
          <View style={styles.switch} accessibilityLabel="Your cafés">
            {manage.cafes.map((c) => (
              <FilterChip
                key={c.id}
                label={c.name}
                selected={c.id === cafe.id}
                onPress={() => onSwitch(c.id)}
                compact
              />
            ))}
          </View>
        ) : null}
      </View>

      {manage.firstWeek ? (
        <Card bordered style={styles.start} testID="owner-start">
          <Heading level="section">Your numbers start here</Heading>
          <Body small color="textMuted">
            Visits, punches, rewards and new cards show up after the first customer is scanned at
            your counter.
          </Body>
          <Button label="Set up the counter phone" onPress={onCounter} testID="owner-counter" />
        </Card>
      ) : (
        <>
          <View style={styles.section}>
            <View style={styles.sectionHead}>
              <Heading level="section">Last 7 days</Heading>
              <Text variant="label" color="textMuted">
                {rangeLine(new Date(manage.from), new Date(manage.to))}
              </Text>
            </View>
            <View style={styles.grid}>
              <View style={styles.gridRow}>
                <Figure
                  value={manage.visits.now}
                  label="Visits"
                  figure={manage.visits}
                  long
                  testID="figure-visits"
                />
                <Figure
                  value={manage.punches.now}
                  label="Punches given"
                  figure={manage.punches}
                  testID="figure-punches"
                />
              </View>
              <View style={styles.gridRow}>
                <Figure
                  value={manage.rewards.now}
                  label="Rewards redeemed"
                  figure={manage.rewards}
                  testID="figure-rewards"
                />
                <Figure
                  value={manage.newCards.now}
                  label="New cards"
                  figure={manage.newCards}
                  testID="figure-cards"
                />
              </View>
            </View>
          </View>
          <VisitsByDay days={manage.days} />
        </>
      )}

      <View style={styles.section}>
        <Heading level="section">Your café</Heading>
        <Card bordered padding="compact" style={styles.list}>
          <Row
            icon={Calendar}
            title="Events"
            line={eventsLine}
            count={requests.count}
            onPress={requests.firstId ? onEvents : undefined}
            testID="owner-events"
          />
          <Row
            icon={Star}
            title="Reviews"
            line={reviewsLine}
            onPress={onReviews}
            testID="owner-reviews"
          />
          <Row
            icon={PaintRoller}
            title="Icon and colour"
            line={lookLine}
            onPress={onLook}
            testID="owner-look"
          />
          <Row
            icon={Coffee}
            title="Punch card"
            line={`${manage.punchCard} · set by the Commotion team`}
            testID="owner-card"
          />
          <Row
            icon={Users}
            title="Staff"
            line={`${manage.staff.join(', ') || 'Nobody yet'} · changed by the Commotion team`}
            last
            testID="owner-staff"
          />
        </Card>
      </View>

      {onMessage ? (
        <View style={styles.section}>
          <Body small color="textMuted">
            Need to change opening hours, photos, staff or the punch card? Message the Commotion
            team.
          </Body>
          <Button
            variant="secondary"
            label="Message the Commotion team"
            onPress={onMessage}
            testID="owner-message"
          />
        </View>
      ) : null}
    </OwnerPage>
  );
}

const styles = StyleSheet.create({
  hero: {
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
  barOver: {
    position: 'absolute',
    top: space[2],
    left: 0,
    right: 0,
  },
  head: {
    paddingTop: space[4],
    gap: space[1],
  },
  switch: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
    paddingTop: space[2],
  },
  start: {
    gap: space[3],
  },
  section: {
    gap: space[4],
  },
  sectionHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: space[3],
  },
  grid: {
    gap: space[3],
  },
  gridRow: {
    flexDirection: 'row',
    gap: space[3],
  },
  figure: {
    flex: 1,
    padding: space[4],
    gap: space[1],
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  chart: {
    gap: space[4],
  },
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space[2],
  },
  barColumn: {
    flex: 1,
    alignItems: 'center',
    gap: space[1],
  },
  bar: {
    alignSelf: 'stretch',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    backgroundColor: colors.white,
  },
  list: {
    paddingTop: space[1],
    paddingBottom: space[1],
  },
  row: {
    minHeight: tapTarget.regular + space[4],
    paddingVertical: space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[4],
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  divider: {
    borderBottomWidth: borderWidth.hairline,
    borderBottomColor: colors.line,
  },
  badge: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: space[2],
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.text,
  },
});
