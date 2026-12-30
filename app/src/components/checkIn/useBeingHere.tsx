// "Check in", the answer about friends, and "I've left", once for a screen: the map's bubble, its box, the
// café's sheet and its page say the same (docs/LAUNCH-FLOWS.md, flow 7). Whether the phone is within 150 m
// is looked at before the button is there (`cafeButtons`); where it is goes no further than that.
import { uuid } from 'expo';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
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
import { SureSheet } from '../hangouts/parts';
import { signInHref } from '../SignInGate';

/** 9.11. Nothing is kept to send later: they may have left by then. */
export const NOT_CHECKED_IN = "No connection, so you're not checked in yet.";
const AGAIN = 'Could not do that. Try again.';
const STOPPED = 'You cannot check in now. The Commotion team stopped this for you.';

const REFUSED: Record<Exclude<CheckInRefusal, 'signed_out' | 'hangout_on'>, string> = {
  suspended: STOPPED,
  not_found: 'You cannot check in at this café now.',
  day_limit: 'You have checked in at 5 cafés today. You can check in again tomorrow.',
  too_often: 'You have checked in too many times today. You can check in again tomorrow.',
  over: 'This check-in is over. Check in again.',
};

/** The question before a check-in that ends their hangout. `from`: where that is, when the phone knows. */
type Ending = { cafe: string; from: string | null; answer: (yes: boolean) => void };

/** Why something was not done, for the line above the buttons of that café. */
export type HereProblem = { cafeId: string; text: string; offline: boolean };

export type BeingHere = {
  /** Where they are checked in now, or null. */
  mine: CheckIn | null;
  /** Nobody has answered yet whether they are checked in. */
  waiting: boolean;
  /** It could not be asked, and this phone does not know. */
  failed: boolean;
  /** Something is on its way: a second tap does nothing. */
  busy: boolean;
  problem: HereProblem | null;
  /**
   * Gives the check-in, or null when it was not made: `problem` says why. With their hangout on at another
   * café it asks first, because that ends too.
   */
  checkIn: (cafe: Pick<MapCafe, 'id' | 'name'>) => Promise<CheckIn | null>;
  /** The answer to "Allow friends to see you're here". False when it was not taken. */
  answer: (share: boolean) => Promise<boolean>;
  /** "I've left": their hangout ends with it. True when it was done. */
  leave: () => Promise<boolean>;
  /** The one question it asks. Draw it beside the screen's content. */
  sheets: ReactNode;
};

/**
 * What a person did last, for every screen that shows it: the map under a café's page has its answer
 * before it is read again. `declined`: the check-in they said "Not now" to. It is not asked again, also
 * when the no did not get through. `hangout`: theirs that is on, from the check-in `of`. A read leaves it
 * out without internet, and theirs is on all the same.
 */
type Done = {
  n: number;
  mine: CheckIn | null;
  declined: string | null;
  hangout: { of: string; is: NonNullable<CheckIn['hangout']> } | null;
};
let done: Done = { n: 0, mine: null, declined: null, hangout: null };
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

/** They started a hangout here: every screen knows before it reads again. The check-in lasts as long. */
export const hangoutStarted = (mine: CheckIn) => setDone({ mine });

function keepHangout({ id, hangout }: CheckIn) {
  if (done.hangout?.is.id !== hangout?.id) {
    setDone({ hangout: hangout ? { of: id, is: hangout } : null });
  }
}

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
  // Whoever holds the phone now may be somebody else.
  useEffect(() => {
    if (signedOut) setDone({ mine: null, declined: null, hangout: null });
  }, [signedOut]);
  const [problem, setProblem] = useState<HereProblem | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  const on = now.mine && now.mine.on && Date.parse(now.mine.until) > dataNow().getTime();
  const said =
    on && now.mine!.share === null && now.mine!.id === last.declined
      ? { ...now.mine!, share: false }
      : now.mine;
  const kept = noInternet() && last.hangout?.of === said?.id ? last.hangout : null;
  const mine =
    !on || signedOut
      ? null
      : kept && !said!.hangout
        ? { ...said!, hangout: { ...kept!.is, waiting: 0 } }
        : said;
  const { mine: heard } = now;
  useEffect(() => {
    if (heard && !noInternet()) keepHangout(heard);
  }, [heard]);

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
  /** 'hangout_on': the server knows of a hangout that this phone did not. */
  const make = (cafe: Pick<MapCafe, 'id' | 'name'>, endHangout: boolean) =>
    once<CheckIn | 'hangout_on' | null>(null, async () => {
      if (noInternet()) {
        tell(cafe.id, NOT_CHECKED_IN, true);
        return null;
      }
      // Each tap is a new one. Still checked in here gives the one there is.
      const made = await checkInData()
        .checkIn(cafe.id, uuid.v4(), { endHangout })
        .catch(() => null);
      if (!made) {
        if (noInternet()) tell(cafe.id, NOT_CHECKED_IN, true);
        else tell(cafe.id, 'Could not check you in. Try again.');
        return null;
      }
      if (!made.ok) {
        if (made.reason === 'signed_out') askToSignIn(cafe.id);
        else if (made.reason === 'hangout_on') return 'hangout_on';
        else tell(cafe.id, REFUSED[made.reason]);
        return null;
      }
      learn(made.checkIn);
      haptics.success();
      say(`You're checked in at ${cafe.name}`);
      return made.checkIn;
    });

  /** Checking in here ends the hangout they have on somewhere else. */
  const [ending, setEnding] = useState<Ending | null>(null);
  const sure = (cafe: string, from: string | null) =>
    new Promise<boolean>((resolve) => {
      setEnding({
        cafe,
        from,
        answer: (yes) => {
          setEnding(null);
          resolve(yes);
        },
      });
    });

  const askToSignIn = (cafeId: string) =>
    router.push(signInHref(cafePath(cafeId, 'checkIn'), 'checkIn'));

  return {
    mine,
    waiting: loaded.status === 'loading' && now.mine === null,
    failed: mine === null && (loaded.status === 'error' || noInternet()),
    busy,
    problem,
    checkIn: async (cafe) => {
      if (signedOut) {
        askToSignIn(cafe.id);
        return null;
      }
      const elsewhere = mine?.hangout && mine.cafe.id !== cafe.id ? mine.cafe.name : null;
      if (elsewhere && !(await sure(cafe.name, elsewhere))) return null;
      const made = await make(cafe, elsewhere !== null);
      if (made !== 'hangout_on') return made;
      if (!(await sure(cafe.name, null))) return null;
      const again = await make(cafe, true);
      return again === 'hangout_on' ? null : again;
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
      if (!mine) return false;
      const { id, cafe, until, hangout } = mine;
      return once(false, async () => {
        try {
          learn(await checkInData().leave(id));
          say(hangout ? 'Your hangout is over' : "Friends don't see you here any more");
          return true;
        } catch {
          if (!noInternet()) tell(cafe.id, AGAIN);
          else {
            const still = hangout
              ? 'No connection, so your hangout is still on.'
              : `No connection, so friends may still see you ${untilText(until)}.`;
            tell(cafe.id, still, true);
          }
          return false;
        }
      });
    },
    sheets: ending ? (
      <SureSheet
        visible
        title={`Check in at ${ending.cafe}?`}
        body={`This ends your hangout${ending.from ? ` at ${ending.from}` : ''}. Whoever is coming is told.`}
        yes="Check in here"
        no="Keep my hangout"
        busy={false}
        error={null}
        onYes={() => ending.answer(true)}
        onNo={() => ending.answer(false)}
        testID="end-hangout"
      />
    ) : null,
  };
}
