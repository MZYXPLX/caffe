// Gallery sections for the M1b components. Invented example data only.
import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { borderWidth, colors, radii, screenGutter, space, tapTarget } from '../../theme';
import { Hut } from '../map/Hut';
import {
  Body,
  Button,
  Card,
  CheckInCode,
  CommunityMark,
  DEFAULT_MAX_DRINKS,
  Heading,
  Icon,
  Label,
  MiniPunchRow,
  PunchCups,
  QrCode,
  RewardLine,
  Sheet,
  StaffBand,
  StatusChip,
  Stepper,
  TabBar,
  type TabKey,
} from '../ui';
import { Group, Section, StateLabel } from './shared';

export function Navigation() {
  const [tab, setTab] = useState<TabKey>('explore');
  // Full screen width, as on a phone, so the labels get the room they really have.
  const bleed = { marginHorizontal: -screenGutter(useWindowDimensions().width) };
  return (
    <Section
      title="Tab bar and staff band"
      note="Five tabs, labels 12 at every font size, shown at full screen width. The active tab is not filled: text icon and label, the label at 600. Inactive tabs are text-muted. Staff mode has no tab bar, only the burgundy band."
    >
      <Group>
        <StateLabel>Tab bar, tap to change</StateLabel>
        <View style={bleed}>
          <TabBar active={tab} onSelect={setTab} inline testID="gallery-tabbar" />
        </View>
        <StateLabel>Communities active</StateLabel>
        <View style={bleed}>
          <TabBar active="communities" inline />
        </View>
        <StateLabel>Staff band</StateLabel>
        <View style={styles.frame}>
          <StaffBand
            cafeName="Grove Coffee"
            inline
            trailing={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Leave staff mode"
                style={styles.bandButton}
              >
                <Icon icon={X} color="onAction" />
              </Pressable>
            }
          />
        </View>
      </Group>
    </Section>
  );
}

export function SheetDemo() {
  return (
    <Section
      title="Sheet"
      note="Peek shows about 40% with the map still visible above it. Swipe up or tap the handle for full. Surface, radius 24, the one shadow."
    >
      <View style={styles.sheetFrame}>
        <View style={styles.mapBehind} importantForAccessibility="no-hide-descendants">
          <Hut name="Juniper" tone="white" width={72} />
          <Hut name="Grove Coffee" tone="pink" width={72} selected />
        </View>
        <Sheet testID="gallery-sheet" expandLabel="Show all of Grove Coffee">
          <View style={styles.sheetHeader}>
            <Heading level="cafeName" style={styles.shrink}>
              Grove Coffee
            </Heading>
            <StatusChip status="open" />
          </View>
          <Body small color="textMuted">
            4 min walk · Open until 6 pm
          </Body>
          <MiniPunchRow punches={4} slots={6} />
          <Body small color="textMuted">
            Full page content shows here once the sheet is open: photos, hours, your card and
            reviews.
          </Body>
        </Sheet>
      </View>
    </Section>
  );
}

export function PunchRows() {
  return (
    <Section
      title="Mini punch row"
      note="One cup per slot, 6 to 12, at most six to a line. Empty pink for punches, full grey still to come, the next one white."
    >
      <Card bordered>
        <StateLabel>Empty, 6 slots</StateLabel>
        <MiniPunchRow punches={0} slots={6} />
        <StateLabel>4 of 6</StateLabel>
        <MiniPunchRow punches={4} slots={6} testID="gallery-punches" />
        <StateLabel>7 of 10</StateLabel>
        <MiniPunchRow punches={7} slots={10} />
        <StateLabel>Full, 12 slots</StateLabel>
        <MiniPunchRow punches={12} slots={12} />
      </Card>
    </Section>
  );
}

export function Cups() {
  return (
    <Section
      title="Punch cups"
      note="Full until punched, empty once punched, and no drink names. The next cup has a ring. Every customer card says how close the reward is."
    >
      <Card bordered padding="compact">
        <StateLabel>Welcome, 1 of 6</StateLabel>
        <PunchCups have={1} total={6} cols={3} tile={64} />
        <RewardLine punches={1} slots={6} />
        <StateLabel>Just punched, 4 across</StateLabel>
        <PunchCups have={5} total={8} cols={4} now={2} />
        <RewardLine punches={5} slots={8} />
        <StateLabel>Full card</StateLabel>
        <PunchCups have={6} total={6} cols={3} />
        <RewardLine punches={6} slots={6} />
        <StateLabel>Staff, about to punch 2</StateLabel>
        <PunchCups have={2} total={6} pending={2} next={false} tile={32} />
      </Card>
    </Section>
  );
}

