// Boards 7.12 to 7.34: the person page and your own page, and the steps for meeting people safely
// (D117). Ayesha looks at people she met in hangouts; everyone is made up.
import {
  AYESHA,
  BILAL_PAGE,
  HIRA,
  HIRA_PAGE,
  LEFT_PAGE,
  MAHAM_PAGE,
  OMAR_PAGE,
} from '../../invented';
import { playAsCustomer } from '../actions';
import { setConnection } from '../connection';
import { setShowName } from '../rules/communities';
import { SIM_MEETING_TERMS } from '../rules/pages';
import { NOT_STARTED } from '../seed/verification';
import { updateWorld } from '../store';
import type { PagesPart } from '../types';
import { full, mine, MINE } from './hangouts';
import { board, fresh, none, type BoardRoute, type BoardSection } from './kit';

const person = (id: string, params: Record<string, string> = {}): BoardRoute => ({
  pathname: '/person/[id]',
  params: { id, at: fresh(), ...params },
});
const page = (path = '', params: Record<string, string> = {}): BoardRoute => ({
  pathname: `/profile/page${path}`,
  params: { at: fresh(), ...params },
});

const pages = (change: (part: PagesPart) => Partial<PagesPart>) =>
  updateWorld((world) => ({ pages: { ...world.pages, ...change(world.pages) } }));

/** Ayesha shows her name: Omar's page then says they are both in Margin Notes. */
async function bothInMarginNotes() {
  updateWorld((world) => ({
    communities: setShowName(world.communities, AYESHA.id, true),
  }));
}

/** The terms were accepted, so a photo goes straight to the phone's picker. */
const accepted = async () =>
  pages((part) => ({ terms: { ...part.terms, [AYESHA.id]: SIM_MEETING_TERMS } }));

/** Omar's page, from the requests to join Ayesha's hangout. */
const fromRequests = () => person(OMAR_PAGE, { hangout: MINE, ask: '1' });
const inMine = (setup: () => Promise<void>) => async () => {
  await bothInMarginNotes();
  await setup();
};

/** Hira's page is only for people in her hangouts (7.18). */
const hiraPrivate = async () =>
  pages((part) => ({
    pages: { ...part.pages, [HIRA_PAGE]: { ...part.pages[HIRA_PAGE]!, audience: 'hangouts' } },
  }));

/** Hira with her picture and nothing else (7.13). */
const hiraAddedLittle = async () =>
  pages((part) => ({
    pages: { ...part.pages, [HIRA_PAGE]: { ...part.pages[HIRA_PAGE]!, photos: [] } },
  }));

const blockedTwo = async () =>
  pages(() => ({
    blocks: [
      { by: AYESHA.id, id: BILAL_PAGE },
      { by: AYESHA.id, id: OMAR_PAGE },
    ],
  }));

/** Ayesha's page with so many photos in each pile. */
const withPhotos = (coffee: number, activities: number) =>
  pages((part) => {
    const at = (pile: 'coffee' | 'activities', count: number, from: number) =>
      Array.from({ length: count }, (_, i) => ({ id: `${AYESHA.id}-photo-${from + i + 1}`, pile }));
    const photos = [...at('coffee', coffee, 0), ...at('activities', activities, coffee)];
    return {
      pages: { ...part.pages, [AYESHA.id]: { ...part.pages[AYESHA.id]!, photos } },
    };
  });

const fullPage = async () => {
  await bothInMarginNotes();
  withPhotos(3, 3);
  pages((part) => {
    const mine = part.pages[AYESHA.id]!;
    return {
      pages: {
        ...part.pages,
        [AYESHA.id]: {
          ...mine,
          prompts: [...mine.prompts, { key: 'ask_me', answer: 'Where the good parathas are' }],
        },
      },
    };
  });
};

