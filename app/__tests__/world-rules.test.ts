// The simulated world's loyalty rules (D63), against the cases the server's own tests check in
// supabase/tests/07_loyalty, 08_redeem_undo and 09_add_customer, so the two answer alike. Run on
// the seeded world: Ayesha with her cards, Hira added at Grove, Hina who owns Grove.
import {
  cardOf,
  passPayload,
  readyRewardsOf,
  staffAddCustomer,
  staffAddCustomerCheck,
  staffAddCustomerInvited,
  staffRecordVisit,
  staffRedeemReward,
  staffScan,
  staffUndoVisit,
  seasonBoard,
  type People,
  type Shift,
} from '../src/data/sim/rules/loyalty';
import { createAccount } from '../src/data/sim/rules/auth';
import { giveDigits, MAX_DIGIT_TRIES, staffScanDigits } from '../src/data/sim/rules/rewardDigits';
import { seedWorld } from '../src/data/sim/seed';
import { DAY_MS, MINUTE_MS, seasonKey, windowOf } from '../src/data/sim/time';
import { base32Encode, passCode } from '../src/lib/totp';
import type { JsonObject, LoyaltyPart, World } from '../src/data/sim/types';
import { BOARD_START } from '../testing/world';

const START = BOARD_START;
const world = seedWorld(START, 0);
const people: People = { accounts: world.auth.accounts, devices: world.auth.devices };
const base = world.loyalty;

const BILAL: Shift = { cafeId: 'grove-coffee', staffId: 'bilal' };
const MAHNOOR: Shift = { cafeId: 'lantern', staffId: 'mahnoor' };
const USMAN: Shift = { cafeId: 'lantern-model-town', staffId: 'usman' };
const JUNIPER: Shift = { cafeId: 'juniper', staffId: 'juniper-barista' };

const deviceOf = (userId: string) =>
  people.devices.find((d) => d.userId === userId && d.revokedAt === null)!;
/** The code on someone's phone at a moment. */
const pass = (userId: string, at = START) => passPayload(deviceOf(userId), windowOf(at));
const record = (loyalty: LoyaltyPart, shift: Shift, userId: string, drinks: number, at = START) =>
  staffRecordVisit(loyalty, people, shift, pass(userId, at), drinks, at);
/** A moment so many code windows later, so each visit has a code of its own. */
const later = (windows: number) => START + windows * 30_000;

/** XP on this season's board for a person. */
const seasonXp = (loyalty: LoyaltyPart, userId: string, at = START) =>
  seasonBoard(loyalty, seasonKey('Lahore', at)).find((t) => t.userId === userId)?.xp ?? 0;

const ready = (loyalty: LoyaltyPart, userId: string, brandId: string, at = START) =>
  readyRewardsOf(loyalty, userId, brandId, at);

describe('the pass code (RFC 6238, SHA-1, 30 s, 6 digits)', () => {
  const secret = base32Encode(Uint8Array.from('12345678901234567890', (c) => c.charCodeAt(0)));

  it('encodes the test secret in base32', () => {
    expect(secret).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  });

  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
    [20000000000, '353130'],
  ])('at %i seconds is %s', (seconds, code) => {
    expect(passCode(secret, windowOf(seconds * 1000))).toBe(code);
  });
});

