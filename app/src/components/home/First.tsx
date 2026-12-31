// The one thing Home shows first (lib/homeFirst.ts), with its words and what a tap on it does.
import { Check } from 'lucide-react-native';

import type { Explore, FriendAtCafe, HomeEvent, MapCafe } from '../../data';
import { atCafe, atTheDoor, hangoutOf, isSeen, untilText } from '../../lib/beingHere';
import { hoursLine, hoursStatus, rankText, walkText } from '../../lib/cafe';
import { hasTicket, lastFirst, type HomeFirst } from '../../lib/homeFirst';
import { hutTone, rewardReady } from '../../lib/map/cafes';
import { daysBetween } from '../../lib/dates';
import { lahore } from '../../lib/lahore';
import { timeRange } from '../communities/format';
import type { BeingHere } from '../checkIn/useBeingHere';
import { FirstDay } from './FirstDay';
import { HereSection } from './HereSection';
import { HomeScene, SceneAction, SceneLine, SceneState } from './HomeScene';
import type { HomeLinks } from './links';

/** "tonight", "today" for one before the evening, "on now" once it began. */
export function tonightWord(event: Pick<HomeEvent, 'startsAt'>, now: Date): string {
  const start = new Date(event.startsAt);
  if (start <= now || daysBetween(now, start) < 0) return 'on now';
  return lahore(start).hour >= 17 ? 'tonight' : 'today';
}

export function First({
  first,
  explore,
  here,
  friends: out,
  now,
  links,
}: {
  first: NonNullable<HomeFirst>;
  explore: Explore | null;
  here: BeingHere;
  friends: readonly FriendAtCafe[];
  now: Date;
  links: HomeLinks;
}) {
  // The bubble at the door is of the friend the words name.
  const friends = lastFirst(out, now);
  /** The café as the map has it: its picture, its hours, how far it is. */
  const onMap = (id: string): MapCafe | null =>
    explore?.cafes.find((cafe) => cafe.id === id) ?? null;
  const clock = explore?.clock ?? 0;
  const look = (cafe: MapCafe | null) => ({
    cafe,
    tone: cafe ? hutTone(cafe) : ('white' as const),
    closed: cafe !== null && hoursStatus(cafe, clock) === 'closed',
    // As the map draws it (7.38).
    rewardReady: cafe !== null && rewardReady(cafe),
  });
  const wayAndHours = (cafe: MapCafe | null) =>
    cafe ? [walkText(cafe.walkMinutes), hoursLine(cafe, clock)] : [];
  const spoken = (...parts: (string | null)[]) => parts.filter(Boolean).join(', ');

  switch (first.kind) {
    case 'here': {
      const { mine } = first;
      const at = atCafe(mine.cafe.id, mine, friends);
      const cafe = onMap(mine.cafe.id);
      // Without a yes only they see themselves here: their bubble is as faint as in the question (9.5).
      const people = atTheDoor(at, !isSeen(at));
      return (
        <>
          <HomeScene
            key={`here ${mine.cafe.id}`}
            {...look(cafe)}
            size="here"
            people={people}
            title={mine.cafe.name}
            label={`${
              hangoutOf(at) ? 'Your hangout is on' : 'You are'
            } at ${mine.cafe.name}, ${untilText(mine.until)}. Opens the café`}
            onPress={() => links.cafe(mine.cafe.id)}
            testID="home-first-here"
          />
          <HereSection at={at} cafe={cafe} here={here} onCard={links.card} />
        </>
      );
    }
    case 'friend': {
      const { friend, more } = first;
      const at = atCafe(friend.cafe.id, null, friends);
      const cafe = onMap(friend.cafe.id);
      const line = wayAndHours(cafe);
      const title = `${friend.person.name} is at ${friend.cafe.name}`;
      // Whoever is with them has a bubble too; those at another café are only counted.
      const away = more - (at.friends.length - 1);
      const others =
        away > 0 ? `${away} more ${away === 1 ? 'friend is' : 'friends are'} out` : null;
      return (
        <HomeScene
          key={`friend ${friend.person.id}`}
          {...look(cafe)}
          people={atTheDoor(at, false)}
          title={title}
          label={`${spoken(title, ...line, others)}. Opens the café`}
          onPress={() => links.cafe(friend.cafe.id)}
          testID="home-first-friend"
        >
          <SceneLine parts={cafe ? line : [friend.cafe.area]} />
          {others ? <SceneLine parts={[others]} /> : null}
        </HomeScene>
      );
    }
    case 'event': {
      const { event } = first;
      const when = timeRange(new Date(event.startsAt), new Date(event.endsAt));
      const title = `${event.title}, ${tonightWord(event, now)}`;
      const ticket = hasTicket(event);
      return (
        <HomeScene
          key={`event ${event.id}`}
          // It is lit for the event, whatever its usual hours are.
          {...look(onMap(event.cafe.id))}
          cafe={event.cafe}
          closed={false}
          community={event.community}
          title={title}
          label={`${title}, ${event.community.name}, at ${event.cafe.name}, ${when}. ${
            event.hosting
              ? 'Opens your event'
              : ticket
                ? 'Opens your ticket'
                : `${event.checkedIn ? "You're in. " : ''}Opens the event`
          }`}
          onPress={() => (ticket ? links.ticket(event.id) : links.event(event))}
          testID="home-first-event"
        >
          <SceneLine parts={[event.cafe.shortName, when]} />
          {event.checkedIn && !event.hosting ? (
            <SceneState icon={Check} words="You're in" />
          ) : (
            <SceneAction
              words={
                event.hosting ? 'Open your event' : ticket ? 'Open my ticket' : 'See the event'
              }
            />
          )}
        </HomeScene>
      );
    }
    case 'reward': {
      const { reward } = first;
      const title = `${reward.item} at ${reward.cafe.name}`;
      const walk = walkText(reward.walkMinutes);
      return (
        <HomeScene
          key={`reward ${reward.id}`}
          {...look(onMap(reward.cafe.id))}
          cafe={reward.cafe}
          tone="pink"
          rewardReady
          title={title}
          label={`${spoken(title, 'reward ready', walk)}. Opens the reward`}
          onPress={() => links.reward(reward.cafe.id, reward.id)}
          testID="home-first-reward"
        >
          <SceneLine pink="Reward ready" parts={[walk]} />
        </HomeScene>
      );
    }
    case 'firstDay':
      return (
        <FirstDay
          cafe={first.cafe}
          clock={clock}
          onCafe={links.cafe}
          onAddFriend={links.addFriend}
        />
      );
    case 'near': {
      const { cafe } = first;
      const why = cafe.walkMinutes === null ? rankText(cafe) : 'Nearest café';
      const line = wayAndHours(cafe);
      return (
        <HomeScene
          key={`near ${cafe.id}`}
          {...look(cafe)}
          title={cafe.name}
          label={`${spoken(cafe.name, why, ...line)}. Opens the café`}
          onPress={() => links.cafe(cafe.id)}
          testID="home-first-near"
        >
          <SceneLine parts={[why, ...line]} />
        </HomeScene>
      );
    }
  }
}
