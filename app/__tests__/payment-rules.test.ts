// The rules of paid events in the simulated world (D127, docs/contracts/paid-events.md), what the phone
// may keep of them, and the words of every state.
import {
  cancelWords,
  hostStateText,
  paymentRefusal,
  paymentWords,
  refundWords,
  rupees,
  waitingText,
} from '../src/components/payments/copy';
import { refusedText } from '../src/components/communities/format';
import { noticeHref } from '../src/components/account/notices';
import { fromCopy } from '../src/data/copies';
import { AYESHA, BOOK_SWAP_EVENT, HIRA } from '../src/data/invented';
import { termsProblem, tidyNumber } from '../src/data/paymentTerms';
import { playAsCustomer, skipAhead } from '../src/data/sim/actions';
import { simCommunities } from '../src/data/sim/communitySource';
import { answerAsOrganisers, refundAsOrganisers, simPayments } from '../src/data/sim/paymentSource';
import { eventPaymentsOf } from '../src/data/sim/rules/payments';
import { simSource } from '../src/data/sim/source';
import { currentWorld, updateWorld } from '../src/data/sim/store';
import type { SimPayment } from '../src/data/sim/types';
import { setMyVerification } from '../src/data/sim/verificationSource';
import type {
  HostPayment,
  MyPayment,
  PaymentEnd,
  PaymentState,
  PriceTerms,
  Refund,
} from '../src/data/types/payments';
import { proofSize } from '../src/lib/proofSize';
import { timeLeftText } from '../src/lib/timeLeft';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));

const HOUR = 3_600_000;
const SWAP = BOOK_SWAP_EVENT;
const NOTHING = { uri: null, bytes: null };
const world = () => currentWorld()!;
const status = (userId: string) =>
  world().communities.rsvps.find((r) => r.eventId === SWAP && r.userId === userId)?.status;
const pushesTo = (userId: string) => world().inbox.pushes.filter((p) => p.userId === userId);
const mine = async () => (await simPayments.mine(SWAP))!;
const as = async (userId: string) => {
  await playAsCustomer(userId);
  await setMyVerification({ state: 'approved', verified: true, saysWoman: true });
};
const places = (capacity: number) =>
  updateWorld(({ communities }) => ({
    communities: {
      ...communities,
      events: communities.events.map((e) => (e.id === SWAP ? { ...e, capacity } : e)),
    },
  }));

