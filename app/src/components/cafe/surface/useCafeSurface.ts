// The café's surface on the phone's own thread: its place, a finger that takes hold of it at any moment, and
// the frames in between. React hears of it only as the surface comes to rest, so nothing it draws can hold up
// a movement. The rules are in lib/cafeSurface/move.ts.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  GestureStateManager,
  usePanGesture,
  type GestureTouchEvent,
} from 'react-native-gesture-handler';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import {
  BOX,
  mapPlace,
  moveTo,
  PAGE,
  pastEnds,
  placeOf,
  pulled,
  regapped,
  releaseTo,
  speedOf,
  sendTo,
  SHEET,
  stepSurface,
  surfaceAt,
  type Gaps,
  type Move,
  type Stop,
  type Surface,
} from '../../../lib/cafeSurface/move';
import { fadeTo } from '../../../lib/motion';
import { cafeSurface as motion, FLICK_SPEED } from '../../../theme/motion';

/** A frame that took longer than this counts as this long, so a phone that stood still does not jump. */
const LONGEST = 0.1;

/** What a finger may do where the surface rests, and where the parts that scroll by themselves are. */
export type Holds = {
  /** The box is a café's: an event's or a message's stays where it is. */
  box: boolean;
  /** With large text the sheet's lines scroll: above this line, on the screen, the sheet still moves. */
  sheetScrollsBelow: number | null;
};

export type CafeSurface = {
  /** 0 the box, 1 the sheet, 2 the full page. */
  place: SharedValue<number>;
  /** How far it is pulled past either end, in points, up above 0. */
  past: SharedValue<number>;
  /** The map's place, ahead of it, and those of the groups of lines, behind it. */
  map: SharedValue<number>;
  lines: readonly SharedValue<number>[];
  /** With reduced motion what comes fades in, once it is in its place. */
  veil: SharedValue<number>;
  /** How far the full page has scrolled: at its top a pull down takes the surface along. */
  scrolled: SharedValue<number>;
  /** Sends it to a stop. While it moves this does nothing. */
  go: (stop: Stop) => void;
  /** One stop back from where it is going, also while it moves: the phone's Back. */
  back: () => void;
  /** At a stop at once. */
  put: (stop: Stop) => void;
  /** Does it once nothing moves: at once at a stop. What lays out a lot waits for that. Gives the way to call it off. */
  whenStill: (act: () => void) => () => void;
  pan: ReturnType<typeof usePanGesture>;
  /** An iPhone's swipe from the left edge, on the full page: it goes back to the sheet under the finger. */
  edge: ReturnType<typeof usePanGesture>;
};

/** A swipe from the edge has taken the page back to the sheet by this share of the screen's width. */
const ACROSS = 0.6;
const tell = (text: string) => console.warn(text);
/** Let go slower than a flick, it goes back from this share on. */
const FAR_ENOUGH = 1 / 3;

/** What a finger wants is decided this much, in points, before the phone gives it the surface. */
const BEFORE = 1;

type Finger = {
  x: number;
  y: number;
  /** Down the screen, where it came down. */
  began: number;
  /** Where the surface was going as it was stopped, and when: a tap on it lets it go on. */
  heading: Stop | null;
  since: number;
  /** Its last moves, and how fast the phone said it was at the last one. */
  moves: readonly Move[];
  read: number;
  /** What it had gone before the phone gave it the surface. */
  lead: number;
  decided: boolean;
  from: number;
  rest: Stop | null;
};
const NO_FINGER: Finger = {
  x: 0,
  y: 0,
  began: 0,
  heading: null,
  since: 0,
  moves: [],
  read: 0,
  lead: 0,
  decided: true,
  from: 0,
  rest: null,
};

