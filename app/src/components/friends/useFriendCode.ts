// My friend code on screen: the server's code, renewed a minute before it runs out, so the one that
// shows always works. Asked again when the app comes back to the front, and every few seconds after a
// failure, for as long as the old one still works.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { dataNow, friendsData, type Friend } from '../../data';
import { onBackOnline } from '../../lib/connection';

/** A code shows for 4 minutes and works for one more. */
export const SHOWN_MS = 4 * 60_000;
const SPARE_MS = 60_000;
/** Never asks more often than this, also on a phone whose clock is wrong. */
const LEAST_MS = 10_000;
const RETRY_MS = 5_000;

type Shown = {
  /** Goes up with each new code, as a pass's code window does. */
  turn: number;
  links: Readonly<Record<number, string>>;
  nextAt: number;
  diesAt: number;
};

export type FriendCodeState = {
  shown: Shown | null;
  secondsLeft: number;
  /** The code on screen ran out and there is no new one yet. */
  expired: boolean;
  failed: boolean;
  renew: () => void;
};

/** `startExpired`: boards, a code that ran out while the app was away. */
export function useFriendCode(startExpired = false): FriendCodeState {
  const [dead, setDead] = useState(startExpired);
  const [shown, setShown] = useState<Shown | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const due = useRef(0);
  const asking = useRef(false);
  const showing = useRef(true);

  const renew = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    const code = await friendsData()
      .code()
      .catch(() => null);
    asking.current = false;
    if (!showing.current) return;
    const at = Date.now();
    setNow(at);
    setFailed(code === null);
    due.current = at + RETRY_MS;
    if (!code) return;
    const left = Date.parse(code.refreshAt) - dataNow().getTime();
    const nextAt = at + Math.min(SHOWN_MS, Math.max(LEAST_MS, left));
    due.current = nextAt;
    setShown((was) => {
      const same = was && was.links[was.turn] === code.link;
      const turn = same ? was.turn : (was?.turn ?? 0) + 1;
      // The old one stays a moment, for the fade.
      const links = was
        ? { [was.turn]: was.links[was.turn]!, [turn]: code.link }
        : { [turn]: code.link };
      return { turn, links, nextAt, diesAt: nextAt + SPARE_MS };
    });
  }, []);

  useEffect(() => {
    showing.current = true;
    const tick = () => {
      setNow(Date.now());
      if (Date.now() >= due.current) void renew();
    };
    tick();
    const timer = setInterval(tick, 1000);
    const front = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick();
    });
    const back = onBackOnline(() => void renew());
    return () => {
      showing.current = false;
      clearInterval(timer);
      front.remove();
      back();
    };
  }, [renew]);

  return {
    shown,
    secondsLeft: shown ? Math.max(0, Math.ceil((shown.nextAt - now) / 1000)) : 0,
    expired: dead || (shown !== null && now >= shown.diesAt),
    failed,
    renew: useCallback(() => {
      setDead(false);
      void renew();
    }, [renew]),
  };
}

/** How often the code's screen asks who scanned it: the other phone tells this one nothing. */
export const ADDED_POLL_MS = 4_000;

/** The friends added since the code came on screen, the newest first. */
export function useJustAdded(): Friend[] {
  const [added, setAdded] = useState<Friend[]>([]);
  useEffect(() => {
    let active = true;
    let before: Set<string> | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      const list =
        AppState.currentState === 'background'
          ? null
          : await friendsData()
              .list()
              .catch(() => null);
      if (!active) return;
      if (list) {
        const known = (before ??= new Set(list.map((f) => f.id)));
        const fresh = list
          .filter((f) => !known.has(f.id))
          .sort((a, b) => Date.parse(b.since) - Date.parse(a.since));
        setAdded((was) =>
          was.length === fresh.length && was.every((f, i) => f.id === fresh[i]!.id) ? was : fresh,
        );
      }
      timer = setTimeout(() => void look(), ADDED_POLL_MS);
    };
    void look();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);
  return added;
}