describe('staff_scan', () => {
  it('accepts the current code and one window either side', () => {
    for (const step of [0, -1, 1]) {
      const code = passPayload(deviceOf('ayesha'), windowOf(START) + step);
      expect(staffScan(base, people, BILAL, code, START).status).toBe('ok');
    }
    for (const step of [-2, 2]) {
      const code = passPayload(deviceOf('ayesha'), windowOf(START) + step);
      expect(staffScan(base, people, BILAL, code, START)).toEqual({
        status: 'invalid_pass',
        reason: 'code',
      });
    }
  });

  it('refuses text that is not a pass, and phones it does not know or that signed out', () => {
    expect(staffScan(base, people, BILAL, 'hello', START)).toEqual({
      status: 'invalid_pass',
      reason: 'format',
    });
    const unknown = 'caffe1:11111111-1111-4111-8111-111111111111:123456';
    expect(staffScan(base, people, BILAL, unknown, START)).toMatchObject({ reason: 'device' });
    const gone: People = {
      ...people,
      devices: people.devices.map((d) => ({ ...d, revokedAt: new Date(START).toISOString() })),
    };
    expect(staffScan(base, gone, BILAL, pass('ayesha'), START)).toMatchObject({ reason: 'device' });
  });

  it('shows the counter the customer, their card and what a scan would earn', () => {
    expect(staffScan(base, people, BILAL, pass('ayesha'), START)).toMatchObject({
      status: 'ok',
      customer: { display_name: 'Ayesha Rana' },
      card: { brand_name: 'Grove Coffee', slots: 6, punches: 4, rewards_ready: 0 },
      is_staff_here: false,
      already_recorded: false,
      max_drinks: 20,
      phone_masked: '+92 300 ••• 0011',
      xp_drinks_left: 3,
      first_visit: false,
    });
    expect(staffScan(base, people, MAHNOOR, pass('ayesha'), START)).toMatchObject({
      card: { punches: 0, rewards_ready: 1 },
    });
    expect(staffScan(base, people, JUNIPER, pass('ayesha'), START)).toMatchObject({
      first_visit: true,
      member_since: null,
    });
  });

  it('marks staff at their own brand, and refuses a shift at another café', () => {
    expect(staffScan(base, people, BILAL, pass('hina'), START).is_staff_here).toBe(true);
    expect(staffScan(base, people, MAHNOOR, pass('hina'), START).is_staff_here).toBe(false);
    expect(() =>
      staffScan(base, people, { cafeId: 'lantern', staffId: 'bilal' }, pass('ayesha'), START),
    ).toThrow(expect.objectContaining({ code: 'CF003' }));
  });

  it('writes nothing', () => {
    const before = JSON.stringify(base);
    staffScan(base, people, BILAL, pass('ayesha'), START);
    expect(JSON.stringify(base)).toBe(before);
  });
});

