// Verifying a person: following a face through the turns, sending with a safe retry, the server's rules
// as the simulated world has them, and the live source.
import { AYESHA } from '../src/data/invented';
import {
  liveVerification,
  storageAnswer,
  type MyVerificationJson,
} from '../src/data/live/verification';
import { NOT_STARTED, seedVerification } from '../src/data/sim/seed/verification';
import { mineOf, sendTry, startTry, verificationOf } from '../src/data/sim/rules/verification';
import { emptyVerification, type Turn, type VerificationTry } from '../src/data/types/verification';
import type { TypedSupabaseClient } from '../src/lib/supabase';
import { needsVerification } from '../src/lib/verify/gate';
import { forgetOffer, offerIsDone, offerIsDue } from '../src/lib/verify/offered';
import { sendParcel, type Arrived } from '../src/lib/verify/send';
import {
  follow,
  LEFT_SIGN,
  startFollow,
  TIMED_MS,
  TURN_MS,
  type FaceSeen,
  type Follow,
} from '../src/lib/verify/turns';
import { hoursWords } from '../src/lib/verify/words';

const ORDER: Turn[] = ['straight', 'right', 'left'];
const one = (yaw: number | null): FaceSeen[] => [{ yaw, size: 100 }];

/** Plays what the camera saw, 100 ms a look; gives the end and every hint on the way. */
function play(
  looks: (index: number, now: number) => FaceSeen[],
  {
    leftSign = 1,
    timed = null,
    turns = ORDER,
  }: { leftSign?: 1 | -1 | null; timed?: number | null; turns?: Turn[] } = {},
) {
  let at: Follow = startFollow(0);
  const hints = new Set<string>();
  let now = 0;
  while (at.state === 'going' && now < 60_000) {
    now += 100;
    at = follow(at, looks(at.index, now), now, { turns, leftSign, timed });
    if (at.hint) hints.add(at.hint);
  }
  return { at, now, hints: [...hints] };
}

describe('left is the person\u2019s own left', () => {
  // ML Kit's angle is positive towards the right side of the picture it is given: the front camera's
  // own picture, not mirrored, where the right side is the person's own left.
  it('Android: positive is their left', () => {
    expect(LEFT_SIGN.android).toBe(1);
    expect(play((i) => one([0, -40, 40][i]!)).at.state).toBe('done');
    const wrong = play((i) => one([0, 40, -40][i]!));
    expect(wrong.at).toMatchObject({ state: 'missed', index: 1 });
    expect(wrong.hints).toContain('otherWay');
  });

  it('iPhone: either way counts first, then the opposite one', () => {
    expect(LEFT_SIGN.ios).toBeNull();
    const leftSign = LEFT_SIGN.ios;
    expect(play((i) => one([0, 45, 315][i]!), { leftSign }).at.state).toBe('done');
    expect(play((i) => one([0, 315, 45][i]!), { leftSign }).at.state).toBe('done');
    expect(play((i) => one([0, 45, 45][i]!), { leftSign }).at).toMatchObject({
      state: 'missed',
      index: 2,
    });
  });
});

describe('following the turns', () => {
  it('shows each turn for a second or more, and ends well inside the 20 seconds', () => {
    const { at, now } = play((i) => one([0, -40, 40][i]!));
    expect(at.state).toBe('done');
    expect(now).toBeGreaterThanOrEqual(3000);
    expect(3 * TURN_MS).toBeLessThan(20_000);
  });

  it('says what is wrong, and runs out of time', () => {
    expect(play(() => [])).toMatchObject({ at: { state: 'missed' }, hints: ['noFace'] });
    expect(play(() => [...one(0), ...one(0)]).hints).toEqual(['twoFaces']);
    expect(play((i) => one(i ? 20 : 0), { turns: ['straight', 'left'] }).hints).toEqual([
      'further',
    ]);
    // Somebody far behind is not a second face.
    expect(play((i) => [...one([0, -40, 40][i]!), { yaw: 0, size: 20 }]).at.state).toBe('done');
  });

  it('needs no face on the timer', () => {
    const { at, now } = play(() => [], { timed: TIMED_MS });
    expect(at.state).toBe('done');
    expect(now).toBe(3 * TIMED_MS);
  });
});

const TRY: VerificationTry = {
  id: 't1',
  turns: ORDER,
  video: { bucket: 'v', path: 'v1', maxBytes: 100, minSeconds: 2, maxSeconds: 20 },
  picture: { bucket: 'p', path: 'p1' },
};
const PARCEL = {
  attempt: TRY,
  picture: { uri: null, bytes: new Uint8Array([1]) },
  video: { uri: 'file:///v.mp4', seconds: 25, type: 'video/mp4' as const },
  woman: true,
};
const ok = async () => ({ ok: true as const, value: null });

