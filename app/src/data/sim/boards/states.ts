// Boards of page 18 (Permissions, offline and errors). 18.3 is with the notifications (signInHome.ts).
import { setConnection, setOldVersion } from '../connection';
import { AT_GROVE, board, explore, fresh, none, type BoardSection } from './kit';
import { setLocation } from '../actions';

const home = () => ({ pathname: '/home', params: { at: fresh() }, tab: true });

export const STATES_SECTIONS: BoardSection[] = [
  {
    title: 'Permissions, offline and errors',
    note: 'The Connection switch above goes back to Online with every board.',
    boards: [
      board('18.1 Ask for location', none, () => ({ pathname: '/ask-location' })),
      board('18.2 Location blocked', none, () => ({
        pathname: '/ask-location',
        params: { blocked: '1' },
      })),
      board(
        '18.4 Saved cards still show',
        () => setConnection('offline'),
        () => ({ pathname: '/wallet', params: { at: fresh() } }),
      ),
      board(
        '18.5 The code still works',
        async () => {
          await setLocation(AT_GROVE);
          await setConnection('offline');
        },
        () => ({ pathname: '/check-in', params: { cafe: 'grove-coffee' } }),
      ),
      board(
        '18.6 Nothing saved to show',
        () => setConnection('nothingSaved'),
        () => explore(),
      ),
      board('18.7 The kept copy first, then the answer', () => setConnection('slow'), home),
      board('18.7 First open, in grey', () => setConnection('slowFirst'), home),
      board(
        '18.8 Loading, the map',
        () => setConnection('slowFirst'),
        () => explore(),
      ),
      board('18.9 Something broke', () => setConnection('down'), home),
      board('18.10 Update Commotion', () => setOldVersion(true), home),
    ],
  },
];
