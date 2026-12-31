// Gallery sections for the shared parts on boards 3.1, 3.3, 3.7, 3.10 and 3.11. Every person and
// café here is invented (CLAUDE.md, Working with the project owner).
import {
  Bell,
  CalendarDays,
  Coffee,
  Gift,
  Search,
  Sparkles,
  TriangleAlert,
  WalletCards,
} from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { CafeLook } from '../../lib/cafeIcon';
import { colors, radii, screenGutter } from '../../theme';
import { BlockTop } from '../map/BlockTop';
import { SheetMap } from '../map/SheetMap';
import { BannerCard } from '../TopBanner';
import {
  CafeIcon,
  CafeListCard,
  ChallengeCard,
  CodeInput,
  EmptyState,
  EventButton,
  LeaderboardRow,
  LeaderboardSwitch,
  LockedReview,
  NOTICE_MARK,
  NotificationRow,
  RatingRow,
  ReviewCard,
  RulesBox,
  Text,
  Toast,
  TopBar,
  type EventButtonState,
  type LeaderboardView,
} from '../ui';
import { Group, Section, StateLabel } from './shared';

// The looks match the invented cafés in the data layer (looks.ts), which the gallery may not
// import: invented data stays inside the data layer.
const cafe = (id: string, name: string, look: CafeLook) => ({ id, name, look });
const GROVE = cafe('grove-coffee', 'Grove Coffee', { building: 'cornerShop', paint: 'bottle' });
const LANTERN = cafe('lantern', 'Lantern', { building: 'cottage', paint: 'brick' });
const JUNIPER = cafe('juniper', 'Juniper', { building: 'roundCafe', paint: 'mustard' });
const SALTBOX = cafe('saltbox', 'Saltbox', { building: 'kiosk', paint: 'denim' });

export function TopBars() {
  return (
    <Section title="Top bars" note="Root: a tab's own page. Pushed: opened from another page.">
      <Group>
        <StateLabel>Root, with an icon button</StateLabel>
        <TopBar title="Wallet" actions={[{ icon: Bell, label: 'Notifications' }]} />
        <StateLabel>Pushed, with back</StateLabel>
        <TopBar kind="pushed" title="Grove Coffee" onBack={() => undefined} />
      </Group>
    </Section>
  );
}

export function Toasts() {
  return (
    <Section title="Toasts" note="16 above the tab bar, 4 seconds. Border in the tone of the news.">
      <Group>
        <Toast tone="pink" icon={Coffee} message="2 punches at Grove Coffee" />
        <Toast tone="cyan" icon={Sparkles} message="+20 XP" />
        <Toast tone="danger" icon={TriangleAlert} message="That code has expired. Try again." />
      </Group>
    </Section>
  );
}

export function RulesAndRatings() {
  return (
    <Section title="Card rules box and rating row">
      <Group>
        <StateLabel>Rules, with your card</StateLabel>
        <RulesBox rule="6 punches = 1 free drink" progress="Your card 4 of 6" />
        <StateLabel>Rules, no card yet</StateLabel>
        <RulesBox rule="8 punches = 1 free drink" />
        <StateLabel>Rated and ranked</StateLabel>
        <RatingRow rating={4.6} reviews={128} rank={{ place: 2, area: 'Gulberg' }} />
        <StateLabel>New</StateLabel>
        <RatingRow reviews={3} />
      </Group>
    </Section>
  );
}

export function CafeListCards() {
  return (
    <Section title="Café row">
      <Group>
        <StateLabel>Default, your card</StateLabel>
        <CafeListCard
          cafe={GROVE}
          rank={2}
          rating={4.6}
          reviews={128}
          meta="4 min · Open until 6 pm"
          punches={{ kind: 'card', punched: 4, slots: 6 }}
        />
        <StateLabel>Reward ready</StateLabel>
        <CafeListCard
          cafe={LANTERN}
          rank={3}
          rating={4.4}
          reviews={75}
          meta="9 min · Open until 11 pm"
          punches={{ kind: 'reward' }}
        />
        <StateLabel>Closed</StateLabel>
        <CafeListCard
          cafe={JUNIPER}
          rank={4}
          rating={4.3}
          reviews={96}
          meta="10 min · Closed · opens 9 am"
          closed
        />
        <StateLabel>New, without a punch card</StateLabel>
        <CafeListCard cafe={SALTBOX} reviews={3} meta="5 min · Open until 12 am · Not confirmed" />
      </Group>
    </Section>
  );
}

