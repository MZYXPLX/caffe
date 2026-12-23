// Run from the repo root: node --test web/delete-account/logic.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const logic = require('./logic.js');

test('a number is tidied to E.164', () => {
  for (const raw of ['300 1234567', '03001234567', '+92 300 1234567', '0092 300 1234567', '923001234567']) {
    assert.equal(logic.normaliseMobile(raw), '+923001234567', raw);
  }
  assert.equal(logic.normaliseMobile('12345'), null);
  assert.equal(logic.mobileError('0300'), 'Leave out the first 0. Type 10 digits starting with 3.');
  assert.equal(logic.mobileError('3001234567'), null);
  assert.equal(logic.showMobile('+923001234567'), '+92 300 1234567');
  assert.equal(logic.codeDigits(' 12 34-567 '), '123456');
});

test('asking for a code reads the same with and without an account', () => {
  assert.equal(logic.sendOutcome(200, {}), 'sent');
  assert.equal(logic.sendOutcome(422, { error_code: 'otp_disabled' }), 'sent');
  assert.equal(logic.sendOutcome(429, { error_code: 'over_sms_send_rate_limit' }), 'sent');
  assert.equal(logic.sendOutcome(500, null), 'sent');
  assert.equal(logic.sendOutcome(429, { error_code: 'over_request_rate_limit' }), 'tooMany');
  assert.equal(logic.sendOutcome(401, { message: 'Invalid API key' }), 'unavailable');
});

test('a code is right, wrong or tried too often', () => {
  assert.equal(logic.verifyOutcome(200, { access_token: 'x' }), 'ok');
  assert.equal(logic.verifyOutcome(403, { error_code: 'otp_expired' }), 'wrong');
  assert.equal(logic.verifyOutcome(429, {}), 'tooMany');
  assert.equal(logic.verifyOutcome(500, null), 'unavailable');
});

test('what the database answers', () => {
  assert.equal(logic.rpcOutcome(204, null), 'ok');
  assert.equal(logic.rpcOutcome(400, { code: 'CF050' }), 'fresh');
  assert.equal(logic.rpcOutcome(401, { code: 'PGRST301' }), 'fresh');
  assert.equal(logic.rpcOutcome(400, { code: 'CF051' }), 'blocked');
  assert.equal(logic.rpcOutcome(403, { code: '42501' }), 'gone');
  assert.equal(logic.rpcOutcome(404, { code: 'PGRST202' }), 'unavailable');
  assert.equal(logic.rpcOutcome(500, null), 'failed');
});

test('the only owner or organiser is told which place', () => {
  assert.match(logic.blockedText({ kind: 'cafe', name: 'Grove Coffee' }), /only owner of Grove Coffee/);
  assert.match(logic.blockedText({ kind: 'community', name: 'Page Turners' }), /only organiser of Page Turners/);
  assert.match(logic.blockedText(null), /Nothing was deleted/);
});

test('what goes lists only what the person has', () => {
  const none = { cards: 0, punches: 0, rewards: { count: 0 }, xp: 0, ranked: false, communities: 0, reviews: 0, events: 0 };
  assert.deepEqual(logic.lossLines(none), ['Your name, photo and mobile number']);
  const some = { ...none, cards: 2, punches: 1, rewards: { count: 1, cafe: 'Grove Coffee' }, xp: 1200, ranked: true, communities: 2 };
  assert.deepEqual(logic.lossLines(some).slice(0, 4), [
    '2 punch cards, with 1 punch',
    '1 reward ready at Grove Coffee',
    '1,200 XP and your season rank',
    'Your place in 2 communities',
  ]);
});

test('the steps only go in order', () => {
  assert.ok(logic.canGo('number', 'code'));
  assert.ok(logic.canGo('code', 'review'));
  assert.ok(logic.canGo('review', 'done'));
  assert.ok(!logic.canGo('number', 'review'));
  assert.ok(!logic.canGo('number', 'done'));
});

test('placeholders do not count as set up', () => {
  assert.ok(!logic.isConfigured(undefined));
  assert.ok(!logic.isConfigured({ supabaseUrl: 'https://YOUR-PROJECT.supabase.co', publishableKey: 'YOUR-PUBLISHABLE-KEY' }));
  assert.ok(logic.isConfigured({ supabaseUrl: 'https://abc.supabase.co', publishableKey: 'k' }));
});
