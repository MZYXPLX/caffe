// The web build is a preview for dev and staging only: it has no sheets to sign in with.
import type { SheetAnswer } from './nativeSheets';
import { SignInProblem } from './signInProblem';

export type { SheetAnswer };
export const HAS_APPLE_SHEET = true;
const none = async (): Promise<SheetAnswer> => {
  throw new SignInProblem('notSetUp');
};
export const googleSheet = none;
export const appleSheet = none;
