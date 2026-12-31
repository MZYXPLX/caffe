/** One thing the app in the stores leaves out, and why. Paths are from the app folder. */
export type Part = {
  why: string;
  on: boolean;
  files: string[];
  standIns: Record<string, string>;
};
export const PARTS: Part[];
export const LEFT_OUT: string[];
export const STAND_INS: Record<string, string>;
export const SWITCHES: Record<'LEADERBOARD_SHOWN' | 'PHONE_CODES' | 'PUSHES_WORK', boolean>;
export function isLeftOut(file: string): boolean;
