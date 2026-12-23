// The page's logic without the page: what comes back from Google or Apple, what an answer from the
// server means, the words for it and the order of the steps. A plain script in the browser (window.DeleteAccount) and a
// module for `node --test`.
(function () {
  'use strict';

  const words = {
    cancelled: 'You did not finish signing in. Nothing was deleted.',
    noAccount: 'There is no Commotion account with this sign-in. Try the other button, if you used that one in the app.',
    banned: 'This account was banned from Commotion, so there is nothing to delete here. Message the Commotion team if you think this is a mistake.',
    signInFailed: 'Could not sign you in. Nothing was deleted. Try again.',
    unavailable: 'Accounts cannot be deleted from this page at the moment. Nothing was deleted.',
    notSetUp: 'This page is not set up yet. Nothing can be deleted from it.',
    fresh: 'Sign in once more to go on. Nothing was deleted.',
    newSignIn:
      'You added this sign-in to your account less than a day ago. Use your older one, or try again tomorrow. Nothing was deleted.',
    lossesFailed: 'Could not load what you have. Nothing was deleted. Check your connection and try again.',
    deleteFailed:
      'Could not confirm that your account was deleted. Check your connection and press the button again. If it already went through, this page will say so.',
    tickFirst: 'Tick the box first.',
  };

  /** Where a button goes: the sign-in service, which comes back to this page. */
  function signInAddress(supabaseUrl, provider, page) {
    const query = new URLSearchParams({ provider, redirect_to: page });
    return `${supabaseUrl.replace(/\/$/, '')}/auth/v1/authorize?${query}`;
  }

  /**
   * What the sign-in service put in the page's address on the way back: null for nothing. Apple's
   * refresh token ends the link with Apple. Google sends none, as this page does not ask for one.
   */
  function comeBack(hash, search) {
    const part = new URLSearchParams(String(hash).replace(/^#/, ''));
    const query = new URLSearchParams(String(search));
    const token = part.get('access_token');
    if (token) return { token, apple: part.get('provider_refresh_token') };
    const error = part.get('error') || query.get('error');
    const said = `${error || ''} ${part.get('error_description') || query.get('error_description') || ''}`;
    if (!error && !said.trim()) return null;
    if (/banned/.test(said)) return { problem: 'banned' };
    if (/sign_up_closed/.test(said)) return { problem: 'noAccount' };
    return { problem: /access_denied|cancel/i.test(said) ? 'cancelled' : 'signInFailed' };
  }

  const errorCode = (body) => (body && (body.error_code || body.code)) || '';

  /** For my_sign_up, leave_sign_up, account_losses and delete_my_account. */
  function rpcOutcome(status, body) {
    if (status >= 200 && status < 300) return 'ok';
    const code = errorCode(body);
    if (code === 'CF050') return body.details === 'new_sign_in' ? 'newSignIn' : 'fresh';
    if (code === 'CF051') return 'blocked';
    if (code === 'CF100') return 'banned';
    // There is no such account any more: an earlier try worked and its answer was lost.
    if (code === '42501') return 'gone';
    if (status === 401) return 'fresh';
    if (status === 404) return 'unavailable';
    return 'failed';
  }

  /**
   * For the delete-account function: the same, and 'direct' when it was not reached or failed itself.
   * Then delete_my_account is asked, which makes the same checks but cannot tell Apple.
   */
  function deleteOutcome(status, body) {
    if (status >= 200 && status < 300) return 'ok';
    const refusal = body && body.error;
    if (!refusal || !refusal.code || refusal.code === 'server_error') return 'direct';
    return rpcOutcome(status, refusal);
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
      'Your name and photo',
    ].filter((line) => line !== null);
  }

  // The order of the steps: what may follow what.
  const STEPS = {
    start: ['review', 'blocked', 'done'],
    review: ['start', 'blocked', 'done'],
    blocked: ['start'],
    done: ['start'],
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
    signInAddress,
    comeBack,
    rpcOutcome,
    deleteOutcome,
    blockedText,
    lossLines,
    canGo,
    isConfigured,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.DeleteAccount = api;
})();
