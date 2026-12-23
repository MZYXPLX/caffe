// The page itself. Google or Apple signs the person in on their own page and sends them back here with
// the session in the address, which is read once and cleared. The page talks to Supabase with fetch and
// keeps the session in one variable: nothing is written to storage or cookies, and leaving or closing
// the page forgets it.
(function () {
  'use strict';

  const logic = window.DeleteAccount;
  const { words } = logic;
  const config = window.COMMOTION_CONFIG;

  const $ = (id) => document.getElementById(id);

  let step = 'start';
  let token = null;
  /** Apple's own token: with it the link between Apple and Commotion ends too. */
  let apple = null;
  let losses = null;
  let busy = false;

  function request(path, body, extra) {
    return fetch(config.supabaseUrl.replace(/\/$/, '') + path, {
      method: 'POST',
      headers: {
        apikey: config.publishableKey,
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      ...extra,
    });
  }

  /** null when the server could not be reached. */
  async function post(path, body) {
    try {
      const response = await request(path, body);
      const data = await response.json().catch(() => null);
      return { status: response.status, data };
    } catch {
      return null;
    }
  }

  function say(id, text) {
    $(id).textContent = text || '';
    $(id).hidden = !text;
  }

  function show(next) {
    if (next !== step && !logic.canGo(step, next)) return;
    step = next;
    for (const section of document.querySelectorAll('[data-step]')) {
      section.hidden = section.dataset.step !== next;
      const error = section.querySelector('[role="alert"]');
      if (error) say(error.id, '');
    }
    $(`${next}-heading`).focus();
  }

  function working(on, button, label) {
    busy = on;
    for (const element of document.querySelectorAll('#flow button, #flow input')) element.disabled = on;
    if (button) {
      if (on) button.dataset.label = button.textContent;
      button.textContent = on ? label : button.dataset.label;
    }
    if (!on) tickChanged();
  }

  /** Signs this session out, if there is one, and forgets it. */
  function forget() {
    if (token) {
      // Best effort: after a deletion the session is gone already.
      request('/auth/v1/logout?scope=local', {}, { keepalive: true }).catch(() => {});
    }
    token = null;
    apple = null;
    losses = null;
  }

  function startOver() {
    forget();
    $('understood').checked = false;
    $('retry').hidden = true;
    tickChanged();
    show('start');
  }

  /** Back at the buttons, with why. */
  function startWith(problem) {
    startOver();
    say('start-error', words[problem]);
  }

  function signIn(provider) {
    if (busy) return;
    forget();
    window.location.assign(
      logic.signInAddress(config.supabaseUrl, provider, window.location.origin + window.location.pathname),
    );
  }

  /** Just signed in: is there an account at all? Signing in makes an empty one when there was none. */
  async function begin() {
    say('start-error', '');
    $('retry').hidden = true;
    $('start-loading').hidden = false;
    working(true);
    const mine = await post('/rest/v1/rpc/my_sign_up', {});
    let problem = mine ? null : 'lossesFailed';
    if (mine) {
      const outcome = logic.rpcOutcome(mine.status, mine.data);
      if (outcome === 'banned' || outcome === 'fresh') problem = outcome;
      else if (outcome === 'ok' && mine.data && mine.data.finished === false) {
        const left = await post('/rest/v1/rpc/leave_sign_up', {});
        if (left && left.data === true) problem = 'noAccount';
      }
    }
    working(false);
    $('start-loading').hidden = true;
    if (!problem) return load(null, 'start-error');
    if (problem !== 'lossesFailed') return startWith(problem);
    say('start-error', words.lossesFailed);
    $('retry').hidden = false;
  }

  async function load(button, errorId) {
    working(true, button, 'Loading');
    const answer = await post('/rest/v1/rpc/account_losses', {});
    working(false, button);
    const outcome = answer ? logic.rpcOutcome(answer.status, answer.data) : 'failed';
    if (outcome === 'gone') return finish(false);
    if (outcome === 'fresh' || outcome === 'newSignIn' || outcome === 'banned') return startWith(outcome);
    if (outcome !== 'ok' || !answer.data) {
      $('retry').hidden = step !== 'start';
      return say(errorId, outcome === 'unavailable' ? words.unavailable : words.lossesFailed);
    }
    losses = answer.data;
    if (losses.blocked_by) return blocked(losses.blocked_by);
    $('losses').replaceChildren(
      ...logic.lossLines(losses).map((line) => {
        const item = document.createElement('li');
        item.textContent = line;
        return item;
      }),
    );
    $('understood').checked = false;
    tickChanged();
    show('review');
  }

  function blocked(by) {
    forget();
    $('blocked-text').textContent = logic.blockedText(by);
    show('blocked');
  }

  /** appleLeft: Apple still lists the app under the person's name. */
  function finish(appleLeft) {
    forget();
    $('apple-left').hidden = !appleLeft;
    show('done');
  }

  function tickChanged() {
    $('delete').disabled = busy || !$('understood').checked;
  }

  async function onDelete(event) {
    event.preventDefault();
    if (busy) return;
    if (!$('understood').checked) return say('review-error', words.tickFirst);
    say('review-error', '');
    working(true, $('delete'), 'Deleting');
    let answer = await post(
      '/functions/v1/delete-account',
      apple ? { apple: { refresh_token: apple, client: 'web' } } : {},
    );
    let outcome = answer ? logic.deleteOutcome(answer.status, answer.data) : 'direct';
    let appleLeft = Boolean(answer && answer.data && answer.data.apple === 'not_revoked');
    if (outcome === 'direct') {
      answer = await post('/rest/v1/rpc/delete_my_account', {});
      outcome = answer ? logic.rpcOutcome(answer.status, answer.data) : 'failed';
      appleLeft = Boolean(apple);
    }
    working(false, $('delete'));
    if (outcome === 'ok' || outcome === 'gone') return finish(appleLeft);
    if (outcome === 'fresh' || outcome === 'newSignIn' || outcome === 'banned') return startWith(outcome);
    // Ask again what stands in the way, to name it.
    if (outcome === 'blocked') return load($('delete'), 'review-error');
    say('review-error', outcome === 'unavailable' ? words.unavailable : words.deleteFailed);
  }

  // Read once, and out of the address and the history before anything else happens.
  const back = logic.comeBack(window.location.hash, window.location.search);
  if (back) window.history.replaceState(null, '', window.location.pathname);

  if (!logic.isConfigured(config)) {
    say('start-error', words.notSetUp);
    for (const button of document.querySelectorAll('[data-provider]')) button.disabled = true;
    return;
  }

  for (const button of document.querySelectorAll('[data-provider]')) {
    button.addEventListener('click', () => signIn(button.dataset.provider));
  }
  $('retry').addEventListener('click', () => {
    if (!busy && token) begin();
  });
  $('review-form').addEventListener('submit', onDelete);
  $('understood').addEventListener('change', tickChanged);
  for (const button of document.querySelectorAll('[data-start-over]')) {
    button.addEventListener('click', startOver);
  }
  // Leaving the page ends the session, and coming back to it starts again.
  window.addEventListener('pagehide', () => {
    if (token) startOver();
  });

  if (back && back.token) {
    token = back.token;
    apple = back.apple;
    show('start');
    begin();
  } else if (back) {
    startWith(back.problem);
  }
})();
