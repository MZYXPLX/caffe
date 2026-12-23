import { assertEquals } from 'jsr:@std/assert@1';

import { type Backend, type DueFile, handleCleanup, type Logger } from './handler.ts';

const VIDEOS = 'verification-videos';
const PICTURES = 'verification-pictures';
const FILES: DueFile[] = [
  { id: 1, bucket: VIDEOS, path: 'p1/t1/video' },
  { id: 2, bucket: PICTURES, path: 'p1/t1/picture' },
  { id: 3, bucket: VIDEOS, path: 'p2/t2/video' },
];

const silent: Logger = { info: () => {}, error: () => {} };
const post = () => new Request('https://example.test/verification-cleanup', { method: 'POST' });

/** A database and a storage where the given buckets refuse. */
function backendOf(files: DueFile[], broken: Record<string, 'answers' | 'throws'> = {}) {
  const there = new Set(files.map((file) => file.id));
  const checked: { ids: number[]; error: string | null }[] = [];
  const backend: Backend = {
    due: () => Promise.resolve({ data: files, error: null }),
    remove: (bucket, paths) => {
      if (broken[bucket] === 'throws') return Promise.reject(new Error('no connection'));
      if (broken[bucket]) return Promise.resolve({ error: { message: 'refused' } });
      for (const file of files) if (file.bucket === bucket && paths.includes(file.path)) there.delete(file.id);
      return Promise.resolve({ error: null });
    },
    checked: (ids, error) => {
      checked.push({ ids, error });
      return Promise.resolve({ data: ids.filter((id) => there.has(id)).length, error: null });
    },
  };
  return { backend, there, checked };
}

Deno.test('deletes what is on the list and lets the database look', async () => {
  const { backend, there, checked } = backendOf(FILES);
  const response = await handleCleanup(post(), backend, silent);
  assertEquals(response.status, 200);
  assertEquals(await response.json(), { ok: true });
  assertEquals(there.size, 0);
  assertEquals(checked, [{ ids: [1, 3], error: null }, { ids: [2], error: null }]);
});

Deno.test('one bucket that fails is written down and does not stop the other', async () => {
  for (const [how, error] of [['answers', 'refused'], ['throws', 'no connection']] as const) {
    const { backend, there, checked } = backendOf(FILES, { [VIDEOS]: how });
    const response = await handleCleanup(post(), backend, silent);
    assertEquals(response.status, 500);
    assertEquals([...there], [1, 3]);
    assertEquals(checked, [{ ids: [1, 3], error }, { ids: [2], error: null }]);
  }
});

Deno.test('an empty list is fine, a list that cannot be read is not', async () => {
  assertEquals((await handleCleanup(post(), backendOf([]).backend, silent)).status, 200);
  const { backend } = backendOf(FILES);
  backend.due = () => Promise.resolve({ data: null, error: { message: 'no database' } });
  assertEquals((await handleCleanup(post(), backend, silent)).status, 500);
});

Deno.test('takes nothing but a POST, and never says which files', async () => {
  const get = new Request('https://example.test/verification-cleanup');
  assertEquals((await handleCleanup(get, backendOf(FILES).backend, silent)).status, 405);
  const response = await handleCleanup(post(), backendOf(FILES, { [VIDEOS]: 'answers' }).backend, silent);
  assertEquals(await response.text(), '{"ok":false}');
});
