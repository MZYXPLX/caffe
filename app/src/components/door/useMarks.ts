// Marking by hand (11.7): a tap shows at once and is sent behind it. What does not reach the server goes back
// with a line that says so; nothing waits on the phone to be sent later. The rows keep the order they had when
// the screen opened, so that none moves away under the finger.
import { useCallback, useEffect, useRef, useState } from 'react';

import { doorData, type Door, type DoorCount, type DoorGuest, type MarkAnswer } from '../../data';
import { haptics } from '../../lib/haptics';
import { say } from '../verify/parts';
import { GUEST } from './copy';

type Refusal = Extract<MarkAnswer, { ok: false }>['why'];

type Mark = {
  how: DoorGuest['how'];
  at: string | null;
  /** On its way to the server. */
  sending: boolean;
  /** It did not get there, and the row is as it was. */
  failed: Refusal | null;
  /** The list that was on screen when the answer came: a newer one knows better. */
  list: Door;
};

export type MarkRow = DoorGuest & { failed: Refusal | null };

export function useMarks(
  door: Door,
  /** The newest count of any phone: a list that says another one is on its way out. */
  counted: DoorCount | null,
  onNotHost: () => void,
) {
  const eventId = door.event.id;
  const [marks, setMarks] = useState<ReadonlyMap<string, Mark>>(new Map());
  const [order, setOrder] = useState(() => door.people.map((p) => p.key));
  const latest = useRef(new Map<string, number>());
  const queue = useRef(new Map<string, Promise<void>>());
  const shown = useRef(door);
  useEffect(() => {
    shown.current = door;
  }, [door]);

  // Somebody who got a place since the screen opened comes at the end.
  const added = door.people.map((p) => p.key).filter((key) => !order.includes(key));
  if (added.length > 0) setOrder([...order, ...added]);

  const current = !counted || (counted.here === door.here && counted.guests === door.guests);
  const known = new Map(door.people.map((p) => [p.key, p]));
  const rows: MarkRow[] = [...order, ...added].flatMap((key): MarkRow[] => {
    const person = known.get(key);
    if (!person) return [];
    const mark = marks.get(key);
    // Until a list that was read after the answer is here.
    if (!mark || !(mark.sending || mark.list === door || !current)) {
      return [{ ...person, failed: null }];
    }
    if (mark.failed) return [{ ...person, failed: mark.failed }];
    return [{ ...person, how: mark.how, at: mark.at, failed: null }];
  });

  const toggle = useCallback(
    (row: MarkRow) => {
      if (row.how === 'scan') return;
      const { key } = row;
      const came = row.how === null;
      const turn = (latest.current.get(key) ?? 0) + 1;
      latest.current.set(key, turn);
      const write = (mark: Omit<Mark, 'list'>) =>
        setMarks((now) => new Map(now).set(key, { ...mark, list: shown.current }));
      write({ how: came ? 'hand' : null, at: null, sending: true, failed: null });
      haptics.light();

      // One after the other for each person: the last tap is what stands.
      const send = async () => {
        if (latest.current.get(key) !== turn) return;
        const answer = await doorData().mark(eventId, key, came);
        if (latest.current.get(key) !== turn) return;
        if (answer.ok) return write({ ...answer, sending: false, failed: null });
        if (answer.why === 'notHost') return onNotHost();
        if (answer.why === 'scanned') {
          return write({ how: 'scan', at: null, sending: false, failed: null });
        }
        write({ how: null, at: null, sending: false, failed: answer.why });
        haptics.warning();
        say(`${row.name ?? GUEST}. ${FAILED[answer.why]}`);
      };
      const before = queue.current.get(key) ?? Promise.resolve();
      queue.current.set(key, before.then(send));
    },
    [eventId, onNotHost],
  );

  const here = rows.filter((row) => row.how !== null).length;
  return { rows, toggle, count: { here, guests: Math.max(rows.length, door.guests) } };
}

/** The line under a name whose mark did not get there. */
export const FAILED: Record<Refusal, string> = {
  offline: 'Not saved. Tap to try again.',
  gone: 'Gave up their place.',
  closed: 'Not saved. People can no longer be marked.',
  scanned: '',
  notHost: '',
};
