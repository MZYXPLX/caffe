import { useCallback, useMemo, useState, type SetStateAction } from 'react';

import { lockCounter, type CounterConfig, type Shift } from './counter';
import type { CounterSource } from './counterSource';
import type { LastVisit, Unanswered } from './staffCopy';
import { useIdleLock } from './useIdleLock';

/** A shift ends by itself after this long (D47). The server ends it too, on its own clock. */
export const SHIFT_MS = 12 * 60 * 60 * 1000;

/**
 * Why the phone is back on the name list: the shift ended, nobody used the phone, or the person
 * tapped is no longer on the staff, or no longer the owner that turning counter mode off takes.
 * `endedFirst`: the server ended it before something the barista had just tapped, which did not
 * happen; `endedUnsure`: an earlier try of it had got no answer.
 */
export type ShiftNotice = 'ended' | 'endedFirst' | 'endedUnsure' | 'idle' | 'notStaff' | 'notOwner';

export type CounterShift = {
  /** The open shift, or null while the phone is locked. */
  shift: Shift | null;
  notice: ShiftNotice | null;
  /** The last visit this phone recorded. It outlives the shift, so the next barista can undo it. */
  lastVisit: LastVisit | null;
  setLastVisit(next: SetStateAction<LastVisit | null>): void;
  /** The tries that got no answer, one for each customer. They outlive the shift too. */
  unanswered: readonly Unanswered[];
  setUnanswered(next: readonly Unanswered[]): void;
  openShift(shift: Shift): void;
  /** Locks the phone: on the server too, and back to the name list with a line saying why. */
  endShift(why: ShiftNotice): void;
  setNotice(notice: ShiftNotice | null): void;
  /** Every touch on the counter: the 10 minutes without use start again. */
  poke(): void;
  /** The phone is no longer a counter: nothing of its shifts stays in memory. */
  forget(): void;
};

/** What the counter phone holds in memory, for the counter it was when it held it. */
type Held = {
  deviceId: string;
  source: CounterSource;
  shift: Shift | null;
  /** When the shift's 12 hours are up, on the counter's clock: the phone's and server's may differ. */
  endsAt: number | null;
  notice: ShiftNotice | null;
  lastVisit: LastVisit | null;
  unanswered: readonly Unanswered[];
};

const NONE: readonly Unanswered[] = [];

/**
 * The open shift on the counter phone. It lives above the screens, so the shift stays open when
 * the counter is not what the phone is showing (the preview page, or a customer's side, in dev and
 * staging), and still locks after 10 minutes without a touch there or after 12 hours. In memory
 * only: a restart always starts locked.
 */
export function useCounterShift(
  source: CounterSource | null,
  config: CounterConfig | null,
): CounterShift {
  const [held, setHeld] = useState<Held | null>(null);
  const deviceId = config?.deviceId ?? null;
  const mine = held && held.deviceId === deviceId && held.source === source ? held : null;

  const change = useCallback(
    (next: (now: Held) => Partial<Held>) => {
      if (!source || !deviceId) return;
      setHeld((now) => {
        const from: Held =
          now && now.deviceId === deviceId && now.source === source
            ? now
            : {
                deviceId,
                source,
                shift: null,
                endsAt: null,
                notice: null,
                lastVisit: null,
                unanswered: NONE,
              };
        return { ...from, ...next(from) };
      });
    },
    [source, deviceId],
  );

  /** Locks whichever counter the shift is on, showing or not. */
  const lock = useCallback(
    (why: ShiftNotice) => {
      if (!held?.shift) return;
      void lockCounter(held.source, held.shift.token);
      setHeld((now) =>
        now?.shift === held.shift ? { ...now, shift: null, endsAt: null, notice: why } : now,
      );
    },
    [held],
  );

  const poke = useIdleLock({
    active: Boolean(held?.shift),
    onIdle: () => lock('idle'),
    endsAt: held?.endsAt ?? null,
    onEnd: () => lock('ended'),
    clock: held?.source,
  });

  const setLastVisit = useCallback(
    (next: SetStateAction<LastVisit | null>) =>
      change((now) => ({ lastVisit: typeof next === 'function' ? next(now.lastVisit) : next })),
    [change],
  );
  const setUnanswered = useCallback(
    (unanswered: readonly Unanswered[]) => change(() => ({ unanswered })),
    [change],
  );
  const openShift = useCallback(
    (shift: Shift) =>
      change(() => ({ shift, endsAt: source ? source.now() + SHIFT_MS : null, notice: null })),
    [change, source],
  );
  const setNotice = useCallback(
    (notice: ShiftNotice | null) => change(() => ({ notice })),
    [change],
  );
  const forget = useCallback(() => setHeld(null), []);

  return useMemo(
    () => ({
      shift: mine?.shift ?? null,
      notice: mine?.notice ?? null,
      lastVisit: mine?.lastVisit ?? null,
      setLastVisit,
      unanswered: mine?.unanswered ?? NONE,
      setUnanswered,
      openShift,
      endShift: lock,
      setNotice,
      poke,
      forget,
    }),
    [mine, setLastVisit, setUnanswered, openShift, lock, setNotice, poke, forget],
  );
}
