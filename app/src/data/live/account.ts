// Profile's settings, notifications, exporting and deleting the account from the server (C8,
// 20261223190000_notifications.sql and 20261223200000_delete_account.sql). The server writes the
// notifications, decides when 18.3 is due and what deleting takes. Whether the phone shows
// notifications is the phone's own answer, and lib/push.ts gives the server its push token. A photo
// has nowhere to go.
import * as Notifications from 'expo-notifications';
import { Linking } from 'react-native';

import { clearStoredDevice } from '../../lib/device';
import { dayMonth } from '../../lib/dates';
import { confirmItIsThem, forgetFresh, freshFor } from '../../lib/freshSignIn';
import { lahore } from '../../lib/lahore';
import { linkProvider } from '../../lib/providerSignIn';
import { onReviewServer, setReviewServer } from '../../lib/reviewServer';
import type { SignInMethod } from '../../lib/signInMethods';
import { PROVIDERS, reasonOf, type Provider } from '../../lib/signInProblem';
import { mySignUp } from '../../lib/signUp';
import { makeChannels, pushesTurnedOnBy, refreshBadge, syncPush } from '../../lib/push';
import type { TypedSupabaseClient } from '../../lib/supabase';
import {
  emptyAccount,
  type AccountLosses,
  type AccountSource,
  type NoticeSwitches,
} from '../types/account';
import { deleteWith } from './deleteAccount';
import type { Notice, NoticeKind, NoticeTarget } from '../types/notifications';

type Tools = {
  client: () => TypedSupabaseClient | null;
  signedInUser: (db: TypedSupabaseClient) => Promise<string | null>;
  /** The list or the settings changed: only the screens that show them read again. */
  noticesChanged: () => void;
  /** The hangouts, and what is on now: who is at a café with them. */
  hangoutsChanged: () => void;
  /** Something about the account itself changed. */
  changed: () => void;
};

type SettingsJson = { area: string | null; areas: string[]; switches: NoticeSwitches };
type LossesJson = Omit<AccountLosses, 'blockedBy'> & { blocked_by: AccountLosses['blockedBy'] };
type DataJson = {
  name: string | null;
  phone: string | null;
  joined_at: string;
  show_name: boolean;
  hidden_from_boards: boolean;
  home_area: string | null;
  cards: { brand: string; punches: number; since: string }[];
  visits: { at: string; cafe: string; drinks: number; undone: boolean }[];
  rewards: {
    at: string;
    cafe: string;
    reward: string;
    expires_at: string;
    used_at: string | null;
  }[];
  seasons: { season: string; city: string; xp: number; rank: number | null }[];
  challenges: { title: string; done: number; goal: number }[];
  reviews: { at: string; cafe: string; stars: number; tags: string[]; text: string }[];
  communities: { name: string; since: string }[];
  /** Every request for a community they sent. Absent on a server without it. */
  community_requests?: {
    name: string;
    kind: string;
    about: string;
    link: string;
    people: string;
    often: string;
    status: string;
    sent_at: string;
    reason: string | null;
  }[];
  events: { title: string; starts_at: string; answer: string; attended: boolean }[];
  notifications: { at: string; title: string; body: string }[];
};

/** More than anyone gets in the 30 days the server keeps. */
const NOTICE_LIMIT = 300;
/** Shown in the neighbourhood's box until they pick one. */
export const NO_AREA = 'Not chosen yet';
/** How long a code that was right is good for another try. The server takes 5 minutes. */
const CODE_KEPT_MS = 4 * 60_000;

const phoneAllows = (): Promise<boolean> =>
  Notifications.getPermissionsAsync().then(
    (answer) => answer.granted,
    () => false,
  );