describe('staff_record_visit', () => {
  it('gives one punch a drink, and 10 XP a drink', () => {
    const { loyalty, result } = record(base, BILAL, 'ayesha', 1);
    expect(result).toMatchObject({
      status: 'recorded',
      repeat: false,
      drinks: 1,
      punches_added: 1,
      rewards_created: [],
      card: { punches: 5 },
      xp_added: 10,
      xp: { drinks: 10, first_visit: 0 },
    });
    expect(seasonXp(loyalty, 'ayesha')).toBe(900);
  });

  it('adds 40 XP for a first visit to a café, apart from punches', () => {
    const { loyalty, result } = record(base, JUNIPER, 'ayesha', 2);
    expect(result).toMatchObject({
      punches_added: 2,
      card: { punches: 2 },
      xp: { drinks: 20, first_visit: 40 },
    });
    expect(seasonXp(loyalty, 'ayesha')).toBe(950);
    // A second café visit the same day is not a first one.
    const again = record(loyalty, JUNIPER, 'ayesha', 1, later(1));
    expect(again.result).toMatchObject({ xp: { drinks: 10, first_visit: 0 } });
  });

  it('turns a full card into a reward, with the rest on a new card', () => {
    const full = record(base, BILAL, 'ayesha', 2);
    expect(full.result).toMatchObject({
      card: { punches: 0, rewards_ready: 1 },
      rewards_created: [{ expires_at: new Date(START + 90 * DAY_MS).toISOString() }],
    });
    const over = record(base, BILAL, 'ayesha', 3);
    expect(over.result).toMatchObject({ card: { punches: 1, rewards_ready: 1 } });
  });

  it('fills several cards from one big order, and flags more than 10 drinks', () => {
    const { loyalty, result } = record(base, BILAL, 'ayesha', 15);
    expect(result).toMatchObject({ card: { punches: 1, rewards_ready: 3 } });
    expect(loyalty.flags).toHaveLength(1);
    expect(loyalty.flags[0]).toMatchObject({ kind: 'large_order', drinks: 15, staffId: 'bilal' });
    expect(record(base, BILAL, 'ayesha', 10).loyalty.flags).toHaveLength(0);
  });

  it('counts at most 3 drinks and 2 check-ins a café a day toward XP', () => {
    const one = record(base, BILAL, 'ayesha', 2);
    expect(one.result).toMatchObject({ xp: { drinks: 20 } });
    const two = record(one.loyalty, BILAL, 'ayesha', 2, later(1));
    expect(two.result).toMatchObject({ xp: { drinks: 10 } });
    const three = record(two.loyalty, BILAL, 'ayesha', 1, later(2));
    expect(three.result).toMatchObject({ punches_added: 1, xp: { drinks: 0, first_visit: 0 } });
    // Another café has its own count, and so does the next day.
    const elsewhere = record(three.loyalty, MAHNOOR, 'ayesha', 3, later(3));
    expect(elsewhere.result).toMatchObject({ xp: { drinks: 30 } });
    const tomorrow = record(three.loyalty, BILAL, 'ayesha', 3, START + DAY_MS);
    expect(tomorrow.result).toMatchObject({ xp: { drinks: 30 } });
  });

  it('answers a repeat scan of one code with the first result, and writes nothing', () => {
    const first = record(base, BILAL, 'ayesha', 2);
    const again = record(first.loyalty, BILAL, 'ayesha', 5);
    expect(again.result).toEqual({ ...first.result, repeat: true });
    expect(again.loyalty).toBe(first.loyalty);
    // The same code at another café has been used.
    expect(record(first.loyalty, MAHNOOR, 'ayesha', 1).result).toEqual({ status: 'code_used' });
    // The next code is a new visit.
    expect(record(first.loyalty, BILAL, 'ayesha', 1, later(1)).result).toMatchObject({
      status: 'recorded',
      repeat: false,
    });
  });

  it('refuses staff at their own café, too many drinks, and no drinks', () => {
    expect(record(base, BILAL, 'hina', 1).result).toEqual({ status: 'staff_here' });
    expect(record(base, MAHNOOR, 'hina', 1).result).toMatchObject({ status: 'recorded' });
    expect(record(base, BILAL, 'ayesha', 21).result).toEqual({
      status: 'too_many_drinks',
      max_drinks: 20,
    });
    expect(() => record(base, BILAL, 'ayesha', 0)).toThrow(
      expect.objectContaining({ code: '22023' }),
    );
  });
});

describe('staff_redeem_reward', () => {
  const lantern = ready(base, 'ayesha', 'lantern')[0]!;
  const redeem = (
    loyalty: LoyaltyPart,
    shift: Shift,
    userId: string,
    rewardId: string,
    at = START,
  ) => staffRedeemReward(loyalty, people, shift, pass(userId, at), rewardId, at);

  it('uses a reward at any café of its brand (D48), with no punch and no XP', () => {
    const used = redeem(base, USMAN, 'ayesha', lantern.id);
    expect(used.result).toMatchObject({
      status: 'redeemed',
      customer: { display_name: 'Ayesha Rana' },
      card: { punches: 0, rewards_ready: 0 },
    });
    expect(seasonXp(used.loyalty, 'ayesha')).toBe(890);
    const reward = used.loyalty.rewards.find((r) => r.id === lantern.id);
    expect(reward).toMatchObject({
      redeemedCafeId: 'lantern-model-town',
      redeemedStaffId: 'usman',
    });

    // The same scan can then record the paid drinks on the new card.
    expect(record(used.loyalty, USMAN, 'ayesha', 1).result).toMatchObject({
      status: 'recorded',
      repeat: false,
      card: { punches: 1 },
    });
    // It cannot be used twice, and the counter hears where it went.
    expect(redeem(used.loyalty, MAHNOOR, 'ayesha', lantern.id).result).toMatchObject({
      status: 'already_redeemed',
      cafe_name: 'Lantern Model Town',
    });
  });

  it("refuses another brand, another customer's reward, an unknown one and an expired one", () => {
    expect(redeem(base, BILAL, 'ayesha', lantern.id).result).toEqual({ status: 'other_brand' });
    expect(redeem(base, MAHNOOR, 'hina', lantern.id).result).toEqual({
      status: 'not_this_customer',
    });
    expect(redeem(base, MAHNOOR, 'ayesha', 'nothing').result).toEqual({ status: 'not_found' });
    const expires = Date.parse(lantern.expiresAt);
    expect(redeem(base, MAHNOOR, 'ayesha', lantern.id, expires).result).toEqual({
      status: 'expired',
      expires_at: lantern.expiresAt,
    });
    expect(redeem(base, MAHNOOR, 'ayesha', lantern.id, expires - 1).result).toMatchObject({
      status: 'redeemed',
    });
  });
});