describe('a place at a paid event', () => {
  it('is held for a day, and takes a place meanwhile', async () => {
    await openBoard('P1 Event page with a price');
    const before = (await simCommunities.event(SWAP)) as { placesLeft: number };
    expect(await simCommunities.rsvp(SWAP)).toMatchObject({ ok: true, status: 'held' });
    const after = await simCommunities.event(SWAP);
    expect(after).toMatchObject({
      placesLeft: before.placesLeft - 1,
      mine: { status: 'held' },
      button: { kind: 'pay' },
      price: { rs: 500, refundRule: 'until_24h', taking: true },
      payment: { state: 'holding', place: 'held' },
    });
    const p = await mine();
    const left = p.deadline! - Date.now();
    expect(left).toBeGreaterThan(24 * HOUR - 60_000);
    expect(left).toBeLessThanOrEqual(24 * HOUR + 1000);
    expect(p.details).toMatchObject({ method: 'easypaisa', number: '03000000000' });
    // Tapped twice: the same place, and one payment.
    await simCommunities.rsvp(SWAP);
    expect(world().payments.payments).toHaveLength(1);
  });

  it('goes back when the time runs out, and says so', async () => {
    await openBoard('P2 Your payment, a place held');
    await skipAhead(24 * HOUR + 60_000);
    expect(status(AYESHA.id)).toBe('cancelled');
    expect(await mine()).toMatchObject({ state: 'lapsed', ended: 'lapsed', details: null });
    expect(pushesTo(AYESHA.id).at(-1)).toMatchObject({ link: `/communities/pay/${SWAP}` });
    expect(await simPayments.sendProof(SWAP, NOTHING)).toEqual({ ok: false, reason: 'no_hold' });
    // There is room: they may take one again, with a new time.
    expect(await simCommunities.rsvp(SWAP)).toMatchObject({ ok: true, status: 'held' });
    expect((await mine()).state).toBe('holding');
  });

  it('stays held while the organisers look, and is a place from an hour before', async () => {
    await openBoard('P4 Your payment, the organisers are looking');
    await skipAhead(48 * HOUR);
    expect(status(AYESHA.id)).toBe('held');
    const starts = Date.parse(world().communities.events.find((e) => e.id === SWAP)!.startsAt);
    const now = simSource.now().getTime();
    await skipAhead(starts - now - 30 * 60_000);
    expect(status(AYESHA.id)).toBe('going');
    expect(await mine()).toMatchObject({ state: 'sent', place: 'going' });
  });

  it('is kept when the organisers say it arrived, and that stands', async () => {
    await openBoard('P6 Your payment, received');
    expect(status(AYESHA.id)).toBe('going');
    expect(await mine()).toMatchObject({ state: 'received', place: 'going', ended: null });
    expect(await answerAsOrganisers(false)).toBe(false);
  });

  it('takes one more picture after a "Not received", and is gone after the second', async () => {
    await openBoard('P5 Your payment, not received');
    const again = await mine();
    expect(again).toMatchObject({ state: 'again', place: 'held' });
    expect(again.deadline! - Date.now()).toBeLessThanOrEqual(12 * HOUR + 1000);
    expect(await simPayments.sendProof(SWAP, NOTHING)).toEqual({ ok: true });
    expect(await answerAsOrganisers(false)).toBe(true);
    expect(await mine()).toMatchObject({ state: 'not_received', ended: 'not_received' });
    expect(status(AYESHA.id)).toBe('cancelled');
    expect(await simCommunities.rsvp(SWAP)).toEqual({ ok: false, reason: 'stopped' });
  });

  it('stays from 30 minutes before the start: "Not received" is only written down then', async () => {
    const before = async (minutes: number) => {
      await openBoard('P4 Your payment, the organisers are looking');
      const starts = Date.parse(world().communities.events.find((e) => e.id === SWAP)!.startsAt);
      await skipAhead(starts - simSource.now().getTime() - minutes * 60_000);
      const told = pushesTo(AYESHA.id).length;
      expect(await answerAsOrganisers(false)).toBe(true);
      return {
        status: status(AYESHA.id),
        told: pushesTo(AYESHA.id).length - told,
        ...(await mine()),
      };
    };
    expect(await before(31)).toMatchObject({ state: 'again', place: 'held', status: 'held' });
    const written = { state: 'not_received', place: 'going', status: 'going', ended: null };
    expect(await before(29)).toMatchObject({ ...written, told: 0 });
    // The same for a guest who was let in: the answer does not say who is there.
    await openBoard('P4 Your payment, the organisers are looking');
    const starts = Date.parse(world().communities.events.find((e) => e.id === SWAP)!.startsAt);
    await skipAhead(starts - simSource.now().getTime() - 29 * 60_000);
    updateWorld(({ communities }) => ({
      communities: {
        ...communities,
        attendance: [
          ...communities.attendance,
          {
            eventId: SWAP,
            userId: AYESHA.id,
            how: 'scan' as const,
            setBy: 'p:zara',
            tryId: 'one',
            at: simSource.now().toISOString(),
          },
        ],
      },
    }));
    expect(await answerAsOrganisers(false)).toBe(true);
    expect(await mine()).toMatchObject({ state: 'not_received', place: 'going', ended: null });
    expect(status(AYESHA.id)).toBe('going');
  });

  it('is of "Guest with a ticket" for a host who blocked them, or whom they blocked', async () => {
    await openBoard('P4 Your payment, the organisers are looking');
    const { communityId } = world().communities.events.find((e) => e.id === SWAP)!;
    const [host, other] = world().communities.roles.filter((r) => r.communityId === communityId);
    const read = (userId: string, blocks: { by: string; id: string }[] = []) =>
      eventPaymentsOf(
        { ...world(), pages: { ...world().pages, blocks } },
        SWAP,
        userId,
        simSource.now().getTime(),
        () => null,
      )!.payments.find((p) => p.state === 'sent')!;
    const open = read(host!.userId);
    expect(open.person).toMatchObject({ id: AYESHA.id, name: 'Ayesha' });
    for (const block of [
      { by: host!.userId, id: AYESHA.id },
      { by: AYESHA.id, id: host!.userId },
    ]) {
      // Everything else is there, so the host can answer as for others.
      expect(read(host!.userId, [block])).toEqual({
        ...open,
        person: { id: null, name: 'Guest with a ticket', picture: null },
        checkedIn: false,
      });
      if (other) expect(read(other.userId, [block]).person).toEqual(open.person);
    }
  });

  it('goes to the next on the waitlist, who has 12 hours', async () => {
    await openBoard('P1 Event page with a price');
    places(1);
    await as(HIRA.id);
    expect(await simCommunities.rsvp(SWAP)).toMatchObject({ status: 'held' });
    await as(AYESHA.id);
    expect(await simCommunities.rsvp(SWAP)).toMatchObject({ status: 'waitlist' });
    await as(HIRA.id);
    expect(await simCommunities.cancelRsvp(SWAP)).toMatchObject({ ok: true });
    expect(status(AYESHA.id)).toBe('held');
    expect(pushesTo(AYESHA.id).at(-1)).toMatchObject({
      title: 'A place is held for you',
      link: `/communities/pay/${SWAP}`,
    });
    await as(AYESHA.id);
    expect((await mine()).deadline! - Date.now()).toBeLessThanOrEqual(12 * HOUR + 1000);
  });

  it('is held for 10 minutes to walk in, and theirs once the picture is sent', async () => {
    await openBoard('P3 Your payment, walking in');
    const p = (await simPayments.mine('margin-notes'))!;
    expect(p.deadline! - Date.now()).toBeLessThanOrEqual(10 * 60_000 + 1000);
    expect(await simPayments.sendProof('margin-notes', NOTHING)).toEqual({ ok: true });
    expect(await simPayments.mine('margin-notes')).toMatchObject({ state: 'sent', place: 'going' });
    expect(await simCommunities.event('margin-notes')).toMatchObject({
      button: { kind: 'walkedIn' },
    });
  });

  it('is refused with three unpaid already, and while nobody can be paid', async () => {
    await openBoard('P2 Your payment, a place held');
    const [one] = world().payments.payments as [SimPayment];
    const others = ['a', 'b', 'c'].map((id) => ({ ...one, id, eventId: id }));
    updateWorld(({ payments }) => ({ payments: { ...payments, payments: others } }));
    updateWorld(({ communities }) => ({
      communities: {
        ...communities,
        rsvps: communities.rsvps.filter((r) => !(r.eventId === SWAP && r.userId === AYESHA.id)),
      },
    }));
    expect(await simCommunities.rsvp(SWAP)).toEqual({ ok: false, reason: 'too_many_held' });
    expect(refusedText('too_many_held')).toBe(
      'You have three places to pay for. Pay for one or give it back first.',
    );
    await openBoard('P13 Event page, no new paid places');
    expect(await simCommunities.rsvp(SWAP)).toEqual({ ok: false, reason: 'paused' });
  });
});

