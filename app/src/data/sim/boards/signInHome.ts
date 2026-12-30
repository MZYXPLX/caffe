// Boards of pages 6 (Sign in) and 7 (Home, profile and notifications), and 18.3.
import { PUSHES_WORK } from '../../../lib/firstVersion';
import { PHONE_CODES } from '../../../lib/phoneCodes';
import { AYESHA, HINA, HIRA, MARGIN_NOTES } from '../../invented';
import {
  playAsCustomer,
  setLocation,
  setTimeOfDay,
  simSaveProfile,
  simSendCode,
  simSignInWith,
  simSignOut,
} from '../actions';
import { counterScanPass, worldNow } from '../counter';
import { SIM_LINKS } from '../roleLinks';
import { sendPush } from '../rules/inbox';
import { changePerson } from '../rules/person';
import { currentWorld, updateWorld } from '../store';
import { checkedIn, friendsAt } from './atCafes';
import {
  board,
  fresh,
  GROVE,
  minutes,
  none,
  SPOT,
  type BoardRoute,
  type BoardSection,
} from './kit';

/** Hira's counter invite, as the WhatsApp link opens it. */
function hiraInvite(): string {
  const world = currentWorld();
  const hira = world?.auth.accounts.find((a) => a.id === HIRA.id);
  const invite = world?.loyalty.invites.find((i) => i.phone === hira?.phone);
  return invite?.id ?? '';
}

/** From its first moment: at its top, and with the clock the board has set. */
const home = (): BoardRoute => ({ pathname: '/home', params: { afresh: fresh() }, tab: true });

/** Ayesha is at a café without friends there and has checked in; `share`: whether her friends see it. */
async function hereAt(cafeId: string, share = true) {
  await setLocation({ kind: 'cafe', cafeId });
  await setTimeOfDay(minutes(14, 30));
  await friendsAt('', 0);
  await checkedIn(cafeId, share);
}

/** 7.36: seven in the evening, away from a café, with nobody out. The October read starts at nine. */
async function readTonight(hosting: boolean) {
  await setLocation(SPOT);
  await setTimeOfDay(minutes(19));
  await friendsAt('', 0);
  if (!hosting) return;
  updateWorld(({ communities }) => ({
    communities: {
      ...communities,
      roles: [
        ...communities.roles,
        { communityId: MARGIN_NOTES, userId: AYESHA.id, role: 'cohost' as const },
      ],
      rsvps: communities.rsvps.filter((r) => r.userId !== AYESHA.id),
    },
  }));
}

/** An afternoon away from a café with nobody out and no event: what is left is a reward, or the nearest café. */
async function nothingOn({ reward }: { reward: boolean }) {
  await setLocation(SPOT);
  await setTimeOfDay(minutes(14, 30));
  await friendsAt('', 0);
  updateWorld(({ communities, loyalty }) => ({
    communities: {
      ...communities,
      rsvps: communities.rsvps.filter((r) => r.userId !== AYESHA.id),
    },
    loyalty: reward ? loyalty : { ...loyalty, rewards: [] },
  }));
}

/** Signed out, so the invite's sign-in runs as it would on Hira's own phone. */
const signedOut = () => simSignOut();

/** A code sent to Hira this many seconds ago. */
async function codeSent(secondsAgo: number) {
  await signedOut();
  await simSendCode(HIRA.phone);
  updateWorld((world) => ({
    auth: {
      ...world.auth,
      codes: world.auth.codes.map((c) =>
        c.phone === HIRA.phone ? { ...c, sentAt: c.sentAt - secondsAgo * 1000 } : c,
      ),
    },
  }));
}

const profile = (params: Record<string, string> = {}): BoardRoute => ({
  pathname: '/profile',
  params: { at: fresh(), ...params },
});

/** The phone's own switch for Commotion's notifications is off. */
async function phoneOff() {
  updateWorld((world) => ({
    person: changePerson(world.person, AYESHA.id, { permission: 'off' }),
  }));
}

/** Nothing was sent to Ayesha in the last 30 days. */
async function nothingSent() {
  updateWorld((world) => ({
    inbox: { ...world.inbox, pushes: [] },
    // A chat with something new has a row of its own.
    chats: {
      ...world.chats,
      chats: world.chats.chats.map((chat) => ({
        ...chat,
        members: chat.members.map((member) => ({ ...member, read: chat.seq })),
      })),
    },
  }));
}

