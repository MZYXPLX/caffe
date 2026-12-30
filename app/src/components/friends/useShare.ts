// Sharing one order's punches (10.8 to 10.10): who was chosen, sending it, and what came of it. All of it
// stands above the screen that shows it, so a read that fails in between forgets nobody who was chosen, and
// trying again after a lost answer sends the same request: it shares once.
import { useEffect, useRef, useState } from 'react';

import {
  dataNow,
  friendsData,
  useShareOptions,
  type ShareAfter,
  type ShareDone,
  type ShareOptions,
  type ShareRefusal,
  type ShareWish,
} from '../../data';
import { noInternet } from '../../lib/connection';
import { newRequestId, refusedText, SHARE_NOT_KNOWN, SHARE_OFFLINE } from '../../lib/friends';
import { haptics } from '../../lib/haptics';

/** How many punches each friend gets, by their id. */
export type Picked = Readonly<Record<string, number>>;

export type Share = ReturnType<typeof useShare>;

export function useShare(visitId: string, startWith: Picked) {
  const { loaded, retry, refresh } = useShareOptions(visitId);
  const [picked, setPicked] = useState(startWith);
  const [error, setError] = useState<string | null>(null);
  /** What was on screen when it was sent. It stays until the answer: sharing itself moves the order. */
  const [sent, setSent] = useState<ShareOptions | null>(null);
  const [refused, setRefused] = useState<{ on: ShareOptions; reason: ShareRefusal } | null>(null);
  const [done, setDone] = useState<{ made: ShareDone; order: ShareOptions } | null>(null);
  const request = useRef<{ what: string; id: string } | null>(null);

  const read = loaded.status === 'ready' ? loaded.data : null;
  const order = sent ?? read;
  const late = useLate(order?.until);

  const send = async (wishes: ShareWish[], loses: ShareAfter['loses']) => {
    if (!read || sent) return;
    if (noInternet()) return setError(SHARE_OFFLINE);
    const ids = loses.map((reward) => reward.id);
    const what = JSON.stringify([wishes, ids]);
    if (request.current?.what !== what) request.current = { what, id: newRequestId() };
    setSent(read);
    setError(null);
    const answer = await friendsData()
      .share(visitId, wishes, ids, request.current.id)
      .catch(() => null);
    setSent(null);
    if (answer?.ok) {
      haptics.success();
      return setDone({ made: answer.data, order: read });
    }
    haptics.warning();
    if (answer) {
      // A new yes to what is true now is a new request.
      request.current = null;
      setRefused({ on: read, reason: answer.reason });
    }
    setError(answer ? refusedText(answer.reason) : SHARE_NOT_KNOWN);
    refresh();
  };

  return {
    /** What shows: a failed or first read, or the order; null when it is not theirs. */
    status: sent ? ('ready' as const) : loaded.status,
    order,
    /** The 24 hours are over. What was sent in time waits for its answer. */
    late: late && !sent,
    retry,
    picked,
    pick: (id: string, punches: number) => {
      setError(null);
      setPicked((was) => ({ ...was, [id]: punches }));
    },
    send,
    sending: sent !== null,
    /** Nothing can be sent on what was just refused: the order is being read again. */
    busy: sent !== null || (refused !== null && refused.on === read),
    error,
    refused: refused?.reason,
    done,
  };
}

/** Whether the 24 hours are over, also when they run out while the screen is open. */
function useLate(until: string | undefined): boolean {
  const [over, setOver] = useState<string | null>(null);
  useEffect(() => {
    if (!until) return;
    const left = Date.parse(until) - dataNow().getTime();
    const timer = setTimeout(() => setOver(until), Math.max(0, left));
    return () => clearTimeout(timer);
  }, [until]);
  return until !== undefined && over === until;
}
