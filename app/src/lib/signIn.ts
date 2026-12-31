// Sign in (page 6): why the person is asked, and where they go once they are signed in.

/** What the person tapped that needs an account (6.9). The title names it. */
export type SignInWhy =
  | 'card'
  | 'askCard'
  | 'checkIn'
  | 'plan'
  | 'join'
  | 'going'
  | 'review'
  | 'page'
  | 'settings'
  | 'link'
  | 'plain';

const TITLES: Record<SignInWhy, string> = {
  card: 'Sign in to get your card',
  askCard: 'Sign in to ask for a punch card',
  checkIn: 'Sign in to check in',
  plan: 'Sign in to plan a hangout',
  join: 'Sign in to join',
  going: 'Sign in to say you are going',
  review: 'Sign in to write a review',
  page: 'Sign in to see your page',
  settings: 'Sign in to see your settings',
  link: 'Sign in to open your link',
  plain: 'Sign in',
};

/** Under the title when signing in with a phone code (phoneCodes.ts). */
export const PHONE_BODY =
  'Your punches and rewards are kept under your mobile number. We will send a 6-digit code by WhatsApp or SMS.';

export function isSignInWhy(value: string | undefined): value is SignInWhy {
  return value !== undefined && value in TITLES;
}

/**
 * The web links that open the app (LINK_PATHS in app.config.ts): a friend's code, an invite, a team
 * link, and the spare for later kinds.
 */
const LINK_KINDS = ['/f/', '/i/', '/l/', '/go/'];
export const isLinkPath = (path: string) => LINK_KINDS.some((kind) => path.startsWith(kind));

/**
 * Why sign-in was asked for: the reason given, or else read from where the person was going, so
 * a screen that only passes `next` still gets the right title.
 */
export function whyOf(why: string | undefined, next: string | undefined): SignInWhy {
  if (isSignInWhy(why)) return why;
  const path = next ?? '';
  if (path.startsWith('/check-in')) return 'card';
  if (path.startsWith('/write-review')) return 'review';
  if (path.startsWith('/profile/page')) return 'page';
  if (path.startsWith('/profile')) return 'settings';
  if (isLinkPath(path)) return 'link';
  return 'plain';
}

/** The title on 6.9, where no café or community sent the person. */
export function plainCopy(why: SignInWhy): { title: string } {
  return { title: TITLES[why] };
}

/** The 6.2 line for a counter invite: it names the café that added the number. */
export const counterCopy = (cafeName: string) =>
  `Use the number you gave at ${cafeName}. We will send a 6-digit code by WhatsApp or SMS.`;

/** What sign-in carries from screen to screen. */
export type SignInTrip = {
  /** A counter invite (6.1): the café that added the number. */
  invite?: string;
  /** A community invite link (6.8). */
  community?: string;
  /** Where the person was going (6.9). */
  next?: string;
};

/** Only the trip's own fields that are set, ready to pass as route params. */
export function tripParams(trip: SignInTrip): Record<string, string> {
  const params: Record<string, string> = {};
  if (trip.invite) params.invite = trip.invite;
  if (trip.community) params.community = trip.community;
  if (trip.next) params.next = trip.next;
  return params;
}

const OPENS_AT = ['/', '/explore'];

export type Onward =
  | { pathname: '/sign-in/welcome'; params: { invite: string } }
  | { pathname: '/communities/[id]'; params: { id: string } }
  | { pathname: string; params?: undefined }
  | null;

/**
 * Where a person goes once signed in and named (6.10): their new card from a counter invite (6.7),
 * the community that invited them (12.5), or back to what they tapped (6.9). Null is Explore, where
 * the app opens.
 */
export function onwardOf(trip: SignInTrip): Onward {
  if (trip.invite) return { pathname: '/sign-in/welcome', params: { invite: trip.invite } };
  if (trip.community) {
    // 12.5 shows its welcome line once, from the world (joinFromInvite marks it).
    return { pathname: '/communities/[id]', params: { id: trip.community } };
  }
  const next = trip.next;
  if (next && next.startsWith('/') && !OPENS_AT.includes(next) && !next.startsWith('/sign-in')) {
    return { pathname: next };
  }
  return null;
}

/** 6.10: up to 40 characters, in any alphabet. */
export const NAME_MAX = 40;

/** The name as it is saved: spaces tidied, at most 40 characters; empty is null. */
export function cleanName(raw: string): string | null {
  const tidy = raw.trim().replace(/\s+/g, ' ');
  return tidy ? Array.from(tidy).slice(0, NAME_MAX).join('').trim() : null;
}

/** Screens the name question never interrupts: sign-in itself, the counter and dev tools. */
const NAME_GATE_SKIPS = ['/sign-in', '/counter', '/preview', '/gallery'];

/**
 * 6.10, odd case: the app was closed on the name question. At the next start, a signed-in
 * customer with no name is asked again before anything else. Pure, so it is unit tested.
 */
export function asksNameAtStart(input: {
  /** How sign-in stood when the app first knew: a fresh sign-in asks from the code screen. */
  startedSignedIn: boolean;
  counter: boolean;
  hasName: boolean | null;
  pathname: string;
}): boolean {
  const { startedSignedIn, counter, hasName, pathname } = input;
  if (!startedSignedIn || counter || hasName !== false) return false;
  return !NAME_GATE_SKIPS.some((skip) => pathname === skip || pathname.startsWith(`${skip}/`));
}
