// How large the centred logo is (6.9, 6.15 to 6.17). Every size here is the side of the picture,
// which has empty space around the logo.
import { logo } from '../theme';

/** The name is two thirds of the screen wide: 349 on a 390 wide phone, 322 on a 360 one. */
export const logoSize = (screenWidth: number): number => Math.round(screenWidth * logo.share);

/** How tall the logo is without the empty space over and under it. */
export const logoHeight = (size: number): number => Math.round(size * (1 - logo.over - logo.under));

/** Where the middle of the picture is, from the top of the logo itself. */
export const logoMiddle = (size: number): number => size / 2 - size * logo.over;

/**
 * The logo on 6.9, in the room the title, the buttons and the line leave it. It gives way before any
 * of them leaves the screen; at its least, the page scrolls instead.
 */
export function logoSizeIn(screenWidth: number, room: number): number {
  const fits = Math.floor(room / (1 - logo.over - logo.under));
  return Math.max(logo.least, Math.min(logoSize(screenWidth), fits));
}
