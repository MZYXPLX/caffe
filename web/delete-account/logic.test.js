// Run from the repo root: node --test web/delete-account/logic.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const logic = require('./logic.js');

test('a button goes to the sign-in service and back to the page', () => {
  const to = new URL(logic.signInAddress('https://abc.supabase.co/', 'apple', 'https://example.org/delete/'));
  assert.equal(to.origin + to.pathname, 'https://abc.supabase.co/auth/v1/authorize');
  assert.equal(to.searchParams.get('provider'), 'apple');
  assert.equal(to.searchParams.get('redirect_to'), 'https://example.org/delete/');
});

test('what comes back in the address', () => {
  assert.equal(logic.comeBack('', ''), null);
  assert.equal(logic.comeBack('#flow', ''), null);
  assert.deepEqual(logic.comeBack('#access_token=a.b.c&provider_refresh_token=r1&token_type=bearer', ''), {
    token: 'a.b.c',
    apple: 'r1',
  });
  assert.deepEqual(logic.comeBack('#access_token=a.b.c&provider_token=g1', ''), { token: 'a.b.c', apple: null });
  assert.deepEqual(logic.comeBack('#error=access_denied&error_description=The+user+denied', ''), { problem: 'cancelled' });
  assert.deepEqual(logic.comeBack('', '?error=server_error&error_description=sign_up_banned'), { problem: 'banned' });
  assert.deepEqual(logic.comeBack('#error=server_error&error_description=sign_up_closed', ''), { problem: 'noAccount' });
  assert.deepEqual(logic.comeBack('#error=server_error&error_description=Unexpected', ''), { problem: 'signInFailed' });
  for (const problem of ['cancelled', 'banned', 'noAccount', 'signInFailed']) assert.ok(logic.words[problem]);
});

test('what the database answers', () => {
  assert.equal(logic.rpcOutcome(204, null), 'ok');
  assert.equal(logic.rpcOutcome(400, { code: 'CF050', details: 'sign_in' }), 'fresh');
  assert.equal(logic.rpcOutcome(400, { code: 'CF050', details: 'new_sign_in' }), 'newSignIn');
  assert.equal(logic.rpcOutcome(401, { code: 'PGRST301' }), 'fresh');
  assert.equal(logic.rpcOutcome(400, { code: 'CF051' }), 'blocked');
  assert.equal(logic.rpcOutcome(400, { code: 'CF100' }), 'banned');
  assert.equal(logic.rpcOutcome(403, { code: '42501' }), 'gone');
  assert.equal(logic.rpcOutcome(404, { code: 'PGRST202' }), 'unavailable');
  assert.equal(logic.rpcOutcome(500, null), 'failed');
});

test('the function refuses like the database, and is passed over when it is not there', () => {
  assert.equal(logic.deleteOutcome(200, { status: 'deleted', apple: 'none' }), 'ok');
  assert.equal(logic.deleteOutcome(400, { error: { code: 'CF050', details: 'sign_in' } }), 'fresh');
  assert.equal(logic.deleteOutcome(400, { error: { code: 'CF051' } }), 'blocked');
  assert.equal(logic.deleteOutcome(401, { error: { code: '42501' } }), 'gone');
  assert.equal(logic.deleteOutcome(404, { message: 'Function not found' }), 'direct');
  assert.equal(logic.deleteOutcome(500, null), 'direct');
});

test('the only owner or organiser is told which place', () => {
  assert.match(logic.blockedText({ kind: 'cafe', name: 'Grove Coffee' }), /only owner of Grove Coffee/);
  assert.match(logic.blockedText({ kind: 'community', name: 'Page Turners' }), /only organiser of Page Turners/);
  assert.match(logic.blockedText(null), /Nothing was deleted/);
});

test('what goes lists only what the person has', () => {
  const none = { cards: 0, punches: 0, rewards: { count: 0 }, xp: 0, ranked: false, communities: 0, reviews: 0, events: 0 };
  assert.deepEqual(logic.lossLines(none), ['Your name and photo']);
  const some = { ...none, cards: 2, punches: 1, rewards: { count: 1, cafe: 'Grove Coffee' }, xp: 1200, ranked: true, communities: 2 };
  assert.deepEqual(logic.lossLines(some).slice(0, 4), [
    '2 punch cards, with 1 punch',
    '1 reward ready at Grove Coffee',
    '1,200 XP and your season rank',
    'Your place in 2 communities',
  ]);
});

test('the steps only go in order', () => {
  assert.ok(logic.canGo('start', 'review'));
  assert.ok(logic.canGo('review', 'done'));
  assert.ok(!logic.canGo('blocked', 'done'));
  assert.ok(!logic.canGo('done', 'review'));
});

test('placeholders do not count as set up', () => {
  assert.ok(!logic.isConfigured(undefined));
  assert.ok(!logic.isConfigured({ supabaseUrl: 'https://YOUR-PROJECT.supabase.co', publishableKey: 'YOUR-PUBLISHABLE-KEY' }));
  assert.ok(logic.isConfigured({ supabaseUrl: 'https://abc.supabase.co', publishableKey: 'k' }));
});