/** 7.8 as the board draws it: people, cafés and a community, today, yesterday and earlier. */
async function oneOfEach() {
  await nothingSent();
  updateWorld((world) => {
    if (!world.auth.session) return null;
    const { userId } = world.auth.session;
    const midnight = new Date(worldNow(world)).setHours(0, 0, 0, 0);
    const sent = [
      [
        -120,
        'review_reply',
        'Grove Coffee replied to your review',
        'Thank you.',
        '/explore/reviews/grove-coffee',
      ],
      [
        -7,
        'reward_ready',
        'Your reward is ready at Lantern',
        '1 free drink',
        '/wallet/lantern/reward',
      ],
      [
        -6,
        'community',
        'Margin Notes has a new event',
        'October read, 9 pm',
        '/communities/margin-notes',
      ],
      [
        0.1,
        'punches',
        '2 punches at Grove Coffee',
        '2 more for your reward',
        '/wallet/grove-coffee',
      ],
      [
        0.2,
        'card_here',
        'Juniper now has a punch card',
        'You asked for one.',
        '/explore/cafe/juniper',
      ],
      [
        0.3,
        'hangout',
        'Hira would like to join your hangout',
        'Coffee and a chat, on now',
        '/hangouts/h1/requests',
      ],
    ] as const;
    return {
      inbox: sent.reduce(
        (inbox, [hours, kind, title, body, link]) =>
          sendPush(inbox, { userId, kind, title, body, link }, midnight + hours * 3_600_000, true),
        world.inbox,
      ),
    };
  });
}

const link = (code: string): BoardRoute => ({ pathname: '/l/[code]', params: { code } });

/** Signing in with a number and a code, and the counter's invite: switched off (lib/phoneCodes). */
const PHONE_SECTIONS: BoardSection[] = [
  {
    title: 'Sign in with a phone number',
    note: 'Hira was added at the Grove counter a few minutes ago; these open her invite on a signed-out phone. Any +92 number signs in: the code comes as a WhatsApp message on the banner at the top.',
    boards: [
      board('6.1 Landing from the WhatsApp link', signedOut, () => ({
        pathname: '/sign-in/landing',
        params: { invite: hiraInvite() },
      })),
      board('6.2 Phone number, from the invite', signedOut, () => ({
        pathname: '/sign-in/phone',
        params: { invite: hiraInvite() },
      })),
      board('6.3 Phone number, asked too soon', signedOut, () => ({
        pathname: '/sign-in/phone',
        params: { invite: hiraInvite(), preview: 'tooSoon' },
      })),
      board(
        '6.4 Code, counting down',
        () => codeSent(18),
        () => ({
          pathname: '/sign-in/code',
          params: { phone: HIRA.phone, sentAt: String(Date.now() - 18_000), invite: hiraInvite() },
        }),
      ),
      board(
        '6.5 Code, countdown over',
        () => codeSent(61),
        () => ({
          pathname: '/sign-in/code',
          params: { phone: HIRA.phone, sentAt: String(Date.now() - 61_000), invite: hiraInvite() },
        }),
      ),
      board(
        '6.6 Code, asked too soon',
        () => codeSent(61),
        () => ({
          pathname: '/sign-in/code',
          params: {
            phone: HIRA.phone,
            sentAt: String(Date.now() - 61_000),
            invite: hiraInvite(),
            preview: 'tooSoon',
          },
        }),
      ),
      board(
        '6.7 Welcome, card ready',
        () => playAsCustomer(HIRA.id),
        () => ({ pathname: '/sign-in/welcome', params: { invite: hiraInvite() } }),
      ),
    ],
  },
];