export const PEOPLE_SECTIONS: BoardSection[] = [
  {
    title: 'Person page',
    note: 'Opened from hangouts, chats and friends. Photos of invented people are marked placeholders. Tap a pile to open a photo, or swipe it.',
    boards: [
      board('7.12 Person page', bothInMarginNotes, () => person(OMAR_PAGE)),
      board('7.12 Person page, one photo in one pile', none, () => person(BILAL_PAGE)),
      board('7.13 Person page, little added', hiraAddedLittle, () => person(HIRA_PAGE)),
      board('7.14 Person page, no photo', none, () => person(MAHAM_PAGE)),
      board(
        '7.15 Person page, from Requests',
        inMine(mine(() => ({ waiting: [OMAR_PAGE] }))),
        fromRequests,
      ),
      board('7.15 Person page, your hangout is full', inMine(full), fromRequests),
      board('7.15 Person page, request withdrawn', inMine(mine()), fromRequests),
      board('7.16 Person page, the tick tapped', none, () => person(BILAL_PAGE, { show: 'tick' })),
      board('7.17 Person page, menu', bothInMarginNotes, () => person(OMAR_PAGE, { show: 'menu' })),
      board('7.18 Person page, private', hiraPrivate, () => person(HIRA_PAGE)),
      board('7.19 Person page, left Commotion', none, () => person(LEFT_PAGE)),
      board('7.20 Report a person or a photo', none, () => ({
        pathname: '/person/[id]/report',
        params: { id: OMAR_PAGE, at: fresh() },
      })),
      board('7.20 Report a photo that was opened', none, () => ({
        pathname: '/person/[id]/report',
        params: { id: OMAR_PAGE, photo: `${OMAR_PAGE}-photo-2`, at: fresh() },
      })),
      board('7.21 Report sent', none, () => ({
        pathname: '/person/[id]/report',
        params: { id: OMAR_PAGE, sent: '1', at: fresh() },
      })),
      board('7.29 Person page, loading', none, () => person(OMAR_PAGE, { show: 'loading' })),
      board(
        '7.30 Person page, no internet',
        () => setConnection('offline'),
        () => person(OMAR_PAGE),
      ),
      board('7.34 Person page, a photo opened', bothInMarginNotes, () =>
        person(OMAR_PAGE, { show: 'photo' }),
      ),
    ],
  },
  {
    title: 'Your page',
    note: '7.31 and 7.32 are 7.12 on a phone 360 wide and with the largest text: set them on the phone. Block, People you blocked and the terms have no board (D117).',
    boards: [
      board('7.22 Your page, as others see it', bothInMarginNotes, () => page()),
      board(
        '7.22 Your page, no internet',
        () => setConnection('offline'),
        () => page(),
      ),
      board('7.23 Edit your page', bothInMarginNotes, () => page('/edit')),
      board('7.23 Edit your page, nothing left to add', fullPage, () => page('/edit')),
      board('7.24 Pick a prompt', none, () => page('/prompt')),
      board('7.25 Your answer', none, () => page('/answer', { prompt: 'reading' })),
      board('7.26 Add a photo', accepted, () => page('/photo', { sample: '1', pile: 'coffee' })),
      board(
        '7.26 Add a photo, Coffee is full',
        async () => {
          await accepted();
          withPhotos(3, 1);
        },
        () => page('/photo', { sample: '1' }),
      ),
      board(
        '7.27 Your page, first visit',
        async () => {
          await playAsCustomer(HIRA.id);
          // No friend yet either, and no picture: those come with the check by video.
          updateWorld(({ friends, verification }) => ({
            friends: { ...friends, friendships: [] },
            verification: {
              ...verification,
              people: { ...verification.people, [HIRA.id]: NOT_STARTED },
            },
          }));
        },
        () => page(),
      ),
      board('7.28 Add a photo first', accepted, () => page('', { ask: 'nudge' })),
      board('7.28 Terms before meeting people', none, () => page('', { ask: 'terms' })),
      board('7.17 People you blocked', blockedTwo, () => ({ pathname: '/profile/blocked' })),
    ],
  },
];
