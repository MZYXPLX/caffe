// Sign in (page 6): why the person is asked, and where they go once they are signed in.

/** What the person tapped that needs an account (6.9). The title names it. */
export type SignInWhy = 'checkIn' | 'join' | 'going' | 'review' | 'profile' | 'link' | 'plain';

const TITLES: Record<SignInWhy, string> = {
  checkIn: 'Sign in to check in',
  join: 'Sign in to join',
  going: 'Sign in to say you are going',
  review: 'Sign in to write a review',
  profile: 'Sign in to see your profile',
  link: 'Sign in to open your link',
  plain: 'Sign in',
};

const BODY_PLAIN =
  'Your punches, rewards and XP are kept in your account. Use the same one on every phone.';
/** The same, for signing in with a phone code (phoneCodes.ts). */
export const PHONE_BODY =
  'Your punches and rewards are kept under your mobile number. We will send a 6-digit code by WhatsApp or SMS.';

export function isSignInWhy(value: string | undefined): value is SignInWhy {
  return value !== undefined && value in TITLES;
}

/**
 * The web links that open the app (LINK_PATHS in app.config.ts): a one-time card, a friend's code,
 * an invite, a team link, and the spare for later kinds.
 */
const LINK_KINDS = ['/c/', '/f/', '/i/', '/l/', '/go/'];
export const isLinkPath = (path: string) => LINK_KINDS.some((kind) => path.startsWith(kind));

/**
 * Why sign-in was asked for: the reason given, or else read from where the person was going, so
 * a screen that only passes `next` still gets the right title.
 */
export function whyOf(why: string | undefined, next: string | undefined): SignInWhy {
  if (isSignInWhy(why)) return why;
  const path = next ?? '';
  if (path.startsWith('/check-in')) return 'checkIn';
  if (path.startsWith('/write-review')) return 'review';
  if (path.startsWith('/profile')) return 'profile';
  if (isLinkPath(path)) return 'link';
  return 'plain';
}

/** The title and the line under it on 6.9, where no café or community sent the person. */
export function plainCopy(why: SignInWhy): { title: string; body: string } {
  return { title: TITLES[why], body: BODY_PLAIN };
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

export type Onward =
  | { pathname: '/sign-in/welcome'; params: { invite: string } }
  | { pathname: '/communities/[id]'; params: { id: string } }
  | { pathname: string; params?: undefined }
  | null;

/**
 * Where a person goes once signed in and named (6.10): their new card from a counter invite (6.7),
 * the community that invited them (12.5), or back to what they tapped (6.9). Null is Home.
 */
export function onwardOf(trip: SignInTrip): Onward {
  if (trip.invite) return { pathname: '/sign-in/welcome', params: { invite: trip.invite } };
  if (trip.community) {
    // 12.5 shows its welcome line once, from the world (joinFromInvite marks it).
    return { pathname: '/communities/[id]', params: { id: trip.community } };
  }
  const next = trip.next;
  if (next && next.startsWith('/') && next !== '/' && !next.startsWith('/sign-in')) {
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

/** 6.1, odd case: at launch, nobody signed in on Home starts on the map instead. */
export function startsOnMap(input: { signedOut: boolean; counter: boolean; pathname: string }) {
  return input.signedOut && !input.counter && input.pathname === '/';
}
