// The person page's calls to the server (docs/contracts/people.md), with a stand-in for Supabase.
import { Image } from 'expo-image';

import { livePeople } from '../src/data/live/people';
import type { TypedSupabaseClient } from '../src/lib/supabase';

const ME = '11111111-1111-4111-8111-111111111111';
const EMPTY = { picture: null, prompts: [], choices: [], area: null, communities: [] };

function setUp(answers: Record<string, unknown> = {}, error: object | null = null) {
  const rpc = jest.fn(async (name: string, _args?: object) => ({
    data: answers[name] ?? null,
    error,
  }));
  const upload = jest.fn(async (_path: string, _file: unknown, _options: object) => ({
    error: null,
  }));
  const createSignedUrls = jest.fn(async (paths: string[], _seconds: number) => ({
    data: paths.map((path) => ({ path, signedUrl: `https://files/${path}`, error: null })),
  }));
  const from = jest.fn(() => ({ upload, createSignedUrls }));
  const peopleChanged = jest.fn();
  const people = livePeople({
    client: () => ({ rpc, storage: { from } }) as unknown as TypedSupabaseClient,
    signedInUser: async () => ME,
    peopleChanged,
  });
  return { people, rpc, upload, from, createSignedUrls, peopleChanged };
}

it('reads a page with links that last a minute, and does not ask for them twice', async () => {
  const photos = [{ id: 'p1', path: `${ME}/one.jpg`, pile: 'activities' }];
  const { people, createSignedUrls, from } = setUp({
    my_page: { visibility: 'everyone', photos, ...EMPTY },
  });
  expect((await people.myPage())!.photos).toEqual([
    { id: 'p1', uri: `https://files/${ME}/one.jpg`, pile: 'activities' },
  ]);
  await people.myPage();
  expect(from).toHaveBeenCalledWith('person-photos');
  expect(createSignedUrls).toHaveBeenCalledTimes(1);
  expect(createSignedUrls).toHaveBeenCalledWith([`${ME}/one.jpg`], 60);
});

it('uploads a photo to a new file of your own, then adds it', async () => {
  const { people, upload, rpc, peopleChanged } = setUp();
  const photo = { uri: 'data:', bytes: new Uint8Array([1]) };
  expect(await people.addPhoto(photo, 'activities')).toEqual({ ok: true });
  const path = upload.mock.calls[0]![0];
  expect(path).toMatch(
    new RegExp(`^${ME}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\.jpg$`),
  );
  expect(rpc).toHaveBeenCalledWith('add_page_photo', { p_path: path, p_pile: 'activities' });
  expect(peopleChanged).toHaveBeenCalledTimes(1);
});

it('reads the profile picture from its own bucket, and sends every photo with its pile', async () => {
  const { people, from, createSignedUrls, rpc } = setUp({
    my_page: { visibility: 'everyone', photos: [], ...EMPTY, picture: `${ME}/face.jpg` },
  });
  expect((await people.myPage())!.picture).toEqual({ uri: `https://files/${ME}/face.jpg` });
  expect(from.mock.calls).toEqual([['verification-pictures']]);
  expect(createSignedUrls).toHaveBeenCalledTimes(1);
  await people.arrangePhotos({ coffee: ['p2'], activities: ['p1', 'p3'] });
  expect(rpc).toHaveBeenLastCalledWith('arrange_page_photos', {
    p_coffee: ['p2'],
    p_activities: ['p1', 'p3'],
  });
});

it('undoes a removal with the same file', async () => {
  const { people, rpc } = setUp({
    my_page: {
      visibility: 'everyone',
      photos: [{ id: 'p1', path: 'one.jpg', pile: 'coffee' }],
      ...EMPTY,
    },
  });
  await people.myPage();
  await people.removePhoto('p1');
  await people.restorePhoto('p1');
  expect(rpc).toHaveBeenLastCalledWith('add_page_photo', { p_path: 'one.jpg' });
});

it('says why it was refused, and nothing reads again', async () => {
  const { people, peopleChanged } = setUp({}, { code: 'CF074', details: 'contact' });
  expect(await people.setPrompt('sunday', '0300 1234567')).toEqual({
    ok: false,
    reason: 'contact',
  });
  expect(peopleChanged).not.toHaveBeenCalled();
});

it('sends the terms with the 18 or over answer, and lists the blocked', async () => {
  const { people, rpc } = setUp({
    meeting_access: {
      terms: '2026-12-23',
      suspended: { reason: 'Why', since: '' },
      ask_photo: true,
    },
    my_blocked_people: {
      blocked: [{ id: 'x', name: 'Omar', initials: 'OF', since: '2026-12-20' }],
      hidden: [],
    },
  });
  expect(await people.access()).toEqual({ terms: '2026-12-23', suspended: 'Why', askPhoto: true });
  await people.acceptTerms('2026-12-23');
  expect(rpc).toHaveBeenLastCalledWith('accept_meeting_terms', {
    p_version: '2026-12-23',
    p_adult: true,
  });
  expect(await people.blocked()).toEqual([{ id: 'x', name: 'Omar', initials: 'OF' }]);
});

it('keeps no picture in memory after a block or after hiding somebody', async () => {
  const { people } = setUp();
  const cleared = jest.mocked(Image.clearMemoryCache);
  cleared.mockClear();
  await people.block('x');
  expect(cleared).toHaveBeenCalledTimes(1);
  await people.hide('x');
  expect(cleared).toHaveBeenCalledTimes(2);
  await people.unblock('x');
  const refused = setUp({}, { code: 'P0002' });
  await refused.people.block('x');
  expect(cleared).toHaveBeenCalledTimes(2);
});