export const SIGN_IN_HOME_SECTIONS: BoardSection[] = [
  {
    title: 'Sign in',
    note: 'The Google button signs in a new person called Mina Farooqi, and Apple one whose name did not come. Neither needs an account. The one-time codes are invented.',
    boards: [
      board('6.9 Sign in, from Check in on the map', signedOut, () => ({
        pathname: '/sign-in',
        params: { why: 'card', next: '/explore' },
      })),
      board('6.8 Invite link from Margin Notes', signedOut, () => ({
        pathname: '/sign-in/invite',
        params: { code: MARGIN_NOTES },
      })),
      board(
        '6.10 Your name',
        async () => {
          await playAsCustomer(HIRA.id);
          await simSaveProfile(HIRA.id, { display_name: null });
        },
        () => ({ pathname: '/sign-in/name' }),
      ),
      board('6.9 The terms have changed', none, () => ({ pathname: '/sign-in/terms' })),
      board('6.9 The hidden test login', signedOut, () => ({ pathname: '/sign-in/email' })),
      board('6.8 One-time link, what it does', none, () => link(SIM_LINKS.organiser)),
      board('6.8 One-time link, used already', none, () => link(SIM_LINKS.used)),
      board('6.8 One-time link, type the code', none, () => ({ pathname: '/l' })),
    ],
  },
  ...(PHONE_CODES ? PHONE_SECTIONS : []),
  {
    title: 'Home',
    boards: [
      board('7.1 Home, a returning customer', none, home),
      board('7.2 Home, the first day', () => playAsCustomer(HIRA.id), home),
      board('7.1 Home, checked in at a café', () => hereAt(GROVE), home),
      board('7.1 Home, checked in and friends do not see it', () => hereAt(GROVE, false), home),
      board(
        '7.2 Home, somebody new',
        async () => {
          await simSignOut();
          await setLocation(SPOT);
          await simSignInWith('google');
        },
        home,
      ),
      board(
        '7.35 Home, an ordinary evening',
        async () => {
          await setLocation(SPOT);
          await setTimeOfDay(minutes(17, 30));
          await friendsAt(GROVE, 1);
        },
        home,
      ),
      board('7.36 Home, your event is tonight', () => readTonight(false), home),
      board('7.36 Home, an event you host', () => readTonight(true), home),
      board(
        '7.38 Home, after your card is full',
        async () => {
          await hereAt(GROVE);
          await counterScanPass(GROVE, 2);
        },
        home,
      ),
      board('7.39 Home, at a café without a punch card', () => hereAt('fernhouse'), home),
      // The map's start place: Grove 4 min, Lantern 9 min, as on the board.
      board('7.1 Home, not near a café', () => setLocation({ kind: 'spot' }), home),
      board('7.1 Home, nobody signed in', signedOut, home),
      board('7.1 Home, a free drink is ready', () => nothingOn({ reward: true }), home),
      board('7.1 Home, only the nearest café', () => nothingOn({ reward: false }), home),
      board(
        '7.1 Home, location off',
        async () => {
          await nothingOn({ reward: false });
          await setLocation({ kind: 'off' });
        },
        home,
      ),
    ],
  },
  {
    title: 'Settings and notifications',
    boards: [
      board('7.3 Settings', none, () => profile()),
      // The push switches, and the question about them, once pushes work (D111).
      ...(PUSHES_WORK
        ? [board('7.3 Settings, notifications off on the phone', phoneOff, () => profile())]
        : []),
      board(
        '7.4 Settings, a café owner',
        () => playAsCustomer(HINA.id),
        () => profile(),
      ),
      board('7.5 Delete account, what goes', none, () => ({ pathname: '/profile/delete' })),
      board(
        '7.5 Delete account, the only owner of a café',
        () => playAsCustomer(HINA.id),
        () => ({ pathname: '/profile/delete' }),
      ),
      board('7.3 Settings, add another sign-in', none, () => ({ pathname: '/profile/sign-ins' })),
      board('7.6 Delete account, make sure it is you', none, () => ({
        pathname: '/profile/delete/confirm',
      })),
      board('7.33 Delete account, the sign-in failed', none, () => ({
        pathname: '/profile/delete/confirm',
        params: { preview: 'failed' },
      })),
      ...(PHONE_CODES
        ? [
            board(
              '7.6 Delete account, confirm with a code',
              () =>
                simSendCode(
                  currentWorld()?.auth.accounts.find((a) => a.id === AYESHA.id)?.phone ?? '',
                ),
              () => ({ pathname: '/profile/delete/code', params: { sentAt: String(Date.now()) } }),
            ),
          ]
        : []),
      board('7.7 Delete account, done', signedOut, () => ({ pathname: '/profile/delete/done' })),
      board('7.8 Notifications', none, () => ({ pathname: '/notifications' })),
      board('7.8 Notifications, people, cafés and a community', oneOfEach, () => ({
        pathname: '/notifications',
      })),
      board('7.8 Notifications, nothing yet', nothingSent, () => ({ pathname: '/notifications' })),
      board('7.10 Help', none, () => ({ pathname: '/profile/help' })),
      board('7.11 Sign out, are you sure', none, () => profile({ ask: 'signOut' })),
      ...(PUSHES_WORK
        ? [
            board(
              '18.3 Ask for notifications',
              () => playAsCustomer(HIRA.id),
              () => ({ pathname: '/ask-notifications' }),
            ),
          ]
        : []),
    ],
  },
];
