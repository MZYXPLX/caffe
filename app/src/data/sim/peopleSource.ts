// The person page, blocking and reporting people in the simulated world (7.12 to 7.32), for the
// data source.
import type { MyPage, PeopleResult, PeopleSource, PersonPage } from '../types/people';
import { worldNow } from './counter';
import { endFriendship } from './rules/friends';
import { blockInHangouts } from './rules/hangouts';
import {
  acceptMeetingTerms,
  accessOf,
  addPhoto,
  arrangePhotos,
  blockedBy,
  blockPerson,
  hidePerson,
  markPhotoAsked,
  myPageOf,
  personPageOf,
  removePhoto,
  removePrompt,
  reportPeople,
  restorePhoto,
  setAudience,
  setPrompt,
  unblockPerson,
} from './rules/pages';
import { actOnWorld, loadWorld } from './store';
import type { PagesPart, World } from './types';
import { pictureOf } from './verificationSource';

/** Photos picked on this phone: kept while the app runs, then they are marked placeholders. */
const picked = new Map<string, string>();
const uriOf = (id: string) => picked.get(id) ?? null;

/** The profile picture, where this person picked one on this phone (verificationSource.ts). */
const withPicture = <T extends PersonPage | MyPage>(page: T, id: string): T =>
  'picture' in page && page.picture ? { ...page, picture: { uri: pictureOf(id) } } : page;

async function forMe<T>(read: (world: World, me: string) => T): Promise<T | null> {
  const world = await loadWorld();
  const me = world.auth.session?.userId;
  return me ? read(world, me) : null;
}

/** Runs a rule as the signed-in person, and keeps what it changed. */
const act = (rule: (world: World, me: string) => { part: PagesPart; result: PeopleResult }) =>
  actOnWorld<PeopleResult>((world) => {
    const me = world.auth.session?.userId;
    if (!me) return { patch: null, result: { ok: false, reason: 'signed_out' } };
    const { part, result } = rule(world, me);
    return { patch: result.ok ? { pages: part } : null, result };
  });

export const simPeople: PeopleSource = {
  person: (id) => forMe((w, me) => withPicture(personPageOf(w, me, id, worldNow(w), uriOf), id)),
  own: () => forMe((w, me) => withPicture(personPageOf(w, me, me, worldNow(w), uriOf), me)),
  myPage: () => forMe((w, me) => withPicture(myPageOf(w, me, uriOf), me)),

  setAudience: (audience) => act((w, me) => setAudience(w.pages, me, audience)),
  addPhoto: (photo, pile) =>
    act((w, me) => {
      const seq = w.pages.seq + 1;
      const id = `${me}-photo-new-${seq}`;
      const done = addPhoto({ ...w.pages, seq }, me, id, pile);
      if (done.result.ok && photo.uri) picked.set(id, photo.uri);
      return done;
    }),
  removePhoto: (id) => act((w, me) => removePhoto(w.pages, me, id)),
  restorePhoto: (id) => act((w, me) => restorePhoto(w.pages, me, id)),
  arrangePhotos: (piles) => act((w, me) => arrangePhotos(w.pages, me, piles)),
  setPrompt: (key, answer) => act((w, me) => setPrompt(w.pages, me, key, answer)),
  removePrompt: (key) => act((w, me) => removePrompt(w.pages, me, key)),

  access: () =>
    forMe((w, me) => ({
      ...accessOf(w.pages, me),
      suspended: w.chats.suspended[me] ?? null,
    })),
  acceptTerms: (version) => act((w, me) => acceptMeetingTerms(w.pages, me, version)),
  photoAsked: async () => {
    await act((w, me) => ({ part: markPhotoAsked(w.pages, me), result: { ok: true } }));
  },

  // A block ends a friendship for good, and takes one of the two out of a hangout they are both in:
  // unblocking does not bring either back.
  block: (id) =>
    actOnWorld<PeopleResult>((world) => {
      const me = world.auth.session?.userId;
      if (!me) return { patch: null, result: { ok: false, reason: 'signed_out' } };
      const { part, result } = blockPerson(world, me, id);
      const friends = endFriendship(world.friends, me, id);
      const rest = blockInHangouts(world, me, id, worldNow(world));
      return { patch: result.ok ? { ...rest, pages: part, friends } : null, result };
    }),
  unblock: (id) => act((w, me) => unblockPerson(w.pages, me, id)),
  hide: (id) => act((w, me) => hidePerson(w, me, id)),
  blocked: () => forMe(blockedBy),
  reportPerson: (id, reason, note) =>
    act((w, me) => reportPeople(w.pages, me, { kind: 'person', id }, reason, note, worldNow(w))),
  reportPhoto: (id, reason, note) =>
    act((w, me) => reportPeople(w.pages, me, { kind: 'photo', id }, reason, note, worldNow(w))),
};
