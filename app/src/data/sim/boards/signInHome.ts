// Boards of pages 6 (Sign in) and 7 (Home, profile and notifications).
import { HIRA, MARGIN_NOTES } from '../../invented';
import { playAsCustomer, setLocation, simSaveProfile, simSendCode, simSignOut } from '../actions';
import { currentWorld, updateWorld } from '../store';
import { board, none, type BoardRoute, type BoardSection } from './kit';

/** Hira's counter invite, as the WhatsApp link opens it. */
function hiraInvite(): string {
  const world = currentWorld();
  const hira = world?.auth.accounts.find((a) => a.id === HIRA.id);
  const invite = world?.loyalty.invites.find((i) => i.phone === hira?.phone);
  return invite?.id ?? '';
}

const home = (): BoardRoute => ({ pathname: '/', tab: true });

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

export const SIGN_IN_HOME_SECTIONS: BoardSection[] = [
  {
    title: 'Sign in',
    note: 'Hira was added at the Grove counter a few minutes ago; these open her invite on a signed-out phone. Any +92 number signs in: the code comes as a WhatsApp message on the banner at the top.',
    boards: [
      board('6.1 Landing from the WhatsApp link', signedOut, () => ({
        pathname: '/sign-in/landing',
        params: { invite: hiraInvite() },
      })),
      board('6.2 Phone number, from the invite', signedOut, () => ({
        pathname: '/sign-in',
        params: { invite: hiraInvite() },
      })),
      board('6.8 Invite link from Margin Notes', signedOut, () => ({
        pathname: '/sign-in/invite',
        params: { code: MARGIN_NOTES },
      })),
      board('6.9 Phone number, from Check in on the map', signedOut, () => ({
        pathname: '/sign-in',
        params: { why: 'checkIn', next: '/explore' },
      })),
      board('6.3 Phone number, asked too soon', signedOut, () => ({
        pathname: '/sign-in',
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
        '6.10 Your name, then the card',
        async () => {
          await playAsCustomer(HIRA.id);
          await simSaveProfile(HIRA.id, { display_name: null });
        },
        () => ({ pathname: '/sign-in/name', params: { invite: hiraInvite() } }),
      ),
      board(
        '6.7 Welcome, card ready',
        () => playAsCustomer(HIRA.id),
        () => ({ pathname: '/sign-in/welcome', params: { invite: hiraInvite() } }),
      ),
    ],
  },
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
];