export function Reviews() {
  return (
    <Section title="Review card">
      <Group>
        <ReviewCard
          author="Zainab Qureshi"
          date="24 Oct"
          stars={5}
          body="The flat white is consistent and the upstairs room stays quiet until about 9. It gets loud after that, so come early if you need to work."
          reply={{
            from: 'Grove Coffee',
            body: 'Thank you, Zainab. We have added more plug sockets upstairs this month.',
          }}
        />
        <StateLabel>Locked</StateLabel>
        <LockedReview cafeName="Grove" />
      </Group>
    </Section>
  );
}

export function Leaderboard() {
  const [view, setView] = useState<LeaderboardView>('people');
  return (
    <Section title="Leaderboard switch and rows">
      <LeaderboardSwitch value={view} onChange={setView} testID="gallery-switch" />
      <Group>
        <StateLabel>Top three</StateLabel>
        <LeaderboardRow place={1} name="Hamza Butt" xp={2480} kind="top" />
        <StateLabel>Default</StateLabel>
        <LeaderboardRow place={46} name="Fatima Malik" xp={920} />
        <StateLabel>You</StateLabel>
        <LeaderboardRow
          place={47}
          name="Ayesha Rana"
          xp={890}
          kind="you"
          behind="30 XP behind #46"
        />
        <StateLabel>Hidden member</StateLabel>
        <LeaderboardRow place={49} name="Hidden" xp={860} kind="hidden" />
      </Group>
    </Section>
  );
}

export function Challenges() {
  return (
    <Section title="Challenge card">
      <Group>
        <ChallengeCard
          title="Visit cafés in 5 neighbourhoods this month"
          xp={150}
          done={3}
          total={5}
          progress="3 of 5 neighbourhoods"
          when="Ends 31 Oct"
        />
        <ChallengeCard
          title="Check in before 9 am 4 times"
          xp={80}
          done={4}
          total={4}
          progress="Complete · 4 of 4"
          when="Done 24 Oct"
          complete
        />
      </Group>
    </Section>
  );
}

export function Notifications() {
  return (
    <Section title="Notification row">
      <Group>
        <StateLabel>Unread</StateLabel>
        <NotificationRow
          icon={Gift}
          mark={<CafeIcon cafe={GROVE} width={NOTICE_MARK} tone="pink" />}
          title="2 punches at Grove Coffee"
          body="2 more for your reward."
          pink
          time="8:14 pm"
          unread
        />
        <StateLabel>Read</StateLabel>
        <NotificationRow
          icon={CalendarDays}
          title="October read has moved"
          body="Open the app to see when."
          divider
          time="9:00 am"
        />
        <StateLabel>A push while the app is open</StateLabel>
        <BannerCard
          title="You have a place at October read"
          text="A place opened. You are going."
          hint="Opens it"
          short
          onPress={() => {}}
        />
      </Group>
    </Section>
  );
}

export function EmptyStates() {
  return (
    <Section title="Empty state">
      <EmptyState
        icon={WalletCards}
        title="No punch cards yet"
        body="Get a punch at a café and its card appears here."
        action={{ label: 'Find a café' }}
      />
      <EmptyState
        icon={Search}
        title="No cafés match"
        body="Turn a filter off to see more cafés."
      />
    </Section>
  );
}

export function CodeFields() {
  const [code, setCode] = useState('');
  return (
    <Section title="Code field" note="Six digits from the sign-in message.">
      <Group>
        <StateLabel>Try it</StateLabel>
        <CodeInput value={code} onChangeText={setCode} label="Code" />
        <StateLabel>Filled</StateLabel>
        <CodeInput value="482913" onChangeText={() => undefined} label="Code" />
        <StateLabel>Error</StateLabel>
        <CodeInput
          value="482910"
          onChangeText={() => undefined}
          label="Code"
          error="That code is not right. Check the message and try again."
        />
      </Group>
    </Section>
  );
}