describe('refunds', () => {
  it('are owed when a person cancels in time, and not after', async () => {
    await openBoard('P6 Your payment, received');
    expect(cancelWords(await mine(), simSource.now().getTime()).words).toMatch(/owe you Rs 500/);
    await simCommunities.cancelRsvp(SWAP);
    expect((await mine()).refund).toMatchObject({ state: 'owed', why: 'rule' });

    await openBoard('P6 Your payment, received');
    const starts = Date.parse(world().communities.events.find((e) => e.id === SWAP)!.startsAt);
    await skipAhead(starts - simSource.now().getTime() - 5 * HOUR);
    expect(cancelWords(await mine(), simSource.now().getTime()).words).toMatch(/no refund is owed/);
    await simCommunities.cancelRsvp(SWAP);
    expect((await mine()).refund).toMatchObject({ state: 'not_owed' });
  });

  it('are owed to everybody when the event is cancelled, until they say it arrived', async () => {
    await openBoard('P10 Your payment, event cancelled');
    expect((await mine()).refund).toMatchObject({ state: 'owed', why: 'event_cancelled' });
    expect(await refundAsOrganisers()).toBe(true);
    const marked = await mine();
    expect(marked.refund?.state).toBe('marked');
    expect(await simPayments.report(marked.id, 'no_refund', '')).toEqual({ ok: true });
    expect((await mine()).refund?.state).toBe('reported');
    expect(await simPayments.confirmRefund(marked.id)).toEqual({ ok: true });
    expect((await mine()).refund?.state).toBe('confirmed');
  });
});

