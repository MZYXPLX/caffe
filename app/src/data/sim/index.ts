// The simulated world (D63), for dev and staging builds only: one state on the phone that the
// whole app runs on until the server takes over. src/data hands its source out only outside
// production, and its store refuses every call in a production build.
export {
  counterIsLive,
  markShown,
  ownerAt,
  pinsAt,
  PLAYABLE_COUNTERS,
  playAsCounter,
  playAsCustomer,
  playSignedOut,
  setCounter,
  setLocation,
  setServices,
  setTimeOfDay,
  simCodeSentAt,
  simProfile,
  simSaveProfile,
  simSendCode,
  simSignInWith,
  simSignOut,
  simVerifyCode,
  skipAhead,
  skipToNextMonth,
  turnOffCounterAsCommotion,
  type Shown,
  type SimProfile,
} from './actions';
export {
  BOARD_SECTIONS,
  findBoard,
  type Board,
  type BoardRoute,
  type BoardSection,
} from './boards';
export { counterAddCustomer, counterUndoLast, refusalText, worldNow } from './counter';
export { setConnection, setOldVersion, simFirstAnswer } from './connection';
export { phoneSession, simCounterSource } from './counterPhone';
export { nextBanner, sessionAccount, targetOf, type BannerItem } from './read';
export { answerAsOrganisers, refundAsOrganisers } from './paymentSource';
export { simSource } from './source';
export { answerVerification, setCameraScene, setMyVerification } from './verificationSource';
export {
  currentWorld,
  flushWorld,
  loadWorld,
  resetWorld,
  startLaunchDay,
  watchWorld,
  worldAllowed,
} from './store';
export type { Connection, JsonObject, Location, Services, Side, SimAccount, World } from './types';
