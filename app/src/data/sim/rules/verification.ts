// The rules for verifying a person, as the server has them (docs/contracts/verification.md): one
// request waiting at a time, 3 requests and 10 starts in 24 hours, and 15 minutes for each try. Pure.
import type { Answer, MyVerification, Turn, VerificationTry } from '../../types/verification';
import { DAY_MS, MINUTE_MS } from '../time';
import type { SimVerification, VerificationPart, World } from '../types';
import { NOT_STARTED } from '../seed/verification';
import { sendPush } from './inbox';

const SENDS_A_DAY = 3;
const STARTS_A_DAY = 10;
const TRY_MS = 15 * MINUTE_MS;

type Act<T> = { part: VerificationPart; result: Answer<T> };
const refuse = (part: VerificationPart, reason: string): Act<never> => ({
  part,
  result: { ok: false, reason },
});

export const verificationOf = (part: VerificationPart, id: string): SimVerification =>
  part.people[id] ?? NOT_STARTED;
/** What `private.is_verified` answers. */
export const isVerified = (part: VerificationPart, id: string): boolean =>
  verificationOf(part, id).verified;

const withPerson = (
  part: VerificationPart,
  id: string,
  change: Partial<SimVerification>,
): VerificationPart => ({
  ...part,
  people: { ...part.people, [id]: { ...verificationOf(part, id), ...change } },
});

const inADay = (times: number[], now: number) => times.filter((at) => at > now - DAY_MS);
/** When there is room again under a limit; null while there is. */
function fullUntil(times: number[], limit: number, now: number): number | null {
  const recent = inADay(times, now);
  return recent.length < limit ? null : recent[recent.length - limit]! + DAY_MS;
}

export function mineOf(
  part: VerificationPart,
  me: string,
  now: number,
  pictureOf: (id: string) => string | null,
): MyVerification {
  const mine = verificationOf(part, me);
  const until = Math.max(
    fullUntil(mine.sends, SENDS_A_DAY, now) ?? 0,
    fullUntil(mine.starts, STARTS_A_DAY, now) ?? 0,
  );
  const blockedBy = mine.suspended
    ? 'suspended'
    : mine.state === 'waiting'
      ? 'waiting'
      : until > 0
        ? 'limit'
        : null;
  return {
    verified: mine.verified,
    state: mine.state,
    saysWoman: mine.saysWoman,
    declined: mine.state === 'declined' ? mine.declined : null,
    picture: mine.verified ? pictureOf(me) : null,
    canStart: blockedBy === null,
    blockedBy,
    againAt: blockedBy === 'limit' ? new Date(until).toISOString() : null,
    hours: { from: '12:00', to: '22:00' },
  };
}

export function startTry(part: VerificationPart, me: string, now: number): Act<VerificationTry> {
  const { blockedBy } = mineOf(part, me, now, () => null);
  if (blockedBy) return refuse(part, blockedBy);
  const seq = part.seq + 1;
  const id = `try-${seq}`;
  // The server picks at random. Here the two orders take turns, so both are easy to see.
  const turns: Turn[] = seq % 2 ? ['straight', 'left', 'right'] : ['straight', 'right', 'left'];
  const next = withPerson(part, me, {
    open: { id, turns, until: now + TRY_MS },
    starts: [...inADay(verificationOf(part, me).starts, now), now],
  });
  return {
    part: { ...next, seq, counts: { ...part.counts, started: part.counts.started + 1 } },
    result: {
      ok: true,
      value: {
        id,
        turns,
        video: {
          bucket: 'verification-videos',
          path: `${me}/${id}/video`,
          maxBytes: 20 * 1024 * 1024,
          minSeconds: 2,
          maxSeconds: 20,
        },
        picture: { bucket: 'verification-pictures', path: `${me}/${id}/picture` },
      },
    },
  };
}

export function sendTry(
  part: VerificationPart,
  me: string,
  id: string,
  woman: boolean,
  now: number,
): Act<null> {
  const mine = verificationOf(part, me);
  if (mine.suspended) return refuse(part, 'suspended');
  // Sent already, and only the answer was lost.
  if (!mine.open && mine.state === 'waiting') return { part, result: { ok: true, value: null } };
  if (mine.open?.id !== id || mine.open.until < now) return refuse(part, 'expired');
  const next = withPerson(part, me, {
    state: 'waiting',
    saysWoman: woman,
    declined: null,
    open: null,
    sends: [...inADay(mine.sends, now), now],
  });
  return {
    part: { ...next, counts: { ...part.counts, finished: part.counts.finished + 1 } },
    result: { ok: true, value: null },
  };
}

export const countStep = (part: VerificationPart, step: 'seen' | 'not_now'): VerificationPart => ({
  ...part,
  counts: { ...part.counts, [step]: part.counts[step] + 1 },
});

/** The preview page plays the reviewer. Only a request that waits can be answered. */
export function answerRequest(
  world: World,
  me: string,
  approve: boolean,
  now: number,
): Pick<World, 'verification' | 'inbox'> | null {
  if (verificationOf(world.verification, me).state !== 'waiting') return null;
  const declined = { text: 'The turns do not match what was asked', note: '' };
  return {
    verification: withPerson(
      world.verification,
      me,
      approve
        ? { state: 'approved', verified: true, declined: null }
        : { state: 'declined', declined },
    ),
    inbox: sendPush(
      world.inbox,
      {
        userId: me,
        kind: 'community',
        title: approve ? 'You are verified' : 'We could not verify you yet',
        body: approve ? 'You can join events and hangouts now.' : `${declined.text}.`,
        link: '/verify',
      },
      now,
    ),
  };
}

export function forgetVerification(part: VerificationPart, id: string): VerificationPart {
  const { [id]: _gone, ...people } = part.people;
  return { ...part, people };
}
