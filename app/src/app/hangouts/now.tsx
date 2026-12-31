// The person's own hangout that is on now (21.28, 21.30, 21.31): from "Start now", "Open your hangout", the box
// on the map and Home. It is asked for again while it shows, so whoever asks to join comes up by themselves.
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { useBeingHere } from '../../components/checkIn/useBeingHere';
import { HangoutNowView } from '../../components/hangouts/now/HangoutNowView';
import { useChatClosed } from '../../components/hangouts/onNow';
import { useHangoutAct } from '../../components/hangouts/useHangoutAct';
import { HangoutNowOutline } from '../../components/outlines/hangoutNow';
import {
  hangoutsData,
  useAnswered,
  useExplore,
  useFriends,
  useHangoutPage,
  useHangoutRequests,
  type HangoutPage,
  type HangoutPerson,
} from '../../data';
import { useTimeAt } from '../../data/useTimeAt';
import { hoursStatus } from '../../lib/cafe';
import { chatPath } from '../../lib/chats';
import { noInternet } from '../../lib/connection';
import { useShowsHangout } from '../../lib/hangoutOnScreen';
import { comingText, NOT_WAITING, personPath } from '../../lib/hangouts';
import { hutTone } from '../../lib/map/cafes';
import { showCafeOnMap } from '../../lib/openCafeOnMap';

const say = (words: string) => AccessibilityInfo.announceForAccessibility(words);

/** What the check-in says of it, known before anything is read. */
type Known = { id: string; title: string; until: string; cafe: { id: string; name: string } };

export default function HangoutNowScreen() {
  const router = useRouter();
  const { from, id: asked } = useLocalSearchParams<{
    /** 'map': the map is under this screen. */
    from?: string;
    /** One that this phone does not know of yet: it was started on another. */
    id?: string;
  }>();
  const here = useBeingHere();
  const { mine } = here;
  // Kept once it is over, so that the screen says so in place of going blank.
  const [known, setKnown] = useState<Known | null>(null);
  const [had, setHad] = useState(false);
  const hangout = mine?.hangout;
  if (hangout && (!had || hangout.id !== known?.id || mine!.until !== known.until)) {
    setKnown({ id: hangout.id, title: hangout.title, until: mine!.until, cafe: mine!.cafe });
    setHad(true);
  }
  const id = hangout?.id ?? known?.id ?? asked ?? null;
  useShowsHangout(id);
  const page = useHangoutPage(id);
  const requests = useHangoutRequests(id);
  const explore = useExplore();
  const { act, busy, error, setError, sheets } = useHangoutAct();

  // Their own stays as it was while the next answer is on its way.
  const [last, setLast] = useState<HangoutPage | null>(null);
  if (page.status === 'ready' && page.data !== last) setLast(page.data);
  const waits = page.status === 'loading' && last?.id === id ? last : null;
  const read = page.status === 'ready' ? page.data : waits;
  // Its page was read before the check-in was: it stays as it was should the internet go.
  if (!known && read?.status === 'on' && read.until && read.place?.kind === 'cafe') {
    setKnown({ id: read.id, title: read.title, until: read.until, cafe: read.place.cafe });
  }
  const { requests: people, answered } = useAnswered(
    requests.status === 'ready' ? requests.data : null,
  );
  const friends = useFriends();
  const until = hangout ? mine!.until : (read?.until ?? known?.until ?? null);
  // Drawn again when that moment comes: a hangout ends by itself.
  const end = until === null ? Infinity : Date.parse(until);
  const past = useTimeAt([end]) >= end;
  const ended = read ? read.status !== 'on' : id !== null && page.status === 'ready';
  // Its check-in was there and is not any more: they left, here or on another phone.
  const left = had && !hangout && !here.waiting;
  const state =
    hangout && !past && !(read && ended)
      ? 'on'
      : past || ended || left
        ? 'over'
        : read || known
          ? 'on'
          : page.status === 'error' || (id === null && (here.failed || noInternet()))
            ? 'failed'
            : !here.waiting && id === null
              ? 'over'
              : 'loading';

  const place = read?.place?.kind === 'cafe' ? read.place.cafe : (known?.cafe ?? null);
  const map = explore.status === 'ready' ? explore.data : null;
  const cafe = map?.cafes.find((one) => one.id === place?.id) ?? null;
  const guests = people?.guests ?? read?.guests ?? [];
  const waiting = state === 'on' ? (people?.waiting ?? []) : [];

  // Said once for each person, also to somebody who does not see the card come up.
  const first = waiting[0];
  const next = first ? `${first.id} ${first.name}` : null;
  useEffect(() => {
    if (next) say(`${next.slice(next.indexOf(' ') + 1)} would like to join you`);
  }, [next]);

  // Until it is known that they are here there is nothing to end. It is asked again while this shows.
  const unread =
    state === 'on' && here.failed
      ? {
          cafeId: '',
          text: noInternet()
            ? "No connection, so we can't see your check-in."
            : 'Could not read your check-in. Trying again.',
          offline: noInternet(),
        }
      : null;

  const toMap = () => {
    if (from === 'map' && router.canGoBack()) router.back();
    else showCafeOnMap(router, place?.id ?? null);
  };
  const answer = (person: HangoutPerson, accept: boolean) =>
    void act(
      () => hangoutsData().answer(id!, person.id, accept),
      (after) => {
        answered(after);
        say(accept ? comingText([person.name]) : `${person.name} is told`);
      },
      ({ reason }) => {
        // They took it back a moment before.
        if (reason !== 'not_found') return false;
        hangoutsData().refresh();
        setError(NOT_WAITING);
        say(NOT_WAITING);
        return true;
      },
    );
  const chatId = read?.chatId ?? null;
  const chatClosed = useChatClosed(chatId);

  return (
    <>
      <HangoutNowView
        state={state}
        cafe={cafe ?? (explore.status === 'loading' ? null : place)}
        tone={cafe ? hutTone(cafe) : 'white'}
        closed={cafe !== null && map !== null && hoursStatus(cafe, map.clock) === 'closed'}
        cafeName={place?.name ?? null}
        title={hangout?.title ?? read?.title ?? known?.title ?? null}
        until={until}
        womenOnly={read?.womenOnly ?? false}
        told={friends.status === 'ready' && (friends.data ?? []).length > 0}
        waiting={waiting}
        guests={guests}
        full={people?.full ?? false}
        busy={busy || here.busy}
        error={error}
        problem={here.problem ?? unread}
        canLeave={here.mine !== null}
        outline={<HangoutNowOutline />}
        onBack={toMap}
        // Cast: typed routes are generated by the dev server and are absent in CI.
        onPerson={(person) => router.push(personPath(person.id, id!, true) as Href)}
        onAnswer={answer}
        onChat={chatId && guests.length > 0 ? () => router.push(chatPath(chatId) as Href) : null}
        chatClosed={chatClosed}
        onLeave={() => void here.leave().then((left) => left && toMap())}
      />
      {sheets}
    </>
  );
}
