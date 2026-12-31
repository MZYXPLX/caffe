// The guest's ticket while it is on screen (11.1 and 11.2). A code is good for 2 minutes and the next one is
// fetched here by itself. The seconds left are counted from the moment the answer came, with a clock that
// nobody can set: never with the phone's. "You're in" comes as a message on the person's own line, and by
// asking every 3 seconds as a second way, but only while the ticket is in front and can be scanned.
import { useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { onBackOnline, watchConnection, isOnline } from '../lib/connection';
import { OnScreen } from '../lib/onScreen';
import { dataSource } from './active';
import { forgetTicket, keepTicket, keptTicket } from './keptTicket';
import type { Ticket, TicketRefusal } from './types/door';

/** How often the phone asks whether the host has scanned it. */
export const ASK_MS = 3000;
/** No answer to a new code: ask again after this long, and at once when the internet is back. */
export const RETRY_MS = 5000;

export type MyTicket = {
  /** Null while the first answer is on its way, and when it is refused. */
  ticket: Ticket | null;
  /** Until the next code. Null with no code that is known to work, and once they are in. */
  secondsLeft: number | null;
  /** The last ticket, without internet: the host can mark them by hand. */
  saved: boolean;
  refused: TicketRefusal | null;
};

const NOTHING: MyTicket = { ticket: null, secondsLeft: null, saved: false, refused: null };

const running = () => performance.now();

export function useTicket(eventId: string | undefined): MyTicket {
  const [state, setState] = useState<{ of: string | undefined; is: MyTicket }>({
    of: eventId,
    is: NOTHING,
  });
  const screen = useContext(OnScreen);

  useEffect(() => {
    if (!eventId) return;
    const { door, now, watch } = dataSource();
    let stopped = false;
    let shown: Ticket | null = null;
    let refused = false;
    /** When the code on screen runs out, on the running clock. Null: not known to work. */
    let until: number | null = null;
    /** The phone was away: the running clock can have stood still with it. */
    let unsure = false;
    let run = 0;
    let asking = false;
    /** How far the server's clock is ahead of the phone's. */
    let ahead = 0;
    let next: ReturnType<typeof setTimeout> | undefined;

    const inFront = () => AppState.currentState !== 'background' && (screen?.isFocused() ?? true);
    const secondsLeft = () =>
      until === null ? null : Math.max(0, Math.ceil((until - running()) / 1000));
    const show = (is: MyTicket) => {
      if (stopped) return;
      setState((before) =>
        before.of === eventId &&
        before.is.ticket === is.ticket &&
        before.is.secondsLeft === is.secondsLeft &&
        before.is.saved === is.saved &&
        before.is.refused === is.refused
          ? before
          : { of: eventId, is },
      );
    };
    const showTicket = () =>
      show({
        ticket: shown,
        secondsLeft: secondsLeft(),
        saved: shown?.state === 'ready' && shown.saved === true,
        refused: null,
      });

    /** They are in, or have no place: the phone keeps nothing of it. */
    const forget = async () => {
      const who = await door.me().catch(() => null);
      if (who) await forgetTicket(who, eventId).catch(() => {});
    };
    const comeIn = (ticket: Ticket) => {
      // An answer to an earlier question must not take it back.
      run += 1;
      clearTimeout(next);
      shown = ticket;
      until = null;
      refused = false;
      showTicket();
      void forget();
    };
    const later = (ms: number) => {
      clearTimeout(next);
      next = setTimeout(() => void open(), ms);
    };

    /** The last one, as saved. It stays on screen as it is while its code still works. */
    const fallBack = async (mine: number) => {
      if (shown?.state === 'in') return;
      if (shown && until !== null && !unsure && running() < until) return later(RETRY_MS);
      const who = shown ? null : await door.me().catch(() => null);
      const kept = who ? await keptTicket(who, eventId, now().getTime()).catch(() => null) : null;
      if (stopped || mine !== run) return;
      until = null;
      const last = shown ?? kept;
      if (last?.state === 'ready') {
        shown = last.saved ? last : { ...last, saved: true };
        showTicket();
      } else {
        show({ ...NOTHING, refused: 'offline' });
      }
      later(RETRY_MS);
    };

    /** A new code, and with it whether the place is still theirs. */
    async function open() {
      if (stopped || shown?.state === 'in' || !inFront()) return;
      const mine = ++run;
      clearTimeout(next);
      try {
        const who = await door.me();
        const answer = await door.openTicket(eventId!);
        if (stopped || mine !== run) return;
        unsure = false;
        if (!answer.ok) {
          shown = null;
          until = null;
          refused = true;
          show({ ...NOTHING, refused: answer.why });
          if (who) void forgetTicket(who, eventId!).catch(() => {});
          return;
        }
        const { ticket } = answer;
        if (ticket.state === 'in') return comeIn(ticket);
        shown = ticket;
        refused = false;
        until = running() + ticket.freshFor * 1000;
        ahead = ticket.serverNow ? Date.parse(ticket.serverNow) - now().getTime() : 0;
        showTicket();
        later(ticket.freshFor * 1000);
        if (who) void keepTicket(who, ticket, now().getTime()).catch(() => {});
      } catch {
        if (!stopped && mine === run) await fallBack(mine);
      }
    }

    /** Whether a host has scanned or marked them. A lost answer is made up for by the next one. */
    const ask = async () => {
      if (asking || !shown || !isOnline()) return;
      asking = true;
      try {
        const is = await door.ticketState(eventId);
        if (stopped || !shown || is.in === (shown.state === 'in')) return;
        if (is.in)
          return comeIn({ state: 'in', at: is.at ?? now().toISOString(), event: shown.event });
        // A host took the mark back: the ticket works again.
        shown = null;
        void open();
      } catch {
        // Asked again in 3 seconds.
      } finally {
        asking = false;
      }
    };
    /** By the server's clock, where it said what that is. */
    const canBeScanned = () => {
      if (shown?.state !== 'ready') return false;
      const at = now().getTime() + ahead;
      return at >= Date.parse(shown.opensAt) && at < Date.parse(shown.event.endsAt);
    };

    void open();
    const count = setInterval(() => {
      if (shown?.state === 'ready' && until !== null) showTicket();
    }, 250);
    const poll = setInterval(() => {
      if (inFront() && canBeScanned()) void ask();
    }, ASK_MS);
    /** Back in front: the code may have run out meanwhile. */
    const back = () => {
      if (shown?.state === 'in') return;
      if (unsure || refused || until === null || running() >= until) void open();
    };
    const front = AppState.addEventListener('change', (now_) => {
      if (now_ === 'background') {
        unsure = true;
        clearTimeout(next);
      } else if (now_ === 'active' && unsure) back();
    });
    const stops = [
      door.watchTicket(eventId, () => void ask()),
      // Cancelled, given up on another screen, or somebody else is signed in.
      watch(['account', 'events'], () => void open()),
      onBackOnline(() => void open()),
      watchConnection(() => {
        if (!isOnline()) void fallBack(run);
      }),
      screen?.onFocus(back) ?? (() => {}),
      () => front.remove(),
    ];
    return () => {
      stopped = true;
      clearTimeout(next);
      clearInterval(count);
      clearInterval(poll);
      stops.forEach((stop) => stop());
    };
  }, [eventId, screen]);

  return state.of === eventId ? state.is : NOTHING;
}