/** The person's data as text, a heading for each part they have something in. */
export function exportTextOf(data: DataJson): string {
  const day = (at: string) => `${dayMonth(new Date(at))} ${lahore(Date.parse(at)).year}`;
  const yes = (on: boolean) => (on ? 'yes' : 'no');
  const part = (title: string, lines: string[]) => (lines.length ? ['', title, ...lines] : []);
  return [
    'Your Commotion data',
    `Name: ${data.name ?? 'none'}`,
    ...(data.phone ? [`Mobile number: ${data.phone}`] : []),
    `Home neighbourhood: ${data.home_area ?? 'none'}`,
    `On Commotion since: ${day(data.joined_at)}`,
    `Name shown in communities: ${yes(data.show_name)}`,
    `Hidden from the leaderboard: ${yes(data.hidden_from_boards)}`,
    ...part(
      'Punch cards',
      data.cards.map((c) => `${c.brand}: ${c.punches}, since ${day(c.since)}`),
    ),
    ...part(
      'Rewards',
      data.rewards.map((r) =>
        [
          `${day(r.at)}, ${r.cafe}, ${r.reward}`,
          r.used_at ? `used ${day(r.used_at)}` : `ends ${day(r.expires_at)}`,
        ].join(', '),
      ),
    ),
    ...part(
      'Visits',
      data.visits.map(
        (v) => `${day(v.at)}, ${v.cafe}, drinks: ${v.drinks}${v.undone ? ', undone' : ''}`,
      ),
    ),
    ...part(
      'XP by season',
      data.seasons.map(
        (s) => `${s.season}, ${s.city}: ${s.xp}${s.rank === null ? '' : `, finished #${s.rank}`}`,
      ),
    ),
    ...part(
      'Challenges',
      data.challenges.map((c) => `${c.title}: ${c.done} of ${c.goal}`),
    ),
    ...part(
      'Reviews',
      data.reviews.map((r) =>
        [`${day(r.at)}, ${r.cafe}, stars: ${r.stars}`, ...r.tags, r.text]
          .filter(Boolean)
          .join(', '),
      ),
    ),
    ...part(
      'Communities',
      data.communities.map((c) => `${c.name}, since ${day(c.since)}`),
    ),
    ...part(
      'Communities asked for',
      (data.community_requests ?? []).map((r) =>
        [`${day(r.sent_at)}, ${r.name}, ${r.kind}, ${r.status}`, r.about, r.link, r.people, r.often]
          .concat(r.reason ?? [])
          .join(', '),
      ),
    ),
    ...part(
      'Events',
      data.events.map(
        (e) => `${day(e.starts_at)}, ${e.title}: ${e.attended ? 'attended' : e.answer}`,
      ),
    ),
    ...part(
      'Notifications',
      data.notifications.map((n) => `${day(n.at)}, ${n.title}. ${n.body}`),
    ),
  ].join('\n');
}

/** A link to a person's picture works this long: long enough to show, not to pass on. */
const PICTURE_LINK_SECONDS = 60;

