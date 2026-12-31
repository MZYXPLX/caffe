// In the app in the stores, what stands in place of the invented world (src/data/sim), which is left out
// (storeBuild.js): there is no world, so sign-in, the counter and every screen read the server.
import type * as Sim from '../data/sim';
import { emptySource } from '../data/source';

export const worldAllowed: typeof Sim.worldAllowed = () => false;
export const currentWorld: typeof Sim.currentWorld = () => null;
export const watchWorld: typeof Sim.watchWorld = () => () => {};
export const simCodeSentAt: typeof Sim.simCodeSentAt = () => null;
export const phoneSession: typeof Sim.phoneSession = () => null;
/** Never read: production has the server's (data/active.ts, lib/counterSource.ts). */
export const simSource: typeof Sim.simSource = emptySource;
export const simCounterSource = null as unknown as typeof Sim.simCounterSource;

const gone = () => Promise.reject(new Error('There is no invented world in this build.'));
export const loadWorld: typeof Sim.loadWorld = gone;
export const simFirstAnswer: typeof Sim.simFirstAnswer = gone;
export const simProfile: typeof Sim.simProfile = gone;
export const simSaveProfile: typeof Sim.simSaveProfile = gone;
export const simSendCode: typeof Sim.simSendCode = gone;
export const simSignInWith: typeof Sim.simSignInWith = gone;
export const simSignOut: typeof Sim.simSignOut = gone;
export const simVerifyCode: typeof Sim.simVerifyCode = gone;
