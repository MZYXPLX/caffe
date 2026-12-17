// What a glass hut looks like for each state, from the canvas Hut board. Kept apart from the
// Skia drawing so it can be tested without a canvas.
import { colors, hut, type ColorToken } from '../../theme';

/** pink: you hold a card here. cyan: counts toward an active challenge. white: any other café. */
export type HutTone = 'pink' | 'cyan' | 'white';

export type HutState = {
  tone: HutTone;
  /** Closed now: the glass dims and the halo goes out. */
  closed?: boolean;
  /** Selected on the map: a dashed ring around the base. */
  selected?: boolean;
  /** A reward is ready here: a pink sparkle at the top right. */
  rewardReady?: boolean;
  /** Several cafés in one place: stacked floor lines. */
  cluster?: boolean;
};

export const HUT_TONE_MEANING: Record<HutTone, string> = {
  pink: 'you hold a card here',
  cyan: 'counts toward a challenge',
  white: 'café',
};

export function hutLook({
  tone,
  closed = false,
  selected = false,
  rewardReady = false,
  cluster = false,
}: HutState) {
  const color: ColorToken = tone;
  return {
    color,
    glass: colors[color],
    plate: colors.bg,
    cup: colors.onNeon,
    sparkle: colors.pink,
    haloOpacity: closed ? 0 : 0.3,
    baseStroke: closed ? 0.25 : 0.7,
    ring: selected ? 1 : 0,
    back: closed ? 0.12 : 0.3,
    faceLeft: closed ? 0.04 : 0.14,
    faceRight: closed ? 0.06 : 0.22,
    edge: closed ? 0.35 : 1,
    strips: closed ? 0 : 0.85,
    stack: cluster ? (closed ? 0.35 : 0.9) : 0,
    top: closed ? 0.25 : 1,
    cupOpacity: closed ? 0.55 : 1,
    sparkleOpacity: rewardReady ? 1 : 0,
  };
}

export type HutLook = ReturnType<typeof hutLook>;

export function hutSize(width: number = hut.defaultWidth) {
  return { width, height: Math.round(width * hut.aspect) };
}

/** Words for screen readers: "Grove Coffee, you hold a card here, closed". */
export function hutLabel(name: string, state: HutState): string {
  return [
    name,
    HUT_TONE_MEANING[state.tone],
    state.rewardReady ? 'reward ready' : null,
    state.closed ? 'closed' : null,
    state.selected ? 'selected' : null,
  ]
    .filter(Boolean)
    .join(', ');
}
