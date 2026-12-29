// Boards of pages 6 (Sign in) and 7 (Home, profile and notifications), and 18.3.
import { PUSHES_WORK } from '../../../lib/firstVersion';
import { PHONE_CODES } from '../../../lib/phoneCodes';
import { AYESHA, HINA, HIRA, MARGIN_NOTES } from '../../invented';
import { playAsCustomer, setLocation, simSaveProfile, simSendCode, simSignOut } from '../actions';
import { SIM_LINKS } from '../roleLinks';
import { changePerson } from '../rules/person';
import { currentWorld, updateWorld } from '../store';
import { board, fresh, none, type BoardRoute, type BoardSection } from './kit';

/** Hira's counter invite, as the WhatsApp link opens it. */
function hiraInvite(): string {
  const world = currentWorld();
  const hira = world?.auth.accounts.find((a) => a.id === HIRA.id);
  const invite = world?.loyalty.invites.find((i) => i.phone === hira?.phone);
  return invite?.id ?? '';
}

const home = (): BoardRoute => ({ pathname: '/home', tab: true });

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
  updateWorld((world) => ({ inbox: { ...world.inbox, pushes: [] } }));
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
        params: { why: 'checkIn', next: '/explore' },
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
      // The map's start place: Grove 4 min, Lantern 9 min, as on the board.
      board('7.1 Home, not near a café', () => setLocation({ kind: 'spot' }), home),
      board('7.1 Home, nobody signed in', signedOut, home),
    ],
  },
  {
    title: 'Profile and notifications',
    boards: [
      board('7.3 Profile and settings', none, () => profile()),
      // The push switches, and the question about them, once pushes work (D111).
      ...(PUSHES_WORK
        ? [board('7.3 Profile, notifications off on the phone', phoneOff, () => profile())]
        : []),
      board(
        '7.4 Profile, a café owner',
        () => playAsCustomer(HINA.id),
        () => profile(),
      ),
      board('7.5 Delete account, what goes', none, () => ({ pathname: '/profile/delete' })),
      board(
        '7.5 Delete account, the only owner of a café',
        () => playAsCustomer(HINA.id),
        () => ({ pathname: '/profile/delete' }),
      ),
      board('7.3 Profile, add another sign-in', none, () => ({ pathname: '/profile/sign-ins' })),
      board('7.6 Delete account, make sure it is you', none, () => ({
        pathname: '/profile/delete/confirm',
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
