// The frame a photo sits in when it is added (7.26): the inside of a polaroid, the shape people see. Pure.
import { POLAROID_SHAPE } from '../theme/polaroid';

export const PHOTO_SHAPE = POLAROID_SHAPE;
/** What a photo is saved as: sharp on any phone, small enough to send on a slow line. */
export const PHOTO_WIDTH = 1080;
/** The small copy of a profile picture: sharp in the largest circle, 72, with 3 pixels to a point. */
export const SMALL_WIDTH = 216;
/** Fewer pixels than this in the frame looks blurred: "Pick a larger photo". */
export const MIN_CROP_WIDTH = 480;

type Size = { width: number; height: number };
/** How far the photo is moved and enlarged from filling the frame, centred. */
export type Placement = { scale: number; x: number; y: number };
/** The part inside the frame, as shares of the photo's width and height. */
export type Crop = { left: number; top: number; width: number; height: number };

export const CENTRED: Placement = { scale: 1, x: 0, y: 0 };

/** The photo's size when it just fills the frame. */
export function coverSize(photo: Size, frame: Size): Size {
  'worklet';
  const by = Math.max(frame.width / photo.width, frame.height / photo.height);
  return { width: photo.width * by, height: photo.height * by };
}

/** The profile picture people are checked against: a square. */
export const SQUARE = 1;

export const largeEnough = (photo: Size, shape = PHOTO_SHAPE): boolean =>
  photo.width >= MIN_CROP_WIDTH && photo.height >= MIN_CROP_WIDTH / shape;

/** How far a photo can be enlarged before too few pixels are in the frame. */
export const maxScale = (photo: Size, shape = PHOTO_SHAPE): number =>
  Math.max(1, Math.min(photo.width, photo.height * shape) / MIN_CROP_WIDTH);

/** The middle of a photo, for when it was not moved. */
export function middleOf(photo: Size, shape = PHOTO_SHAPE): Crop {
  const frame = { width: shape, height: 1 };
  return cropOf(CENTRED, coverSize(photo, frame), frame);
}

/** The nearest placement that leaves no gap in the frame. */
export function keepFilled(
  { scale, x, y }: Placement,
  cover: Size,
  frame: Size,
  most: number,
): Placement {
  'worklet';
  const s = Math.min(Math.max(scale, 1), most);
  const roomX = Math.max(0, (cover.width * s - frame.width) / 2);
  const roomY = Math.max(0, (cover.height * s - frame.height) / 2);
  return {
    scale: s,
    x: Math.min(Math.max(x, -roomX), roomX),
    y: Math.min(Math.max(y, -roomY), roomY),
  };
}

export function cropOf({ scale, x, y }: Placement, cover: Size, frame: Size): Crop {
  const width = cover.width * scale;
  const height = cover.height * scale;
  return {
    left: ((width - frame.width) / 2 - x) / width,
    top: ((height - frame.height) / 2 - y) / height,
    width: frame.width / width,
    height: frame.height / height,
  };
}