describe('sending', () => {
  it('goes on from what did not arrive, and never sends a file twice', async () => {
    const mine = mineOf(seedVerification(), AYESHA.id, 0, () => null);
    const source = {
      ...emptyVerification,
      sendPicture: jest.fn(ok),
      sendVideo: jest.fn(ok).mockRejectedValueOnce(new Error('broke') as never),
      send: jest.fn(async () => ({ ok: true as const, value: mine })),
    };
    const arrived: Arrived = { picture: false, video: false };
    await expect(sendParcel(source, PARCEL, arrived, () => {})).rejects.toThrow('broke');
    expect(await sendParcel(source, PARCEL, arrived, () => {})).toEqual({ ok: true, value: mine });
    expect(source.sendPicture).toHaveBeenCalledTimes(1);
    expect(source.sendVideo).toHaveBeenCalledTimes(2);
    // The length is kept inside what the server takes.
    expect(source.send).toHaveBeenCalledWith(TRY, true, 20);
  });

  it('lets the server say why storage is closed', async () => {
    const closed = async () => ({ ok: false as const, reason: 'closed' });
    const source = {
      ...emptyVerification,
      sendPicture: closed,
      sendVideo: closed,
      send: async () => ({ ok: false as const, reason: 'expired' }),
    };
    expect(await sendParcel(source, PARCEL, { picture: false, video: false }, () => {})).toEqual({
      ok: false,
      reason: 'expired',
    });
  });

  it('reads storage\u2019s answers', () => {
    expect(storageAnswer(200, '')).toEqual({ ok: true, value: null });
    expect(storageAnswer(400, '{"statusCode":"409","error":"Duplicate"}').ok).toBe(true);
    expect(storageAnswer(400, '{"statusCode":"403","error":"Unauthorized"}')).toEqual({
      ok: false,
      reason: 'closed',
    });
    expect(() => storageAnswer(502, 'Bad gateway')).toThrow();
  });
});

describe('the simulated rules', () => {
  const ME = 'me';
  const HOUR = 3_600_000;

  it('one waiting, three requests and ten starts a day, fifteen minutes a try', () => {
    let part = seedVerification();
    for (let i = 0; i < 3; i += 1) {
      const started = startTry(part, ME, i * HOUR);
      if (!started.result.ok) throw new Error(started.result.reason);
      const sent = sendTry(started.part, ME, started.result.value.id, false, i * HOUR + 1);
      expect(sent.result.ok).toBe(true);
      expect(startTry(sent.part, ME, i * HOUR + 2).result).toEqual({
        ok: false,
        reason: 'waiting',
      });
      const declined = { ...verificationOf(sent.part, ME), state: 'declined' as const };
      part = { ...sent.part, people: { ...sent.part.people, [ME]: declined } };
    }
    expect(mineOf(part, ME, 3 * HOUR, () => null)).toMatchObject({
      canStart: false,
      blockedBy: 'limit',
      againAt: new Date(24 * HOUR + 1).toISOString(),
    });
    expect(part.counts).toMatchObject({ started: 3, finished: 3 });

    const late = startTry(seedVerification(), ME, 0);
    if (!late.result.ok) throw new Error('refused');
    const { id, turns } = late.result.value;
    expect([...turns].sort()).toEqual(['left', 'right', 'straight']);
    expect(turns[0]).toBe('straight');
    expect(sendTry(late.part, ME, id, false, HOUR).result).toEqual({
      ok: false,
      reason: 'expired',
    });

    const starts = Array.from({ length: 10 }, () => 0);
    const many = { ...seedVerification(), people: { [ME]: { ...NOT_STARTED, starts } } };
    expect(startTry(many, ME, 1).result).toEqual({ ok: false, reason: 'limit' });
  });
});

const JSON_MINE: MyVerificationJson = {
  verified: true,
  woman: true,
  state: 'waiting',
  says_woman: true,
  sent_at: null,
  declined: null,
  picture: 'me/one.jpg',
  new_picture: 'me/two.jpg',
  can_start: false,
  blocked_by: 'waiting',
  again_at: null,
  answer_hours: { from: '12:00', to: '22:00' },
};

