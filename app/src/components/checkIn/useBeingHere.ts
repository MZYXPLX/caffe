// "Check in", the answer about friends, and "I've left", once for a screen: the map's bubble, its box, the
// café's sheet and its page say the same (docs/LAUNCH-FLOWS.md, flow 7). Whether the phone is within 150 m
// is looked at before the button is there (`cafeButtons`); where it is goes no further than that.
import { uuid } from 'expo';
import { useRouter } from 'expo-router';
import { useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

import {
  checkInData,
  dataNow,
  useCheckIn,
  type CheckIn,
  type CheckInRefusal,
  type MapCafe,
} from '../../data';
import { useAuthIfAny } from '../../lib/auth';
import { untilText } from '../../lib/beingHere';
import { noInternet } from '../../lib/connection';
import { haptics } from '../../lib/haptics';
import { cafePath } from '../cafe/cafePath';
import { signInHref } from '../SignInGate';

/** 9.11. Nothing is kept to send later: they may have left by then. */
export const NOT_CHECKED_IN = "No connection, so you're not checked in yet.";
const AGAIN = 'Could not do that. Try again.';
const STOPPED = 'You cannot check in now. The Commotion team stopped this for you.';

const REFUSED: Record<Exclude<CheckInRefusal, 'signed_out'>, string> = {
  suspended: STOPPED,
  not_found: 'You cannot check in at this café now.',
  day_limit: 'You have checked in at 5 cafés today. You can check in again tomorrow.',
  too_often: 'You have checked in too many times today. You can check in again tomorrow.',
  over: 'This check-in is over. Check in again.',
  hangout_on: 'Your hangout is on at another café, and would end.',
};

/** Why something was not done, for the line above the buttons of that café. */
export type HereProblem = { cafeId: string; text: string; offline: boolean };

export type BeingHere = {
  /** Where they are checked in now, or null. */
  mine: CheckIn | null;
  /** Nobody has answered yet whether they are checked in. */
  waiting: boolean;
  /** Something is on its way: a second tap does nothing. */
  busy: boolean;
  problem: HereProblem | null;
  /** Gives the check-in, or null when it was not made: `problem` says why. */
  checkIn: (cafe: Pick<MapCafe, 'id' | 'name'>) => Promise<CheckIn | null>;
  /** The answer to "Allow friends to see you're here". False when it was not taken. */
  answer: (share: boolean) => Promise<boolean>;
  leave: () => Promise<void>;
};

/**
 * What a person did last, for every screen that shows it: the map under a café's page has its answer
 * before it is read again. `declined`: the check-in they said "Not now" to. It is not asked again, also
 * when the no did not get through.
 */
type Done = { n: number; mine: CheckIn | null; declined: string | null };
let done: Done = { n: 0, mine: null, declined: null };
const listeners = new Set<() => void>();
function setDone(next: Partial<Done>) {
  done = { ...done, ...next, n: 'mine' in next ? done.n + 1 : done.n };
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
const lastDone = () => done;

const say = (words: string) => AccessibilityInfo.announceForAccessibility(words);

export function useBeingHere(): BeingHere {
  const router = useRouter();
  const signedOut = useAuthIfAny()?.status === 'signedOut';
  const { loaded } = useCheckIn();
  const read = loaded.status === 'ready' ? loaded.data : undefined;
  // What a write answered stands until the next read. A read that failed changes nothing: they are where
  // they said, until its time.
  const last = useSyncExternalStore(subscribe, lastDone, lastDone);
  const [known, setKnown] = useState<{ read?: CheckIn | null; n: number; mine: CheckIn | null }>({
    n: last.n,
    mine: null,
  });
  let now = known;
  if (last.n !== now.n) now = { ...now, n: last.n, mine: last.mine };
  else if (read !== undefined && read !== now.read) now = { ...now, read, mine: read };
  if (now !== known) setKnown(now);
  const [problem, setProblem] = useState<HereProblem | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  const on = now.mine && now.mine.on && Date.parse(now.mine.until) > dataNow().getTime();
  const mine = !on
    ? null
    : now.mine!.share === null && now.mine!.id === last.declined
      ? { ...now.mine!, share: false }
      : now.mine!;

  async function once<T>(otherwise: T, job: () => Promise<T>): Promise<T> {
    if (running.current) return otherwise;
    running.current = true;
    setBusy(true);
    setProblem(null);
    try {
      return await job();
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  const learn = (next: CheckIn | null) => setDone({ mine: next });
  function tell(cafeId: string, text: string, offline = false) {
    setProblem({ cafeId, text, offline });
    say(text);
  }
  const askToSignIn = (cafeId: string) =>
    router.push(signInHref(cafePath(cafeId, 'checkIn'), 'checkIn'));

  return {
    mine,
    waiting: loaded.status === 'loading' && now.mine === null,
    busy,
    problem,
    checkIn: async (cafe) => {
      if (signedOut) {
        askToSignIn(cafe.id);
        return null;
      }
      return once<CheckIn | null>(null, async () => {
        if (noInternet()) {
          tell(cafe.id, NOT_CHECKED_IN, true);
          return null;
        }
        // Each tap is a new one. Still checked in here gives the one there is.
        const made = await checkInData()
          .checkIn(cafe.id, uuid.v4())
          .catch(() => null);
        if (!made) {
          if (noInternet()) tell(cafe.id, NOT_CHECKED_IN, true);
          else tell(cafe.id, 'Could not check you in. Try again.');
          return null;
        }
        if (!made.ok) {
          if (made.reason === 'signed_out') askToSignIn(cafe.id);
          else tell(cafe.id, REFUSED[made.reason]);
          return null;
        }
        learn(made.checkIn);
        haptics.success();
        say(`You're checked in at ${cafe.name}`);
        return made.checkIn;
      });
    },
    answer: async (share) => {
      if (!mine) return false;
      const { id, cafe, until } = mine;
      return once(false, async () => {
        if (!share) setDone({ declined: id });
        const made = await checkInData()
          .share(id, share)
          .catch(() => null);
        if (made?.ok) {
          learn(made.checkIn);
          if (share) say(`Friends can see you're here, ${untilText(until)}`);
          return true;
        }
        // Nobody sees them before a yes, so a no that did not get through changes nothing.
        if (!share) return true;
        if (!made) {
          if (noInternet()) tell(cafe.id, "No connection, so friends can't see you yet.", true);
          else tell(cafe.id, AGAIN);
        } else if (made.reason === 'signed_out') askToSignIn(cafe.id);
        else {
          if (made.reason !== 'suspended') learn(null);
          tell(cafe.id, made.reason === 'suspended' ? STOPPED : REFUSED.over);
        }
        return false;
      });
    },
    leave: async () => {
      if (!mine) return;
      const { id, cafe, until } = mine;
      await once(undefined, async () => {
        try {
          learn(await checkInData().leave(id));
          say("Friends don't see you here any more");
        } catch {
          if (noInternet()) {
            tell(cafe.id, `No connection, so friends may still see you ${untilText(until)}.`, true);
          } else tell(cafe.id, AGAIN);
        }
      });
    },
  };
}