describe('the price', () => {
  const terms: PriceTerms = {
    rs: 1500,
    refundRule: 'none',
    refundText: '',
    details: { method: 'jazzcash', bank: null, name: 'Zara Example', number: '03000000000' },
  };
  const wrong = (over: Partial<PriceTerms>, details: Partial<PriceTerms['details']> = {}) =>
    termsProblem({ ...terms, ...over, details: { ...terms.details, ...details } });

  it('has the limits of the server', () => {
    expect(termsProblem(terms)).toBeNull();
    for (const rs of [99, 25_001, 100.5, NaN]) expect(wrong({ rs })).toBe('price');
    expect(wrong({ refundText: 'a'.repeat(201) })).toBe('refund_text');
    expect(wrong({}, { name: 'Z' })).toBe('account_name');
    expect(wrong({}, { number: '0300000000' })).toBe('account_number');
    expect(wrong({}, { method: 'bank' })).toBe('bank');
    const bank = { method: 'bank', bank: 'Example Bank' } as const;
    expect(wrong({}, { ...bank, number: 'PK00EXAM0000000000000000' })).toBeNull();
    expect(wrong({}, { ...bank, number: '12' })).toBe('account_number');
  });

  it('takes a number however it was typed', () => {
    expect(tidyNumber('+92 300 000-0000', 'jazzcash')).toBe('03000000000');
    expect(tidyNumber('0300 0000000', 'easypaisa')).toBe('03000000000');
    expect(tidyNumber('pk00 exam 0000 0000', 'bank')).toBe('PK00EXAM00000000');
  });

  it('is set only by an organiser our team approved, and people going get a day to pay', async () => {
    await openBoard('P17 The price, not switched on');
    expect(await simPayments.mayCharge()).toBe(false);
    expect(await simPayments.setPrice(SWAP, terms, false)).toEqual({
      ok: false,
      reason: 'not_approved',
    });
    updateWorld(({ payments, auth, communities }) => ({
      payments: { ...payments, allowed: [auth.session!.userId] },
      communities: {
        ...communities,
        rsvps: [
          ...communities.rsvps,
          {
            eventId: SWAP,
            userId: AYESHA.id,
            status: 'going',
            joinedAt: communities.startedAt,
            queuedAt: null,
            changedAt: communities.startedAt,
          },
        ],
      },
    }));
    expect(await simPayments.setPrice(SWAP, terms, false)).toEqual({ ok: true, held: 1 });
    expect(status(AYESHA.id)).toBe('held');
    // Free again: the place is theirs, and nothing is owed.
    expect(await simPayments.clearPrice(SWAP, false)).toEqual({ ok: true });
    expect(status(AYESHA.id)).toBe('going');
  });
});

describe('a copy on the phone', () => {
  it('has no price, no payment and no held place', async () => {
    await openBoard('P2 Your payment, a place held');
    const page = await simCommunities.event(SWAP);
    for (const old of [true, false]) {
      const kept = fromCopy(page, old);
      expect(kept).toMatchObject({ price: null, payment: null, button: null });
      expect(JSON.stringify(kept)).not.toMatch(/held|500/);
    }
  });
});

