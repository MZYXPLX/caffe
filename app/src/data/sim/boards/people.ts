// Boards 7.12 to 7.32: the person page and your own page, and the steps for meeting people safely
// (D117). Ayesha looks at people she met in hangouts; everyone is made up.
import {
  AYESHA,
  BILAL_PAGE,
  HIRA,
  HIRA_PAGE,
  LEFT_PAGE,
  MAHAM_PAGE,
  MARGIN_NOTES,
  OMAR_ASK,
  OMAR_PAGE,
} from '../../invented';
import { playAsCustomer } from '../actions';
import { setConnection } from '../connection';
import { setNameShown } from '../rules/communities';
import { SIM_MEETING_TERMS } from '../rules/pages';
import { updateWorld } from '../store';
import type { PagesPart } from '../types';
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

/** Ayesha shows her name in Margin Notes: Omar's page then says they are both in it. */
async function bothInMarginNotes() {
  updateWorld((world) => ({
    communities: setNameShown(world.communities, AYESHA.id, MARGIN_NOTES, true),
  }));
}

/** The terms were accepted, so a photo goes straight to the phone's picker. */
const accepted = async () =>
  pages((part) => ({ terms: { ...part.terms, [AYESHA.id]: SIM_MEETING_TERMS } }));

const omarAsk = (change: { full?: boolean; withdrawn?: boolean }) => async () => {
  await bothInMarginNotes();
  pages((part) => ({
    asks: part.asks.map((ask) => (ask.id === OMAR_ASK.id ? { ...ask, ...change } : ask)),
  }));
};

/** Hira's page is only for people in her hangouts (7.18). */
const hiraPrivate = async () =>
  pages((part) => ({
    pages: { ...part.pages, [HIRA_PAGE]: { ...part.pages[HIRA_PAGE]!, audience: 'hangouts' } },
  }));

const blockedTwo = async () =>
  pages(() => ({
    blocks: [
      { by: AYESHA.id, id: BILAL_PAGE },
      { by: AYESHA.id, id: OMAR_PAGE },
    ],
  }));

const fullPage = async () => {
  await bothInMarginNotes();
  pages((part) => {
    const mine = part.pages[AYESHA.id]!;
    return {
      pages: {
        ...part.pages,
        [AYESHA.id]: {
          ...mine,
          photos: Array.from({ length: 6 }, (_, i) => ({ id: `${AYESHA.id}-photo-${i + 1}` })),
          prompts: [...mine.prompts, { key: 'ask_me', answer: 'Where the good parathas are' }],
        },
      },
    };
  });
};

export const PEOPLE_SECTIONS: BoardSection[] = [
  {
    title: 'Person page',
    note: 'Opened from hangouts only, which come next. Photos of invented people are marked placeholders.',
    boards: [
      board('7.12 Person page', bothInMarginNotes, () => person(OMAR_PAGE)),
      board('7.13 Person page, little added', none, () => person(HIRA_PAGE)),
      board('7.14 Person page, no photo', none, () => person(MAHAM_PAGE)),
      board('7.15 Person page, from Requests', omarAsk({}), () =>
        person(OMAR_PAGE, { ask: OMAR_ASK.id }),
      ),
      board('7.15 Person page, your hangout is full', omarAsk({ full: true }), () =>
        person(OMAR_PAGE, { ask: OMAR_ASK.id }),
      ),
      board('7.15 Person page, request withdrawn', omarAsk({ withdrawn: true }), () =>
        person(OMAR_PAGE, { ask: OMAR_ASK.id }),
      ),
      board('7.16 Person page, the tick tapped', none, () => person(BILAL_PAGE, { show: 'tick' })),
      board('7.17 Person page, menu', bothInMarginNotes, () => person(OMAR_PAGE, { show: 'menu' })),
      board('7.18 Person page, private', hiraPrivate, () => person(HIRA_PAGE)),
      board('7.19 Person page, left Commotion', none, () => person(LEFT_PAGE)),
      board('7.20 Report a person or a photo', none, () => ({
        pathname: '/person/[id]/report',
        params: { id: OMAR_PAGE, photo: '2', at: fresh() },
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
    ],
  },
  {
    title: 'Your page',
    note: '7.31 and 7.32 are 7.12 on a phone 360 wide and with the largest text: set them on the phone. Block, People you blocked and the terms have no board (D117).',
    boards: [
      board('7.22 Your page, as others see it', bothInMarginNotes, () => page()),
      board('7.23 Edit your page', bothInMarginNotes, () => page('/edit')),
      board('7.23 Edit your page, nothing left to add', fullPage, () => page('/edit')),
      board('7.24 Pick a prompt', none, () => page('/prompt')),
      board('7.25 Your answer', none, () => page('/answer', { prompt: 'reading' })),
      board('7.26 Add a photo', accepted, () => page('/photo', { sample: '1' })),
      board(
        '7.27 Your page, first visit',
        () => playAsCustomer(HIRA.id),
        () => page(),
      ),
      board('7.28 Add a photo first', accepted, () => page('', { ask: 'nudge' })),
      board('7.28 Terms before meeting people', none, () => page('', { ask: 'terms' })),
      board('7.17 People you blocked', blockedTwo, () => ({ pathname: '/profile/blocked' })),
    ],
  },
];