export function Huts() {
  return (
    <Section
      title="Hut"
      note="Drawn with React Native Skia. Pink: you hold a card. Cyan: counts toward a challenge. White: any other café. The halo under it is the only gradient in the app."
    >
      <View style={styles.hutStage}>
        <HutCell label="Pink" name="Grove Coffee" tone="pink" />
        <HutCell label="Cyan" name="Oakline" tone="cyan" />
        <HutCell label="White" name="Juniper" tone="white" />
        <HutCell label="Selected" name="Grove Coffee" tone="pink" selected />
        <HutCell label="Reward ready" name="Grove Coffee" tone="pink" rewardReady />
        <HutCell label="Closed" name="Nightjar" tone="white" closed />
        <HutCell label="Cluster" name="Three cafés" tone="white" cluster />
      </View>
    </Section>
  );
}

function HutCell({ label, ...hut }: { label: string } & Parameters<typeof Hut>[0]) {
  return (
    <View style={styles.hutCell}>
      <Hut width={80} {...hut} />
      <Label color="textMuted">{label}</Label>
    </View>
  );
}

export function CommunityMarks() {
  return (
    <Section
      title="Community mark"
      note="The community's own mark in a 2px text ring on bg. Until it supplies one, its initials in Lora. Over a hut: full brightness when the event is today, 50% later this week."
    >
      <Group>
        <StateLabel>Page 72, list 40</StateLabel>
        <View style={styles.markRow}>
          <CommunityMark name="Margin Notes" size="page" />
          <CommunityMark name="Tuesday Boards" />
          <CommunityMark name="Night Shift Runners" />
        </View>
        <StateLabel>Floating over a hut: today, later this week</StateLabel>
        <View style={styles.markRow}>
          <View style={styles.floating}>
            <CommunityMark
              name="Margin Notes"
              size="map"
              event="today"
              accessibilityHint="At Grove Coffee, tonight"
            />
            <Hut name="Grove Coffee" tone="pink" width={64} />
          </View>
          <View style={styles.floating}>
            <CommunityMark name="Tuesday Boards" size="map" event="thisWeek" />
            <Hut name="Nightjar" tone="white" width={64} />
          </View>
        </View>
      </Group>
    </Section>
  );
}

export function CheckInCodes() {
  const [secondsLeft, setSecondsLeft] = useState(18);
  return (
    <Section
      title="QR code and timer"
      note="Any string as a QR code on a white tile, so scanners read it. The pink timer is driven by a prop here; the real code window comes with the check-in pass."
    >
      <Card bordered style={styles.passCard}>
        <CheckInCode
          value="caffe-gallery-sample-0001"
          secondsLeft={secondsLeft}
          testID="gallery-code"
        />
        <Button
          variant="secondary"
          size="compact"
          label="Take 5 seconds off"
          onPress={() => setSecondsLeft((s) => (s <= 5 ? 30 : s - 5))}
        />
      </Card>
      <Group>
        <StateLabel>Expired</StateLabel>
        <QrCode value="caffe-gallery-sample-0001" size={160} expired />
      </Group>
    </Section>
  );
}

export function Steppers() {
  const [drinks, setDrinks] = useState(2);
  const [event, setEvent] = useState(0);
  return (
    <Section
      title="Stepper"
      note={`Staff mode. 56 buttons, number 22/28 with tabular figures. Up to ${DEFAULT_MAX_DRINKS} drinks per scan, or the café's own limit.`}
    >
      <Group>
        <StateLabel>{`Drinks, 1 to ${DEFAULT_MAX_DRINKS}`}</StateLabel>
        <Stepper value={drinks} onChange={setDrinks} testID="gallery-stepper" />
        <StateLabel>At the minimum</StateLabel>
        <Stepper value={1} onChange={() => undefined} />
        <StateLabel>At the maximum</StateLabel>
        <Stepper value={DEFAULT_MAX_DRINKS} onChange={() => undefined} />
        <StateLabel>Event scan, 0 drinks allowed</StateLabel>
        <Stepper value={event} onChange={setEvent} min={0} />
      </Group>
    </Section>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: radii.inner,
    overflow: 'hidden',
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  bandButton: {
    width: tapTarget.staff,
    height: tapTarget.staff,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetFrame: {
    height: 480,
    borderRadius: radii.card,
    overflow: 'hidden',
    backgroundColor: colors.bg,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  mapBehind: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: space[10],
  },
  sheetHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  shrink: {
    flexShrink: 1,
  },
  hutStage: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[4],
    padding: space[4],
    borderRadius: radii.card,
    backgroundColor: colors.bg,
    borderWidth: borderWidth.hairline,
    borderColor: colors.line,
  },
  hutCell: {
    alignItems: 'center',
    gap: space[2],
    minWidth: 80,
  },
  markRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[6],
  },
  floating: {
    alignItems: 'center',
    gap: space[1],
  },
  passCard: {
    alignItems: 'center',
  },
});
