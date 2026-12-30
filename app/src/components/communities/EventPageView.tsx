// An event's page for somebody who may see it in full: before it (12.6, 12.25), on now (12.12), over
// (12.13) and cancelled. Its button stays at the bottom while the page scrolls, with one line about it at
// the end of the page (12.7). Where there is no button that line stands at the bottom in its place, so
// what it says is always in view. Whoever runs the event takes no place: they manage it from here.
import { StyleSheet, View } from 'react-native';

import type { EventPage } from '../../data';
import { walkText } from '../../lib/cafe';
import { EVENT_TICKETS } from '../../lib/eventTickets';
import { circle, colors, radii, space, tapTarget } from '../../theme';
import { ErrorLine } from '../ErrorLine';
import { PriceCard } from '../payments/PriceCard';
import { Body, Button, Heading, PressableScale, Sparkle, Text } from '../ui';
import { EventAction, EventLine, hasEventButton, hasEventLine } from '../ui/EventButton';
import { useLargeText } from '../ui/textScale';
import { EventFacts, EventFrame, EventHead } from './EventFrame';
import { placesLine, standsAt, whenLine } from './format';

export type EventPageActions = {
  onClose: () => void;
  onShare: () => void;
  onCommunity: () => void;
  onCafe: () => void;
  /** The button's one action, and giving a place back: where the person stands says which. */
  onButton: () => void;
  onTicket: () => void;
  /** The hosts' page of it. */
  onManage: () => void;
  /** See the next event: the community's page. */
  onNext: () => void;
  onShowName: () => void;
  onReport: () => void;
  /** The person's own payment (D127). */
  onPayment: () => void;
};

export function EventPageView({
  page,
  busy = false,
  waitlist = true,
  justFull = false,
  error = null,
  now,
  ...act
}: {
  page: EventPage;
  /** The data's own time: how long a place would be held depends on it. */
  now: number;
  busy?: boolean;
  /** False where a full event has no waitlist. */
  waitlist?: boolean;
  /** They tapped Going, and somebody else had the last place first. */
  justFull?: boolean;
  /** Why the last tap was refused. */
  error?: string | null;
} & EventPageActions) {
  const { cafeDetails: cafe, community } = page;
  const live = (page.phase === 'upcoming' || page.phase === 'now') && page.cancelled === null;
  const stands = standsAt(page, waitlist);
  const state = stands?.kind === 'waitlisted' ? { ...stands, justFull } : stands;

  const line =
    state && hasEventLine(state) ? (
      <EventLine
        state={state}
        onGive={act.onButton}
        giveLabel={`Cancel my place at ${page.title}`}
        disabled={busy}
      />
    ) : null;
  const button = page.organiser ? (
    <Button label="Manage this event" onPress={act.onManage} testID="event-manage" />
  ) : state && hasEventButton(state) ? (
    <EventAction
      state={state}
      disabled={busy}
      onPress={state.kind === 'over' ? act.onNext : act.onButton}
      onTicket={act.onTicket}
    />
  ) : null;
  const refused = error ? <ErrorLine text={error} testID="event-error" /> : null;

  return (
    <EventFrame
      onClose={act.onClose}
      onShare={act.onShare}
      onReport={act.onReport}
      end={button ? line : null}
      bar={
        button || line || refused ? (
          <>
            {button ? null : line}
            {refused}
            {button}
          </>
        ) : null
      }
    >
      <EventHead event={page} onCommunity={act.onCommunity} />
      <EventFacts
        community={community}
        cafe={cafe}
        tone={cafe.punches !== null ? 'pink' : 'white'}
        when={whenLine(page, true)}
        where={[`${cafe.name}, ${cafe.area}`, walkText(page.walkMinutes)]
          .filter(Boolean)
          .join(' · ')}
        onCafe={act.onCafe}
        places={placesLine(page, waitlist)}
      />
      {page.description ? <Body>{page.description}</Body> : null}
      {EVENT_TICKETS && live && page.perk === 'double_punch' ? (
        <View style={styles.perk} testID="event-perk">
          <Sparkle size={20} />
          <Text variant="small" color="pink" style={styles.flex}>
            <Text variant="small" weight="semibold" color="pink">
              {`Double punch at ${cafe.shortName}. `}
            </Text>
            {`Once the host has scanned your ticket, each drink adds 2 punches to your ${cafe.shortName} card.`}
          </Text>
        </View>
      ) : null}
      <PriceCard page={page} now={now} onPayment={act.onPayment} />
      {live ? <WhoIsGoing page={page} onShowName={act.onShowName} /> : null}
      {page.cancelled?.reason ? (
        <Body testID="cancel-reason">{page.cancelled.reason}</Body>
      ) : null}
    </EventFrame>
  );
}

/** As many faces as the board has; everybody else is in the number after them. */
const FACES = 4;

function WhoIsGoing({ page, onShowName }: { page: EventPage; onShowName: () => void }) {
  const large = useLargeText();
  const faces = page.shown.slice(0, FACES);
  const others = page.shown.length - faces.length + page.hiddenGoing;
  const line = faces.length
    ? others > 0
      ? `and ${others} ${others === 1 ? 'other' : 'others'} going`
      : 'going'
    : others > 0
      ? `${others} going`
      : 'Nobody yet';
  return (
    <View style={styles.who} testID="who-is-going">
      <Heading level="section">Who is going</Heading>
      <View
        style={styles.faces}
        accessible
        accessibilityLabel={[...faces.map((p) => p.name), line].join(', ')}
      >
        {faces.map((p, i) => (
          <View key={p.id} style={[styles.face, i > 0 ? styles.faceOverlap : null]}>
            {/* Initials stay the size that fits their circle; the names are read out in full. */}
            <Text variant="label" weight="semibold" maxFontSizeMultiplier={1}>
              {p.initials}
            </Text>
          </View>
        ))}
        <Text variant="small" tabular style={[styles.flex, faces.length ? styles.facesLine : null]}>
          {line}
        </Text>
      </View>
      <View style={large ? styles.nameStack : styles.nameRow}>
        <Text variant="label" color="textMuted" style={large ? null : styles.flex}>
          Only people who chose to show their name appear here.
        </Text>
        {page.signedIn && !page.myNameShown && !page.organiser ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Show my name"
            onPress={onShowName}
            style={styles.showName}
            testID="show-my-name"
          >
            <Text variant="small" weight="semibold">
              Show my name
            </Text>
          </PressableScale>
        ) : null}
      </View>
    </View>
  );
}

const FACE = 36;

export const styles = StyleSheet.create({
  flex: {
    flex: 1,
    minWidth: 0,
  },
  perk: {
    paddingVertical: 14,
    paddingHorizontal: space[4],
    flexDirection: 'row',
    gap: space[3],
    borderRadius: radii.inner,
    backgroundColor: colors.surfaceInner,
  },
  who: {
    gap: 10,
  },
  faces: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  face: {
    width: FACE,
    height: FACE,
    borderRadius: circle(FACE),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceInner,
    borderWidth: 2,
    borderColor: colors.bg,
  },
  faceOverlap: {
    marginLeft: -6,
  },
  facesLine: {
    marginLeft: space[3],
  },
  nameStack: {
    alignItems: 'flex-start',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
  },
  showName: {
    minHeight: tapTarget.regular,
    justifyContent: 'center',
  },
});
