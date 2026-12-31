// What a kept copy may say before the server has answered (owner's direction 2: "Places left, reward
// state and verification are never shown from a saved copy as if current"). The rule is by the name
// of the field, so it holds for a screen written later too.
import {
  EVERY_COPY_CAN_BE_HIDDEN,
  fromCopy,
  NEVER_FROM_A_COPY,
  ONLY_WITH_ITS_AGE,
  withoutPlaces,
  type Kept,
  type KeptName,
} from '../src/data/copies';
import { loadWorld, simSource } from '../src/data/sim';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'dev' }));

type Found = { path: string; name: string; value: unknown; beside: Record<string, unknown> };
/** Every field at any depth. */
function fields(data: unknown, path = ''): Found[] {
  if (Array.isArray(data)) return data.flatMap((item, i) => fields(item, `${path}[${i}]`));
  if (!data || typeof data !== 'object') return [];
  const beside = data as Record<string, unknown>;
  return Object.entries(beside).flatMap(([name, value]) => [
    { path: `${path}.${name}`, name, value, beside },
    ...fields(value, `${path}.${name}`),
  ]);
}

const id = 'grove-coffee';
const READS: { [N in KeptName]: () => Promise<Kept[N] | null> } = {
  home: () => simSource.home(),
  wallet: () => simSource.wallet(),
  explore: () => simSource.explore(),
  communities: () => simSource.communities.tab(),
  people: () => simSource.season.people(),
  challenges: () => simSource.season.challenges(),
  board: () => simSource.communities.board(),
  mostVisited: () => simSource.door.mostVisited(),
  ownPage: () => simSource.people.own(),
  myPage: () => simSource.people.myPage(),
  punchShares: () => simSource.friends.history(),
  hangouts: () => simSource.hangouts.tab(),
  cardAsks: () => simSource.cardAsks.mine(),
  card: () => simSource.walletCard(id),
  cafe: () => simSource.cafePage(id),
  community: async () => {
    const tab = await simSource.communities.tab();
    return simSource.communities.community(tab!.week[0]!.community.id);
  },
};

describe('a kept copy', () => {
  it.each(Object.keys(READS) as KeptName[])(
    'of %s says nothing that may have changed',
    async (n) => {
      await loadWorld();
      const read = await READS[n]();
      expect(read).toBeTruthy();
      const nothing = [null, false];
      for (const { path, name, value, beside } of fields(fromCopy(read, false))) {
        if ((NEVER_FROM_A_COPY as readonly string[]).includes(name))
          expect([path, value]).toEqual([path, null]);
        if (
          (ONLY_WITH_ITS_AGE as readonly string[]).includes(name) &&
          !nothing.includes(value as null)
        )
          expect([path, value]).toEqual([path, []]);
        // A full card is a reward that waits.
        if (name === 'punches' && typeof value === 'number' && typeof beside.slots === 'number')
          expect(value).toBeLessThan(beside.slots);
      }
      // Under the line that says how old it is a reward may show, for its code works without internet.
      for (const { path, name, value } of fields(fromCopy(read, true))) {
        if ((NEVER_FROM_A_COPY as readonly string[]).includes(name))
          expect([path, value]).toEqual([path, null]);
      }
    },
  );

  it('has something to hide in the invented data, or the test above proves nothing', async () => {
    await loadWorld();
    const found = await Promise.all(Object.values(READS).map((read) => read()));
    const names = new Set(fields(found).map((field) => field.name));
    for (const name of ['placesLeft', 'going', 'rewards', 'scanned']) expect(names).toContain(name);
  });

  it('has none that is on now, and says nowhere, however the tab was kept', async () => {
    await loadWorld();
    const tab = (await simSource.hangouts.tab())!;
    expect(tab.onNow.length).toBeGreaterThan(0);
    expect(tab.yours.some((h) => h.where !== null)).toBe(true);
    // Kept by a version that knew none of it: the names are there all the same.
    const { onNow: _on, ownNow: _own, ...before } = tab;
    for (const kept of [withoutPlaces(tab), fromCopy(tab, true), fromCopy(before, false)]) {
      expect(kept).toMatchObject({ ownNow: null, onNow: [] });
      expect(fields(kept).filter(({ name, value }) => name === 'where' && value)).toEqual([]);
    }
    // One that is on in any other list of a read.
    expect(withoutPlaces({ list: [tab.onNow[0], tab.open[0]] }).list).toHaveLength(1);
  });

  it('of the Communities tab has the day of an event and the city, also of the one on top', async () => {
    await loadWorld();
    const tab = (await simSource.communities.tab())!;
    expect(tab.top).toMatchObject({ cafe: { name: 'Juniper' }, cafeHasCard: true });
    const kept = withoutPlaces(tab);
    const events = [kept.top!, ...kept.week];
    // One for women is in no copy.
    const open = tab.week.filter((e) => e.audience !== 'women');
    expect(open).toHaveLength(tab.week.length - 1);
    expect(events.map((e) => e.id)).toEqual([tab.top!.id, ...open.map((e) => e.id)]);
    for (const event of events) {
      expect(event).toMatchObject({ dayOnly: true, cafe: { name: 'Lahore', area: 'Lahore' } });
      expect(event).not.toHaveProperty('cafeHasCard');
      // Midnight in Lahore: the day without a time.
      expect(event.startsAt).toMatch(/T19:00:00\.000Z$/);
    }
    // One with its café's name in its title is called after its community.
    expect(events.map((e) => e.title)).toContain('An event by Night Sketch');
    expect(JSON.stringify(events)).not.toMatch(/fernhouse|juniper|nightjar/i);
  });

  it('never says that punches can still be shared, or with whom', () => {
    const order = { visitId: 'v', canShare: 3, friends: [{ id: 'hira', canReceive: true }] };
    const shown = { visitId: 'v', canShare: null, friends: [{ id: 'hira', canReceive: null }] };
    expect(fromCopy(order, false)).toEqual(shown);
    expect(fromCopy(order, true)).toEqual(shown);
  });

  it('keeps an empty list and a plain no, and everything else as it was', () => {
    const copy = { rewards: [], rewardReady: false, name: 'Grove', punches: 3, slots: 6, at: null };
    expect(fromCopy(copy, false)).toEqual(copy);
    expect(fromCopy({ rewards: [{ id: 'r' }], rewardReady: true }, false)).toEqual({
      rewards: null,
      rewardReady: null,
    });
    expect(fromCopy({ rewards: [{ id: 'r' }], rewardReady: true }, true)).toEqual({
      rewards: [{ id: 'r' }],
      rewardReady: true,
    });
    expect(fromCopy({ event: { placesLeft: 4, button: { kind: 'going' } } }, true)).toEqual({
      event: { placesLeft: null, button: null },
    });
    expect(fromCopy({ punches: 6, slots: 6 }, false)).toEqual({ punches: null, slots: 6 });
  });

  it('leaves a café on the map its card, so its ring stays pink', () => {
    const cafe = { punches: 6, slots: 6, rewardReady: true };
    expect(fromCopy(cafe, false)).toEqual({ punches: 0, slots: 6, rewardReady: null });
    expect(fromCopy(cafe, true)).toEqual(cafe);
  });

  it('is checked by the compiler for every read that has one', () => {
    expect(EVERY_COPY_CAN_BE_HIDDEN).toBe(true);
  });
});