describe('the two copies of a picture', () => {
  const [large, little] = [new Uint8Array([1, 2, 3]), new Uint8Array([4])];
  function sending(answerFor: (path: string) => Promise<{ error: object | null }>) {
    const upload = jest.fn((path: string, _file: ArrayBuffer) => answerFor(path));
    const source = liveVerification({
      client: () => ({ storage: { from: () => ({ upload }) } }) as unknown as TypedSupabaseClient,
      signedInUser: async () => 'me',
      changed: () => {},
      verificationChanged: () => {},
    });
    return { source, sent: () => upload.mock.calls.map(([path, file]) => [path, file.byteLength]) };
  }
  const attempt = { ...TRY, picture: { bucket: 'p', path: 'p1', small: 's1' } };
  const picture = { uri: null, bytes: large, small: little };

  it('both go, and only the picture has to arrive', async () => {
    const { source, sent } = sending(async (path) => {
      if (path === 's1') throw new Error('broke');
      return { error: null };
    });
    expect(await source.sendPicture(attempt, picture)).toEqual({ ok: true, value: null });
    expect(sent()).toEqual([
      ['p1', 3],
      ['s1', 1],
    ]);
  });

  it('the small one alone is not enough', async () => {
    const { source } = sending(async (path) => ({
      error: path === 'p1' ? { statusCode: '403', message: 'row-level security' } : null,
    }));
    expect(await source.sendPicture(attempt, picture)).toEqual({ ok: false, reason: 'closed' });
  });

  it('a server that takes none gets none', async () => {
    const { source, sent } = sending(async () => ({ error: null }));
    await source.sendPicture(TRY, picture);
    expect(sent()).toEqual([['p1', 3]]);
  });
});

describe('the live source', () => {
  function setUp(data: unknown, error: object | null = null) {
    const rpc = jest.fn(async (_name: string, _args?: object) => ({ data, error }));
    const createSignedUrl = jest.fn(async (path: string) => ({
      data: { signedUrl: `https://files/${path}` },
    }));
    const changed = jest.fn();
    const verificationChanged = jest.fn();
    const source = liveVerification({
      client: () =>
        ({ rpc, storage: { from: () => ({ createSignedUrl }) } }) as unknown as TypedSupabaseClient,
      signedInUser: async () => 'me',
      changed,
      verificationChanged,
    });
    return { source, rpc, changed, verificationChanged };
  }

  it('shows the approved picture, never the one that waits', async () => {
    const { source } = setUp(JSON_MINE);
    expect(await source.mine()).toEqual({
      verified: true,
      state: 'waiting',
      saysWoman: true,
      declined: null,
      picture: 'https://files/me/one.jpg',
      canStart: false,
      blockedBy: 'waiting',
      againAt: null,
      hours: { from: '12:00', to: '22:00' },
    });
  });

  it('sends the request, and only its own screens read again', async () => {
    const { source, rpc, verificationChanged } = setUp(JSON_MINE);
    expect((await source.send(TRY, true, 9)).ok).toBe(true);
    expect(rpc).toHaveBeenCalledWith('send_verification', {
      p_try_id: 't1',
      p_woman: true,
      p_seconds: 9,
    });
    expect(verificationChanged).toHaveBeenCalledTimes(1);
  });

  it('gives the server\u2019s refusal as a word, and throws anything that did not get there', async () => {
    const refused = setUp(null, { code: 'CF161', details: 'limit' });
    expect(await refused.source.start()).toEqual({ ok: false, reason: 'limit' });
    const broken = setUp(null, { code: '', message: 'Network request failed' });
    await expect(broken.source.start()).rejects.toBeTruthy();
    await expect(broken.source.mine()).rejects.toBeTruthy();
  });
});

it('knows the server\u2019s refusal of someone who was not checked', () => {
  expect(needsVerification({ code: 'CF164', details: 'verify' })).toBe(true);
  expect(needsVerification({ ok: false, reason: 'verify' })).toBe(true);
  expect(needsVerification(null)).toBe(false);
});

it('says the hours as people do', () => {
  expect(hoursWords({ from: '12:00', to: '22:00' })).toBe('12 to 10\u00a0pm');
  expect(hoursWords({ from: '10:30', to: '14:00' })).toBe('10:30\u00a0am to 2\u00a0pm');
});

test('the offer is made once to each person, and a deleted account leaves nothing of it', async () => {
  expect(await offerIsDue('u1', false)).toBe(false);
  expect(await offerIsDue('u1', true)).toBe(true);
  // Still due at the next start, until it has shown.
  expect(await offerIsDue('u1', false)).toBe(true);
  await offerIsDone('u1');
  expect(await offerIsDue('u1', true)).toBe(false);
  await forgetOffer('u1');
  expect(await offerIsDue('u1', true)).toBe(true);
});
