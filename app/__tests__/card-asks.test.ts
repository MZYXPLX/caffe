// "Ask for a punch card here", in the app's data layer: the real one with a stand-in for the server, and
// the simulated one with a café without a card.
import { liveCardAsks } from '../src/data/live/cardAsks';
import { targetOf } from '../src/data/sim/read/notifications';
import { cafeById } from '../src/data/sim/read/view';
import { simCardAsks } from '../src/data/sim/cardAsksSource';
import { FIRST_PERSON } from '../src/data/sim/rules/person';
import type { World } from '../src/data/sim/types';
import type { TypedSupabaseClient } from '../src/lib/supabase';
import { noticeHref } from '../src/components/account/notices';

let mockWorld: Pick<World, 'auth' | 'person'>;
jest.mock('../src/data/sim/store', () => ({
  // Asked for by the set-up of every test file.
  forgetWorldForTests: () => {},
  loadWorld: async () => mockWorld,
  actOnWorld: async (change: (world: unknown) => { patch: object | null; result: unknown }) => {
    const { patch, result } = change(mockWorld);
    mockWorld = { ...mockWorld, ...patch };
    return result;
  },
}));
jest.mock('../src/data/sim/read/view', () => ({
  ...jest.requireActual<object>('../src/data/sim/read/view'),
  cafeById: jest.fn(),
}));

describe('on the server', () => {
  const rpc = jest.fn();
  const changed = jest.fn();
  const cafes = jest.fn();
  let userId: string | null = 'me';
  const source = liveCardAsks({
    client: () => ({ rpc }) as unknown as TypedSupabaseClient,
    signedInUser: async () => userId,
    cardAsksChanged: changed,
    cafesChanged: cafes,
  });
  beforeEach(() => {
    jest.clearAllMocks();
    userId = 'me';
  });

  it('reads the cafés asked for, and asks for one more', async () => {
    rpc.mockResolvedValueOnce({ data: ['a'], error: null });
    expect(await source.mine()).toEqual(['a']);
    rpc.mockResolvedValueOnce({ data: ['a', 'b'], error: null });
    expect(await source.ask('b')).toEqual({ ok: true, cafeIds: ['a', 'b'] });
    expect(rpc.mock.calls).toEqual([['my_card_asks'], ['ask_for_card', { p_cafe_id: 'b' }]]);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(cafes).not.toHaveBeenCalled();
  });

  it('says why it did nothing', async () => {
    for (const [code, reason] of [
      ['55000', 'has_card'],
      ['P0002', 'not_found'],
      ['42501', 'signed_out'],
    ]) {
      rpc.mockResolvedValueOnce({ data: null, error: { code } });
      expect(await source.ask('b')).toEqual({ ok: false, reason });
    }
    expect(changed).not.toHaveBeenCalled();
    // It got its card in the meantime, or is gone: the café is read again.
    expect(cafes).toHaveBeenCalledTimes(2);
  });

  it('asks nothing with nobody signed in, and throws what never got there', async () => {
    userId = null;
    expect(await source.mine()).toBeNull();
    expect(await source.ask('b')).toEqual({ ok: false, reason: 'signed_out' });
    expect(rpc).not.toHaveBeenCalled();
    userId = 'me';
    rpc.mockResolvedValue({ data: null, error: { code: '' } });
    await expect(source.ask('b')).rejects.toEqual({ code: '' });
    await expect(source.mine()).rejects.toEqual({ code: '' });
  });
});

describe('in the simulated world', () => {
  const cafes: Record<string, { slots: number | null }> = {
    fernhouse: { slots: null },
    juniper: { slots: null },
    grove: { slots: 6 },
  };
  beforeEach(() => {
    jest.mocked(cafeById).mockImplementation((id) => cafes[id] as ReturnType<typeof cafeById>);
    mockWorld = {
      auth: { session: { userId: 'me' } } as World['auth'],
      person: { people: { other: { ...FIRST_PERSON, cardAsks: ['juniper'] } } },
    };
  });

  it('counts once per person and café', async () => {
    expect(await simCardAsks.mine()).toEqual([]);
    expect(await simCardAsks.ask('fernhouse')).toEqual({ ok: true, cafeIds: ['fernhouse'] });
    expect(await simCardAsks.ask('fernhouse')).toEqual({ ok: true, cafeIds: ['fernhouse'] });
    expect(await simCardAsks.ask('juniper')).toEqual({
      ok: true,
      cafeIds: ['fernhouse', 'juniper'],
    });
    expect(await simCardAsks.mine()).toEqual(['fernhouse', 'juniper']);
  });

  it('refuses as the server does', async () => {
    expect(await simCardAsks.ask('grove')).toEqual({ ok: false, reason: 'has_card' });
    expect(await simCardAsks.ask('nowhere')).toEqual({ ok: false, reason: 'not_found' });
    mockWorld.auth = { ...mockWorld.auth, session: null };
    expect(await simCardAsks.ask('fernhouse')).toEqual({ ok: false, reason: 'signed_out' });
    expect(await simCardAsks.mine()).toBeNull();
  });
});

it('"Juniper now has a punch card" opens the café', () => {
  expect(noticeHref({ screen: 'cafe', cafeId: 'a b' })).toBe('/explore/cafe/a%20b');
  expect(targetOf('/explore/cafe/juniper')).toEqual({ screen: 'cafe', cafeId: 'juniper' });
});