describe('staff_undo_visit', () => {
  const undo = (loyalty: LoyaltyPart, shift: Shift, visitId: string, at = START) =>
    staffUndoVisit(loyalty, people, shift, visitId, at);
  const visitId = (result: JsonObject) => result.visit_id as string;

  it('takes back the punches, the XP and the reward the visit made', () => {
    const done = record(base, BILAL, 'ayesha', 3);
    const undone = undo(done.loyalty, BILAL, visitId(done.result), START + MINUTE_MS);
    expect(undone.result).toMatchObject({
      status: 'undone',
      punches_removed: 3,
      xp_removed: 30,
      rewards_voided: [(done.result.rewards_created as { id: string }[])[0]!.id],
      card: { punches: 4, rewards_ready: 0 },
    });
    expect(seasonXp(undone.loyalty, 'ayesha')).toBe(890);
    expect(ready(undone.loyalty, 'ayesha', 'grove')).toHaveLength(0);
    // Its code stays used.
    expect(record(undone.loyalty, BILAL, 'ayesha', 1).result).toEqual({ status: 'undone' });
    expect(undo(undone.loyalty, BILAL, visitId(done.result)).result).toMatchObject({
      status: 'already_undone',
    });
  });

  it('gives back the first-visit bonus for a later first visit', () => {
    const first = record(base, JUNIPER, 'ayesha', 1);
    const undone = undo(first.loyalty, JUNIPER, visitId(first.result));
    expect(undone.result).toMatchObject({ xp_removed: 50 });
    expect(record(undone.loyalty, JUNIPER, 'ayesha', 1, later(1)).result).toMatchObject({
      xp: { drinks: 10, first_visit: 40 },
    });
  });

  it('works for 10 minutes, on the latest visit only, at the café that recorded it', () => {
    const one = record(base, BILAL, 'ayesha', 1);
    const id = visitId(one.result);
    expect(undo(one.loyalty, BILAL, id, START + 10 * MINUTE_MS).result).toMatchObject({
      status: 'undone',
    });
    expect(undo(one.loyalty, BILAL, id, START + 10 * MINUTE_MS + 1).result).toEqual({
      status: 'too_late',
    });
    expect(undo(one.loyalty, MAHNOOR, id).result).toEqual({ status: 'other_cafe' });
    const two = record(one.loyalty, BILAL, 'ayesha', 1, later(1));
    expect(undo(two.loyalty, BILAL, id, later(2)).result).toEqual({ status: 'not_latest' });
    expect(undo(base, BILAL, 'nothing').result).toEqual({ status: 'not_found' });
  });

  it('is refused once the reward the visit made has been used', () => {
    const filled = record(base, BILAL, 'ayesha', 2);
    const reward = (filled.result.rewards_created as { id: string }[])[0]!;
    const used = staffRedeemReward(
      filled.loyalty,
      people,
      BILAL,
      pass('ayesha', later(1)),
      reward.id,
      later(1),
    );
    expect(used.result.status).toBe('redeemed');
    expect(undo(used.loyalty, BILAL, visitId(filled.result), later(2)).result).toEqual({
      status: 'reward_used',
    });
  });
});