export function useCafeSurface({
  start,
  gaps,
  width,
  holds,
  reduceMotion,
  onHeld,
  onRest,
}: {
  start: Stop;
  gaps: Gaps;
  /** The screen's, for the swipe from the edge. */
  width: number;
  holds: Holds;
  reduceMotion: boolean;
  /** A finger has taken hold of it: what may come next is needed. */
  onHeld: () => void;
  /** It came to rest at a stop: by a finger, a tap or `put`. */
  onRest: (stop: Stop) => void;
}): CafeSurface {
  const surface = useSharedValue<Surface>(surfaceAt(start, gaps));
  const gapsAt = useSharedValue(gaps);
  const place = useSharedValue<number>(start);
  const past = useSharedValue(0);
  const map = useSharedValue<number>(start);
  const first = useSharedValue<number>(start);
  const second = useSharedValue<number>(start);
  const third = useSharedValue<number>(start);
  const fourth = useSharedValue<number>(start);
  const fifth = useSharedValue<number>(start);
  const lines = useMemo(
    () => [first, second, third, fourth, fifth] as const,
    [first, second, third, fourth, fifth],
  );
  const scrolled = useSharedValue(0);
  const veil = useSharedValue(1);
  const running = useSharedValue(false);
  const finger = useSharedValue<Finger>(NO_FINGER);
  const holdsAt = useSharedValue(holds);
  const reduced = useSharedValue(reduceMotion);

  const told = useRef({ onHeld, onRest });
  useEffect(() => {
    told.current = { onHeld, onRest };
    holdsAt.set(holds);
    reduced.set(reduceMotion);
  });
  const restsAt = useRef(start);
  const still = useRef(true);
  const waiting = useRef(new Set<() => void>());
  const whenStill = useCallback((act: () => void) => {
    if (still.current) act();
    else waiting.current.add(act);
    return () => void waiting.current.delete(act);
  }, []);
  const stopped = useCallback(() => {
    still.current = true;
    const acts = [...waiting.current];
    waiting.current.clear();
    acts.forEach((act) => act());
  }, []);
  const held = useCallback(() => {
    still.current = false;
    told.current.onHeld();
  }, []);
  const rests = useCallback(
    (stop: Stop) => {
      restsAt.current = stop;
      told.current.onRest(stop);
      stopped();
    },
    [stopped],
  );

  const work = useMemo(() => {
    const show = (now: Surface) => {
      'worklet';
      const at = gapsAt.value;
      surface.set(now);
      place.set(placeOf(now.x, at));
      past.set(pastEnds(now.x, at));
      map.set(mapPlace(now, at));
      lines.forEach((line, i) => line.set(placeOf(now.lines[i]!, at)));
    };
    const run = () => {
      'worklet';
      if (running.value) return;
      running.set(true);
      let last: number | null = null;
      const frame = (time: number) => {
        // The first frame after a tap already moves.
        const passed = last === null ? 1 / 60 : Math.min(LONGEST, (time - last) / 1000);
        last = time;
        const before = surface.value;
        const now = stepSurface(before, gapsAt.value, Math.max(0, passed));
        show(now);
        if (before.target !== null && now.target === null) scheduleOnRN(rests, now.rest);
        if (now.busy || now.held) requestAnimationFrame(frame);
        else running.set(false);
      };
      requestAnimationFrame(frame);
    };
    const put = (stop: Stop) => {
      'worklet';
      show(surfaceAt(stop, gapsAt.value));
      veil.set(0);
      veil.set(fadeTo(1));
    };
    const send = (stop: Stop, always: boolean) => {
      'worklet';
      const now = surface.value;
      if (now.held || (now.target !== null && !always)) return;
      if (now.target === null && now.rest === stop) return scheduleOnRN(rests, stop);
      surface.set(sendTo(now, stop, gapsAt.value));
      run();
    };
    const back = () => {
      'worklet';
      const now = surface.value;
      const at = now.target ?? now.rest;
      if (at !== BOX) send((at - 1) as Stop, true);
      else if (now.target === null) send(BOX, true);
    };
    const resize = (next: Gaps) => {
      'worklet';
      const was = gapsAt.value;
      gapsAt.set(next);
      show(regapped(surface.value, was, next));
    };
    const leave = (stop: Stop, v: number) => {
      'worklet';
      const now = surface.value;
      if (!now.held) return;
      if (reduced.value) {
        if (stop === now.rest) show(surfaceAt(stop, gapsAt.value));
        else put(stop);
        return scheduleOnRN(rests, stop);
      }
      surface.set(sendTo(now, stop, gapsAt.value, v));
      run();
    };
    const letGo = (v: number) => {
      'worklet';
      leave(releaseTo(surface.value, finger.value.rest, v, gapsAt.value), v);
    };
    return { run, send, back, put, resize, leave, letGo };
  }, [surface, gapsAt, place, past, map, lines, veil, running, reduced, finger, rests]);

  const { toSheet, toPage, noPage = false } = gaps;
  const sized = useRef(gaps);
  useEffect(() => {
    const was = sized.current;
    if (was.toSheet === toSheet && was.toPage === toPage && (was.noPage ?? false) === noPage)
      return;
    sized.current = { toSheet, toPage, noPage };
    scheduleOnUI(work.resize, sized.current);
  }, [work, toSheet, toPage, noPage]);

  // Made once: Gesture Handler re-sends a config whenever it changes.
  const config = useMemo(() => {
    /** Whether a finger that goes this way takes the surface along, or something in it scrolls. */
    const takes = (up: boolean, y: number) => {
      'worklet';
      const { rest } = surface.value;
      if (rest === BOX) return holdsAt.value.box;
      if (rest === PAGE) return !up && scrolled.value <= 0;
      const below = holdsAt.value.sheetScrollsBelow;
      return below === null || y < below;
    };
    /** Under the finger from here on. `rest`: the stop it is taken from; null for one it was stopped on its way to. */
    const hold = (rest: Stop | null) => {
      'worklet';
      const now = surface.value;
      const from = now.x - pastEnds(now.x, gapsAt.value);
      finger.set({ ...finger.value, decided: true, from, rest });
      scheduleOnRN(held);
      surface.set(pulled(now, from, 0, gapsAt.value));
      if (!reduced.value) work.run();
    };
    /** Where it is and how fast, for when it lets go. */
    const heard = ({ absoluteY, velocityY }: { absoluteY: number; velocityY: number }) => {
      'worklet';
      const moves = moveTo(finger.value.moves, performance.now(), absoluteY);
      finger.set({ ...finger.value, moves, read: -velocityY });
    };
    const follow = (y: number) => {
      'worklet';
      const { from, lead } = finger.value;
      surface.set(pulled(surface.value, from, -(y + lead), gapsAt.value));
    };
    return {
      testID: 'cafe-surface-pan',
      activeOffsetY: [-motion.slop, motion.slop] as [number, number],
      onTouchesDown: (event: GestureTouchEvent) => {
        'worklet';
        const touch = event.allTouches[0];
        if (!touch || event.numberOfTouches > 1) return;
        const { x, y, absoluteY: began } = touch;
        const since = performance.now();
        const moves = moveTo([], since, began);
        const heading = surface.value.target;
        finger.set({ ...NO_FINGER, x, y, began, heading, since, moves, decided: false });
        // A finger on it while it moves stops it at once, before it has gone anywhere.
        if (surface.value.target !== null) hold(null);
      },
      // The phone tells of a touch before it decides on it, so what is not for the surface is let go in time: a
      // page that scrolls, a map that is swiped. (Deciding all of it here, `manualActivation`, took every tap on
      // the surface away from an iPhone.)
      onTouchesMove: (event: GestureTouchEvent) => {
        'worklet';
        const touch = event.allTouches[0];
        // Once it has the surface the phone tells of it below.
        if (!touch || finger.value.decided) return;
        const moves = moveTo(finger.value.moves, performance.now(), touch.absoluteY);
        const began = { ...finger.value, moves };
        finger.set(began);
        const across = touch.x - began.x;
        const down = touch.y - began.y;
        if (Math.max(Math.abs(across), Math.abs(down)) < motion.slop - BEFORE) return;
        finger.set({ ...began, decided: true });
        const along = Math.abs(down) > Math.abs(across);
        if (!along || !takes(down < 0, began.y)) GestureStateManager.fail(event.handlerTag);
      },
      onActivate: (event: { absoluteY: number; translationY: number; velocityY: number }) => {
        'worklet';
        const now = surface.value;
        if (!now.held) hold(now.target === null ? now.rest : null);
        // The phone counts from here on. A quick finger has gone further by now, on a slow frame all of its way:
        // that is not lost. Only what tells a pull from a tap is, unless it stopped a surface that moved.
        const { began, rest } = finger.value;
        const gone = event.absoluteY - began - event.translationY;
        const spent = rest === null ? 0 : Math.sign(gone) * Math.min(Math.abs(gone), motion.slop);
        finger.set({ ...finger.value, lead: gone - spent, heading: null });
        heard(event);
        follow(event.translationY);
      },
      onUpdate: (event: { absoluteY: number; translationY: number; velocityY: number }) => {
        'worklet';
        heard(event);
        follow(event.translationY);
      },
      onDeactivate: (event: { velocityY: number }) => {
        'worklet';
        const { moves, read } = finger.value;
        const now = performance.now();
        const rest = finger.value.rest;
        const v = speedOf(moves, read, now);
        const first = moves[0]!;
        const last = moves[moves.length - 1]!;
        work.letGo(v);
        scheduleOnRN(tell, `LETGO v ${Math.round(v)} read ${Math.round(read)} release ${Math.round(-event.velocityY)} way ${Math.round(first.y - last.y)} over ${Math.round(now - first.at)} held ${Math.round(now - last.at)} told ${moves.length} rest ${rest} to ${surface.value.target}`);
      },
      // A tap on it while it moves does nothing: it goes on. Where the phone took the touch away, it goes to the
      // nearest stop. Nothing of this finger is left for the next.
      onFinalize: () => {
        'worklet';
        const { heading, since } = finger.value;
        if (heading !== null && performance.now() - since < motion.tap) work.leave(heading, 0);
        else work.letGo(0);
        finger.set({ ...finger.value, heading: null, moves: [], read: 0 });
      },
    };
  }, [surface, gapsAt, holdsAt, scrolled, finger, reduced, held, work]);
  const pan = usePanGesture(config);

  const edgeConfig = useMemo(
    () => ({
      testID: 'cafe-surface-edge-pan',
      activeOffsetX: [-1000, motion.slop] as [number, number],
      failOffsetY: [-12, 12] as [number, number],
      onActivate: () => {
        'worklet';
        const now = surface.value;
        if (now.rest !== PAGE || now.target !== null) return;
        finger.set({ ...NO_FINGER, from: now.x, rest: PAGE });
        surface.set(pulled(now, now.x, 0, gapsAt.value));
        if (!reduced.value) work.run();
      },
      onUpdate: (event: { translationX: number }) => {
        'worklet';
        if (!surface.value.held) return;
        const share = Math.min(1, Math.max(0, event.translationX / (width * ACROSS)));
        const by = -share * gapsAt.value.toPage;
        surface.set(pulled(surface.value, finger.value.from, by, gapsAt.value));
      },
      onDeactivate: (event: { translationX: number; velocityX: number }) => {
        'worklet';
        const { translationX: x, velocityX: v } = event;
        const back = Math.abs(v) > FLICK_SPEED ? v > 0 : x > width * FAR_ENOUGH;
        work.leave(back ? SHEET : PAGE, 0);
      },
      onFinalize: () => {
        'worklet';
        work.leave(PAGE, 0);
      },
    }),
    [surface, gapsAt, finger, reduced, width, work],
  );
  const edge = usePanGesture(edgeConfig);

  const put = useCallback(
    (stop: Stop) => {
      restsAt.current = stop;
      scheduleOnUI(work.put, stop);
      stopped();
    },
    [work, stopped],
  );
  // With reduced motion there is no way between two stops, so nothing has to come back from the phone's thread.
  const cut = useCallback(
    (stop: Stop) => {
      if (stop !== restsAt.current) put(stop);
      rests(stop);
    },
    [put, rests],
  );
  const go = useCallback(
    (stop: Stop) => {
      if (reduceMotion) return cut(stop);
      still.current = false;
      scheduleOnUI(work.send, stop, false);
    },
    [work, reduceMotion, cut],
  );
  const back = useCallback(() => {
    if (reduceMotion) return cut(restsAt.current === PAGE ? SHEET : BOX);
    still.current = false;
    scheduleOnUI(work.back);
  }, [work, reduceMotion, cut]);

  return useMemo(
    () => ({ place, past, map, lines, veil, scrolled, go, back, put, whenStill, pan, edge }),
    [place, past, map, lines, veil, scrolled, go, back, put, whenStill, pan, edge],
  );
}

export { BOX, PAGE, SHEET, type Stop };