export function liveAccount({
  client,
  signedInUser,
  noticesChanged,
  hangoutsChanged,
  changed,
}: Tools): AccountSource {
  /** Runs `call` for the signed-in person and throws its error; `none` when nobody is. */
  async function asMe<T>(
    call: (db: TypedSupabaseClient) => PromiseLike<{ data: T; error: unknown }>,
  ): Promise<T | null> {
    const db = client();
    if (!db || !(await signedInUser(db))) return null;
    const { data, error } = await call(db);
    if (error) throw error;
    return data;
  }
  /** Links to the pictures of people notices are about. Without one the notice shows its icon. */
  async function noticePictures(
    rows: readonly { id: number; target: unknown }[],
  ): Promise<Record<number, string>> {
    const asked = rows.flatMap(({ id, target }) => {
      const path = (target as { picture?: string | null } | null)?.picture;
      return path ? [{ id, path }] : [];
    });
    const db = client();
    if (!db || asked.length === 0) return {};
    const { data } = await db.storage
      .from('verification-pictures')
      .createSignedUrls([...new Set(asked.map((a) => a.path))], PICTURE_LINK_SECONDS)
      .catch(() => ({ data: null }));
    const links = new Map(data?.map((d) => [d.path, d.signedUrl]));
    return Object.fromEntries(
      asked.flatMap(({ id, path }) => (links.get(path) ? [[id, links.get(path)!]] : [])),
    );
  }

  const write = async (call: Parameters<typeof asMe>[0]) => {
    await asMe(call);
    noticesChanged();
  };
  /** The account's Google and Apple sign-ins, from Supabase Auth: no table of ours has them. */
  async function methodsOf(db: TypedSupabaseClient): Promise<SignInMethod[]> {
    const { data, error } = await db.auth.getUserIdentities();
    if (error) throw error;
    return data.identities
      .filter((one) => (PROVIDERS as readonly string[]).includes(one.provider))
      .map((one) => ({
        provider: one.provider as Provider,
        email: typeof one.identity_data?.email === 'string' ? one.identity_data.email : null,
        addedAt: one.created_at ?? new Date(0).toISOString(),
      }));
  }

  const read = async (call: Parameters<typeof asMe>[0]) => {
    await write(call).catch(() => {});
    const db = client();
    if (db) void refreshBadge(db).catch(() => {});
  };
  /** The last code that was right: a second try, after a lost answer, does not need a new one. */
  let checked: { code: string; userId: string; at: number } | null = null;

  return {
    ...emptyAccount,

    async notices() {
      const found = await asMe((db) =>
        db
          .from('notifications')
          .select('id, kind, title, body, target, created_at, read_at')
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(NOTICE_LIMIT),
      );
      const pictures = await noticePictures(found ?? []);
      return (
        found?.map((row): Notice => ({
          id: String(row.id),
          kind: row.kind as NoticeKind,
          title: row.title,
          body: row.body,
          at: row.created_at,
          read: row.read_at !== null,
          target: row.target as NoticeTarget | null,
          ...(pictures[row.id] ? { picture: pictures[row.id] } : {}),
        })) ?? null
      );
    },
    // When these do not reach the server the dots stay, which says it already.
    markNoticeRead: (id) => read((db) => db.rpc('mark_notification_read', { p_id: Number(id) })),
    markAllNoticesRead: () => read((db) => db.rpc('mark_all_notifications_read')),
    noticeArrived(about) {
      noticesChanged();
      const hangout = about && ('hangoutId' in about ? about.hangoutId : null);
      if (hangout) hangoutsChanged();
    },

    async settings() {
      const [kept, allows] = await Promise.all([
        asMe((db) => db.rpc('my_settings')),
        phoneAllows(),
      ]);
      if (!kept) return null;
      const { area, areas, switches } = kept as unknown as SettingsJson;
      return {
        photo: null,
        canChangePhoto: false,
        area: area ?? NO_AREA,
        areas,
        switches,
        phoneAllows: allows,
      };
    },
    setArea: (area) => write((db) => db.rpc('set_home_area', { p_area: area })),
    setSwitch: (which, on) =>
      write((db) => db.rpc('set_notice_switch', { p_switch: which, p_on: on })),

    async turnOnNotifications() {
      const db = client();
      const userId = db && (await signedInUser(db));
      if (userId) pushesTurnedOnBy(userId);
      const now = await Notifications.getPermissionsAsync();
      if (!now.granted && !now.canAskAgain) {
        // Refused before: only the phone's settings can turn them on.
        await Linking.openSettings();
        return;
      }
      if (!now.granted) {
        await makeChannels();
        await Notifications.requestPermissionsAsync();
      }
      if (db) void syncPush(db);
      noticesChanged();
    },
    async askDue() {
      if (await phoneAllows()) return false;
      return (await asMe((db) => db.rpc('notice_ask_due'))) ?? false;
    },
    async markAsked() {
      await asMe((db) => db.rpc('mark_notice_asked')).catch(() => {});
    },

    async losses() {
      const found = await asMe((db) => db.rpc('account_losses'));
      if (!found) return null;
      const { blocked_by: blockedBy, ...losses } = found as unknown as LossesJson;
      return { ...losses, blockedBy };
    },

    async signIns() {
      const db = client();
      if (!db || !(await signedInUser(db))) return null;
      const methods = await methodsOf(db);
      // Only an account with neither Google nor Apple can be the hidden test login.
      const testLogin =
        methods.length === 0 &&
        (await mySignUp(db).then(
          (mine) => mine.testLogin,
          () => false,
        ));
      return { methods, testLogin };
    },
    async addSignIn(provider) {
      const db = client();
      if (!db) return { ok: false, reason: 'notSetUp' };
      try {
        await linkProvider(db, provider);
        changed();
        return { ok: true };
      } catch (error) {
        return { ok: false, reason: reasonOf(error) };
      }
    },
    async confirmDelete(proof) {
      const user = (await client()?.auth.getSession())?.data.session?.user;
      return user ? confirmItIsThem(user, proof) : { ok: false, reason: 'failed' };
    },

    async deleteAccount(code) {
      const db = client();
      const user = (await db?.auth.getSession())?.data.session?.user;
      if (!db || !user) return { ok: false, reason: 'unavailable' };

      if (code === undefined) {
        const fresh = freshFor(user.id);
        if (!fresh) return { ok: false, reason: 'signIn' };
        const hasApple = await methodsOf(db).then(
          (methods) => methods.some((m) => m.provider === 'apple'),
          () => fresh.apple !== null,
        );
        const result = await deleteWith(fresh, hasApple);
        if (!result.ok) return result;
        forgetFresh();
        await clearStoredDevice().catch(() => {});
        // The next start is on production again (the hidden test login).
        if (onReviewServer()) await setReviewServer(false).catch(() => {});
        await db.auth.signOut({ scope: 'local' }).catch(() => {});
        return result;
      }

      if (!user.phone) return { ok: false, reason: 'unavailable' };
      const again =
        checked?.code === code &&
        checked.userId === user.id &&
        Date.now() - checked.at < CODE_KEPT_MS;
      if (!again) {
        // The right code opens a new session, and that is what the server asks for.
        const { error } = await db.auth.verifyOtp({
          phone: `+${user.phone.replace(/^\+/, '')}`,
          token: code,
          type: 'sms',
        });
        if (error) {
          if (error.status === 429) return { ok: false, reason: 'tooMany' };
          if (error.code === 'otp_expired' || error.status === 403 || error.status === 400) {
            return { ok: false, reason: 'wrong' };
          }
          throw error;
        }
        checked = { code, userId: user.id, at: Date.now() };
      }

      const { error } = await db.rpc('delete_my_account');
      if (error?.code === 'CF050') return { ok: false, reason: 'wrong' };
      if (error?.code === 'CF051') return { ok: false, reason: 'blocked' };
      // 42501: there is no such account any more. An earlier try worked and its answer was lost.
      if (error && error.code !== '42501') throw error;

      checked = null;
      // The account is gone whatever happens here: this phone forgets its code and its session.
      await clearStoredDevice().catch(() => {});
      await db.auth.signOut({ scope: 'local' }).catch(() => {});
      return { ok: true };
    },

    async exportData() {
      const found = await asMe((db) => db.rpc('my_data'));
      return found ? exportTextOf(found as unknown as DataJson) : null;
    },
  };
}