describe('staff-add-customer', () => {
  const NEW = '+923001234567';
  const withNew = createAccount(world.auth, NEW, START);
  const newPeople: People = {
    accounts: withNew.auth.accounts,
    devices: withNew.auth.devices,
  };
  const add = (
    loyalty: LoyaltyPart,
    phone: string,
    drinks: number,
    requestId: string,
    at = START,
    who = newPeople,
  ) => staffAddCustomer(loyalty, who, BILAL, phone, drinks, requestId, at);

  it('checks before anything is made', () => {
    const check = (phone: string, drinks = 1) =>
      staffAddCustomerCheck(base, people, BILAL, phone, drinks, 'check');
    expect(check('0300 1234567')).toEqual({ status: 'ok', user_id: null, phone: NEW });
    expect(check('12345')).toEqual({ status: 'invalid_phone' });
    expect(check('+923000000011')).toEqual({ status: 'has_app' });
    expect(check('+923000000013')).toEqual({ status: 'staff_here' });
    expect(check(NEW, 21)).toEqual({ status: 'too_many_drinks', max_drinks: 20 });
  });

  it('records the first punch, and claims the day\u2019s invite once', () => {
    const first = add(base, NEW, 1, 'r1');
    expect(first.result).toMatchObject({
      invite_due: true,
      brand_name: 'Grove Coffee',
      result: {
        status: 'added',
        customer: { phone: NEW },
        punches_added: 1,
        xp: { drinks: 10, first_visit: 40 },
        invite_sent: false,
      },
    });
    const sent = staffAddCustomerInvited(
      first.loyalty,
      first.result.result.visit_id as string,
      true,
      'whatsapp',
    );
    expect(sent.result).toMatchObject({ invite_sent: true });

    // A retry of the same request answers the same, with nothing recorded twice.
    const retry = add(sent.loyalty, NEW, 1, 'r1');
    expect(retry.loyalty).toBe(sent.loyalty);
    expect(retry.result).toMatchObject({ invite_due: false, result: { repeat: true } });

    // Another add the same day is a second visit, with no second invite.
    const second = add(sent.loyalty, NEW, 2, 'r2', later(5));
    expect(second.result).toMatchObject({
      invite_due: false,
      result: { status: 'added', punches_added: 2 },
    });
    const tomorrow = add(second.loyalty, NEW, 1, 'r3', START + DAY_MS);
    expect(tomorrow.result.invite_due).toBe(true);
  });

  it('claims the invite again when it did not go out', () => {
    const first = add(base, NEW, 1, 'r1');
    const failed = staffAddCustomerInvited(
      first.loyalty,
      first.result.result.visit_id as string,
      false,
      null,
    );
    expect(failed.result).toMatchObject({ invite_sent: false });
    expect(add(failed.loyalty, NEW, 1, 'r2', later(1)).result.invite_due).toBe(true);
  });

  it('needs the account first, as the server does', () => {
    expect(() => add(base, '+923009999999', 1, 'x', START, people)).toThrow(
      expect.objectContaining({ code: 'P0002' }),
    );
  });
});

describe('the seeded world', () => {
  it('starts where the boards stand', () => {
    expect(cardOf(base, 'ayesha', 'grove')).toMatchObject({ punches: 4 });
    expect(cardOf(base, 'ayesha', 'oakline')).toMatchObject({ punches: 3 });
    expect(cardOf(base, 'ayesha', 'ferrow')).toMatchObject({ punches: 1 });
    expect(cardOf(base, 'ayesha', 'lantern')).toMatchObject({ punches: 0 });
    const reward = ready(base, 'ayesha', 'lantern');
    expect(reward).toHaveLength(1);
    expect(Math.round((Date.parse(reward[0]!.expiresAt) - START) / DAY_MS)).toBe(5);
    expect(seasonXp(base, 'ayesha')).toBe(890);
    expect(cardOf(base, 'hira', 'grove')).toMatchObject({ punches: 1 });
  });
});

