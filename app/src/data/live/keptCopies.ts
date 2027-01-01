// The copies of the last answers, for the live source: whose they are, and what in one has simply run
// out since it was read (an event that is over, the day of an event on the map). What may have changed
// on the server is taken out in ../copies.
import { readSaved, savedRound, writeSaved } from '../../lib/savedReads';
import { storedUserId } from '../../lib/savedSession';
import { dateNow } from '../../lib/serverClock';
import { withoutPlaces } from '../copies';
import { eventsTabOf } from '../eventsTab';
import { mapOrder } from '../../lib/map/cafes';
import type { DataSource } from '../source';
import type { CommunitiesTab, CommunityRow, Explore, Home, Wallet, WalletCard } from '../types';
import { lahoreDays, lahoreTime } from './explore';

export const cardIn = (wallet: Wallet | null, cafeId: string): WalletCard | null =>
  wallet?.cards.find((card) => card.brand.cafes.some((cafe) => cafe.id === cafeId)) ?? null;

export const savedFor = async <T>(name: string): Promise<T | null> =>
  (await readSaved<T>(name, (await storedUserId()) ?? ''))?.data ?? null;

/** What changed in a copy by time alone. */
const SINCE: Record<string, (data: never, at: number, now: Date) => unknown> = {
  // The cafés of last time, open or closed as of now, with the events still to come.
  explore(data: Explore, at, now): Explore {
    const passed = lahoreDays(now) - lahoreDays(new Date(at));
    const { minute } = lahoreTime(now);
    const events = data.events.map((e) => ({ ...e, day: e.day - passed }));
    return {
      ...data,
      clock: minute,
      events: events.filter((e) => e.day > 0 || (e.day === 0 && e.ends > minute)),
    };
  },
  communities(data: CommunitiesTab, _at, now): CommunitiesTab {
    const over = (e: { endsAt: string }) => Date.parse(e.endsAt) <= now.getTime();
    const rows = (list: CommunityRow[]) =>
      list.map((row) => (row.next && over(row.next) ? { ...row, next: null } : row));
    const week = data.week.filter((e) => !over(e));
    const theirs = new Set([...data.mine, ...(data.managed ?? [])].map((r) => r.community.id));
    return {
      ...data,
      // Its day is over, or the copy is from before there was one on top: the next one.
      ...(data.top && !over(data.top)
        ? { week }
        : eventsTabOf(week, (id) => theirs.has(id), now.getTime())),
      mine: rows(data.mine),
      discover: rows(data.discover),
      ...(data.managed ? { managed: rows(data.managed) } : {}),
    };
  },
  home: (data: Home, _at, now): Home =>
    data.event && Date.parse(data.event.endsAt) <= now.getTime() ? { ...data, event: null } : data,
};

/** The phone keeps no long texts (lib/savedReads), so of a big city's map the first cafés: they show first. */
export const MAP_COPY_CAFES = 80;
const shortEnough = (key: string, data: unknown): unknown =>
  key === 'explore' && (data as Explore).cafes.length > MAP_COPY_CAFES
    ? { ...(data as Explore), cafes: mapOrder(data as Explore).slice(0, MAP_COPY_CAFES) }
    : data;

export const liveSaved: NonNullable<DataSource['saved']> = {
  async ticket() {
    const asked = savedRound();
    const who = await storedUserId();
    return who && `${asked} ${who}`;
  },
  async read(key) {
    const who = (await storedUserId()) ?? '';
    const [name, id] = key.split(':') as [string, string?];
    if (name === 'card') {
      const wallet = await readSaved<Wallet>('wallet', who);
      const card = cardIn(wallet?.data ?? null, id!);
      return wallet && card ? { data: card, at: wallet.at } : null;
    }
    const copy = await readSaved<never>(key, who);
    const since = SINCE[name];
    return copy && since ? { at: copy.at, data: since(copy.data, copy.at, dateNow()) } : copy;
  },
  async write(key, data, ticket) {
    const [asked, who] = ticket.split(' ');
    // The wallet's copy holds each card.
    if (key.startsWith('card:') || who !== (await storedUserId())) return;
    // Where and when an event is never reaches the phone's storage.
    if (Number(asked) === savedRound())
      await writeSaved(key, who!, withoutPlaces(shortEnough(key, data)));
  },
};