describe('notices', () => {
  it('open the payment, and the organisers’ list', () => {
    expect(noticeHref({ screen: 'payment', eventId: 'e 1' })).toBe('/communities/pay/e%201');
    expect(noticeHref({ screen: 'eventPayments', communityId: 'c', eventId: 'e' })).toBe(
      '/organiser/c/event/e/payments',
    );
  });
});

describe('the words', () => {
  const base: MyPayment = {
    id: 'p',
    eventId: 'e',
    state: 'holding',
    place: 'held',
    until: null,
    deadline: null,
    rs: 1500,
    refundRule: 'until_24h',
    refundText: '',
    details: null,
    taking: true,
    changed: false,
    proof: null,
    proofAt: null,
    answers: [],
    ended: null,
    refund: null,
    event: { title: 'Quiet hour', startsAt: null, endsAt: null, day: null },
  };
  const STATES: PaymentState[] = [
    'holding',
    'sent',
    'again',
    'received',
    'not_received',
    'lapsed',
    'released',
  ];
  const ENDS: (PaymentEnd | null)[] = [
    null,
    'cancelled',
    'event_cancelled',
    'removed',
    'not_received',
    'lapsed',
    'walked_in',
    'free',
  ];
  const REFUNDS: Refund['state'][] = ['owed', 'not_owed', 'marked', 'confirmed', 'reported'];
  const said = [
    ...STATES.flatMap((state) =>
      ENDS.flatMap((ended) => [
        ...(['held', 'going', 'gone'] as const).map((place) =>
          paymentWords({ ...base, state, ended, place }),
        ),
        paymentWords({ ...base, state, ended, taking: false }),
      ]),
    ),
    ...REFUNDS.map((state) => refundWords({ state, why: null, markedAt: null }, 1500)),
    cancelWords(base, 0),
    cancelWords({ ...base, state: 'sent', proof: { uri: null } }, 0),
    cancelWords({ ...base, state: 'again', proof: { uri: null } }, 0),
    cancelWords({ ...base, state: 'sent', changed: true, proof: { uri: null } }, 0),
  ].map(({ title, words }) => `${title}. ${words}`);

  it('are there for every state', () => {
    for (const text of said) {
      expect(text).toMatch(/^[A-Z].{10,}/);
      expect(text).not.toMatch(/undefined|null|[!—–]/);
    }
    for (const state of STATES) {
      for (const ended of ENDS) {
        const text = hostStateText({ ...base, state, ended } as unknown as HostPayment, 0);
        expect(text).toMatch(/^[A-Z]/);
      }
    }
  });

  it('never say that Commotion took, holds or gives back money', () => {
    for (const text of said) {
      expect(text).not.toMatch(
        /Commotion|\bwe (hold|send|refund|pay)|\b[Pp]aid\b(?! you)(?<!already paid)/,
      );
    }
  });

  it('say numbers and times as the app does', () => {
    expect([650, 1500, 25_000].map(rupees)).toEqual(['Rs 650', 'Rs 1,500', 'Rs 25,000']);
    expect(timeLeftText(23 * HOUR + 59 * 60_000)).toBe('23 h 59 min left');
    expect(timeLeftText(12 * HOUR)).toBe('12 h left');
    expect(timeLeftText(9 * 60_000 + 31_200)).toBe('9:32 left');
    expect(timeLeftText(0)).toBe('The time is up');
    expect(waitingText(1, 2)).toBe('1 payment to look at · 2 refunds to make');
    expect(waitingText(0, 0)).toBeNull();
    expect(paymentRefusal('no_hold')).toBe('The time to send a picture is over.');
  });

  it('keep a long screenshot inside the limits of the server', () => {
    expect(proofSize(1080, 2400)).toEqual({ width: 1080, height: 2400 });
    expect(proofSize(2160, 4800)).toEqual({ width: 1440, height: 3200 });
    expect(proofSize(1080, 9000).height).toBeLessThanOrEqual(4096);
  });
});
