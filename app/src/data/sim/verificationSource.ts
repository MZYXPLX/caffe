// Verifying a person in the simulated world, for the data source. Nothing leaves the phone.
import type { Answer, CameraScene, VerificationSource } from '../types/verification';
import { worldNow } from './counter';
import { answerRequest, countStep, mineOf, sendTry, startTry } from './rules/verification';
import { actOnWorld, loadWorld, updateWorld } from './store';
import type { SimVerification, VerificationPart, World } from './types';
import { NOT_STARTED } from './seed/verification';

/** Pictures picked on this phone, by person: kept while the app runs. The new one waits its turn. */
const pictures = new Map<string, string>();
const newPictures = new Map<string, string>();

/** A person's approved picture, where they picked one on this phone. */
export const pictureOf = (userId: string): string | null => pictures.get(userId) ?? null;

const meOf = (world: World) => world.auth.session?.userId ?? null;
const SIGNED_OUT: Answer<never> = { ok: false, reason: 'signed_out' };

const act = <T>(
  rule: (world: World, me: string) => { part: VerificationPart; result: Answer<T> },
) =>
  actOnWorld<Answer<T>>((world) => {
    const me = meOf(world);
    if (!me) return { patch: null, result: SIGNED_OUT };
    const { part, result } = rule(world, me);
    return { patch: { verification: part }, result };
  });

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const UPLOAD_STEPS = 10;
const UPLOAD_STEP_MS = 120;
/** The scene "the connection breaks" does so once for each try. */
let brokeFor: string | null = null;

const mineNow = (world: World, me: string) =>
  mineOf(world.verification, me, worldNow(world), pictureOf);

export const simVerification: VerificationSource = {
  async mine() {
    const world = await loadWorld();
    const me = meOf(world);
    return me ? mineNow(world, me) : null;
  },
  start: () => act((w, me) => startTry(w.verification, me, worldNow(w))),
  async sendPicture(_attempt, { uri }) {
    const me = meOf(await loadWorld());
    if (!me) return SIGNED_OUT;
    if (uri) newPictures.set(me, uri);
    return { ok: true, value: null };
  },
  async sendVideo({ id }, _video, onProgress) {
    const breaks = (await loadWorld()).verification.scene === 'sendFails' && brokeFor !== id;
    for (let step = 1; step <= UPLOAD_STEPS; step += 1) {
      await wait(UPLOAD_STEP_MS);
      onProgress(step / UPLOAD_STEPS);
      if (breaks && step === UPLOAD_STEPS / 2) {
        brokeFor = id;
        throw new Error('Simulated: the connection broke');
      }
    }
    return { ok: true, value: null };
  },
  async send({ id }, woman) {
    const done = await act((w, me) => sendTry(w.verification, me, id, woman, worldNow(w)));
    if (!done.ok) return done;
    const mine = await simVerification.mine();
    return mine ? { ok: true, value: mine } : SIGNED_OUT;
  },
  async count(step) {
    await loadWorld();
    updateWorld((w) => ({ verification: countStep(w.verification, step) }));
  },
  refresh: () => {},
  camera: async () => (await loadWorld()).verification.scene,
};

export async function setCameraScene(scene: CameraScene): Promise<void> {
  await loadWorld();
  updateWorld((w) => ({ verification: { ...w.verification, scene } }));
}

/** The preview page and the boards: how the person on the phone stands. */
export async function setMyVerification(change: Partial<SimVerification>): Promise<void> {
  await loadWorld();
  updateWorld((w) => {
    const me = meOf(w);
    if (!me) return null;
    const people = { ...w.verification.people, [me]: { ...NOT_STARTED, ...change } };
    return { verification: { ...w.verification, people } };
  });
}

/** The preview page's reviewer. False when nothing waits for an answer. */
export async function answerVerification(approve: boolean): Promise<boolean> {
  return actOnWorld((w) => {
    const me = meOf(w);
    const patch = me ? answerRequest(w, me, approve, worldNow(w)) : null;
    if (patch && me) {
      const next = newPictures.get(me);
      if (approve && next) pictures.set(me, next);
      newPictures.delete(me);
    }
    return { patch, result: patch !== null };
  });
}
