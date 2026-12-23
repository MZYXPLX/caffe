// The counter phone on the simulated world (D44, D63): the same functions the test server has, by
// the same names and with the same answers, so the counter's screens cannot tell them apart. It
// also keeps what the phone keeps: its set-up, and who signed in on it to turn counter mode off.
// Dev and staging only: the store refuses every call in a production build.
import { counterWithConnection } from './connection';
import type { CounterConfig } from '../../lib/counter';
import type {
  CounterFunction,
  CounterRpc,
  CounterSource,
  FunctionArgs,
  FunctionReturns,
  RpcAnswer,
} from '../../lib/counterSource';
import {
  addCustomerAt,
  peopleOf,
  recordAt,
  redeemAt,
  undoAt,
  worldNow,
  type CounterAct,
} from './counter';
import { keepCode, takeMeanwhile, type CallName } from './meanwhile';
import { registerDevice, revokeDevice, signOut } from './rules/auth';
import {
  cafesOwnedBy,
  CounterError,
  counterLock,
  counterStaff,
  counterUnlock,
  isOwnerAt,
  liveShift,
  registerCounterDevice,
  revokeCounterDevice,
} from './rules/counter';
import { staffCard, staffCards, staffSwitchOffCard, staffSwitchOnCard } from './printedCards';
import { markNewPushes } from './rules/inbox';
import { LoyaltyError, staffScan, type Shift } from './rules/loyalty';
import { simulatedCodes } from './scans';
import { actOnWorld, currentWorld, loadWorld, updateWorld, watchWorld } from './store';
import type { World } from './types';

/** Who is signed in on the phone that is showing, if anyone. */
export const phoneSession = (world: World) =>
  world.settings.side === 'counter' ? world.counter.session : world.auth.session;

/** Signs an owner in on the counter phone, which gets a check-in secret as any phone does. */
export function signInOnCounter(
  world: World,
  userId: string,
  now: number,
): Pick<World, 'auth' | 'counter'> {
  const { auth, device } = registerDevice(world.auth, userId, now);
  return { auth, counter: { ...world.counter, session: { userId, deviceId: device.id } } };
}

export function signOutOfCounter(
  world: World,
  now: number,
): Pick<World, 'auth' | 'counter'> | null {
  const { session } = world.counter;
  if (!session) return null;
  return {
    auth: revokeDevice(world.auth, session.deviceId, now),
    counter: { ...world.counter, session: null },
  };
}

// The server's functions -----------------------------------------------------------------------

type Done<T> = { patch: Partial<World> | null; result: T };

const shiftOf = (world: World, token: string, now: number): Shift => {
  const { cafeId, staffId } = liveShift(world.counter, token, now);
  return { cafeId, staffId };
};

/** A staff action: its customer is not on this phone, so what they are sent waits for them. */
export function forLater(world: World, { patch, result }: CounterAct): Done<CounterAct['result']> {
  const inbox = markNewPushes(world.inbox, patch.inbox, { waits: true });
  return { patch: { ...patch, inbox }, result };
}

type Functions = {
  [N in CounterFunction]: (
    world: World,
    args: FunctionArgs<N>,
    now: number,
  ) => Done<FunctionReturns<N>>;
};

const FUNCTIONS: Functions = {
  is_owner_at: (world, args) => ({
    patch: null,
    result: isOwnerAt(world.counter, phoneSession(world)?.userId ?? null, args.p_cafe_id),
  }),

  register_counter_device: (world, args, now) => {
    const userId = phoneSession(world)?.userId ?? null;
    const { counter, device } = registerCounterDevice(world.counter, userId, args.p_cafe_id, now);
    const row = { counter_device_id: device.id, counter_secret: device.secret };
    return { patch: { counter }, result: [row] };
  },

  revoke_counter_device: (world, args, now) => {
    const by = { userId: phoneSession(world)?.userId ?? null };
    const counter = revokeCounterDevice(world.counter, by, args.p_counter_device_id, now);
    return { patch: { counter }, result: undefined };
  },

  counter_staff: (world, args) => ({
    patch: null,
    result: counterStaff(world.counter, args.p_counter_secret),
  }),

  counter_unlock: (world, args, now) => {
    const { p_counter_secret: secret, p_staff_id: staffId, p_pin: pin } = args;
    const { counter, row } = counterUnlock(world.counter, secret, staffId, pin, now);
    // The generated types say no column is ever null; the function's own rows have them.
    return { patch: { counter }, result: [row] as FunctionReturns<'counter_unlock'> };
  },

  counter_lock: (world, args) => {
    const { counter, ended } = counterLock(world.counter, args.p_shift_token);
    return { patch: { counter }, result: ended };
  },

  staff_scan: (world, args, now) => {
    const shift = shiftOf(world, args.p_shift_token, now);
    const result = staffScan(world.loyalty, peopleOf(world), shift, args.p_payload, now);
    return { patch: null, result };
  },

  staff_record_visit: (world, args, now) => {
    const shift = shiftOf(world, args.p_shift_token, now);
    return forLater(world, recordAt(world, shift, args.p_payload, args.p_drinks, now));
  },

  staff_redeem_reward: (world, args, now) => {
    const shift = shiftOf(world, args.p_shift_token, now);
    return forLater(world, redeemAt(world, shift, args.p_payload, args.p_reward_id, now));
  },

  staff_undo_visit: (world, args, now) => {
    const shift = shiftOf(world, args.p_shift_token, now);
    return forLater(world, undoAt(world, shift, args.p_visit_id, now));
  },

  staff_card: (world, args, now) => {
    const shift = shiftOf(world, args.p_shift_token, now);
    return { patch: null, result: staffCard(world, shift, args.p_code, now) };
  },

  staff_switch_on_card: (world, args, now) => {
    const shift = shiftOf(world, args.p_shift_token, now);
    return staffSwitchOnCard(world, shift, args.p_code, args.p_drinks, now);
  },

  staff_switch_off_card: (world, args, now) => {
    const shift = shiftOf(world, args.p_shift_token, now);
    return staffSwitchOffCard(world, shift, args.p_card_id, now);
  },

  staff_cards: (world, args, now) => {
    const shift = shiftOf(world, args.p_shift_token, now);
    return { patch: null, result: staffCards(world, shift, now) };
  },
};

