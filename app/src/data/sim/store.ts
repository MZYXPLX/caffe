// The simulated world's one store (D63). It loads once, keeps every part in memory, tells
// readers which parts changed, and saves each changed part on its own a moment later (and when
// the app goes to the background), in the phone's keystore in chunks (lib/secureStorage). Dev
// and staging builds only: in production every call is refused and nothing is read or written.
import { AppState } from 'react-native';

import { getAppEnv } from '../../lib/appEnv';
import { getSecureItem, setSecureItem } from '../../lib/secureStorage';
import { launchWorld, seedWorld, startOffset, type LaunchOptions } from './seed';
import { forgetMeanwhile } from './meanwhile';
import { PART_NAMES, PART_VERSIONS, type PartName, type World } from './types';

/** The world exists only in dev and staging builds. */
export const worldAllowed = () => getAppEnv() !== 'prod';

const keyOf = (part: PartName) => `caffe.sim.${part}`;
/** A change is saved this long after the last one, so a burst is one write. */
export const SAVE_DELAY_MS = 400;

type Listener = { parts: ReadonlySet<PartName> | null; call: () => void };

let world: World | null = null;
let loading: Promise<World> | null = null;
const listeners = new Set<Listener>();
const unsaved = new Set<PartName>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let saving: Promise<void> = Promise.resolve();
let background: { remove(): void } | null = null;

function refuseInProduction() {
  if (!worldAllowed()) throw new Error('The simulated world is not in production builds');
}

async function readPart<P extends PartName>(part: P): Promise<World[P] | null> {
  try {
    const raw = await getSecureItem(keyOf(part));
    if (!raw) return null;
    const saved = JSON.parse(raw) as { v?: number; data?: World[P] };
    return saved.v === PART_VERSIONS[part] && saved.data ? saved.data : null;
  } catch {
    return null;
  }
}

/** The saved world; a part that is missing or of an older shape starts afresh. */
async function readSaved(): Promise<World> {
  const saved: Partial<Record<PartName, unknown>> = {};
  for (const part of PART_NAMES) {
    const data = await readPart(part);
    if (data) saved[part] = data;
  }
  const missing = PART_NAMES.filter((part) => !(part in saved));
  if (missing.length === 0) return saved as World;
  const offsetMs = (saved.clock as World['clock'] | undefined)?.offsetMs ?? startOffset(Date.now());
  const fresh = seedWorld(Date.now() + offsetMs, offsetMs);
  for (const part of missing) unsaved.add(part);
  return { ...fresh, ...saved } as World;
}

function watchBackground() {
  if (background) return;
  background = AppState.addEventListener('change', (state) => {
    if (state !== 'active') void flushWorld();
  });
}

/** The world, loaded from the phone the first time. */
export function loadWorld(): Promise<World> {
  refuseInProduction();
  if (world) return Promise.resolve(world);
  loading ??= readSaved().then((loaded) => {
    world = loaded;
    watchBackground();
    if (unsaved.size) scheduleSave();
    tell(new Set(PART_NAMES));
    return loaded;
  });
  return loading;
}

/** The world if it has loaded, else null. Never loads it. */
export const currentWorld = (): World | null => world;

/** The world's time, in milliseconds: the phone's plus the clock's offset. */
export const worldOffsetMs = (): number => world?.clock.offsetMs ?? 0;

function tell(changed: ReadonlySet<PartName>) {
  for (const listener of [...listeners]) {
    if (!listener.parts || [...changed].some((part) => listener.parts!.has(part))) {
      listener.call();
    }
  }
}

/** Calls `call` after any of `parts` changes (all parts when null). Returns a stop function. */
export function watchWorld(parts: readonly PartName[] | null, call: () => void): () => void {
  const listener: Listener = { parts: parts ? new Set(parts) : null, call };
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Changes the world at once: `change` returns the parts it replaces. Parts it returns unchanged
 * are not counted as changed. Readers of the changed parts are told, and they are saved soon.
 */
export function updateWorld(change: (current: World) => Partial<World> | null): World {
  refuseInProduction();
  if (!world) throw new Error('The simulated world has not loaded');
  const patch = change(world);
  if (!patch) return world;
  const changed = new Set<PartName>();
  const next: World = { ...world };
  for (const part of PART_NAMES) {
    const value = patch[part];
    if (value !== undefined && value !== world[part]) {
      (next as Record<PartName, unknown>)[part] = value;
      changed.add(part);
    }
  }
  if (changed.size === 0) return world;
  world = next;
  for (const part of changed) unsaved.add(part);
  scheduleSave();
  tell(changed);
  return world;
}

/** Loads the world, then changes it, and returns what `change` worked out. */
export async function actOnWorld<T>(
  change: (current: World) => { patch: Partial<World> | null; result: T },
): Promise<T> {
  await loadWorld();
  let result: T | undefined;
  updateWorld((current) => {
    const done = change(current);
    result = done.result;
    return done.patch;
  });
  return result as T;
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void flushWorld();
  }, SAVE_DELAY_MS);
}

/** Writes every changed part now. Resolves once they are on the phone. */
export function flushWorld(): Promise<void> {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  saving = saving.then(async () => {
    const current = world;
    if (!current) return;
    const parts = [...unsaved];
    unsaved.clear();
    for (const part of parts) {
      try {
        await setSecureItem(
          keyOf(part),
          JSON.stringify({ v: PART_VERSIONS[part], data: current[part] }),
        );
      } catch {
        // Tried again with the next change.
        unsaved.add(part);
      }
    }
  });
  return saving;
}

/**
 * Puts every part back to the start, with the clock at 5 pm today (startOffset). The services
 * switch is a setting of the phone, not of the world, so it is kept.
 */
export const resetWorld = (): Promise<World> => startWorld(seedWorld);

/** The same with the app nearly empty: a few cafés, a handful of people, nothing ranked. */
export const startLaunchDay = (options?: LaunchOptions): Promise<World> =>
  startWorld((start, offsetMs, services) => launchWorld(start, offsetMs, services, options));

async function startWorld(
  seed: (start: number, offsetMs: number, services: World['settings']['services']) => World,
): Promise<World> {
  refuseInProduction();
  const services = world?.settings.services ?? (await loadWorld()).settings.services;
  const offsetMs = startOffset(Date.now());
  world = seed(Date.now() + offsetMs, offsetMs, services);
  forgetMeanwhile();
  for (const part of PART_NAMES) unsaved.add(part);
  await flushWorld();
  tell(new Set(PART_NAMES));
  return world;
}

/** Tests only: forgets the world in memory, as a restart does. What was saved stays saved. */
export function forgetWorldForTests() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  world = null;
  loading = null;
  forgetMeanwhile();
  unsaved.clear();
  listeners.clear();
  background?.remove();
  background = null;
  saving = Promise.resolve();
}