describe('the digits of a reward (my_reward_digits, staff_scan_digits)', () => {
  const phone = { userId: 'ayesha', deviceId: deviceOf('ayesha').id };
  const reward = ready(base, 'ayesha', 'lantern')[0]!;
  const SECOND = 1000;
  const iso = (at: number) => new Date(at).toISOString();
  /** Counter phones of Lantern (two) and Grove, each with a shift: the token is the phone's id. */
  const counters = [MAHNOOR, USMAN, BILAL].map((shift, i) => ({ ...shift, id: `counter-${i}` }));
  const [here, sister, elsewhere] = counters.map(({ id }) => id) as [string, string, string];
  const open: World = {
    ...world,
    counter: {
      ...world.counter,
      devices: counters.map(({ id, cafeId }) => ({
        id,
        secret: id,
        cafeId,
        createdBy: null,
        createdAt: iso(START),
        revokedAt: null,
      })),
      shifts: counters.map(({ id, cafeId, staffId }) => ({
        token: id,
        counterDeviceId: id,
        cafeId,
        staffId,
        startedAt: iso(START),
        expiresAt: iso(START + DAY_MS),
      })),
    },
  };
  const ask = (w: World, at = START, pick?: () => string) => {
    const { patch, result } = giveDigits(w, phone, reward.id, at, pick);
    return { w: { ...w, ...patch }, digits: result?.digits, result };
  };
  const type = (w: World, token: string, digits: string, at = START) => {
    const { patch, result } = staffScanDigits(w, token, digits, at);
    return { w: { ...w, ...patch }, result };
  };

  it('stay the same until their last 30 seconds, when new ones come and both work', () => {
    const first = ask(open);
    expect(first.result).toEqual({
      digits: expect.stringMatching(/^\d{4}$/),
      goodFor: 120,
      askAgainIn: 90,
    });
    expect(ask(first.w, START + 89 * SECOND).digits).toBe(first.digits);
    const next = ask(first.w, START + 90 * SECOND);
    expect(next.digits).not.toBe(first.digits);
    for (const digits of [first.digits!, next.digits!]) {
      expect(type(next.w, here, digits, START + 119 * SECOND).result.status).toBe('ok');
    }
    expect(type(next.w, here, first.digits!, START + 120 * SECOND).result).toEqual({
      status: 'wrong_digits',
    });
  });

  it('are never those of somebody else, nor ones that just ended', () => {
    const { w } = ask(open, START, () => '4821');
    const ended = { ...w, counter: { ...w.counter, digits: [...w.counter.digits!] } };
    const again = ask(ended, START + 5 * MINUTE_MS, () => '4821');
    expect(again.digits).not.toBe('4821');
    expect(ask(ended, START + 13 * MINUTE_MS, () => '4821').digits).toBe('4821');
  });

  it('lead to the pass of that phone at any café of the brand, and use nothing up', () => {
    const { w, digits } = ask(open);
    for (const token of [here, sister]) {
      expect(type(w, token, digits!).result).toMatchObject({
        status: 'ok',
        payload: pass('ayesha'),
        reward_id: reward.id,
        already_recorded: false,
      });
    }
    expect(type(w, elsewhere, digits!).result).toEqual({ status: 'wrong_digits' });
    expect(ready(w.loyalty, 'ayesha', 'lantern')).toHaveLength(
      ready(base, 'ayesha', 'lantern').length,
    );
  });

  it('go when the reward is used, and open it straight after an order too', () => {
    const { w, digits } = ask(open);
    const ordered = { ...w, loyalty: record(w.loyalty, MAHNOOR, 'ayesha', 1).loyalty };
    const { result } = type(ordered, here, digits!);
    expect(result).toMatchObject({
      status: 'ok',
      already_recorded: false,
      payload: pass('ayesha', later(1)),
    });
    const used = staffRedeemReward(
      ordered.loyalty,
      people,
      MAHNOOR,
      String(result.payload),
      reward.id,
      START,
    );
    expect(used.result.status).toBe('redeemed');
    const after = { ...ordered, loyalty: used.loyalty };
    expect(type(after, here, digits!).result).toEqual({ status: 'wrong_digits' });
    expect(ask(after).result).toBeNull();
  });

  it('make a counter phone wait after 10 wrong ones in 15 minutes, and no other', () => {
    let { w, digits } = ask(open);
    for (let i = 0; i < MAX_DIGIT_TRIES; i++) w = type(w, here, 'none', START + i * SECOND).w;
    const at = START + 60 * SECOND;
    expect(type(w, here, digits!, at).result).toEqual({ status: 'wait', try_again_in: 14 * 60 });
    expect(type(w, sister, digits!, at).result.status).toBe('ok');
    expect(type(w, here, 'none', START + 15 * MINUTE_MS).result.status).toBe('wrong_digits');
  });
});
