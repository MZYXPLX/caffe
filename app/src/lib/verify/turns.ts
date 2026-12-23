// Following a face through the turns the server picked, one after another. Pure: the screen gives it
// what the camera saw and the time.
//
// Left and right. `left` is always the person's own left, in what is asked, shown and sent:
// - Asked: the server says "left" for the person's own left, and the words say "your left".
// - Shown: the preview is mirrored, as a mirror is, so the person's own left is on the left of the
//   screen, and so is the arrow. The drawing never depends on the platform.
// - Sent: the video itself is not mirrored on either platform (each camera output has its own mirror
//   setting, components/verify/camera/PhoneCamera.tsx), so a reviewer sees the person's left on the
//   right, as the admin page says.
// - Recognised: LEFT_SIGN below, the only place where the platforms differ.
import type { Turn } from '../../data/types/verification';

/**
 * Which way a positive angle points: 1 is the person's own left, -1 their right.
 *
 * Android: ML Kit gives a positive angle to a face that turns to the right side of the picture it is
 * given. That picture is the front camera's own, not mirrored, where the right side is the person's
 * left. So 1.
 *
 * iPhone: Apple does not say. Null until somebody has checked it on a real iPhone (test builds show the
 * angle under the picture): the first turn to a side counts whichever way it goes, the second has to go
 * the other way, and nobody is told that they turned the wrong way when they did not.
 */
export const LEFT_SIGN: Record<'android' | 'ios' | 'simulated', 1 | -1 | null> = {
  android: 1,
  ios: null,
  simulated: 1,
};

/** One face in the picture. `yaw`: how far it is turned, in degrees; null when the camera cannot say. */
export type FaceSeen = { yaw: number | null; size: number };

export type Hint = 'noFace' | 'twoFaces' | 'facePhone' | 'further' | 'otherWay';

export const HINT_WORDS: Record<Hint, (turn: Turn) => string> = {
  noFace: () => 'We cannot see your face. Find more light and hold the phone at eye level.',
  twoFaces: () => 'We see two faces. Only you should be in the picture.',
  facePhone: () => 'Face the phone.',
  further: () => 'A little further.',
  otherWay: (turn) =>
    turn === 'right' ? 'The other way, to your right.' : 'The other way, to your left.',
};

export const TURN_WORDS: Record<Turn, string> = {
  straight: 'Look straight at the phone',
  left: 'Turn your head to your left',
  right: 'Turn your head to your right',
};

/** Up to this many degrees counts as straight, and from this many as a turn. iPhones say 0 or 45. */
const STRAIGHT = 15;
const TURNED = 30;
/** A turn is held this long before it counts, and shows in the video at least so long. */
const HOLD_MS = 400;
const SHORTEST_MS = 1000;
/** With no turn seen by now, the time ran out. Three of them stay under the server's 20 seconds. */
export const TURN_MS = 6000;
/** On the timer nothing has to be recognised: each turn simply lasts this long, and longer where the
 * words are read out first. */
export const TIMED_MS = 4000;
export const TIMED_READER_MS = 5500;
/** A hint shows once it has been true for a while, so it never flickers. */
const HINT_MS = 700;
/** Longer: a head on its way from one side to the other is not going the wrong way. */
const OTHER_WAY_MS = 1500;

export type Follow = {
  index: number;
  /** When this turn began. */
  since: number;
  heldFrom: number | null;
  /** Which way the first turn to a side went, where the platform does not say which is left. */
  side: number | null;
  hint: Hint | null;
  wanted: Hint | null;
  wantedFrom: number;
  state: 'going' | 'done' | 'missed';
};

export const startFollow = (now: number): Follow => ({
  index: 0,
  since: now,
  heldFrom: null,
  side: null,
  hint: null,
  wanted: null,
  wantedFrom: now,
  state: 'going',
});

/** 315 is 45 the other way. */
const signed = (yaw: number): number => ((((yaw + 180) % 360) + 360) % 360) - 180;

/** The person's own face: the largest. Somebody far behind them does not count as a second one. */
function own(faces: readonly FaceSeen[]): FaceSeen | 'noFace' | 'twoFaces' {
  const [first, second] = [...faces].sort((a, b) => b.size - a.size);
  if (!first) return 'noFace';
  return second && second.size > first.size / 2 ? 'twoFaces' : first;
}

type Read = { ok: boolean; hint: Hint | null; side?: number };

export function readFace(
  faces: readonly FaceSeen[],
  turn: Turn,
  leftSign: 1 | -1 | null,
  before: number | null = null,
): Read {
  const face = own(faces);
  if (typeof face === 'string') return { ok: false, hint: face };
  const yaw = face.yaw === null ? null : signed(face.yaw);
  if (turn === 'straight') {
    const ok = Math.abs(yaw ?? 0) <= STRAIGHT;
    return { ok, hint: ok ? null : 'facePhone' };
  }
  if (yaw === null) return { ok: false, hint: null };
  if (leftSign === null) {
    if (Math.abs(yaw) < TURNED) return { ok: false, hint: null };
    const side = Math.sign(yaw);
    return side === before ? { ok: false, hint: 'otherWay' } : { ok: true, hint: null, side };
  }
  const towards = yaw * leftSign * (turn === 'left' ? 1 : -1);
  if (towards >= TURNED) return { ok: true, hint: null };
  if (towards <= -STRAIGHT) return { ok: false, hint: 'otherWay' };
  return { ok: false, hint: towards > STRAIGHT ? 'further' : null };
}

/** The hint to show: a new one only once it has held. */
function steady(was: Follow, wanted: Hint | null, now: number) {
  const wantedFrom = wanted === was.wanted ? was.wantedFrom : now;
  const wait = wanted === 'otherWay' ? OTHER_WAY_MS : HINT_MS;
  return { wanted, wantedFrom, hint: now - wantedFrom >= wait ? wanted : was.hint };
}

/** Before the recording: only what is wrong with the picture. */
export const watchFace = (was: Follow, faces: readonly FaceSeen[], now: number): Follow => ({
  ...was,
  ...steady(was, readFace(faces, 'straight', 1).hint, now),
});

export function follow(
  was: Follow,
  faces: readonly FaceSeen[],
  now: number,
  {
    turns,
    leftSign,
    timed,
  }: {
    turns: readonly Turn[];
    leftSign: 1 | -1 | null;
    /** How long each turn lasts on the timer; null while the phone follows the face. */
    timed: number | null;
  },
): Follow {
  const turn = turns[was.index];
  if (was.state !== 'going' || !turn) return was;
  const read = readFace(faces, turn, leftSign, was.side);
  const heldFrom = read.ok ? (was.heldFrom ?? now) : null;
  const lasted = now - was.since;
  const seen = heldFrom !== null && now - heldFrom >= HOLD_MS && lasted >= SHORTEST_MS;
  if (timed !== null ? lasted >= timed : seen) {
    const index = was.index + 1;
    return {
      ...startFollow(now),
      index,
      side: read.side ?? was.side,
      state: index >= turns.length ? 'done' : 'going',
    };
  }
  if (timed === null && lasted >= TURN_MS) return { ...was, state: 'missed' };
  return { ...was, heldFrom, ...steady(was, read.hint, now) };
}
