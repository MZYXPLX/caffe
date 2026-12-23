// The page itself. It talks to Supabase with fetch and keeps the session in one variable: nothing is
// written to storage or cookies, and leaving or closing the page forgets it.
(function () {
  'use strict';

  const logic = window.DeleteAccount;
  const { words } = logic;
  const config = window.COMMOTION_CONFIG;
  const RESEND_SECONDS = 60;

  const $ = (id) => document.getElementById(id);

  let step = 'number';
  let phone = null;
  let token = null;
  let losses = null;
  let busy = false;
  let waitUntil = 0;
  let timer = null;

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
    if (!on) countDown();
  }

  /** Signs this session out, if there is one, and forgets it. */
  function forget() {
    if (token) {
      // Best effort: after a deletion the session is gone already.
      request('/auth/v1/logout?scope=local', {}, { keepalive: true }).catch(() => {});
    }
    token = null;
    losses = null;
  }

  function startOver() {
    forget();
    phone = null;
    waitUntil = 0;
    for (const input of document.querySelectorAll('#flow input')) {
      input.value = '';
      input.checked = false;
    }
    tickChanged();
    show('number');
  }

  function countDown() {
    clearTimeout(timer);
    const left = Math.ceil((waitUntil - Date.now()) / 1000);
    $('resend').disabled = busy || left > 0;
    $('countdown').textContent = left > 0 ? `You can ask for a new code in ${left} seconds.` : '';
    if (left > 0) timer = setTimeout(countDown, 1000);
  }

  async function sendCode(button, errorId) {
    say(errorId, '');
    working(true, button, 'Sending');
    // create_user false: this page never makes an account.
    const answer = await post('/auth/v1/otp', { phone, create_user: false });
    working(false, button);
    if (!answer) return say(errorId, words.offline);
    const outcome = logic.sendOutcome(answer.status, answer.data);
    if (outcome !== 'sent') return say(errorId, words[outcome]);
    waitUntil = Date.now() + RESEND_SECONDS * 1000;
    $('code').value = '';
    $('code-sent').textContent =
      `If ${logic.showMobile(phone)} has a Commotion account, we have sent it a 6-digit code on WhatsApp.`;
    show('code');
    countDown();
  }

  function onNumber(event) {
    event.preventDefault();
    if (busy) return;
    const raw = $('phone').value;
    const error = logic.mobileError(raw);
    $('phone').setAttribute('aria-invalid', String(Boolean(error)));
    if (error) {
      say('number-error', error);
      return $('phone').focus();
    }
    phone = logic.normaliseMobile(raw);
    sendCode($('send'), 'number-error');
  }

  async function onCode(event) {
    event.preventDefault();
    if (busy) return;
    // Signed in already: only loading what goes has to be tried again.
    if (token) return load($('check'), 'code-error');
    const code = logic.codeDigits($('code').value);
    if (code.length < 6) return say('code-error', words.incomplete);
    say('code-error', '');
    working(true, $('check'), 'Checking');
    const answer = await post('/auth/v1/verify', { type: 'sms', phone, token: code });
    working(false, $('check'));
    if (!answer) return say('code-error', words.offline);
    const outcome = logic.verifyOutcome(answer.status, answer.data);
    if (outcome !== 'ok') {
      say('code-error', outcome === 'wrong' ? words.wrongCode : words[outcome]);
      // Checking switched the button off, which loses the keyboard's place on the page.
      return $('code').focus();
    }
    token = answer.data.access_token;
    await load($('check'), 'code-error');
  }

  async function load(button, errorId) {
    working(true, button, 'Loading');
    const answer = await post('/rest/v1/rpc/account_losses', {});
    working(false, button);
    if (!answer) return say(errorId, words.lossesFailed);
    const outcome = logic.rpcOutcome(answer.status, answer.data);
    if (outcome === 'gone') return finish();
    if (outcome === 'fresh') return askAgain();
    if (outcome !== 'ok' || !answer.data) {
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

  function askAgain() {
    forget();
    $('code').value = '';
    show('code');
    say('code-error', words.fresh);
    countDown();
  }

  function blocked(by) {
    forget();
    $('blocked-text').textContent = logic.blockedText(by);
    show('blocked');
  }

  function finish() {
    forget();
    phone = null;
    $('phone').value = '';
    $('code').value = '';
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
    const answer = await post('/rest/v1/rpc/delete_my_account', {});
    working(false, $('delete'));
    if (!answer) return say('review-error', words.deleteFailed);
    const outcome = logic.rpcOutcome(answer.status, answer.data);
    if (outcome === 'ok' || outcome === 'gone') return finish();
    if (outcome === 'fresh') return askAgain();
    // Ask again what stands in the way, to name it.
    if (outcome === 'blocked') return load($('delete'), 'review-error');
    say('review-error', outcome === 'unavailable' ? words.unavailable : words.deleteFailed);
  }

  if (!logic.isConfigured(config)) {
    say('number-error', words.notSetUp);
    $('send').disabled = true;
    $('number-form').addEventListener('submit', (event) => event.preventDefault());
    return;
  }

  $('number-form').addEventListener('submit', onNumber);
  $('code-form').addEventListener('submit', onCode);
  $('review-form').addEventListener('submit', onDelete);
  $('understood').addEventListener('change', tickChanged);
  $('resend').addEventListener('click', () => {
    forget();
    sendCode($('resend'), 'code-error');
  });
  for (const button of document.querySelectorAll('[data-start-over]')) {
    button.addEventListener('click', startOver);
  }
  // Leaving the page ends the session, and coming back to it starts again.
  window.addEventListener('pagehide', () => {
    if (token) startOver();
  });
})();