const EVENT_STATES: { label: string; state: EventButtonState }[] = [
  { label: 'Before you join', state: { kind: 'open' } },
  { label: 'It costs money', state: { kind: 'open', price: 'Rs 500' } },
  { label: "You're going", state: { kind: 'going' } },
  { label: 'On now, with a place', state: { kind: 'here', until: '11 pm', give: true } },
  { label: 'The host has scanned your ticket', state: { kind: 'in', until: '11 pm' } },
  { label: 'On now, walk in', state: { kind: 'walkIn', until: '11 pm', placesLeft: 6 } },
  { label: 'Full', state: { kind: 'full', capacity: 20 } },
  { label: 'On the waitlist', state: { kind: 'waitlisted', position: 3 } },
  { label: 'The organisers choose', state: { kind: 'approval' } },
  { label: 'Request sent', state: { kind: 'requested' } },
  { label: 'Your place is held', state: { kind: 'pay', deadline: null } },
  { label: 'Paid, and waiting', state: { kind: 'paymentSent' } },
  { label: 'Paid, waiting, and it starts soon', state: { kind: 'paymentSent', ticket: true } },
  { label: 'Over', state: { kind: 'over', community: 'Margin Notes', next: true, there: 'yes' } },
  {
    label: 'Over, and nobody saw you',
    state: { kind: 'over', community: 'Margin Notes', next: true, there: 'missed' },
  },
  { label: 'Cancelled', state: { kind: 'cancelled', by: 'Zara', date: '27 Oct' } },
  { label: 'Cancelled by the team', state: { kind: 'cancelled', by: 'Commotion', date: '27 Oct' } },
];

const NEXT: Partial<Record<EventButtonState['kind'], EventButtonState>> = {
  open: { kind: 'going' },
  going: { kind: 'open' },
  full: { kind: 'waitlisted', position: 3 },
  waitlisted: { kind: 'full', capacity: 20 },
  approval: { kind: 'requested' },
};

export function EventButtons() {
  const [state, setState] = useState<EventButtonState>({ kind: 'open' });
  return (
    <Section
      title="Event button"
      note="One at a time (12.7). On the event's page the line ends the page and the button stays at the bottom."
    >
      <Group>
        <StateLabel>Try it</StateLabel>
        <EventButton
          state={state}
          onPress={() => setState(NEXT[state.kind] ?? state)}
          onGive={() => setState({ kind: 'open' })}
          testID="gallery-event"
        />
      </Group>
      {EVENT_STATES.map(({ label, state: shown }) => (
        <Group key={label}>
          <StateLabel>{label}</StateLabel>
          <EventButton state={shown} />
        </Group>
      ))}
    </Section>
  );
}

export function StreetBackgrounds() {
  const { width } = useWindowDimensions();
  const inner = Math.min(width, 720) - screenGutter(width) * 2;
  const sheetHeight = Math.round((inner * 576) / 390);
  return (
    <Section
      title="Streets behind pages"
      note="BlockTop sits behind a page header and scrolls away. SheetMap is the map above the café sheet."
    >
      <Group>
        <StateLabel>Block top</StateLabel>
        <View style={[styles.frame, { height: Math.round((inner * 260) / 390) }]}>
          <BlockTop width={inner} />
          <View style={styles.headerSample}>
            <Text variant="headline">Grove Coffee</Text>
          </View>
        </View>
        <StateLabel>Sheet map, your card, in a challenge</StateLabel>
        <View style={[styles.frame, { height: sheetHeight }]}>
          <SheetMap cafe={GROVE} tone="pink" inChallenge width={inner} height={sheetHeight} />
        </View>
        <StateLabel>Sheet map, closed</StateLabel>
        <View style={[styles.frame, { height: sheetHeight }]}>
          <SheetMap cafe={JUNIPER} tone="white" closed width={inner} height={sheetHeight} />
        </View>
      </Group>
    </Section>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    borderRadius: radii.inner,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  headerSample: {
    position: 'absolute',
    left: 20,
    bottom: 16,
  },
});