const NO_ANSWER = { data: null, error: { code: '' } };

/** One call to the simulated server: its answer, or its error as supabase-js gives one. */
async function answer<T>(
  name: CallName,
  act: (world: World, now: number, inviteGoes: boolean) => Done<T>,
): Promise<RpcAnswer<T>> {
  const due = takeMeanwhile(name);
  if (due === 'offline') return NO_ANSWER;
  try {
    const data = await actOnWorld((world) => {
      const now = worldNow(world);
      const other = typeof due === 'function' ? due(world, now) : null;
      const done = act(other ? { ...world, ...other } : world, now, due !== 'inviteFails');
      return { patch: other ? { ...other, ...done.patch } : done.patch, result: done.result };
    });
    // Done, but the phone never hears it.
    return due === 'answerLost' ? NO_ANSWER : { data, error: null };
  } catch (error) {
    if (error instanceof CounterError || error instanceof LoyaltyError) {
      return { data: null, error: { code: error.code, message: error.message } };
    }
    throw error;
  }
}

const rpc: CounterRpc = (name, args) => {
  if (name === 'staff_scan') keepCode((args as FunctionArgs<'staff_scan'>).p_payload);
  return answer(name, (world, now) => FUNCTIONS[name](world, args, now));
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The edge function staff-add-customer: the same checks, answers and error codes. */
const addCustomer: CounterSource['addCustomer'] = async (request) => {
  const { shift_token: token, phone, drinks, request_id: requestId } = request;
  if (!token || !UUID.test(requestId)) return { data: null, error: { code: 'bad_request' } };
  const { data, error } = await answer('add_customer', (world, now, inviteGoes) => {
    const shift = shiftOf(world, token, now);
    const act = addCustomerAt(world, shift, phone, drinks, requestId, now, inviteGoes);
    // The invite is for the customer's side of the phone, where it shows. No push goes: a number
    // that can be added has no phone signed in.
    return act;
  });
  return { data, error: error?.code === '22023' ? { ...error, code: 'bad_request' } : error };
};

// What the phone keeps ---------------------------------------------------------------------------

/** The set-up of the phone that is showing: a customer's phone is nobody's counter. */
const setUpOf = (world: World | null): CounterConfig | null =>
  world?.settings.side === 'counter' ? world.counter.phone : null;

export const simCounterSource: CounterSource = counterWithConnection({
  rpc,
  addCustomer,
  simulatedCodes,
  ownedCafes: async (userId) => cafesOwnedBy((await loadWorld()).counter, userId),

  now: () => {
    const world = currentWorld();
    return world ? worldNow(world) : Date.now();
  },
  watchClock: (onChange) => watchWorld(['clock'], onChange),

  loadSetUp: async () => setUpOf(await loadWorld()),
  watchSetUp: (onChange) =>
    watchWorld(['settings', 'counter'], () => onChange(setUpOf(currentWorld()))),

  async saveSetUp(config) {
    await loadWorld();
    updateWorld((world) => {
      const counter = { ...world.counter, phone: config };
      if (world.settings.side === 'counter') return { counter };
      // The owner's own phone becomes the counter: it is signed out in the same moment.
      return {
        counter,
        auth: signOut(world.auth, worldNow(world)),
        settings: { ...world.settings, side: 'counter' },
      };
    });
  },

  async clearSetUp() {
    await loadWorld();
    updateWorld((world) => {
      const { auth, counter } = signOutOfCounter(world, worldNow(world)) ?? world;
      // An ordinary phone again, with nobody signed in. The customer's own phone is not revoked:
      // picking them on the preview page brings them back.
      return {
        counter: { ...counter, phone: null },
        auth: { ...auth, session: null },
        settings: { ...world.settings, side: 'customer' },
      };
    });
  },
});
