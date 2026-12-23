// The page's logic without the page: number tidying, what an answer from the server means, the words
// for it and the order of the steps. A plain script in the browser (window.DeleteAccount) and a
// module for `node --test`.
(function () {
  'use strict';

  const words = {
    wrongCode: 'That code is wrong or has expired. Check the digits or send a new code.',
    incomplete: 'Type all 6 digits.',
    tooMany: 'Too many tries. Wait a minute, then try again.',
    offline: 'Could not reach Commotion. Check your connection and try again.',
    unavailable: 'Accounts cannot be deleted from this page at the moment. Nothing was deleted.',
    notSetUp: 'This page is not set up yet. Nothing can be deleted from it.',
    fresh: 'A new code is needed. Send one and enter it. Nothing was deleted.',
    lossesFailed: 'Could not load what you have. Nothing was deleted. Check your connection and try again.',
    deleteFailed:
      'Could not confirm that your account was deleted. Check your connection and press the button again. If it already went through, this page will say so.',
    tickFirst: 'Tick the box first.',
  };

  // As app/src/lib/phone.ts.
  function nationalDigits(raw) {
    const trimmed = String(raw).trim();
    let digits = trimmed.replace(/\D/g, '');
    if (trimmed.startsWith('+')) {
      if (digits.startsWith('92')) digits = digits.slice(2);
    } else if (digits.startsWith('0092')) {
      digits = digits.slice(4);
    } else if (digits.length === 12 && digits.startsWith('92')) {
      digits = digits.slice(2);
    }
    return digits;
  }

  /** +923001234567 for a valid mobile, otherwise null. */
  function normaliseMobile(raw) {
    let digits = nationalDigits(raw);
    if (digits.length === 11 && digits.startsWith('03')) digits = digits.slice(1);
    return /^3\d{9}$/.test(digits) ? `+92${digits}` : null;
  }

  function mobileError(raw) {
    if (normaliseMobile(raw)) return null;
    return nationalDigits(raw).startsWith('0')
      ? 'Leave out the first 0. Type 10 digits starting with 3.'
      : 'Type 10 digits starting with 3.';
  }

  const showMobile = (e164) => `+92 ${e164.slice(3, 6)} ${e164.slice(6)}`;

  const codeDigits = (raw) => String(raw).replace(/\D/g, '').slice(0, 6);

  const errorCode = (body) => (body && (body.error_code || body.code)) || '';

  /**
   * After asking for a code. The answer on screen must not tell whether the number has an account, and
   * a number without one is refused by the server: so every refusal that can depend on the number
   * reads as sent. Only refusals that are the same for every number are shown.
   */
  function sendOutcome(status, body) {
    const code = errorCode(body);
    if (code === 'over_request_rate_limit') return 'tooMany';
    if (status === 401 || code === 'phone_provider_disabled') return 'unavailable';
    return 'sent';
  }

  function verifyOutcome(status, body) {
    if (status === 200 && body && body.access_token) return 'ok';
    if (status === 429) return 'tooMany';
    if (status === 400 || status === 403 || status === 422) return 'wrong';
    return 'unavailable';
  }

  /** For account_losses and delete_my_account. */
  function rpcOutcome(status, body) {
    if (status >= 200 && status < 300) return 'ok';
    const code = errorCode(body);
    if (code === 'CF050' || status === 401) return 'fresh';
    if (code === 'CF051') return 'blocked';
    // There is no such account any more: an earlier try worked and its answer was lost.
    if (code === '42501') return 'gone';
    if (status === 404) return 'unavailable';
    return 'failed';
  }

  function blockedText(blocked) {
    const name = blocked && blocked.name;
    if (!name) {
      return 'You are the only owner of a café or the only organiser of a community. Message the Commotion team first, so somebody else can look after it. Nothing was deleted.';
    }
    return blocked.kind === 'cafe'
      ? `You are the only owner of ${name}. Message the Commotion team first, so somebody else can look after it. Nothing was deleted.`
      : `You are the only organiser of ${name}. Message the Commotion team first, so somebody else can run it. Nothing was deleted.`;
  }

  const some = (n, one, many) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

  /** What goes, from account_losses(), with only what the person has. As the app's screen 7.5. */
  function lossLines(losses) {
    const { cards, punches, rewards, xp, ranked, communities, reviews, events } = losses;
    const place = `your place in ${some(communities, 'community', 'communities')}`;
    return [
      cards > 0 ? `${some(cards, 'punch card', 'punch cards')}, with ${some(punches, 'punch', 'punches')}` : null,
      rewards.count > 0
        ? `${some(rewards.count, 'reward', 'rewards')} ready${rewards.cafe ? ` at ${rewards.cafe}` : ''}`
        : null,
      xp > 0 ? `${xp.toLocaleString('en-GB')} XP${ranked ? ' and your season rank' : ''}` : null,
      reviews > 0
        ? `Your ${reviews === 1 ? 'review' : 'reviews'}${communities > 0 ? `, and ${place}` : ''}`
        : communities > 0
          ? `${place.charAt(0).toUpperCase()}${place.slice(1)}`
          : null,
      events > 0
        ? `Your ${events === 1 ? 'place' : 'places'} at ${some(events, 'event', 'events')}, offered to the waitlist`
        : null,
      'Your name, photo and mobile number',
    ].filter((line) => line !== null);
  }

  // The order of the steps: what may follow what.
  const STEPS = {
    number: ['code'],
    code: ['number', 'review', 'blocked', 'done'],
    review: ['number', 'code', 'blocked', 'done'],
    blocked: ['number'],
    done: ['number'],
  };

  const canGo = (from, to) => (STEPS[from] || []).includes(to);

  function isConfigured(config) {
    return Boolean(
      config &&
        /^https?:\/\/[^/]+\/?$/.test(config.supabaseUrl || '') &&
        config.publishableKey &&
        !/YOUR-/.test(`${config.supabaseUrl}${config.publishableKey}`),
    );
  }

  const api = {
    words,
    nationalDigits,
    normaliseMobile,
    mobileError,
    showMobile,
    codeDigits,
    sendOutcome,
    verifyOutcome,
    rpcOutcome,
    blockedText,
    lossLines,
    canGo,
    isConfigured,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.DeleteAccount = api;
})();
